/* Ported by intent from the EdBright Portal source (apps/backend/src/admin/pages/offline-exam-import/review-state.ts); retargeted to the lms-* model (Phase 8, D-20). */
import type { RecognitionBatch, RecognitionPage, ReviewFlag } from "../../../lms/omr/types";
import type { RosterEntry, SheetQuestion } from "../../../lms/omr/target";

export const OPTION_LETTERS = ["A", "B", "C", "D", "E"] as const;

export type AssignmentState = { target: RecognitionBatch["target"]; questions: SheetQuestion[]; roster: RosterEntry[] };
export type SheetReview = {
  pageIndex: number; studentNumber: string; selections: Record<string, number[]>; idVerified: boolean; include: boolean;
  excludeReason: string; blankAnswersAcknowledged: boolean; acceptedFlagCodes: string[]; flags: ReviewFlag[];
};

const flagKey = (flag: Pick<ReviewFlag, "code" | "question">) => flag.question === undefined ? flag.code : `${flag.code}:${flag.question}`;

export function initialSheets(batch: RecognitionBatch): SheetReview[] {
  return batch.pages.map((page: RecognitionPage) => ({ pageIndex: page.pageIndex, studentNumber: page.review.studentNumber,
    selections: Object.fromEntries(Object.entries(page.review.selectedOptionIndices).map(([order, values]) => [order, [...values]])),
    idVerified: false, include: page.review.include, excludeReason: "", blankAnswersAcknowledged: false, acceptedFlagCodes: [], flags: page.reviewFlags }));
}

/** Toggle one option. A single-answer question keeps at most one mark; a multiple-answer question keeps a sorted set. */
export function toggleOption(sheet: SheetReview, question: SheetQuestion, option: number): SheetReview {
  const key = String(question.order), current = sheet.selections[key] ?? [];
  const next = current.includes(option) ? current.filter(value => value !== option)
    : question.questionType === "single" ? [option] : [...current, option].sort((a, b) => a - b);
  return { ...sheet, selections: { ...sheet.selections, [key]: next } };
}

export function acknowledge(sheet: SheetReview, flag: ReviewFlag, accepted: boolean): SheetReview {
  const key = flagKey(flag), rest = sheet.acceptedFlagCodes.filter(value => value !== key);
  return { ...sheet, acceptedFlagCodes: accepted ? [...rest, key] : rest };
}

export function isAcknowledged(sheet: SheetReview, flag: ReviewFlag): boolean { return sheet.acceptedFlagCodes.includes(flagKey(flag)); }

/**
 * What still stops a sheet before confirm, as plain sentences. This is guidance only: the server recomputes every
 * flag from current data and refuses the whole batch if any included sheet is blocked.
 */
export function sheetProblems(sheet: SheetReview, state: AssignmentState): string[] {
  if (!sheet.include) return sheet.excludeReason.trim() ? [] : ["Give a reason for excluding this sheet."];
  const problems: string[] = [];
  const student = state.roster.find(entry => entry.studentNumber !== null && entry.studentNumber === sheet.studentNumber);
  if (!/^\d{8}$/.test(sheet.studentNumber)) problems.push("Choose the Student whose sheet this is.");
  else if (!student) problems.push("This student number is not in the test's class.");
  else {
    if (student.attempt === "ONLINE") problems.push(`${student.displayName} already has an online attempt for this test.`);
    if (student.activeAssignment) problems.push(`${student.displayName} has an active online assignment. Revoke it in LMS test assignments first.`);
  }
  if (!sheet.idVerified) problems.push("Confirm you checked the Student against the paper sheet.");
  if (state.questions.every(question => (sheet.selections[String(question.order)] ?? []).length === 0) && !sheet.blankAnswersAcknowledged) {
    problems.push("Acknowledge that this sheet has no answers.");
  }
  for (const flag of sheet.flags) if (flag.severity === "red" && !isAcknowledged(sheet, flag)) problems.push(flag.message);
  return problems;
}

export function duplicateStudents(sheets: readonly SheetReview[]): Set<string> {
  const seen = new Set<string>(), duplicates = new Set<string>();
  for (const sheet of sheets) if (sheet.include && sheet.studentNumber) {
    if (seen.has(sheet.studentNumber)) duplicates.add(sheet.studentNumber);
    seen.add(sheet.studentNumber);
  }
  return duplicates;
}

export function confirmBody(batch: RecognitionBatch, examDate: string, sheets: readonly SheetReview[], questions: readonly SheetQuestion[]) {
  return { testDocumentId: batch.target.documentId, examDate, recognitionRunId: batch.recognitionRunId, recognitionRunProof: batch.recognitionRunProof,
    targetFingerprint: batch.targetFingerprint, sheets: sheets.map(sheet => ({ pageIndex: sheet.pageIndex, studentNumber: sheet.include ? sheet.studentNumber : "",
      selectedOptionIndices: Object.fromEntries(questions.map(question => [String(question.order), sheet.include ? sheet.selections[String(question.order)] ?? [] : []])),
      idVerified: sheet.include && sheet.idVerified, include: sheet.include, acceptedFlagCodes: sheet.acceptedFlagCodes,
      ...(sheet.include ? {} : { excludeReason: sheet.excludeReason.trim() }),
      ...(sheet.include && sheet.blankAnswersAcknowledged ? { blankAnswersAcknowledged: true } : {}) })) };
}

/** The server's message when there is one, never a raw stack or status line. */
export function requestFailure(error: unknown): string {
  const response = (error as { response?: { data?: { error?: { message?: unknown } } } })?.response;
  const message = response?.data?.error?.message;
  return typeof message === "string" && message ? message : "The request could not be completed. Try again.";
}

/** 08-REVIEW B-WR-06: the operator's own calendar date, not the UTC date. */
export function localCalendarDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
