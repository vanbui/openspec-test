import assert from "node:assert/strict";
import test from "node:test";
import { contactPendingIds, serveAdminEnrolments, ADMIN_ENROLMENTS_OPERATION as operation } from "../src/lms/admin/enrolments/reads";
import { evaluateFunctionApiGate, type GateState } from "../src/platform/function-api-gate";
import scope from "../src/policies/lms-record-scope";
import cache from "../src/middlewares/lms-admin-cache";
import { validateLmsInput, validateLmsValue, LMS_SCHEMAS } from "../src/lms/http/schemas";

const id = (name: string) => name.padEnd(24, "0");
const ENROLMENT = "api::lms-enrolment.lms-enrolment";
const rows = [
  { documentId: id("b"), firstName: "Ada", lastName: "North", enrolmentStatus: "PENDING", lifecycleStatus: "APPLICANT", pendingContacts: [{ reason: "SECRET" }], academicPeriod: { documentId: id("term"), name: "Term" }, subjectLevel: { documentId: id("level"), displayName: "English Grade 3" }, lmsClass: { documentId: id("class"), className: "Class" }, campus: { documentId: id("north"), name: "North", token: "SECRET" }, updatedAt: "2026-12-01T00:00:00Z", contactEmail: "SECRET" },
  { documentId: id("a"), firstName: "Ada", lastName: "South", enrolmentStatus: "REJECTED", campus: { documentId: id("south"), name: "South" }, updatedAt: "2026-12-01T00:00:00Z", provisionedUser: { documentId: id("user"), displayName: "Learner", password: "SECRET" }, tutorFeedback: "SECRET" },
];

async function harness() {
  const calls: { method: string; args: Record<string, unknown> }[] = [];
  let referenceExists = true;
  const host = { documents: () => ({ findMany: async () => [] }), db: {
    dialect: { client: "sqlite" },
    metadata: { get: () => ({ tableName: "custom_enrolments", attributes: { id: { columnName: "pk" }, pendingContacts: { columnName: "contact_json" } } }) },
    getConnection: (table: string) => ({ select: (column: string) => ({ whereRaw: async (sql: string, bindings: string[]) => {
      assert.equal(table, "custom_enrolments"); assert.equal(column, "pk"); assert.deepEqual(bindings, ["contact_json"]);
      assert.match(sql, /COALESCE\(json_array_length/); return [{ pk: 1 }];
    } }) }),
    query: (uid: string) => ({
    findOne: async () => uid === "api::idambox-user.idambox-user" ? { id: 1, documentId: id("admin"), accountStatus: "active", grantsGeneration: 0 }
      : referenceExists ? { documentId: id("reference") } : null,
    findMany: async (args: Record<string, unknown>) => {
      if (uid === "api::application.application") return [{ applicationStatus: "active" }];
      if (uid === "api::role.role") return (args.where as { birthright?: unknown }).birthright ? []
        : [{ name: "LMS Administrator", birthright: false, functions: [{ functionApis: [{ url: operation }] }] }];
      assert.equal(uid, ENROLMENT); calls.push({ method: "findMany", args }); return rows;
    },
    count: async (args: Record<string, unknown>) => { assert.equal(uid, ENROLMENT); calls.push({ method: "count", args }); return 2; },
  }) } };
  const state: GateState = { idamboxUser: { documentId: id("admin") }, idamboxClient: { application: "lms", clientId: "lms-test" } };
  assert.equal((await evaluateFunctionApiGate(host as never, state, { application: "lms", operation })).ok, true);
  assert.equal(await scope({ state }, { operation }, { strapi: host } as never), true);
  return { host, state, calls, setReference: (exists: boolean) => { referenceExists = exists; } };
}

async function enabled(run: () => Promise<void>) {
  const saved = process.env.IDAMBOX_APP_LMS_ENABLED;
  process.env.IDAMBOX_APP_LMS_ENABLED = "true";
  try { await run(); } finally { if (saved === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED; else process.env.IDAMBOX_APP_LMS_ENABLED = saved; }
}

test("safe explicit projection, shared count/page filters and database ordering", () => enabled(async () => {
  const { host, state, calls } = await harness();
  const value = await serveAdminEnrolments(host as never, { state, query: { status: "PENDING", campusId: id("north"), q: "Ada", page: "2", pageSize: "1" }, request: { body: {} } });
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0].args.where, calls[1].args.where);
  assert.deepEqual(calls[0].args.where, { enrolmentStatus: "PENDING", campus: { documentId: id("north") }, $or: [{ firstName: { $containsi: "Ada" } }, { lastName: { $containsi: "Ada" } }] });
  assert.deepEqual(calls[1].args.orderBy, [{ createdAt: "desc" }, { documentId: "desc" }]);
  assert.equal(calls[1].args.offset, 1); assert.equal(calls[1].args.limit, 1);
  assert.equal(JSON.stringify(value).includes("SECRET"), false);
  validateLmsValue(LMS_SCHEMAS.LmsAdminPortalListEnrolmentsResponse, value);
}));

test("default pagination and out of range page preserve count without fetching rows", () => enabled(async () => {
  const { host, state, calls } = await harness();
  const defaults = await serveAdminEnrolments(host as never, { state });
  assert.deepEqual(defaults.pagination, { page: 1, pageSize: 25, total: 2, hasMore: false });
  calls.length = 0;
  const value = await serveAdminEnrolments(host as never, { state, query: { page: "100000", pageSize: "100" } });
  assert.deepEqual(value.data, []); assert.equal(value.pagination.total, 2); assert.equal(calls.length, 1);
}));

test("service refuses forged state before reading records", async () => {
  await assert.rejects(() => serveAdminEnrolments({} as never, { state: { admin: true } as never }), { status: 403 });
});

test("invalid query never reaches count or records; foreign references stay uniformly refused", () => enabled(async () => {
  const { host, state, calls, setReference } = await harness();
  for (const query of [{ page: "0" }, { pageSize: "101" }, { unknown: "x" }, { q: "a".repeat(121) }, { campusId: "1" },
    { contactPending: "1" }, { lifecycleStatus: "invalid" }]) {
    await assert.rejects(() => serveAdminEnrolments(host as never, { state, query }), { status: 400 });
  }
  setReference(false);
  for (const key of ["campusId", "classId", "academicPeriodId"]) {
    await assert.rejects(() => serveAdminEnrolments(host as never, { state, query: { [key]: id("foreign") } }), { status: 404, message: "LMS record was not found." });
  }
  assert.deepEqual(calls, []);
}));

test("query booleans are exact and duplicates remain refused", () => {
  for (const value of ["true", "false"]) {
    const input = validateLmsInput("lms/admin-list-enrolments", { query: { contactPending: value }, querystring: `contactPending=${value}` });
    assert.equal((input.query as { contactPending: boolean }).contactPending, value === "true");
  }
  assert.throws(() => validateLmsInput("lms/admin-list-enrolments", { query: { contactPending: "true" }, querystring: "contactPending=true&contactPending=false" }), { status: 400 });
});

test("no-store surrounds early refusal, downstream replacement and thrown errors", async () => {
  for (const error of [false, true]) {
    const headers = new Map<string, string>();
    const ctx = { path: "/api/v1/lms/admin/enrolments", set: (key: string, value: string) => { headers.set(key, value); } };
    const run = () => cache()(ctx, async () => { assert.equal(headers.get("Cache-Control"), "private, no-store"); ctx.set("Cache-Control", "public"); if (error) throw new Error("refused"); });
    if (error) await assert.rejects(run, /refused/); else await run();
    assert.equal(headers.get("Cache-Control"), "private, no-store");
  }
  const headers: string[] = [];
  await cache()({ path: "/api/v1/lms/classes", set: (_key, value) => { headers.push(value); } }, async () => {});
  assert.deepEqual(headers, []);
});


test("installed lifecycle, class, period and contact filters precede both count and page", () => enabled(async () => {
  const { host, state, calls } = await harness();
  const result = await serveAdminEnrolments(host as never, { state, query: { lifecycleStatus: "APPLICANT", classId: id("class"), academicPeriodId: id("term"), contactPending: "true" } });
  assert.deepEqual(calls[0].args.where, { lifecycleStatus: "APPLICANT", lmsClass: { documentId: id("class") }, academicPeriod: { documentId: id("term") }, id: { $in: [1] } });
  assert.deepEqual(calls[1].args.where, calls[0].args.where);
  assert.equal(result.data[0].contactPending, true);
  assert.equal(result.data[0].lifecycleStatus, "APPLICANT");
  assert.equal(result.data[0].lmsClass?.name, "Class");
  assert.equal(result.data[0].subjectLevel?.name, "English Grade 3");
  assert.equal(JSON.stringify(result).includes("SECRET"), false);
  validateLmsValue(LMS_SCHEMAS.LmsAdminPortalListEnrolmentsResponse, result);
  calls.length = 0;
  await serveAdminEnrolments(host as never, { state, query: { contactPending: "false" } });
  assert.deepEqual(calls[0].args.where, { id: { $in: [1] } });
}));

test("contact cardinality SQL uses dialect and physical metadata, never personal JSON", async () => {
  for (const client of ["sqlite", "postgres"]) for (const pending of [true, false]) {
    const host = { db: { dialect: { client }, metadata: { get: () => ({ tableName: "custom", attributes: {id: {columnName: "pk"}, pendingContacts: {columnName: "private_json"}}}) },
      getConnection: (table: string) => ({ select: (column: string) => ({ whereRaw: async (sql: string, bindings: string[]) => {
        assert.equal(table, "custom"); assert.equal(column, "pk"); assert.deepEqual(bindings, ["private_json"]);
        assert.equal(sql, `COALESCE(${client === "postgres" ? "jsonb_array_length" : "json_array_length"}(??), 0) ${pending ? ">" : "="} 0`);
        return [{pk: 7}];
      } }) }) } };
    assert.deepEqual(await contactPendingIds(host as never, pending), [7]);
  }
});
