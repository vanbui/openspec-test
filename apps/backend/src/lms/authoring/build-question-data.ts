/* Ported by intent from the EdBright Portal source (apps/backend/src/api/online-test-authoring/build-question-data.ts); retargeted to the lms-* model (Phase 8, D-20). */
/**
 * Pure mapping + gathering helpers for the Online Test composite authoring
 * CREATE endpoint (issue #360).
 *
 * Side-effect-free: no Strapi runtime, no DB access. These translate the
 * validated request payload into the Document Service `create({ data })` shape
 * and collect cross-cutting facts (all questions, all linked KP ids) so the
 * controller can stay thin and the mapping stays unit-testable without a
 * running Strapi.
 *
 * Relation/media connect shapes (Strapi v5 Document Service):
 *   - to-one / to-many *relations* connect by target documentId — a string for
 *     `onlinetest`/`passage`, a string[] for `knowledgePoints`.
 *   - *media* connect by numeric file id — a number[] for `images`.
 */

import type { AuthoringOptionInput, AuthoringQuestionInput, AuthoringTestInput } from './types';

/**
 * Normalize an option's `imageId` to the value written to the component's
 * single `image` media field: a valid media id is a positive integer (ids start
 * at 1), anything else (null, 0, negative, non-integer) means "no image" → null.
 * This keeps the write in step with the "image present" rule the validator uses,
 * so a crafted payload with `imageId: 0`/`-1`/`3.5` can never write a bogus media
 * connect (validation lets such a value through only when the option has text).
 */
function optionImage(option: AuthoringOptionInput): number | null {
  const imageId = option.imageId;
  return typeof imageId === 'number' && Number.isInteger(imageId) && imageId > 0 ? imageId : null;
}

/** Shape passed to `strapi.documents('api::onlinetestquestion...').create({ data })`. */
export interface QuestionCreateData {
  body: string;
  answerMode: 'SINGLE' | 'MULTIPLE';
  points: number;
  order: number;
  /** Media connected by numeric file id. */
  images: number[];
  options: { text: string; isCorrect: boolean; image: number | null }[];
  /** Relation connected by the parent test's documentId. */
  onlineTest: string;
  /** Relation connected by KP documentIds. */
  knowledgePoints: string[];
  explanation?: string;
  difficulty?: number;
  /** Relation connected by the owning passage's documentId, when passage-bound. */
  passage?: string;
}

/**
 * Map one validated question to its Document Service create payload. Optional
 * fields (explanation, difficulty, passage) are only included when present so
 * the write stays minimal and a standalone question never carries a passage.
 */
export function buildQuestionData(
  question: AuthoringQuestionInput,
  testDocumentId: string,
  passageDocumentId?: string,
): QuestionCreateData {
  const data: QuestionCreateData = {
    body: question.body,
    answerMode: question.questionType === 'multiple' ? 'MULTIPLE' : 'SINGLE',
    points: question.points,
    order: question.order,
    images: question.imageIds,
    // Plain id connects / null clears for a to-one component media field; QA must
    // confirm. Fallback if needed: image: { set: [id] } / { connect: [{ id }] },
    // null / { set: [] } to clear.
    options: question.options.map((option) => ({
      text: option.text,
      isCorrect: option.isCorrect,
      image: optionImage(option),
    })),
    onlineTest: testDocumentId,
    knowledgePoints: question.knowledgePointDocumentIds,
  };

  if (question.explanation !== undefined) {
    data.explanation = question.explanation;
  }
  if (question.difficulty !== undefined) {
    data.difficulty = question.difficulty;
  }
  if (passageDocumentId !== undefined) {
    data.passage = passageDocumentId;
  }

  return data;
}

/**
 * Shape passed to `strapi.documents('api::onlinetestquestion...').update({ documentId, data })`.
 *
 * Differs from {@link QuestionCreateData} in one way that matters: `passage` is
 * ALWAYS present and may be `null`. Strapi v5's Document Service `update`
 * REPLACES relation/media sets rather than merging them — so `knowledgePoints`,
 * `images`, and `options` here overwrite the stored sets wholesale, and
 * `passage` re-points the manyToOne: a documentId string connects/replaces it,
 * and `null` DISCONNECTS it (making the question standalone). Omitting `passage`
 * would leave a moved-to-standalone question still bound to its old passage, so
 * it is sent explicitly on every update.
 */
export interface QuestionUpdateData {
  body: string;
  answerMode: 'SINGLE' | 'MULTIPLE';
  points: number;
  order: number;
  /** Media — REPLACES the stored set, connected by numeric file id. */
  images: number[];
  /** REPLACES the stored option set, in order. */
  options: { text: string; isCorrect: boolean; image: number | null }[];
  /** Relation connected by the parent test's documentId. */
  onlineTest: string;
  /** Relation — REPLACES the stored KP set, connected by KP documentIds. */
  knowledgePoints: string[];
  /** Owning passage documentId to connect, or `null` to disconnect (standalone). */
  passage: string | null;
  explanation?: string;
  difficulty?: number;
}

/**
 * Map one validated question to its Document Service UPDATE payload (EDIT flow,
 * issue #361). Identical field mapping to {@link buildQuestionData}, except
 * `passage` is always emitted — a documentId string connects the owning passage,
 * `null` disconnects it. Relation/media sets (`knowledgePoints`, `images`,
 * `options`) are replace-semantics under v5 `update` (see {@link QuestionUpdateData}).
 */
export function buildQuestionUpdateData(
  question: AuthoringQuestionInput,
  testDocumentId: string,
  passageDocumentId: string | null,
): QuestionUpdateData {
  const data: QuestionUpdateData = {
    body: question.body,
    answerMode: question.questionType === 'multiple' ? 'MULTIPLE' : 'SINGLE',
    points: question.points,
    order: question.order,
    images: question.imageIds,
    // Plain id connects / null clears for a to-one component media field; QA must
    // confirm. Fallback if needed: image: { set: [id] } / { connect: [{ id }] },
    // null / { set: [] } to clear.
    options: question.options.map((option) => ({
      text: option.text,
      isCorrect: option.isCorrect,
      image: optionImage(option),
    })),
    onlineTest: testDocumentId,
    knowledgePoints: question.knowledgePointDocumentIds,
    // I1 (verified, Strapi v5.23.6): `passage` is a manyToOne relation, so the
    // Document Service types it as `XOneInput = ShortHand | LongHand | null`
    // (@strapi/types .../documents/params/attributes/relations.d.ts +
    // schema/.../relation.d.ts `IsManyRelation = EndsWith<…,'Many'>` → false for
    // 'manyToOne'). At runtime a nil to-one value transforms to `{ set: null }`
    // (@strapi/core .../document-service/transform/relations/utils/map-relation.js),
    // which DISCONNECTS the relation. So `null` here reliably makes the question
    // standalone — no `{ disconnect }`/`{ set: [] }` form needed.
    passage: passageDocumentId,
  };

  if (question.explanation !== undefined) {
    data.explanation = question.explanation;
  }
  if (question.difficulty !== undefined) {
    data.difficulty = question.difficulty;
  }

  return data;
}

/** Every question in the payload: standalone first, then each passage's, in order. */
export function gatherAllQuestions(input: AuthoringTestInput): AuthoringQuestionInput[] {
  const passages = Array.isArray(input.passages) ? input.passages : [];
  const standalone = Array.isArray(input.questions) ? input.questions : [];
  const passageQuestions = passages.flatMap((passage) => (Array.isArray(passage.questions) ? passage.questions : []));
  return [...standalone, ...passageQuestions];
}

/** Distinct knowledge-point documentIds linked anywhere in the payload. */
export function gatherKpDocumentIds(input: AuthoringTestInput): string[] {
  const ids = gatherAllQuestions(input).flatMap((question) =>
    Array.isArray(question.knowledgePointDocumentIds) ? question.knowledgePointDocumentIds : [],
  );
  return [...new Set(ids)];
}
