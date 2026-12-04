/**
 * The LMS operation registry (record 03-13 and approved additions): each catalogued operation names its resource, its kind,
 * the route parameters it reads and the rule of each branch. An operation that is absent, or whose descriptor has no
 * branch rule, denies. Entity rules are evaluated by `predicates.ts`, collection rules by `filters.ts`.
 */
export type LmsScopeKind = "self" | "collection" | "entity" | "create" | "write" | "action" | "aggregate";
export type LmsScopeResource =
  | "membership" | "access" | "learner-profile" | "class" | "announcement" | "material" | "file" | "writing-homework" | "writing-submission"
  | "module" | "class-recording" | "homework-video" | "online-test" | "attempt" | "question-set" | "practice-attempt" | "progress" | "job" | "session" | "attendance" | "child";

export type LmsOperationDescriptor = {
  resource: LmsScopeResource;
  kind: LmsScopeKind;
  /** Route parameters, each a documentId. */
  params: readonly string[];
  student?: string;
  tutor?: string;
  /** lms-phase-20-families-consent item 6: the Parent branch, admitted by an ACTIVE guardian link. */
  parent?: string;
  /** Fields a caller may write, for write kinds; the controller copies only these. */
  writable?: readonly string[];
};

const PROFILE_WRITABLE = Object.freeze(["contactPhone", "guardianName", "guardianEmail", "guardianPhone", "gender", "dateOfBirth", "homeAddress", "daySchool", "daySchoolLevel"]);
const MARKING_WRITABLE = Object.freeze(["tutorFeedback", "tutorCorrection", "tutorRubric", "finalScore", "markedAt"]);

const d = (descriptor: LmsOperationDescriptor) => Object.freeze(descriptor);
const SUBMISSION = ["submissionId"] as const;
const TEST = ["testId"] as const;
const ATTEMPT = ["testId", "attemptId"] as const;

export const LMS_SCOPE_OPERATIONS: Readonly<Record<string, LmsOperationDescriptor>> = Object.freeze({
  "GET:/api/v1/lms/me/membership": d({ resource: "membership", kind: "self", params: [], student: "self", tutor: "self" }),
  "GET:/api/v1/me/access": d({ resource: "access", kind: "self", params: [], student: "self", tutor: "self" }),
  "GET:/api/v1/lms/me/profile": d({ resource: "learner-profile", kind: "self", params: [], student: "self", tutor: "self" }),
  "PUT:/api/v1/lms/me/profile": d({ resource: "learner-profile", kind: "write", params: [], student: "self", tutor: "self", writable: PROFILE_WRITABLE }),
  "GET:/api/v1/lms/classes": d({ resource: "class", kind: "collection", params: [], student: "member-classes", tutor: "tutored-classes" }),
  "GET:/api/v1/lms/classes/{classId}": d({ resource: "class", kind: "entity", params: ["classId"], student: "member-class", tutor: "tutored-class" }),
  "GET:/api/v1/lms/modules": d({ resource: "module", kind: "collection", params: [], student: "student-modules", tutor: "tutor-modules" }),
  "GET:/api/v1/lms/modules/{moduleId}": d({ resource: "module", kind: "entity", params: ["moduleId"], student: "student-module", tutor: "tutor-module" }),
  "GET:/api/v1/lms/class_recordings/{recordingId}": d({ resource: "class-recording", kind: "entity", params: ["recordingId"], student: "student-class-recording", tutor: "tutor-class-recording" }),
  "GET:/api/v1/lms/homework_videos/{videoId}": d({ resource: "homework-video", kind: "entity", params: ["videoId"], student: "student-homework-video", tutor: "tutor-homework-video" }),
  "GET:/api/v1/lms/announcements": d({ resource: "announcement", kind: "collection", params: [], student: "student-announcements", tutor: "tutor-announcements" }),
  "GET:/api/v1/lms/announcements/{announcementId}": d({ resource: "announcement", kind: "entity", params: ["announcementId"], student: "student-announcement", tutor: "tutor-announcement" }),
  "GET:/api/v1/lms/materials": d({ resource: "material", kind: "collection", params: [], student: "student-module-content", tutor: "tutor-module-content" }),
  "GET:/api/v1/lms/materials/{materialId}": d({ resource: "material", kind: "entity", params: ["materialId"], student: "student-material", tutor: "tutor-material" }),
  "GET:/api/v1/lms/files/{fileId}": d({ resource: "file", kind: "entity", params: ["fileId"], student: "student-file", tutor: "tutor-file" }),
  "GET:/api/v1/lms/writing_homeworks": d({ resource: "writing-homework", kind: "collection", params: [], student: "student-homeworks", tutor: "tutor-homeworks" }),
  "GET:/api/v1/lms/writing_homeworks/{homeworkId}": d({ resource: "writing-homework", kind: "entity", params: ["homeworkId"], student: "student-homework", tutor: "tutor-homework" }),
  "GET:/api/v1/lms/writing_homeworks/feed": d({ resource: "writing-homework", kind: "collection", params: [], student: "student-open-homeworks" }),
  "POST:/api/v1/lms/writing_submissions": d({ resource: "writing-submission", kind: "create", params: [], student: "submission-create" }),
  "PUT:/api/v1/lms/writing_submissions/{submissionId}": d({ resource: "writing-submission", kind: "write", params: SUBMISSION, student: "own-draft-submission", writable: ["submissionText"] }),
  "POST:/api/v1/lms/writing_submissions/{submissionId}/submit": d({ resource: "writing-submission", kind: "action", params: SUBMISSION, student: "own-submittable-submission" }),
  "GET:/api/v1/lms/writing_submissions": d({ resource: "writing-submission", kind: "collection", params: [], student: "own-submissions", tutor: "tutored-submissions" }),
  "GET:/api/v1/lms/writing_submissions/{submissionId}": d({ resource: "writing-submission", kind: "entity", params: SUBMISSION, student: "student-submission", tutor: "tutor-submission" }),
  "GET:/api/v1/lms/online_tests/{testId}": d({ resource: "online-test", kind: "entity", params: TEST, student: "student-test" }),
  "GET:/api/v1/lms/online_tests": d({ resource: "online-test", kind: "collection", params: [], student: "student-tests" }),
  "POST:/api/v1/lms/online_tests/{testId}/attempts": d({ resource: "attempt", kind: "create", params: TEST, student: "attempt-create" }),
  "PUT:/api/v1/lms/online_tests/{testId}/attempts/{attemptId}": d({ resource: "attempt", kind: "write", params: ATTEMPT, student: "own-in-progress-attempt" }),
  "POST:/api/v1/lms/online_tests/{testId}/attempts/{attemptId}/submit": d({ resource: "attempt", kind: "action", params: ATTEMPT, student: "own-submittable-attempt" }),
  "GET:/api/v1/lms/online_tests/{testId}/result": d({ resource: "attempt", kind: "entity", params: TEST, student: "own-submitted-attempt" }),
  "GET:/api/v1/lms/question_sets": d({ resource: "question-set", kind: "collection", params: [], student: "own-question-sets" }),
  "POST:/api/v1/lms/question_sets/materialize": d({ resource: "question-set", kind: "create", params: [], student: "materialize-owned-attempt" }),
  "GET:/api/v1/lms/practice/{subjectId}": d({ resource: "question-set", kind: "collection", params: ["subjectId"], student: "own-practice-sets" }),
  "GET:/api/v1/lms/practice/{subjectId}/topics": d({ resource: "question-set", kind: "collection", params: ["subjectId"], student: "enrolled-practice-topics" }),
  "POST:/api/v1/lms/practice/{subjectId}/attempts": d({ resource: "practice-attempt", kind: "create", params: ["subjectId"], student: "practice-attempt-create" }),
  "GET:/api/v1/lms/progress/mastery": d({ resource: "progress", kind: "aggregate", params: [], student: "own-progress" }),
  "GET:/api/v1/lms/progress/score_trend": d({ resource: "progress", kind: "aggregate", params: [], student: "own-progress" }),
  "GET:/api/v1/lms/progress/subject_level_stats": d({ resource: "progress", kind: "aggregate", params: [], student: "own-progress" }),
  "GET:/api/v1/lms/writing_submissions/counts": d({ resource: "writing-submission", kind: "aggregate", params: [], tutor: "tutored-submissions" }),
  "PUT:/api/v1/lms/writing_submissions/{submissionId}/marking": d({ resource: "writing-submission", kind: "write", params: SUBMISSION, tutor: "tutor-submission", writable: MARKING_WRITABLE }),
  "POST:/api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs": d({ resource: "writing-submission", kind: "action", params: SUBMISSION, tutor: "tutor-submission" }),
  "GET:/api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs/latest": d({ resource: "job", kind: "entity", params: SUBMISSION, tutor: "tutor-submission" }),
  "POST:/api/v1/lms/writing_submissions/{submissionId}/reset": d({ resource: "writing-submission", kind: "action", params: SUBMISSION, tutor: "tutor-submission" }),
  "POST:/api/v1/lms/writing_submissions/{submissionId}/publish": d({ resource: "writing-submission", kind: "action", params: SUBMISSION, tutor: "tutor-submission" }),
  // lms-phase-17-amend-published-mark, option (a).
  "POST:/api/v1/lms/writing_submissions/{submissionId}/amend": d({ resource: "writing-submission", kind: "action", params: ["submissionId"], tutor: "tutor-submission" }),
  // lms-phase-17-tutor-workspace items 1 and 2.
  "GET:/api/v1/lms/classes/{classId}/gradebook": d({ resource: "class", kind: "aggregate", params: ["classId"], tutor: "tutored-class" }),
  "GET:/api/v1/lms/tutor/students/{studentId}": d({ resource: "class", kind: "aggregate", params: ["studentId"], tutor: "tutored-student" }),
  "GET:/api/v1/lms/online_tests/{testId}/preview": d({ resource: "online-test", kind: "entity", params: TEST, tutor: "tutored-module-test" }),
  "GET:/api/v1/lms/online_tests/{testId}/score_stats": d({ resource: "online-test", kind: "aggregate", params: TEST, tutor: "tutored-module-test" }),
  // lms-phase-17-tutor-workspace item 4.
  "GET:/api/v1/lms/online_tests/{testId}/insights": d({ resource: "online-test", kind: "aggregate", params: ["testId"], tutor: "tutored-module-test" }),
  "GET:/api/v1/lms/online_tests/{testId}/kp_cohort": d({ resource: "online-test", kind: "aggregate", params: TEST, tutor: "tutored-module-test" }),
  // lms-phase-19-timetable-attendance items 3 to 6.
  "GET:/api/v1/lms/sessions": d({ resource: "session", kind: "collection", params: [], student: "student-sessions", tutor: "tutor-sessions" }),
  "GET:/api/v1/lms/sessions/{sessionId}/roll": d({ resource: "session", kind: "entity", params: ["sessionId"], tutor: "tutor-session" }),
  "PUT:/api/v1/lms/sessions/{sessionId}/roll": d({ resource: "session", kind: "action", params: ["sessionId"], tutor: "tutor-session" }),
  "GET:/api/v1/lms/attendance": d({ resource: "attendance", kind: "collection", params: [], student: "own-attendance" }),
  // lms-phase-20-families-consent items 7 to 9: the Parent branch, by ACTIVE guardian link.
  "GET:/api/v1/lms/me/children": d({ resource: "child", kind: "self", params: [], parent: "self" }),
  "GET:/api/v1/lms/children/{studentId}/sessions": d({ resource: "child", kind: "entity", params: ["studentId"], parent: "linked-child" }),
  "GET:/api/v1/lms/children/{studentId}/work": d({ resource: "child", kind: "entity", params: ["studentId"], parent: "linked-child" }),
  "GET:/api/v1/lms/children/{studentId}/results": d({ resource: "child", kind: "entity", params: ["studentId"], parent: "linked-child" }),
  "GET:/api/v1/lms/children/{studentId}/attendance": d({ resource: "child", kind: "entity", params: ["studentId"], parent: "linked-child" }),
  "GET:/api/v1/lms/children/{studentId}/progress": d({ resource: "child", kind: "entity", params: ["studentId"], parent: "linked-child" }),
  "GET:/api/v1/lms/children/{studentId}/consents": d({ resource: "child", kind: "entity", params: ["studentId"], parent: "linked-child" }),
  "PUT:/api/v1/lms/children/{studentId}/consents": d({ resource: "child", kind: "action", params: ["studentId"], parent: "linked-child" }),
});

/** Resources no human caller reaches through any operation (record): enrolment, event log, AI settings, exam tokens. */
export const LMS_DENIED_RESOURCES = Object.freeze(["lms-enrolment", "lms-event-log", "lms-writing-ai-settings", "lms-exam-attempt-token"] as const);

export function lmsOperationDescriptor(operation: unknown): LmsOperationDescriptor | null {
  if (typeof operation !== "string" || !Object.prototype.hasOwnProperty.call(LMS_SCOPE_OPERATIONS, operation)) return null;
  const descriptor = LMS_SCOPE_OPERATIONS[operation];
  return descriptor.student || descriptor.tutor || descriptor.parent ? descriptor : null;
}
