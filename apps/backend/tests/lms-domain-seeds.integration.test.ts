import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { approvedMembership, operationKey } from "./helpers/lms-endpoint-runtime";
import { createDisposableDatabase } from "./helpers/lms-disposable-database";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";

// Compiled to .tmp/tests-dist/tests; the gate is called from the build the backend loaded.
const backendDir = path.resolve(__dirname, "..", "..", "..");
const register = JSON.parse(readFileSync(path.resolve(backendDir, "../../scripts/contract/lms-register.json"), "utf8")) as {
  operations: { method: string; path: string; functionAPI?: string }[]; secondGrants: { url: string }[];
};
const servedGate = () => require(path.join(backendDir, "dist", "src", "platform", "function-api-gate.js")) as typeof import("../src/platform/function-api-gate");

const USER = "api::idambox-user.idambox-user";
const APPLICATION = "api::application.application";
const ROLE = "api::role.role";
const FUNCTION = "api::function.function";
const STUDENT_OPERATION = "GET:/api/v1/lms/classes";
const TUTOR_ONLY_OPERATION = "POST:/api/v1/lms/writing_submissions/{submissionId}/publish";

type Row = { id: number; documentId: string; [attribute: string]: unknown };
type Strapi = Awaited<ReturnType<typeof bootLmsDomainRuntime>>["strapi"];

export async function lmsCatalogueRows(strapi: Strapi) {
  const query = (uid: string) => strapi.db.query(uid as never) as unknown as { findMany: (input?: Record<string, unknown>) => Promise<Row[]>; findOne: (input: Record<string, unknown>) => Promise<Row | null> };
  const application = await query(APPLICATION).findOne({ where: { slug: "lms" } });
  const roles = application ? await query(ROLE).findMany({ where: { application: { id: application.id } }, populate: { functions: true }, orderBy: { id: "asc" } }) : [];
  const functions = application ? await query(FUNCTION).findMany({ where: { application: { id: application.id } }, populate: { functionApis: true }, orderBy: { id: "asc" } }) : [];
  const functionApis = functions.flatMap((fn) => fn.functionApis as Row[]);
  return { application, roles, functions, functionApis };
}

export async function gateAdmits(strapi: Strapi, person: { documentId: string }, operation: string, client = "lms"): Promise<boolean> {
  const state = { idamboxUser: { documentId: person.documentId }, idamboxClient: { clientId: null, application: client } };
  return (await servedGate().evaluateFunctionApiGate(strapi as never, state as never, { application: "lms", operation })).ok;
}

export const SEEDED = { IDAMBOX_SEED_CORE: "true", IDAMBOX_SEED_LMS: "true", IDAMBOX_APP_LMS_ENABLED: "true" };

bothEngines("LMS catalogue seed", async (dialect, t) => {
  // Caller-owned database, so a second boot can prove the seed idempotent.
  const database = await createDisposableDatabase(backendDir, "domain_seeds", dialect === "sqlite" ? {} : process.env);
  let booted: Awaited<ReturnType<typeof bootLmsDomainRuntime>> | undefined;
  try {
    booted = await bootLmsDomainRuntime("domain_seeds", { dialect, database, environment: SEEDED });
    const strapi = booted.strapi;
    const rows = await lmsCatalogueRows(strapi);

    await t.test("seeds 4 Roles, 30 Functions and 113 FunctionAPIs", () => {
      assert.ok(rows.application);
      assert.deepEqual(rows.roles.map((role) => role.name), ["Student", "Tutor", "Parent", "LMS Administrator"]);
      assert.equal(rows.functions.length, 30);
      assert.equal(rows.functionApis.length, 113);
      // Phase 17 item 5 grants the two homework reads to Tutors through their own Function, so two URLs repeat.
      assert.equal(new Set(rows.functionApis.map((api) => api.url)).size, 111);
      // Phase 19 adds My Week to both roles, My Attendance to Student and Roll to Tutor.
      // Phase 20 adds the Parent Role with its two Functions (lms-phase-20-families-consent item 13).
      assert.deepEqual(rows.roles.map((role) => (role.functions as Row[]).length), [13, 14, 2, 10]);
    });

    await t.test("only the approved membership operation is added under both profile roles", () => {
      // Each approved operation with a grant, and the two homework reads that are also granted to Tutors.
      const expected = [...register.operations.filter(operation => operation.functionAPI).map(operationKey), ...register.secondGrants.map(grant => grant.url)];
      assert.deepEqual(rows.functionApis.map(api => api.url).sort(), expected.sort());
      const profile = rows.functions.find(fn => fn.name === "Profile")!;
      assert.ok(profile);
      assert.deepEqual((profile.functionApis as Row[]).map(api => api.url).sort(),
        ["GET:/api/v1/lms/me/profile", "PUT:/api/v1/lms/me/profile", operationKey(approvedMembership)].sort());
      // Student and Tutor hold Profile; the Parent Role holds only its two family Functions (the Parent reaches Profile through the birthright).
      for (const role of rows.roles.filter(row => row.name !== "Parent")) assert.ok((role.functions as Row[]).some(fn => fn.documentId === profile.documentId));
    });

    await t.test("Student is the lms birthright", () => {
      assert.deepEqual(rows.roles.map((role) => [role.name, role.birthright]), [["Student", true], ["Tutor", false], ["Parent", false], ["LMS Administrator", false]]);
    });

    const person = await strapi.documents(USER as never).create({ data: { username: "seed-fresh", email: "seed-fresh@lms.test", displayName: "Fresh",
      accountStatus: "active", protected: false } } as never) as unknown as Row;

    await t.test("a fresh user is admitted to a Student operation", async () => {
      assert.equal(await gateAdmits(strapi, person, STUDENT_OPERATION), true);
      // A CSRM-bound client never reaches LMS grants (D-06).
      assert.equal(await gateAdmits(strapi, person, STUDENT_OPERATION, "csrm"), false);
    });

    await t.test("a Student-only user is refused a Tutor-only operation", async () => {
      assert.equal(await gateAdmits(strapi, person, TUTOR_ONLY_OPERATION), false);
    });

    await t.test("no user holds an explicit Student Role", async () => {
      const student = rows.roles.find((role) => role.name === "Student")!;
      const holders = await strapi.db.query(USER as never).findMany({ where: { roles: { id: student.id } } }) as Row[];
      assert.deepEqual(holders, []);
    });

    await t.test("the API-only Function is stored without a menu path", () => {
      const publish = rows.functions.find((fn) => fn.name === "Publish Mark API");
      assert.equal(publish?.menuPath, null);
      // docs/contract-gaps/lms-phase-17-amend-published-mark.md: amending is the same Tutor authority as publishing.
      assert.deepEqual((publish?.functionApis as Row[]).map((api) => api.url).sort(), [TUTOR_ONLY_OPERATION, "POST:/api/v1/lms/writing_submissions/{submissionId}/amend"].sort());
    });

    await t.test("a second boot leaves the same rows and documentIds", async () => {
      const before = identities(rows);
      await booted!.close();
      booted = await bootLmsDomainRuntime("domain_seeds", { dialect, database, environment: SEEDED });
      assert.deepEqual(identities(await lmsCatalogueRows(booted.strapi)), before);
    });
  } finally {
    try { await booted?.close(); } finally { await database.cleanup(); }
  }
});

function identities(rows: Awaited<ReturnType<typeof lmsCatalogueRows>>) {
  const pick = (row: Row) => [row.documentId, row.name, row.url ?? row.menuPath ?? null, row.birthright ?? null, row.description ?? null];
  return {
    application: rows.application?.documentId,
    roles: rows.roles.map((role) => [...pick(role), (role.functions as Row[]).map((fn) => fn.documentId).sort()]),
    functions: rows.functions.map((fn) => [...pick(fn), (fn.functionApis as Row[]).map((api) => api.documentId).sort()]),
    functionApis: rows.functionApis.map(pick).sort(),
  };
}

// Every Role, Function and FunctionAPI of csrm and iam, and every user's Role links, by documentId.
async function platformSnapshot(strapi: Strapi) {
  const query = (uid: string) => strapi.db.query(uid as never) as unknown as { findMany: (input?: Record<string, unknown>) => Promise<Row[]> };
  const owned = { application: { slug: { $in: ["csrm", "iam"] } } };
  const roles = await query(ROLE).findMany({ where: owned, populate: { functions: true }, orderBy: { id: "asc" } });
  const functions = await query(FUNCTION).findMany({ where: owned, populate: { functionApis: true }, orderBy: { id: "asc" } });
  const users = await query(USER).findMany({ populate: { roles: true }, orderBy: { id: "asc" } });
  return {
    roles: roles.map((role) => [role.documentId, role.name, role.birthright, (role.functions as Row[]).map((fn) => fn.documentId).sort()]),
    functions: functions.map((fn) => [fn.documentId, fn.name, fn.menuPath, (fn.functionApis as Row[]).map((api) => [api.documentId, api.url, api.name]).sort()]),
    userRoles: users.map((user) => [user.documentId, (user.roles as Row[]).map((role) => role.documentId).sort()]),
  };
}

const servedSeed = () => require(path.join(backendDir, "dist", "src", "bootstrap", "seed-lms-data.js")) as typeof import("../src/bootstrap/seed-lms-data");

bothEngines("LMS catalogue seed isolation", async (dialect, t) => {
  // CORE, CSRM and IAM seeds on, LMS off; the IAM seed runs only in development.
  const booted = await bootLmsDomainRuntime("domain_seeds_iso", { dialect, environment: {
    IDAMBOX_SEED_CORE: "true", IDAMBOX_SEED_CSRM: "true", IDAMBOX_SEED_IAM: "true", IDAMBOX_SEED_LMS: "false", NODE_ENV: "development",
    IDAMBOX_APP_LMS_ENABLED: "true" } });
  // Database write spy: every single and bulk write of any model while it is armed.
  let armed = false;
  const writes: string[] = [];
  const spy = (action: string) => (event: { model: { uid: string } }) => { if (armed) writes.push(`${action} ${event.model.uid}`); };
  try {
    const strapi = booted.strapi;
    strapi.db.lifecycles.subscribe({
      beforeCreate: spy("create"), beforeUpdate: spy("update"), beforeDelete: spy("delete"),
      beforeCreateMany: spy("createMany"), beforeUpdateMany: spy("updateMany"), beforeDeleteMany: spy("deleteMany"),
    } as never);
    const seedWith = async (flag: string | undefined, source?: unknown) => {
      if (flag === undefined) delete process.env.IDAMBOX_SEED_LMS;
      else process.env.IDAMBOX_SEED_LMS = flag;
      try {
        if (source === undefined) await servedSeed().seedLmsData(strapi);
        else await servedSeed().seedLmsData(strapi, source);
      }
      finally { process.env.IDAMBOX_SEED_LMS = "false"; }
    };

    await t.test("with the core seed on and the LMS flag off, Application lms exists and nothing else of LMS", async () => {
      const rows = await lmsCatalogueRows(strapi);
      assert.ok(rows.application);
      assert.deepEqual([rows.roles.length, rows.functions.length], [0, 0]);
    });

    await t.test("flag values other than exactly \"true\" perform zero LMS seed writes", async () => {
      const before = [await lmsCatalogueRows(strapi), await platformSnapshot(strapi)];
      for (const flag of [undefined, "", "TRUE", "1", "yes"]) {
        armed = true;
        try { await seedWith(flag); } finally { armed = false; }
        assert.deepEqual(writes, [], String(flag));
      }
      assert.deepEqual([await lmsCatalogueRows(strapi), await platformSnapshot(strapi)], before);
    });

    await t.test("a corrupted catalogue refuses before any write", async () => {
      const catalogue = JSON.parse(JSON.stringify(require(path.join(backendDir, "src", "bootstrap", "idambox-lms-role-function-api-catalogue.json")))) as {
        functions: { functionApiIds: string[] }[];
      };
      catalogue.functions[0].functionApiIds.push("function.missing.api.01");
      armed = true;
      try { await assert.rejects(seedWith("true", catalogue), /LMS_CATALOGUE_INVALID/); } finally { armed = false; }
      assert.deepEqual(writes, []);
    });

    await t.test("a Tutor Role owned by csrm refuses the seed and writes nothing", async () => {
      const csrm = await strapi.db.query(APPLICATION as never).findOne({ where: { slug: "csrm" } }) as Row;
      const imposter = await strapi.documents(ROLE as never).create({ data: { name: "Tutor", application: csrm.documentId, birthright: false } } as never) as unknown as Row;
      try {
        const before = await lmsCatalogueRows(strapi);
        await assert.rejects(seedWith("true"), /CATALOGUE_ROLE_APPLICATION_CONFLICT/);
        assert.deepEqual(await lmsCatalogueRows(strapi), before);
        assert.deepEqual([before.roles.length, before.functions.length], [0, 0]);
      } finally {
        await strapi.documents(ROLE as never).delete({ documentId: imposter.documentId } as never);
      }
    });

    await t.test("seeding LMS leaves every CSRM and IAM Role, Function, FunctionAPI and user Role link unchanged", async () => {
      const before = await platformSnapshot(strapi);
      assert.ok(before.roles.length > 0 && before.userRoles.some(([, roles]) => (roles as string[]).length > 0));
      await seedWith("true");
      const rows = await lmsCatalogueRows(strapi);
      assert.deepEqual([rows.roles.length, rows.functions.length, rows.functionApis.length], [4, 30, 113]);
      assert.deepEqual(await platformSnapshot(strapi), before);
    });

    await t.test("upgrades Phase 3 grants in place, preserves user Role links and unrelated grants, and repeats without writes", async () => {
      const current = await lmsCatalogueRows(strapi);
      const oldCatalogue = JSON.parse(readFileSync(path.resolve(backendDir,
        "../../docs/migration/lms/idambox-lms-role-function-api-catalogue.draft.json"), "utf8")) as { functionApis: { url: string }[] };
      const oldUrls = new Set(oldCatalogue.functionApis.filter(api => !api.url.includes("/lms/admin/")).map((api) => api.url));
      const access = current.functionApis.find((api) => api.url === "GET:/api/v1/me/access")!;
      await strapi.documents("api::function-api.function-api" as never).update({ documentId: access.documentId,
        data: { url: "GET:/api/v1/current_user/effective_access" } } as never);
      const additions = current.functionApis.filter((api) => api.documentId !== access.documentId && !oldUrls.has(String(api.url)));
      // Five Phase 4 additions, the approved Phase 5 membership, Phase 6 test-detail and Phase 16 practice-topics operations.
      assert.deepEqual(additions.map((api) => String(api.url)).filter((url) => url === approvedTestDetail.operationKey), [approvedTestDetail.operationKey]);
      assert.deepEqual(additions.map((api) => String(api.url)).filter((url) => url === operationKey(approvedMembership)), [operationKey(approvedMembership)]);
      assert.deepEqual(additions.map((api) => String(api.url)).filter((url) => url === approvedPracticeTopics.operationKey), [approvedPracticeTopics.operationKey]);
      // Phase 17 adds four operations with new URLs (gradebook, Student page, insights, amend); Phase 19 four more.
      // Phase 20 adds the eight Parent operations.
      assert.equal(additions.length, 73);
      for (const api of additions) await strapi.documents("api::function-api.function-api" as never).delete({ documentId: api.documentId } as never);
      const tutor = current.roles.find((role) => role.name === "Tutor")!;
      const person = await strapi.documents(USER as never).create({ data: { username: "seed-upgrade", email: "seed-upgrade@lms.test",
        displayName: "Upgrade", accountStatus: "active", protected: false, roles: [tutor.documentId] } } as never) as unknown as Row;
      const before = await lmsCatalogueRows(strapi);
      assert.equal(before.functionApis.length, 40, "64 less the twenty-four additions");
      const platform = await platformSnapshot(strapi);
      await seedWith("true");
      const after = await lmsCatalogueRows(strapi);
      assert.equal(after.functionApis.length, 113);
      assert.deepEqual(after.roles.map((role) => role.documentId), before.roles.map((role) => role.documentId));
      assert.deepEqual(after.functions.map((fn) => fn.documentId), before.functions.map((fn) => fn.documentId));
      for (const api of before.functionApis) assert.ok(after.functionApis.some((row) => row.documentId === api.documentId));
      assert.equal(after.functionApis.find((api) => api.documentId === access.documentId)?.url, "GET:/api/v1/me/access");
      assert.deepEqual(await platformSnapshot(strapi), platform);
      assert.equal(await gateAdmits(strapi, person, "GET:/api/v1/me/access"), true);
      assert.equal(await gateAdmits(strapi, person, "GET:/api/v1/current_user/effective_access"), false);
      // The Tutor person holds every restored grant except the Parent-only family operations.
      const parentUrls = new Set<string>(approvedPhase20.map(([, , url]) => url));
      for (const api of additions) assert.equal(await gateAdmits(strapi, person, String(api.url)), !parentUrls.has(String(api.url)) && !String(api.url).includes("/lms/admin/"));
      const snapshot = identities(after);
      writes.length = 0;
      armed = true;
      try { await seedWith("true"); } finally { armed = false; }
      assert.deepEqual(writes, []);
      assert.deepEqual(identities(await lmsCatalogueRows(strapi)), snapshot);
      assert.deepEqual(await platformSnapshot(strapi), platform);
    });

    await t.test("no user holds Student explicitly, and a CSRM Security Analyst is admitted to no Tutor-only operation", async () => {
      const rows = await lmsCatalogueRows(strapi);
      const student = rows.roles.find((role) => role.name === "Student")!;
      assert.deepEqual(await strapi.db.query(USER as never).findMany({ where: { roles: { id: student.id } } }), []);
      const analystRole = await strapi.db.query(ROLE as never).findOne({ where: { name: "Security Analyst", application: { slug: "csrm" } } }) as Row;
      const analyst = await strapi.documents(USER as never).create({ data: { username: "seed-analyst", email: "seed-analyst@lms.test", displayName: "Analyst",
        accountStatus: "active", protected: false, roles: [analystRole.documentId] } } as never) as unknown as Row;
      const tutor = rows.roles.find((role) => role.name === "Tutor")!;
      const tutorOnly = (tutor.functions as Row[]).map((fn) => fn.documentId)
        .filter((id) => !(student.functions as Row[]).some((fn) => fn.documentId === id));
      // Phase 17 item 5 grants Tutors two homework reads every Student already holds; only Tutor-only URLs are checked.
      const studentUrls = new Set(rows.functions.filter((fn) => (student.functions as Row[]).some((held) => held.documentId === fn.documentId))
        .flatMap((fn) => (fn.functionApis as Row[]).map((api) => api.url as string)));
      const operations = rows.functions.filter((fn) => tutorOnly.includes(fn.documentId)).flatMap((fn) => (fn.functionApis as Row[]).map((api) => api.url as string))
        .filter((url) => !studentUrls.has(url));
      assert.ok(operations.includes(TUTOR_ONLY_OPERATION));
      for (const operation of operations) assert.equal(await gateAdmits(strapi, analyst, operation), false, operation);
      assert.equal(await gateAdmits(strapi, analyst, STUDENT_OPERATION), true);
    });
  } finally {
    await booted.close();
  }
});

/** The Phase 6 approved Student test-detail addition (docs/contract-gaps/lms-student-test-detail.md). */
const approvedTestDetail = { id: "functionApi.tests.getOnlineTest", functionId: "function.tests.tests", operationKey: "GET:/api/v1/lms/online_tests/{testId}" };
/** The Phase 16 approved practice topic catalogue (docs/contract-gaps/lms-phase-16-student-clarity.md, item 2). */
const approvedPracticeTopics = { id: "functionApi.practice.listPracticeTopics", functionId: "function.practice.practice", operationKey: "GET:/api/v1/lms/practice/{subjectId}/topics" };
/** The Phase 17 approved Tutor additions (docs/contract-gaps/lms-phase-17-tutor-workspace.md items 1, 2, 4, 5). */
const approvedPhase17 = [
  ["functionApi.classes.getClassGradebook", "function.classes.gradebook", "GET:/api/v1/lms/classes/{classId}/gradebook"],
  ["functionApi.classes.getTutoredStudent", "function.classes.gradebook", "GET:/api/v1/lms/tutor/students/{studentId}"],
  ["functionApi.tests.getTestInsights", "function.tests.tutor_insights", "GET:/api/v1/lms/online_tests/{testId}/insights"],
  ["functionApi.homework.tutorListWritingHomeworks", "function.homework.tutor_read", "GET:/api/v1/lms/writing_homeworks"],
  ["functionApi.homework.tutorGetWritingHomework", "function.homework.tutor_read", "GET:/api/v1/lms/writing_homeworks/{homeworkId}"],
  // docs/contract-gaps/lms-phase-17-amend-published-mark.md, option (a).
  ["functionApi.marking.amendWritingMark", "function.marking.publish_api", "POST:/api/v1/lms/writing_submissions/{submissionId}/amend"],
];
const approvedPhase17Functions = ["function.classes.gradebook", "function.homework.tutor_read"];
// docs/contract-gaps/lms-phase-19-timetable-attendance.md items 3 to 7.
const approvedPhase19 = [
  ["functionApi.timetable.listSessions", "function.timetable.sessions", "GET:/api/v1/lms/sessions"],
  ["functionApi.attendance.getSessionRoll", "function.attendance.roll", "GET:/api/v1/lms/sessions/{sessionId}/roll"],
  ["functionApi.attendance.recordSessionRoll", "function.attendance.roll", "PUT:/api/v1/lms/sessions/{sessionId}/roll"],
  ["functionApi.attendance.listOwnAttendance", "function.attendance.own", "GET:/api/v1/lms/attendance"],
];
const approvedPhase19Functions = ["function.timetable.sessions", "function.attendance.roll", "function.attendance.own"];
/** lms-phase-20-families-consent item 13: the Parent operations. */
const approvedPhase20 = [
  ["functionApi.family.listChildren", "function.family.children", "GET:/api/v1/lms/me/children"],
  ["functionApi.family.listChildSessions", "function.family.children", "GET:/api/v1/lms/children/{studentId}/sessions"],
  ["functionApi.family.getChildWork", "function.family.children", "GET:/api/v1/lms/children/{studentId}/work"],
  ["functionApi.family.listChildResults", "function.family.children", "GET:/api/v1/lms/children/{studentId}/results"],
  ["functionApi.family.listChildAttendance", "function.family.children", "GET:/api/v1/lms/children/{studentId}/attendance"],
  ["functionApi.family.getChildProgress", "function.family.children", "GET:/api/v1/lms/children/{studentId}/progress"],
  ["functionApi.family.getChildConsents", "function.family.consents", "GET:/api/v1/lms/children/{studentId}/consents"],
  ["functionApi.family.recordChildConsents", "function.family.consents", "PUT:/api/v1/lms/children/{studentId}/consents"],
] as const;
const approvedPhase20Functions: readonly string[] = ["function.family.children", "function.family.consents"];

test("the approved catalogue preserves Phase 3 roles and grants except the exact five additions, approved membership and access correction", () => {
  type Catalogue = { roles: unknown[]; functions: { id: string; functionApiIds: string[]; roleIds: string[] }[];
    functionApis: { id: string; url: string; functionId: string }[] };
  const read = (file: string) => JSON.parse(readFileSync(path.resolve(backendDir, file), "utf8")) as Catalogue;
  /** The LMS Administrator came later, with Functions of its own: what is compared here is what the other Roles hold. */
  const withoutAdministrator = (catalogue: Catalogue): Catalogue => {
    const administrator = (catalogue.roles as { id: string; name: string }[]).find((role) => role.name === "LMS Administrator")?.id;
    const functions = catalogue.functions.map((fn) => ({ ...fn, roleIds: fn.roleIds.filter((id) => id !== administrator) })).filter((fn) => fn.roleIds.length > 0);
    return { ...catalogue, roles: (catalogue.roles as { id: string }[]).filter((role) => role.id !== administrator), functions,
      functionApis: catalogue.functionApis.filter((api) => functions.some((fn) => fn.id === api.functionId)) };
  };
  const bootstrap = withoutAdministrator(read("src/bootstrap/idambox-lms-role-function-api-catalogue.json"));
  const draft = withoutAdministrator(read("../../docs/migration/lms/idambox-lms-role-function-api-catalogue.draft.json"));
  const record = readFileSync(path.resolve(backendDir, "../../docs/contract-gaps/lms-endpoint-contract.md"), "utf8");
  const ledger = JSON.parse(record.split("```json\n")[1].split("\n```")[0]) as {
    operations: { functionAPI: string | null; functionId: string | null; method: string; path: string }[];
  };
  const expected = [...ledger.operations.filter((row) => row.functionAPI).map((row) =>
    [row.functionAPI, row.functionId, `${row.method}:${row.path}`]),
    [approvedMembership.functionAPI, approvedMembership.functionId, operationKey(approvedMembership)],
    [approvedTestDetail.id, approvedTestDetail.functionId, approvedTestDetail.operationKey],
    [approvedPracticeTopics.id, approvedPracticeTopics.functionId, approvedPracticeTopics.operationKey], ...approvedPhase17, ...approvedPhase19, ...approvedPhase20].sort();
  assert.deepEqual(bootstrap.functionApis.map((api) => [api.id, api.functionId, api.url]).sort(), expected);
  const oldIds = new Set(draft.functionApis.map((api) => api.id));
  // Phase 17 adds two Tutor-only Functions; the Student role and every other grant are unchanged.
  type RoleRow = { id: string; functionIds: string[] };
  // Phase 20 adds the Parent Role with exactly its two Functions (lms-phase-20-families-consent item 13).
  const parent = (bootstrap.roles as (RoleRow & Record<string, unknown>)[]).filter((role) => role.id === "role.parent");
  assert.deepEqual(parent.map((role) => ({ name: role.name, birthright: role.birthright, application: role.application, functionIds: role.functionIds })),
    [{ name: "Parent", birthright: false, application: "lms", functionIds: [...approvedPhase20Functions] }]);
  assert.deepEqual((bootstrap.roles as RoleRow[]).filter((role) => role.id !== "role.parent").map((role) => ({ ...role, functionIds: role.functionIds.filter((id) => !approvedPhase17Functions.includes(id) && !approvedPhase19Functions.includes(id)) })), draft.roles);
  // Phase 19 adds My Week to both roles, Roll to Tutor and My Attendance to Student.
  assert.deepEqual((bootstrap.roles as RoleRow[]).filter((role) => role.id !== "role.parent").map((role) => [role.id, role.functionIds.filter((id) => approvedPhase19Functions.includes(id))]),
    [["role.student", ["function.timetable.sessions", "function.attendance.own"]], ["role.tutor", ["function.timetable.sessions", "function.attendance.roll"]]]);
  assert.deepEqual((bootstrap.roles as RoleRow[]).filter((role) => role.functionIds.some((id) => approvedPhase17Functions.includes(id))).map((role) => role.id), ["role.tutor"]);
  assert.deepEqual(bootstrap.functions.filter((fn) => !approvedPhase17Functions.includes(fn.id) && !approvedPhase19Functions.includes(fn.id) && !approvedPhase20Functions.includes(fn.id))
    .map((fn) => ({ ...fn, functionApiIds: fn.functionApiIds.filter((id) => oldIds.has(id)) })), draft.functions);
  assert.deepEqual(bootstrap.functionApis.filter((api) => oldIds.has(api.id)).map((api) =>
    api.id === "function.dashboard.dashboard.api.01" ? { ...api, url: "GET:/api/v1/current_user/effective_access" } : api), draft.functionApis);
});
