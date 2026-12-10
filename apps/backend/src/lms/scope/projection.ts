import type { LmsBranch } from "./predicates";

/*
 * Safe response projections (record 03-13, "Projections"). Every human-facing LMS response is built by an explicit
 * per-resource constructor that copies listed fields only and recurses into listed relations with the related
 * resource's constructor. Nothing is spread or copied by wildcard, so a field that is not listed never reaches the
 * output. Release state comes only from `published` and `releasedAt`; the framework's `publishedAt` is never read.
 */
export type LmsProjectionDecision = {
  /** The branches the scope decision admitted for this request. */
  branches: readonly LmsBranch[];
  /** The admitted caller. */
  callerDocumentId: string;
  /** For questions and answers outside an attempt: whether the caller's own attempt is submitted (default false). */
  attemptSubmitted?: boolean;
};
export type LmsProjectedRecord = Record<string, unknown>;
type Row = Record<string, unknown>;
type Projector = (record: Row, decision: LmsProjectionDecision) => LmsProjectedRecord;

export class LmsProjectionDenied extends Error {
  readonly code = "LMS_PROJECTION_DENIED";
  constructor() { super("LMS_PROJECTION_DENIED"); }
}

const isRow = (value: unknown): value is Row => !!value && typeof value === "object" && !Array.isArray(value);
const tutor = (decision: LmsProjectionDecision) => decision.branches.includes("tutor");
const refId = (value: unknown) => (isRow(value) && typeof value.documentId === "string" ? value.documentId : null);

/** Copy only the listed scalar fields that hold a value; an empty (null) field is omitted, as the approved schemas declare. */
function pick(record: Row, fields: readonly string[]): LmsProjectedRecord {
  const out: LmsProjectedRecord = {};
  for (const field of fields) if (Object.prototype.hasOwnProperty.call(record, field) && record[field] !== undefined && record[field] !== null) out[field] = record[field];
  return out;
}

/** Project a listed relation (one, many or none) with the related resource's constructor. */
function relation(record: Row, field: string, resource: string, decision: LmsProjectionDecision, keep: (row: Row) => boolean = () => true): unknown {
  if (!Object.prototype.hasOwnProperty.call(record, field)) return undefined;
  const value = record[field];
  if (value === null) return null;
  if (Array.isArray(value)) return value.filter((row): row is Row => isRow(row) && keep(row)).map((row) => projectForCaller(resource, row, decision));
  return isRow(value) && keep(value) ? projectForCaller(resource, value, decision) : null;
}

function withRelations(base: LmsProjectedRecord, record: Row, decision: LmsProjectionDecision, relations: readonly [string, string][]): LmsProjectedRecord {
  for (const [field, resource] of relations) {
    const value = relation(record, field, resource, decision);
    if (value !== undefined && value !== null) base[field] = value;
  }
  return base;
}

/** Released only when published is exactly true and releasedAt is set; anything else is unreleased (fail closed). */
export function isReleased(record: Row): boolean {
  return record.published === true && record.releasedAt !== null && record.releasedAt !== undefined && record.releasedAt !== "";
}

const SUBMISSION_DRAFT = ["documentId", "submissionText", "submissionStatus", "submittedAt", "createdAt", "updatedAt"] as const;
const SUBMISSION_RELEASE = ["tutorFeedback", "tutorCorrection", "tutorRubric", "finalScore", "markedAt", "releasedAt", "markVersion", "amendedAt", "amendmentNote"] as const;
const SUBMISSION_TUTOR = ["aiDraftFeedback", "aiDraftCorrection", "aiDraftRubric", "aiRequestedAt", "tutorFeedback", "tutorCorrection", "tutorRubric",
  "finalScore", "markedAt", "published", "releasedAt", "markVersion", "amendedAt", "amendmentNote"] as const;

const writingSubmission: Projector = (record, decision) => {
  // The owner always gets the Student view of their own submission, even when they also tutor its class.
  const own = refId(record.student) === decision.callerDocumentId;
  const fields = !own && tutor(decision) ? [...SUBMISSION_DRAFT, ...SUBMISSION_TUTOR] : isReleased(record) ? [...SUBMISSION_DRAFT, ...SUBMISSION_RELEASE] : SUBMISSION_DRAFT;
  const out = pick(record, fields);
  // Rubrics are stored as JSON text; the approved schemas carry the parsed criterion list, and anything else is omitted.
  for (const key of ["tutorRubric", "aiDraftRubric"]) if (typeof out[key] === "string") {
    let parsed: unknown;
    try { parsed = JSON.parse(out[key] as string); } catch { parsed = undefined; }
    if (Array.isArray(parsed)) out[key] = parsed; else delete out[key];
  }
  const homework = relation(record, "writingHomework", "writing-homework-without-submissions", decision);
  if (homework !== undefined && homework !== null) out.writingHomework = homework;
  if (!own && tutor(decision)) {
    const student = relation(record, "student", "person", decision);
    if (student !== undefined && student !== null) out.student = student;
  }
  return out;
};

const writingHomework = (withSubmissions: boolean): Projector => (record, decision) => {
  const out = withRelations(pick(record, ["documentId", "title", "writingType", "promptText", "startDate", "endDate", "dueDate"]), record, decision,
    [["promptImage", "file"], ["criteria", "criterion"]]);
  if (withSubmissions && Object.prototype.hasOwnProperty.call(record, "submissions")) {
    // A Student sees only their own submission nested in a homework; a Tutor (class-scoped by the predicate) sees all.
    const keep = tutor(decision) ? () => true : (row: Row) => refId(row.student) === decision.callerDocumentId;
    out.submissions = relation(record, "submissions", "writing-submission", decision, keep);
  }
  return out;
};

const option = (submitted: boolean): Projector => (record, decision) =>
  withRelations(pick(record, submitted ? ["text", "isCorrect"] : ["text"]), record, decision, [["image", "file"]]);

const question: Projector = (record, decision) => {
  const submitted = decision.attemptSubmitted === true || tutor(decision);
  const out = withRelations(pick(record, ["documentId", "body", "points", "answerMode", "order", ...(submitted ? ["explanation"] : []),
    ...(tutor(decision) ? ["difficulty"] : [])]), record, decision, [["images", "file"], ["passage", "online-test-passage"],
    ...(tutor(decision) ? [["knowledgePoints", "knowledge-point"]] as [string, string][] : [])]);
  if (Array.isArray(record.options)) out.options = record.options.filter(isRow).map((row) => option(submitted)(row, decision));
  return out;
};

const answer: Projector = (record, decision) => {
  const submitted = decision.attemptSubmitted === true || tutor(decision);
  const out = pick(record, ["documentId", "selectedOptionIndices", "selectedOptionTexts",
    ...(submitted ? ["isCorrect", "pointsAwarded", "correctOptionIndices", "correctOptionTexts"] : [])]);
  if (Object.prototype.hasOwnProperty.call(record, "question")) out.question = refId(record.question) ? { documentId: refId(record.question) } : null;
  if (tutor(decision)) return withRelations(out, record, decision, [["knowledgePoints", "knowledge-point"]]);
  return out;
};

const attempt: Projector = (record, decision) => {
  // Owning a player attempt never grants the Tutor preview, even for a dual-branch caller.
  if (refId(record.student) === decision.callerDocumentId) {
    decision = { ...decision, branches: decision.branches.filter((branch) => branch === "student") };
  }
  const submitted = record.attemptStatus === "SUBMITTED";
  const nested: LmsProjectionDecision = { ...decision, attemptSubmitted: submitted };
  const out = withRelations(pick(record, ["documentId", "attemptStatus", "startedAt", "elapsedSeconds", ...(submitted || tutor(decision) ? ["score", "submittedAt"] : [])]),
    record, nested, [["answers", "online-test-answer"]]);
  if (tutor(decision)) return withRelations(out, record, decision, [["student", "person"]]);
  return out;
};

const learnerProfile: Projector = (record, decision) => {
  if (refId(record.idamboxUser) === decision.callerDocumentId) {
    return withRelations(pick(record, ["documentId", "contactPhone", "guardianName", "guardianEmail", "guardianPhone", "gender", "dateOfBirth", "homeAddress",
      "daySchool", "daySchoolLevel", "points", "enrolmentSource"]), record, decision, [["campus", "campus"]]);
  }
  if (!tutor(decision)) throw new LmsProjectionDenied();
  return withRelations(pick(record, ["documentId", "daySchoolLevel", "points"]), record, decision, [["campus", "campus"], ["idamboxUser", "person"]]);
};

const VIDEO = ["documentId", "title", "description", "videoDuration", "uploadDate", "uploadStatus"] as const;
const MODULE_CONTENT: [string, string][] = [["materials", "material"], ["classRecordings", "class-recording"], ["homeworkVideos", "homework-video"],
  ["writingHomeworks", "writing-homework"], ["onlineTests", "online-test"]];

/** These two operations always use the safe contract, regardless of any other attempt or caller branch. */
function playerFields(record: Row, fields: readonly string[]): LmsProjectedRecord {
  const out = pick(record, fields);
  for (const key of Object.keys(out)) if (out[key] === null) delete out[key];
  return out;
}

function playerRelation(out: LmsProjectedRecord, record: Row, field: string, resource: string, decision: LmsProjectionDecision) {
  const value = relation(record, field, resource, decision);
  if (value !== undefined && value !== null) out[field] = value;
}

const playerPassage: Projector = (record, decision) => {
  const out = playerFields(record, ["documentId", "body"]);
  playerRelation(out, record, "images", "file", decision);
  return out;
};

const playerQuestion: Projector = (record, decision) => {
  const out = playerFields(record, ["documentId", "body", "points", "answerMode", "order"]);
  playerRelation(out, record, "images", "file", decision);
  playerRelation(out, record, "passage", "online-test-player-passage", decision);
  if (Array.isArray(record.options)) out.options = record.options.filter(isRow).map(row => {
    const projected = playerFields(row, ["text"]);
    playerRelation(projected, row, "image", "file", decision);
    return projected;
  });
  return out;
};

const playerTest: Projector = (record, decision) => {
  const out = playerFields(record, ["documentId", "title", "testType", "deliveryMode", "durationSeconds", "startDate", "endDate", "dueDate"]);
  playerRelation(out, record, "passages", "online-test-player-passage", decision);
  playerRelation(out, record, "questions", "online-test-player-question", decision);
  return out;
};

const startAttempt: Projector = (record) => {
  const out = playerFields(record, ["documentId", "attemptStatus", "startedAt", "elapsedSeconds"]);
  if (Array.isArray(record.answers)) out.answers = record.answers.filter(isRow).map(row => {
    const projected = playerFields(row, ["documentId", "selectedOptionIndices", "selectedOptionTexts"]);
    const questionId = refId(row.question);
    if (questionId) projected.question = { documentId: questionId };
    return projected;
  });
  return out;
};

/** Result analysis uses stored grading and public curriculum summaries only. */
const resultAttempt: Projector = (record, decision) => {
  if (record.attemptStatus !== "SUBMITTED" || refId(record.student) !== decision.callerDocumentId) throw new LmsProjectionDenied();
  const out = playerFields(record, ["documentId", "attemptStatus", "startedAt", "elapsedSeconds", "score", "submittedAt"]);
  const answers = Array.isArray(record.answers) ? record.answers.filter(isRow) : [];
  out.answers = answers.map(row => {
    const projected = playerFields(row, ["documentId", "selectedOptionIndices", "selectedOptionTexts", "correctOptionIndices",
      "correctOptionTexts", "pointsAwarded", "isCorrect"]);
    const questionId = refId(row.question);
    if (questionId) projected.question = { documentId: questionId };
    return projected;
  });
  out.analysis = answers.map(row => ({
    ...pick(row, ["selectedOptionIndices", "correctOptionIndices", "pointsAwarded", "isCorrect"]),
    questionId: refId(row.question), explanation: isRow(row.question) ? row.question.explanation ?? null : null,
    knowledgePoints: Array.isArray(row.knowledgePoints) ? row.knowledgePoints.filter(isRow).map(point =>
      playerFields(point, ["documentId", "code", "title"])) : [],
  }));
  return out;
};

const previewQuestion: Projector = (record, decision) => {
  const out = playerQuestion(record, decision);
  if (Object.prototype.hasOwnProperty.call(record, "explanation")) out.explanation = record.explanation;
  if (Array.isArray(record.options)) out.options = record.options.filter(isRow).map(row => {
    const projected = playerFields(row, ["text", "isCorrect"]);
    playerRelation(projected, row, "image", "file", decision);
    return projected;
  });
  return out;
};

const previewTest: Projector = (record, decision) => {
  if (!tutor(decision) || record.testType !== "MODULE") throw new LmsProjectionDenied();
  const out = playerTest(record, decision);
  if (Array.isArray(record.questions)) out.questions = record.questions.filter(isRow).map(row => previewQuestion(row, decision));
  return out;
};

const PROJECTORS: Readonly<Record<string, Projector>> = Object.freeze({
  "online-test-result": resultAttempt,
  "online-test-preview": previewTest,
  "online-test-player": playerTest,
  "online-test-player-question": playerQuestion,
  "online-test-player-passage": playerPassage,
  "online-test-start": startAttempt,
  "writing-submission": writingSubmission,
  "writing-homework": writingHomework(true),
  "writing-homework-without-submissions": writingHomework(false),
  "criterion": (record) => {
    const out = pick(record, ["documentId", "name", "description"]);
    if (Array.isArray(record.tiers)) out.tiers = record.tiers.filter(isRow).map((tier) => pick(tier, ["points", "description"]));
    return out;
  },
  "online-test-question": question,
  "online-test-answer": answer,
  "online-test-attempt": attempt,
  "online-test-passage": (record, decision) => withRelations(pick(record, ["documentId", "body"]), record, decision, [["images", "file"]]),
  "online-test": (record, decision) => withRelations(pick(record, ["documentId", "title", "testType", "deliveryMode", "durationSeconds", "startDate", "endDate", "dueDate"]),
    record, decision, [["passages", "online-test-passage"], ["questions", "online-test-question"]]),
  "class": (record, decision) => withRelations(
    pick(record, ["documentId", "className", "description", "startDate", "endDate", "classDayTime", "zoomLink"]), record, decision,
    [["coverImage", "file"], ["subjectLevel", "subject-level"], ["academicPeriod", "academic-period"], ["modules", "module"],
      ...(tutor(decision) ? [["students", "person"]] as [string, string][] : [])]),
  "module": (record, decision) => withRelations(pick(record, ["documentId", "title", "description", "moduleType", "assessmentType", "orderIndex", "startDate", "endDate"]),
    record, decision, MODULE_CONTENT),
  "material": (record, decision) => withRelations(pick(record, ["documentId", "title", "description"]), record, decision, [["pdf", "file"]]),
  "class-recording": (record, decision) => withRelations(pick(record, VIDEO), record, decision, [["videoFile", "file"]]),
  "homework-video": (record, decision) => withRelations(pick(record, VIDEO), record, decision, [["videoFile", "file"]]),
  "announcement": (record, decision) => withRelations(pick(record, ["documentId", "title", "body", "startDate", "endDate", "targetAudience"]), record, decision, [["image", "file"]]),
  "learner-profile": learnerProfile,
  "person": (record) => pick(record, ["documentId", "displayName"]),
  "question-set": (record, decision) => withRelations(pick(record, ["documentId", "name"]), record, decision, [["subjectLevel", "subject-level"], ["items", "question-set-item"]]),
  // A practice item shows its question as the Student pre-submit projection.
  "question-set-item": (record, decision) => withRelations(pick(record, ["documentId", "order", "addedAt", "resolvedAt", "masteryStreak", "nextReviewAt"]), record,
    { ...decision, branches: decision.branches.filter((branch) => branch === "student"), attemptSubmitted: false }, [["question", "online-test-question"]]),
  "question-attempt": (record) => pick(record, ["documentId", "isCorrect", "attemptedAt", "selectedOptionIndices", "selectedOptionTexts"]),
  "job": (record) => pick(record, ["documentId", "status", "createdAt", "completedAt"]),
  "file": (record) => {
    const out = pick(record, ["documentId", "name", "mime", "size"]);
    if (typeof record.documentId === "string" && /^[a-z0-9]{24}$/.test(record.documentId)) {
      out.downloadUrl = `/api/v1/lms/files/${record.documentId}`;
    }
    return out;
  },
  "level": (record) => pick(record, ["documentId", "name", "value"]),
  "subject": (record) => pick(record, ["documentId", "name", "displayOrder"]),
  "subject-level": (record, decision) => withRelations(pick(record, ["documentId", "displayName"]), record, decision, [["subject", "subject"], ["level", "level"]]),
  "academic-period": (record) => pick(record, ["documentId", "name", "year", "periodType", "sequence", "startDate", "endDate"]),
  "strand": (record) => pick(record, ["documentId", "name"]),
  "knowledge-point": (record) => pick(record, ["documentId", "code", "title", "description"]),
  "campus": (record) => pick(record, ["documentId", "name"]),
});

/** Raw projections remain denied; reviewed Administrator DTO services own enrolment/event responses. */
export const LMS_PROJECTION_DENIED_RESOURCES = Object.freeze(["enrolment", "event-log", "writing-ai-settings", "exam-attempt-token"] as const);

/** Build the caller's view of one record; an unknown or denied resource throws LMS_PROJECTION_DENIED. */
export function projectForCaller(resource: string, record: unknown, decision: LmsProjectionDecision): LmsProjectedRecord {
  if (decision.branches.includes("admin")) throw new LmsProjectionDenied();
  if (!Object.prototype.hasOwnProperty.call(PROJECTORS, resource) || !isRow(record)) throw new LmsProjectionDenied();
  return PROJECTORS[resource](record, decision);
}
