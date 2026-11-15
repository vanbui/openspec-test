/* Ported by intent from the EdBright Portal source (apps/backend/src/api/online-test-authoring/reconcile.ts); retargeted to the lms-* model (Phase 8, D-20). */
/**
 * Pure diff/upsert reconcile helpers for the Online Test EDIT endpoint
 * (issue #361).
 *
 * Side-effect-free: no Strapi runtime, no DB access. Operates on plain shapes —
 * the STORED tree as the normalizer's `LoadedTestOutput` and the INCOMING edit
 * as the authoring `AuthoringTestInput` (whose passages/questions may each carry
 * an optional `documentId`). Keeping this pure lets the two integrity-critical
 * decisions — "did anything but the title change?" (submission guard) and
 * "which stored entities must be deleted?" (reconcile plan) — be unit-tested
 * with plain fixtures, never a running Strapi.
 *
 * Comparison choices (see `hasStructuralChange`):
 *   - options: ORDERED lists of {text, isCorrect} — option order is meaningful
 *     and visible to the student, so a reorder is a structural change.
 *   - knowledgePointDocumentIds: SETS (order-insensitive) — a KP link is a
 *     membership fact, not an ordered list; reordering links changes nothing.
 *   - imageIds (question + passage): ORDERED lists — image order is rendered, so
 *     a reorder is a change; ordered is also the more conservative choice
 *     (detects strictly more differences than a set comparison).
 *   - all scalars (durationSeconds, moduleDocumentId, body, points, …): by value.
 * Conservative bias: a new entity (no `documentId`) is inherently a structural
 * change, and anything we cannot prove equivalent is reported as changed. A
 * false "changed" only blocks a no-op save on an already-answered test
 * (acceptable); a false "unchanged" would let a structural edit slip past the
 * submission guard (NOT acceptable).
 */

import type { AuthoringTestInput, LoadedTestOutput } from './types';

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** What the executor must delete, keyed by stored documentId. */
export interface ReconcilePlan {
  /** Stored passage documentIds absent (by documentId) from the incoming tree. */
  passagesToDelete: string[];
  /** Stored question documentIds absent (by documentId) from the incoming tree. */
  questionsToDelete: string[];
}

/** A question paired with the documentId of its owning passage (null = standalone). */
interface QuestionEntry {
  /** undefined on an incoming NEW question (no documentId yet). */
  documentId: string | undefined;
  passageDocumentId: string | null;
  signature: string;
}

/**
 * Canonical, comparable signature of a question's editable content. Shared by
 * stored (`LoadedQuestionOutput`) and incoming (`AuthoringQuestionInput`) shapes
 * — both expose the same field names — with the SAME defaulting the normalizer
 * applies, so an incoming question that omits `explanation`/`difficulty`
 * compares equal to a stored one carrying their defaults. Set-semantic fields
 * are sorted; ordered fields are kept in place (see file header).
 */
function questionSignature(question: {
  questionType?: unknown;
  body?: unknown;
  explanation?: unknown;
  points?: unknown;
  difficulty?: unknown;
  order?: unknown;
  imageIds?: number[];
  knowledgePointDocumentIds?: string[];
  options?: { text?: unknown; isCorrect?: unknown; imageId?: number | null }[];
}): string {
  return JSON.stringify({
    questionType: question.questionType,
    body: question.body ?? '',
    explanation: question.explanation ?? '',
    points: question.points ?? 0,
    difficulty: question.difficulty ?? 1,
    order: question.order ?? 0,
    imageIds: [...(question.imageIds ?? [])], // ordered
    knowledgePointDocumentIds: [...(question.knowledgePointDocumentIds ?? [])].sort(), // set
    options: (question.options ?? []).map((option) => ({
      text: option.text ?? '',
      isCorrect: !!option.isCorrect,
      imageId: option.imageId ?? null,
    })), // ordered
  });
}

/** Canonical, comparable signature of a passage's editable content. */
function passageSignature(passage: { body?: unknown; imageIds?: number[] }): string {
  return JSON.stringify({
    body: passage.body ?? '',
    imageIds: [...(passage.imageIds ?? [])], // ordered
  });
}

/** Flatten a stored test into question entries (standalone first, then per passage). */
function storedQuestionEntries(stored: LoadedTestOutput): QuestionEntry[] {
  const entries: QuestionEntry[] = [];
  for (const question of stored.questions ?? []) {
    entries.push({ documentId: question.documentId, passageDocumentId: null, signature: questionSignature(question) });
  }
  for (const passage of stored.passages ?? []) {
    for (const question of passage.questions ?? []) {
      entries.push({
        documentId: question.documentId,
        passageDocumentId: passage.documentId,
        signature: questionSignature(question),
      });
    }
  }
  return entries;
}

/** Flatten an incoming edit into question entries; documentId is undefined on NEW questions. */
function incomingQuestionEntries(incoming: AuthoringTestInput): QuestionEntry[] {
  const entries: QuestionEntry[] = [];
  const standalone = Array.isArray(incoming.questions) ? incoming.questions : [];
  const passages = Array.isArray(incoming.passages) ? incoming.passages : [];
  for (const question of standalone) {
    if (!isObject(question)) continue;
    entries.push({ documentId: question.documentId, passageDocumentId: null, signature: questionSignature(question) });
  }
  for (const passage of passages) {
    if (!isObject(passage)) continue;
    const questions = Array.isArray(passage.questions) ? passage.questions : [];
    for (const question of questions) {
      if (!isObject(question)) continue;
      // A question under a NEW passage (no documentId) cannot match any stored
      // passage; `hasStructuralChange` already bails to `true` on such input, so
      // the passage key here is only ever read on the all-existing path.
      entries.push({
        documentId: question.documentId,
        passageDocumentId: passage.documentId ?? null,
        signature: questionSignature(question),
      });
    }
  }
  return entries;
}

/** Sorted array of the unique values of a string iterable — stable comparison key. */
function sortedUnique(values: Iterable<string>): string[] {
  return [...new Set(values)].sort();
}

/** The values that appear more than once in `values`, each returned once, sorted. */
function findDuplicates(values: string[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) {
      duplicates.add(value);
    } else {
      seen.add(value);
    }
  }
  return [...duplicates].sort();
}

/**
 * Cross-test ownership guard (issue #361, FIX C1). Returns the incoming
 * documentIds that do NOT belong to THIS stored test, split by kind. Any such id
 * is an attempt to re-parent, edit, or vandalise an entity owned by a different
 * test (IDOR), and the controller rejects before any write. A NEW entity (no
 * documentId) is legitimate and never flagged. A question documentId presented as
 * a passage — or vice versa — is flagged for the wrong kind, because it is absent
 * from that kind's allowed set. Empty arrays = every incoming id is legitimate.
 */
export function findForeignDocumentIds(
  stored: LoadedTestOutput,
  incoming: AuthoringTestInput,
): { passages: string[]; questions: string[] } {
  const allowedPassageIds = new Set((stored.passages ?? []).map((passage) => passage.documentId));
  const allowedQuestionIds = new Set(
    storedQuestionEntries(stored)
      .map((entry) => entry.documentId)
      .filter((documentId): documentId is string => typeof documentId === 'string'),
  );

  const incomingPassages = Array.isArray(incoming.passages) ? incoming.passages : [];
  const foreignPassages = incomingPassages
    .filter(isObject)
    .map((passage) => passage.documentId)
    .filter((documentId): documentId is string => typeof documentId === 'string')
    .filter((documentId) => !allowedPassageIds.has(documentId));

  const foreignQuestions = incomingQuestionEntries(incoming)
    .map((entry) => entry.documentId)
    .filter((documentId): documentId is string => typeof documentId === 'string')
    .filter((documentId) => !allowedQuestionIds.has(documentId));

  return { passages: sortedUnique(foreignPassages), questions: sortedUnique(foreignQuestions) };
}

/**
 * Duplicate-id guard (issue #361, FIX M1). Returns documentIds that appear more
 * than once among incoming passages, or more than once among incoming questions
 * (standalone + every passage's), split by kind. A repeated id would update the
 * same row twice in one reconcile while still passing the by-id reconcile checks
 * (the duplicate-id false negative), so the controller rejects before any write.
 * NEW entities (no documentId) are never counted. Empty arrays = no duplicates.
 */
export function findDuplicateDocumentIds(incoming: AuthoringTestInput): {
  passages: string[];
  questions: string[];
} {
  const incomingPassages = Array.isArray(incoming.passages) ? incoming.passages : [];
  const passageIds = incomingPassages
    .filter(isObject)
    .map((passage) => passage.documentId)
    .filter((documentId): documentId is string => typeof documentId === 'string');
  const questionIds = incomingQuestionEntries(incoming)
    .map((entry) => entry.documentId)
    .filter((documentId): documentId is string => typeof documentId === 'string');

  return { passages: findDuplicates(passageIds), questions: findDuplicates(questionIds) };
}

/**
 * Existing-question passage-membership guard (issue #782). Returns the
 * sorted-unique documentIds of EXISTING incoming questions whose stored passage
 * membership differs from the incoming membership: standalone -> passage,
 * passage -> standalone, or passage A -> passage B. NEW questions (no
 * documentId), deleted questions (absent from incoming), and foreign ids (not
 * present in this stored test) are never flagged here; foreign ids are the
 * responsibility of findForeignDocumentIds. The controller rejects any
 * non-empty result before the reconcile transaction, so a crafted payload
 * cannot re-parent an existing question.
 */
export function findMovedQuestionDocumentIds(stored: LoadedTestOutput, incoming: AuthoringTestInput): string[] {
  const storedById = new Map(storedQuestionEntries(stored).map((entry) => [entry.documentId, entry.passageDocumentId]));

  const moved: string[] = [];

  const standalone = Array.isArray(incoming.questions) ? incoming.questions : [];
  for (const question of standalone) {
    if (!isObject(question)) continue;
    if (typeof question.documentId !== 'string') continue;
    const storedPassageDocumentId = storedById.get(question.documentId);
    if (storedPassageDocumentId === undefined) continue; // foreign id — findForeignDocumentIds' job
    if (storedPassageDocumentId !== null) {
      moved.push(question.documentId);
    }
  }

  const passages = Array.isArray(incoming.passages) ? incoming.passages : [];
  for (const passage of passages) {
    if (!isObject(passage)) continue;
    const questions = Array.isArray(passage.questions) ? passage.questions : [];
    for (const question of questions) {
      if (!isObject(question)) continue;
      if (typeof question.documentId !== 'string') continue;
      const storedPassageDocumentId = storedById.get(question.documentId);
      if (storedPassageDocumentId === undefined) continue; // foreign id
      if (typeof passage.documentId !== 'string') {
        // Existing question placed under a brand-new passage — always a move,
        // regardless of where it was stored (including "was standalone").
        moved.push(question.documentId);
        continue;
      }
      if (storedPassageDocumentId !== passage.documentId) {
        moved.push(question.documentId);
      }
    }
  }

  return sortedUnique(moved);
}

/**
 * True when ANYTHING other than the test `title` differs between the stored test
 * and the incoming edit — scalars, the set/content/order/grouping of passages
 * and questions. Used ONLY by the submission guard: a test with submissions may
 * only have its title changed; everything else must be rejected. Conservative —
 * any unprovable equivalence (notably a NEW entity with no documentId) is
 * reported as changed.
 */
export function hasStructuralChange(stored: LoadedTestOutput, incoming: AuthoringTestInput): boolean {
  const incomingPassages = Array.isArray(incoming.passages) ? incoming.passages : [];
  const incomingStandalone = Array.isArray(incoming.questions) ? incoming.questions : [];

  // Locked edits are intentionally checked before the full payload validator,
  // so malformed collection containers must conservatively count as
  // structural. Otherwise a malformed replacement of an empty collection
  // could slip through the title/date-only path without being persisted.
  if (!Array.isArray(incoming.passages) || !Array.isArray(incoming.questions)) {
    return true;
  }
  if (incomingPassages.some((passage) => !isObject(passage) || !Array.isArray(passage.questions))) {
    return true;
  }

  // Any NEW entity (no documentId) is inherently a structural change.
  if (incomingPassages.some((passage) => !isObject(passage) || !passage.documentId)) {
    return true;
  }
  if (incomingStandalone.some((question) => !isObject(question) || !question.documentId)) {
    return true;
  }
  if (
    incomingPassages.some(
      (passage) =>
        !isObject(passage) ||
        (Array.isArray(passage.questions) &&
          passage.questions.some((question) => !isObject(question) || !question.documentId)),
    )
  ) {
    return true;
  }

  // Scalars (title is deliberately excluded — it is the only allowed change).
  if (stored.durationSeconds !== incoming.durationSeconds) {
    return true;
  }

  // Delivery mode is a test-level scalar. It deliberately does not belong in
  // questionSignature: changing online/offline semantics locks the whole test,
  // not any individual question (D4). Missing legacy values normalize to the
  // online default on both sides (D1).
  const storedDeliveryMode = stored.deliveryMode === 'offline' ? 'offline' : 'online';
  const incomingDeliveryMode = incoming.deliveryMode === 'offline' ? 'offline' : 'online';
  if (storedDeliveryMode !== incomingDeliveryMode) {
    return true;
  }

  // The authoring target (#857, S5): a type flip (module ↔ entrance) or a
  // change of the ACTIVE target id within either type is structural. Compare
  // the type and the id that type actually selects — never the inactive slot.
  const storedType = stored.type === 'entrance' ? 'entrance' : 'module';
  const incomingType = incoming.type === 'entrance' ? 'entrance' : 'module';
  if (storedType !== incomingType) {
    return true;
  }
  const storedTargetId = storedType === 'entrance' ? stored.subjectLevelDocumentId : stored.moduleDocumentId;
  const incomingTargetId =
    storedType === 'entrance' ? (incoming.subjectLevelDocumentId ?? null) : (incoming.moduleDocumentId ?? null);
  if (storedTargetId !== incomingTargetId) {
    return true;
  }

  // Passage sets must match exactly by documentId, then by content.
  const storedPassages = new Map(
    (stored.passages ?? []).map((passage) => [passage.documentId, passageSignature(passage)]),
  );
  const incomingPassageSigs = new Map(
    incomingPassages.map((passage) => [passage.documentId as string, passageSignature(passage)]),
  );
  if (storedPassages.size !== incomingPassageSigs.size) {
    return true;
  }
  for (const [documentId, signature] of incomingPassageSigs) {
    if (storedPassages.get(documentId) !== signature) {
      return true;
    }
  }

  // Question sets must match exactly by documentId, then by content AND grouping
  // (which passage, or standalone). A moved question is a structural change.
  const storedQuestions = new Map(storedQuestionEntries(stored).map((entry) => [entry.documentId as string, entry]));
  const incomingQuestions = incomingQuestionEntries(incoming);
  if (storedQuestions.size !== incomingQuestions.length) {
    return true;
  }
  for (const entry of incomingQuestions) {
    const storedEntry = storedQuestions.get(entry.documentId as string);
    if (!storedEntry) {
      return true;
    }
    if (storedEntry.signature !== entry.signature || storedEntry.passageDocumentId !== entry.passageDocumentId) {
      return true;
    }
  }

  return false;
}

/**
 * Compute the delete sets for a reconcile: stored passage/question documentIds
 * that the incoming edit no longer references (by documentId). Creates and
 * updates are NOT pre-planned here — the executor walks the incoming tree
 * directly for those — but the deletes are computed purely so they can be
 * unit-tested in isolation.
 */
export function planReconcile(stored: LoadedTestOutput, incoming: AuthoringTestInput): ReconcilePlan {
  const incomingPassages = Array.isArray(incoming.passages) ? incoming.passages : [];

  const incomingPassageIds = new Set(
    incomingPassages
      .filter(isObject)
      .map((passage) => passage.documentId)
      .filter((documentId): documentId is string => typeof documentId === 'string'),
  );
  const incomingQuestionIds = new Set(
    incomingQuestionEntries(incoming)
      .map((entry) => entry.documentId)
      .filter((documentId): documentId is string => typeof documentId === 'string'),
  );

  const storedPassageIds = sortedUnique((stored.passages ?? []).map((passage) => passage.documentId));
  const storedQuestionIds = sortedUnique(
    storedQuestionEntries(stored)
      .map((entry) => entry.documentId)
      .filter((documentId): documentId is string => typeof documentId === 'string'),
  );

  return {
    passagesToDelete: storedPassageIds.filter((documentId) => !incomingPassageIds.has(documentId)),
    questionsToDelete: storedQuestionIds.filter((documentId) => !incomingQuestionIds.has(documentId)),
  };
}
