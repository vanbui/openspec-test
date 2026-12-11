import assert from "node:assert/strict";
import { test } from "node:test";
import { canOffer, failureMessage, failureStatus, parseFeatures } from "../src/admin/lms/decisions";
import { fetchError } from "./helpers/admin-fetch-error";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
const AUTHOR_ACTION = "admin::lms.online-test.author";
const backend = path.resolve(__dirname, "../../..");

test("features fail closed until the server returns an enabled action list", () => {
  for (const value of [undefined, null, {}, { data: { enabled: false, actions: [AUTHOR_ACTION] } }, { data: { enabled: true, actions: [4] } }]) assert.equal(parseFeatures(value), null);
  assert.equal(canOffer(null, AUTHOR_ACTION), false);
  assert.equal(canOffer(parseFeatures({ data: { enabled: true, actions: [] } }), AUTHOR_ACTION), false);
  assert.equal(canOffer(parseFeatures({ data: { enabled: true, actions: [AUTHOR_ACTION] } }), AUTHOR_ACTION), true);
});
test("failure status and message come from the real FetchError shape", () => {
  const conflict = fetchError(409, "LMS_ENROLMENT_ADMIN_RESOLUTION_REQUIRED: resolve the identity first.");
  assert.equal(failureStatus(conflict), 409);
  assert.equal(failureMessage(conflict), "LMS_ENROLMENT_ADMIN_RESOLUTION_REQUIRED: resolve the identity first.");
  assert.equal(failureMessage(fetchError(400)), undefined);
  assert.equal(failureMessage(fetchError(400, "   ")), undefined);
  // Fallback only when the error carries no status of its own.
  assert.equal(failureStatus({ response: { status: 409 } }), 409);
  assert.equal(failureStatus(Object.assign(new Error("x"), { status: 503, response: { status: 409 } })), 503);
  for (const value of [null, undefined, "409", 409, {}, { status: "409" }, { status: 99 }, { status: 600 }, { status: 409.5 }, { response: { status: Number.NaN } }]) {
    assert.equal(failureStatus(value), undefined);
  }
  for (const value of [null, {}, { response: { data: { error: { message: 7 } } } }]) assert.equal(failureMessage(value), undefined);
});


test("admin keeps authoring, import, math UI without the retired approval/password injection", () => {
  const app = readFileSync(path.join(backend, "src/admin/app.tsx"), "utf8");
  for (const retained of ["math-markdown", "math-markdown-inline", "admin::lms.online-test.author", "admin::lms.offline-exam.import"]) assert.ok(app.includes(retained), retained);
  for (const retired of ["SessionPanel", "session-panel", "LMS timetable", "/plugins/lms/timetable", "admin::lms.sessions.generate", "admin::lms.sessions.change", "approval-panel", "EnrolmentPanel", "admin::lms.enrolment.approve", "admin::lms.families.manage"]) assert.equal(app.includes(retired), false, retired);
  assert.equal(existsSync(path.join(backend, "src/admin/lms/approval-panel.tsx")), false);
  const startup = readFileSync(path.join(backend, "src/index.ts"), "utf8");
  for (const retired of ["startLmsEnrolmentApprovalAction", "registerLmsEnrolmentApprovalRoute"]) assert.equal(startup.includes(retired), false);
  assert.ok(startup.includes("readPasswordSetupLifespanHours()"));
});

test("history retires and the content-manager read hook has one stable registration", () => {
  const startup = readFileSync(path.join(backend, "src/index.ts"), "utf8");
  for (const retired of ["startLmsFamilyActions", "registerLmsFamilyRoutes", "startLmsHistoryAction", "registerLmsHistoryRoute", "registerLearnerRecordReadHook"]) assert.equal(startup.includes(retired), false, retired);
  const history = readFileSync(path.join(backend, "src/lms/family/admin.ts"), "utf8");
  for (const retired of ["admin::lms.learner-history.read", '"/learners/:studentId/history"', "registerLearnerRecordReadHook"]) assert.equal(history.includes(retired), false, retired);
  const register = readFileSync(path.join(backend, "src/lms/register.ts"), "utf8");
  assert.equal(register.match(/registerLearnerRecordReadHook\(strapi\)/g)?.length, 1);
  assert.equal(startup.match(/registerLmsModel\(strapi\)/g)?.length, 1);
  assert.ok(register.includes('from "./family/access-events"'));
  const access = readFileSync(path.join(backend, "src/lms/family/access-events.ts"), "utf8");
  assert.equal(access.match(/export function registerLearnerRecordReadHook/g)?.length, 1);
  assert.ok(access.includes('startsWith("/content-manager/")'));
});

test("timetable page, panel, exports and startup retire while served routes and class reads remain", () => {
  for (const file of ["src/admin/lms/timetable/page.tsx", "src/admin/lms/timetable/session-panel.tsx", "src/admin/lms/timetable/state.ts", "src/lms/timetable/admin.ts"]) assert.equal(existsSync(path.join(backend, file)), false, file);
  assert.doesNotMatch(readFileSync(path.join(backend, "src/admin/lms/pages.tsx"), "utf8"), /Timetable|timetable/);
  assert.doesNotMatch(readFileSync(path.join(backend, "src/index.ts"), "utf8"), /startLmsTimetableActions|registerLmsTimetableRoutes/);
  const routes = readFileSync(path.join(backend, "src/api/lms-session/routes/admin.ts"), "utf8");
  for (const path of ["/v1/lms/admin/sessions", "/sessions/generate", "/cancel", "/move", "/make_up"]) assert.ok(routes.includes(path), path);
  assert.ok(readFileSync(path.join(backend, "src/lms/timetable/sessions.ts"), "utf8").includes("export async function serveListSessions"));
});

test("assignment page and learner injections retire while MODULE authoring/import/math remain", () => {
  assert.equal(existsSync(path.join(backend, "src/admin/lms/test-assignments/page.tsx")), false);
  for (const file of ["src/admin/app.tsx", "src/admin/lms/pages.tsx"]) assert.doesNotMatch(readFileSync(path.join(backend, file), "utf8"), /Assignments|test-assignments|injectComponent/);
  const author = readFileSync(path.join(backend, "src/admin/lms/authoring/page.tsx"), "utf8");
  assert.doesNotMatch(author, /value="entrance"|Subject level/);
  for (const token of ["Import DOCX", "Module", "api.save"]) assert.ok(author.includes(token), token);
});

test("MODULE admin guard refuses raw, bulk and inverse ENTRANCE writes before persistence", async () => {
  const { registerModuleAdminGuard } = await import("../src/lms/model/module-admin");
  const TEST = "api::lms-online-test.lms-online-test", ASSIGN = "api::lms-online-test-assignment.lms-online-test-assignment", USER = "api::idambox-user.idambox-user", QUESTION = "api::lms-online-test-question.lms-online-test-question";
  const entrance = { id: 1, documentId: "e".repeat(24), testType: "ENTRANCE" }, module = { id: 2, documentId: "m".repeat(24), testType: "MODULE" };
  const assignment = { id: 3, documentId: "a".repeat(24), onlineTest: entrance };
  let ctx = { path: "/content-manager/collection-types/anything" }, effects = 0;
  const subscriptions: any[] = [];
  const rows: Record<string, any[]> = { [TEST]: [entrance, module], [ASSIGN]: [assignment], [USER]: [{ id: 4, assignments: [assignment] }], [QUESTION]: [{ id: 5, onlineTest: entrance }] };
  const filter = (uid: string, where: any) => rows[uid].filter(row => !where || Object.entries(where).every(([key, value]) => row[key] === value));
  const manager = Object.fromEntries(["attachRelations", "updateRelations", "deleteRelations"].map(method => [method, async (..._args: unknown[]) => { effects++; }]));
  const host = { contentTypes: { [TEST]: { attributes: { questions: { target: QUESTION } } }, [QUESTION]: { attributes: { onlineTest: { target: TEST } } }, [ASSIGN]: { attributes: { onlineTest: { target: TEST } } }, [USER]: { attributes: { assignments: { target: ASSIGN } } } },
    requestContext: { get: () => ctx }, db: { entityManager: manager, lifecycles: { subscribe: (value: any) => subscriptions.push(value) },
      query: (uid: string) => ({ findOne: async ({ where }: any) => filter(uid, where)[0], findMany: async ({ where }: any) => filter(uid, where) }) } } as unknown as import("@strapi/strapi").Core.Strapi;
  registerModuleAdminGuard(host, error => error);
  const hooks = subscriptions[0];
  const event = (action: string, uid: string, data: unknown, where?: unknown) => ({ action, model: { uid }, params: { data, where } });
  const refused = { code: "LMS_MODULE_AUTHORING_ONLY" };
  await assert.rejects(hooks.beforeCreate(event("beforeCreate", TEST, { testType: "ENTRANCE" })), refused);
  await assert.rejects(hooks.beforeUpdate(event("beforeUpdate", TEST, { title: "changed" }, { id: 1 })), refused);
  await assert.rejects(hooks.beforeUpdateMany(event("beforeUpdateMany", TEST, { title: "changed" })), refused);
  await assert.rejects(hooks.beforeCreateMany(event("beforeCreateMany", ASSIGN, [{ onlineTest: 1 }])), refused);
  await assert.rejects(hooks.beforeUpdate(event("beforeUpdate", ASSIGN, { onlineTest: { set: [2] } }, { id: 3 })), refused);
  for (const method of ["attachRelations", "updateRelations", "deleteRelations"]) {
    await assert.rejects(manager[method](USER, 4, { assignments: { connect: [3] } }), refused);
    await assert.rejects(manager[method](ASSIGN, 3, { onlineTest: 2 }), refused);
    await assert.rejects(manager[method](TEST, 2, { questions: { connect: [5] } }), refused);
  }
  assert.equal(effects, 0);
  await hooks.beforeCreate(event("beforeCreate", TEST, { testType: "MODULE" }));
  await hooks.beforeUpdate(event("beforeUpdate", TEST, { title: "kept" }, { id: 2 }));
  await manager.updateRelations(TEST, 2, {}); assert.equal(effects, 1);
  // The same models remain available to independently guarded portal workflows and internal fixtures.
  for (const path of ["/api/v1/lms/admin/enrolments/x/placement_assignments", ""]) {
    ctx = { path };
    await hooks.beforeCreate(event("beforeCreate", TEST, { testType: "ENTRANCE" }));
    await manager.updateRelations(ASSIGN, 3, { onlineTest: 1 });
  }
  assert.equal(effects, 3);
});

test("Content Manager applies MODULE filters to lists and relation selectors before pagination", async () => {
  const { registerModuleContentManagerBoundary } = await import("../src/lms/admin/boundary");
  const previous = process.env.IDAMBOX_APP_LMS_ENABLED;
  const TEST = "api::lms-online-test.lms-online-test", ASSIGN = "api::lms-online-test-assignment.lms-online-test-assignment";
  let middleware: any;
  const host = { contentTypes: { [ASSIGN]: { attributes: { onlineTest: { target: TEST } } } },
    server: { use: (handler: any) => { middleware = handler; } }, db: { query: () => ({ findOne: async ({ where }: any) => where.documentId === "m".repeat(24) ? { id: 1 } : null }) } } as unknown as import("@strapi/strapi").Core.Strapi;
  registerModuleContentManagerBoundary(host);
  try {
    process.env.IDAMBOX_APP_LMS_ENABLED = "true";
    for (const path of [`/content-manager/collection-types/${TEST}`, `/content-manager/relations/${ASSIGN}/onlineTest`, `/content-manager/relations/${ASSIGN}/${"a".repeat(24)}/onlineTest`]) {
      const ctx = { path, method: "GET", query: { page: "2", pageSize: "1", filters: { title: "kept" } } };
      let next = 0; await middleware(ctx, () => { next++; }); assert.equal(next, 1);
      assert.deepEqual(ctx.query, { page: "2", pageSize: "1", filters: { $and: [{ title: "kept" }, { testType: "MODULE" }] } });
    }
    for (const flag of ["true", "false"]) {
      process.env.IDAMBOX_APP_LMS_ENABLED = flag;
      const ctx = { path: `/content-manager/collection-types/${TEST}/${"e".repeat(24)}`, method: "PUT", query: {}, status: 0 };
      await middleware(ctx, () => assert.fail("ENTRANCE must not reach Content Manager")); assert.equal(ctx.status, 404);
    }
  } finally { if (previous === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED; else process.env.IDAMBOX_APP_LMS_ENABLED = previous; }
});

test("retired assignment and history paths refuse before the admin SPA fallback with LMS on and off", async () => {
  const { registerLmsAdminPathBoundary } = await import("../src/lms/admin/boundary");
  let middleware: any;
  registerLmsAdminPathBoundary({ server: { use: (handler: any) => { middleware = handler; } } } as unknown as import("@strapi/strapi").Core.Strapi);
  const previous = process.env.IDAMBOX_APP_LMS_ENABLED;
  try {
    for (const flag of ["true", "false"]) {
      process.env.IDAMBOX_APP_LMS_ENABLED = flag;
      for (const path of [`/lms/learners/${"s".repeat(24)}/history`, "/lms/learners/invalid/history/", "/lms/test-assignments", `/lms/test-assignments/${"e".repeat(24)}/exam-link`, `/lms/test-assignments/${"m".repeat(24)}/revoke`]) {
        let drained = 0;
        const ctx = { path, status: 0, req: { resume: () => { drained++; } } };
        await middleware(ctx, () => assert.fail("retired path reached another router"));
        assert.equal(ctx.status, 404); assert.equal(drained, 1);
      }
    }
  } finally { if (previous === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED; else process.env.IDAMBOX_APP_LMS_ENABLED = previous; }
});
