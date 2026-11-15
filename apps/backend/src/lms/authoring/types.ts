/* Ported by intent from the EdBright Portal source (apps/backend/src/api/online-test-authoring/types.ts); retargeted to the lms-* model (Phase 8, D-20). */
/**
 * Request payload types for the Online Test composite authoring CREATE
 * endpoint (issue #360).
 *
 * These describe the shape a client sends to create a whole test in one
 * transactional call: a test with standalone questions and/or passages, each
 * passage carrying its own questions, each question carrying its options.
 *
 * Pure type declarations — no runtime, no Strapi, no DB.
 */

export interface AuthoringOptionInput {
  text: string;
  isCorrect: boolean;
  imageId: number | null;
}

export interface AuthoringQuestionInput {
  /**
   * Present only on the EDIT flow (issue #361): identifies an existing question
   * to update. The CREATE flow ignores it and always inserts a new row.
   */
  documentId?: string;
  questionType: 'single' | 'multiple';
  body: string;
  explanation?: string;
  points: number;
  difficulty?: number;
  order: number;
  imageIds: number[];
  knowledgePointDocumentIds: string[];
  options: AuthoringOptionInput[];
}

export interface AuthoringPassageInput {
  /**
   * Present only on the EDIT flow (issue #361): identifies an existing passage
   * to update. The CREATE flow ignores it and always inserts a new row.
   */
  documentId?: string;
  body: string;
  imageIds: number[];
  questions: AuthoringQuestionInput[];
}

export type AuthoringTestType = 'module' | 'entrance';
export type AuthoringDeliveryMode = 'online' | 'offline';

export interface AuthoringTestInput {
  title: string;
  /**
   * Seconds; `null` = untimed (no time limit). Positive multiples of 60 only
   * (see `onlinetest/content-types/onlinetest/validate-duration.ts`, #669/#670).
   */
  durationSeconds: number | null;
  /** Missing legacy values normalize to `online`; offline is module-only. */
  deliveryMode?: AuthoringDeliveryMode;
  /**
   * The discriminated authoring target (#857, S5). `type` defaults to `module`
   * for legacy callers when omitted; an explicit value outside `module |
   * entrance` is rejected. A module test carries ONLY `moduleDocumentId`; an
   * entrance test carries ONLY `subjectLevelDocumentId` — never both, never
   * neither (see `target.ts` for the truth table).
   */
  type?: AuthoringTestType;
  moduleDocumentId?: string | null;
  subjectLevelDocumentId?: string | null;
  /**
   * Time-window metadata (issue #398): all optional/nullable. `startDate` must
   * be on or before both `endDate` and `dueDate` when present; `dueDate` vs
   * `endDate` may be in any order. Editable even on a test with submissions.
   */
  startDate?: string | null;
  endDate?: string | null;
  dueDate?: string | null;
  passages: AuthoringPassageInput[];
  /** Standalone questions not attached to any passage. */
  questions: AuthoringQuestionInput[];
}

/**
 * Response types for the read-only EDIT load endpoints (issue #361): a list of
 * tests and the full single-test fetch an admin page hydrates for editing.
 *
 * These mirror the AUTHORING input shape so a loaded test can be edited and
 * re-submitted with the same field names — plus `documentId`s (to target
 * existing rows) and a `hasSubmissions` flag (so the UI can warn before edits).
 *
 * Pure type declarations — no runtime, no Strapi, no DB.
 */

export interface LoadedOptionOutput {
  text: string;
  isCorrect: boolean;
  imageId: number | null;
}

export interface LoadedQuestionOutput {
  documentId: string;
  questionType: 'single' | 'multiple';
  body: string;
  explanation: string;
  points: number;
  difficulty: number;
  order: number;
  imageIds: number[];
  knowledgePointDocumentIds: string[];
  options: LoadedOptionOutput[];
}

export interface LoadedPassageOutput {
  documentId: string;
  body: string;
  imageIds: number[];
  questions: LoadedQuestionOutput[];
}

export interface LoadedTestOutput {
  documentId: string;
  title: string;
  /**
   * Seconds; `null` = untimed. The schema has always been nullable — the load
   * endpoint returns the stored value verbatim and does NOT validate or
   * repair it (#671): hydration on the admin side is where a durationSeconds
   * that cannot be represented as whole minutes becomes an explicit failure.
   */
  durationSeconds: number | null;
  /** The persisted delivery mode; missing legacy values are normalized to `online`. */
  deliveryMode: AuthoringDeliveryMode;
  /**
   * The stored authoring type (#857, S5). A missing legacy type is normalized
   * to `module`; the TARGET ids stay `null` when missing so the editor cannot
   * silently save an orphaned test (it must repair the target first).
   */
  type: AuthoringTestType;
  moduleDocumentId: string | null;
  subjectLevelDocumentId: string | null;
  /** Time-window metadata (issue #398); null when unset on the stored test. */
  startDate: string | null;
  endDate: string | null;
  dueDate: string | null;
  /** Set only after a valid offline answer key has been explicitly confirmed. */
  answerKeyConfirmedAt: string | null;
  hasSubmissions: boolean;
  passages: LoadedPassageOutput[];
  questions: LoadedQuestionOutput[];
}

export interface TestListItemOutput {
  documentId: string;
  title: string;
  /** The stored authoring type; a missing legacy type is normalized to `module`. */
  type: AuthoringTestType;
  /** The stored delivery mode; a missing legacy value is normalized to `online`. */
  deliveryMode: AuthoringDeliveryMode;
  /** The persisted offline answer-key checkpoint, or null when unconfirmed. */
  answerKeyConfirmedAt: string | null;
  hasSubmissions: boolean;
}

export interface TestListResponse {
  data: TestListItemOutput[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    hasMore: boolean;
  };
}
