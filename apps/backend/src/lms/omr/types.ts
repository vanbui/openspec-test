/* Ported by intent from the EdBright Portal source (apps/backend/src/services/offline-exam-omr/types.ts); retargeted to the lms-* model (Phase 8, D-20). */
export type OmrOptionIndex = 0 | 1 | 2 | 3 | 4;

export type ReviewFlagCode =
  | 'id-disagreement'
  | 'answer-disagreement'
  | 'cv-multi'
  | 'cv-faint'
  | 'cv-low-margin'
  | 'blank-page'
  | 'blank-answers'
  | 'invalid-id'
  | 'unmatched-id'
  | 'outside-class'
  | 'duplicate-student'
  | 'answer-shape'
  | 'r1-online-submission'
  | 'q2-active-assignment'
  | 'recognition-failed'
  | 'unsupported-template';

export type ReviewFlagSeverity = 'red' | 'amber';

/**
 * The machine-readable flag code is the authority for blocking behaviour.
 * Keep this record total so adding a new code requires an explicit policy
 * decision before the TypeScript build can pass.
 */
export const REVIEW_FLAG_SEVERITY_BY_CODE = {
  'id-disagreement': 'red',
  'answer-disagreement': 'red',
  'cv-multi': 'red',
  'cv-faint': 'amber',
  'cv-low-margin': 'amber',
  'blank-page': 'red',
  'blank-answers': 'red',
  'invalid-id': 'red',
  'unmatched-id': 'red',
  'outside-class': 'red',
  'duplicate-student': 'red',
  'answer-shape': 'red',
  'r1-online-submission': 'red',
  'q2-active-assignment': 'red',
  'recognition-failed': 'red',
  'unsupported-template': 'red',
} as const satisfies Record<ReviewFlagCode, ReviewFlagSeverity>;

export function reviewFlagSeverityForCode(code: ReviewFlagCode): ReviewFlagSeverity {
  return REVIEW_FLAG_SEVERITY_BY_CODE[code];
}

export function isBlockingReviewFlagCode(code: ReviewFlagCode): boolean {
  return reviewFlagSeverityForCode(code) === 'red';
}

export interface ReviewFlag {
  code: ReviewFlagCode;
  severity: ReviewFlagSeverity;
  source: 'vlm' | 'cv' | 'server' | 'review-policy';
  message: string;
  detail?: string;
  /** Question order for a cell-scoped answer flag; absent means page-wide. */
  question?: number;
}

export function isBlockingReviewFlag(flag: Pick<ReviewFlag, 'code'>): boolean {
  return isBlockingReviewFlagCode(flag.code);
}

/** Canonical signed/UI acknowledgement identity for one machine-review flag. */
export function reviewFlagKey(flag: Pick<ReviewFlag, 'code' | 'question'>): string {
  return flag.question === undefined ? flag.code : `${flag.code}:${flag.question}`;
}

/** Four cell-scoped answer triggers across all 60 questions, plus page flags. */
export const MAX_REVIEW_FLAG_KEYS_PER_PAGE = 256;
/** Maximum serialized size of the cross-instance recognition proof. */
export const MAX_RECOGNITION_RUN_PROOF_LENGTH = 32_768;

export interface VlmDigit {
  digit: number | null;
  confidence: number;
}

export interface VlmAnswer {
  question: number;
  selectedOptionIndices: OmrOptionIndex[];
  confidence: number;
}

export interface VlmCandidate {
  studentNumber: VlmDigit[];
  answers: VlmAnswer[];
  model: string;
}

export interface CvCell {
  selectedOptionIndices: OmrOptionIndex[];
  rawFills: number[];
  correctedFills: number[];
  topFill: number;
  runnerUpFill: number;
  margin: number;
  blank: boolean;
  faint: boolean;
  multi: boolean;
}

export interface CvCandidate {
  studentNumber: Array<{ digit: number | null; fill: number; margin: number; blank: boolean }>;
  answers: CvCell[];
  templateScale: number;
  templateValid: boolean;
}

export interface RecognitionPage {
  pageIndex: number;
  vlm: VlmCandidate | null;
  cv: CvCandidate | null;
  reviewFlags: ReviewFlag[];
  activeAssignmentDocumentIds?: string[];
  assignmentAcknowledgements?: string[];
  review: {
    studentNumber: string;
    selectedOptionIndices: Record<string, OmrOptionIndex[]>;
    include: boolean;
    idVerified: boolean;
  };
}

export interface OfflineExamTargetQuestion {
  id: number;
  documentId: string;
  order: number;
  questionType: 'single' | 'multiple';
  points: number;
  options: Array<{ text?: string | null; isCorrect: boolean }>;
  knowledgePoints?: Array<{ id: number }>;
}

export interface OfflineExamTarget {
  id: number;
  documentId: string;
  title: string;
  deliveryMode: 'online' | 'offline';
  type: 'module' | 'entrance';
  answerKeyConfirmedAt?: string | null;
  module: {
    id: number;
    documentId: string;
    title?: string;
    class: { id: number; documentId?: string; className?: string };
  };
  questions: OfflineExamTargetQuestion[];
  fingerprint: string;
}

export interface TargetSummary {
  documentId: string;
  title: string;
  classLabel: string;
  questionCount: number;
  existingSubmissionCount: number;
}

export interface RecognitionBatch {
  recognitionRunId: string;
  recognitionRunProof: string;
  target: TargetSummary;
  pageCount: number;
  vlmConcurrency: number;
  pages: RecognitionPage[];
  targetFingerprint: string;
}

export interface RecognitionStartedEvent {
  type: 'started';
  pageCount: number;
  vlmConcurrency: number;
  recognitionRunId: string;
}

export interface RecognitionPageEvent {
  type: 'page';
  page: RecognitionPage;
  completed: number;
  total: number;
}

export interface RecognitionCompleteEvent {
  type: 'complete';
  batch: RecognitionBatch;
}

export interface RecognitionFatalEvent {
  type: 'fatal';
  code: string;
  message: string;
}

export type RecognitionEvent =
  | RecognitionStartedEvent
  | RecognitionPageEvent
  | RecognitionCompleteEvent
  | RecognitionFatalEvent;

export interface ConfirmSheetInput {
  pageIndex: number;
  studentNumber: string;
  selectedOptionIndices: Record<string, number[]>;
  idVerified: boolean;
  include: boolean;
  acceptedFlagCodes: string[];
  excludeReason?: string;
  assignmentAcknowledgements?: string[];
  blankAnswersAcknowledged?: boolean;
}

export interface ConfirmRequest {
  testDocumentId: string;
  examDate: string;
  sheets: ConfirmSheetInput[];
  targetFingerprint: string;
  recognitionRunId: string;
  recognitionRunProof: string;
}

export interface ConfirmResult {
  submittedCount: number;
  correctedExistingOmrCount: number;
  excludedPages: number[];
  submissionDocumentIds?: string[];
}

export interface RasterPage {
  pageIndex: number;
  width: number;
  height: number;
  canvas: unknown;
  idPng: Buffer;
  answersPng: Buffer;
  release(): void;
}

export interface PdfSource {
  pageCount: number;
  renderPage(pageIndex: number): Promise<RasterPage>;
  destroy(): Promise<void>;
}

export interface VlmRecognizer {
  recognize(page: RasterPage, signal?: AbortSignal): Promise<VlmCandidate>;
}

export interface CvRecognizer {
  recognize(page: RasterPage, signal?: AbortSignal): Promise<CvCandidate> | CvCandidate;
}

export class OmrError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = 'OmrError';
    this.code = code;
    this.status = status;
    Object.setPrototypeOf(this, OmrError.prototype);
  }
}
