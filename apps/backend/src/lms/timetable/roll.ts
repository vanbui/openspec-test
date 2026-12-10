import { withTutorRecorder } from "../model/attendance-recorder";
import { lockedChangeSession } from "./writes";
import type { Core } from "@strapi/strapi";
import { appendLmsEvent } from "../audit/event-log";
import type { AcademicContext } from "../http/academic";
import { ATTENDANCE, CLASS, SESSION, SESSION_POPULATE, admitTimetable, fail, iso, sessionRow, type Row } from "./sessions";

/*
 * docs/contract-gaps/lms-phase-19-timetable-attendance.md items 4 and 5: the roll of one session for a Tutor of its
 * class. The window is from 30 minutes before the start to 14 days after the end, on SCHEDULED sessions only (P19-15).
 */
export const ROLL_OPENS_BEFORE_MS = 30 * 60 * 1000;
export const ROLL_CLOSES_AFTER_MS = 14 * 24 * 60 * 60 * 1000;
const GET = "GET:/api/v1/lms/sessions/{sessionId}/roll";
const PUT = "PUT:/api/v1/lms/sessions/{sessionId}/roll";
export type Entry = { studentId: string; status: "PRESENT" | "LATE" | "ABSENT" | "EXCUSED"; absenceReason?: string | null; note?: string | null };

export function rollOpen(session: Row, now: Date): boolean {
  const start = Date.parse(String(iso(session.startsAt))), end = Date.parse(String(iso(session.endsAt)));
  return session.status === "SCHEDULED" && Number.isFinite(start) && Number.isFinite(end)
    && now.getTime() >= start - ROLL_OPENS_BEFORE_MS && now.getTime() <= end + ROLL_CLOSES_AFTER_MS;
}

const byName = (a: Row, b: Row) => {
  const left = String(a.displayName ?? ""), right = String(b.displayName ?? "");
  return left < right ? -1 : left > right ? 1 : a.documentId < b.documentId ? -1 : a.documentId > b.documentId ? 1 : 0;
};

/** Current roster and records. A non-null class set restricts the Tutor branch; Admin supplies its own admission. */
export async function readRoll(host: Core.Strapi, sessionId: string, tutorClassIds: ReadonlySet<string> | null, caller: string | null) {
  const session = await host.db.query(SESSION).findOne({ where: { documentId: sessionId }, populate: SESSION_POPULATE }) as Row | null;
  const classId = (session?.lmsClass as Row | undefined)?.documentId;
  if (!session || !classId || (tutorClassIds !== null && !tutorClassIds.has(classId))) return fail(404);
  const lmsClass = await host.db.query(CLASS).findOne({ where: { documentId: classId }, populate: { students: true } }) as Row | null;
  const students = ((lmsClass?.students ?? []) as Row[]).filter(student => student.documentId !== caller).sort(byName);
  const records = await host.db.query(ATTENDANCE).findMany({ where: { session: { documentId: sessionId } }, populate: { student: true } }) as Row[];
  const byStudent = new Map(records.map(record => [(record.student as Row | undefined)?.documentId, record]));
  const updatedAt = records.map(record => iso(record.recordedAt)).filter((value): value is string => !!value).sort().at(-1) ?? null;
  return { session, students, byStudent, updatedAt };
}

export function rollBody(roll: Awaited<ReturnType<typeof readRoll>>, now: Date) {
  return { data: {
    session: sessionRow(roll.session), rollOpen: rollOpen(roll.session, now), updatedAt: roll.updatedAt,
    entries: roll.students.map(student => {
      const record = roll.byStudent.get(student.documentId);
      return { student: { documentId: student.documentId, displayName: String(student.displayName ?? "") },
        attendance: record ? { status: record.status, absenceReason: record.absenceReason ?? null, note: record.note ?? null, recordedAt: iso(record.recordedAt) } : null };
    }),
  } };
}

/** GET /api/v1/lms/sessions/{sessionId}/roll (lms/get-session-roll). */
export async function serveGetSessionRoll(host: Core.Strapi, ctx: AcademicContext) {
  const { caller, membership, decision } = await admitTimetable(host, ctx, "lms/get-session-roll", GET, true);
  return rollBody(await readRoll(host, decision.params.sessionId, membership.tutorClassIds, caller), new Date());
}

/** PUT /api/v1/lms/sessions/{sessionId}/roll (lms/record-session-roll): the whole roll in one transaction. */
export async function serveRecordSessionRoll(host: Core.Strapi, ctx: AcademicContext) {
  const { input, caller, membership, decision } = await admitTimetable(host, ctx, "lms/record-session-roll", PUT, true);
  const { expectedUpdatedAt, entries } = (input.body as { data: { expectedUpdatedAt: string | null; entries: Entry[] } }).data;
  if (!entries.length) return fail(400);
  if (new Set(entries.map(entry => entry.studentId)).size !== entries.length) return fail(422, "ROLL_DUPLICATE_STUDENT");
  const sessionId = decision.params.sessionId;
  const now = new Date();
  return host.db.transaction(async () => {
    await lockedChangeSession(host, sessionId);
    const roll = await readRoll(host, sessionId, membership.tutorClassIds, caller);
    if (!rollOpen(roll.session, now)) return fail(409, "ROLL_CLOSED");
    if ((iso(expectedUpdatedAt) ?? null) !== roll.updatedAt) return fail(409, "ROLL_CHANGED");
    const current = new Set(roll.students.map(student => student.documentId));
    if (entries.some(entry => !current.has(entry.studentId))) return fail(422, "ROLL_STUDENT_NOT_IN_CLASS");
    // One recordedAt for the whole save, strictly after the previous one, so the next expectedUpdatedAt is exact.
    const previous = roll.updatedAt ? Date.parse(roll.updatedAt) : 0;
    const recordedAt = new Date(Math.max(now.getTime(), previous + 1)).toISOString();
    await withTutorRecorder(host, sessionId, caller, async () => {
      for (const entry of entries) {
        const data = { status: entry.status, absenceReason: entry.absenceReason ?? null, note: entry.note ?? null, recordedBy: caller, recordedAt };
        const existing = roll.byStudent.get(entry.studentId);
        if (existing) await host.documents(ATTENDANCE).update({ documentId: existing.documentId, data } as never);
        else await host.documents(ATTENDANCE).create({ data: { ...data, session: sessionId, student: entry.studentId } } as never);
      }
    });
    const counts = Object.fromEntries(["PRESENT", "LATE", "ABSENT", "EXCUSED"].map(status => [status, entries.filter(entry => entry.status === status).length]));
    await appendLmsEvent(host, { eventType: "ROLL_RECORDED", occurredAt: recordedAt, userDocumentId: caller, actorDocumentId: caller, actorRole: "Tutor",
      sourceType: "session", sourceId: roll.session.id, sourceDocumentId: sessionId, dedupeKey: `session:${sessionId}:ROLL_RECORDED:${recordedAt}`,
      payload: { entries: entries.length, counts } });
    return rollBody(await readRoll(host, sessionId, membership.tutorClassIds, caller), now);
  });
}
