import type { Core, UID } from "@strapi/strapi";
import { createHash, randomUUID } from "node:crypto";
import type { Knex } from "knex";
import { computeMasteryUpdate } from "../practice/mastery";
import { effectiveRelationIds, persistedRelationIds } from "./effective-relations";
import { preparePracticeRequestKeys } from "./database-invariants";
import { LMS_WRITE_ACTIONS, LmsDomainError, type LmsDocumentRule, type LmsRow, type LmsRuleContext } from "./rules";

export const LMS_QUESTION_SET_UID = "api::lms-question-set.lms-question-set";
export const LMS_QUESTION_SET_ITEM_UID = "api::lms-question-set-item.lms-question-set-item";
export const LMS_QUESTION_ATTEMPT_UID = "api::lms-question-attempt.lms-question-attempt";
const QUESTION = "api::lms-online-test-question.lms-online-test-question";
const ANSWER = "api::lms-online-test-answer.lms-online-test-answer";
const KNOWLEDGE_POINT = "api::lms-knowledge-point.lms-knowledge-point";
const SUBJECT_LEVEL = "api::lms-subject-level.lms-subject-level";
const USER = "api::idambox-user.idambox-user";

const CONTENT_ACTIONS = new Set(["create", "update", "clone"]);
const DOCUMENT_ID = /^[A-Za-z0-9_-]{1,120}$/;

/** The bounded opaque retry identifier accepted by the practice operation. */
export function isPracticeRequestId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}

/** Bind a retry to the admitted Student without persisting the raw request identifier. */
export function practiceRequestKey(admittedStudentDocumentId: string, requestId: string): string {
  if (!DOCUMENT_ID.test(admittedStudentDocumentId) || !isPracticeRequestId(requestId)) {
    throw new LmsDomainError("LMS_FIELD_INVALID", "A practice retry needs a Student and a valid request identifier.");
  }
  return createHash("sha256").update(JSON.stringify([admittedStudentDocumentId, requestId])).digest("hex");
}

/** Stable identity for historical and server-created attempts without an HTTP retry identifier. */
export function legacyPracticeRequestKey(studentDocumentId: string, attemptDocumentId: string): string {
  return createHash("sha256").update(JSON.stringify([studentDocumentId, "legacy", attemptDocumentId])).digest("hex");
}

function pairKey(left: string, right: string): string {
  if (!DOCUMENT_ID.test(left) || !DOCUMENT_ID.test(right)) throw new LmsDomainError("LMS_FIELD_INVALID", "A pair key needs two document identifiers.");
  return `${left}:${right}`;
}

/** One practice set per Student per subject-level. */
export function questionSetKey(ownerDocumentId: string, subjectLevelDocumentId: string): string {
  return pairKey(ownerDocumentId, subjectLevelDocumentId);
}

/** One item per question per set. */
export function questionSetItemKey(questionSetDocumentId: string, questionDocumentId: string): string {
  return pairKey(questionSetDocumentId, questionDocumentId);
}

function ids(context: LmsRuleContext, current: LmsRow | null, attribute: string): string[] {
  return effectiveRelationIds(persistedRelationIds(current?.[attribute]), context.params.data?.[attribute]);
}

async function row(context: LmsRuleContext, uid: string, documentId: string, populate?: Record<string, unknown>): Promise<LmsRow | null> {
  return context.strapi.db.query(uid as UID.ContentType).findOne({ where: { documentId }, ...(populate ? { populate } : {}) }) as Promise<LmsRow | null>;
}

/** A required one-parent relation that cannot change after create. */
async function fixedParent(context: LmsRuleContext, current: LmsRow | null, attribute: string, uid: string): Promise<string> {
  const value = ids(context, current, attribute);
  if (value.length !== 1 || !await row(context, uid, value[0])) throw new LmsDomainError("LMS_REQUIRED_RELATION", "A required relation is missing.");
  if (current && value[0] !== persistedRelationIds(current[attribute])[0]) {
    throw new LmsDomainError("LMS_IMMUTABLE_IDENTITY", "This relation cannot change after create.");
  }
  return value[0];
}

/** An optional one-parent relation that cannot change after create. */
function fixedOptional(context: LmsRuleContext, current: LmsRow | null, attribute: string): string | null {
  const value = ids(context, current, attribute);
  if (value.length > 1) throw new LmsDomainError("LMS_RELATION_INPUT_INVALID", "At most one related record is allowed.");
  if (current && (value[0] ?? null) !== (persistedRelationIds(current[attribute])[0] ?? null)) {
    throw new LmsDomainError("LMS_IMMUTABLE_IDENTITY", "This relation cannot change after create.");
  }
  return value[0] ?? null;
}

function deriveKey(context: LmsRuleContext, current: LmsRow | null, field: string, key: string): void {
  const data = context.params.data ?? (context.params.data = {});
  if ((data[field] !== undefined && data[field] !== key) || (current && current[field] !== key)) {
    throw new LmsDomainError("LMS_FORGED_KEY", "The key is server-owned.");
  }
  data[field] = key;
}

function mismatch(message: string): never {
  throw new LmsDomainError("LMS_RELATION_MISMATCH", message);
}

async function checkQuestionSet(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (!CONTENT_ACTIONS.has(context.action)) return;
  const owner = await fixedParent(context, current, "owner", USER);
  const subjectLevel = await fixedParent(context, current, "subjectLevel", SUBJECT_LEVEL);
  deriveKey(context, current, "setKey", questionSetKey(owner, subjectLevel));
}

async function checkQuestionSetItem(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (!CONTENT_ACTIONS.has(context.action)) return;
  const set = await fixedParent(context, current, "questionSet", LMS_QUESTION_SET_UID);
  const question = await fixedParent(context, current, "question", QUESTION);
  deriveKey(context, current, "itemKey", questionSetItemKey(set, question));
  const sourceAnswer = ids(context, current, "sourceAnswer");
  if (sourceAnswer.length > 1) throw new LmsDomainError("LMS_RELATION_INPUT_INVALID", "At most one source answer is allowed.");
  if (sourceAnswer.length === 1) {
    const [setRow, answer] = await Promise.all([
      row(context, LMS_QUESTION_SET_UID, set, { owner: true }),
      row(context, ANSWER, sourceAnswer[0], { question: true, attempt: { populate: { student: true } } }),
    ]);
    const owner = persistedRelationIds(setRow?.owner)[0];
    const answerStudent = persistedRelationIds((answer?.attempt as LmsRow | null)?.student)[0];
    if (!answer || !owner || answerStudent !== owner || persistedRelationIds(answer.question)[0] !== question) {
      mismatch("A source answer belongs to the set owner and answers the same question.");
    }
  }
}

async function checkQuestionAttempt(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (!CONTENT_ACTIONS.has(context.action)) return;
  const data = context.params.data ?? (context.params.data = {});
  if (data.masteryAppliedAt !== undefined && data.masteryAppliedAt !== (current?.masteryAppliedAt ?? null)) {
    throw new LmsDomainError("LMS_SERVER_OWNED_FIELD", "Mastery application is recorded by the server.");
  }
  if (current) {
    if (data.attemptedAt !== undefined && new Date(data.attemptedAt as string).getTime() !== new Date(current.attemptedAt as string).getTime()) {
      throw new LmsDomainError("LMS_SERVER_OWNED_FIELD", "The attempt time is set by the server.");
    }
  } else {
    if (data.attemptedAt !== undefined) throw new LmsDomainError("LMS_SERVER_OWNED_FIELD", "The attempt time is set by the server.");
    data.attemptedAt = new Date().toISOString();
  }
  const student = await fixedParent(context, current, "student", USER);
  if (current) {
    deriveKey(context, current, "requestKey", current.requestKey as string);
  } else {
    // A server-created attempt with no HTTP retry identifier gets a unique random server key; Strapi still owns the documentId.
    data.requestKey ??= createHash("sha256").update(JSON.stringify([student, "server", randomUUID()])).digest("hex");
    if (typeof data.requestKey !== "string" || !/^[a-f0-9]{64}$/.test(data.requestKey)) {
      throw new LmsDomainError("LMS_FORGED_KEY", "The key is server-owned.");
    }
  }
  const question = await fixedParent(context, current, "question", QUESTION);
  const set = fixedOptional(context, current, "questionSet");
  const item = fixedOptional(context, current, "questionSetItem");
  if ((set === null) !== (item === null)) mismatch("A set and its item are given together.");
  if (set && item) {
    const [setRow, itemRow] = await Promise.all([
      row(context, LMS_QUESTION_SET_UID, set, { owner: true }),
      row(context, LMS_QUESTION_SET_ITEM_UID, item, { questionSet: true, question: true }),
    ]);
    if (!setRow || persistedRelationIds(setRow.owner)[0] !== student) mismatch("A practice attempt belongs to the set owner.");
    if (!itemRow || persistedRelationIds(itemRow.questionSet)[0] !== set || persistedRelationIds(itemRow.question)[0] !== question) {
      mismatch("The item belongs to the set and asks the attempted question.");
    }
  }
}

async function refuseReferenced(context: LmsRuleContext, current: LmsRow | null, references: readonly [string, string][]): Promise<void> {
  if (!current) return;
  for (const [uid, attribute] of references) {
    if (await context.strapi.db.query(uid as UID.ContentType).findOne({ where: { [attribute]: { documentId: current.documentId } } })) {
      throw new LmsDomainError("LMS_DEPENDANTS_EXIST", "Dependent records still exist.");
    }
  }
}

/** Questions answered in tests, kept in sets or practised cannot be deleted (record). */
async function guardQuestionUse(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action === "delete") await refuseReferenced(context, current, [[ANSWER, "question"], [LMS_QUESTION_SET_ITEM_UID, "question"], [LMS_QUESTION_ATTEMPT_UID, "question"]]);
}

/** Knowledge points recorded on practice attempts cannot be deleted (record). */
async function guardKnowledgePointPractice(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action === "delete") await refuseReferenced(context, current, [[LMS_QUESTION_ATTEMPT_UID, "knowledgePoints"]]);
}

/** A set keeps its items; a set with items, or an item that attempts reference, cannot be deleted. */
async function guardSetItems(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action === "delete") {
    if (current && persistedRelationIds(current.items).length) throw new LmsDomainError("LMS_DEPENDANTS_EXIST", "Dependent records still exist.");
    return;
  }
  if (!current || !CONTENT_ACTIONS.has(context.action) || context.params.data?.items === undefined) return;
  const after = new Set(ids(context, current, "items"));
  if (persistedRelationIds(current.items).some((id) => !after.has(id))) {
    throw new LmsDomainError("LMS_REQUIRED_RELATION", "An item cannot lose its set.");
  }
}

async function guardItemAttempts(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action === "delete") await refuseReferenced(context, current, [[LMS_QUESTION_ATTEMPT_UID, "questionSetItem"]]);
}

type MasteryHost = Pick<Core.Strapi, "db">;
type Transaction = { trx: Knex.Transaction };

/**
 * Lock one row until the transaction ends. SQLite already serializes writers. PostgreSQL takes FOR NO KEY UPDATE:
 * it serializes the mastery writers of one row, yet stays compatible with the key-share lock that each concurrent
 * attempt create holds on the item through its relation row (FOR UPDATE would deadlock two such creates).
 */
async function lockRow(strapi: MasteryHost, trx: Knex.Transaction, uid: string, id: unknown): Promise<void> {
  if (strapi.db.dialect.client !== "postgres") return;
  const table = strapi.db.metadata.get(uid as UID.ContentType).tableName;
  await strapi.db.connection(table).transacting(trx).where({ id }).forNoKeyUpdate().first("id");
}

/**
 * Apply one practice attempt to its set item (record P3-09): in one transaction, lock the attempt and then the
 * item, skip an attempt already applied (a replay is a no-op), compute the item's next state and write it with
 * the attempt's `masteryAppliedAt`. Any failure rolls back the whole transaction and is rethrown, never swallowed;
 * called inside the transaction that creates the attempt, it rolls that create back too. Concurrent attempts on
 * one item apply in lock order, so neither update is lost.
 */
export async function applyPracticeMastery(strapi: MasteryHost, attemptDocumentId: string): Promise<void> {
  await strapi.db.transaction(async ({ trx }: Transaction) => {
    const attempts = strapi.db.query(LMS_QUESTION_ATTEMPT_UID as UID.ContentType);
    const found = await attempts.findOne({ where: { documentId: attemptDocumentId } }) as LmsRow | null;
    if (!found) throw new LmsDomainError("LMS_REQUIRED_RELATION", "The practice attempt does not exist.");
    await lockRow(strapi, trx, LMS_QUESTION_ATTEMPT_UID, found.id);
    const attempt = await attempts.findOne({ where: { id: found.id }, populate: { questionSetItem: true } }) as LmsRow | null;
    const itemRef = attempt?.questionSetItem as LmsRow | null | undefined;
    if (!attempt || !itemRef || attempt.masteryAppliedAt) return;
    await lockRow(strapi, trx, LMS_QUESTION_SET_ITEM_UID, itemRef.id);
    const items = strapi.db.query(LMS_QUESTION_SET_ITEM_UID as UID.ContentType);
    const item = await items.findOne({ where: { id: itemRef.id } }) as LmsRow | null;
    if (!item) throw new LmsDomainError("LMS_REQUIRED_RELATION", "The practice item does not exist.");
    const next = computeMasteryUpdate({
      currentStreak: item.masteryStreak as number | null,
      currentResolvedAt: item.resolvedAt === null || item.resolvedAt === undefined ? null : new Date(item.resolvedAt as string).toISOString(),
      isCorrect: attempt.isCorrect === true,
      attemptedAt: new Date(attempt.attemptedAt as string).toISOString(),
    });
    await items.update({ where: { id: item.id }, data: next });
    await attempts.update({ where: { id: attempt.id }, data: { masteryAppliedAt: new Date().toISOString() } });
  });
}

/**
 * Run every practice-attempt create and its mastery application in one transaction. Registered by the LMS
 * registrar ahead of the rule middleware, so the rules, the create and the item update share the transaction.
 */
export function registerPracticeMastery(strapi: Core.Strapi): void {
  strapi.hook("strapi::content-types.beforeSync").register(() => preparePracticeRequestKeys(strapi));
  strapi.documents.use(async (context, next) => {
    if (context.uid !== LMS_QUESTION_ATTEMPT_UID || context.action !== "create") return next();
    return strapi.db.transaction(async () => {
      const result = await next();
      const documentId = (result as { documentId?: unknown } | null)?.documentId;
      if (typeof documentId !== "string") throw new LmsDomainError("LMS_REQUIRED_RELATION", "The practice attempt was not created.");
      await applyPracticeMastery(strapi, documentId);
      return result;
    });
  });
}

export const practiceRules: readonly LmsDocumentRule[] = [
  { uid: LMS_QUESTION_SET_UID, actions: LMS_WRITE_ACTIONS, check: checkQuestionSet },
  { uid: LMS_QUESTION_SET_UID, actions: LMS_WRITE_ACTIONS, check: guardSetItems },
  { uid: LMS_QUESTION_SET_ITEM_UID, actions: LMS_WRITE_ACTIONS, check: checkQuestionSetItem },
  { uid: LMS_QUESTION_SET_ITEM_UID, actions: LMS_WRITE_ACTIONS, check: guardItemAttempts },
  { uid: LMS_QUESTION_ATTEMPT_UID, actions: LMS_WRITE_ACTIONS, check: checkQuestionAttempt },
  { uid: QUESTION, actions: LMS_WRITE_ACTIONS, check: guardQuestionUse },
  { uid: KNOWLEDGE_POINT, actions: LMS_WRITE_ACTIONS, check: guardKnowledgePointPractice },
];
