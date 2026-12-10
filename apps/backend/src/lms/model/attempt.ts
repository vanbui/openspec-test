import type { Core, UID } from "@strapi/strapi";
import { guardDefinitionWrite } from "../attempts/definition-lock";
import { effectiveRelationIds, persistedRelationIds } from "./effective-relations";
import { LMS_WRITE_ACTIONS, LmsDomainError, type LmsDocumentRule, type LmsRow, type LmsRuleContext } from "./rules";
import { consumeExamDatabaseWrite } from "../exam/capability";
import { assertAssignmentPurpose } from "./online-test";

export const LMS_ONLINE_TEST_ATTEMPT_UID = "api::lms-online-test-attempt.lms-online-test-attempt";
export const LMS_ONLINE_TEST_ANSWER_UID = "api::lms-online-test-answer.lms-online-test-answer";
const ONLINE_TEST = "api::lms-online-test.lms-online-test";
const QUESTION = "api::lms-online-test-question.lms-online-test-question";
const KNOWLEDGE_POINT = "api::lms-knowledge-point.lms-knowledge-point";
const USER = "api::idambox-user.idambox-user";

const CONTENT_ACTIONS = new Set(["create", "update", "clone"]);
const DOCUMENT_ID = /^[A-Za-z0-9_-]{1,120}$/;

/** Ordinary database creates also lock the definition; the registrar retains the outer write transaction. */
export async function attemptDefinitionLifecycle(host: Core.Strapi, event: {
  action: string; params: { where?: Record<string, unknown>; data?: Record<string, unknown> | Record<string, unknown>[] };
}): Promise<void> {
  await host.db.transaction(async ({ trx }) => {
    const action = event.action.replace(/^before/, "");
    await guardDefinitionWrite(host, trx, LMS_ONLINE_TEST_ATTEMPT_UID, action.charAt(0).toLowerCase() + action.slice(1), event.params);
  });
}

function pairKey(left: string, right: string): string {
  if (typeof left !== "string" || typeof right !== "string" || !DOCUMENT_ID.test(left) || !DOCUMENT_ID.test(right)) {
    throw new LmsDomainError("LMS_FIELD_INVALID", "A pair key needs two document identifiers.");
  }
  return `${left}:${right}`;
}

/** One attempt (and one assignment) per Student per test. */
export function studentTestKey(studentDocumentId: string, testDocumentId: string): string {
  return pairKey(studentDocumentId, testDocumentId);
}

/** One answer per question per attempt. */
export function answerKey(attemptDocumentId: string, questionDocumentId: string): string {
  return pairKey(attemptDocumentId, questionDocumentId);
}

/** Resolve a required one-parent relation, refusing a change after create. */
async function fixedParent(context: LmsRuleContext, current: LmsRow | null, attribute: string, uid: string): Promise<string> {
  const ids = effectiveRelationIds(persistedRelationIds(current?.[attribute]), context.params.data?.[attribute]);
  if (ids.length !== 1 || !await context.strapi.db.query(uid as UID.ContentType).findOne({ where: { documentId: ids[0] } })) {
    throw new LmsDomainError("LMS_REQUIRED_RELATION", "A required relation is missing.");
  }
  if (current && ids[0] !== persistedRelationIds(current[attribute])[0]) {
    throw new LmsDomainError("LMS_IMMUTABLE_IDENTITY", "This relation cannot change after create.");
  }
  return ids[0];
}

/** The key is server-owned: derived on create, and a supplied differing value is a forgery. */
function deriveKey(context: LmsRuleContext, current: LmsRow | null, field: string, key: string): void {
  const data = context.params.data ?? (context.params.data = {});
  if (data[field] !== undefined && data[field] !== key) throw new LmsDomainError("LMS_FORGED_KEY", "The key is server-owned.");
  if (current && current[field] !== key) throw new LmsDomainError("LMS_FORGED_KEY", "The key is server-owned.");
  data[field] = key;
}

function immutableField(context: LmsRuleContext, current: LmsRow | null, field: string): void {
  const value = context.params.data?.[field];
  if (current && value !== undefined && value !== current[field]) {
    throw new LmsDomainError("LMS_IMMUTABLE_IDENTITY", "This field cannot change after create.");
  }
}

async function checkAttempt(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (!CONTENT_ACTIONS.has(context.action)) return;
  const student = await fixedParent(context, current, "student", USER);
  const test = await fixedParent(context, current, "onlineTest", ONLINE_TEST);
  const definition = await context.strapi.db.query(ONLINE_TEST).findOne({ where: { documentId: test } });
  assertAssignmentPurpose(definition?.testType ?? "MODULE", current?.purpose, persistedRelationIds(current?.enrolment));
  immutableField(context, current, "attemptSource");
  deriveKey(context, current, "studentTestKey", studentTestKey(student, test));
}

async function checkAnswer(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (!CONTENT_ACTIONS.has(context.action)) return;
  const attempt = await fixedParent(context, current, "attempt", LMS_ONLINE_TEST_ATTEMPT_UID);
  const question = await fixedParent(context, current, "question", QUESTION);
  const [attemptRow, questionRow] = await Promise.all([
    context.strapi.db.query(LMS_ONLINE_TEST_ATTEMPT_UID as UID.ContentType).findOne({ where: { documentId: attempt }, populate: { onlineTest: true } }),
    context.strapi.db.query(QUESTION as UID.ContentType).findOne({ where: { documentId: question }, populate: { onlineTest: true } }),
  ]) as [LmsRow | null, LmsRow | null];
  const attemptTest = persistedRelationIds(attemptRow?.onlineTest)[0];
  if (!attemptTest || attemptTest !== persistedRelationIds(questionRow?.onlineTest)[0]) {
    throw new LmsDomainError("LMS_RELATION_MISMATCH", "An answer belongs to a question of the attempt test.");
  }
  deriveKey(context, current, "answerKey", answerKey(attempt, question));
}

function refuseWithChildren(current: LmsRow | null, attributes: readonly string[]): void {
  if (current && attributes.some((attribute) => persistedRelationIds(current[attribute]).length > 0)) {
    throw new LmsDomainError("LMS_DEPENDANTS_EXIST", "Dependent records still exist.");
  }
}

function keepChildren(context: LmsRuleContext, current: LmsRow | null, attribute: string): void {
  if (!current || context.params.data?.[attribute] === undefined) return;
  const before = persistedRelationIds(current[attribute]);
  const after = new Set(effectiveRelationIds(before, context.params.data[attribute]));
  if (before.some((id) => !after.has(id))) throw new LmsDomainError("LMS_REQUIRED_RELATION", "A child record cannot lose its required parent.");
}

/** Test side: attempts keep their test, a test with attempts keeps its type and delivery mode and cannot be deleted. */
async function guardTestAttempts(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action === "delete") {
    refuseWithChildren(current, ["attempts"]);
    // Assignments point at the test one-way, so they are found by query rather than an inverse.
    const assignments = context.strapi.db.query("api::lms-online-test-assignment.lms-online-test-assignment" as UID.ContentType);
    if (current && await assignments.findOne({ where: { onlineTest: { documentId: current.documentId } } })) {
      throw new LmsDomainError("LMS_DEPENDANTS_EXIST", "Dependent records still exist.");
    }
    return;
  }
  if (!CONTENT_ACTIONS.has(context.action)) return;
  keepChildren(context, current, "attempts");
  if (current && persistedRelationIds(current.attempts).length > 0) {
    for (const field of ["testType", "deliveryMode"]) immutableField(context, current, field);
  }
}

/** Attempt side: answers keep their attempt, and an attempt with answers cannot be deleted. */
async function guardAttemptAnswers(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action === "delete") return refuseWithChildren(current, ["answers"]);
  if (CONTENT_ACTIONS.has(context.action)) keepChildren(context, current, "answers");
}

/** Knowledge points that questions or answers reference cannot be deleted (record). */
async function guardKnowledgePointUse(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action === "delete") refuseWithChildren(current, ["questions", "answers"]);
}

export const LMS_ONLINE_TEST_ASSIGNMENT_UID = "api::lms-online-test-assignment.lms-online-test-assignment";
export const LMS_EXAM_ATTEMPT_TOKEN_UID = "api::lms-exam-attempt-token.lms-exam-attempt-token";

// Delivery bookkeeping is owned by the capability-guarded send and revoke workflow.
const SERVER_OWNED_ASSIGNMENT_FIELDS: Readonly<Record<string, unknown>> = Object.freeze({
  sentAt: null, sendCount: 0, lastSentBy: null, revokedAt: null, revokedBy: null,
});

function serverOwned(): never {
  throw new LmsDomainError("LMS_SERVER_OWNED_FIELD", "This field is set by the server.");
}

async function checkAssignment(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (!CONTENT_ACTIONS.has(context.action)) return;
  const data = context.params.data ?? (context.params.data = {});
  if ("purpose" in data || "enrolment" in data) serverOwned();
  for (const [field, initial] of Object.entries(SERVER_OWNED_ASSIGNMENT_FIELDS)) {
    const allowed = current ? current[field] ?? initial : initial;
    if (data[field] !== undefined && data[field] !== allowed) serverOwned();
  }
  if (current) {
    if (data.assignedAt !== undefined && new Date(data.assignedAt as string).getTime() !== new Date(current.assignedAt as string).getTime()) serverOwned();
  } else {
    if (data.assignedAt !== undefined) serverOwned();
    data.assignedAt = new Date().toISOString();
  }
  const student = await fixedParent(context, current, "student", USER);
  const test = await fixedParent(context, current, "onlineTest", ONLINE_TEST);
  deriveKey(context, current, "studentTestKey", studentTestKey(student, test));
}

/** Document Service callers never receive an exam-token write capability. */
export function refuseExamTokenWrite(): never {
  throw new LmsDomainError("LMS_EXAM_TOKEN_WRITE_FORBIDDEN", "Exam attempt token writes require server authority.");
}

/** Below the Document Service, only the exact capability-bound token mutation can pass. */
export async function examTokenDatabaseWrite(host: Core.Strapi, event: {
  action: string; model: unknown; params: { where?: Record<string, unknown>; data?: Record<string, unknown> };
}): Promise<void> {
  if (!await consumeExamDatabaseWrite(host, event)) refuseExamTokenWrite();
}

/** Ordinary database writes may only restate delivery values, as Document Service writes do. */
export async function assignmentDeliveryDatabaseWrite(host: Core.Strapi, event: {
  action: string; model: unknown; params: { where?: Record<string, unknown>; data?: Record<string, unknown> | Record<string, unknown>[] };
}): Promise<void> {
  const owned = (row: unknown) => Object.keys(SERVER_OWNED_ASSIGNMENT_FIELDS)
    .some(field => (row as Record<string, unknown> | null | undefined)?.[field] !== undefined);
  // createMany passes an array (08-REVIEW A-WR-03); capability writes are never bulk, so any owned field refuses.
  if (Array.isArray(event.params.data)) return event.params.data.some(owned) ? serverOwned() : undefined;
  const data = event.params.data ?? {};
  if (!owned(data)) return;
  // Not an array here; the event keeps its identity for the capability check.
  if (await consumeExamDatabaseWrite(host, event as Parameters<typeof consumeExamDatabaseWrite>[1])) return;
  if (!["beforeCreate", "beforeUpdate"].includes(event.action)) return serverOwned();
  const current = event.action === "beforeCreate" ? null : await host.db.query(LMS_ONLINE_TEST_ASSIGNMENT_UID)
    .findMany({ where: event.params.where, limit: 2 }) as LmsRow[];
  if (current && current.length !== 1) return serverOwned();
  for (const [field, initial] of Object.entries(SERVER_OWNED_ASSIGNMENT_FIELDS)) {
    if (data[field] !== undefined && data[field] !== (current?.[0]?.[field] ?? initial)) serverOwned();
    // Restatement is accepted but must not overwrite a concurrent capability-owned update.
    if (current && data[field] !== undefined) delete data[field];
  }
}

export const attemptRules: readonly LmsDocumentRule[] = [
  { uid: LMS_ONLINE_TEST_ASSIGNMENT_UID, actions: LMS_WRITE_ACTIONS, check: checkAssignment },
  { uid: LMS_EXAM_ATTEMPT_TOKEN_UID, actions: LMS_WRITE_ACTIONS, check: async () => refuseExamTokenWrite() },
  { uid: LMS_ONLINE_TEST_ATTEMPT_UID, actions: LMS_WRITE_ACTIONS, check: checkAttempt },
  { uid: LMS_ONLINE_TEST_ATTEMPT_UID, actions: LMS_WRITE_ACTIONS, check: guardAttemptAnswers },
  { uid: LMS_ONLINE_TEST_ANSWER_UID, actions: LMS_WRITE_ACTIONS, check: checkAnswer },
  { uid: ONLINE_TEST, actions: LMS_WRITE_ACTIONS, check: guardTestAttempts },
  { uid: KNOWLEDGE_POINT, actions: LMS_WRITE_ACTIONS, check: guardKnowledgePointUse },
];
