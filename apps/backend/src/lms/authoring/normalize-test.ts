/* Ported by intent from the EdBright Portal source (apps/backend/src/api/online-test-authoring/normalize-test.ts); retargeted to the lms-* model (Phase 8, D-20). */
/**
 * Pure normalizer for the Online Test EDIT load endpoints (issue #361).
 *
 * Side-effect-free: no Strapi runtime, no DB access. Translates a fully
 * populated onlinetest entity (test → passages[+images], questions[+options,
 * +knowledgePoints, +images, +passage], module) into the flat, edit-friendly
 * `LoadedTestOutput` the authoring page hydrates. Keeping it pure lets the
 * shaping be unit-tested with plain fixtures and keeps the controller thin.
 *
 * Grouping rule: a question belongs to a passage when its populated
 * `passage.documentId` matches; otherwise it is standalone. Both groups are
 * sorted ascending by `order`, and an empty passage still appears (questions:
 * []) so the editor can render and extend it.
 */

import type { LoadedPassageOutput, LoadedQuestionOutput, LoadedTestOutput } from './types';

/** Map one populated question entity to its flat edit-load output. */
export function mapLoadedQuestion(question: any): LoadedQuestionOutput {
  return {
    documentId: question.documentId,
    questionType: question.answerMode === 'MULTIPLE' ? 'multiple' : 'single',
    body: question.body ?? '',
    explanation: question.explanation ?? '',
    points: question.points ?? 0,
    difficulty: question.difficulty ?? 1,
    order: question.order ?? 0,
    imageIds: (question.images ?? []).map((file: { id: number }) => file.id),
    knowledgePointDocumentIds: (question.knowledgePoints ?? []).map((kp: { documentId: string }) => kp.documentId),
    options: (question.options ?? []).map(
      (option: { text?: string; isCorrect?: unknown; image?: { id?: number } | null }) => ({
        text: option.text ?? '',
        isCorrect: !!option.isCorrect,
        imageId: option.image && typeof option.image.id === 'number' ? option.image.id : null,
      }),
    ),
  };
}

/** Sort a copy of the questions ascending by `order` (immutable). */
function sortByOrder(questions: LoadedQuestionOutput[]): LoadedQuestionOutput[] {
  return [...questions].sort((a, b) => a.order - b.order);
}

function normalizeConfirmationTimestamp(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return value;
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  // Any other non-null persisted marker is still treated as present so a
  // corrupt value cannot accidentally make a confirmed exam editable.
  return String(value);
}

/**
 * Normalize a populated onlinetest entity into the edit-load response. The
 * `hasSubmissions` flag is computed by the controller (authoritative count
 * query) and passed through unchanged.
 *
 * Target handling (#857, S5): a missing legacy `type` is normalized to
 * `module`; the target ids are left as the stored values (null when the row is
 * orphaned/missing) so the editor cannot silently save an orphan — it must
 * repair the target first.
 */
export function normalizeTestForEdit(test: any, hasSubmissions: boolean): LoadedTestOutput {
  const rawQuestions: any[] = Array.isArray(test.questions) ? test.questions : [];
  const rawPassages: any[] = Array.isArray(test.passages) ? test.passages : [];

  const storedType = test.testType === 'ENTRANCE' ? 'entrance' : 'module';

  const standalone = sortByOrder(
    rawQuestions
      .filter((question) => !question.passage || question.passage.documentId === undefined)
      .map(mapLoadedQuestion),
  );

  const passages: LoadedPassageOutput[] = rawPassages.map((passage) => ({
    documentId: passage.documentId,
    body: passage.body ?? '',
    imageIds: (passage.images ?? []).map((file: { id: number }) => file.id),
    questions: sortByOrder(
      rawQuestions.filter((question) => question.passage?.documentId === passage.documentId).map(mapLoadedQuestion),
    ),
  }));

  return {
    documentId: test.documentId,
    title: test.title,
    durationSeconds: test.durationSeconds,
    type: storedType,
    deliveryMode: test.deliveryMode === 'OFFLINE' ? 'offline' : 'online',
    moduleDocumentId: test.module?.documentId ?? null,
    subjectLevelDocumentId: test.subjectLevel?.documentId ?? null,
    startDate: test.startDate ?? null,
    endDate: test.endDate ?? null,
    dueDate: test.dueDate ?? null,
    answerKeyConfirmedAt: normalizeConfirmationTimestamp(test.answerKeyConfirmedAt),
    hasSubmissions,
    passages,
    questions: standalone,
  };
}
