import { fileReadable } from "../media/file-owners";
import { LMS_FILTER_RULES, isLmsFilterRule, type LmsFilter } from "./filters";
import type { LmsMembership, LmsScopeReader } from "./membership";
import type { LmsOperationDescriptor } from "./operations";

export type LmsBranch = "student" | "tutor" | "parent" | "admin";
/** Everything a rule may read: server-resolved membership, validated route documentIds, the request body and a reader. */
export type LmsScopeInput = {
  /** Exact server-selected operation; request data cannot choose a candidate lookup exception. */
  operation?: string;
  membership: LmsMembership;
  params: Readonly<Record<string, string>>;
  body: Readonly<Record<string, unknown>> | null;
  now: Date;
  reader: LmsScopeReader;
};
export type LmsScopeOutcome = { branches: LmsBranch[]; filter?: LmsFilter };
type Row = { id: number; documentId: string; [attribute: string]: unknown };
type EntityRule = (input: LmsScopeInput) => Promise<boolean> | boolean;

const UID = {
  class: "api::lms-class.lms-class", module: "api::lms-module.lms-module", announcement: "api::lms-announcement.lms-announcement",
  material: "api::lms-material.lms-material", recording: "api::lms-class-recording.lms-class-recording", video: "api::lms-homework-video.lms-homework-video",
  homework: "api::lms-writing-homework.lms-writing-homework", criterion: "api::lms-criterion.lms-criterion", submission: "api::lms-writing-submission.lms-writing-submission",
  test: "api::lms-online-test.lms-online-test", question: "api::lms-online-test-question.lms-online-test-question", attempt: "api::lms-online-test-attempt.lms-online-test-attempt",
  answer: "api::lms-online-test-answer.lms-online-test-answer", assignment: "api::lms-online-test-assignment.lms-online-test-assignment",
  set: "api::lms-question-set.lms-question-set", item: "api::lms-question-set-item.lms-question-set-item", practice: "api::lms-question-attempt.lms-question-attempt",
  profile: "api::lms-learner-profile.lms-learner-profile", file: "plugin::upload.file",
} as const;

const DOCUMENT_ID = /^[a-z0-9]{24}$/;
const ref = (value: unknown): string | null => {
  const id = value && typeof value === "object" ? (value as { documentId?: unknown }).documentId : undefined;
  return typeof id === "string" ? id : null;
};
/** A documentId named in the request body, as a string or { documentId }; anything else is null. */
export const bodyRef = (value: unknown): string | null => {
  const id = typeof value === "string" ? value : ref(value);
  return id && DOCUMENT_ID.test(id) ? id : null;
};
const within = (now: Date, row: Row) => {
  const start = row.startDate ? Date.parse(String(row.startDate)) : null, end = row.endDate ? Date.parse(String(row.endDate)) : null;
  return (start === null || start <= now.getTime()) && (end === null || end >= now.getTime());
};

// ---- Parent chains: each returns the class documentId the record belongs to, or null on any broken link.

/** Module content (material, recording, homework video, writing homework) → module → class. */
export async function moduleContentClass(reader: LmsScopeReader, uid: string, documentId: string): Promise<string | null> {
  const row = await reader.find(uid, documentId, { module: { populate: { lmsClass: true } } });
  return ref((row?.module as Row | null | undefined)?.lmsClass);
}

/** A material route id may name a material, a class recording or a homework video. */
async function materialClass(reader: LmsScopeReader, documentId: string): Promise<string | null> {
  for (const uid of [UID.material, UID.recording, UID.video]) {
    if (await reader.find(uid, documentId)) return moduleContentClass(reader, uid, documentId);
  }
  return null;
}

/** Dedicated module/media routes never probe another resource or accept another route's parameter. */
function moduleRoute(branch: LmsBranch, uid: string, param: string): EntityRule {
  return async (input) => {
    const documentId = input.params[param];
    if (!DOCUMENT_ID.test(documentId ?? "")) return false;
    const row = await input.reader.find(uid, documentId, uid === UID.module ? { lmsClass: true } : { module: { populate: { lmsClass: true } } });
    if (!row || row.documentId !== documentId) return false;
    const module = uid === UID.module ? row : row.module as Row | null | undefined;
    if (!DOCUMENT_ID.test(ref(module) ?? "")) return false;
    const classId = ref(module?.lmsClass);
    return !!classId && DOCUMENT_ID.test(classId)
      && (branch === "student" ? input.membership.studentClassIds : input.membership.tutorClassIds).has(classId);
  };
}

/** Resolve the target exclusively from persisted ownership and the test's sole valid parent chain. */
export async function materializeTarget(input: LmsScopeInput): Promise<{ ownerDocumentId: string; subjectLevelDocumentId: string } | null> {
  const body = input.body;
  if (!body || Object.keys(body).length !== 1 || typeof body.attemptId !== "string" || !DOCUMENT_ID.test(body.attemptId)) return null;
  const attempt = await input.reader.find(UID.attempt, body.attemptId, { student: true, onlineTest: true });
  if (!attempt || attempt.documentId !== body.attemptId || attempt.attemptStatus !== "SUBMITTED"
    || ref(attempt.student) !== input.membership.userDocumentId) return null;
  const testId = ref(attempt.onlineTest);
  if (!testId) return null;
  const test = await input.reader.find(UID.test, testId, { subjectLevel: { populate: { subject: true, level: true } },
    module: { populate: { lmsClass: { populate: { subjectLevel: { populate: { subject: true, level: true } } } } } } });
  if (!test || test.documentId !== testId) return null;
  let subjectLevel: Row | null | undefined;
  if (test.testType === "MODULE") {
    const module = test.module as Row | null | undefined, lmsClass = module?.lmsClass as Row | null | undefined;
    if (test.subjectLevel || !ref(module) || !ref(lmsClass) || !input.membership.studentClassIds.has(lmsClass!.documentId)) return null;
    subjectLevel = lmsClass?.subjectLevel as Row | null | undefined;
  } else if (test.testType === "ENTRANCE") {
    // Membership contains only the admitted owner's current, unrevoked entrance assignments.
    if (test.module || !input.membership.entranceTestIds.has(testId)) return null;
    subjectLevel = test.subjectLevel as Row | null | undefined;
  } else return null;
  if (!ref(subjectLevel) || !ref(subjectLevel?.subject) || !ref(subjectLevel?.level)) return null;
  return { ownerDocumentId: input.membership.userDocumentId, subjectLevelDocumentId: subjectLevel!.documentId };
}

/**
 * lms-phase-16-student-clarity item 2, explicit bank selection: the subject-level is one of a class the caller is
 * enrolled in now, and a named topic belongs to that subject-level. The service rechecks both under its owner lock.
 */
async function bankSelectionTarget(input: LmsScopeInput): Promise<boolean> {
  const body = input.body;
  if (!body || Object.prototype.hasOwnProperty.call(body, "attemptId")) return false;
  const keys = Object.keys(body);
  const subjectLevelId = body.subjectLevelId, knowledgePointId = body.knowledgePointId;
  if (!keys.every(key => key === "subjectLevelId" || key === "knowledgePointId") || typeof subjectLevelId !== "string"
    || !DOCUMENT_ID.test(subjectLevelId) || (knowledgePointId !== undefined && (typeof knowledgePointId !== "string" || !DOCUMENT_ID.test(knowledgePointId)))) return false;
  let enrolled = false;
  for (const classId of input.membership.studentClassIds) {
    const lmsClass = await input.reader.find(UID.class, classId, { subjectLevel: true });
    if (ref(lmsClass?.subjectLevel) === subjectLevelId) { enrolled = true; break; }
  }
  if (!enrolled) return false;
  if (knowledgePointId === undefined) return true;
  const point = await input.reader.find("api::lms-knowledge-point.lms-knowledge-point", knowledgePointId, { subjectLevel: true });
  return !!point && ref(point.subjectLevel) === subjectLevelId;
}

async function submittableSubmission(input: LmsScopeInput): Promise<boolean> {
  if (input.body && Object.keys(input.body).length) return false;
  if (!DOCUMENT_ID.test(input.params.submissionId ?? "")) return false;
  const row = await input.reader.find(UID.submission, input.params.submissionId, { student: true,
    writingHomework: { populate: { module: { populate: { lmsClass: true } } } } });
  const homework = row?.writingHomework as Row | null | undefined, module = homework?.module as Row | null | undefined;
  const classId = ref(module?.lmsClass);
  return !!row && row.documentId === input.params.submissionId && ref(row.student) === input.membership.userDocumentId
    && ["DRAFT", "SUBMITTED"].includes(String(row.submissionStatus)) && !!ref(homework) && !!ref(module)
    && !!classId && input.membership.studentClassIds.has(classId);
}

async function submittableAttempt(input: LmsScopeInput): Promise<boolean> {
  // lms-phase-16-student-clarity item 5 adds the optional submissionOrigin; the handler validates its value.
  if (input.body && Object.keys(input.body).some((key) => key !== "answers" && key !== "submissionOrigin")) return false;
  if (!DOCUMENT_ID.test(input.params.attemptId ?? "") || !DOCUMENT_ID.test(input.params.testId ?? "")) return false;
  const row = await input.reader.find(UID.attempt, input.params.attemptId, { student: true, onlineTest: true });
  if (!row || row.documentId !== input.params.attemptId || ref(row.student) !== input.membership.userDocumentId
    || ref(row.onlineTest) !== input.params.testId || !["IN_PROGRESS", "SUBMITTED"].includes(String(row.attemptStatus))) return false;
  const test = await input.reader.find(UID.test, input.params.testId, { module: { populate: { lmsClass: true } } });
  if (!test || test.documentId !== input.params.testId) return false;
  const answers = input.body?.answers;
  if (answers !== undefined) {
    if (!Array.isArray(answers)) return false;
    for (const answer of answers) {
      const questionId = (answer as Record<string, unknown> | null)?.questionId;
      if (typeof questionId !== "string" || !DOCUMENT_ID.test(questionId)) return false;
      const question = await input.reader.find(UID.question, questionId, { onlineTest: true });
      if (!question || question.documentId !== questionId || ref(question.onlineTest) !== test.documentId) return false;
    }
  }
  if (test.testType === "ENTRANCE") return !test.module && input.membership.entranceTestIds.has(test.documentId);
  const module = test.module as Row | null | undefined, classId = ref(module?.lmsClass);
  return test.testType === "MODULE" && !test.subjectLevel && !!ref(module) && !!classId && input.membership.studentClassIds.has(classId);
}

/** A criterion is reachable through any of its homework → module → class chains. */
export async function criterionClasses(reader: LmsScopeReader, documentId: string): Promise<string[]> {
  const row = await reader.find(UID.criterion, documentId, { writingHomeworks: { populate: { module: { populate: { lmsClass: true } } } } });
  return ((row?.writingHomeworks as Row[] | undefined) ?? []).map((homework) => ref((homework.module as Row | null)?.lmsClass)).filter((id): id is string => !!id);
}

type TestChain = { documentId: string; testType: string; classId: string | null };
async function testChain(reader: LmsScopeReader, documentId: string): Promise<TestChain | null> {
  const row = await reader.find(UID.test, documentId, { module: { populate: { lmsClass: true } } });
  if (!row) return null;
  return { documentId: row.documentId, testType: String(row.testType ?? "MODULE"), classId: ref((row.module as Row | null | undefined)?.lmsClass) };
}

/** Students read a MODULE test of a student class, or an ENTRANCE test through their own unrevoked assignment. */
export async function studentReadsTest(input: Pick<LmsScopeInput, "membership" | "reader">, testId: string): Promise<boolean> {
  const test = await testChain(input.reader, testId);
  if (!test) return false;
  if (test.testType === "ENTRANCE") return input.membership.entranceTestIds.has(test.documentId);
  return !!test.classId && input.membership.studentClassIds.has(test.classId);
}

/** Tutors reach MODULE tests of tutored classes only; entrance tests have no class and deny (F-05). */
export async function tutorReadsTest(input: Pick<LmsScopeInput, "membership" | "reader">, testId: string): Promise<boolean> {
  const test = await testChain(input.reader, testId);
  return !!test && test.testType === "MODULE" && !!test.classId && input.membership.tutorClassIds.has(test.classId);
}

/** Writing submission: the owner (homework chain intact), or a Tutor of the homework's class. */
export async function submissionReadable(input: Pick<LmsScopeInput, "membership" | "reader">, branch: LmsBranch, documentId: string, draftOnly = false): Promise<boolean> {
  const row = await input.reader.find(UID.submission, documentId, { student: true, writingHomework: { populate: { module: { populate: { lmsClass: true } } } } });
  const homework = row?.writingHomework as Row | null | undefined;
  const classId = ref((homework?.module as Row | null | undefined)?.lmsClass);
  if (!row || !homework || !classId) return false;
  if (branch === "tutor") return input.membership.tutorClassIds.has(classId);
  if (ref(row.student) !== input.membership.userDocumentId) return false;
  // A draft can be changed only while its homework is still readable through the Student's classes.
  return !draftOnly || (row.submissionStatus === "DRAFT" && input.membership.studentClassIds.has(classId));
}

/** Attempt or answer: the owner, or a Tutor of the MODULE test's class; an answer's question belongs to the attempt's test. */
export async function attemptReadable(input: Pick<LmsScopeInput, "membership" | "reader">, branch: LmsBranch, attemptId: string): Promise<boolean> {
  const row = await input.reader.find(UID.attempt, attemptId, { student: true, onlineTest: true });
  const testId = ref(row?.onlineTest);
  if (!row || !testId) return false;
  return branch === "student" ? ref(row.student) === input.membership.userDocumentId : tutorReadsTest(input, testId);
}
export async function answerReadable(input: Pick<LmsScopeInput, "membership" | "reader">, branch: LmsBranch, answerId: string): Promise<boolean> {
  const answer = await input.reader.find(UID.answer, answerId, { attempt: { populate: { onlineTest: true } }, question: { populate: { onlineTest: true } } });
  const attempt = answer?.attempt as Row | null | undefined;
  const attemptTest = ref(attempt?.onlineTest), questionTest = ref((answer?.question as Row | null | undefined)?.onlineTest);
  if (!attempt || !attemptTest || attemptTest !== questionTest) return false;
  return attemptReadable(input, branch, attempt.documentId);
}

/** Practice set, item and attempt: the owner only, with every link of the chain agreeing. */
export async function practiceOwned(input: Pick<LmsScopeInput, "membership" | "reader">, kind: "set" | "item" | "attempt", documentId: string): Promise<boolean> {
  const me = input.membership.userDocumentId;
  if (kind === "set") return ref((await input.reader.find(UID.set, documentId, { owner: true }))?.owner) === me;
  if (kind === "item") {
    const item = await input.reader.find(UID.item, documentId, { questionSet: { populate: { owner: true } }, question: true, sourceAnswer: { populate: { attempt: { populate: { student: true } }, question: true } } });
    if (!item || ref((item.questionSet as Row | null)?.owner) !== me) return false;
    const source = item.sourceAnswer as Row | null | undefined;
    return !source || (ref((source.attempt as Row | null)?.student) === me && ref(source.question) === ref(item.question));
  }
  const attempt = await input.reader.find(UID.practice, documentId, { student: true, questionSet: { populate: { owner: true } }, questionSetItem: { populate: { questionSet: true } } });
  if (!attempt || ref(attempt.student) !== me) return false;
  const set = attempt.questionSet as Row | null, item = attempt.questionSetItem as Row | null;
  if (!set && !item) return true;
  return !!set && !!item && ref(set.owner) === me && ref(item.questionSet) === set.documentId;
}

/** Learner profile: own, or (Tutor branch) the owner is a student of a tutored class. */
export async function profileReadable(input: Pick<LmsScopeInput, "membership" | "reader">, branch: LmsBranch, documentId: string): Promise<boolean> {
  const profile = await input.reader.find(UID.profile, documentId, { idamboxUser: true });
  const owner = ref(profile?.idamboxUser);
  if (!owner) return false;
  if (owner === input.membership.userDocumentId) return true;
  if (branch !== "tutor" || !input.membership.tutorClassIds.size) return false;
  const tutored = await input.reader.findFirst(UID.class, { documentId: { $in: [...input.membership.tutorClassIds] }, students: { documentId: { $eq: owner } } });
  return !!tutored;
}

async function announcementVisible(input: LmsScopeInput, classes: ReadonlySet<string>, audience: "STUDENTS" | "TUTORS"): Promise<boolean> {
  const row = await input.reader.find(UID.announcement, input.params.announcementId, { classes: true });
  if (!row || ![audience, "ALL"].includes(String(row.targetAudience)) || !within(input.now, row)) return false;
  return ((row.classes as Row[] | undefined) ?? []).some((linked) => classes.has(linked.documentId));
}

// Entity rules by name; each loads what it needs and denies on any missing or inconsistent link.
export const LMS_ENTITY_RULES: Readonly<Record<string, EntityRule>> = Object.freeze({
  "student-module": moduleRoute("student", UID.module, "moduleId"),
  "tutor-module": moduleRoute("tutor", UID.module, "moduleId"),
  "student-class-recording": moduleRoute("student", UID.recording, "recordingId"),
  "tutor-class-recording": moduleRoute("tutor", UID.recording, "recordingId"),
  "student-homework-video": moduleRoute("student", UID.video, "videoId"),
  "tutor-homework-video": moduleRoute("tutor", UID.video, "videoId"),
  "materialize-owned-attempt": async (input) => !!await materializeTarget(input) || await bankSelectionTarget(input),
  "own-submittable-submission": submittableSubmission,
  "own-submittable-attempt": submittableAttempt,
  "self": () => true,
  "member-class": ({ membership, params }) => membership.studentClassIds.has(params.classId),
  "tutored-class": ({ membership, params }) => membership.tutorClassIds.has(params.classId),
  "student-announcement": (input) => announcementVisible(input, input.membership.studentClassIds, "STUDENTS"),
  "tutor-announcement": (input) => announcementVisible(input, input.membership.tutorClassIds, "TUTORS"),
  "student-material": async (input) => { const id = await materialClass(input.reader, input.params.materialId); return !!id && input.membership.studentClassIds.has(id); },
  "tutor-material": async (input) => { const id = await materialClass(input.reader, input.params.materialId); return !!id && input.membership.tutorClassIds.has(id); },
  "student-file": (input) => fileReadable(input, "student"),
  "tutor-file": (input) => fileReadable(input, "tutor"),
  "student-homework": async (input) => {
    const id = await moduleContentClass(input.reader, UID.homework, input.params.homeworkId);
    return !!id && input.membership.studentClassIds.has(id);
  },
  // lms-phase-17-tutor-workspace item 2: the Student shares a current class with the calling Tutor; never the caller.
  "tutored-student": async (input) => input.params.studentId !== input.membership.userDocumentId && !!await input.reader.findFirst(
    "api::lms-class.lms-class", { documentId: { $in: [...input.membership.tutorClassIds] }, students: { documentId: { $eq: input.params.studentId } } }),
  // lms-phase-19-timetable-attendance items 4 and 5: the session belongs to one of the caller's tutored classes.
  "tutor-session": async (input) => {
    const session = await input.reader.find("api::lms-session.lms-session", input.params.sessionId, { lmsClass: true });
    const lmsClass = session?.lmsClass as Row | null | undefined;
    return !!lmsClass && input.membership.tutorClassIds.has(lmsClass.documentId);
  },
  // lms-phase-17-tutor-workspace item 5.
  "tutor-homework": async (input) => {
    const id = await moduleContentClass(input.reader, UID.homework, input.params.homeworkId);
    return !!id && input.membership.tutorClassIds.has(id);
  },
  // The submission's student is forced to the caller; a client-supplied student denies.
  "submission-create": async (input) => {
    const homework = bodyRef(input.body?.homeworkId);
    if (!input.body || Object.prototype.hasOwnProperty.call(input.body, "student") || !homework) return false;
    const id = await moduleContentClass(input.reader, UID.homework, homework);
    return !!id && input.membership.studentClassIds.has(id);
  },
  "own-draft-submission": (input) => submissionReadable(input, "student", input.params.submissionId, true),
  "student-submission": (input) => submissionReadable(input, "student", input.params.submissionId),
  "tutor-submission": (input) => submissionReadable(input, "tutor", input.params.submissionId),
  "student-test": (input) => studentReadsTest(input, input.params.testId),
  "attempt-create": async (input) => !(input.body && Object.prototype.hasOwnProperty.call(input.body, "student")) && studentReadsTest(input, input.params.testId),
  "own-in-progress-attempt": async (input) => {
    const attempt = await input.reader.find(UID.attempt, input.params.attemptId, { student: true, onlineTest: true });
    if (!attempt || ref(attempt.student) !== input.membership.userDocumentId || ref(attempt.onlineTest) !== input.params.testId
      || attempt.attemptStatus !== "IN_PROGRESS") return false;
    const answers = input.body?.answers;
    if (answers === undefined) return true;
    if (!Array.isArray(answers)) return false;
    for (const answer of answers) {
      const question = bodyRef((answer as Record<string, unknown> | null)?.questionId);
      if (!question || ref((await input.reader.find(UID.question, question, { onlineTest: true }))?.onlineTest) !== input.params.testId) return false;
    }
    return true;
  },
  "own-submitted-attempt": async (input) => !!await input.reader.findFirst(UID.attempt, {
    student: { documentId: { $eq: input.membership.userDocumentId } }, onlineTest: { documentId: { $eq: input.params.testId } }, attemptStatus: "SUBMITTED",
  }),
  // The set, item and question chain is the caller's own and within the route's subject.
  "practice-attempt-create": async (input) => {
    const body = input.body;
    if (!body || Object.prototype.hasOwnProperty.call(body, "student")) return false;
    const [setId, itemId, questionId] = [bodyRef(body.questionSetId), bodyRef(body.itemId), bodyRef(body.questionId)];
    if (!setId || !itemId || !questionId) return false;
    const set = await input.reader.find(UID.set, setId, { owner: true, subjectLevel: { populate: { subject: true } } });
    const item = await input.reader.find(UID.item, itemId, { questionSet: true, question: true });
    return !!set && !!item && ref(set.owner) === input.membership.userDocumentId
      && ref((set.subjectLevel as Row | null)?.subject) === input.params.subjectId
      && ref(item.questionSet) === setId && ref(item.question) === questionId;
  },
  "tutored-module-test": (input) => tutorReadsTest(input, input.params.testId),
  // lms-phase-20-families-consent item 6: the child named in the path has an ACTIVE guardian link to the caller.
  "linked-child": ({ membership, params }) => membership.childStudentIds?.has(params.studentId) === true,
});

const has = (table: object, name: string) => Object.prototype.hasOwnProperty.call(table, name);

/** Evaluate one branch's entity rule; an unknown rule denies. */
export async function evaluateEntityBranch(descriptor: LmsOperationDescriptor, branch: LmsBranch, input: LmsScopeInput): Promise<boolean> {
  const name = descriptor[branch];
  if (!name || !has(LMS_ENTITY_RULES, name)) return false;
  return (await LMS_ENTITY_RULES[name](input)) === true;
}

/**
 * Decide the scope of one admitted operation for the applicable branches. A filter rule admits its branch with the
 * server filter it builds; an entity rule admits its branch when it holds; anything else denies that branch. The
 * dual person's filters are the union of the two branch filters, never a widened single scope. Null denies.
 */
export async function decideLmsScope(descriptor: LmsOperationDescriptor, applicable: readonly LmsBranch[], input: LmsScopeInput): Promise<LmsScopeOutcome | null> {
  const branches: LmsBranch[] = [];
  const filters: LmsFilter[] = [];
  for (const branch of applicable) {
    if (branch === "admin") {
      const rule = descriptor.admin && LMS_ADMIN_RULES[descriptor.admin];
      const filter = rule ? await rule(descriptor, input) : null;
      if (filter) { branches.push(branch); filters.push(filter); }
      continue;
    }
    const name = descriptor[branch];
    if (isLmsFilterRule(name)) {
      filters.push(LMS_FILTER_RULES[name](input));
      branches.push(branch);
    } else if (await evaluateEntityBranch(descriptor, branch, input)) {
      branches.push(branch);
    }
  }
  if (!branches.length) return null;
  if (!filters.length) return { branches };
  return { branches, filter: filters.length === 1 ? filters[0] : { $or: filters } };
}


/** Admin rules resolve only persisted targets. Dedicated services perform transactional write rechecks. */
const ADMIN_UIDS: Readonly<Record<string, string>> = {
  enrolmentId: "api::lms-enrolment.lms-enrolment", personId: "api::idambox-user.idambox-user",
  linkId: "api::lms-guardian-link.lms-guardian-link", classId: "api::lms-class.lms-class",
  sessionId: "api::lms-session.lms-session", assignmentId: "api::lms-online-test-assignment.lms-online-test-assignment",
  previewId: "api::lms-import-preview.lms-import-preview",
};
type AdminRule = (descriptor: LmsOperationDescriptor, input: LmsScopeInput) => Promise<LmsFilter | null>;
const adminTarget: AdminRule = async (descriptor, input) => {
  const rule = descriptor.admin;
  const tutorRole = ["POST:/api/v1/lms/admin/people/{personId}/tutor_role", "POST:/api/v1/lms/admin/people/{personId}/tutor_role/revoke"].includes(input.operation ?? "");
  for (const key of descriptor.params) {
    const uid = ADMIN_UIDS[key], documentId = input.params[key];
    if (!uid || !DOCUMENT_ID.test(documentId ?? "")) return null;
    const row = await input.reader.find(uid, documentId, key === "previewId" ? { actor: true }
      : key === "assignmentId" ? { onlineTest: true, student: true }
      : key === "linkId" ? { student: true } : undefined);
    if (!row) return null;
    if (key === "previewId") {
      if (ref(row.actor) !== input.membership.userDocumentId) return null;
      // Commit must reach persisted replay even after the original preview has expired or committed.
      if (input.operation !== "POST:/api/v1/lms/admin/imports/{previewId}/commit"
        && (!["READY", "INVALID"].includes(String(row.status)) || !Number.isFinite(Date.parse(String(row.expiresAt)))
          || Date.parse(String(row.expiresAt)) <= input.now.getTime())) return null;
    }
    if (key === "assignmentId") {
      const target = row.onlineTest as Row | null;
      if (target?.testType !== "ENTRANCE" || target.deliveryMode !== "ONLINE" || !ref(row.student)) return null;
    }
    if (key === "personId" && !tutorRole && !await input.reader.findFirst(UID.profile, { idamboxUser: { documentId } })) {
      const people = await lmsPeopleFilter(input.reader);
      if (!people) return null;
      const person = await input.reader.findFirst("api::idambox-user.idambox-user", { documentId, ...people });
      if (!person) return null;
    }
    if (key === "linkId" && !ref(row.student)) return null;
  }
  // Tutor standing may target an existing human candidate outside LMS. No read operation gets this exception;
  // the dedicated service rechecks self, ownership and human eligibility under the target lock.
  if (rule === "admin-people") return tutorRole ? {} : lmsPeopleFilter(input.reader);
  if (rule === "admin-import") return { actor: { documentId: { $eq: input.membership.userDocumentId } } };
  if (rule === "admin-placement") return { onlineTest: { testType: "ENTRANCE", deliveryMode: "ONLINE" } };
  return {};
};

/** Whole-centre people scope never becomes an unrestricted identity directory. */
export async function lmsPeopleFilter(reader: LmsScopeReader): Promise<LmsFilter | null> {
  if (!reader.findMany) return null;
  const [profiles, links, sources] = await Promise.all([
    reader.findMany(UID.profile, {}, { idamboxUser: true }),
    reader.findMany("api::lms-guardian-link.lms-guardian-link", { status: "ACTIVE" }, { guardian: true }),
    reader.findMany("api::identity-source.identity-source", {}, { serviceUser: true }),
  ]);
  const ids = [...profiles.map(row => ref(row.idamboxUser)), ...links.map(row => ref(row.guardian))].filter((id): id is string => !!id);
  return { $and: [
    { documentId: { $notIn: sources.map(row => ref(row.serviceUser)).filter((id): id is string => !!id) } },
    { $or: [
      { documentId: { $in: [...new Set(ids)] } },
      { roles: { application: { slug: "lms" }, birthright: false, name: { $in: ["Tutor", "Parent", "LMS Administrator"] } } },
    ] },
  ] };
}
export const LMS_ADMIN_RULES: Readonly<Record<string, AdminRule>> = Object.freeze(Object.fromEntries(
  ["admin-enrolments", "admin-people", "admin-classes", "admin-timetable", "admin-placement", "admin-import", "admin-export", "admin-audit"].map(name => [name, adminTarget]),
));
