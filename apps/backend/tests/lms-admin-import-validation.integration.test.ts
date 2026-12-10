import assert from "node:assert/strict";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
import { lifecycleFixture } from "./helpers/lms-admin-lifecycle-fixture";
import { auditActor } from "./helpers/lms-admin-admission";
import type { ImportKind, ImportRow } from "../src/lms/admin/imports/templates";

const USER = "api::idambox-user.idambox-user", LEAD = "api::lms-enrolment.lms-enrolment", CLASS = "api::lms-class.lms-class";
type Cells = Record<string, string>;
const quote = (value: string) => `"${value.replace(/"/g, '""')}"`;
function csv(records: Cells[]): Buffer {
  const headers = [...new Set(records.flatMap(row => Object.keys(row)))];
  return Buffer.from(headers.join(",") + "\n" + records.map(row => headers.map(column => quote(row[column] ?? "")).join(",")).join("\n"));
}
const has = (row: ImportRow, code: string, column?: string) => row.errors.some(error => error.code === code && (!column || error.column === column));

bothEngines("complete-file import validation has no domain effects", async (dialect, t) => {
  const runtime = await bootLmsDomainRuntime("admin_import_validation", { dialect });
  const host = runtime.strapi, f = await lifecycleFixture(host); // Exactly one fixed-key fixture per runtime.
  const parser = f.load("lms/admin/imports/parse") as typeof import("../src/lms/admin/imports/parse");
  const validator = f.load("lms/admin/imports/validate") as typeof import("../src/lms/admin/imports/validate");
  const family = f.load("lms/enrolment/family") as typeof import("../src/lms/enrolment/family");
  const writer = f.load("lms/enrolment/lead-write") as typeof import("../src/lms/enrolment/lead-write");
  const modules = { context: f.load("lms/audit/admin-context"), gate: f.load("platform/function-api-gate"), scope: f.load("policies/lms-record-scope") };
  const actor = (person = f.admin) => auditActor(host, person.documentId, modules, "POST:/api/v1/lms/admin/imports/preview");
  const student = (n = 1, extra: Cells = {}): Cells => ({ studentKey: `s${n}`, firstName: `Learner ${n}`, lastName: "Import",
    email: `import-${n}@example.test`, campusId: f.campus.documentId, ...extra });
  const child = (n = 1, extra: Cells = {}): Cells => ({ familyKey: "family1", childKey: `child${n}`, guardianFirstName: "Pat", guardianLastName: "Import",
    guardianEmail: "guardian-import@example.test", relationship: "PARENT", campusId: f.campus.documentId, privacyNoticeVersion: "2026-11-28",
    childFirstName: `Child ${n}`, childLastName: "Import", dateOfBirth: "2016-01-01", yearLevel: "Y5", AI_MARKING: "true", MEDIA: "false", COMMUNICATION: "true", ...extra });
  const cls = (n = 1, extra: Cells = {}): Cells => ({ classKey: `class${n}`, className: `Import Class ${n}`, campusId: f.campus.documentId,
    subjectLevelId: f.subjectLevel.documentId, academicPeriodId: f.period.documentId, ...extra });
  const uids = [LEAD, USER, "api::role.role", CLASS, "api::lms-event-log.lms-event-log", "api::lms-family-enrolment.lms-family-enrolment",
    "api::lms-guardian-link.lms-guardian-link", "api::lms-learner-consent.lms-learner-consent", "api::lms-import-preview.lms-import-preview"];
  const counts = async () => Promise.all(uids.map(uid => host.db.query(uid as never).count()));
  const validate = async (kind: ImportKind, records: Cells[], person = f.admin) => {
    const before = await counts(), parsed = parser.parseImport(kind, csv(records)), snapshot = structuredClone(parsed);
    const result = await validator.validateImport(host, await actor(person), parsed, new Date("2026-12-10T00:00:00Z"));
    assert.deepEqual(await counts(), before); assert.deepEqual(parsed, snapshot, "caller input is not mutated");
    assert.equal(result.rows.length, records.length);
    for (const row of result.rows) for (const error of row.errors) {
      assert.ok(!error.message.includes("@")); assert.ok(!error.message.includes("2016-01-01"));
    }
    return result.rows;
  };
  try {
    await t.test("three valid templates; no-own-email stays absent and false consent is explicit", async () => {
      for (const [kind, records] of [["STUDENTS", [student()]], ["FAMILIES", [child()]], ["CLASSES", [cls()]]] as const) {
        const rows = await validate(kind, [...records]); assert.ok(rows.every(row => row.action === "CREATE"), JSON.stringify(rows));
      }
      const [row] = await validate("FAMILIES", [child()]);
      const input = validator.importFamilyChild(row.values);
      assert.equal(input.email, undefined); assert.equal(input.consents.MEDIA, false);
      // Family persistence uses email !== undefined for childHasOwnEmail; no guardian substitution here.
      assert.equal(input.email !== undefined, false);
    });
    await t.test("50/500 complete Students, both sides of distant duplicate and reference error on row 450", async () => {
      assert.ok((await validate("STUDENTS", Array.from({ length: 50 }, (_, n) => student(n)))).every(row => row.action === "CREATE"));
      const data = Array.from({ length: 500 }, (_, n) => student(n));
      data[449].campusId = "z".repeat(24); data[499] = { ...data[0] };
      const rows = await validate("STUDENTS", data);
      for (const n of [0, 499]) { assert.ok(has(rows[n], "DUPLICATE_KEY")); assert.ok(has(rows[n], "DUPLICATE_ROW")); }
      assert.ok(has(rows[449], "REFERENCE_INVALID", "campusId")); assert.equal(rows[449].rowNumber, 450);
      assert.throws(() => parser.parseImport("STUDENTS", csv([...data, student(501)])), { code: "TOO_MANY_ROWS" });
    });
    await t.test("single lead duplicate uses name/email/campus; identity collision never merges", async () => {
      await host.db.transaction(async () => writer.createApplicant(host, { firstName: "Ana", lastName: "Existing", contactEmail: "existing-lead@example.test",
        campus: f.campus.documentId, enrolmentStatus: "PENDING", lifecycleStatus: "APPLICANT" }));
      assert.ok(has((await validate("STUDENTS", [student(1, { firstName: " ana ", lastName: "EXISTING", email: "EXISTING-LEAD@EXAMPLE.TEST" })]))[0], "LEAD_DUPLICATE"));
      assert.equal((await validate("STUDENTS", [student(1, { email: "existing-lead@example.test" })]))[0].action, "CREATE");
      const person = await f.serviceAdministrator("Administrator One", "identity-import@example.test");
      assert.ok(person.documentId);
      assert.ok(has((await validate("STUDENTS", [student(1, { email: "IDENTITY-IMPORT@EXAMPLE.TEST" })]))[0], "IDENTITY_COLLISION"));
    });
    await t.test("families enforce zero/one/six/seven, shared fields and child keys across the full file", async () => {
      const sample = { guardian: { firstName: "Pat", lastName: "Import", email: "pat@example.test", relationship: "PARENT" as const },
        campus: f.campus.documentId, privacyNoticeVersion: "2026-11-28", children: [] };
      assert.throws(() => family.validateFamilyEligibility(sample), { status: 400 });
      assert.throws(() => parser.parseImport("FAMILIES", Buffer.from("familyKey,childKey,guardianFirstName,guardianLastName,guardianEmail,relationship,campusId,privacyNoticeVersion,childFirstName,childLastName,dateOfBirth,yearLevel,AI_MARKING,MEDIA,COMMUNICATION")), { code: "NO_DATA" });
      for (const n of [1, 6]) assert.ok((await validate("FAMILIES", Array.from({ length: n }, (_, i) => child(i)))).every(row => row.action === "CREATE"));
      assert.ok((await validate("FAMILIES", Array.from({ length: 7 }, (_, i) => child(i)))).every(row => has(row, "FAMILY_SIZE")));
      for (const column of ["guardianFirstName", "guardianLastName", "guardianEmail", "guardianPhone", "relationship", "campusId", "privacyNoticeVersion"]) {
        const [a, b] = await validate("FAMILIES", [child(1), child(2, { [column]: column === "guardianEmail" ? "other@example.test" : "different" })]);
        assert.ok(has(a, "FAMILY_DISAGREEMENT", column)); assert.ok(has(b, "FAMILY_DISAGREEMENT", column));
      }
      const data = Array.from({ length: 450 }, (_, n) => child(n, { familyKey: `family${n}` }));
      data[449] = child(0, { familyKey: "family0", guardianEmail: "other@example.test" });
      const rows = await validate("FAMILIES", data);
      for (const index of [0, 449]) { assert.ok(has(rows[index], "DUPLICATE_KEY")); assert.ok(has(rows[index], "DUPLICATE_ROW")); assert.ok(has(rows[index], "FAMILY_DISAGREEMENT")); }
      // Same childKey is allowed in another family; same learner+DOB+campus is still a blocking duplicate.
      const split = await validate("FAMILIES", [child(1), child(2, { familyKey: "other", childKey: "child1" })]);
      assert.ok(split.every(row => row.action === "CREATE"));
    });
    await t.test("family DOB duplicate, accepted notice, explicit choices, field bounds and 10/11 valid subjects", async () => {
      await host.db.transaction(async () => writer.createApplicant(host, { firstName: "Child 99", lastName: "Import", dateOfBirth: "2016-01-01",
        contactEmail: "family-existing@example.test", campus: f.campus.documentId, enrolmentStatus: "PENDING", lifecycleStatus: "APPLICANT" }));
      assert.ok(has((await validate("FAMILIES", [child(99)]))[0], "LEAD_DUPLICATE"));
      assert.equal((await validate("FAMILIES", [child(99, { dateOfBirth: "2016-01-02" })]))[0].action, "CREATE");
      for (const extra of ([{ dateOfBirth: "1990-01-01" }, { dateOfBirth: "2025-01-01" }, { yearLevel: "Y13" }, { privacyNoticeVersion: "" },
        { AI_MARKING: "" }, { MEDIA: "yes" }, { COMMUNICATION: "1" }, { guardianFirstName: "a".repeat(121) }, { guardianPhone: "a".repeat(41) }] as Cells[])) {
        assert.equal((await validate("FAMILIES", [child(1, extra)]))[0].action, "ERROR");
      }
      const subjects: string[] = [];
      for (let n = 0; n < 11; n++) subjects.push((await f.create("api::lms-subject.lms-subject", { name: `Import Subject ${n}` })).documentId);
      for (const kind of ["FAMILIES", "STUDENTS"] as const) {
        const record = kind === "FAMILIES" ? child() : student();
        assert.equal((await validate(kind, [{ ...record, subjectIds: subjects.slice(0, 10).join(";") }]))[0].action, "CREATE");
        assert.equal((await validate(kind, [{ ...record, subjectIds: subjects.join(";") }]))[0].action, "ERROR");
        assert.ok(has((await validate(kind, [{ ...record, subjectIds: "z".repeat(24) }]))[0], "REFERENCE_INVALID", "subjectIds"));
      }
    });
    await t.test("classes duplicate keys and normalized names, references, period/date/HTTPS/field bounds", async () => {
      assert.ok(has((await validate("CLASSES", [cls(1, { className: "  LIFECYCLE   CLASS " })]))[0], "CLASS_DUPLICATE"));
      const repeated = await validate("CLASSES", [cls(1), cls(1, { className: " IMPORT   class 1 " })]);
      assert.ok(repeated.every(row => has(row, "DUPLICATE_KEY") && has(row, "DUPLICATE_ROW")));
      for (const extra of ([{ subjectLevelId: "z".repeat(24) }, { academicPeriodId: "z".repeat(24) }, { zoomLink: "http://example.test" },
        { description: "a".repeat(501) }, { className: "a".repeat(121) }, { startDate: "2026-02-02", endDate: "2026-02-01" },
        { startDate: "2026-02-01", endDate: "2026-02-01" }] as Cells[])) assert.equal((await validate("CLASSES", [cls(1, extra)]))[0].action, "ERROR");
      await host.documents("api::lms-academic-period.lms-academic-period").update({ documentId: f.period.documentId, data: { startDate: "2099-01-01T00:00:00.000Z", endDate: "2099-12-31T00:00:00.000Z" } } as never);
      assert.equal((await validate("CLASSES", [cls(1, { startDate: "2098-12-31" })]))[0].action, "ERROR");
      assert.equal((await validate("CLASSES", [cls(1, { startDate: "2099-01-01", endDate: "2099-12-31", zoomLink: "https://example.test/meeting", description: "one\r\ntwo" })]))[0].action, "CREATE");
      const later = Array.from({ length: 450 }, (_, n) => cls(n)); later[449].subjectLevelId = "z".repeat(24);
      assert.ok(has((await validate("CLASSES", later))[449], "REFERENCE_INVALID", "subjectLevelId"));
    });
    await t.test("both Admin personas refuse self Tutor additions; another active explicit Tutor succeeds", async () => {
      const one = await f.serviceAdministrator("Administrator One", "import-admin-one@example.test");
      const two = await f.serviceAdministrator("Administrator Two", "import-admin-two@example.test");
      const other = await f.serviceAdministrator("Administrator Two", "import-other-tutor@example.test");
      const inactive = await f.serviceAdministrator("Administrator Two", "import-inactive-tutor@example.test");
      await host.documents(USER).update({ documentId: inactive.documentId, data: { accountStatus: "inactive" } });
      for (const person of [one, two]) {
        assert.ok(has((await validate("CLASSES", [cls(1, { tutorIds: person.documentId })], person))[0], "SELF_ADMINISTRATION_REFUSED"));
        assert.equal((await validate("CLASSES", [cls(1, { tutorIds: other.documentId })], person))[0].action, "CREATE");
      }
      for (const id of [inactive.documentId, one.documentId, "z".repeat(24)]) assert.ok(has((await validate("CLASSES", [cls(1, { tutorIds: id })]))[0], "TUTOR_INELIGIBLE"));
      const combined = (await validate("CLASSES", [cls(1, { tutorIds: `${inactive.documentId};${two.documentId}` })], two))[0];
      assert.ok(has(combined, "TUTOR_INELIGIBLE")); assert.ok(has(combined, "SELF_ADMINISTRATION_REFUSED"));
      const role = await host.db.query("api::role.role").findOne({ where: { name: "Tutor", birthright: false, application: { slug: "lms" } } }); assert.ok(role);
      const tutors = [other.documentId];
      for (let n = 1; n < 21; n++) tutors.push((await f.create(USER, { username: `import-tutor-${n}`, email: `import-tutor-${n}@example.test`,
        displayName: `Import Tutor ${n}`, accountStatus: "active", protected: false, roles: [role.documentId] })).documentId);
      assert.equal((await validate("CLASSES", [cls(1, { tutorIds: tutors.slice(0, 20).join(";") })]))[0].action, "CREATE");
      for (const list of [tutors, [other.documentId, other.documentId]]) assert.equal((await validate("CLASSES", [cls(1, { tutorIds: list.join(";") })]))[0].action, "ERROR");
    });
  } finally { f.restore(); await runtime.close(); }
});
