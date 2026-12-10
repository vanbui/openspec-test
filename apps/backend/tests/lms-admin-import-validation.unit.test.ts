import assert from "node:assert/strict";
import test from "node:test";
import { auditActor } from "./helpers/lms-admin-admission";
import * as context from "../src/lms/audit/admin-context";
import * as gate from "../src/platform/function-api-gate";
import scope from "../src/policies/lms-record-scope";
import { parseImport } from "../src/lms/admin/imports/parse";
import { validateImport, importFamilyChild } from "../src/lms/admin/imports/validate";
import type { ImportKind } from "../src/lms/admin/imports/templates";
import { validateFamilyEligibility } from "../src/lms/enrolment/family";
import { validateClassFields } from "../src/lms/model/class";

const id = "a".repeat(24), admin = "b".repeat(24), tutor = "c".repeat(24);
function read(kind: ImportKind, data: Record<string, string>[]) {
  const headers = [...new Set(data.flatMap(row => Object.keys(row)))];
  const quote = (v: string) => `"${v.replace(/"/g, '""')}"`;
  return parseImport(kind, Buffer.from(headers.join(",") + "\n" + data.map(row => headers.map(h => quote(row[h] ?? "")).join(",")).join("\n")));
}
// Deliberately exposes reads only; any write/lock/transaction attempted by validation fails immediately.
async function fixture() {
  const host = { db: { query: (uid: string) => ({
    findMany: async () => [],
    findOne: async ({ where }: any) => {
      if (uid === "api::idambox-user.idambox-user") {
        if (where.email) return null;
        return [admin, tutor].includes(where.documentId) ? { id: 1, documentId: where.documentId, email: "actor@example.test", accountStatus: "active", roles: [{ name: "Tutor", birthright: false, application: { slug: "lms" } }] } : null;
      }
      if (where.documentId !== id) return null;
      return { id: 2, documentId: id, startDate: "2026-01-01", endDate: "2026-12-31" };
    },
  }) }, documents: () => ({ findMany: async () => [] }) } as any;
  const actor = await auditActor(host, admin, { context, gate, scope: { default: scope } as never }, "POST:/api/v1/lms/admin/imports/preview");
  return { host, actor };
}
const child = (n: number, extra: Record<string, string> = {}) => ({ familyKey: "f", childKey: `c${n}`, guardianFirstName: "Pat", guardianLastName: "Li",
  guardianEmail: "pat@example.test", relationship: "PARENT", campusId: id, privacyNoticeVersion: "2026-11-28", childFirstName: `Child${n}`, childLastName: "Li",
  dateOfBirth: "2016-01-01", yearLevel: "Y5", AI_MARKING: "true", MEDIA: "false", COMMUNICATION: "true", ...extra });
const now = new Date("2026-12-10T00:00:00Z");

test("read-only validation keeps complete distant diagnostics and caller input", async () => {
  const { host, actor } = await fixture();
  const data = Array.from({ length: 500 }, (_, n) => ({ studentKey: `s${n}`, firstName: `Child${n}`, lastName: "Li", email: `child${n}@example.test`, campusId: id }));
  data[449].campusId = "z".repeat(24); data[499] = { ...data[0] };
  const parsed = read("STUDENTS", data), before = structuredClone(parsed);
  const result = await validateImport(host, actor, parsed, now);
  assert.deepEqual(parsed, before); assert.equal(result.rows.length, 500);
  for (const n of [0, 499]) assert.ok(result.rows[n].errors.some(e => e.code === "DUPLICATE_ROW"));
  assert.ok(result.rows[449].errors.some(e => e.column === "campusId" && e.code === "REFERENCE_INVALID"));
});
test("whole-file family size/agreement, consent and age; missing child email stays absent", async () => {
  const { host, actor } = await fixture();
  for (const n of [1, 6]) assert.ok((await validateImport(host, actor, read("FAMILIES", Array.from({ length: n }, (_, i) => child(i))), now)).rows.every(r => r.action === "CREATE"));
  const seven = await validateImport(host, actor, read("FAMILIES", Array.from({ length: 7 }, (_, i) => child(i))), now);
  assert.ok(seven.rows.every(r => r.errors.some(e => e.code === "FAMILY_SIZE")));
  const disagree = await validateImport(host, actor, read("FAMILIES", [child(1), child(2, { guardianEmail: "other@example.test" })]), now);
  assert.ok(disagree.rows.every(r => r.errors.some(e => e.column === "guardianEmail" && e.code === "FAMILY_DISAGREEMENT")));
  for (const extra of [{ dateOfBirth: "2025-01-01" }, { privacyNoticeVersion: "" }, { MEDIA: "" }] as Record<string, string>[]) {
    assert.equal((await validateImport(host, actor, read("FAMILIES", [child(1, extra)]), now)).rows[0].action, "ERROR");
  }
  const input = importFamilyChild(read("FAMILIES", [child(1)]).rows[0].values);
  assert.equal(input.email, undefined); assert.equal(input.consents.MEDIA, false);
  assert.throws(() => validateFamilyEligibility({ guardian: { firstName: "Pat", lastName: "Li", email: "pat@example.test", relationship: "PARENT" }, campus: id, privacyNoticeVersion: "2026-11-28", children: [] }, now), { status: 400 });
});
test("class eligibility uses shared operational dates/HTTPS and explicit Tutors with self refusal", async () => {
  const { host, actor } = await fixture();
  const cls = { classKey: "c", className: "Maths", campusId: id, subjectLevelId: id, academicPeriodId: id, tutorIds: tutor, startDate: "2026-01-01", endDate: "2026-12-31", zoomLink: "https://example.test" };
  assert.equal((await validateImport(host, actor, read("CLASSES", [cls]), now)).rows[0].action, "CREATE");
  assert.ok((await validateImport(host, actor, read("CLASSES", [{ ...cls, tutorIds: admin }]), now)).rows[0].errors.some(e => e.code === "SELF_ADMINISTRATION_REFUSED"));
  for (const extra of [{ startDate: "2025-12-31" }, { endDate: "2026-01-01" }, { zoomLink: "http://example.test" }, { description: "a".repeat(501) }] as Record<string, string>[]) {
    assert.equal((await validateImport(host, actor, read("CLASSES", [{ ...cls, ...extra }]), now)).rows[0].action, "ERROR");
  }
  // An untouched legacy invalid field must not change behavior for existing model callers.
  validateClassFields({ zoomLink: "legacy invalid", description: "old", className: "old" }, null, ["description"]);
});
