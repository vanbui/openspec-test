import type { Knex } from "knex";

import {
  activeQuestionnaireDefinition,
  getVisibleQuestionKeys,
  isQuestionnaireValueValid,
  parseQuestionnaireDefinition,
  QuestionnaireDefinitionError,
  type QuestionnaireDefinitionQuestion,
  type QuestionnaireValue,
} from "./questionnaire-definition";
import type { ConflictReason } from "../../../csrm/conflict-reasons";
import { parseRevertReason } from "../../csrm-assessment-request/services/revert-reason";
import { lockQuestionnaireAndRequest } from "./questionnaire-row-locks";
import { readNotificationsOnActing, readNotificationsOnReversal } from "../../csrm-notification/services/notification-repository";
import { notify, type NotifyStrapi } from "../../csrm-notification/services/notification-service";
import { withStageRecording, type StageRecordingStrapi } from "../../../csrm/stage-history/stage-recorder";
import { requestDocumentIdOfQuestionnaire } from "../../../csrm/stage-history/stage-facts";

type RecordValue = Record<string, unknown>;
export type AnswerEnvelope = {
  schemaVersion: 1;
  value: QuestionnaireValue;
  state: "draft" | "submitted";
  updatedAt: string;
  submittedAt?: string;
};
type AnswerUpdate = { questionKey: string; value: QuestionnaireValue };

/**
 * The request stages that follow the questionnaire: the assessment draft moves the request to
 * `risk-assessment-drafted`, so from there on the questionnaire is evidence for an assessment.
 */
export const ASSESSMENT_STAGE_REQUEST_STATUSES = Object.freeze(["risk-assessment-drafted", "under-review", "approved", "closed"] as const);

export class QuestionnaireWorkflowError extends Error {
  constructor(public readonly status: 400 | 403 | 404 | 409, message: string, public readonly reason?: ConflictReason) {
    super(message);
    this.name = "QuestionnaireWorkflowError";
  }
}

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/* D-17: the parsed definition does not carry help text, so a mutation result reads it from the stored question. */
function helpTextOf(questionnaire: RecordValue, questionDocumentId: string): string | null {
  const stored = Array.isArray(questionnaire.questions)
    ? questionnaire.questions.find((question) => isRecord(question) && question.documentId === questionDocumentId)
    : undefined;
  return isRecord(stored) && typeof stored.helpText === "string" ? stored.helpText : null;
}

function exactKeys(value: RecordValue, allowed: readonly string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

export function parseAnswerMutationPayload(input: unknown): AnswerUpdate[] {
  if (!isRecord(input) || !exactKeys(input, ["answers"]) || !Array.isArray(input.answers) || input.answers.length > 10_000) {
    throw new QuestionnaireWorkflowError(400, "CSRM questionnaire answers are invalid.");
  }
  const keys = new Set<string>();
  return input.answers.map((entry) => {
    if (!isRecord(entry)
      || !exactKeys(entry, ["questionKey", "value"])
      || typeof entry.questionKey !== "string"
      || entry.questionKey.trim().length === 0
      || keys.has(entry.questionKey)) {
      throw new QuestionnaireWorkflowError(400, "CSRM questionnaire answers are invalid.");
    }
    keys.add(entry.questionKey);
    return { questionKey: entry.questionKey, value: entry.value as QuestionnaireValue };
  });
}

export function parseAnswerEnvelope(value: unknown): AnswerEnvelope | null {
  if (!isRecord(value) || value.schemaVersion !== 1
    || (value.state !== "draft" && value.state !== "submitted")
    || typeof value.updatedAt !== "string"
    || Number.isNaN(Date.parse(value.updatedAt))) return null;
  const allowed = value.state === "submitted"
    ? ["schemaVersion", "value", "state", "updatedAt", "submittedAt"]
    : ["schemaVersion", "value", "state", "updatedAt"];
  if (!exactKeys(value, allowed)) return null;
  if (value.state === "submitted"
    && (typeof value.submittedAt !== "string" || Number.isNaN(Date.parse(value.submittedAt)))) return null;
  return value as AnswerEnvelope;
}

function currentValues(answers: Record<string, AnswerEnvelope>): Record<string, QuestionnaireValue> {
  return Object.fromEntries(Object.entries(answers).map(([key, answer]) => [key, answer.value]));
}

export function normalizeDraftAnswers(
  definition: QuestionnaireDefinitionQuestion[],
  current: Record<string, AnswerEnvelope>,
  updates: AnswerUpdate[],
  now = new Date(),
): Record<string, AnswerEnvelope> {
  assertMutableAnswerBatch(current);
  const activeDefinition = activeQuestionnaireDefinition(definition);
  const questions = new Map(activeDefinition.map((question) => [question.questionKey, question]));
  const next = { ...current };
  for (const update of updates) {
    const question = questions.get(update.questionKey);
    if (!question || !isQuestionnaireValueValid(question, update.value)) {
      throw new QuestionnaireWorkflowError(400, "CSRM questionnaire answers are invalid.");
    }
    next[update.questionKey] = {
      schemaVersion: 1,
      value: update.value,
      state: "draft",
      updatedAt: now.toISOString(),
    };
  }
  const visible = new Set(getVisibleQuestionKeys(definition, currentValues(next)));
  return Object.fromEntries(Object.entries(next).filter(([key]) => visible.has(key)));
}

export function nextRequestStatusAfterDraft(status: string): string {
  if (status === "submitted") return "questionnaire-in-progress";
  if (status === "questionnaire-in-progress") return status;
  throw new QuestionnaireWorkflowError(409, "CSRM questionnaire is not answerable.", "QUESTIONNAIRE_NOT_ANSWERABLE");
}

export function assertMutableAnswerBatch(answers: Record<string, unknown>): void {
  if (Object.values(answers).some((answer) => isRecord(answer) && answer.state === "submitted")) {
    throw new QuestionnaireWorkflowError(409, "CSRM questionnaire has already been submitted.", "QUESTIONNAIRE_ALREADY_SUBMITTED");
  }
}

function hasValue(value: QuestionnaireValue): boolean {
  return value !== null && (typeof value !== "string" || value.trim().length > 0) && (!Array.isArray(value) || value.length > 0);
}

export function buildSubmittedAnswerBatch(
  definition: QuestionnaireDefinitionQuestion[],
  answers: Record<string, AnswerEnvelope>,
  now = new Date(),
): Record<string, AnswerEnvelope> {
  assertMutableAnswerBatch(answers);
  if (activeQuestionnaireDefinition(definition).length === 0) {
    throw new QuestionnaireWorkflowError(409, "CSRM questionnaire has no active questions.", "QUESTIONNAIRE_HAS_NO_QUESTIONS");
  }
  const values = currentValues(answers);
  const visible = new Set(getVisibleQuestionKeys(definition, values));
  for (const question of activeQuestionnaireDefinition(definition)) {
    if (!visible.has(question.questionKey)) continue;
    const value = values[question.questionKey] ?? null;
    if (!isQuestionnaireValueValid(question, value)
      || (question.required && (!hasValue(value) || question.answerType === "File upload"))) {
      throw new QuestionnaireWorkflowError(409, "CSRM questionnaire is incomplete.", "QUESTIONNAIRE_INCOMPLETE");
    }
  }
  const timestamp = now.toISOString();
  return Object.fromEntries(activeQuestionnaireDefinition(definition)
    .filter((question) => visible.has(question.questionKey))
    .map((question) => [question.questionKey, {
      schemaVersion: 1 as const,
      value: values[question.questionKey] ?? null,
      state: "submitted" as const,
      updatedAt: timestamp,
      submittedAt: timestamp,
    }]));
}

async function persistAnswerBatch(
  updates: Array<{ documentId: string; answer: unknown }>,
  update: (documentId: string, answer: unknown) => Promise<void>,
): Promise<void> {
  for (const answerUpdate of updates) await update(answerUpdate.documentId, answerUpdate.answer);
}

type DocumentService = {
  findOne: (query: RecordValue) => Promise<RecordValue | null>;
  update: (query: { documentId: string; data: RecordValue }) => Promise<RecordValue>;
};
type WorkflowStrapi = {
  documents: (uid: string) => DocumentService;
  db: {
    transaction: <T>(work: (context: { trx: unknown }) => Promise<T>) => Promise<T>;
    queryBuilder: (uid: string) => {
      select: (columns: string[]) => unknown;
      where: (where: RecordValue) => unknown;
      forUpdate: () => unknown;
      transacting: (transaction: unknown) => unknown;
      execute: <T>() => Promise<T>;
    };
  };
};
type WorkflowInput = {
  strapi: WorkflowStrapi;
  questionnaireDocumentId: string;
  actor: "requestor" | "analyst";
  actorDocumentId?: string;
  body: unknown;
  now?: Date;
};

const questionnaireMutationTails = new Map<string, Promise<void>>();

async function serializeQuestionnaireMutation<T>(documentId: string, work: () => Promise<T>): Promise<T> {
  const previous = questionnaireMutationTails.get(documentId) ?? Promise.resolve();
  let release: () => void = () => undefined;
  const current = new Promise<void>((resolve) => { release = resolve; });
  const tail = previous.then(() => current);
  questionnaireMutationTails.set(documentId, tail);
  await previous;
  try {
    return await work();
  } finally {
    release();
    if (questionnaireMutationTails.get(documentId) === tail) questionnaireMutationTails.delete(documentId);
  }
}

/*
 * An answer save writes the questions and then the request's status, so it takes the request row and then
 * the questionnaire row up front: the one order a replacement and every governance mutation take (CR-101),
 * so none of them can deadlock with it.
 */
async function lockQuestionnaire(strapi: WorkflowStrapi, documentId: string, transaction: unknown): Promise<void> {
  await lockQuestionnaireAndRequest(strapi, documentId, transaction);
}

/*
 * Both runners pass the transaction they opened to `work`, after the locks and in CR-101's order, unchanged. Inside the
 * work the Document Service stays the default; raw knex (Phase 19.1's notification reads) runs only with
 * `.transacting(trx)` on that handle, never on `strapi.db.connection`.
 */
async function runQuestionnaireMutation<T>(input: WorkflowInput, work: (trx: unknown, actorDocumentId: string) => Promise<T>): Promise<T> {
  // A save or submit needs the resolved actor, as the reversal does: the submit tells the assignee in the actor's name.
  const actorDocumentId = input.actorDocumentId;
  if (input.actor !== "requestor" || !actorDocumentId) throw new QuestionnaireWorkflowError(403, "CSRM questionnaire mutation is denied.");
  return serializeQuestionnaireMutation(input.questionnaireDocumentId, () =>
    input.strapi.db.transaction(async ({ trx }) => {
      await lockQuestionnaire(input.strapi, input.questionnaireDocumentId, trx);
      return work(trx, actorDocumentId);
    }));
}

async function runQuestionnaireReversal<T>(input: WorkflowInput, work: (trx: unknown) => Promise<T>): Promise<T> {
  if ((input.actor !== "requestor" && input.actor !== "analyst") || !input.actorDocumentId) {
    throw new QuestionnaireWorkflowError(403, "CSRM questionnaire reversal is denied.");
  }
  return serializeQuestionnaireMutation(input.questionnaireDocumentId, () =>
    input.strapi.db.transaction(async ({ trx }) => {
      await lockQuestionnaire(input.strapi, input.questionnaireDocumentId, trx);
      return work(trx);
    }));
}

function answerMap(definition: QuestionnaireDefinitionQuestion[]): Record<string, AnswerEnvelope> {
  const answers: Record<string, AnswerEnvelope> = {};
  for (const question of activeQuestionnaireDefinition(definition)) {
    if (question.answer === null || question.answer === undefined) continue;
    const parsed = parseAnswerEnvelope(question.answer);
    if (!parsed || !isQuestionnaireValueValid(question, parsed.value)) {
      throw new QuestionnaireWorkflowError(400, "CSRM questionnaire answer data is invalid.");
    }
    answers[question.questionKey] = parsed;
  }
  return answers;
}

async function loadWorkflow(input: WorkflowInput): Promise<{
  questionnaire: RecordValue;
  request: RecordValue;
  definition: QuestionnaireDefinitionQuestion[];
}> {
  if (input.actor !== "requestor") throw new QuestionnaireWorkflowError(403, "CSRM questionnaire mutation is denied.");
  const questionnaire = await input.strapi.documents("api::csrm-questionnaire.csrm-questionnaire").findOne({
    documentId: input.questionnaireDocumentId,
    populate: { assessmentRequest: true, questions: true },
  });
  if (!questionnaire) throw new QuestionnaireWorkflowError(404, "CSRM questionnaire was not found.");
  const request = isRecord(questionnaire.assessmentRequest) ? questionnaire.assessmentRequest : null;
  if (!request || typeof request.documentId !== "string" || typeof request.requestStatus !== "string") {
    throw new QuestionnaireWorkflowError(409, "CSRM questionnaire is not answerable.", "QUESTIONNAIRE_NOT_ANSWERABLE");
  }
  try {
    return {
      questionnaire,
      request,
      definition: parseQuestionnaireDefinition(questionnaire.questions),
    };
  } catch (error) {
    if (error instanceof QuestionnaireDefinitionError) {
      throw new QuestionnaireWorkflowError(400, error.message);
    }
    throw error;
  }
}

async function loadReversalWorkflow(input: WorkflowInput): Promise<{
  questionnaire: RecordValue;
  request: RecordValue;
  definition: QuestionnaireDefinitionQuestion[];
}> {
  const questionnaire = await input.strapi.documents("api::csrm-questionnaire.csrm-questionnaire").findOne({
    documentId: input.questionnaireDocumentId,
    populate: { assessmentRequest: { populate: { assessment: true } }, questions: true },
  });
  if (!questionnaire) throw new QuestionnaireWorkflowError(404, "CSRM questionnaire was not found.");
  const request = isRecord(questionnaire.assessmentRequest) ? questionnaire.assessmentRequest : null;
  if (!request || typeof request.documentId !== "string") {
    throw new QuestionnaireWorkflowError(409, "CSRM questionnaire cannot be reverted to draft.", "REQUEST_NOT_ELIGIBLE");
  }
  if (request.assessment || ASSESSMENT_STAGE_REQUEST_STATUSES.includes(request.requestStatus as never)) {
    throw new QuestionnaireWorkflowError(409, "CSRM questionnaire cannot be reverted to draft.", "ASSESSMENT_STARTED");
  }
  if (request.requestStatus !== "questionnaire-in-progress") {
    throw new QuestionnaireWorkflowError(409, "CSRM questionnaire cannot be reverted to draft.", "REQUEST_NOT_ELIGIBLE");
  }
  try {
    return { questionnaire, request, definition: parseQuestionnaireDefinition(questionnaire.questions) };
  } catch (error) {
    if (error instanceof QuestionnaireDefinitionError) throw new QuestionnaireWorkflowError(400, error.message);
    throw error;
  }
}

/*
 * Phase 15 D-25 (W-7): the release fact, re-read inside the locked transaction. The route's policy refuses a Requestor
 * write on a questionnaire that is not released, but an analyst can return it to review between that check and this
 * transaction; the row lock and this re-check close the window, so no Requestor answer lands while a confirmed AI
 * proposal may be changing the questions.
 */
function assertReleasedForAnswers(questionnaire: RecordValue): void {
  const releasedAt = questionnaire.releasedAt;
  if (!(releasedAt instanceof Date || (typeof releasedAt === "string" && releasedAt.length > 0))) {
    throw new QuestionnaireWorkflowError(409, "CSRM questionnaire is not answerable.", "QUESTIONNAIRE_NOT_ANSWERABLE");
  }
}

async function persistAnswers(
  strapi: WorkflowStrapi,
  definition: QuestionnaireDefinitionQuestion[],
  answers: Record<string, AnswerEnvelope>,
): Promise<void> {
  await persistAnswerBatch(activeQuestionnaireDefinition(definition).map((question) => ({
    documentId: question.documentId,
    answer: answers[question.questionKey] ?? null,
  })), async (documentId, answer) => {
    await strapi.documents("api::csrm-question.csrm-question").update({
      documentId,
      data: { answer },
    });
  });
}

export async function saveAnswers(input: WorkflowInput): Promise<RecordValue> {
  const updates = parseAnswerMutationPayload(input.body);
  return runQuestionnaireMutation(input, async () => {
    const { questionnaire, request, definition } = await loadWorkflow(input);
    assertReleasedForAnswers(questionnaire);
    const requestStatus = nextRequestStatusAfterDraft(String(request.requestStatus));
    const answers = normalizeDraftAnswers(definition, answerMap(definition), updates, input.now);
    await persistAnswers(input.strapi, definition, answers);
    if (requestStatus !== request.requestStatus) {
      await input.strapi.documents("api::csrm-assessment-request.csrm-assessment-request").update({
        documentId: String(request.documentId),
        data: { requestStatus },
      });
    }
    return { ...questionnaire, assessmentRequest: { ...request, requestStatus }, questions: definition.map((question) => ({ ...question, helpText: helpTextOf(questionnaire, question.documentId), answer: answers[question.questionKey] ?? null })) };
  });
}

export async function submitQuestionnaire(input: WorkflowInput): Promise<RecordValue> {
  const updates = input.body === undefined ? [] : parseAnswerMutationPayload(input.body);
  return runQuestionnaireMutation(input, async (trx, actorDocumentId) => {
    /*
     * One instant for the submitted answers, the notification they raise and (Phase 21, D-07) the request's entry to
     * drafting. The runner has taken the request row, then the questionnaire row (F-I2); the recorder re-takes the held
     * request row. A questionnaire without its request has no stage, and the act refuses as before.
     */
    const now = input.now ?? new Date();
    const requestDocumentId = await requestDocumentIdOfQuestionnaire(input.strapi as unknown as StageRecordingStrapi, input.questionnaireDocumentId);
    const act = async () => {
      const { questionnaire, request, definition } = await loadWorkflow(input);
      assertReleasedForAnswers(questionnaire);
      const requestStatus = nextRequestStatusAfterDraft(String(request.requestStatus));
      const current = answerMap(definition);
      const draft = updates.length ? normalizeDraftAnswers(definition, current, updates, input.now) : current;
      const submitted = buildSubmittedAnswerBatch(definition, draft, now);
      await persistAnswers(input.strapi, definition, submitted);
      if (requestStatus !== request.requestStatus) {
        await input.strapi.documents("api::csrm-assessment-request.csrm-assessment-request").update({
          documentId: String(request.documentId),
          data: { requestStatus },
        });
      }
      /*
       * Phase 19.1 (D-05, D-11, D-20): the request's assigned analyst is told in this transaction, which already holds the
       * request row and then the questionnaire row (CR-101); `notify` reads the assignee after re-locking the held request
       * row, so a concurrent reassignment either committed first or waits, and nobody is told while the request is
       * unassigned. The submitting Requestor's own release notification no longer waits for them, so it is read here, on
       * this transaction. A failed write fails the submit.
       */
      await notify(input.strapi as unknown as NotifyStrapi, {
        kind: "questionnaire-submitted",
        actorDocumentId,
        requestDocumentId: String(request.documentId),
        questionnaireDocumentId: input.questionnaireDocumentId,
        at: now,
      });
      await readNotificationsOnActing(trx as Knex.Transaction, {
        act: "submit-questionnaire",
        recipientDocumentId: actorDocumentId,
        subjectDocumentId: input.questionnaireDocumentId,
        now,
      });
      return { ...questionnaire, assessmentRequest: { ...request, requestStatus }, questions: definition.map((question) => ({ ...question, helpText: helpTextOf(questionnaire, question.documentId), answer: submitted[question.questionKey] ?? null })) };
    };
    return requestDocumentId === null ? act() : withStageRecording(input.strapi as unknown as StageRecordingStrapi, {
      requestDocumentId, cause: "answers-submitted", actorDocumentId, at: now,
    }, act);
  });
}

export function buildDraftAnswerBatch(
  definition: QuestionnaireDefinitionQuestion[],
  answers: Record<string, AnswerEnvelope>,
  now = new Date(),
): Record<string, AnswerEnvelope> {
  const visible = new Set(getVisibleQuestionKeys(definition, currentValues(answers)));
  const active = activeQuestionnaireDefinition(definition).filter((question) => visible.has(question.questionKey));
  if (active.length === 0 || active.some((question) => answers[question.questionKey]?.state !== "submitted")) {
    throw new QuestionnaireWorkflowError(409, "CSRM questionnaire is not submitted.", "QUESTIONNAIRE_NOT_SUBMITTED");
  }
  const timestamp = now.toISOString();
  return Object.fromEntries(active.map((question) => {
    const submitted = answers[question.questionKey];
    return [question.questionKey, { schemaVersion: 1 as const, value: submitted.value, state: "draft" as const, updatedAt: timestamp }];
  }));
}

export async function revertQuestionnaireToDraft(input: WorkflowInput): Promise<RecordValue> {
  let reason: string;
  try {
    reason = parseRevertReason(input.body, "CSRM questionnaire");
  } catch (error) {
    throw new QuestionnaireWorkflowError(400, error instanceof Error ? error.message : "CSRM questionnaire reversal data is invalid.");
  }
  return runQuestionnaireReversal(input, async (trx) => {
    /*
     * One instant for the draft answers, the reversal facts, the notification read they cause and (Phase 21, D-07) the
     * request's return to the questionnaire stage. The runner has taken the request row, then the questionnaire row
     * (F-I2); the recorder re-takes the held request row. A questionnaire without its request has no stage.
     */
    const now = input.now ?? new Date();
    const revertedAt = now.toISOString();
    const requestDocumentId = await requestDocumentIdOfQuestionnaire(input.strapi as unknown as StageRecordingStrapi, input.questionnaireDocumentId);
    const act = async () => {
      const { questionnaire, request, definition } = await loadReversalWorkflow(input);
      const drafts = buildDraftAnswerBatch(definition, answerMap(definition), now);
      await persistAnswers(input.strapi, definition, drafts);
      await input.strapi.documents("api::csrm-questionnaire.csrm-questionnaire").update({
        documentId: input.questionnaireDocumentId,
        data: {
          revertReason: reason,
          revertedAt,
          revertedBy: input.actorDocumentId as string,
        },
      });
      /*
       * Phase 19.1 (D-21): the answers are back in draft, whichever party returned them, so the analyst's submission
       * notification no longer waits. It is read on this transaction, so the reversal and the read commit together.
       */
      await readNotificationsOnReversal(trx as Knex.Transaction, {
        reversal: "revert-answers-to-draft",
        subjectDocumentId: input.questionnaireDocumentId,
        now,
      });
      return {
        ...questionnaire,
        assessmentRequest: request,
        revertReason: reason,
        revertedAt,
        revertedBy: input.actorDocumentId,
        questions: definition.map((question) => ({ ...question, helpText: helpTextOf(questionnaire, question.documentId), answer: drafts[question.questionKey] ?? null })),
      };
    };
    return requestDocumentId === null ? act() : withStageRecording(input.strapi as unknown as StageRecordingStrapi, {
      requestDocumentId, cause: "answers-returned-to-draft", actorDocumentId: input.actorDocumentId as string, at: now,
    }, act);
  });
}
