import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import type { Core } from "@strapi/strapi";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
import { lifecycleFixture } from "./helpers/lms-admin-lifecycle-fixture";
import { auditActor } from "./helpers/lms-admin-admission";
import { seedMemberships } from "./helpers/lms-membership-fixture";
import { validateRollEntries, type CorrectRollInput } from "../src/lms/admin/timetable/roll";
import { validateLmsInput } from "../src/lms/http/schemas";
import { centreInstant } from "../src/lms/timetable/centre-time";
import { rollOpen } from "../src/lms/timetable/roll";
import { registerAttendanceRecorderGuard, attendanceDocumentWrite } from "../src/lms/model/attendance-recorder";
import { bootLmsEndpointRuntime, createAdminMatrixActors, assertLmsWireSchema } from "./helpers/lms-endpoint-runtime";
const ATT = "api::lms-attendance.lms-attendance", SESSION = "api::lms-session.lms-session", EVENT = "api::lms-event-log.lms-event-log";
const USER = "api::idambox-user.idambox-user";
const id = "a".repeat(24);

test("Admin roll pure contract bounds and unchanged Tutor window", () => {
  const body: CorrectRollInput = { requestId: randomUUID(), expectedUpdatedAt: null, reason: "Verified register", entries: [{ studentId: id, status: "PRESENT" }] };
  const check = (extra: object) => validateLmsInput("lms/admin-correct-session-roll", { params: { sessionId: id }, body: { data: { ...body, ...extra } } });
  check({}); check({ expectedUpdatedAt: "2026-12-09T00:00:00.000Z" });
  for (const extra of [{ recordedBy: id }, { capability: true }, { actor: id }, { reason: "" }, { reason: "x".repeat(501) }, { entries: [{ studentId: id, status: "PRESENT", note: "x".repeat(201) }] }]) assert.throws(() => check(extra), { status: 400 });
  assert.throws(() => validateRollEntries([]), { status: 400 });
  assert.throws(() => validateRollEntries([...body.entries, ...body.entries]), { code: "ROLL_DUPLICATE_STUDENT" });
  for (const entry of [{ studentId: id, status: "ABSENT" as const }, { studentId: id, status: "PRESENT" as const, absenceReason: "SICK" }]) assert.throws(() => validateRollEntries([entry]), { status: 422 });
  validateRollEntries([{ studentId: id, status: "EXCUSED", absenceReason: "OTHER", note: "Reviewed privately" }]);
  assert.equal(rollOpen({ id: 1, documentId: id, status: "SCHEDULED", startsAt: centreInstant("2020-01-01", 9).toISOString(), endsAt: centreInstant("2020-01-01", 10).toISOString() }, new Date()), false);
});

test("attendance guard pure registration, create binding and async transaction isolation", async () => {
  const row = { id: 1, documentId: id }, before = { ...row };
  const schemas: Record<string, any> = { [ATT]: { attributes: {} }, [SESSION]: { attributes: { attendances: { target: ATT } } } };
  let writes = 0; const hooks: any[] = [], trx = {}; let current = trx;
  const host = { contentTypes: schemas, db: { inTransaction: () => true, transaction: async () => ({ get: () => current }),
    metadata: { get: () => { throw new Error("NO_REGISTER_METADATA"); } },
    lifecycles: { subscribe: (hook: unknown) => hooks.push(hook) },
    entityManager: { attachRelations: async () => { writes++; }, updateRelations: async () => { writes++; } },
    query: () => ({ findOne: async () => row, findMany: async () => [row] }),
  } } as unknown as Core.Strapi;
  registerAttendanceRecorderGuard(host, e => e);
  const hook = hooks[0], manager = host.db.entityManager as any;
  for (const method of ["beforeCreate", "beforeCreateMany", "beforeUpdate", "beforeUpdateMany", "beforeDelete", "beforeDeleteMany"]) {
    await assert.rejects(async () => hook[method]({ model: { uid: ATT }, params: { data: { status: "PRESENT" } } }), { code: "LMS_ATTENDANCE_RECORDER_REQUIRED" });
    assert.deepEqual(row, before);
  }
  for (const method of ["attachRelations", "updateRelations"]) for (const [uid, data] of [[ATT, { recordedBy: 7 }], [SESSION, { attendances: { set: [] } }]]) {
    await assert.rejects(manager[method](uid, 1, data), { code: "LMS_ATTENDANCE_RECORDER_REQUIRED" }); assert.deepEqual(row, before);
  }
  schemas[USER] = { attributes: { lateAttendance: { target: ATT } } };
  await assert.rejects(manager.updateRelations(USER, 1, { lateAttendance: { connect: [1] } }), { code: "LMS_ATTENDANCE_RECORDER_REQUIRED" });
  let release!: () => void, ready!: () => void;
  const entered = new Promise<void>(r => { ready = r; }), held = new Promise<void>(r => { release = r; });
  const cap = { host, trx: trx as never, creating: true, active: true, documentId: undefined as string | undefined };
  const allowed = attendanceDocumentWrite.run(cap, async () => {
    await hook.beforeCreate({ model: { uid: ATT }, params: { data: {} } }); assert.equal(cap.documentId, undefined);
    await manager.attachRelations(ATT, 1, { student: 2 }); assert.equal(cap.documentId, id);
    ready(); await held;
    await hook.beforeUpdate({ model: { uid: ATT }, params: { data: { status: "LATE" } } });
    current = {};
    try { await assert.rejects(hook.beforeUpdate({ model: { uid: ATT }, params: { data: {} } }), { code: "LMS_ATTENDANCE_RECORDER_REQUIRED" }); } finally { current = trx; }
  });
  await entered;
  try { await assert.rejects(hook.beforeUpdate({ model: { uid: ATT }, params: { data: {} } }), { code: "LMS_ATTENDANCE_RECORDER_REQUIRED" }); } finally { release(); await allowed; cap.active = false; }
  await attendanceDocumentWrite.run(cap, () => assert.rejects(manager.updateRelations(ATT, 1, {}), { code: "LMS_ATTENDANCE_RECORDER_REQUIRED" }));
  assert.equal(writes, 1); assert.deepEqual(row, before);
});

bothEngines("Admin roll correction: versions, self refusal, rollback and database bypasses", async (dialect, t) => {
  const runtime = await bootLmsDomainRuntime("admin_roll", { dialect });
  const host = runtime.strapi, f = await lifecycleFixture(host);
  try {
  const service = f.load("lms/admin/timetable/roll") as typeof import("../src/lms/admin/timetable/roll");
  const modules = { context: f.load("lms/audit/admin-context"), gate: f.load("platform/function-api-gate"), scope: f.load("policies/lms-record-scope") };
  const one = await f.serviceAdministrator("Administrator One", "roll-one@example.test"), two = await f.serviceAdministrator("Administrator Two", "roll-two@example.test");
  const learner = f.admin;
  await seedMemberships(host, () => host.documents(f.CLASS as never).update({ documentId: f.cls.documentId, data: { students: [one.documentId, two.documentId, learner.documentId] } } as never));
  let sequence = 0;
  const session = () => f.create(SESSION, { lmsClass: f.cls.documentId, campus: f.campus.documentId, startsAt: new Date(centreInstant("2020-01-01", 9).getTime() + ++sequence * 86400000).toISOString(), endsAt: new Date(centreInstant("2020-01-01", 10).getTime() + sequence * 86400000).toISOString() });
  const actor = (person = one, operation = service.ADMIN_CORRECT_ROLL, sessionId = id) => auditActor(host, person.documentId, modules, operation, undefined, { sessionId });
  const input = (extra: Partial<CorrectRollInput> = {}): CorrectRollInput => ({ requestId: randomUUID(), expectedUpdatedAt: null, reason: "Reviewed paper register", entries: [{ studentId: learner.documentId, status: "PRESENT" }], ...extra });
  const run = async (s: { documentId: string }, body: CorrectRollInput, person = one) => service.correctAdminSessionRoll(host, await actor(person, service.ADMIN_CORRECT_ROLL, s.documentId), s.documentId, body);
  const read = async (s: { documentId: string }) => service.getAdminSessionRoll(host, await actor(one, service.ADMIN_GET_ROLL, s.documentId), s.documentId);
  const state = async () => ({ sessions: await host.db.query(SESSION).findMany({ orderBy: { id: "asc" }, populate: ["attendances"] }), records: await host.db.query(ATT).findMany({ orderBy: { id: "asc" }, populate: ["student", "recordedBy", "session"] }), events: await host.db.query(EVENT).findMany({ orderBy: { id: "asc" }, populate: ["actor"] }) });
    await t.test("first/null, monotonic roll version independent of session, replay before stale and digest conflict", async () => {
      const s = await session(), body = input(), first = await run(s, body); assert.equal(first.data.entries.length, 3); assert.ok(first.data.updatedAt);
      assertLmsWireSchema({ $ref: "#/components/schemas/LmsAdminPortalCorrectSessionRollResponse" }, first);
      const row = await host.db.query(ATT).findOne({ where: { session: { documentId: s.documentId } }, populate: ["recordedBy"] }); assert.equal(row.recordedBy.documentId, one.documentId);
      const before = await state(); await run(s, body); assert.deepEqual(await state(), before);
      await assert.rejects(run(s, { ...body, reason: "Changed" }), { code: "REQUEST_REPLAY_CONFLICT" }); assert.deepEqual(await state(), before);
      await assert.rejects(run(s, input()), { code: "ROLL_CHANGED" }); assert.deepEqual(await state(), before);
      const second = await run(s, input({ expectedUpdatedAt: first.data.updatedAt, entries: [{ studentId: learner.documentId, status: "LATE" }] }));
      assert.ok(second.data.updatedAt! > first.data.updatedAt!);
      assert.equal(new Date((await host.db.query(SESSION).findOne({ where: { id: s.id } })).updatedAt).toISOString(), new Date(s.updatedAt).toISOString());
      await run(s, body); assert.equal((await state()).events.length, before.events.length + 2);
    });
    await t.test("both actual Admin personas refuse self in transaction and can correct another member", async () => {
      for (const person of [one, two]) {
        const s = await session(), before = await state();
        await assert.rejects(run(s, input({ entries: [{ studentId: person.documentId, status: "PRESENT" }] }), person), { status: 409, code: "SELF_ADMINISTRATION_REFUSED" });
        assert.deepEqual(await state(), before);
        await run(s, input(), person);
        const stored = await host.db.query(ATT).findOne({ where: { session: { documentId: s.documentId } }, populate: ["recordedBy"] }); assert.equal(stored.recordedBy.documentId, person.documentId);
      }
    });
    await t.test("empty, duplicate, trial/nonmember, cancelled, illegal reasons and forged context change nothing", async () => {
      const s = await session(), before = await state();
      for (const [body, status] of [[input({ entries: [] }), 400], [input({ entries: [input().entries[0], input().entries[0]] }), 422], [input({ entries: [{ studentId: "z".repeat(24), status: "PRESENT" }] }), 422], [input({ entries: [{ studentId: learner.documentId, status: "ABSENT" }] }), 422]] as const) {
        await assert.rejects(run(s, body), { status }); assert.deepEqual(await state(), before);
      }
      await assert.rejects(service.correctAdminSessionRoll(host, { kind: "idambox", documentId: one.documentId, operation: service.ADMIN_CORRECT_ROLL }, s.documentId, input()), { code: "LMS_ADMIN_CONTEXT_REQUIRED" });
      await assert.rejects(f.load("lms/model/attendance-recorder").withAdminRecorder(host, await actor(), s.documentId, [learner.documentId], async () => {}), /LMS_ADMIN_REQUEST_MUTATION_REQUIRED/);
      const trusted = f.load("lms/model/timetable").withTrustedSessionChange;
      await trusted(host, s.documentId, () => host.documents(SESSION).update({ documentId: s.documentId, data: { status: "CANCELLED" } } as never));
      const cancelled = await state();
      await assert.rejects(run(s, input()), { code: "ROLL_CLOSED" }); assert.deepEqual(await state(), cancelled);
    });
    await t.test("primary and linked append failures roll back attendance and recorder relations", async () => {
      for (const failAt of [1, 2]) for (const existing of [false, true]) {
        const s = await session();
        if (existing) await run(s, input(), two);
        const version = (await read(s)).data.updatedAt, before = await state(); let active = true, count = 0;
        host.documents.use(async (ctx, next) => { if (active && ctx.uid === EVENT && ctx.action === "create" && ++count === failAt) throw new Error("ROLL_APPEND_FAILURE"); return next(); });
        try { await assert.rejects(run(s, input({ expectedUpdatedAt: version })), /ROLL_APPEND_FAILURE/); } finally { active = false; }
        assert.deepEqual(await state(), before); assert.equal((await read(s)).data.updatedAt, version);
      }
    });
    await t.test("simultaneous first/null corrections have one winner; exact retries append once", async () => {
      const s = await session(), results = await Promise.allSettled([run(s, input()), run(s, input(), two)]);
      assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
      const rejected = results.find(r => r.status === "rejected") as PromiseRejectedResult; assert.equal(rejected.reason.code, "ROLL_CHANGED");
      const other = await session(), body = input(), before = (await state()).events.length;
      await Promise.all([run(other, body), run(other, body)]); assert.equal((await state()).events.length, before + 2);
    });
    await t.test("Admin recorder authority is exact and cannot escape to another async request", async () => {
      const s = await session(), recorder = f.load("lms/model/attendance-recorder") as typeof import("../src/lms/model/attendance-recorder");
      let enabled = true, ready!: () => void, release!: () => void;
      const entered = new Promise<void>(r => { ready = r; }), held = new Promise<void>(r => { release = r; });
      host.documents.use(async (ctx, next) => {
        if (enabled && ctx.uid === ATT && ctx.action === "create") {
          assert.equal(await recorder.adminRecorderMatches(host, s.documentId, learner.documentId, one.documentId), true);
          assert.equal(await recorder.adminRecorderMatches(host, id, learner.documentId, one.documentId), false);
          assert.equal(await recorder.adminRecorderMatches(host, s.documentId, two.documentId, one.documentId), false);
          assert.equal(await recorder.adminRecorderMatches(host, s.documentId, learner.documentId, two.documentId), false);
          ready(); await held;
        }
        return next();
      });
      const saving = run(s, input());
      // No external SQL while SQLite's single connection is held. The socket-free guard test probes a competing write.
      try { await Promise.race([entered, saving.then(() => { throw new Error("Recorder probe not reached"); })]);
        assert.equal(await recorder.adminRecorderMatches(host, s.documentId, learner.documentId, one.documentId), false);
      } finally { release(); await saving; enabled = false; }
      assert.equal(await recorder.adminRecorderMatches(host, s.documentId, learner.documentId, one.documentId), false);
    });
    await t.test("Document/raw/bulk/relation/inverse bypasses refuse with records, relations and events unchanged", async () => {
      const s = await session(); await run(s, input());
      const row = await host.db.query(ATT).findOne({ where: { session: { documentId: s.documentId } } });
      const manager = host.db.entityManager as any;
      const probes: (() => Promise<unknown>)[] = [
        () => host.documents(ATT).update({ documentId: row.documentId, data: { status: "LATE" } } as never),
        () => host.documents(ATT).create({ data: { session: s.documentId, student: two.documentId, status: "PRESENT", recordedBy: two.documentId, recordedAt: new Date().toISOString() } } as never),
        () => host.db.query(ATT).create({ data: { status: "PRESENT", recordedAt: Date.now() } }),
        () => host.db.query(ATT).update({ where: { id: row.id }, data: { status: "LATE" } }),
        () => host.db.query(ATT).updateMany({ where: { id: row.id }, data: { note: "forged" } }),
        () => host.db.query(ATT).delete({ where: { id: row.id } }),
        () => host.db.query(ATT).deleteMany({ where: { id: row.id } }),
        () => host.db.query(SESSION).delete({ where: { id: s.id } }),
        () => manager.deleteRelations(ATT, row.id, {}),
        () => manager.deleteRelations(SESSION, s.id, {}),
        () => host.documents(SESSION).update({ documentId: s.documentId, data: { attendances: { set: [] } } } as never),
        () => host.db.query(SESSION).update({ where: { id: s.id }, data: { attendances: { set: [] } } }),
        () => host.db.query(SESSION).updateMany({ where: { id: s.id }, data: { attendances: { disconnect: [row.id] } } }),
      ];
      for (const data of [{ status: "LATE" }, { note: "forged" }, { absenceReason: "SICK" }, { recordedAt: Date.now() }, { recordedBy: { set: [two.id] } }, { student: { set: [two.id] } }, { session: { set: [s.id] } }]) {
        probes.push(() => host.db.query(ATT).update({ where: { id: row.id }, data: data as never }));
        probes.push(() => host.db.query(ATT).updateMany({ where: { id: row.id }, data: data as never }));
      }
      probes.push(() => host.db.query(ATT).createMany({ data: [{ status: "PRESENT", recordedAt: Date.now() }] }));
      probes.push(() => host.db.query(SESSION).create({ data: { lmsClass: f.cls.id, campus: f.campus.id,
        startsAt: centreInstant("2020-05-02", 9).getTime(), endsAt: centreInstant("2020-05-02", 10).getTime(), attendances: { connect: [row.id] } } as never }));
      probes.push(() => host.documents(SESSION).create({ data: { lmsClass: f.cls.documentId, campus: f.campus.documentId,
        startsAt: centreInstant("2020-05-01", 9).toISOString(), endsAt: centreInstant("2020-05-01", 10).toISOString(), attendances: { connect: [row.documentId] } } } as never));
      for (const method of ["attachRelations", "updateRelations"]) {
        for (const data of [{ recordedBy: { set: [two.id] } }, { student: { set: [two.id] } }, { session: { set: [s.id] } }]) probes.push(() => manager[method](ATT, row.id, data));
        for (const data of [{ attendances: { set: [] } }, { attendances: { connect: [row.id] } }, { attendances: { disconnect: [row.id] } }]) probes.push(() => manager[method](SESSION, s.id, data));
      }
      for (const probe of probes) { const before = await state(); await assert.rejects(probe()); assert.deepEqual(await state(), before); }
    });
  } finally { f.restore(); await runtime.close(); }
});

test("HTTP Admin roll isolates grants, Tutor window and family projections", { timeout: 600_000 }, async () => {
  const runtime = await bootLmsEndpointRuntime("admin_roll_http"); const host = runtime.strapi;
  try {
    const actors = await createAdminMatrixActors(runtime);
    const learner = await host.db.query(USER).findOne({ where: { email: "lms.student.one@idambox.com" } });
    const cls = await host.db.query("api::lms-class.lms-class").findOne({ where: { className: "LMS Development Class A" }, populate: ["campus", "students"] }); assert.ok(cls && learner);
    await seedMemberships(host, () => host.documents("api::lms-class.lms-class").update({ documentId: cls.documentId,
      data: { students: { connect: [actors.one.documentId, actors.two.documentId] } } } as never));
    const session = await host.documents(SESSION).create({ data: { lmsClass: cls.documentId, onlineLink: "https://meeting.example.test/admin-roll",
      startsAt: centreInstant("2020-02-01", 9).toISOString(), endsAt: centreInstant("2020-02-01", 10).toISOString() } } as never);
    const guardian = await host.db.query(USER).findOne({ where: { email: "jane.doe@idambox.com" } }); assert.ok(guardian);
    const family = require(`${host.dirs.dist.root}/src/lms/family/links.js`) as typeof import("../src/lms/family/links");
    await family.assignParentRole(host, guardian.documentId);
    await family.linkGuardian(host, { guardian: guardian.documentId, student: learner.documentId, relationship: "PARENT", source: "CENTRE", actorDocumentId: null, actorRole: "Test" });
    const tokens = { student: await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com")), tutor: await runtime.token(await runtime.subjectFor("lms.tutor@idambox.com")), parent: await runtime.token(await runtime.subjectFor("jane.doe@idambox.com")) };
    const request = (method: string, token?: string, body?: unknown, target = session.documentId) => runtime.request(`/api/v1/lms/admin/sessions/${target}/roll`, {
      method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), "content-type": "application/json" }, ...(body ? { body: JSON.stringify({ data: body }) } : {}) });
    const input = (studentId = learner.documentId) => ({ requestId: randomUUID(), expectedUpdatedAt: null, reason: "Verified paper roll", entries: [{ studentId, status: "ABSENT", absenceReason: "SICK", note: "private-admin-roll-sentinel" }] });
    const state = async () => ({ records: await host.db.query(ATT).findMany({ orderBy: { id: "asc" }, populate: ["student", "recordedBy", "session"] }), events: await host.db.query(EVENT).findMany({ orderBy: { id: "asc" } }) });
    const before = await state();
    for (const method of ["GET", "PUT"]) {
      assert.equal((await request(method, undefined, method === "PUT" ? input() : undefined)).status, 401);
      for (const token of [tokens.student, tokens.tutor, tokens.parent, actors.tokens.parentOnly, actors.tokens.copiedAdmin, actors.tokens.sourcePrincipal, actors.tokens.administratorCsrm]) {
        assert.equal((await request(method, token, method === "PUT" ? input() : undefined)).status, 403);
      }
      for (const target of ["bad", "z".repeat(24), actors.one.documentId]) assert.equal((await request(method, actors.tokens.administratorOne, method === "PUT" ? input() : undefined, target)).status, 404);
    }
    for (const [person, token] of [[actors.one, actors.tokens.administratorOne], [actors.two, actors.tokens.administratorTwo]] as const) {
      const response = await request("PUT", token, input(person.documentId)); assert.equal(response.status, 409);
      assert.ok(JSON.stringify(await response.json()).includes("SELF_ADMINISTRATION_REFUSED")); assert.deepEqual(await state(), before);
    }
    const tutorBody = { expectedUpdatedAt: null, entries: [{ studentId: learner.documentId, status: "PRESENT" }] };
    const tutorRequest = (target: string) => runtime.request(`/api/v1/lms/sessions/${target}/roll`, { method: "PUT", headers: { authorization: `Bearer ${tokens.tutor}`, "content-type": "application/json" }, body: JSON.stringify({ data: tutorBody }) });
    assert.equal((await tutorRequest(session.documentId)).status, 409);
    const future = await host.documents(SESSION).create({ data: { lmsClass: cls.documentId, onlineLink: "https://meeting.example.test/admin-roll",
      startsAt: centreInstant("2099-02-01", 9).toISOString(), endsAt: centreInstant("2099-02-01", 10).toISOString() } } as never);
    assert.equal((await tutorRequest(future.documentId)).status, 409); assert.deepEqual(await state(), before);
    const body = input(), response = await request("PUT", actors.tokens.administratorOne, body); assert.equal(response.status, 200);
    const dto = await response.json() as any; assertLmsWireSchema({ $ref: "#/components/schemas/LmsAdminPortalCorrectSessionRollResponse" }, dto);
    assert.ok(JSON.stringify(dto).includes("private-admin-roll-sentinel")); assert.equal(JSON.stringify(dto).includes("recordedBy"), false);
    const recorded = await state(); await request("PUT", actors.tokens.administratorOne, body); assert.deepEqual(await state(), recorded);
    assert.equal((await request("PUT", actors.tokens.administratorTwo, { ...input(), expectedUpdatedAt: dto.data.updatedAt })).status, 200);
    const get = await request("GET", actors.tokens.administratorTwo); assert.equal(get.status, 200);
    assertLmsWireSchema({ $ref: "#/components/schemas/LmsAdminPortalGetSessionRollResponse" }, await get.json());
    for (const [url, token] of [["/api/v1/lms/attendance", tokens.student], [`/api/v1/lms/children/${learner.documentId}/attendance`, tokens.parent]]) {
      const own = await runtime.request(url, { headers: { authorization: `Bearer ${token}` } });
      assert.equal(own.status, 200); assert.equal((await own.text()).includes("private-admin-roll-sentinel"), false);
    }
    const final = await state();
    const fn = await host.db.query("api::function.function").findOne({ where: { name: "Enrolments", application: { slug: "lms" } } }); assert.ok(fn);
    await host.documents("api::role.role").update({ documentId: actors.admin.documentId, data: { functions: [fn.documentId] } } as never);
    for (const method of ["GET", "PUT"]) assert.equal((await request(method, actors.tokens.administratorOne, method === "PUT" ? input() : undefined)).status, 403);
    assert.deepEqual(await state(), final);
  } finally { await runtime.close(); }
});

test("HTTP Admin roll refuses disabled LMS without attendance or event changes", { timeout: 600_000 }, async () => {
  const runtime = await bootLmsEndpointRuntime("admin_roll_off", { IDAMBOX_APP_LMS_ENABLED: "false" });
  try {
    const token = await runtime.token(await runtime.subjectFor("jane.doe@idambox.com"));
    const counts = async () => [await runtime.strapi.db.query(ATT).count(), await runtime.strapi.db.query(EVENT).count()]; const before = await counts();
    for (const method of ["GET", "PUT"]) {
      const response = await runtime.request(`/api/v1/lms/admin/sessions/${id}/roll`, { method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, ...(method === "PUT" ? { body: JSON.stringify({ data: {} }) } : {}) });
      assert.equal(response.status, 403); assert.deepEqual(await counts(), before);
    }
  } finally { await runtime.close(); }
});
