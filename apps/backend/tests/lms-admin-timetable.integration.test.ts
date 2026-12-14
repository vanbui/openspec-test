import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
import { lifecycleFixture } from "./helpers/lms-admin-lifecycle-fixture";
import { auditActor } from "./helpers/lms-admin-admission";
import { seedMemberships } from "./helpers/lms-membership-fixture";
import { bootLmsEndpointRuntime, createAdminMatrixActors, assertLmsWireSchema } from "./helpers/lms-endpoint-runtime";
import { weeklyDates, generationPlace } from "../src/lms/timetable/writes";
import { centreInstant, addDays } from "../src/lms/timetable/centre-time";
import { safeReplayOutcome } from "../src/lms/audit/replay";
import { validateLmsInput } from "../src/lms/http/schemas";
import type { GenerateInput } from "../src/lms/admin/timetable/service";

const CLASS = "api::lms-class.lms-class", SESSION = "api::lms-session.lms-session", EVENT = "api::lms-event-log.lms-event-log";
const schema = (value: unknown) => assertLmsWireSchema({ $ref: "#/components/schemas/LmsAdminPortalGenerateSessionsResponse" }, value);

test("generation pure bounds: Sydney DST gaps/overlaps, inclusive edges and zero/200/201 candidates", () => {
  assert.equal(centreInstant("2026-10-04", 2, 30).toISOString(), "2026-10-03T16:30:00.000Z"); // skipped 02:30 -> 03:30
  assert.equal(centreInstant("2026-04-05", 2, 30).toISOString(), "2026-04-04T15:30:00.000Z"); // first 02:30
  const pattern = { weekday: 1, startTime: "09:00", durationMinutes: 1 };
  assert.equal(weeklyDates("2026-12-08", "2026-12-08", pattern).length, 0);
  assert.equal(weeklyDates("2026-12-07", "2026-12-07", pattern).length, 1);
  assert.equal(weeklyDates("2026-12-08", "2026-12-07", pattern).length, 0);
  assert.equal(weeklyDates("2026-12-07", addDays("2026-12-07", 199 * 7), pattern).length, 200);
  assert.throws(() => weeklyDates("2026-12-07", addDays("2026-12-07", 200 * 7), pattern), { status: 422 });
  const dst = weeklyDates("2026-03-28", "2026-04-11", { ...pattern, weekday: 6, durationMinutes: 480 });
  assert.deepEqual(dst.map(row => row.startsAt), ["2026-03-27T22:00:00.000Z", "2026-04-03T22:00:00.000Z", "2026-04-10T23:00:00.000Z"]);
  assert.ok(dst.every(row => Date.parse(row.endsAt) - Date.parse(row.startsAt) === 480 * 60000));
});

test("generation contract and private tracer reject malformed bounds, identity and unsafe replay data", () => {
  const body = { requestId: randomUUID(), expectedUpdatedAt: "2026-12-09T00:00:00.000Z", weekday: 1, startTime: "09:00", durationMinutes: 1, reason: "Reviewed timetable", onlineLink: "https://meeting.example.test" };
  const check = (extra: object) => validateLmsInput("lms/admin-generate-sessions", { params: { classId: "a".repeat(24) }, body: { data: { ...body, ...extra } } });
  check({ durationMinutes: 480 });
  for (const extra of [{ weekday: 0 }, { weekday: 8 }, { weekday: 1.5 }, { startTime: "24:00" }, { startTime: "9am" }, { durationMinutes: 0 }, { durationMinutes: 481 },
    { reason: "" }, { reason: "x".repeat(501) }, { onlineLink: "http://meeting.example.test" }, { room: "x".repeat(101) }, { actorId: "a".repeat(24) }, { preview: true }, { expectedUpdatedAt: null }]) assert.throws(() => check(extra), { status: 400 });
  assert.deepEqual(safeReplayOutcome({ createdIds: [], skipped: 0 }), { createdIds: [], skipped: 0 });
  for (const value of [{ createdIds: ["secret"] }, { createdIds: Array(1001).fill("a".repeat(24)) }, { skipped: -1 }, { skipped: 1.5 }]) assert.throws(() => safeReplayOutcome(value));
});

bothEngines("actor-aware generation is atomic, correlated, class-serialized and replay-safe", async (dialect, t) => {
  let close: (() => Promise<void>) | undefined;
  let restore: (() => void) | undefined;
  try {
    const runtime = await bootLmsDomainRuntime("admin_generate", { dialect });
    close = () => runtime.close();
    const host = runtime.strapi, f = await lifecycleFixture(host);
    restore = f.restore;
    const service = f.load("lms/admin/timetable/service") as typeof import("../src/lms/admin/timetable/service");
    const planner = f.load("lms/timetable/writes") as typeof import("../src/lms/timetable/writes");
    const modules = { context: f.load("lms/audit/admin-context"), gate: f.load("platform/function-api-gate"), scope: f.load("policies/lms-record-scope") };
    const one = await f.serviceAdministrator("Administrator One", "gen-one@example.test");
    const two = await f.serviceAdministrator("Administrator Two", "gen-two@example.test");
    const actor = (person = one, id = f.cls.documentId) => auditActor(host, person.documentId, modules, service.GENERATE_SESSIONS, undefined, { classId: id });
    const input = async (extra = {}): Promise<GenerateInput> => ({ ...f.input(await host.db.query(CLASS).findOne({ where: { documentId: f.cls.documentId } })), weekday: 6, startTime: "09:00", durationMinutes: 60, campusId: f.campus.documentId, ...extra });
    const run = async (body: GenerateInput, person = one, id = f.cls.documentId) => service.generateAdminSessions(host, await actor(person, id), id, body);
    const state = async () => ({ sessions: await host.db.query(SESSION).findMany({ orderBy: { id: "asc" } }), events: await host.db.query(EVENT).findMany({ orderBy: { id: "asc" } }) });
    await host.documents("api::lms-academic-period.lms-academic-period").update({ documentId: f.period.documentId, data: { startDate: "2099-03-01T00:00:00.000Z", endDate: "2099-04-30T00:00:00.000Z" } } as never);
    await host.documents(CLASS).update({ documentId: f.cls.documentId, data: { startDate: "2099-03-16", endDate: "2099-04-17" } } as never);
    await seedMemberships(host, () => host.documents(CLASS).update({ documentId: f.cls.documentId, data: { students: [f.admin.documentId], tutors: [two.documentId] } } as never));
    await t.test("class/term intersection creates exact ids and one correlated fan-out, replay returns original ids before stale", async () => {
      const body = await input(), result = await run(body); schema(result);
      const plan = await planner.planSessions(host, f.cls.documentId, body);
      assert.deepEqual(plan.dates.map(row => row.day), ["2099-03-21", "2099-03-28", "2099-04-04", "2099-04-11"]);
      assert.equal(result.data.createdIds.length, 4); assert.equal(result.data.skipped, 0);
      const stored = await host.db.query(SESSION).findMany({ where: { lmsClass: { documentId: f.cls.documentId } }, orderBy: { startsAt: "asc" } });
      assert.deepEqual(result.data.createdIds, stored.map(row => row.documentId));
      assert.deepEqual(stored.map(row => new Date(row.startsAt).toISOString()), plan.dates.map(row => row.startsAt));
      assert.ok(plan.dates.every(row => row.day >= "2099-03-16" && row.day <= "2099-04-17" && row.existing));
      const events = await host.db.query(EVENT).findMany({ where: { targetDocumentId: f.cls.documentId }, orderBy: { id: "asc" }, populate: ["actor"] });
      assert.equal(events.length, 3); assert.equal(events.filter(row => row.userDocumentId === null).length, 1);
      assert.deepEqual(events.filter(row => row.userDocumentId).map(row => row.userDocumentId).sort(), [f.admin.documentId, two.documentId].sort());
      assert.ok(events.every(row => row.eventType === "SESSIONS_GENERATED" && (row.actor as { documentId?: string } | null)?.documentId === one.documentId && row.correlationId === body.requestId && row.reason === body.reason && row.schemaVersion === 2));
      const before = await state();
      assert.deepEqual(await run(body), result); assert.deepEqual(await state(), before);
      await assert.rejects(run({ ...body, reason: "Changed digest" }), { code: "REQUEST_REPLAY_CONFLICT" }); assert.deepEqual(await state(), before);
      const repeat = await run(await input(), two); assert.deepEqual(repeat.data, { createdIds: [], skipped: plan.dates.length });
      assert.equal((await f.events(f.cls.documentId)).length, 4); // no fan-out when nothing changed
      await host.documents(CLASS).update({ documentId: f.cls.documentId, data: { className: "Changed version" } });
      assert.deepEqual(await run(body), result);
      await assert.rejects(run({ ...body, requestId: randomUUID() }), { code: "STALE_WRITE" });
    });
    await t.test("invalid places and foreign targets leave rows and audit unchanged", async () => {
      const before = await state();
      const body = await input(); delete body.campusId;
      await assert.rejects(run(body), { status: 400 });
      await assert.rejects(run({ ...body, room: "1", onlineLink: "https://meeting.example.test" }), { status: 400 });
      await assert.rejects(run({ ...body, onlineLink: "https://meeting.example.test/" + "x".repeat(500) }), { status: 400 });
      await assert.rejects(run({ ...body, campusId: "z".repeat(24) }), { status: 404 });
      await assert.rejects(run(await input(), one, "z".repeat(24)), { status: 404 });
      await assert.rejects(service.generateAdminSessions(host, { kind: "idambox", documentId: one.documentId, operation: service.GENERATE_SESSIONS }, f.cls.documentId, await input()), { code: "LMS_ADMIN_CONTEXT_REQUIRED" });
      assert.deepEqual(await state(), before);
    });
    await t.test("both primary and linked append failures roll back every session and the request tracer", async () => {
      for (const failAt of [1, 2]) {
        let active = true, appends = 0;
        host.documents.use(async (ctx, next) => { if (active && ctx.uid === EVENT && ctx.action === "create" && ++appends === failAt) throw new Error("TEST_GENERATION_APPEND_FAILURE"); return next(); });
        const body = await input({ startTime: `1${failAt}:00` }), before = await state();
        try { await assert.rejects(run(body), /TEST_GENERATION_APPEND_FAILURE/); } finally { active = false; }
        assert.deepEqual(await state(), before);
        assert.ok((await run(body)).data.createdIds.length > 0);
      }
    });
    await t.test("parallel different actors skip duplicates; parallel exact retries create and append once", async () => {
      const body = await input({ startTime: "13:00" });
      const results = await Promise.all([run(body), run({ ...body, requestId: randomUUID() }, two)]);
      assert.equal(results.filter(row => row.data.createdIds.length > 0).length, 1);
      const count = results.reduce((n, row) => n + row.data.createdIds.length, 0);
      assert.equal(results.reduce((n, row) => n + row.data.skipped, 0), count);
      const retry = await input({ startTime: "14:00" }), before = (await state()).events.length;
      const exact = await Promise.all([run(retry), run(retry)]); assert.deepEqual(exact[0], exact[1]);
      assert.equal((await state()).events.length, before + 3);
      const sessions = await host.db.query(SESSION).findMany({ where: { lmsClass: { documentId: f.cls.documentId } } });
      assert.equal(new Set(sessions.map(row => new Date(row.startsAt).toISOString())).size, sessions.length);
    });
    await t.test("zero/200/201 candidates are enforced by the service before persistence", async () => {
      const first = "2090-01-02"; // Monday
      for (const [n, weeks] of [0, 199, 200].entries()) {
        const period = await f.create("api::lms-academic-period.lms-academic-period", { year: 2090, periodType: "TERM", sequence: n + 1,
          startDate: `${first}T00:00:00.000Z`, endDate: `${addDays(first, weeks * 7)}T00:00:00.000Z` });
        const cls = await f.create(CLASS, { className: `Bounded generation ${n}`, campus: f.campus.documentId, academicPeriod: period.documentId, subjectLevel: f.subjectLevel.documentId });
        const body = await input({ expectedUpdatedAt: new Date(cls.updatedAt).toISOString(), weekday: n === 0 ? 2 : 1 });
        const before = await state();
        if (n === 2) {
          await assert.rejects(run(body, one, cls.documentId), { status: 422 });
          assert.deepEqual(await state(), before);
        } else {
          const result = await run(body, one, cls.documentId); schema(result);
          assert.equal(result.data.createdIds.length, n === 0 ? 0 : 200); assert.equal(result.data.skipped, 0);
          if (n === 1) assert.deepEqual((await run(await input({ ...body, requestId: randomUUID() }), one, cls.documentId)).data, { createdIds: [], skipped: 200 });
        }
      }
      const undated = await f.create("api::lms-academic-period.lms-academic-period", { year: 2091, periodType: "TERM", sequence: 1 });
      const missing = await f.create(CLASS, { className: "Missing generation bounds", campus: f.campus.documentId, academicPeriod: undated.documentId, subjectLevel: f.subjectLevel.documentId });
      const before = await state();
      await assert.rejects(run(await input({ expectedUpdatedAt: new Date(missing.updatedAt).toISOString() }), one, missing.documentId), { status: 409 });
      assert.deepEqual(await state(), before);
    });
  } finally { restore?.(); await close?.(); }
});

test("HTTP generation exact admission, safe response, campus reads and unchanged refusal state", { timeout: 600_000 }, async () => {
  let close: (() => Promise<void>) | undefined;
  let restore: (() => void) | undefined;
  try {
    const runtime = await bootLmsEndpointRuntime("admin_generate_http");
    close = () => runtime.close();
    const host = runtime.strapi;
    const actors = await createAdminMatrixActors(runtime);
    const base = await host.db.query(CLASS).findOne({ where: { className: "LMS Development Class A" }, populate: ["subjectLevel", "academicPeriod"] }); assert.ok(base);
    const period = await host.documents("api::lms-academic-period.lms-academic-period").create({ data: { year: 2098, periodType: "TERM", sequence: 1, startDate: "2098-03-01T00:00:00.000Z", endDate: "2098-03-31T00:00:00.000Z" } } as never);
    const campuses = await Promise.all(["North", "South"].map((name, n) => host.documents("api::lms-campus.lms-campus").create({ data: { name: `Generation ${name}`, code: `GEN${n}` } })));
    const classes: { documentId: string; updatedAt: string }[] = [];
    for (const campus of campuses) {
      const row = await host.documents(CLASS).create({ data: { className: "Generation class", campus: campus.documentId, academicPeriod: period.documentId, subjectLevel: base.subjectLevel.documentId } } as never);
      classes.push({ documentId: row.documentId, updatedAt: new Date(String(row.updatedAt)).toISOString() });
    }
    const body = (n = 0) => ({ requestId: randomUUID(), expectedUpdatedAt: new Date(classes[n].updatedAt).toISOString(), weekday: 6, startTime: "09:00", durationMinutes: 1, campusId: campuses[n].documentId, reason: "Reviewed weekly timetable" });
    const request = (id: string, data: object, token?: string) => runtime.request(`/api/v1/lms/admin/classes/${id}/sessions/generate`, { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ data }) });
    for (const [n, token] of [actors.tokens.administratorOne, actors.tokens.administratorTwo].entries()) {
      const input = body(n), response = await request(classes[n].documentId, input, token); assert.equal(response.status, 200);
      const result = await response.json() as any; schema(result); assert.ok(result.data.createdIds.length > 0); assert.equal(result.data.skipped, 0);
      assert.deepEqual(await (await request(classes[n].documentId, input, token)).json(), result);
      const listed = await runtime.request(`/api/v1/lms/admin/sessions?from=2098-03-01&to=2098-03-31&campusId=${campuses[n].documentId}`, { headers: { authorization: `Bearer ${token}` } });
      assert.equal(listed.status, 200); const dto = await listed.json() as any;
      assert.equal(dto.data.sessions.length, result.data.createdIds.length); assert.ok(dto.data.sessions.every((row: any) => row.campus.documentId === campuses[n].documentId));
    }
    const state = async () => ({ sessions: await host.db.query(SESSION).findMany({ orderBy: { id: "asc" } }), events: await host.db.query(EVENT).findMany({ orderBy: { id: "asc" } }) });
    const before = await state();
    assert.equal((await request(classes[0].documentId, body())).status, 401);
    for (const token of [actors.tokens.parentOnly, actors.tokens.copiedAdmin, actors.tokens.sourcePrincipal, actors.tokens.administratorCsrm,
      await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com")), await runtime.token(await runtime.subjectFor("lms.tutor@idambox.com"))]) assert.equal((await request(classes[0].documentId, body(), token)).status, 403);
    for (const id of ["bad", "z".repeat(24), actors.one.documentId]) assert.equal((await request(id, body(), actors.tokens.administratorOne)).status, 404);
    // Grant changes through Document Service invalidate the admitted grant generation.
    const functions = await host.db.query("api::function.function").findOne({ where: { name: "Enrolments", application: { slug: "lms" } } }); assert.ok(functions);
    await host.documents("api::role.role").update({ documentId: actors.admin.documentId, data: { functions: [functions.documentId] } });
    assert.equal((await request(classes[0].documentId, body(), actors.tokens.administratorOne)).status, 403);
    await host.documents("api::idambox-user.idambox-user").update({ documentId: actors.two.documentId, data: { accountStatus: "inactive" } });
    assert.equal((await request(classes[1].documentId, body(1), actors.tokens.administratorTwo)).status, 403);
    assert.deepEqual(await state(), before);
  } finally { restore?.(); await close?.(); }
});

test("HTTP generation refuses disabled LMS without sessions or events", { timeout: 600_000 }, async () => {
  let close: (() => Promise<void>) | undefined;
  let restore: (() => void) | undefined;
  try {
    const runtime = await bootLmsEndpointRuntime("admin_generate_off", { IDAMBOX_APP_LMS_ENABLED: "false" });
    close = () => runtime.close();
    const token = await runtime.token(await runtime.subjectFor("jane.doe@idambox.com"));
    const counts = async () => [await runtime.strapi.db.query(SESSION).count(), await runtime.strapi.db.query(EVENT).count()];
    const before = await counts();
    const response = await runtime.request(`/api/v1/lms/admin/classes/${"a".repeat(24)}/sessions/generate`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ data: {} }) });
    assert.equal(response.status, 403); assert.deepEqual(await counts(), before);
  } finally { restore?.(); await close?.(); }
});

test("session change contract bounds and location parser remain socket-free", () => {
  assert.throws(() => generationPlace({ onlineLink: "https://x.test/" + "a".repeat(500) }), { status: 400 });
  assert.equal(generationPlace({ onlineLink: "https://x.test/" + "a".repeat(480) }).campusId, null);
  const base = { requestId: randomUUID(), expectedUpdatedAt: "2099-01-01T00:00:00.000Z", changeNote: "Family note", reason: "Administrative reason" };
  for (const name of ["cancel-session", "move-session", "book-make-up"]) {
    const body = { ...base, ...(name === "cancel-session" ? {} : { startsAt: "2099-01-02T00:00:00.000Z", endsAt: "2099-01-02T01:00:00.000Z" }) };
    const check = (extra: object) => validateLmsInput(`lms/admin-${name}`, { params: { sessionId: "a".repeat(24) }, body: { data: { ...body, ...extra } } });
    check({ changeNote: "x".repeat(200), reason: "x".repeat(500) });
    for (const extra of [{ changeNote: "x".repeat(201) }, { reason: "" }, { reason: "x".repeat(501) }, { reason: undefined },
      { makeUpFor: "a".repeat(24) }, { lmsClass: "a".repeat(24) }, { originalStartsAt: base.expectedUpdatedAt }, { status: "CANCELLED" }]) assert.throws(() => check(extra), { status: 400 });
  }
});

bothEngines("reasoned session changes preserve versions, replay, links, trial constraints and atomicity", async (dialect, t) => {
  let close: (() => Promise<void>) | undefined;
  let restore: (() => void) | undefined;
  try {
    const runtime = await bootLmsDomainRuntime("admin_session_change", { dialect });
    close = () => runtime.close();
    const host = runtime.strapi, f = await lifecycleFixture(host);
    restore = f.restore;
    const service = f.load("lms/admin/timetable/service") as typeof import("../src/lms/admin/timetable/service");
    const modules = { context: f.load("lms/audit/admin-context"), gate: f.load("platform/function-api-gate"), scope: f.load("policies/lms-record-scope") };
    const one = await f.serviceAdministrator("Administrator One", "change-one@example.test");
    const two = await f.serviceAdministrator("Administrator Two", "change-two@example.test");
    type Kind = keyof typeof service.SESSION_CHANGES;
    let sequence = 0;
    const times = () => { const start = centreInstant("2099-06-01", 9).getTime() + ++sequence * 86400000; return { startsAt: new Date(start).toISOString(), endsAt: new Date(start + 3600000).toISOString() }; };
    await host.documents("api::lms-academic-period.lms-academic-period").update({ documentId: f.period.documentId,
      data: { startDate: "2099-06-01T00:00:00.000Z", endDate: "2099-06-07T00:00:00.000Z" } });
    let generatedSequence = 0;
    const session = async () => {
      const cls = await host.db.query(CLASS).findOne({ where: { documentId: f.cls.documentId } });
      const generated = await service.generateAdminSessions(host, await auditActor(host, one.documentId, modules, service.GENERATE_SESSIONS,
        undefined, { classId: f.cls.documentId }), f.cls.documentId, { ...f.input(cls), weekday: 1,
        startTime: `09:${String(++generatedSequence).padStart(2, "0")}`, durationMinutes: 60, campusId: f.campus.documentId });
      assert.equal(generated.data.createdIds.length, 1);
      return host.db.query(SESSION).findOne({ where: { documentId: generated.data.createdIds[0] } });
    };
    const read = (id: string) => host.db.query(SESSION).findOne({ where: { documentId: id }, populate: ["lmsClass", "makeUpFor", "campus"] });
    const body = (row: { updatedAt: string }, extra = {}) => ({ ...f.input(row), changeNote: "Family note", ...extra });
    const run = async (kind: Kind, id: string, data: import("../src/lms/admin/timetable/service").ChangeInput, person = one) => service.changeAdminSession(host,
      await auditActor(host, person.documentId, modules, service.SESSION_CHANGES[kind].operation, undefined, { sessionId: id }), id, kind, data);
    // No populated people: minting/admission may legitimately bind externalSubject outside the action.
    const state = async () => ({ sessions: (await host.db.query(SESSION).findMany({ populate: ["lmsClass", "makeUpFor", "campus"], orderBy: { id: "asc" } })).map(row => ({ ...row,
      lmsClass: row.lmsClass?.documentId ?? null, makeUpFor: row.makeUpFor?.documentId ?? null, campus: row.campus?.documentId ?? null })),
      events: await host.db.query(EVENT).findMany({ orderBy: { id: "asc" } }) });
    const schemaChange = (kind: Kind, value: unknown) => assertLmsWireSchema({ $ref: `#/components/schemas/LmsAdminPortal${kind === "cancel" ? "CancelSession" : kind === "move" ? "MoveSession" : "BookMakeUp"}Response` }, value);
    await seedMemberships(host, () => host.documents(CLASS).update({ documentId: f.cls.documentId, data: { students: [f.admin.documentId], tutors: [two.documentId] } } as never));
    await t.test("two moves preserve original time, stale conflicts, replay precedes status/version, reason stays private", async () => {
      const row = await session(), original = (await read(row.documentId)).startsAt;
      const first = body(row, times()), moved = await run("move", row.documentId, first); schemaChange("move", moved);
      assert.equal(moved.data.originalStartsAt, new Date(original).toISOString()); assert.equal(moved.data.changeNote, first.changeNote);
      const version = await read(row.documentId); assert.notEqual(new Date(version.updatedAt).toISOString(), first.expectedUpdatedAt);
      const before = await state(); assert.deepEqual(await run("move", row.documentId, first), moved); assert.deepEqual(await state(), before);
      await assert.rejects(run("move", row.documentId, { ...first, requestId: randomUUID() }), { code: "STALE_WRITE" });
      await assert.rejects(run("move", row.documentId, { ...first, reason: "Different digest" }), { code: "REQUEST_REPLAY_CONFLICT" });
      assert.deepEqual(await state(), before);
      const twice = await run("move", row.documentId, body(version, times()), two); assert.equal(twice.data.originalStartsAt, moved.data.originalStartsAt);
      const cancel = body(await read(row.documentId)); const cancelled = await run("cancel", row.documentId, cancel); schemaChange("cancel", cancelled);
      assert.equal(cancelled.data.status, "CANCELLED"); assert.equal(cancelled.data.onlineLink, null);
      assert.deepEqual(await run("cancel", row.documentId, cancel), cancelled);
      const after = await state();
      for (const kind of ["cancel", "move"] as const) await assert.rejects(run(kind, row.documentId, body(await read(row.documentId), kind === "move" ? times() : {})), { status: 409 });
      assert.deepEqual(await state(), after);
      const events = await f.events(row.documentId); assert.equal(events.length, 9);
      assert.equal(events.filter(event => event.userDocumentId == null).length, 3);
      assert.ok(events.every(event => event.reason === first.reason));
      assert.ok(!JSON.stringify(cancelled).includes(first.reason));
    });
    await t.test("cancelled original creates same-class make-up; replay never creates another row", async () => {
      const original = await session(); await run("cancel", original.documentId, body(original));
      const input = body(await read(original.documentId), times()), result = await run("make-up", original.documentId, input); schemaChange("make-up", result);
      const created = await read(result.data.documentId); assert.equal(created.lmsClass.documentId, f.cls.documentId);
      assert.equal(created.makeUpFor.documentId, original.documentId); assert.equal(created.kind, "MAKE_UP"); assert.equal(created.originalStartsAt, null);
      const before = await state(); assert.deepEqual(await run("make-up", original.documentId, input), result); assert.deepEqual(await state(), before);
      await assert.rejects(run("make-up", original.documentId, { ...input, requestId: randomUUID() }), /LMS_DUPLICATE_KEY/); assert.deepEqual(await state(), before);
    });
    await t.test("invalid duration, duplicate start, long links, notes, reasons, location and foreign targets leave no effects", async () => {
      const row = await session(), taken = await session(), time = times(), before = await state();
      for (const extra of [{ endsAt: time.startsAt }, { endsAt: new Date(Date.parse(time.startsAt) + 481 * 60000).toISOString() },
        { startsAt: (await read(taken.documentId)).startsAt, endsAt: (await read(taken.documentId)).endsAt }, { onlineLink: "http://x.test" },
        { onlineLink: "https://x.test/" + "a".repeat(500) }, { changeNote: "a".repeat(201) }, { reason: "" }, { reason: undefined },
        { campusId: "z".repeat(24) }, { makeUpFor: taken.documentId }, { lmsClass: "z".repeat(24) }]) {
        await assert.rejects(run("move", row.documentId, body(row, { ...time, ...extra }))); assert.deepEqual(await state(), before);
      }
      await assert.rejects(run("cancel", "z".repeat(24), body(row)), { status: 404 }); assert.deepEqual(await state(), before);
    });
    await t.test("primary and linked append failure roll back cancel, move and make-up and permit exact retry", async () => {
      for (const kind of ["cancel", "move", "make-up"] as const) for (const failAt of [1, 2]) {
        const row = await session(), input = body(row, kind === "cancel" ? {} : times()); let active = true, appends = 0;
        host.documents.use(async (ctx, next) => { if (active && ctx.uid === EVENT && ctx.action === "create" && ++appends === failAt) throw new Error("TEST_CHANGE_APPEND_FAILURE"); return next(); });
        const before = await state();
        try { await assert.rejects(run(kind, row.documentId, input), /TEST_CHANGE_APPEND_FAILURE/); } finally { active = false; }
        assert.deepEqual(await state(), before); schemaChange(kind, await run(kind, row.documentId, input));
      }
    });
    await t.test("parallel moves and move/cancel serialize versions; exact make-up retries append once", async () => {
      for (const kinds of [["move", "move"], ["move", "cancel"]] as const) {
        const row = await session(), before = (await state()).events.length;
        const settled = await Promise.allSettled(kinds.map((kind, n) => run(kind, row.documentId, body(row, kind === "move" ? times() : {}), n ? two : one)));
        assert.equal(settled.filter(r => r.status === "fulfilled").length, 1);
        const failed = settled.find(r => r.status === "rejected") as PromiseRejectedResult; assert.equal(failed.reason.code, "STALE_WRITE");
        assert.equal((await state()).events.length, before + 3);
      }
      const row = await session(), input = body(row, times()), before = (await state()).events.length;
      const results = await Promise.all([run("make-up", row.documentId, input), run("make-up", row.documentId, input)]);
      assert.deepEqual(results[0], results[1]); assert.equal((await state()).events.length, before + 3);
    });
    await t.test("trial booking versus cancellation and campus move follows the shared locks", async () => {
      const row = await session(), lead = await f.waitlist(), other = await f.create("api::lms-campus.lms-campus", { name: "Other trial campus", code: "OTC" });
      const book = async () => f.trials.bookAdminTrial(host, await f.actor("trial"), lead.documentId, { ...f.input(lead), sessionId: row.documentId });
      const settled = await Promise.allSettled([run("cancel", row.documentId, body(row)), book()]);
      assert.equal(settled[0].status, "fulfilled");
      const stored = await f.read(lead.documentId); assert.ok(["WAITLIST", "TRIAL"].includes(stored.lifecycleStatus));
      if (settled[1].status === "fulfilled") assert.equal(stored.trialSession.documentId, row.documentId);
      else { assert.equal((settled[1] as PromiseRejectedResult).reason.code, "INVALID_TRIAL_SESSION"); assert.equal(stored.trialSession, null); }
      // A campus move and a make-up also compete with booking, using separate actors and real parallel requests.
      for (const kind of ["move", "make-up"] as const) {
        const target = await session(), waiting = await f.waitlist();
        const change = body(target, { ...times(), ...(kind === "move" ? { campusId: other.documentId } : {}) });
        const results = await Promise.allSettled([run(kind, target.documentId, change),
          (async () => f.trials.bookAdminTrial(host, await f.actor("trial"), waiting.documentId, { ...f.input(waiting), sessionId: target.documentId }))()]);
        const after = await f.read(waiting.documentId), current = await read(target.documentId);
        if (kind === "make-up") {
          assert.ok(results.every(result => result.status === "fulfilled")); assert.equal(after.lifecycleStatus, "TRIAL");
          assert.equal(await host.db.query(SESSION).count({ where: { makeUpFor: { documentId: target.documentId } } }), 1);
        } else {
          assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
          const failed = results.find(result => result.status === "rejected") as PromiseRejectedResult;
          assert.equal(failed.reason.code, "INVALID_TRIAL_SESSION");
          if (after.lifecycleStatus === "TRIAL") assert.equal(current.campus.documentId, f.campus.documentId);
          else { assert.equal(after.lifecycleStatus, "WAITLIST"); assert.equal(current.campus.documentId, other.documentId); assert.equal(after.trialSession, null); }
        }
      }
      const next = await session(), lead2 = await f.waitlist();
      await f.trials.bookAdminTrial(host, await f.actor("trial"), lead2.documentId, { ...f.input(lead2), sessionId: next.documentId });
      const before = await state(); await assert.rejects(run("move", next.documentId, body(next, { ...times(), campusId: other.documentId })), { code: "INVALID_TRIAL_SESSION" }); assert.deepEqual(await state(), before);
      schemaChange("move", await run("move", next.documentId, body(next, times())));
    });
  } finally { restore?.(); await close?.(); }
});
