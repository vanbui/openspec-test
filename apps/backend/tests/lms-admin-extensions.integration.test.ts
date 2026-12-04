import assert from "node:assert/strict";
import { test } from "node:test";
import type { Core } from "@strapi/strapi";
import { LMS_ADMIN_ACTIONS, lmsFeatures, registerLmsAdminExtensionRoutes, startLmsAdminExtensionActions } from "../src/lms/admin/extensions";
import { registerLmsTimetableRoutes, startLmsTimetableActions } from "../src/lms/timetable/admin";
import { registerLmsFamilyRoutes, startLmsFamilyActions } from "../src/lms/family/admin";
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
  startLmsAdminExtensionActions(host); startLmsExamLinkActions(host); startLmsTimetableActions(host); startLmsFamilyActions(host);
  await registerLmsAdminExtensionRoutes(host); await registerLmsExamLinkRoutes(host); await registerLmsTimetableRoutes(host); await registerLmsFamilyRoutes(host);
  assert.deepEqual(actions, []); assert.deepEqual(routes, []);
  assert.throws(() => lmsFeatures({ state: {} }), { status: 404 });
}));
test("LMS on composes exactly nine new actions (five, the two Phase 19 timetable actions and the two Phase 20 family actions) and separately protected routes", async () => withFlag(true, async () => {
  const { host, actions, routes } = hostDouble();
  startLmsAdminExtensionActions(host); startLmsExamLinkActions(host); startLmsTimetableActions(host); startLmsFamilyActions(host);
  await registerLmsAdminExtensionRoutes(host); await registerLmsExamLinkRoutes(host); await registerLmsTimetableRoutes(host); await registerLmsFamilyRoutes(host);
  assert.deepEqual(actions.map(a => `admin::${a.uid}`).sort(), LMS_ADMIN_ACTIONS.filter(a => a !== "admin::lms.enrolment.approve").slice().sort());
  assert.ok(actions.every(a => a.section === "plugins" && a.subCategory === "LMS" && a.pluginName === "admin"));
  const mounted = routes.flatMap(r => r.routes);
  assert.deepEqual(mounted.filter(r => !r.path.startsWith("/online-tests")).map(r => r.path).sort(), ["/features", "/offline-exams/assignment-state", "/offline-exams/confirm", "/offline-exams/recognize", "/test-assignments", "/test-assignments", "/test-assignments/:assignmentId/exam-link", "/test-assignments/:assignmentId/revoke",
    "/classes/:classId/sessions/generate", "/sessions/:sessionId/cancel", "/sessions/:sessionId/move", "/sessions/:sessionId/make-up",
    "/learners", "/learners/:studentId/family", "/learners/:studentId/guardians", "/guardian-links/:linkId/revoke", "/learners/:studentId/consents", "/learners/:studentId/history"].sort());
  for (const route of mounted) assert.ok(route.config.policies.includes("admin::isAuthenticatedAdmin"));
}));
test("features requires an authenticated admin with at least one LMS action", async () => withFlag(true, async () => {
  assert.throws(() => lmsFeatures({ state: { userAbility: { can: () => true } } }), { status: 401 });
  assert.throws(() => lmsFeatures({ state: { session: { id: "session" }, userAbility: { can: () => false } } }), { status: 403 });
  const ctx = { state: { session: { id: "session" }, userAbility: { can: (action: string): boolean => action === "admin::lms.enrolment.approve" } }, body: undefined as unknown };
  lmsFeatures(ctx); assert.deepEqual(ctx.body, { data: { enabled: true, actions: ["admin::lms.enrolment.approve"] } });
  ctx.state.userAbility.can = () => true;
  lmsFeatures(ctx); assert.deepEqual(ctx.body, { data: { enabled: true, actions: [...LMS_ADMIN_ACTIONS] } });
}));
