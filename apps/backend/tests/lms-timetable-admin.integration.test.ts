import { seedMemberships } from "./helpers/lms-membership-fixture";
import assert from "node:assert/strict";
import test from "node:test";
import { bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
import { bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";
import { uat2Schedule } from "../src/bootstrap/seed-lms-uat2-term";
const CLASS = "api::lms-class.lms-class";
const SESSION = "api::lms-session.lms-session";
const PERIOD = "api::lms-academic-period.lms-academic-period";

test("UAT2 usual days read as weekday, 24-hour start and length", () => {
  assert.deepEqual(uat2Schedule("Tuesday 4:30–5:30 pm"), { weekday: 2, startTime: "16:30", durationMinutes: 60 });
  assert.deepEqual(uat2Schedule("Saturday 9:00–10:00 am"), { weekday: 6, startTime: "09:00", durationMinutes: 60 });
  assert.deepEqual(uat2Schedule("Thursday 5:00–6:30 pm"), { weekday: 4, startTime: "17:00", durationMinutes: 90 });
  assert.throws(() => uat2Schedule("Monday afternoon"), /LMS_UAT2_SCHEDULE_INVALID/);
});

for (const enabled of [true, false]) test(`retired timetable routes stay absent with former admin permissions (LMS ${enabled})`, { timeout: 600_000 }, async () => {
  let runtime: Awaited<ReturnType<typeof bootLmsEndpointRuntime>> | undefined;
  try {
    runtime = await bootLmsEndpointRuntime(`timetable_retired_${enabled}`, { IDAMBOX_APP_LMS_ENABLED: String(enabled) });
    const host = runtime.strapi;
    const provider = host.service("admin::permission").actionProvider;
    const actions = ["admin::lms.sessions.generate", "admin::lms.sessions.change"];
    for (const action of actions) assert.equal(provider.has(action), false, action);
    assert.equal(provider.has("admin::lms.online-test.author"), enabled);
    const role = await host.db.query("admin::role").findOne({ where: { code: "strapi-super-admin" } }); assert.ok(role);
    for (const action of actions) await host.db.query("admin::permission").create({ data: { action, role: role.id, conditions: [], properties: {}, actionParameters: {} } });
    const user = await host.db.query("admin::user").create({ data: { firstname: "Timetable", lastname: "Reviewer", email: "timetable-retired@example.test", isActive: true, roles: [role.id] } });
    const refresh = await host.sessionManager("admin").generateRefreshToken(String(user.id), "retired-timetable", { type: "session" });
    const access = await host.sessionManager("admin").generateAccessToken(refresh.token); assert.ok("token" in access);
    const headers = { Authorization: `Bearer ${access.token}`, "Content-Type": "application/json" };
    // Prove a real authenticated admin session before checking route absence.
    const me = await runtime.request("/admin/users/me", { headers }); assert.equal(me.status, 200, await me.clone().text());
    const before = await Promise.all([SESSION, "api::lms-attendance.lms-attendance", "api::lms-event-log.lms-event-log"].map(uid => host.db.query(uid as never).findMany({ orderBy: { id: "asc" } })));
    const id = "a".repeat(24);
    for (const path of [`/lms/classes/${id}/sessions/generate`, ...["cancel", "move", "make-up"].map(kind => `/lms/sessions/${id}/${kind}`)]) {
      const response = await runtime.request(path, { method: "POST", headers, body: JSON.stringify({ weekday: 1, startTime: "09:00", durationMinutes: 60, onlineLink: "https://example.test", changeNote: "Must not mutate" }) });
      assert.ok([404, 405].includes(response.status), `${path}: ${response.status} ${await response.clone().text()}`);
    }
    assert.deepEqual(await Promise.all([SESSION, "api::lms-attendance.lms-attendance", "api::lms-event-log.lms-event-log"].map(uid => host.db.query(uid as never).findMany({ orderBy: { id: "asc" } }))), before);
    const features = await runtime.request("/lms/features", { headers });
    if (enabled) assert.equal(features.status, 200);
    else assert.ok([404, 405].includes(features.status));
    if (enabled) {
      const advertised = await features.json() as { data: { actions: string[] } };
      for (const action of actions) assert.equal(advertised.data.actions.includes(action), false);
    }
  } finally { await runtime?.close(); }
});

// Approved 2026-12-09: Admin session versions must never be borrowed from a class or roll.
test("Admin session reads and changes expose the stored session version only", { timeout: 600_000 }, async () => {
  let runtime: Awaited<ReturnType<typeof bootLmsDomainRuntime>> | undefined;
  let restore: (() => void) | undefined;
  try {
    runtime = await bootLmsDomainRuntime("admin_session_version");
    const host = runtime.strapi;
    const { lifecycleFixture } = await import("./helpers/lms-admin-lifecycle-fixture");
    const { auditActor } = await import("./helpers/lms-admin-admission");
    const { randomUUID } = await import("node:crypto");
    const { assertLmsWireSchema } = await import("./helpers/lms-endpoint-runtime");
    const f = await lifecycleFixture(host);
    restore = f.restore;
    const service = f.load("lms/admin/timetable/service") as typeof import("../src/lms/admin/timetable/service");
    const reads = f.load("lms/admin/timetable/reads") as typeof import("../src/lms/admin/timetable/reads");
    const rolls = f.load("lms/admin/timetable/roll") as typeof import("../src/lms/admin/timetable/roll");
    const modules = { context: f.load("lms/audit/admin-context"), gate: f.load("platform/function-api-gate"), scope: f.load("policies/lms-record-scope") };
    const operator = await f.serviceAdministrator("Administrator One", "version-admin@example.test");
    const actor = (operation: string, params?: Record<string, string>, capture?: (state: unknown) => void) =>
      auditActor(host, operator.documentId, modules, operation, capture, params);
    await host.documents(PERIOD).update({ documentId: f.period.documentId, data: {
      startDate: "2099-06-01T00:00:00.000Z", endDate: "2099-06-30T00:00:00.000Z",
    } });
    await seedMemberships(host, () => host.documents(CLASS).update({ documentId: f.cls.documentId, data: { students: [f.admin.documentId] } } as never));
    const cls = await host.db.query(CLASS).findOne({ where: { documentId: f.cls.documentId } });
    const generated = await service.generateAdminSessions(host, await actor(service.GENERATE_SESSIONS, { classId: f.cls.documentId }), f.cls.documentId,
      { ...f.input(cls), weekday: 1, startTime: "09:00", durationMinutes: 60, campusId: f.campus.documentId });
    assert.ok(generated.data.createdIds.length >= 3);
    let state: unknown;
    await actor("GET:/api/v1/lms/admin/sessions", undefined, value => { state = value; });
    const listed = await reads.serveAdminSessions(host, { state, query: { from: "2099-06-01", to: "2099-06-30", classId: f.cls.documentId } } as never);
    assertLmsWireSchema({ $ref: "#/components/schemas/LmsAdminPortalListSessionsResponse" }, listed);
    for (const [index, kind] of (["move", "cancel", "make-up"] as const).entries()) {
      const session = listed.data.sessions[index];
      const stored = await host.db.query(SESSION).findOne({ where: { documentId: session.documentId } });
      assert.equal(session.updatedAt, new Date(stored.updatedAt).toISOString());
      const roll = await rolls.correctAdminSessionRoll(host, await actor(rolls.ADMIN_CORRECT_ROLL, { sessionId: session.documentId }), session.documentId,
        { requestId: randomUUID(), expectedUpdatedAt: null, reason: "Reviewed roll", entries: [{ studentId: f.admin.documentId, status: "PRESENT" }] });
      assert.ok(roll.data.updatedAt);
      const body = { requestId: randomUUID(), expectedUpdatedAt: session.updatedAt, reason: "Reviewed change", changeNote: "Centre update",
        ...(kind === "cancel" ? {} : { startsAt: `2099-07-0${index + 1}T00:00:00.000Z`, endsAt: `2099-07-0${index + 1}T01:00:00.000Z`, campusId: f.campus.documentId }) };
      const run = (expectedUpdatedAt: string) => service.changeAdminSession(host,
        actorValue, session.documentId, kind, { ...body, requestId: randomUUID(), expectedUpdatedAt });
      const actorValue = await actor(service.SESSION_CHANGES[kind].operation, { sessionId: session.documentId });
      for (const wrongVersion of [new Date(cls.updatedAt).toISOString(), roll.data.updatedAt!]) {
        assert.notEqual(wrongVersion, session.updatedAt);
        await assert.rejects(run(wrongVersion), { status: 409, code: "STALE_WRITE" });
      }
      const changed = await run(session.updatedAt);
      assertLmsWireSchema({ $ref: `#/components/schemas/LmsAdminPortal${kind === "cancel" ? "CancelSession" : kind === "move" ? "MoveSession" : "BookMakeUp"}Response` }, changed);
      const saved = await host.db.query(SESSION).findOne({ where: { documentId: changed.data.documentId } });
      assert.equal(changed.data.updatedAt, new Date(saved.updatedAt).toISOString());
      assert.equal(changed.data.documentId === session.documentId, kind !== "make-up");
    }
  } finally { restore?.(); await runtime?.close(); }
});
