import { assertOptions } from "../model/online-test";
import { LmsDomainError } from "../model/rules";
import { AuthoringValidationError } from "./errors";

export type QuestionOption = { isCorrect?: boolean | number | null };

/**
 * The model's option rule (src/lms/model/online-test.ts) on the authoring input's answer type, so the admin endpoint and
 * the Document Service rule cannot drift. Messages keep the authoring wording. No-op when options is not an array.
 */
export function validateQuestionContent(questionType: string, options: QuestionOption[]): void {
  if (!Array.isArray(options)) return;
  const answerMode = questionType === "multiple" ? "MULTIPLE" : "SINGLE";
  const normalized = options.map(option => ({ ...option, isCorrect: option?.isCorrect === true || option?.isCorrect === 1 }));
  try {
    assertOptions(answerMode, normalized);
  } catch (error) {
    if (!(error instanceof LmsDomainError)) throw error;
    throw new AuthoringValidationError(answerMode === "MULTIPLE"
      ? "A multiple-choice question must have at least one correct option."
      : "A single-choice question must have exactly one correct option.");
  }
}
