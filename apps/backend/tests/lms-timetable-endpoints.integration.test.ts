import { seedMemberships } from "./helpers/lms-membership-fixture";
import assert from "node:assert/strict";
import test from "node:test";
import type { UID } from "@strapi/strapi";
import { assertLmsWireSchema, bootLmsEndpointRuntime, createAdminMatrixActors } from "./helpers/lms-endpoint-runtime";
import { addDays, centreDay, centreInstant, isoWeekday } from "../src/lms/timetable/centre-time";

const USER = "api::idambox-user.idambox-user";
const CLASS = "api::lms-class.lms-class";
const CAMPUS = "api::lms-campus.lms-campus";
const SESSION = "api::lms-session.lms-session";
const EVENT = "api::lms-event-log.lms-event-log";
type Row = { id: number; documentId: string; [key: string]: unknown };
type Json = Record<string, unknown>;

test("centre time keeps wall-clock times across daylight saving", () => {
  // 2026-04-05 03:00 AEDT ends daylight saving in Sydney; 9 am stays 9 am on both sides.
  assert.equal(centreInstant("2026-04-04", 9).toISOString(), "2026-04-03T22:00:00.000Z");
  assert.equal(centreInstant("2026-04-11", 9).toISOString(), "2026-04-10T23:00:00.000Z");
  // Daylight saving starts 2026-10-04.
  assert.equal(centreInstant("2026-10-03", 9).toISOString(), "2026-10-02T23:00:00.000Z");
  assert.equal(centreInstant("2026-10-10", 9).toISOString(), "2026-10-09T22:00:00.000Z");
  assert.equal(centreDay(new Date("2026-04-03T22:00:00.000Z")), "2026-04-04");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(isoWeekday("2026-11-30"), 1);
  assert.equal(isoWeekday("2026-12-06"), 7);
});

// lms-phase-19-timetable-attendance items 3 to 6.
test("sessions, roll and own attendance are scoped, bounded and fail closed", { timeout: 600_000 }, async t => {
  const runtime = await bootLmsEndpointRuntime("lms_timetable");
  try {
    const { strapi } = runtime;
    const query = (uid: string) => strapi.db.query(uid as UID.ContentType);
    const docs = (uid: string) => strapi.documents(uid as never) as unknown as { create: (args: { data: Json }) => Promise<Row>; update: (args: { documentId: string; data: Json }) => Promise<Row> };
    const person = async (email: string) => await query(USER).findOne({ where: { email } }) as Row;
    const one = await person("lms.student.one@idambox.com");
    const analystRow = await person("lms.tutor.analyst@idambox.com");
    const tokenFor = async (email: Parameters<typeof runtime.subjectFor>[0], app: "lms" | "csrm" = "lms") => runtime.token(await runtime.subjectFor(email), app);
    const tutor = await tokenFor("lms.tutor@idambox.com");
    const analyst = await tokenFor("lms.tutor.analyst@idambox.com");
    const student = await tokenFor("lms.student.one@idambox.com");
    const studentTwo = await tokenFor("lms.student.two@idambox.com");
    const wrongApp = await tokenFor("lms.tutor@idambox.com", "csrm");
    const classA = await query(CLASS).findOne({ where: { className: "LMS Development Class A" } }) as Row;
    const classB = await query(CLASS).findOne({ where: { className: "LMS Development Class B" } }) as Row;
    const campus = await docs(CAMPUS).create({ data: { name: "Timetable campus", code: "TT-NORTH" } });
    const today = centreDay(new Date());
    const session = (lmsClass: Row, day: string, hour: number, data: Json = {}) => docs(SESSION).create({ data: { lmsClass: lmsClass.documentId,
      startsAt: centreInstant(day, hour).toISOString(), endsAt: centreInstant(day, hour + 1).toISOString(), campus: campus.documentId, room: "4", ...data } });
    const now = Date.now();
    const open = await docs(SESSION).create({ data: { lmsClass: classA.documentId, startsAt: new Date(now - 10 * 60000).toISOString(),
      endsAt: new Date(now + 50 * 60000).toISOString(), onlineLink: "https://meet.example.test/timetable-private" } });
    const future = await session(classA, addDays(today, 2), 9);
    const old = await session(classA, addDays(today, -20), 9);
    const foreign = await session(classB, addDays(today, 1), 9);
    const cancelled = await docs(SESSION).create({ data: { lmsClass: classA.documentId, startsAt: centreInstant(addDays(today, 3), 9).toISOString(),
      endsAt: centreInstant(addDays(today, 3), 10).toISOString(), onlineLink: "https://meet.example.test/cancelled-private" } });
    const { withTrustedSessionChange } = require(`${strapi.dirs.dist.root}/src/lms/model/timetable.js`) as typeof import("../src/lms/model/timetable");
    await withTrustedSessionChange(strapi, cancelled.documentId, () => docs(SESSION).update({ documentId: cancelled.documentId, data: { status: "CANCELLED", changeNote: "Staff training" } }));

    const call = (path: string, bearer: string | null, init: RequestInit = {}) => runtime.request(path, { ...init,
      headers: { ...(bearer ? { authorization: `Bearer ${bearer}` } : {}), ...(init.body ? { "content-type": "application/json" } : {}) } });
    const read = async (path: string, schema: string, bearer: string, init: RequestInit = {}) => {
      const response = await call(path, bearer, init);
      const text = await response.text();
      assert.equal(response.status, 200, text);
      const body = JSON.parse(text) as Json;
      assertLmsWireSchema({ $ref: `#/components/schemas/${schema}` }, body);
      return { body, text };
    };
    const status = async (path: string, bearer: string | null, expected: number, init: RequestInit = {}) => {
      const response = await call(path, bearer, init);
      const text = await response.text();
      assert.equal(response.status, expected, `${path}: ${text}`);
      assert.equal(text.includes("private"), false, text);
      return text;
    };
    const week = `from=${addDays(today, -1)}&to=${addDays(today, 6)}`;
    const ids = (body: Json) => (body.data as Row[]).map(row => row.documentId);

    await t.test("Students and Tutors see their classes' sessions in order; the online link only on scheduled sessions", async () => {
      const { body } = await read(`/api/v1/lms/sessions?${week}`, "LmsListSessionsResponse", student);
      assert.deepEqual(ids(body), [open.documentId, future.documentId, cancelled.documentId]);
      const rows = body.data as Json[];
      assert.ok(rows.every(row => !Object.prototype.hasOwnProperty.call(row, "updatedAt")));
      const tutorRead = await read(`/api/v1/lms/sessions?${week}`, "LmsListSessionsResponse", tutor);
      assert.ok((tutorRead.body.data as Json[]).length);
      assert.ok((tutorRead.body.data as Json[]).every(row => !Object.prototype.hasOwnProperty.call(row, "updatedAt")));
      assert.equal(rows[0].onlineLink, "https://meet.example.test/timetable-private");
      assert.equal(rows[2].status, "CANCELLED");
      assert.equal(rows[2].onlineLink, null);
      assert.equal(rows[2].changeNote, "Staff training");
      assert.equal((rows[1].campus as Json).name, "Timetable campus");
      assert.deepEqual(ids((await read(`/api/v1/lms/sessions?${week}`, "LmsListSessionsResponse", tutor)).body), [open.documentId, future.documentId, cancelled.documentId]);
      assert.deepEqual(ids((await read(`/api/v1/lms/sessions?${week}`, "LmsListSessionsResponse", studentTwo)).body), [foreign.documentId]);
      assert.deepEqual(ids((await read(`/api/v1/lms/sessions?from=${addDays(today, -21)}&to=${addDays(today, -19)}`, "LmsListSessionsResponse", student)).body), [old.documentId]);
    });

    await t.test("a person with both roles gets each session once", async () => {
      await seedMemberships(strapi, () => docs(CLASS).update({ documentId: classA.documentId, data: { students: { connect: [analystRow.documentId] } } }));
      try {
        assert.deepEqual(ids((await read(`/api/v1/lms/sessions?${week}`, "LmsListSessionsResponse", analyst)).body),
          [open.documentId, foreign.documentId, future.documentId, cancelled.documentId]);
      } finally { await seedMemberships(strapi, () => docs(CLASS).update({ documentId: classA.documentId, data: { students: { disconnect: [analystRow.documentId] } } })); }
    });

    await t.test("list input is bounded and class filters stay inside scope", async () => {
      await status(`/api/v1/lms/sessions?from=${today}&to=${addDays(today, 43)}`, student, 400);
      await status(`/api/v1/lms/sessions?from=${today}&to=${addDays(today, -1)}`, student, 400);
      await status(`/api/v1/lms/sessions?from=${today}`, student, 400);
      await status(`/api/v1/lms/sessions?from=2026-02-30&to=2026-03-01`, student, 400);
      await status(`/api/v1/lms/sessions?${week}&extra=1`, student, 400);
      await status(`/api/v1/lms/sessions?${week}&classId=${classB.documentId}`, student, 404);
      await status(`/api/v1/lms/sessions?${week}&classId=${classA.documentId}`, analyst, 404);
      await status(`/api/v1/lms/sessions?${week}`, wrongApp, 403);
      await status(`/api/v1/lms/sessions?${week}`, null, 401);
    });

    const roll = `/api/v1/lms/sessions/${open.documentId}/roll`;
    const save = (body: Json): RequestInit => ({ method: "PUT", body: JSON.stringify({ data: body }) });
    let updatedAt: string | null = null;
    await t.test("the Tutor reads the roll; Students and other Tutors are refused", async () => {
      const { body } = await read(roll, "LmsSessionRollResponse", tutor);
      const data = body.data as Json;
      assert.equal(data.rollOpen, true);
      assert.equal(data.updatedAt, null);
      assert.deepEqual((data.entries as Json[]).map(entry => (entry.student as Row).documentId), [one.documentId]);
      await status(roll, student, 403);
      await status(roll, analyst, 403);
      await status(`/api/v1/lms/sessions/${"z".repeat(24)}/roll`, tutor, 403);
      await status(`/api/v1/lms/sessions/${foreign.documentId}/roll`, tutor, 403);
    });

    await t.test("saving the roll validates every entry and writes one audit event", async () => {
      await status(roll, tutor, 400, save({ expectedUpdatedAt: null, entries: [] }));
      await status(roll, tutor, 400, save({ expectedUpdatedAt: null, entries: [{ studentId: one.documentId, status: "MAYBE" }] }));
      await status(roll, tutor, 422, save({ expectedUpdatedAt: null, entries: [{ studentId: analystRow.documentId, status: "PRESENT" }] }));
      await status(roll, tutor, 422, save({ expectedUpdatedAt: null, entries: [{ studentId: one.documentId, status: "PRESENT" }, { studentId: one.documentId, status: "LATE" }] }));
      await status(roll, tutor, 400, save({ expectedUpdatedAt: null, entries: [{ studentId: one.documentId, status: "ABSENT" }] }));
      const { body } = await read(roll, "LmsSessionRollResponse", tutor, save({ expectedUpdatedAt: null,
        entries: [{ studentId: one.documentId, status: "ABSENT", absenceReason: "SICK", note: "Tutor-only note" }] }));
      const data = body.data as Json;
      updatedAt = data.updatedAt as string;
      assert.ok(updatedAt);
      assert.deepEqual(((data.entries as Json[])[0].attendance as Json).status, "ABSENT");
      const events = await query(EVENT).findMany({ where: { eventType: "ROLL_RECORDED", sourceDocumentId: open.documentId } }) as Row[];
      assert.equal(events.length, 1);
      assert.deepEqual((events[0].payload as Json).counts, { PRESENT: 0, LATE: 0, ABSENT: 1, EXCUSED: 0 });
    });

    await t.test("a stale roll is refused; the current one saves", async () => {
      await status(roll, tutor, 409, save({ expectedUpdatedAt: null, entries: [{ studentId: one.documentId, status: "PRESENT" }] }));
      const { body } = await read(roll, "LmsSessionRollResponse", tutor, save({ expectedUpdatedAt: updatedAt, entries: [{ studentId: one.documentId, status: "LATE" }] }));
      assert.notEqual((body.data as Json).updatedAt, updatedAt);
    });

    await t.test("the roll is closed on cancelled sessions and outside its window", async () => {
      for (const target of [cancelled, future, old]) {
        const path = `/api/v1/lms/sessions/${target.documentId}/roll`;
        const { body } = await read(path, "LmsSessionRollResponse", tutor);
        assert.equal((body.data as Json).rollOpen, false);
        await status(path, tutor, 409, save({ expectedUpdatedAt: null, entries: [{ studentId: one.documentId, status: "PRESENT" }] }));
      }
    });

    await t.test("a Student reads only their own attendance, never the Tutor note", async () => {
      const { body, text } = await read("/api/v1/lms/attendance", "LmsListOwnAttendanceResponse", student);
      assert.equal(text.includes("Tutor-only note"), false);
      assert.equal(text.includes("recordedBy"), false);
      assert.deepEqual((body.data as Json[]).map(row => [row.sessionId, row.status]), [[open.documentId, "LATE"]]);
      const meta = body.meta as { counts: Json; pagination: Json };
      // The 20-day-old scheduled session has ended with no record.
      assert.deepEqual(meta.counts, { present: 0, late: 1, absent: 0, excused: 0, notRecorded: 1 });
      const two = await read("/api/v1/lms/attendance", "LmsListOwnAttendanceResponse", studentTwo);
      assert.deepEqual(two.body.data, []);
      await status(`/api/v1/lms/attendance?classId=${classB.documentId}`, student, 404);
      await read(`/api/v1/lms/attendance?classId=${classA.documentId}`, "LmsListOwnAttendanceResponse", student);
    });
    await t.test("Admin sessions has its exact grant, bounded centre days and both-campus filters", async () => {
      const administrators = await createAdminMatrixActors(runtime);
      const otherCampus = await docs(CAMPUS).create({ data: { name: "South timetable", code: "TT-SOUTH" } });
      const south = await session(classB, addDays(today, 4), 10, { campus: otherCampus.documentId });
      const route = `/api/v1/lms/admin/sessions?from=${addDays(today, -1)}&to=${addDays(today, 5)}`;
      for (const bearer of [administrators.tokens.administratorOne, administrators.tokens.administratorTwo]) {
        const { body, text } = await read(route, "LmsAdminPortalListSessionsResponse", bearer);
        const ids = ((body.data as Json).sessions as Json[]).map(row => row.documentId);
        assert.ok(ids.includes(future.documentId)); assert.ok(ids.includes(south.documentId));
        assert.equal(text.includes("provisionedUser"), false); assert.equal(text.includes("pendingContacts"), false);
        const filtered = await read(`${route}&campusId=${otherCampus.documentId}&classId=${classB.documentId}`, "LmsAdminPortalListSessionsResponse", bearer);
        assert.deepEqual(((filtered.body.data as Json).sessions as Json[]).map(row => row.documentId), [south.documentId]);
      }
      for (const bearer of [student, tutor, administrators.tokens.parentOnly, administrators.tokens.copiedAdmin, administrators.tokens.sourcePrincipal, administrators.tokens.administratorCsrm]) await status(route, bearer, 403);
      for (const query of ["", `?from=${today}`, `?from=${today}&to=${addDays(today, 43)}`, `?from=${today}&to=${addDays(today, -1)}`, `?from=${today}&to=${today}&populate=*`]) await status(`/api/v1/lms/admin/sessions${query}`, administrators.tokens.administratorOne, 400);
      await status(`${route}&classId=${"z".repeat(24)}`, administrators.tokens.administratorOne, 404);
      const granted = await query("api::role.role").findOne({ where: { documentId: administrators.admin.documentId }, populate: { functions: { populate: ["functionApis"] } } }) as Row;
      const fn = (granted.functions as Row[]).find(fn => (fn.functionApis as Row[]).some(api => api.url === "GET:/api/v1/lms/admin/sessions"));
      assert.ok(fn);
      await strapi.documents("api::role.role").update({ documentId: administrators.admin.documentId, data: { functions: { disconnect: [fn.documentId] } } });
      try { await status(route, administrators.tokens.administratorOne, 403); }
      finally { await strapi.documents("api::role.role").update({ documentId: administrators.admin.documentId, data: { functions: { connect: [fn.documentId] } } }); }
      const enabled = process.env.IDAMBOX_APP_LMS_ENABLED;
      process.env.IDAMBOX_APP_LMS_ENABLED = "false";
      try { await status(route, administrators.tokens.administratorOne, 403); }
      finally { process.env.IDAMBOX_APP_LMS_ENABLED = enabled; }
    });
  } finally { await runtime.close(); }
});
