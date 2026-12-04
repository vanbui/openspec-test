import type { Core, UID } from "@strapi/strapi";
import type { AcademicContext } from "../http/academic";
import { lmsStableOrder } from "../http/schemas";
import { childProgress } from "../progress/aggregates";
import { LMS_FILTER_RULES, composeLmsFilter } from "../scope/filters";
import { resolveLmsMembership, type LmsMembership } from "../scope/membership";
import { attendancePage } from "../timetable/attendance";
import { isReleased } from "../scope/projection";
import { addDays, centreInstant, daysBetween } from "../timetable/centre-time";
import { MAX_RANGE_DAYS, SESSION, SESSION_POPULATE, sessionRow } from "../timetable/sessions";
import { appendLearnerRecordOpened } from "./access-events";
import { admitParent, familyFail } from "./admission";

/*
 * docs/contract-gaps/lms-phase-20-families-consent.md items 7 and 8: what a Parent reads of a linked child. Each read
 * builds the child's own Student scope (the child's membership through the Student filter rules), so a Parent never
 * sees more than the child does, and then withholds what only the child may see (online link, submission text,
 * answers, correctness, ai fields, unpublished marks, the Tutor attendance note).
 */
type Row = { id: number; documentId: string; [key: string]: unknown };
const USER = "api::idambox-user.idambox-user" as UID.ContentType;
const PROFILE = "api::lms-learner-profile.lms-learner-profile" as UID.ContentType;
const CLASS = "api::lms-class.lms-class" as UID.ContentType;
const HOMEWORK = "api::lms-writing-homework.lms-writing-homework" as UID.ContentType;
const SUBMISSION = "api::lms-writing-submission.lms-writing-submission" as UID.ContentType;
const TEST = "api::lms-online-test.lms-online-test" as UID.ContentType;
const ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt" as UID.ContentType;
const iso = (value: unknown): string | null => {
  const time = value instanceof Date ? value.getTime() : typeof value === "string" ? Date.parse(value) : Number.NaN;
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
};
const rel = (row: Row | null | undefined, key: string) => (row?.[key] ?? null) as Row | null;
const text = (value: unknown) => typeof value === "string" ? value : "";
const named = (row: Row | null) => ({ documentId: String(row?.documentId ?? ""), name: text(row?.className) });
const studentFilter = (name: string, membership: LmsMembership, now: Date) => LMS_FILTER_RULES[name]({ membership, params: {}, now });
const opened = (host: Core.Strapi, caller: string, child: string, resource: string, operation: string) =>
  appendLearnerRecordOpened(host, { actorDocumentId: caller, actorRole: "Parent", studentDocumentId: child, resource, operation });

/** GET /api/v1/lms/me/children (lms/list-children). */
export async function serveListChildren(host: Core.Strapi, ctx: AcademicContext) {
  const { childStudentIds } = await admitParent(host, ctx, "lms/list-children", "GET:/api/v1/lms/me/children");
  const ids = [...childStudentIds];
  if (!ids.length) return { data: [] };
  const users = await host.db.query(USER).findMany({ where: { documentId: { $in: ids } }, select: ["documentId", "firstName", "lastName", "displayName"] }) as Row[];
  const profiles = await host.db.query(PROFILE).findMany({ where: { idamboxUser: { documentId: { $in: ids } } }, populate: { idamboxUser: { select: ["documentId"] } } }) as Row[];
  const classes = await host.db.query(CLASS).findMany({ where: { students: { documentId: { $in: ids } } },
    populate: { students: { select: ["documentId"] }, subjectLevel: true }, orderBy: [{ className: "asc" }, { documentId: "asc" }] }) as Row[];
  const rows = users.map(user => {
    const profile = profiles.find(row => rel(row, "idamboxUser")?.documentId === user.documentId);
    const fallback = text(user.displayName).split(" ");
    return {
      documentId: user.documentId,
      firstName: text(user.firstName) || fallback[0] || "", lastName: text(user.lastName) || fallback.slice(1).join(" "),
      yearLevel: typeof profile?.daySchoolLevel === "string" ? profile.daySchoolLevel : null,
      classes: classes.filter(row => ((row.students as Row[] | undefined) ?? []).some(student => student.documentId === user.documentId))
        .map(row => ({ documentId: row.documentId, name: text(row.className), subjectLevelName: typeof rel(row, "subjectLevel")?.displayName === "string" ? String(rel(row, "subjectLevel")!.displayName) : null })),
    };
  });
  rows.sort((a, b) => a.firstName.localeCompare(b.firstName) || a.documentId.localeCompare(b.documentId));
  return { data: rows };
}

const SESSIONS = "GET:/api/v1/lms/children/{studentId}/sessions";
/** GET /api/v1/lms/children/{studentId}/sessions (lms/list-child-sessions). */
export async function serveListChildSessions(host: Core.Strapi, ctx: AcademicContext) {
  const { input, caller, child } = await admitParent(host, ctx, "lms/list-child-sessions", SESSIONS);
  if (!child) return familyFail(404);
  const { from, to } = input.query as { from: string; to: string };
  const span = daysBetween(from, to);
  if (span < 0 || span > MAX_RANGE_DAYS) return familyFail(400);
  const membership = await resolveLmsMembership(host, { documentId: child });
  const window = { startsAt: { $gte: centreInstant(from).toISOString(), $lt: centreInstant(addDays(to, 1)).toISOString() } };
  const where = composeLmsFilter(studentFilter("student-sessions", membership, new Date()), window);
  const rows = await host.db.query(SESSION).findMany({ where, populate: SESSION_POPULATE, orderBy: [{ startsAt: "asc" }, { documentId: "asc" }] }) as Row[];
  await opened(host, caller, child, "sessions", "lms/list-child-sessions");
  return { data: rows.map(row => ({ ...sessionRow(row), onlineLink: null })) };
}

const WORK = "GET:/api/v1/lms/children/{studentId}/work";
/** GET /api/v1/lms/children/{studentId}/work (lms/get-child-work). */
export async function serveGetChildWork(host: Core.Strapi, ctx: AcademicContext) {
  const { caller, child } = await admitParent(host, ctx, "lms/get-child-work", WORK);
  if (!child) return familyFail(404);
  const now = new Date();
  const membership = await resolveLmsMembership(host, { documentId: child });
  const homeworks = await host.db.query(HOMEWORK).findMany({ where: composeLmsFilter(studentFilter("student-homeworks", membership, now)),
    populate: { module: { populate: { lmsClass: true } } }, orderBy: lmsStableOrder() }) as Row[];
  const submissions = homeworks.length ? await host.db.query(SUBMISSION).findMany({ where: { student: { documentId: child },
    writingHomework: { documentId: { $in: homeworks.map(row => row.documentId) } } }, populate: { writingHomework: { select: ["documentId"] } }, select: ["documentId", "submissionStatus", "published", "releasedAt"] }) as Row[] : [];
  const tests = await host.db.query(TEST).findMany({ where: composeLmsFilter(studentFilter("student-tests", membership, now)),
    populate: { module: { populate: { lmsClass: true } } }, orderBy: lmsStableOrder() }) as Row[];
  const attempts = tests.length ? await host.db.query(ATTEMPT).findMany({ where: { student: { documentId: child },
    onlineTest: { documentId: { $in: tests.map(row => row.documentId) } } }, populate: { onlineTest: { select: ["documentId"] } } }) as Row[] : [];
  const data = [
    ...homeworks.map(row => {
      const own = submissions.filter(entry => rel(entry, "writingHomework")?.documentId === row.documentId);
      const state = own.some(entry => isReleased(entry)) ? "MARKED" as const : own.some(entry => entry.submissionStatus === "SUBMITTED") ? "SUBMITTED" as const
        : own.length ? "IN_PROGRESS" as const : "NOT_STARTED" as const;
      return { kind: "HOMEWORK" as const, documentId: row.documentId, title: text(row.title), class: named(rel(rel(row, "module"), "lmsClass")), dueAt: iso(row.dueDate), state };
    }),
    ...tests.map(row => {
      const own = attempts.filter(entry => rel(entry, "onlineTest")?.documentId === row.documentId);
      const state = own.some(entry => entry.attemptStatus === "SUBMITTED") ? "SUBMITTED" as const : own.length ? "IN_PROGRESS" as const : "NOT_STARTED" as const;
      return { kind: "TEST" as const, documentId: row.documentId, title: text(row.title), class: named(rel(rel(row, "module"), "lmsClass")), dueAt: iso(row.dueDate ?? row.endDate), state };
    }),
  ];
  data.sort((a, b) => (a.dueAt ?? "9999").localeCompare(b.dueAt ?? "9999") || a.documentId.localeCompare(b.documentId));
  await opened(host, caller, child, "work", "lms/get-child-work");
  return { data };
}

const RESULTS = "GET:/api/v1/lms/children/{studentId}/results";
/** GET /api/v1/lms/children/{studentId}/results (lms/list-child-results). Released marks only (D-14). */
export async function serveListChildResults(host: Core.Strapi, ctx: AcademicContext) {
  const { input, caller, child } = await admitParent(host, ctx, "lms/list-child-results", RESULTS);
  if (!child) return familyFail(404);
  const { page, pageSize } = input.query as { page: number; pageSize: number };
  const membership = await resolveLmsMembership(host, { documentId: child });
  const now = new Date();
  const published = await host.db.query(SUBMISSION).findMany({ where: { student: { documentId: child }, submissionStatus: "SUBMITTED", published: true, releasedAt: { $notNull: true },
    writingHomework: composeLmsFilter(studentFilter("student-homeworks", membership, now)) },
    populate: { writingHomework: { populate: { module: { populate: { lmsClass: true } } } } } }) as Row[];
  const tests = await host.db.query(TEST).findMany({ where: composeLmsFilter(studentFilter("student-tests", membership, now)), select: ["documentId"] }) as Row[];
  const submitted = tests.length ? await host.db.query(ATTEMPT).findMany({ where: { student: { documentId: child }, attemptStatus: "SUBMITTED",
    onlineTest: { documentId: { $in: tests.map(row => row.documentId) } } }, populate: { onlineTest: { populate: { module: { populate: { lmsClass: true } } } } } }) as Row[] : [];
  const score = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? Math.round(value) : typeof value === "string" && value !== "" && Number.isFinite(Number(value)) ? Math.round(Number(value)) : null;
  const all = [
    // The canonical release rule (D-14), re-applied to every row read.
    ...published.filter(row => isReleased(row)).map(row => {
      const homework = rel(row, "writingHomework");
      // Released fields only: the published mark, the published feedback and its version; never ai* or drafts.
      return { kind: "WRITING" as const, documentId: row.documentId, title: text(homework?.title), class: named(rel(rel(homework, "module"), "lmsClass")),
        score: score(row.finalScore), maxScore: null, feedback: typeof row.tutorFeedback === "string" ? row.tutorFeedback : null,
        markVersion: typeof row.markVersion === "number" ? row.markVersion : null, at: iso(row.releasedAt)! };
    }),
    ...submitted.filter(row => iso(row.submittedAt)).map(row => {
      const test = rel(row, "onlineTest");
      return { kind: "TEST" as const, documentId: row.documentId, title: text(test?.title), class: named(rel(rel(test, "module"), "lmsClass")),
        score: score(row.score), maxScore: score(row.score) === null ? null : 100, feedback: null, markVersion: null, at: iso(row.submittedAt)! };
    }),
  ];
  all.sort((a, b) => b.at.localeCompare(a.at) || a.documentId.localeCompare(b.documentId));
  const offset = (page - 1) * pageSize;
  await opened(host, caller, child, "results", "lms/list-child-results");
  return { data: all.slice(offset, offset + pageSize), meta: { pagination: { page, pageSize, pageCount: Math.ceil(all.length / pageSize), total: all.length } } };
}

const ATTENDANCE = "GET:/api/v1/lms/children/{studentId}/attendance";
/** GET /api/v1/lms/children/{studentId}/attendance (lms/list-child-attendance). */
export async function serveListChildAttendance(host: Core.Strapi, ctx: AcademicContext) {
  const { input, caller, child } = await admitParent(host, ctx, "lms/list-child-attendance", ATTENDANCE);
  if (!child) return familyFail(404);
  const { page, pageSize, classId } = input.query as { page: number; pageSize: number; classId?: string };
  const membership = await resolveLmsMembership(host, { documentId: child });
  if (classId !== undefined && !membership.studentClassIds.has(classId)) return familyFail(404);
  const where = { student: { documentId: { $eq: child } }, ...(classId ? { session: { lmsClass: { documentId: classId } } } : {}) };
  const body = await attendancePage(host, where, classId ? [classId] : [...membership.studentClassIds], page, pageSize);
  await opened(host, caller, child, "attendance", "lms/list-child-attendance");
  return body;
}

const PROGRESS = "GET:/api/v1/lms/children/{studentId}/progress";
/** GET /api/v1/lms/children/{studentId}/progress (lms/get-child-progress). */
export async function serveGetChildProgress(host: Core.Strapi, ctx: AcademicContext) {
  const { caller, child } = await admitParent(host, ctx, "lms/get-child-progress", PROGRESS);
  if (!child) return familyFail(404);
  const data = await childProgress(host, child);
  await opened(host, caller, child, "progress", "lms/get-child-progress");
  return { data };
}
