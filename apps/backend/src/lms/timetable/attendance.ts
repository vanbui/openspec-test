import type { Core } from "@strapi/strapi";
import type { AcademicContext } from "../http/academic";
import { composeLmsFilter } from "../scope/filters";
import { ATTENDANCE, SESSION, admitTimetable, fail, iso, type Row } from "./sessions";

/*
 * docs/contract-gaps/lms-phase-19-timetable-attendance.md item 6: the caller's own attendance. Never the Tutor note or
 * who recorded it; "not recorded" counts ended SCHEDULED sessions of the caller's classes with no record for them.
 */
const STATUSES = ["PRESENT", "LATE", "ABSENT", "EXCUSED"] as const;

/** GET /api/v1/lms/attendance (lms/list-own-attendance). */
export async function serveListOwnAttendance(host: Core.Strapi, ctx: AcademicContext) {
  const { input, membership, decision } = await admitTimetable(host, ctx, "lms/list-own-attendance", "GET:/api/v1/lms/attendance");
  if (!decision.branches.includes("student") || !decision.filter) return fail(403);
  const { page, pageSize, classId } = input.query as { page: number; pageSize: number; classId?: string };
  if (classId !== undefined && !membership.studentClassIds.has(classId)) return fail(404);
  const classFilter = classId ? { session: { lmsClass: { documentId: classId } } } : undefined;
  return attendancePage(host, composeLmsFilter(decision.filter, classFilter), classId ? [classId] : [...membership.studentClassIds], page, pageSize);
}

/**
 * One page of attendance for an admitted where clause (one Student's records) and that Student's class set, with the
 * counts; shared by the Student's own read and a Parent's read of a linked child (lms-phase-20-families-consent item 8).
 */
export async function attendancePage(host: Core.Strapi, where: Record<string, unknown>, classes: readonly string[], page: number, pageSize: number) {
  const query = host.db.query(ATTENDANCE);
  const total = await query.count({ where });
  const offset = (page - 1) * pageSize;
  const all = await query.findMany({ where, populate: { session: { populate: { lmsClass: true } } } }) as Row[];
  // Newest session first, then documentId; ordered here because the order key lives on the related session.
  const started = (row: Row) => String(iso((row.session as Row | undefined)?.startsAt) ?? "");
  all.sort((a, b) => started(a) < started(b) ? 1 : started(a) > started(b) ? -1 : a.documentId < b.documentId ? -1 : 1);
  const rows = Number.isSafeInteger(offset) && offset < total ? all.slice(offset, offset + pageSize) : [];
  const counts = Object.fromEntries(STATUSES.map(status => [status.toLowerCase(), all.filter(row => row.status === status).length])) as Record<string, number>;
  const recorded = new Set(all.map(row => (row.session as Row | undefined)?.documentId));
  const ended = classes.length ? await host.db.query(SESSION).findMany({ where: { lmsClass: { documentId: { $in: classes } }, status: "SCHEDULED",
    endsAt: { $lt: new Date().toISOString() } }, select: ["documentId"] }) as Row[] : [];
  counts.notRecorded = ended.filter(row => !recorded.has(row.documentId)).length;
  return {
    data: rows.map(row => {
      const session = row.session as Row, lmsClass = session.lmsClass as Row;
      return { sessionId: session.documentId, startsAt: iso(session.startsAt), endsAt: iso(session.endsAt),
        class: { documentId: lmsClass.documentId, name: String(lmsClass.className ?? "") }, status: row.status, absenceReason: row.absenceReason ?? null };
    }),
    meta: { pagination: { page, pageSize, pageCount: Math.ceil(total / pageSize), total },
      counts: { present: counts.present, late: counts.late, absent: counts.absent, excused: counts.excused, notRecorded: counts.notRecorded } },
  };
}
