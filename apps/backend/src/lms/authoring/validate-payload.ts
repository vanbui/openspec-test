/* Ported by intent from the EdBright Portal source (apps/backend/src/api/online-test-authoring/validate-payload.ts); retargeted to the lms-* model (Phase 8, D-20). */
/**
 * Pure structural validation for the Online Test composite authoring CREATE
 * payload (issue #360).
 *
 * Side-effect-free: no Strapi runtime, no DB access. Validates the request
 * shape before any persistence is attempted and aggregates every problem into
 * a single ValidationError so the client sees all issues at once.
 *
 * Per-question answer correctness (single ⇒ exactly one correct option;
 * multiple ⇒ at least one) is NOT reimplemented here — it is delegated to the
 * single source of truth, `validateQuestionContent`, so the authoring endpoint
 * and the content-type middleware can never drift.
 */


import { DURATION_INVARIANT_MESSAGE, isValidDurationSeconds } from './duration';
import { validateQuestionContent } from './question-content';
import { parseAuthoringTarget } from './target';
import type { AuthoringDeliveryMode, AuthoringTestInput } from './types';

import { AuthoringValidationError as ValidationError } from './errors';

/** Server-authoritative offline-exam limits (#882). Keep these named exports
 * available to the import path and focused boundary tests. */
export const MAX_OFFLINE_QUESTIONS = 60;
export const MAX_OFFLINE_OPTIONS = 5;

type RecordLike = Record<string, unknown>;

function isRecord(value: unknown): value is RecordLike {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Missing legacy deliveryMode is the online default; every other value is explicit. */
export function normalizeDeliveryMode(value: unknown): AuthoringDeliveryMode {
  if (value === undefined) {
    return 'online';
  }
  if (value === 'online' || value === 'offline') {
    return value;
  }
  throw new ValidationError('Invalid deliveryMode: expected "online" or "offline".');
}

function isNonEmptyString(value: unknown): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

function isInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

function isNumberArray(value: unknown): boolean {
  return Array.isArray(value) && value.every((item) => typeof item === 'number' && Number.isFinite(item));
}

function isStringArray(value: unknown): boolean {
  return Array.isArray(value) && value.every((item) => typeof item === 'string' && item.trim().length > 0);
}

/**
 * Collect structural problems for a single question into `problems`, prefixing
 * each with `label` so the offending question is identifiable in the aggregate
 * error message. Answer-correctness is delegated to `validateQuestionContent`.
 */
function collectQuestionProblems(question: unknown, label: string, problems: string[]): void {
  if (!isRecord(question)) {
    problems.push(`${label}: question must be an object.`);
    return;
  }

  const questionType = question.questionType;
  if (questionType !== 'single' && questionType !== 'multiple') {
    problems.push(`${label}: questionType must be 'single' or 'multiple'.`);
  }

  if (typeof question.body !== 'string' || question.body.trim().length === 0) {
    problems.push(`${label}: body must be a non-empty string.`);
  }

  if (!isInteger(question.order)) {
    problems.push(`${label}: order must be an integer.`);
  }

  if (!isInteger(question.points) || question.points < 0) {
    problems.push(`${label}: points must be an integer greater than or equal to 0.`);
  }

  if (
    question.difficulty !== undefined &&
    (!isInteger(question.difficulty) || question.difficulty < 1 || question.difficulty > 5)
  ) {
    problems.push(`${label}: difficulty must be an integer between 1 and 5.`);
  }

  if (question.imageIds !== undefined && !isNumberArray(question.imageIds)) {
    problems.push(`${label}: imageIds must be an array of numbers.`);
  }

  if (question.knowledgePointDocumentIds !== undefined && !isStringArray(question.knowledgePointDocumentIds)) {
    problems.push(`${label}: knowledgePointDocumentIds must be an array of strings.`);
  }

  if (!Array.isArray(question.options) || question.options.length < 2) {
    problems.push(`${label}: must have at least two options.`);
  } else {
    // Aggregate at most one message of each kind per question (not one per
    // offending option), so N empty options don't produce N identical strings.
    let anyMissingContent = false;
    let anyBadImageId = false;
    for (const option of question.options) {
      const optionRecord = isRecord(option) ? option : null;
      const imageId: unknown = optionRecord?.imageId;
      const hasText = typeof optionRecord?.text === 'string' && optionRecord.text.trim().length > 0;
      const hasImage = typeof imageId === 'number' && Number.isInteger(imageId) && imageId > 0;
      if (!(hasText || hasImage)) {
        anyMissingContent = true;
      }
      if (imageId !== undefined && imageId !== null && (typeof imageId !== 'number' || !Number.isFinite(imageId))) {
        anyBadImageId = true;
      }
    }
    if (anyMissingContent) {
      problems.push(`${label}: every option must have text or an image.`);
    }
    if (anyBadImageId) {
      problems.push(`${label}: option imageId must be a number or null.`);
    }
  }

  // Delegate answer-correctness to the shared validator; capture its message
  // instead of letting it throw so problems can be aggregated.
  if ((questionType === 'single' || questionType === 'multiple') && Array.isArray(question.options)) {
    try {
      validateQuestionContent(questionType, question.options as { isCorrect?: boolean | number | null }[]);
    } catch (error) {
      problems.push(`${label}: ${(error as Error).message}`);
    }
  }
}

interface OfflineConstraintInput {
  deliveryMode?: unknown;
  type?: unknown;
  moduleDocumentId?: unknown;
  subjectLevelDocumentId?: unknown;
  questions?: unknown;
  passages?: unknown;
}

interface OfflineValidationOptions {
  /** Import callers need container/option shape checks before enrichment. */
  checkMalformedContainers?: boolean;
  /** The complete save validator checks this separately with its generic rule. */
  requireQuestion?: boolean;
}

/**
 * Collect only the offline-specific constraints. This is intentionally
 * separate from the complete save validator so DOCX import can reject an
 * oversized/malformed MCQ tree before enrichment side effects while save-time
 * validation remains authoritative (D5).
 */
function collectOfflineProblems(
  input: OfflineConstraintInput,
  problems: string[],
  options: OfflineValidationOptions = {},
): void {
  let deliveryMode: AuthoringDeliveryMode;
  try {
    deliveryMode = normalizeDeliveryMode(input.deliveryMode);
  } catch (error) {
    problems.push((error as Error).message);
    return;
  }

  if (deliveryMode !== 'offline') {
    return;
  }

  const type = input.type === undefined ? 'module' : input.type;
  if (type !== 'module') {
    problems.push('Offline tests must be module tests.');
  }
  if (!isNonEmptyString(input.moduleDocumentId)) {
    problems.push('Offline tests require a moduleDocumentId.');
  }
  const hasSubjectLevelTarget =
    input.subjectLevelDocumentId !== undefined &&
    input.subjectLevelDocumentId !== null &&
    (typeof input.subjectLevelDocumentId !== 'string' || input.subjectLevelDocumentId.trim().length > 0);
  if (hasSubjectLevelTarget) {
    problems.push('Offline tests must not have a subject-level target.');
  }

  const rawQuestions = input.questions;
  const rawPassages = input.passages;
  if (options.checkMalformedContainers) {
    if (rawQuestions !== undefined && !Array.isArray(rawQuestions)) {
      problems.push('questions must be an array when present.');
    }
    if (rawPassages !== undefined && !Array.isArray(rawPassages)) {
      problems.push('passages must be an array when present.');
    }
  }
  const standalone = Array.isArray(rawQuestions) ? rawQuestions : [];
  const passages = Array.isArray(rawPassages) ? rawPassages : [];
  const entries: { question: unknown; label: string }[] = [];

  standalone.forEach((question, index) => {
    entries.push({ question, label: `standalone question ${index + 1}` });
  });
  passages.forEach((passage, passageIndex) => {
    if (!isRecord(passage)) {
      if (options.checkMalformedContainers) {
        problems.push(`passage ${passageIndex + 1}: passage must be an object.`);
      }
      return;
    }
    if (options.checkMalformedContainers && passage.questions !== undefined && !Array.isArray(passage.questions)) {
      problems.push(`passage ${passageIndex + 1}: questions must be an array when present.`);
    }
    const questions = Array.isArray(passage.questions) ? passage.questions : [];
    questions.forEach((question, questionIndex) => {
      entries.push({ question, label: `passage ${passageIndex + 1} question ${questionIndex + 1}` });
    });
  });

  if (options.requireQuestion && entries.length < 1) {
    problems.push('Offline tests must contain at least one question.');
  }

  if (entries.length > MAX_OFFLINE_QUESTIONS) {
    problems.push(`Offline tests support at most ${MAX_OFFLINE_QUESTIONS} questions.`);
  }

  const orders: number[] = [];
  let allOrdersValid = true;
  for (const { question, label } of entries) {
    if (!isRecord(question)) {
      problems.push(`${label}: question must be an object.`);
      allOrdersValid = false;
      continue;
    }
    if (question.questionType !== 'single' && question.questionType !== 'multiple') {
      problems.push(`${label}: offline questions must use questionType 'single' or 'multiple'.`);
    }
    if (!isInteger(question.order)) {
      problems.push(`${label}: offline question order must be an integer.`);
      allOrdersValid = false;
    } else {
      orders.push(question.order);
    }
    if (!Array.isArray(question.options) || question.options.length < 2) {
      problems.push(`${label}: offline questions must have between 2 and ${MAX_OFFLINE_OPTIONS} options.`);
    } else if (question.options.length > MAX_OFFLINE_OPTIONS) {
      problems.push(`${label}: offline questions may have at most ${MAX_OFFLINE_OPTIONS} options.`);
    } else if (options.checkMalformedContainers) {
      for (const option of question.options) {
        if (!isRecord(option)) {
          problems.push(`${label}: offline options must be objects.`);
          break;
        }
      }
    }
  }

  if (entries.length > 0 && allOrdersValid) {
    const expected = new Set(Array.from({ length: entries.length }, (_, index) => index + 1));
    const actual = new Set(orders);
    if (
      orders.length !== entries.length ||
      actual.size !== entries.length ||
      [...expected].some((n) => !actual.has(n))
    ) {
      problems.push(`Offline question order must contain every number from 1 to ${entries.length} exactly once.`);
    }
  }
}

/** Validate the offline-specific subset of a draft without any persistence. */
export function validateOfflineConstraints(input: OfflineConstraintInput): void {
  const problems: string[] = [];
  collectOfflineProblems(input, problems, { checkMalformedContainers: true, requireQuestion: true });
  if (problems.length > 0) {
    throw new ValidationError(`Invalid offline test payload: ${problems.join(' ')}`);
  }
}

/**
 * Validate the optional time-window dates (issue #398). All three are optional;
 * a null/absent value imposes no constraint. A present-but-unparseable value is
 * itself a problem. The only ordering rules: `startDate` must be on or before
 * `endDate` and on or before `dueDate` — each pair compared ONLY when both are
 * present and valid. `dueDate` vs `endDate` may be in any order (different
 * semantics). Throws a single aggregated ValidationError when any rule fails.
 */
export function validateDateWindow(input: {
  startDate?: string | null;
  endDate?: string | null;
  dueDate?: string | null;
}): void {
  const problems: string[] = [];

  const parse = (value: string | null | undefined, label: string): number | undefined => {
    if (value === null || value === undefined) {
      return undefined;
    }
    const time = new Date(value).getTime();
    if (Number.isNaN(time)) {
      problems.push(`${label} is not a valid date.`);
      return undefined;
    }
    return time;
  };

  const start = parse(input.startDate, 'startDate');
  const end = parse(input.endDate, 'endDate');
  const due = parse(input.dueDate, 'dueDate');

  if (start !== undefined && end !== undefined && start > end) {
    problems.push('startDate must be on or before endDate.');
  }
  if (start !== undefined && due !== undefined && start > due) {
    problems.push('startDate must be on or before dueDate.');
  }

  if (problems.length > 0) {
    throw new ValidationError(`Invalid date window: ${problems.join(' ')}`);
  }
}

/**
 * Validate the composite authoring CREATE payload. Throws a ValidationError
 * listing every structural problem found; returns void when the payload is
 * valid.
 */
export function validateAuthoringPayload(input: AuthoringTestInput): void {
  const problems: string[] = [];
  const rawInput: RecordLike = isRecord(input) ? input : {};

  if (!isNonEmptyString(rawInput.title)) {
    problems.push('title must be a non-empty string.');
  }

  let deliveryMode: AuthoringDeliveryMode | undefined;
  try {
    deliveryMode = normalizeDeliveryMode(rawInput.deliveryMode);
  } catch (error) {
    problems.push((error as Error).message);
  }

  // The discriminated authoring target (#857, S5): missing type = module for
  // legacy callers; an explicit invalid type, both targets, neither target, or
  // a non-blank irrelevant target is aggregated with the other problems.
  try {
    parseAuthoringTarget({
      type: rawInput.type,
      moduleDocumentId: rawInput.moduleDocumentId,
      subjectLevelDocumentId: rawInput.subjectLevelDocumentId,
    });
  } catch (error) {
    problems.push((error as Error).message);
  }

  if (!isValidDurationSeconds(rawInput.durationSeconds as number | null)) {
    problems.push(DURATION_INVARIANT_MESSAGE);
  }

  // Delegate the time-window rules to the shared validator; capture its message
  // so the date-window problem is aggregated with the structural ones rather
  // than thrown in isolation.
  //
  // NOTE (#857, S5): the date-window validator runs on the RAW input here. An
  // entrance target's dates are canonicalized to null by the controller after
  // this validation, so entrance schedules never create a time-window path —
  // but a malformed entrance date still surfaces as a problem rather than
  // being silently swallowed.
  try {
    validateDateWindow({
      startDate: rawInput.startDate as string | null | undefined,
      endDate: rawInput.endDate as string | null | undefined,
      dueDate: rawInput.dueDate as string | null | undefined,
    });
  } catch (error) {
    problems.push((error as Error).message);
  }

  // Reject a present-but-malformed collection instead of silently coercing it to
  // [] — otherwise a direct caller could send a non-array and get a partial
  // create with its intended questions/passages silently dropped.
  const rawQuestions: unknown = rawInput.questions;
  const rawPassages: unknown = rawInput.passages;
  if (rawQuestions !== undefined && !Array.isArray(rawQuestions)) {
    problems.push('questions must be an array when present.');
  }
  if (rawPassages !== undefined && !Array.isArray(rawPassages)) {
    problems.push('passages must be an array when present.');
  }
  const standalone: unknown[] = Array.isArray(rawQuestions) ? rawQuestions : [];
  const passages: unknown[] = Array.isArray(rawPassages) ? rawPassages : [];

  let totalQuestions = standalone.length;
  for (const passage of passages) {
    totalQuestions += isRecord(passage) && Array.isArray(passage.questions) ? passage.questions.length : 0;
  }

  if (totalQuestions < 1) {
    problems.push('a test must have at least one question.');
  }

  standalone.forEach((question, index) => {
    collectQuestionProblems(question, `standalone question ${index + 1}`, problems);
  });

  passages.forEach((passage, passageIndex) => {
    const passageLabel = `passage ${passageIndex + 1}`;
    const passageRecord = isRecord(passage) ? passage : {};
    if (!isRecord(passage)) {
      problems.push(`${passageLabel}: passage must be an object.`);
    }
    if (typeof passageRecord.body !== 'string') {
      problems.push(`${passageLabel}: body must be a string.`);
    }
    if (passageRecord.imageIds !== undefined && !isNumberArray(passageRecord.imageIds)) {
      problems.push(`${passageLabel}: imageIds must be an array of numbers.`);
    }
    const rawPassageQuestions: unknown = passageRecord.questions;
    if (rawPassageQuestions !== undefined && !Array.isArray(rawPassageQuestions)) {
      problems.push(`${passageLabel}: questions must be an array when present.`);
    }
    const questions: unknown[] = Array.isArray(rawPassageQuestions) ? rawPassageQuestions : [];
    questions.forEach((question, questionIndex) => {
      collectQuestionProblems(question, `${passageLabel} question ${questionIndex + 1}`, problems);
    });
  });

  if (deliveryMode !== undefined) {
    collectOfflineProblems({ ...rawInput, deliveryMode }, problems);
  }

  if (problems.length > 0) {
    throw new ValidationError(`Invalid authoring payload: ${problems.join(' ')}`);
  }
}

/**
 * Assert that every linked knowledge-point documentId is within the allowed
 * set (e.g. the KPs the authoring tutor is permitted to attach). Throws a
 * ValidationError naming the offending id(s); a no-op when no links are out of
 * scope (including an empty link list).
 */
export function assertKpScope(linkedKpDocumentIds: string[], allowedKpDocumentIds: Set<string>): void {
  const outOfScope = linkedKpDocumentIds.filter((id) => !allowedKpDocumentIds.has(id));

  if (outOfScope.length > 0) {
    throw new ValidationError(`Knowledge point(s) not in allowed scope: ${outOfScope.join(', ')}.`);
  }
}
