import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import type { Core } from "@strapi/strapi";
import { bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
import { uat2Schedule } from "../src/bootstrap/seed-lms-uat2-term";

/* docs/contract-gaps/lms-phase-19-timetable-attendance.md item 8, decision 2 option A: the Strapi admin surface. */
const CLASS = "api::lms-class.lms-class";
const SESSION = "api::lms-session.lms-session";
const PERIOD = "api::lms-academic-period.lms-academic-period";
const CAMPUS = "api::lms-campus.lms-campus";
const EVENT = "api::lms-event-log.lms-event-log";
const USER = "api::idambox-user.idambox-user";
type Row = { id: number; documentId: string; [key: string]: unknown };
type Json = Record<string, unknown>;

test("UAT2 usual days read as weekday, 24-hour start and length", () => {
  assert.deepEqual(uat2Schedule("Tuesday 4:30–5:30 pm"), { weekday: 2, startTime: "16:30", durationMinutes: 60 });
  assert.deepEqual(uat2Schedule("Saturday 9:00–10:00 am"), { weekday: 6, startTime: "09:00", durationMinutes: 60 });
  assert.deepEqual(uat2Schedule("Thursday 5:00–6:30 pm"), { weekday: 4, startTime: "17:00", durationMinutes: 90 });
  assert.throws(() => uat2Schedule("Monday afternoon"), /LMS_UAT2_SCHEDULE_INVALID/);
});

test("route handlers refuse without LMS, an admin session or the exact action", async () => {
  const saved = process.env.IDAMBOX_APP_LMS_ENABLED;
  const admin = await import("../src/lms/timetable/admin");
  const routes: { routes: { path: string; handler: (ctx: Json) => Promise<void>; config: { policies: unknown[]; auth: { scope: string[] } } }[] }[] = [];
  const actions: { uid: string }[] = [];
  const host = { service: () => ({ actionProvider: { registerMany: async (values: { uid: string }[]) => { actions.push(...values); } } }),
    server: { routes: (value: typeof routes[number]) => { routes.push(value); } } } as unknown as Core.Strapi;
  try {
    process.env.IDAMBOX_APP_LMS_ENABLED = "false";
    admin.startLmsTimetableActions(host); await admin.registerLmsTimetableRoutes(host);
    assert.deepEqual([actions, routes], [[], []]);
    process.env.IDAMBOX_APP_LMS_ENABLED = "true";
    admin.startLmsTimetableActions(host); await admin.registerLmsTimetableRoutes(host);
    assert.deepEqual(actions.map(action => action.uid).sort(), ["lms.sessions.change", "lms.sessions.generate"]);
    const mounted = routes.flatMap(route => route.routes);
    assert.deepEqual(mounted.map(route => [route.path, route.config.auth.scope[0]]), [
      ["/classes/:classId/sessions/generate", admin.GENERATE_ACTION], ["/sessions/:sessionId/cancel", admin.CHANGE_ACTION],
      ["/sessions/:sessionId/move", admin.CHANGE_ACTION], ["/sessions/:sessionId/make-up", admin.CHANGE_ACTION]]);
    for (const route of mounted) assert.ok(route.config.policies.includes("admin::isAuthenticatedAdmin"));
    const call = async (state: Json, query: Json = {}) => { const ctx: Json = { state, params: { sessionId: "z".repeat(24) }, query, request: { body: {} } };
      await mounted[1].handler(ctx); return ctx.status; };
    assert.equal(await call({}), 401);
    assert.equal(await call({ session: { id: "s" }, user: { id: 1 }, userAbility: { can: () => false } }), 403);
    assert.equal(await call({ session: { id: "s" }, user: { id: 1 }, userAbility: { can: () => true } }, { extra: "1" }), 400);
    process.env.IDAMBOX_APP_LMS_ENABLED = "false";
    assert.equal(await call({ session: { id: "s" }, user: { id: 1 }, userAbility: { can: () => true } }), 404);
  } finally {
    if (saved === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED; else process.env.IDAMBOX_APP_LMS_ENABLED = saved;
  }
});

test("generation follows the term in centre time and the change actions write audit events", { timeout: 600_000 }, async t => {
  const booted = await bootLmsDomainRuntime("timetable_admin", { environment: { IDAMBOX_APP_LMS_ENABLED: "true" } });
  try {
    const strapi = booted.strapi;
    const docs = (uid: string) => strapi.documents(uid as never) as unknown as { create: (input: { data: Json }) => Promise<Row>; update: (input: { documentId: string; data: Json }) => Promise<Row> };
    const admin = require(path.join(strapi.dirs.dist.root, "src/lms/timetable/admin.js")) as typeof import("../src/lms/timetable/admin");
    const subject = await docs("api::lms-subject.lms-subject").create({ data: { name: "Maths" } });
    const level = await docs("api::lms-level.lms-level").create({ data: { name: "Grade 5", value: 5 } });
    const pair = await docs("api::lms-subject-level.lms-subject-level").create({ data: { subject: subject.documentId, level: level.documentId } });
    // Term 1 2026 runs across the end of daylight saving on Sunday 5 April.
    const period = await docs(PERIOD).create({ data: { year: 2026, periodType: "TERM", sequence: 1, startDate: "2026-03-16T00:00:00.000Z", endDate: "2026-04-17T00:00:00.000Z" } });
    const campus = await docs(CAMPUS).create({ data: { name: "North", code: "ADM-N" } });
    const user = (name: string) => docs(USER).create({ data: { username: name, email: `${name}@lms.test`, displayName: name, accountStatus: "active", protected: false } });
    const [student, tutor] = [await user("adm-student"), await user("adm-tutor")];
    const klass = await docs(CLASS).create({ data: { className: "Maths 5A", subjectLevel: pair.documentId, academicPeriod: period.documentId,
      students: [student.documentId], tutors: [tutor.documentId] } });
    const ctx = (params: Json, body: Json) => ({ state: { user: { id: 7 }, session: { id: "s" } }, params, request: { body } }) as never;

    await t.test("preview lists every Saturday of the term at 9:00 local, before and after daylight saving", async () => {
      const plan = await admin.generateSessions(strapi, ctx({ classId: klass.documentId }, { weekday: 6, startTime: "09:00", durationMinutes: 60, campusId: campus.documentId, room: "4", preview: true }));
      assert.equal(plan.created, 0);
      assert.deepEqual(plan.dates.map(date => date.startsAt), ["2026-03-20T22:00:00.000Z", "2026-03-27T22:00:00.000Z", "2026-04-03T22:00:00.000Z", "2026-04-10T23:00:00.000Z"]);
      assert.equal(await strapi.db.query(SESSION as never).count({}), 0);
    });

    let sessions: Row[] = [];
    await t.test("confirm creates the sessions once; a second run skips existing ones", async () => {
      const body = { weekday: 6, startTime: "09:00", durationMinutes: 60, campusId: campus.documentId, room: "4" };
      assert.equal((await admin.generateSessions(strapi, ctx({ classId: klass.documentId }, body))).created, 4);
      const again = await admin.generateSessions(strapi, ctx({ classId: klass.documentId }, body));
      assert.equal(again.created, 0);
      assert.ok(again.dates.every(date => date.existing));
      sessions = await strapi.db.query(SESSION as never).findMany({ orderBy: [{ startsAt: "asc" }] }) as Row[];
      assert.equal(sessions.length, 4);
    });

    await t.test("generation input is strict", async () => {
      const bad = async (body: Json, status: number) => assert.rejects(admin.generateSessions(strapi, ctx({ classId: klass.documentId }, body)), (error: { status?: number }) => error.status === status);
      await bad({ weekday: 8, startTime: "09:00", durationMinutes: 60, campusId: campus.documentId }, 400);
      await bad({ weekday: 6, startTime: "9am", durationMinutes: 60, campusId: campus.documentId }, 400);
      await bad({ weekday: 6, startTime: "09:00", durationMinutes: 600, campusId: campus.documentId }, 400);
      await bad({ weekday: 6, startTime: "09:00", durationMinutes: 60 }, 400);
      await bad({ weekday: 6, startTime: "09:00", durationMinutes: 60, onlineLink: "http://insecure.test" }, 400);
      await bad({ weekday: 6, startTime: "09:00", durationMinutes: 60, campusId: campus.documentId, extra: true }, 400);
      await assert.rejects(admin.generateSessions(strapi, ctx({ classId: "z".repeat(24) }, { weekday: 6, startTime: "09:00", durationMinutes: 60, campusId: campus.documentId })), (error: { status?: number }) => error.status === 404);
    });

    async function invoke(kind: "cancel" | "move" | "make-up", sessionId: string, body: Json): Promise<{ status?: number; body?: { data: Json } }> {
      try { return { body: { data: await admin.changeSession(strapi, ctx({ sessionId }, body), kind) as Json } }; }
      catch (error) { if (error instanceof admin.TimetableAdminError) return { status: error.status }; throw error; }
    }

    await t.test("cancel, move and make-up change the session and write one event per class member", async () => {
      const cancelled = await invoke("cancel", sessions[0].documentId, { changeNote: "Staff training" });
      assert.deepEqual(cancelled.body!.data, { sessionId: sessions[0].documentId, status: "CANCELLED" });
      const again = await invoke("cancel", sessions[0].documentId, { changeNote: "Again" });
      assert.equal(again.status, 409);
      assert.equal((await invoke("cancel", sessions[1].documentId, {})).status, 400);
      const moved = await invoke("move", sessions[1].documentId, { startsAt: "2026-03-29T00:00:00.000Z", endsAt: "2026-03-29T01:00:00.000Z", changeNote: "Pool carnival" });
      assert.equal(moved.body!.data.originalStartsAt, "2026-03-27T22:00:00.000Z");
      const twice = await invoke("move", sessions[1].documentId, { startsAt: "2026-03-30T00:00:00.000Z", endsAt: "2026-03-30T01:00:00.000Z", changeNote: "Again" });
      assert.equal(twice.body!.data.originalStartsAt, "2026-03-27T22:00:00.000Z");
      const makeUp = await invoke("make-up", sessions[0].documentId, { startsAt: "2026-03-22T00:00:00.000Z", endsAt: "2026-03-22T01:00:00.000Z", changeNote: "Make-up" });
      const created = await strapi.db.query(SESSION as never).findOne({ where: { documentId: makeUp.body!.data.sessionId }, populate: { makeUpFor: true, campus: true } }) as Row;
      assert.equal(created.kind, "MAKE_UP");
      assert.equal((created.makeUpFor as Row).documentId, sessions[0].documentId);
      assert.equal((created.campus as Row).documentId, campus.documentId);
      const events = await strapi.db.query(EVENT as never).findMany({ where: { sourceType: "session" } }) as Row[];
      const byType = (type: string) => events.filter(event => event.eventType === type).map(event => event.userDocumentId).sort();
      const people = [student.documentId, tutor.documentId].sort();
      assert.deepEqual(byType("SESSION_CANCELLED"), people);
      assert.deepEqual(byType("SESSION_MOVED"), [...people, ...people].sort());
      assert.deepEqual(byType("SESSION_MAKE_UP"), people);
      assert.ok(events.every(event => (event.payload as Json).adminId === 7 && event.actorRole === "Admin"));
    });

    await t.test("a plain content-manager edit of a protected field is refused", async () => {
      await assert.rejects(docs(SESSION).update({ documentId: sessions[2].documentId, data: { status: "CANCELLED" } }), /LMS_SESSION_CHANGE_ACTION_REQUIRED/);
    });
  } finally { await booted.close(); }
});
