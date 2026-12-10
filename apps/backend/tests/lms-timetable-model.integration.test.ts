import { seedMemberships } from "./helpers/lms-membership-fixture";
import assert from "node:assert/strict";
import path from "node:path";

import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";

/* docs/contract-gaps/lms-phase-19-timetable-attendance.md items 1 and 2: the session and attendance invariants. */
const LEVEL = "api::lms-level.lms-level";
const SUBJECT = "api::lms-subject.lms-subject";
const SUBJECT_LEVEL = "api::lms-subject-level.lms-subject-level";
const PERIOD = "api::lms-academic-period.lms-academic-period";
const CAMPUS = "api::lms-campus.lms-campus";
const CLASS = "api::lms-class.lms-class";
const SESSION = "api::lms-session.lms-session";
const ATTENDANCE = "api::lms-attendance.lms-attendance";
const USER = "api::idambox-user.idambox-user";

type Row = { documentId: string; [attribute: string]: unknown };
type Documents = {
  create: (input: { data: Record<string, unknown> }) => Promise<Row>;
  update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<Row | null>;
  delete: (input: { documentId: string }) => Promise<unknown>;
};
const hasCode = (code: string) => (error: unknown) => {
  assert.ok(error instanceof Error);
  assert.match(error.message, new RegExp(`^${code}:`));
  return true;
};

for (const enabled of ["true", "false"]) {
  bothEngines(`timetable model with LMS ${enabled}`, async (dialect, t) => {
    const booted = await bootLmsDomainRuntime("domain_timetable", { dialect, environment: { IDAMBOX_APP_LMS_ENABLED: enabled } });
    try {
      const strapi = booted.strapi;
      const docs = (uid: string): Documents => {
        const api = strapi.documents(uid as never) as unknown as Documents;
        if (uid !== ATTENDANCE) return api;
        const seed = require(path.resolve(strapi.dirs.dist.root, "src/lms/model/attendance-recorder")).withSeedAttendance;
        return { ...api, create: input => seed(strapi, () => api.create(input)), update: input => seed(strapi, () => api.update(input)) };
      };
      const subject = await docs(SUBJECT).create({ data: { name: "Maths" } });
      const level = await docs(LEVEL).create({ data: { name: "Grade 5", value: 5 } });
      const subjectLevel = await docs(SUBJECT_LEVEL).create({ data: { subject: subject.documentId, level: level.documentId } });
      const period = await docs(PERIOD).create({ data: { year: 2026, periodType: "TERM", sequence: 1 } });
      const campus = await docs(CAMPUS).create({ data: { name: "North", code: "NTH" } });
      const user = (name: string) => docs(USER).create({ data: { username: name, email: `${name}@lms.test`, displayName: name, accountStatus: "active", protected: false } });
      const [student, other, tutor] = [await user("tt-student"), await user("tt-other"), await user("tt-tutor")];
      const klass = await seedMemberships(strapi, () => docs(CLASS).create({ data: { className: "Maths 5A", subjectLevel: subjectLevel.documentId, academicPeriod: period.documentId,
        students: [student.documentId], tutors: [tutor.documentId] } }));
      const second = await docs(CLASS).create({ data: { className: "Maths 5B", subjectLevel: subjectLevel.documentId, academicPeriod: period.documentId } });
      const at = (day: number, hour = 9) => new Date(Date.UTC(2026, 1, day, hour - 11)).toISOString();
      const session = (data: Record<string, unknown>) => docs(SESSION).create({ data: { lmsClass: klass.documentId, startsAt: at(2), endsAt: at(2, 10), campus: campus.documentId, ...data } });

      await t.test("both types are registered whatever IDAMBOX_APP_LMS_ENABLED says", () => {
        for (const [uid, table] of [[SESSION, "lms_sessions"], [ATTENDANCE, "lms_attendances"]] as const) {
          assert.equal(strapi.db.metadata.get(uid as never).tableName, table);
        }
      });

      let first: Row;
      await t.test("a session with a campus and room, defaults SCHEDULED and REGULAR", async () => {
        first = await session({ room: "4" });
        assert.equal(first.status, "SCHEDULED");
        assert.equal(first.kind, "REGULAR");
        await docs(SESSION).create({ data: { lmsClass: klass.documentId, startsAt: at(9), endsAt: at(9, 10), onlineLink: "https://meet.example.test/a" } });
      });

      await t.test("session field invariants", async () => {
        await assert.rejects(docs(SESSION).create({ data: { startsAt: at(3), endsAt: at(3, 10), campus: campus.documentId } }), hasCode("LMS_REQUIRED_RELATION"));
        await assert.rejects(session({ startsAt: at(3, 10), endsAt: at(3, 9) }), hasCode("LMS_FIELD_INVALID"));
        await assert.rejects(session({ startsAt: at(3, 8), endsAt: at(3, 17) }), hasCode("LMS_FIELD_INVALID"));
        await assert.rejects(session({ startsAt: at(3), endsAt: at(3, 10), campus: null }), hasCode("LMS_FIELD_INVALID"));
        await assert.rejects(session({ startsAt: at(3), endsAt: at(3, 10), campus: null, onlineLink: "http://insecure.example.test" }), hasCode("LMS_FIELD_INVALID"));
        await assert.rejects(session({ startsAt: at(3), endsAt: at(3, 10), campus: null, onlineLink: "https://x.example.test", room: "4" }), hasCode("LMS_FIELD_INVALID"));
        await assert.rejects(session({ startsAt: at(3), endsAt: at(3, 10), originalStartsAt: at(1) }), hasCode("LMS_FIELD_INVALID"));
        await assert.rejects(session({}), hasCode("LMS_DUPLICATE_KEY"));
      });

      await t.test("make-up sessions name a session of the same class", async () => {
        await assert.rejects(session({ startsAt: at(4), endsAt: at(4, 10), kind: "MAKE_UP" }), hasCode("LMS_FIELD_INVALID"));
        await assert.rejects(session({ startsAt: at(4), endsAt: at(4, 10), makeUpFor: first.documentId }), hasCode("LMS_FIELD_INVALID"));
        const foreign = await docs(SESSION).create({ data: { lmsClass: second.documentId, startsAt: at(4), endsAt: at(4, 10), campus: campus.documentId } });
        await assert.rejects(session({ startsAt: at(5), endsAt: at(5, 10), kind: "MAKE_UP", makeUpFor: foreign.documentId }), hasCode("LMS_FIELD_INVALID"));
        const { withTrustedSessionChange } = require(path.join(strapi.dirs.dist.root, "src/lms/model/timetable.js")) as typeof import("../src/lms/model/timetable");
        await assert.rejects(session({ startsAt: at(5), endsAt: at(5, 10), kind: "MAKE_UP", makeUpFor: first.documentId }), hasCode("LMS_SESSION_CHANGE_ACTION_REQUIRED"));
        const makeUp = await withTrustedSessionChange(strapi, first.documentId, () => session({ startsAt: at(5), endsAt: at(5, 10), kind: "MAKE_UP", makeUpFor: first.documentId }));
        await assert.rejects(docs(SESSION).delete({ documentId: first.documentId }), hasCode("LMS_DEPENDANTS_EXIST"));
        await docs(SESSION).delete({ documentId: makeUp.documentId });
        await docs(SESSION).delete({ documentId: foreign.documentId });
      });

      await t.test("protected fields change only through a session change action", async () => {
        for (const data of [{ status: "CANCELLED" }, { startsAt: at(2, 8) }, { endsAt: at(2, 11) }, { kind: "MAKE_UP" }, { lmsClass: second.documentId }, { originalStartsAt: at(1) }]) {
          await assert.rejects(docs(SESSION).update({ documentId: first.documentId, data }), hasCode("LMS_SESSION_CHANGE_ACTION_REQUIRED"), JSON.stringify(data));
        }
        await docs(SESSION).update({ documentId: first.documentId, data: { room: "5", status: "SCHEDULED", startsAt: at(2) } });
        const { withTrustedSessionChange } = require(path.join(strapi.dirs.dist.root, "src/lms/model/timetable.js")) as typeof import("../src/lms/model/timetable");
        await withTrustedSessionChange(strapi, first.documentId, () => docs(SESSION).update({ documentId: first.documentId, data: { status: "CANCELLED", changeNote: "Staff training" } }));
        await withTrustedSessionChange(strapi, first.documentId, () => docs(SESSION).update({ documentId: first.documentId, data: { status: "SCHEDULED", changeNote: null } }));
      });

      await t.test("attendance invariants", async () => {
        const base = { session: first.documentId, student: student.documentId, recordedBy: tutor.documentId, recordedAt: new Date().toISOString() };
        await assert.rejects(docs(ATTENDANCE).create({ data: { ...base, status: "ABSENT" } }), hasCode("LMS_FIELD_INVALID"));
        await assert.rejects(docs(ATTENDANCE).create({ data: { ...base, status: "PRESENT", absenceReason: "SICK" } }), hasCode("LMS_FIELD_INVALID"));
        await assert.rejects(docs(ATTENDANCE).create({ data: { ...base, student: other.documentId, status: "PRESENT" } }), hasCode("LMS_FIELD_INVALID"));
        await assert.rejects(docs(ATTENDANCE).create({ data: { ...base, recordedBy: other.documentId, status: "PRESENT" } }), hasCode("LMS_FIELD_INVALID"));
        await assert.rejects(docs(ATTENDANCE).create({ data: { ...base, recordedAt: undefined, status: "PRESENT" } }), hasCode("LMS_FIELD_INVALID"));
        const row = await docs(ATTENDANCE).create({ data: { ...base, status: "EXCUSED", absenceReason: "APPOINTMENT", note: "Dentist" } });
        await assert.rejects(docs(ATTENDANCE).create({ data: { ...base, status: "PRESENT" } }), hasCode("LMS_DUPLICATE_KEY"));
        await docs(ATTENDANCE).update({ documentId: row.documentId, data: { status: "PRESENT", absenceReason: null } });
        await assert.rejects(docs(ATTENDANCE).update({ documentId: row.documentId, data: { student: other.documentId } }), hasCode("LMS_IMMUTABLE_IDENTITY"));
        await assert.rejects(docs(SESSION).delete({ documentId: first.documentId }), hasCode("LMS_DEPENDANTS_EXIST"));
      });

      await t.test("classes and campuses with sessions cannot be deleted", async () => {
        await assert.rejects(seedMemberships(strapi, () => docs(CLASS).delete({ documentId: klass.documentId })), hasCode("LMS_DEPENDANTS_EXIST"));
        await assert.rejects(docs(CAMPUS).delete({ documentId: campus.documentId }), hasCode("LMS_DEPENDANTS_EXIST"));
      });
    } finally { await booted.close(); }
  });
}

bothEngines("sessions protect operational class references through model relation shapes", async (dialect, t) => {
  const runtime = await bootLmsDomainRuntime("class_session_references", { dialect });
  const { lifecycleFixture } = await import("./helpers/lms-admin-lifecycle-fixture");
  const f = await lifecycleFixture(runtime.strapi), host = runtime.strapi;
  try {
    const campus = await f.create(CAMPUS, { name: "Alternate timetable campus", code: "ALT-TT" });
    const session = await f.session();
    for (const value of [campus.documentId, { documentId: campus.documentId }, { set: [campus.documentId] }, { connect: [campus.documentId], disconnect: [f.campus.documentId] }]) {
      await assert.rejects(host.documents(CLASS).update({ documentId: f.cls.documentId, data: { campus: value } } as never), hasCode("CLASS_REFERENCES_IMMUTABLE"));
    }
    await host.documents(CLASS).update({ documentId: f.cls.documentId, data: { classDayTime: "Tuesday 4 pm" } });
    // A stored legacy value outside today's bounds never blocks an unrelated write; supplying it again is refused.
    const meta = host.db.metadata.get(CLASS as never) as { tableName: string; attributes: Record<string, { columnName?: string }> };
    await host.db.connection(meta.tableName).where(meta.attributes.documentId.columnName ?? "document_id", f.cls.documentId)
      .update({ [meta.attributes.zoomLink.columnName ?? "zoom_link"]: "http://legacy.example.test/room" });
    await host.documents(CLASS).update({ documentId: f.cls.documentId, data: { classDayTime: "Wednesday 4 pm" } });
    await assert.rejects(host.documents(CLASS).update({ documentId: f.cls.documentId, data: { zoomLink: "http://legacy.example.test/room" } }), hasCode("LMS_FIELD_INVALID"));
    const changes = require(path.resolve(host.dirs.dist.root, "src/lms/model/timetable")) as typeof import("../src/lms/model/timetable");
    await changes.withTrustedSessionChange(host, session.documentId, () => host.documents(SESSION).update({ documentId: session.documentId, data: { status: "CANCELLED" } }));
    // Cancelling a session preserves its history and does not make its class references mutable again.
    await assert.rejects(host.documents(CLASS).update({ documentId: f.cls.documentId, data: { campus: campus.documentId } } as never), hasCode("CLASS_REFERENCES_IMMUTABLE"));
    const current = await host.db.query(CLASS).findOne({ where: { documentId: f.cls.documentId }, populate: ["campus"] });
    assert.equal(current.campus.documentId, f.campus.documentId);
    assert.equal(await host.db.query("api::lms-event-log.lms-event-log").count(), 0);
  } finally { f.restore(); await runtime.close(); }
});

bothEngines("session change boundary refuses raw, bulk, manager and inverse bypasses without state change", async (dialect, t) => {
  const runtime = await bootLmsDomainRuntime("session_write_guard", { dialect });
  const { lifecycleFixture } = await import("./helpers/lms-admin-lifecycle-fixture");
  const host = runtime.strapi, f = await lifecycleFixture(host);
  const changes = f.load("lms/model/timetable") as typeof import("../src/lms/model/timetable");
  const { centreInstant } = f.load("lms/timetable/centre-time") as typeof import("../src/lms/timetable/centre-time");
  try {
    const cls = await f.create(CLASS, { className: "Other guarded class", subjectLevel: f.subjectLevel.documentId, academicPeriod: f.period.documentId, campus: f.campus.documentId });
    const start = centreInstant("2099-08-01", 9).toISOString(), end = centreInstant("2099-08-01", 10).toISOString();
    const first = await f.create(SESSION, { lmsClass: f.cls.documentId, campus: f.campus.documentId, startsAt: start, endsAt: end });
    const other = await f.create(SESSION, { lmsClass: cls.documentId, campus: f.campus.documentId, startsAt: start, endsAt: end });
    const makeUp = await changes.withTrustedSessionChange(host, first.documentId, () => f.create(SESSION, { lmsClass: f.cls.documentId,
      campus: f.campus.documentId, startsAt: centreInstant("2099-08-02", 9).toISOString(), endsAt: centreInstant("2099-08-02", 10).toISOString(), kind: "MAKE_UP", makeUpFor: first.documentId }));
    const state = async () => ({ sessions: (await host.db.query(SESSION).findMany({ orderBy: { id: "asc" }, populate: ["lmsClass", "makeUpFor"] })).map(row => ({ ...row,
      lmsClass: row.lmsClass?.documentId ?? null, makeUpFor: row.makeUpFor?.documentId ?? null })),
      classes: (await host.db.query(CLASS).findMany({ orderBy: { id: "asc" }, populate: ["sessions"] })).map(row => ({ id: row.documentId, sessions: row.sessions.map((r: { documentId: string }) => r.documentId).sort() })),
      events: await host.db.query("api::lms-event-log.lms-event-log").findMany({ orderBy: { id: "asc" } }) });
    const unchanged = async (write: () => Promise<unknown>) => { const before = await state(); await assert.rejects(write()); assert.deepEqual(await state(), before); };
    const manager = host.db.entityManager as unknown as Record<string, (uid: string, id: unknown, data: unknown) => Promise<unknown>>;
    for (const field of ["startsAt", "endsAt", "originalStartsAt", "status", "kind", "lmsClass", "makeUpFor"] as const) {
      await t.test(`Document/raw/bulk ${field} refused`, async () => {
        const date = centreInstant("2099-08-03", field === "endsAt" ? 10 : 9).toISOString();
        const value = field === "status" ? "CANCELLED" : field === "kind" ? "MAKE_UP" : field === "lmsClass" ? cls.documentId : field === "makeUpFor" ? other.documentId : date;
        const target = field === "makeUpFor" ? makeUp : first;
        await unchanged(() => host.documents(SESSION).update({ documentId: target.documentId, data: { [field]: value } } as never));
        const raw = field === "lmsClass" ? cls.id : field === "makeUpFor" ? other.id : value;
        await unchanged(() => host.db.query(SESSION).update({ where: { id: target.id }, data: { [field]: raw } } as never));
        await unchanged(() => host.db.query(SESSION).updateMany({ where: { id: target.id }, data: { [field]: raw } } as never));
        for (const method of ["attachRelations", "updateRelations"]) await unchanged(() => manager[method](SESSION, target.id, { [field]: raw }));
      });
    }
    for (const method of ["attachRelations", "updateRelations"]) for (const shape of ["set", "connect", "disconnect"] as const) {
      await t.test(`${method} ${shape} on class, original and make-up refused`, async () => {
        await unchanged(() => manager[method](SESSION, first.id, { lmsClass: { [shape]: [{ id: shape === "disconnect" ? f.cls.id : cls.id }] } }));
        await unchanged(() => manager[method](SESSION, makeUp.id, { makeUpFor: { [shape]: [{ id: shape === "disconnect" ? first.id : other.id }] } }));
        // The original is also protected: using its makeUpFor relation must not create a chain bypass.
        if (shape !== "disconnect") await unchanged(() => manager[method](SESSION, first.id, { makeUpFor: { [shape]: [{ id: other.id }] } }));
        await unchanged(() => manager[method](CLASS, shape === "disconnect" ? f.cls.id : cls.id,
          { sessions: { [shape]: [{ id: first.id }] } }));
      });
    }
    for (const data of [{ set: [] }, { disconnect: [first.documentId] }]) {
      await unchanged(() => host.documents(CLASS).update({ documentId: f.cls.documentId, data: { sessions: data } } as never));
      await unchanged(() => host.db.query(CLASS).update({ where: { id: f.cls.id }, data: { sessions: data } } as never));
    }
    await unchanged(() => host.documents(CLASS).update({ documentId: cls.documentId, data: { sessions: { connect: [first.documentId] } } } as never));
    await unchanged(() => host.documents(CLASS).create({ data: { className: "Nested bypass", academicPeriod: f.period.documentId,
      subjectLevel: f.subjectLevel.documentId, sessions: [first.documentId] } } as never));
    await unchanged(() => host.db.query(SESSION).create({ data: { documentId: "r".repeat(24), startsAt: start, endsAt: end, kind: "MAKE_UP", makeUpFor: first.id } } as never));
    await unchanged(() => host.db.query(SESSION).create({ data: { documentId: "s".repeat(24), startsAt: start, endsAt: end, originalStartsAt: start } } as never));
    // Even a trusted capability cannot change a make-up's class/original to an inconsistent pair.
    await unchanged(() => changes.withTrustedSessionChange(host, makeUp.documentId, () => host.documents(SESSION).update({ documentId: makeUp.documentId, data: { makeUpFor: { set: [other.documentId] } } } as never)));
    // Async context is request-local, not a host-global flag. Another request cannot borrow a live capability.
    // PostgreSQL only: SQLite has one connection, so a second request waits behind the held transaction and times out.
    // The socket-free "async transaction isolation" test covers the same rule without a database.
    if (host.db.dialect.client === "postgres") {
      let entered!: () => void, release!: () => void;
      const ready = new Promise<void>(resolve => { entered = resolve; }), held = new Promise<void>(resolve => { release = resolve; });
      const trusted = changes.withTrustedSessionChange(host, first.documentId, async () => { entered(); await held; });
      await ready;
      try { await unchanged(() => host.db.query(SESSION).update({ where: { id: first.id }, data: { status: "CANCELLED" } })); }
      finally { release(); await trusted; }
    }
  } finally { f.restore(); await runtime.close(); }
});

// Register-time proof is socket-free: metadata is deliberately unavailable and the synthetic inverse is added
// after registration to prove a missing schema field is never cached as an exemption.
import test from "node:test";
import type { Core } from "@strapi/strapi";
import { registerSessionChangeGuard, withTrustedSessionChange } from "../src/lms/model/timetable";

test("session guard pure registration and async transaction isolation", async () => {
  const first = { id: 1, documentId: "a".repeat(24), status: "SCHEDULED", startsAt: "2099-01-01T00:00:00.000Z", endsAt: "2099-01-01T01:00:00.000Z", originalStartsAt: null,
    lmsClass: { id: 3, documentId: "c".repeat(24) }, makeUpFor: null };
  const cls = { id: 3, documentId: "c".repeat(24), sessions: [first] };
  const original = { id: 4, documentId: "d".repeat(24), makeUps: [first] };
  const rows: Record<string, any[]> = { [SESSION]: [first, original], [CLASS]: [cls] };
  const schemas: Record<string, any> = { [SESSION]: { attributes: {} }, [CLASS]: { attributes: { sessions: { target: SESSION, mappedBy: "lmsClass" } } } };
  const hooks: any[] = []; let writes = 0;
  const trx = {}; let activeTrx = trx;
  const host = { contentTypes: schemas, db: {
    inTransaction: () => true, transaction: async () => ({ get: () => activeTrx }),
    metadata: { get: () => { throw new Error("REGISTER_METADATA_FORBIDDEN"); } },
    entityManager: { attachRelations: async () => { writes++; }, updateRelations: async () => { writes++; } },
    lifecycles: { subscribe: (value: unknown) => hooks.push(value) },
    query: (uid: string) => ({
      findOne: async ({ where }: any) => rows[uid]?.find(row => Object.entries(where).every(([key, value]) => row[key] === value)) ?? null,
      findMany: async ({ where }: any) => rows[uid]?.filter(row => !where || Object.entries(where).every(([key, value]) => row[key] === value)) ?? [],
    }),
  } } as unknown as Core.Strapi;
  registerSessionChangeGuard(host, error => error);
  assert.ok(hooks[0].models.includes(CLASS)); assert.ok(hooks[0].models.includes(SESSION));
  const before = JSON.parse(JSON.stringify(rows));
  for (const method of ["beforeUpdate", "beforeUpdateMany"]) for (const data of [{ status: "SCHEDULED" }, { status: "CANCELLED" }, { startsAt: "2099-01-02T00:00:00.000Z" }, { originalStartsAt: first.startsAt }]) {
    await assert.rejects(hooks[0][method]({ model: { uid: SESSION }, params: { where: { id: 1 }, data } }), { code: "LMS_SESSION_CHANGE_ACTION_REQUIRED" });
    assert.deepEqual(rows, before);
  }
  const manager = host.db.entityManager as any;
  for (const method of ["attachRelations", "updateRelations"]) {
    await assert.rejects(manager[method](CLASS, 3, { sessions: { set: [] } }), { code: "LMS_SESSION_CHANGE_ACTION_REQUIRED" });
    await assert.rejects(manager[method](SESSION, 1, { makeUpFor: { set: [original.documentId] } }), { code: "LMS_SESSION_CHANGE_ACTION_REQUIRED" });
    assert.deepEqual(rows, before);
  }
  schemas[SESSION].attributes.makeUps = { target: SESSION, mappedBy: "makeUpFor" };
  // A self-relation can be both the owning and the inverse side on the same model.
  await assert.rejects(manager.updateRelations(SESSION, 4, { makeUps: { set: [] } }), { code: "LMS_SESSION_CHANGE_ACTION_REQUIRED" });
  let release!: () => void, ready!: () => void;
  const entered = new Promise<void>(resolve => { ready = resolve; }), held = new Promise<void>(resolve => { release = resolve; });
  const allowed = withTrustedSessionChange(host, first.documentId, async () => {
    ready(); await held;
    await hooks[0].beforeUpdate({ model: { uid: SESSION }, params: { where: { id: 1 }, data: { status: "CANCELLED" } } });
  });
  await entered;
  try { await assert.rejects(hooks[0].beforeUpdate({ model: { uid: SESSION }, params: { where: { id: 1 }, data: { status: "CANCELLED" } } }), { code: "LMS_SESSION_CHANGE_ACTION_REQUIRED" }); }
  finally { release(); await allowed; }
  await withTrustedSessionChange(host, first.documentId, async () => {
    activeTrx = {};
    try { await assert.rejects(hooks[0].beforeUpdate({ model: { uid: SESSION }, params: { where: { id: 1 }, data: { status: "CANCELLED" } } }), { code: "LMS_SESSION_CHANGE_ACTION_REQUIRED" }); }
    finally { activeTrx = trx; }
  });
  for (const data of [{ originalStartsAt: first.startsAt }, { kind: "MAKE_UP", makeUpFor: first.id }]) {
    await assert.rejects(hooks[0].beforeCreate({ model: { uid: SESSION }, params: { data } }), { code: "LMS_SESSION_CHANGE_ACTION_REQUIRED" });
  }
  assert.equal(writes, 0); assert.deepEqual(rows, before);
});
