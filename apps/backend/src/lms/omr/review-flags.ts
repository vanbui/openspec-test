/* Ported by intent from the EdBright Portal source (apps/backend/src/services/offline-exam-omr/review-flags.ts); retargeted to the lms-* model (Phase 8, D-20). */
import { reviewFlagSeverityForCode, type OfflineExamTarget, type ReviewFlag, type ReviewFlagCode, type VlmCandidate } from "./types";

function add(flags: ReviewFlag[], code: ReviewFlagCode, source: ReviewFlag["source"], message: string, question?: number): void {
  if (flags.some(flag => flag.code === code && flag.question === question)) return;
  flags.push({ code, severity: reviewFlagSeverityForCode(code), source, message, ...(question === undefined ? {} : { question }) });
}

/** Machine-review flags for one recognised page. These are signed into the run proof and must be acknowledged. */
export function deriveRecognitionFlags(candidate: VlmCandidate, target: OfflineExamTarget): ReviewFlag[] {
  const flags: ReviewFlag[] = [];
  const marks = candidate.answers.some(answer => answer.selectedOptionIndices.length > 0);
  if (!marks && candidate.studentNumber.every(digit => digit.digit === null)) {
    add(flags, "blank-page", "vlm", "The page has no readable Student ID or marks.");
    return flags;
  }
  if (candidate.studentNumber.length !== 8 || candidate.studentNumber.some(digit => digit.digit === null || digit.confidence < 0.5)) {
    add(flags, "invalid-id", "vlm", "The Student ID could not be read with confidence.");
  }
  const orders = new Set(target.questions.map(question => question.order));
  for (const answer of candidate.answers) {
    const question = target.questions.find(row => row.order === answer.question);
    if (!question || !orders.has(answer.question)) { add(flags, "answer-shape", "vlm", "A mark was read outside the test's questions."); continue; }
    if (answer.selectedOptionIndices.some(index => index >= question.options.length)) {
      add(flags, "answer-shape", "vlm", `Question ${answer.question} has a mark outside its options.`, answer.question);
    }
    if (question.questionType === "single" && answer.selectedOptionIndices.length > 1) {
      add(flags, "cv-multi", "vlm", `Question ${answer.question} has more than one mark.`, answer.question);
    } else if (answer.confidence < 0.6) {
      add(flags, "cv-faint", "vlm", `Question ${answer.question} was read with low confidence.`, answer.question);
    }
  }
  return flags;
}

export interface ServerReviewContext {
  target: OfflineExamTarget;
  studentResolved: boolean;
  studentInClass: boolean;
  duplicate: boolean;
  existingAttemptSource: "ONLINE" | "OMR" | null;
  activeAssignmentIds: readonly string[];
  idVerified: boolean;
  blankAnswersAcknowledged: boolean;
}

/** Recompute the trusted confirm flags from current data and the reviewer's values. Browser flags are never trusted. */
export function deriveConfirmFlags(input: { studentNumber: string; selectedOptionIndices: Record<string, number[]> }, context: ServerReviewContext): ReviewFlag[] {
  const flags: ReviewFlag[] = [];
  if (!/^\d{8}$/.test(input.studentNumber)) add(flags, "invalid-id", "server", "Student ID must be exactly eight digits.");
  else if (!context.studentResolved) add(flags, "unmatched-id", "server", "Student ID does not match exactly one Student.");
  else if (!context.studentInClass) add(flags, "outside-class", "server", "The Student is not enrolled in the test's class.");
  if (!context.idVerified) add(flags, "invalid-id", "review-policy", "Verify every included Student ID against the paper sheet.");
  if (context.duplicate) add(flags, "duplicate-student", "server", "The same Student is included on more than one sheet.");
  if (context.existingAttemptSource === "ONLINE") {
    add(flags, "r1-online-submission", "server", "The Student already has an online attempt for this test, so a paper result cannot replace it.");
  }
  // An active online-take assignment is a blocking conflict with no acknowledgement escape hatch (source #885).
  if (context.activeAssignmentIds.length) {
    add(flags, "q2-active-assignment", "server", "The Student has an active online assignment for this test. Revoke it in LMS test assignments first.");
  }
  const orders = Object.keys(input.selectedOptionIndices);
  const expected = context.target.questions.map(question => String(question.order));
  if (orders.length !== expected.length || expected.some(order => !orders.includes(order))) {
    add(flags, "answer-shape", "server", "Answers must cover each question of the test exactly once.");
  }
  for (const question of context.target.questions) {
    const selected = input.selectedOptionIndices[String(question.order)];
    if (!Array.isArray(selected) || selected.some(index => !Number.isInteger(index) || index < 0 || index >= question.options.length)) {
      add(flags, "answer-shape", "server", `Question ${question.order} has an option outside the test's options.`, question.order);
    }
  }
  const blank = context.target.questions.every(question => (input.selectedOptionIndices[String(question.order)] ?? []).length === 0);
  if (blank && !context.blankAnswersAcknowledged) add(flags, "blank-answers", "review-policy", "Acknowledge a sheet with no answers before including it.");
  return flags;
}
