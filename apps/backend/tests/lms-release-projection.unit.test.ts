import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { LMS_PROJECTION_DENIED_RESOURCES, isReleased, projectForCaller, type LmsProjectionDecision } from "../src/lms/scope/projection";

// Compiled to .tmp/tests-dist/tests.
const backendDir = path.resolve(__dirname, "..", "..", "..");
const schemaAttributes = (name: string) => Object.keys((JSON.parse(readFileSync(path.join(backendDir, "src", "api", name, "content-types", name, "schema.json"), "utf8")) as {
  attributes: Record<string, unknown> }).attributes);

const me = { documentId: "studentone00000000000000", displayName: "Student One", email: "secret@lms.test" };
const other = { documentId: "studenttwo00000000000000", displayName: "Student Two" };
const STUDENT: LmsProjectionDecision = { branches: ["student"], callerDocumentId: me.documentId };
const TUTOR: LmsProjectionDecision = { branches: ["tutor"], callerDocumentId: "tutorone0000000000000000" };

const DRAFT = ["documentId", "submissionText", "submissionStatus", "submittedAt", "createdAt", "updatedAt", "writingHomework"];
// lms-phase-17-amend-published-mark (A1): the released version travels with the mark.
const VERSION = ["markVersion", "amendedAt", "amendmentNote"];
const RELEASE = [...DRAFT, "tutorFeedback", "tutorCorrection", "tutorRubric", "finalScore", "markedAt", "releasedAt", ...VERSION];
const TUTOR_VIEW = [...DRAFT, "aiDraftFeedback", "aiDraftCorrection", "aiDraftRubric", "aiRequestedAt", "tutorFeedback", "tutorCorrection", "tutorRubric",
  "finalScore", "markedAt", "published", "releasedAt", ...VERSION, "student"];

/** A submission carrying every schema attribute, the framework's own fields and an injected unknown key. */
function fullSubmission(overrides: Record<string, unknown> = {}) {
  const row: Record<string, unknown> = { id: 9, documentId: "submission00000000000000", createdAt: "2026-06-01", updatedAt: "2026-06-02", publishedAt: "2026-06-02",
    injectedSecret: "never" };
  for (const attribute of schemaAttributes("lms-writing-submission")) row[attribute] = `value:${attribute}`;
  // Rubrics are stored as JSON criterion lists; the projection returns them parsed.
  Object.assign(row, { tutorRubric: JSON.stringify([{ criterionId: "criterion000000000000000", points: 3 }]),
    aiDraftRubric: JSON.stringify([{ criterionId: "criterion000000000000000", points: 2 }]) });
  Object.assign(row, { student: me, writingHomework: { documentId: "homework0000000000000000", title: "Essay", submissions: [{ documentId: "x", student: other }] },
    aiDraftJob: { documentId: "job", payload: "secret" }, publishedBy: { documentId: "admin" }, published: false, releasedAt: null }, overrides);
  return row;
}
const keys = (value: Record<string, unknown>) => Object.keys(value).sort();

test("an unreleased own submission shows exactly the draft allowlist, whatever the record holds", () => {
  const out = projectForCaller("writing-submission", fullSubmission(), STUDENT);
  assert.deepEqual(keys(out), [...DRAFT].sort());
  for (const key of Object.keys(out)) assert.doesNotMatch(key, /^(ai|tutor)|^finalScore$|^publishedBy$|^injectedSecret$|^publishedAt$/);
  assert.deepEqual(keys(out.writingHomework as Record<string, unknown>), ["documentId", "title"]);
});

test("half-released rows are unreleased: published without releasedAt, or releasedAt without published", () => {
  for (const overrides of [{ published: true, releasedAt: null }, { published: false, releasedAt: "2026-06-03" }, { published: "true", releasedAt: "2026-06-03" },
    { published: true, releasedAt: "" }, { published: true, releasedAt: undefined, publishedAt: "2026-06-03" }]) {
    assert.equal(isReleased(fullSubmission(overrides)), false, JSON.stringify(overrides));
    assert.deepEqual(keys(projectForCaller("writing-submission", fullSubmission(overrides), STUDENT)), [...DRAFT].sort(), JSON.stringify(overrides));
  }
});

test("a released own submission shows exactly the release allowlist and never an AI draft", () => {
  const out = projectForCaller("writing-submission", fullSubmission({ published: true, releasedAt: "2026-06-03" }), STUDENT);
  assert.deepEqual(keys(out), [...RELEASE].sort());
  assert.ok(!Object.keys(out).some((key) => key.startsWith("ai")));
});

test("the Tutor view of a submission is the Tutor allowlist with a safe person and no job internals", () => {
  const out = projectForCaller("writing-submission", fullSubmission(), TUTOR);
  // An unreleased submission has no releasedAt value, and an empty field is omitted.
  assert.deepEqual(keys(out), TUTOR_VIEW.filter((key) => key !== "releasedAt").sort());
  assert.deepEqual(out.student, { documentId: me.documentId, displayName: "Student One" });
  // The owner who also tutors the class still gets the Student view of their own submission.
  assert.deepEqual(keys(projectForCaller("writing-submission", fullSubmission(), { branches: ["student", "tutor"], callerDocumentId: me.documentId })), [...DRAFT].sort());
});

const questionRow = { documentId: "question0000000000000000", body: "1+1?", explanation: "Two", points: 1, answerMode: "SINGLE", order: 1, difficulty: "EASY",
  options: [{ id: 1, text: "2", isCorrect: true, image: null }, { id: 2, text: "3", isCorrect: false }], images: [], knowledgePoints: [{ documentId: "kp", code: "G3-M-01", internal: 1 }],
  onlineTest: { documentId: "test" }, passage: { documentId: "passage", body: "Read", onlineTest: { documentId: "test" } } };
const answerRow = { documentId: "answer000000000000000000", answerKey: "k", selectedOptionIndices: [0], selectedOptionTexts: ["2"], correctOptionIndices: [0],
  correctOptionTexts: ["2"], isCorrect: true, pointsAwarded: 1, question: questionRow, attempt: { documentId: "attempt" }, knowledgePoints: [] };

test("before submission questions and answers carry no answer key", () => {
  const q = projectForCaller("online-test-question", questionRow, STUDENT);
  assert.deepEqual(keys(q), ["answerMode", "body", "documentId", "images", "options", "order", "passage", "points"]);
  // An empty relation is omitted rather than projected as null.
  assert.deepEqual(q.options, [{ text: "2" }, { text: "3" }]);
  assert.deepEqual(q.passage, { documentId: "passage", body: "Read" });
  const a = projectForCaller("online-test-answer", answerRow, STUDENT);
  assert.deepEqual(keys(a), ["documentId", "question", "selectedOptionIndices", "selectedOptionTexts"]);
  assert.deepEqual(a.question, { documentId: questionRow.documentId });
  const attempt = projectForCaller("online-test-attempt", { documentId: "attempt", attemptStatus: "IN_PROGRESS", score: 9, startedAt: "s", elapsedSeconds: 3,
    studentTestKey: "k", answers: [answerRow] }, STUDENT);
  assert.deepEqual(keys(attempt), ["answers", "attemptStatus", "documentId", "elapsedSeconds", "startedAt"]);
  assert.deepEqual(keys((attempt.answers as Record<string, unknown>[])[0]), ["documentId", "question", "selectedOptionIndices", "selectedOptionTexts"]);
});

test("after the own attempt is submitted the result allowlist applies", () => {
  const attempt = projectForCaller("online-test-attempt", { documentId: "attempt", attemptStatus: "SUBMITTED", score: 9, startedAt: "s", submittedAt: "t",
    elapsedSeconds: 3, studentTestKey: "k", student: me, answers: [answerRow] }, STUDENT);
  assert.deepEqual(keys(attempt), ["answers", "attemptStatus", "documentId", "elapsedSeconds", "score", "startedAt", "submittedAt"]);
  assert.deepEqual(keys((attempt.answers as Record<string, unknown>[])[0]),
    ["correctOptionIndices", "correctOptionTexts", "documentId", "isCorrect", "pointsAwarded", "question", "selectedOptionIndices", "selectedOptionTexts"]);
  const q = projectForCaller("online-test-question", questionRow, { ...STUDENT, attemptSubmitted: true });
  assert.ok("explanation" in q);
  assert.deepEqual(q.options, [{ text: "2", isCorrect: true }, { text: "3", isCorrect: false }]);
  assert.ok(!("difficulty" in q) && !("knowledgePoints" in q));
  const tutorQuestion = projectForCaller("online-test-question", questionRow, TUTOR);
  assert.deepEqual(tutorQuestion.knowledgePoints, [{ documentId: "kp", code: "G3-M-01" }]);
  assert.equal(tutorQuestion.difficulty, "EASY");
});

test("nested population is projected recursively and disallowed relations are dropped", () => {
  const homework = projectForCaller("writing-homework", { documentId: "hw", title: "Essay", module: { documentId: "m", lmsClass: { zoomLink: "z" } },
    submissions: [fullSubmission(), fullSubmission({ documentId: "theirs", student: other }), { documentId: "orphan" }] }, STUDENT);
  assert.equal(homework.module, undefined);
  assert.deepEqual((homework.submissions as Record<string, unknown>[]).map((row) => row.documentId), ["submission00000000000000"]);
  assert.deepEqual(keys((homework.submissions as Record<string, unknown>[])[0]), [...DRAFT].sort());
  const lmsClass = projectForCaller("class", { documentId: "c", className: "6A", zoomLink: "https://zoom", students: [me, other], tutors: [other],
    modules: [{ documentId: "m", title: "Week 1", lmsClass: { documentId: "c" }, writingHomeworks: [{ documentId: "hw", title: "Essay", submissions: [fullSubmission({ documentId: "theirs", student: other })] }],
      onlineTests: [{ documentId: "t", title: "Quiz", questions: [questionRow], attempts: [{ documentId: "a" }] }] }] }, STUDENT);
  assert.deepEqual(keys(lmsClass), ["className", "documentId", "modules", "zoomLink"]);
  const lesson = (lmsClass.modules as Record<string, unknown>[])[0];
  assert.deepEqual(keys(lesson), ["documentId", "onlineTests", "title", "writingHomeworks"]);
  assert.deepEqual((lesson.writingHomeworks as Record<string, unknown>[])[0].submissions, []);
  const nestedTest = (lesson.onlineTests as Record<string, unknown>[])[0];
  assert.deepEqual(keys(nestedTest), ["documentId", "questions", "title"]);
  assert.ok(!("explanation" in (nestedTest.questions as Record<string, unknown>[])[0]));
  assert.deepEqual(projectForCaller("class", { documentId: "c", students: [me] }, TUTOR).students, [{ documentId: me.documentId, displayName: "Student One" }]);
});

test("learner profiles: the owner sees their details, the Tutor branch only safe fields, others nothing", () => {
  const profile = { documentId: "profile", idamboxUser: me, contactPhone: "0400", guardianEmail: "g@x", dateOfBirth: "2015-01-01", daySchoolLevel: "Y6", points: 3,
    enrolmentSource: "MANUAL", campus: { documentId: "campus", name: "City", code: "CITY" }, homeAddress: "1 St" };
  assert.ok("homeAddress" in projectForCaller("learner-profile", profile, STUDENT));
  assert.deepEqual(projectForCaller("learner-profile", profile, TUTOR), { documentId: "profile", daySchoolLevel: "Y6", points: 3, campus: { documentId: "campus", name: "City" },
    idamboxUser: { documentId: me.documentId, displayName: "Student One" } });
  assert.throws(() => projectForCaller("learner-profile", profile, { branches: ["student"], callerDocumentId: other.documentId }), /LMS_PROJECTION_DENIED/);
});

test("enrolment, event log, AI settings, exam tokens and unknown resources throw LMS_PROJECTION_DENIED", () => {
  for (const resource of [...LMS_PROJECTION_DENIED_RESOURCES, "idambox-user", "", "constructor"]) {
    assert.throws(() => projectForCaller(resource, { documentId: "x" }, STUDENT), (error: Error & { code?: string }) => error.code === "LMS_PROJECTION_DENIED", resource);
  }
  assert.throws(() => projectForCaller("class", null, STUDENT), /LMS_PROJECTION_DENIED/);
});

test("unknown fields on any record never reach the output", () => {
  const poison = { documentId: "x", injected: "secret", publishedAt: "p", createdBy: { id: 1 }, password: "p", __proto__: { inherited: true } };
  for (const resource of ["writing-submission", "writing-homework", "criterion", "online-test-question", "online-test-answer", "online-test-attempt", "online-test-passage",
    "online-test", "class", "module", "material", "class-recording", "homework-video", "announcement", "person", "question-set", "question-set-item", "question-attempt",
    "job", "file", "level", "subject", "subject-level", "academic-period", "strand", "knowledge-point", "campus"]) {
    const out = projectForCaller(resource, { ...poison }, TUTOR);
    assert.deepEqual(Object.keys(out), ["documentId"], resource);
  }
  const job = projectForCaller("job", { documentId: "j", status: "done", payload: { text: "secret" }, leaseOwner: "w", generation: 3, lastErrorCode: "E", dedupeKey: "d" }, TUTOR);
  assert.deepEqual(keys(job), ["documentId", "status"]);
});
