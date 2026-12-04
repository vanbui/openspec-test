import type { LmsMembership } from "./membership";

/*
 * Collection filters (record 03-13): built from server-resolved membership and ownership only, never from request
 * input, and composed with any caller filter as { $and: [server, caller] } before pagination and counting, so a
 * caller filter can only narrow the result. Record identifiers are documentIds throughout.
 */
export type LmsFilter = Record<string, unknown>;
export type LmsFilterInput = { membership: LmsMembership; params: Readonly<Record<string, string>>; now: Date };
type FilterRule = (input: LmsFilterInput) => LmsFilter;

const inIds = (ids: ReadonlySet<string>) => ({ documentId: { $in: [...ids] } });
const own = (membership: LmsMembership) => ({ documentId: { $eq: membership.userDocumentId } });

/** Open window, inclusive at both ends; a missing bound is open. */
export function openWindow(now: Date): LmsFilter {
  const at = now.toISOString();
  return { $and: [{ $or: [{ startDate: { $null: true } }, { startDate: { $lte: at } }] }, { $or: [{ endDate: { $null: true } }, { endDate: { $gte: at } }] }] };
}

const announcements = (classes: ReadonlySet<string>, audience: "STUDENTS" | "TUTORS", now: Date): LmsFilter =>
  ({ $and: [{ classes: inIds(classes) }, { targetAudience: { $in: [audience, "ALL"] } }, openWindow(now)] });

export const LMS_FILTER_RULES: Readonly<Record<string, FilterRule>> = Object.freeze({
  "member-classes": ({ membership }) => inIds(membership.studentClassIds),
  "tutored-classes": ({ membership }) => inIds(membership.tutorClassIds),
  "student-modules": ({ membership }) => ({ lmsClass: inIds(membership.studentClassIds) }),
  "tutor-modules": ({ membership }) => ({ lmsClass: inIds(membership.tutorClassIds) }),
  "student-announcements": ({ membership, now }) => announcements(membership.studentClassIds, "STUDENTS", now),
  "tutor-announcements": ({ membership, now }) => announcements(membership.tutorClassIds, "TUTORS", now),
  // Materials, recordings and homework videos share the module-to-class chain.
  "student-module-content": ({ membership }) => ({ module: { lmsClass: inIds(membership.studentClassIds) } }),
  "tutor-module-content": ({ membership }) => ({ module: { lmsClass: inIds(membership.tutorClassIds) } }),
  "student-homeworks": ({ membership }) => ({ module: { lmsClass: inIds(membership.studentClassIds) } }),
  // lms-phase-17-tutor-workspace item 5: a Tutor reads the homework of their tutored classes.
  "tutor-homeworks": ({ membership }) => ({ module: { lmsClass: inIds(membership.tutorClassIds) } }),
  // lms-phase-19-timetable-attendance items 3 and 6: sessions of the caller's classes; only the caller's own attendance.
  "student-sessions": ({ membership }) => ({ lmsClass: inIds(membership.studentClassIds) }),
  "tutor-sessions": ({ membership }) => ({ lmsClass: inIds(membership.tutorClassIds) }),
  "own-attendance": ({ membership }) => ({ student: own(membership) }),
  "student-open-homeworks": ({ membership, now }) => ({ $and: [{ module: { lmsClass: inIds(membership.studentClassIds) } }, openWindow(now)] }),
  "own-submissions": ({ membership }) => ({ student: own(membership) }),
  "tutored-submissions": ({ membership }) => ({ writingHomework: { module: { lmsClass: inIds(membership.tutorClassIds) } } }),
  "student-tests": ({ membership }) => ({ $or: [
    { $and: [{ testType: { $eq: "MODULE" } }, { module: { lmsClass: inIds(membership.studentClassIds) } }] },
    { $and: [{ testType: { $eq: "ENTRANCE" } }, inIds(membership.entranceTestIds)] },
  ] }),
  "own-question-sets": ({ membership }) => ({ owner: own(membership) }),
  "own-practice-sets": ({ membership, params }) => ({ $and: [{ owner: own(membership) }, { subjectLevel: { subject: { documentId: { $eq: params.subjectId } } } }] }),
  // lms-phase-16-student-clarity item 2: topics of the caller's enrolled subject-levels of the route's subject. The
  // service applies the bank eligibility rule to the question counts.
  "enrolled-practice-topics": ({ membership, params }) => ({ $and: [{ subjectLevel: { subject: { documentId: { $eq: params.subjectId } } } },
    { subjectLevel: { classes: inIds(membership.studentClassIds) } }] }),
  // Progress aggregates read only the caller's attempts, answers and practice rows.
  "own-progress": ({ membership }) => ({ student: own(membership) }),
});

export function isLmsFilterRule(name: string | undefined): name is string {
  return typeof name === "string" && Object.prototype.hasOwnProperty.call(LMS_FILTER_RULES, name);
}

/** Compose the server filter with a caller filter; the caller can only narrow. */
export function composeLmsFilter(server: LmsFilter, caller?: unknown): LmsFilter {
  const callerFilter = caller && typeof caller === "object" && !Array.isArray(caller) ? caller as LmsFilter : {};
  return { $and: [server, callerFilter] };
}
