/* Ported by intent from the EdBright Portal source (apps/backend/src/api/offline-exam-import/contract.ts); retargeted to the lms-* model (Phase 8, D-20). */
import {
  MAX_RECOGNITION_RUN_PROOF_LENGTH,
  MAX_REVIEW_FLAG_KEYS_PER_PAGE,
  OmrError,
  type ConfirmRequest,
  type ConfirmSheetInput,
} from './types';

const ROOT_KEYS = [
  'examDate',
  'recognitionRunId',
  'recognitionRunProof',
  'sheets',
  'targetFingerprint',
  'testDocumentId',
] as const;
const SHEET_KEYS = [
  'assignmentAcknowledgements',
  'acceptedFlagCodes',
  'blankAnswersAcknowledged',
  'excludeReason',
  'idVerified',
  'include',
  'pageIndex',
  'selectedOptionIndices',
  'studentNumber',
] as const;

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function exactKeys(value: Record<string, unknown>, allowed: readonly string[], required: readonly string[]): boolean {
  const actual = Object.keys(value).sort();
  const permitted = [...allowed].sort();
  if (actual.some((key) => !permitted.includes(key))) return false;
  return required.every((key) => Object.prototype.hasOwnProperty.call(value, key));
}

function invalid(message: string): never {
  throw new OmrError('request-shape', message, 400);
}

function positiveInteger(value: unknown, label: string): number {
  if (!Number.isInteger(value) || (value as number) < 0) invalid(`${label} must be a non-negative integer.`);
  return value as number;
}

function parseSelections(value: unknown): Record<string, number[]> {
  const selections = record(value);
  if (!selections) invalid('selectedOptionIndices must be an object keyed by question order.');
  const keys = Object.keys(selections);
  if (keys.length > 60 || keys.some((key) => !/^\d{1,2}$/.test(key) || Number(key) < 1 || Number(key) > 60)) {
    invalid('selectedOptionIndices contains an invalid question order.');
  }
  const result: Record<string, number[]> = {};
  for (const key of keys) {
    const values = selections[key];
    if (
      !Array.isArray(values) ||
      values.length > 5 ||
      values.some((index) => !Number.isInteger(index) || index < 0 || index > 4)
    ) {
      invalid(`selectedOptionIndices for question ${key} must contain zero to five option indices.`);
    }
    if (new Set(values).size !== values.length)
      invalid(`selectedOptionIndices for question ${key} contains duplicates.`);
    result[key] = [...values] as number[];
  }
  return result;
}

function parseSheet(value: unknown): ConfirmSheetInput {
  const input = record(value);
  if (
    !input ||
    !exactKeys(input, SHEET_KEYS, ['pageIndex', 'studentNumber', 'selectedOptionIndices', 'idVerified', 'include'])
  ) {
    invalid('Each sheet contains an unsupported or missing field.');
  }
  const pageIndex = positiveInteger(input.pageIndex, 'pageIndex');
  if (typeof input.studentNumber !== 'string' || input.studentNumber.length > 32)
    invalid('studentNumber must be a string.');
  if (typeof input.idVerified !== 'boolean' || typeof input.include !== 'boolean')
    invalid('idVerified and include must be booleans.');
  if (
    !Array.isArray(input.acceptedFlagCodes) ||
    input.acceptedFlagCodes.length > MAX_REVIEW_FLAG_KEYS_PER_PAGE ||
    input.acceptedFlagCodes.some((code) => typeof code !== 'string' || code.length === 0 || code.length > 80)
  ) {
    invalid('acceptedFlagCodes must contain only non-empty flag identities.');
  }
  if (input.excludeReason !== undefined && typeof input.excludeReason !== 'string')
    invalid('excludeReason must be a string.');
  if (input.blankAnswersAcknowledged !== undefined && typeof input.blankAnswersAcknowledged !== 'boolean') {
    invalid('blankAnswersAcknowledged must be a boolean.');
  }
  let assignmentAcknowledgements: string[] | undefined;
  if (input.assignmentAcknowledgements !== undefined) {
    if (
      !Array.isArray(input.assignmentAcknowledgements) ||
      input.assignmentAcknowledgements.length > 20 ||
      input.assignmentAcknowledgements.some((id) => typeof id !== 'string' || id.length === 0 || id.length > 200)
    ) {
      invalid('assignmentAcknowledgements must contain only non-empty document IDs.');
    }
    assignmentAcknowledgements = [...input.assignmentAcknowledgements] as string[];
  }
  return {
    pageIndex,
    studentNumber: input.studentNumber,
    selectedOptionIndices: parseSelections(input.selectedOptionIndices),
    idVerified: input.idVerified,
    include: input.include,
    acceptedFlagCodes: [...input.acceptedFlagCodes] as string[],
    ...(input.excludeReason === undefined ? {} : { excludeReason: input.excludeReason as string }),
    ...(assignmentAcknowledgements === undefined ? {} : { assignmentAcknowledgements }),
    ...(input.blankAnswersAcknowledged === undefined
      ? {}
      : { blankAnswersAcknowledged: input.blankAnswersAcknowledged as boolean }),
  };
}

/** Parse the multipart text field used before PDF decoding. */
export function parseRecognizeBody(value: unknown): { testDocumentId: string } {
  const input = record(value);
  if (
    !input ||
    !Object.prototype.hasOwnProperty.call(input, 'testDocumentId') ||
    typeof input.testDocumentId !== 'string'
  ) {
    invalid('testDocumentId is required.');
  }
  const testDocumentId = input.testDocumentId.trim();
  if (testDocumentId === '' || testDocumentId.length > 200) invalid('testDocumentId is required.');
  return { testDocumentId };
}

/**
 * Closed confirm boundary. In particular, score/correctness, machine flag
 * details, provenance, and any student document identity are intentionally not
 * in this grammar. `acceptedFlagCodes` contains only acknowledgements of flag
 * identities (a page-wide code or a question-scoped `code:question` key) held
 * by the server-side signed recognition proof; it is not a caller-supplied
 * result.
 */
export function parseConfirmBody(value: unknown): ConfirmRequest {
  const input = record(value);
  if (
    !input ||
    !exactKeys(input, ROOT_KEYS, [
      'testDocumentId',
      'examDate',
      'recognitionRunId',
      'recognitionRunProof',
      'sheets',
      'targetFingerprint',
    ])
  ) {
    invalid('The confirm body contains an unsupported or missing field.');
  }
  if (typeof input.testDocumentId !== 'string' || input.testDocumentId.trim() === '')
    invalid('testDocumentId is required.');
  if (typeof input.examDate !== 'string') invalid('examDate is required.');
  if (
    typeof input.recognitionRunId !== 'string' ||
    input.recognitionRunId.trim() === '' ||
    input.recognitionRunId.length > 200
  ) {
    invalid('recognitionRunId is required.');
  }
  if (
    typeof input.recognitionRunProof !== 'string' ||
    input.recognitionRunProof.trim() === '' ||
    input.recognitionRunProof.length > MAX_RECOGNITION_RUN_PROOF_LENGTH
  ) {
    invalid('recognitionRunProof is required.');
  }
  if (
    typeof input.targetFingerprint !== 'string' ||
    input.targetFingerprint.trim() === '' ||
    input.targetFingerprint.length > 200
  ) {
    invalid('targetFingerprint is required.');
  }
  if (!Array.isArray(input.sheets) || input.sheets.length === 0 || input.sheets.length > 10)
    invalid('sheets must contain one to ten sheets.');
  const sheets = input.sheets.map(parseSheet);
  if (
    input.targetFingerprint !== undefined &&
    (typeof input.targetFingerprint !== 'string' || input.targetFingerprint.length > 200)
  ) {
    invalid('targetFingerprint must be a string.');
  }
  return {
    testDocumentId: input.testDocumentId,
    examDate: input.examDate,
    recognitionRunId: input.recognitionRunId as string,
    sheets,
    targetFingerprint: input.targetFingerprint as string,
    recognitionRunProof: input.recognitionRunProof as string,
  };
}

export function sseFrame(event: { type: string }): string {
  return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}
