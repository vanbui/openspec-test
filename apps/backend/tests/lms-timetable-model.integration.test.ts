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
      const docs = (uid: string) => strapi.documents(uid as never) as unknown as Documents;
      const subject = await docs(SUBJECT).create({ data: { name: "Maths" } });
      const level = await docs(LEVEL).create({ data: { name: "Grade 5", value: 5 } });
      const subjectLevel = await docs(SUBJECT_LEVEL).create({ data: { subject: subject.documentId, level: level.documentId } });
      const period = await docs(PERIOD).create({ data: { year: 2026, periodType: "TERM", sequence: 1 } });
      const campus = await docs(CAMPUS).create({ data: { name: "North", code: "NTH" } });
      const user = (name: string) => docs(USER).create({ data: { username: name, email: `${name}@lms.test`, displayName: name, accountStatus: "active", protected: false } });
      const [student, other, tutor] = [await user("tt-student"), await user("tt-other"), await user("tt-tutor")];
      const klass = await docs(CLASS).create({ data: { className: "Maths 5A", subjectLevel: subjectLevel.documentId, academicPeriod: period.documentId,
        students: [student.documentId], tutors: [tutor.documentId] } });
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
        const makeUp = await session({ startsAt: at(5), endsAt: at(5, 10), kind: "MAKE_UP", makeUpFor: first.documentId });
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
        await assert.rejects(docs(CLASS).delete({ documentId: klass.documentId }), hasCode("LMS_DEPENDANTS_EXIST"));
        await assert.rejects(docs(CAMPUS).delete({ documentId: campus.documentId }), hasCode("LMS_DEPENDANTS_EXIST"));
      });
    } finally { await booted.close(); }
  });
}
