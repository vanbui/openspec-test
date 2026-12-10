import assert from "node:assert/strict";
import { test } from "node:test";
import { bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";
import { auditActor } from "./helpers/lms-admin-admission";
import { lifecycleFixture } from "./helpers/lms-admin-lifecycle-fixture";
import type { Core } from "@strapi/strapi";
import { LMS_ADMIN_ACTIONS, lmsFeatures, registerLmsAdminExtensionRoutes, startLmsAdminExtensionActions } from "../src/lms/admin/extensions";
import { registerLmsHistoryRoute, startLmsHistoryAction } from "../src/lms/family/admin";
import { startLmsExamLinkActions, registerLmsExamLinkRoutes } from "../src/lms/admin/exam-links";

async function withFlag(enabled: boolean, run: () => Promise<void>) {
  const saved = process.env.IDAMBOX_APP_LMS_ENABLED;
  process.env.IDAMBOX_APP_LMS_ENABLED = String(enabled);
  try { await run(); } finally { if (saved === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED; else process.env.IDAMBOX_APP_LMS_ENABLED = saved; }
}
function hostDouble() {
  const actions: { uid: string; pluginName: string; section: string; subCategory: string }[] = [];
  const routes: { routes: { path: string; config: { policies: unknown[] } }[] }[] = [];
  const host = { service: () => ({ actionProvider: { registerMany: async (values: typeof actions) => { actions.push(...values); } } }),
    server: { use: () => undefined, routes: (value: typeof routes[number]) => { routes.push(value); } } } as unknown as Core.Strapi;
  return { host, actions, routes };
}
test("LMS off registers no new action or route", async () => withFlag(false, async () => {
  const { host, actions, routes } = hostDouble();
  startLmsAdminExtensionActions(host); startLmsExamLinkActions(host); startLmsHistoryAction(host);
  await registerLmsAdminExtensionRoutes(host); await registerLmsExamLinkRoutes(host); await registerLmsHistoryRoute(host);
  assert.deepEqual(actions, []); assert.deepEqual(routes, []);
  assert.throws(() => lmsFeatures({ state: {} }), { status: 404 });
}));
test("LMS on retains six exact named actions out of the ten historical actions and separately protected routes", async () => withFlag(true, async () => {
  const { host, actions, routes } = hostDouble();
  startLmsAdminExtensionActions(host); startLmsExamLinkActions(host); startLmsHistoryAction(host);
  await registerLmsAdminExtensionRoutes(host); await registerLmsExamLinkRoutes(host); await registerLmsHistoryRoute(host);
  const historical = [
    "admin::lms.online-test.author", "admin::lms.online-test.import", "admin::lms.offline-exam.import",
    "admin::lms.test-assignment.manage", "admin::lms.exam-link.send", "admin::lms.enrolment.approve",
    "admin::lms.sessions.generate", "admin::lms.sessions.change", "admin::lms.families.manage", "admin::lms.learner-history.read",
  ];
  assert.equal(historical.length, 10);
  const retained = historical.map(action => action === "admin::lms.exam-link.send" ? "admin::lms.module-exam-link.send" : action).filter(action => !["admin::lms.enrolment.approve", "admin::lms.families.manage", "admin::lms.sessions.generate", "admin::lms.sessions.change"].includes(action)).sort();
  assert.deepEqual(actions.map(a => `admin::${a.uid}`).sort(), retained);
  assert.deepEqual(LMS_ADMIN_ACTIONS.slice().sort(), retained);
  assert.ok(actions.every(a => a.section === "plugins" && a.subCategory === "LMS" && a.pluginName === "admin"));
  assert.equal(LMS_ADMIN_ACTIONS.includes("admin::lms.enrolment.approve"), false);
  const mounted = routes.flatMap(r => r.routes);
  // There is no historical class CRUD action to retire. Timetable operations now use the served portal boundary.
  assert.equal(actions.some(a => /class.*(?:manage|create|update|delete|tutor|student)/i.test(a.uid)), false);
  assert.equal(mounted.some(r => /^\/classes(?:\/[^/]+)?(?:\/(?:tutors|students))?$/.test(r.path)), false);
  assert.equal(mounted.some(r => r.path.startsWith("/enrolments/")), false);
  assert.deepEqual(mounted.filter(r => !r.path.startsWith("/online-tests")).map(r => r.path).sort(), ["/features", "/offline-exams/assignment-state", "/offline-exams/confirm", "/offline-exams/recognize", "/module-test-assignments", "/module-test-assignments", "/module-test-assignments/:assignmentId/exam-link", "/module-test-assignments/:assignmentId/revoke",
    "/learners/:studentId/history"].sort());
  for (const route of mounted) assert.ok(route.config.policies.includes("admin::isAuthenticatedAdmin"));
}));
test("features requires an authenticated admin with at least one LMS action", async () => withFlag(true, async () => {
  assert.throws(() => lmsFeatures({ state: { userAbility: { can: () => true } } }), { status: 401 });
  assert.throws(() => lmsFeatures({ state: { session: { id: "session" }, userAbility: { can: () => false } } }), { status: 403 });
  const ctx = { state: { session: { id: "session" }, userAbility: { can: (action: string): boolean => action === "admin::lms.online-test.author" } }, body: undefined as unknown };
  lmsFeatures(ctx); assert.deepEqual(ctx.body, { data: { enabled: true, actions: ["admin::lms.online-test.author"] } });
  const retired = { state: { session: { id: "session" }, userAbility: { can: (action: string): boolean => action === "admin::lms.enrolment.approve" } } };
  assert.throws(() => lmsFeatures(retired), { status: 403 });
  retired.state.userAbility.can = action => action === "admin::lms.families.manage";
  assert.throws(() => lmsFeatures(retired), { status: 403 });
  for (const action of ["admin::lms.sessions.generate", "admin::lms.sessions.change"]) {
    retired.state.userAbility.can = candidate => candidate === action;
    assert.throws(() => lmsFeatures(retired), { status: 403 });
  }
  retired.state.userAbility.can = action => action === "admin::lms.learner-history.read";
  lmsFeatures(retired);
  assert.deepEqual((retired as typeof retired & { body: unknown }).body, { data: { enabled: true, actions: ["admin::lms.learner-history.read"] } });
  ctx.state.userAbility.can = () => true;
  lmsFeatures(ctx); assert.deepEqual(ctx.body, { data: { enabled: true, actions: [...LMS_ADMIN_ACTIONS] } });
}));


// Host-only HTTP proof: a genuine platform superuser reaches the guarded Content Manager route.
// Positive scalar/MODULE controls prevent a blanket plugin denial from masquerading as operational safety.
test("Content Manager class operational writes refuse while platform and MODULE authoring remain admitted", { timeout: 600_000 }, async t => {
  let runtime: Awaited<ReturnType<typeof bootLmsEndpointRuntime>> | undefined;
  let restore: (() => void) | undefined;
  try {
    runtime = await bootLmsEndpointRuntime("admin_class_cm");
    const host = runtime.strapi, f = await lifecycleFixture(host);
    restore = f.restore;
    const role = await host.db.query("admin::role").findOne({ where: { code: "strapi-super-admin" } }); assert.ok(role);
    const user = await host.db.query("admin::user").create({ data: { firstname: "Class", lastname: "Reviewer",
      email: "class-platform-reviewer@example.test", isActive: true, roles: [role.id] } });
    const refresh = await host.sessionManager("admin").generateRefreshToken(String(user.id), "class-content-manager", { type: "session" });
    const access = await host.sessionManager("admin").generateAccessToken(refresh.token); assert.ok("token" in access);
    const headers = { Authorization: `Bearer ${access.token}`, "Content-Type": "application/json" };
    const request = (uid: string, id: string, data?: unknown) => runtime!.request(`/content-manager/collection-types/${uid}${id ? `/${id}` : ""}`,
      { method: data === undefined ? "GET" : id ? "PUT" : "POST", headers, ...(data === undefined ? {} : { body: JSON.stringify(data) }) });
    const read = await request(f.CLASS, f.cls.documentId); assert.equal(read.status, 200, await read.clone().text());
    const scalar = await request(f.CLASS, f.cls.documentId, { description: "Retained platform scalar authoring" });
    assert.equal(scalar.status, 200, await scalar.clone().text());
    // Generate through admitted services: guarded sessions cannot be fixture-created directly.
    await host.documents("api::lms-academic-period.lms-academic-period").update({ documentId: f.period.documentId,
      data: { startDate: "2099-06-01T00:00:00.000Z", endDate: "2099-06-07T00:00:00.000Z" } });
    const timetable = f.load("lms/admin/timetable/service") as typeof import("../src/lms/admin/timetable/service");
    const modules = { context: f.load("lms/audit/admin-context"), gate: f.load("platform/function-api-gate"), scope: f.load("policies/lms-record-scope") };
    const generator = await f.serviceAdministrator("Administrator One", "cm-session-generator@example.test");
    const cls = await host.db.query(f.CLASS).findOne({ where: { documentId: f.cls.documentId } });
    const generated = await timetable.generateAdminSessions(host, await auditActor(host, generator.documentId, modules, timetable.GENERATE_SESSIONS,
      undefined, { classId: f.cls.documentId }), f.cls.documentId, { ...f.input(cls), weekday: 1, startTime: "09:00", durationMinutes: 60, campusId: f.campus.documentId });
    assert.ok(generated.data.createdIds.length > 0); // A real session freezes class references.
    const otherCampus = await f.create("api::lms-campus.lms-campus", { name: "Content Manager other campus", code: "CM-OTHER" });
    const otherPeriod = await f.create("api::lms-academic-period.lms-academic-period", { year: 2099, periodType: "TERM", sequence: 4 });
    const subject = await f.create("api::lms-subject.lms-subject", { name: "Content Manager other subject" });
    const level = await f.create("api::lms-level.lms-level", { name: "Content Manager other level", value: 97 });
    const otherSubject = await f.create("api::lms-subject-level.lms-subject-level", { subject: subject.documentId, level: level.documentId });
    const person = await f.serviceAdministrator("Administrator Two", "class-cm-tutor@example.test");
    const state = async () => {
      const row = await host.db.query(f.CLASS).findOne({ where: { documentId: f.cls.documentId }, populate: ["campus", "academicPeriod", "subjectLevel", "tutors", "students"] });
      return { ...row, ...Object.fromEntries(["campus", "academicPeriod", "subjectLevel"].map(key => [key, row[key]?.documentId ?? null])),
        tutors: row.tutors.map((p: any) => p.documentId).sort(), students: row.students.map((p: any) => p.documentId).sort(), events: await f.events(f.cls.documentId) };
    };
    await t.test("operational fields reach guard refusals and leave class scalars, relation ids and events unchanged", async () => {
      for (const [field, target] of [["students", person], ["tutors", person], ["campus", otherCampus], ["academicPeriod", otherPeriod], ["subjectLevel", otherSubject]] as const) {
        const before = await state();
        // Document identifiers only: the LMS relation rule refuses numeric-id connects before any operational guard.
        // Single-parent references use set (connect would leave two parents and hit the required-relation rule first).
        const value = ["students", "tutors"].includes(field) ? { connect: [{ documentId: target.documentId }] } : { set: [{ documentId: target.documentId }] };
        const response = await request(f.CLASS, f.cls.documentId, { [field]: value });
        assert.ok([400, 403, 409].includes(response.status), `${field}: ${response.status} ${await response.clone().text()}`);
        assert.match(await response.text(), /LMS_MEMBERSHIP_WRITE_FORBIDDEN|LMS_OPERATIONAL_WRITE_FORBIDDEN|CLASS_REFERENCES_IMMUTABLE/);
        assert.deepEqual(await state(), before);
      }
    });
    await t.test("Content Manager entrance lists, exact reads and raw/bulk/inverse writes cannot bypass MODULE split", async () => {
      const TEST = "api::lms-online-test.lms-online-test", ASSIGN = "api::lms-online-test-assignment.lms-online-test-assignment";
      const entrance = await f.create(TEST, { title: "A entrance excluded", testType: "ENTRANCE", deliveryMode: "ONLINE", subjectLevel: f.subjectLevel.documentId });
      const learner = await f.waitlist();
      const assignment = await f.create(ASSIGN, { student: learner.provisionedUser.documentId, onlineTest: entrance.documentId });
      const before = async () => ({ test: await host.db.query(TEST).findOne({ where: { id: entrance.id } }),
        assignment: await host.db.query(ASSIGN).findOne({ where: { id: assignment.id }, populate: ["onlineTest", "student"] }),
        count: await host.db.query(ASSIGN).count(), events: await host.db.query("api::lms-event-log.lms-event-log").count() });
      const snapshot = await before();
      for (const [uid, target] of [[TEST, entrance], [ASSIGN, assignment]] as const) {
        assert.equal((await request(uid, target.documentId)).status, 404);
        assert.equal((await request(uid, target.documentId, { title: "Forbidden" })).status, 404);
        const listed = await runtime!.request(`/content-manager/collection-types/${uid}?page=1&pageSize=1`, { headers });
        assert.equal(listed.status, 200, await listed.clone().text());
        const body = await listed.json() as { results: { documentId: string }[]; pagination: { total: number } };
        assert.ok(body.results.every(row => row.documentId !== target.documentId));
        const where = uid === TEST ? { testType: "MODULE" } : { onlineTest: { testType: "MODULE" } };
        assert.equal(body.pagination.total, await host.db.query(uid).count({ where }));
      }
      const forged = await request(TEST, "", { title: "Forbidden create", testType: "ENTRANCE", subjectLevel: f.subjectLevel.documentId });
      assert.ok([400, 403, 404].includes(forged.status), await forged.clone().text());
      const manager = host.db.entityManager as any;
      const raw = () => (host.requestContext as any).run({ path: `/content-manager/collection-types/${TEST}`, state: { user } }, async () => {
        const reject = async (work: () => Promise<unknown>) => assert.rejects(work, /LMS_MODULE_AUTHORING_ONLY|LMS_BULK_WRITE_FORBIDDEN|bulk/i);
        await reject(() => host.db.query(TEST).update({ where: { id: entrance.id }, data: { title: "Raw bypass" } }));
        await reject(() => host.db.query(TEST).updateMany({ where: { id: entrance.id }, data: { title: "Bulk bypass" } }));
        await reject(() => host.db.query(TEST).createMany({ data: [{ title: "Bulk entrance", testType: "ENTRANCE" }] }));
        await reject(() => manager.updateRelations(TEST, entrance.id, { subjectLevel: { set: [] } }));
        await reject(() => manager.updateRelations(ASSIGN, assignment.id, { onlineTest: { disconnect: [entrance.id] } }));
        // Discover the real inverse from metadata rather than assuming its field name.
        const attributes = host.db.metadata.get("api::idambox-user.idambox-user").attributes as Record<string, any>;
        for (const [field, attribute] of Object.entries(attributes)) if (attribute.target === ASSIGN) {
          await reject(() => manager.updateRelations("api::idambox-user.idambox-user", learner.provisionedUser.id, { [field]: { connect: [assignment.id] } }));
        }
      });
      await raw(); assert.deepEqual(await before(), snapshot);
    });
    await t.test("MODULE content authoring still succeeds through the same authenticated plugin", async () => {
      const response = await request("api::lms-module.lms-module", "", { title: "Retained class MODULE authoring", moduleType: "LESSON", orderIndex: 98,
        lmsClass: { connect: [{ documentId: f.cls.documentId }] } });
      assert.ok([200, 201].includes(response.status), await response.clone().text());
      assert.equal(await host.db.query("api::lms-module.lms-module").count({ where: { title: "Retained class MODULE authoring", lmsClass: { documentId: f.cls.documentId } } }), 1);
    });
  } finally { restore?.(); await runtime?.close(); }
});
