/*
 * The facts a request's stage is derived from (Phase 21 D-06, D-07; docs/contract-gaps/phase-21-stage-history.md, "The
 * Recorder, the Acts and the Lock Order"; 21-RESEARCH R1), read for the recorder inside the act's own transaction: the
 * Document Service joins the open transaction through Strapi's async context, so the facts are what the act's locks hold.
 *
 * - the request: `requestStatus` and `revertedAt` (a draft returned to its Requestor);
 * - its questionnaire: `releasedAt`, and `questionnaireState(questionnaire) === "submitted"` for the submitted answers;
 * - its assessment: released when the request status is `approved` or `closed` (`RELEASED_REQUEST_STATUSES`) or the
 *   assessment's release triple holds (`isReleased`); the participation gate `sharedWithParticipantsAt`; and the kind of
 *   its open round (`loadOpenResponseRound`, then `loadOpenAcceptanceRound`; at most one is open, 17.1 D-22).
 *
 * A request that does not exist has no facts (null), so it has no stage.
 */
import { RELEASED_REQUEST_STATUSES } from "../../api/csrm-assessment-request/services/collection-scope";
import { isReleased } from "../../api/csrm-assessment/services/assessment-workflow";
import { loadOpenAcceptanceRound } from "../../api/csrm-assessment/services/acceptance-round-fact";
import { loadOpenResponseRound } from "../../api/csrm-assessment/services/response-rounds";
import { questionnaireState } from "../../api/csrm-questionnaire/services/questionnaire-scope";
import { normalizeDateTime } from "../insights/utc-date";
import type { StageFacts } from "./stage-derivation";

type RecordValue = Record<string, unknown>;

export type StageFactsStrapi = {
  documents: (uid: string) => unknown;
};

const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSet(value: unknown): boolean {
  return value !== null && value !== undefined && value !== "";
}

/**
 * The request's stage facts, or null when the request does not exist. Call it inside the act's transaction, after the
 * request row is locked.
 */
export async function loadStageFacts(strapi: StageFactsStrapi, requestDocumentId: string): Promise<StageFacts | null> {
  const requests = strapi.documents(REQUEST_UID) as { findOne: (query: RecordValue) => Promise<RecordValue | null> };
  const request = await requests.findOne({
    documentId: requestDocumentId,
    // No fields list on the assessment: its participation gate is a private attribute (the notification service's read).
    populate: {
      questionnaire: { populate: { questions: true } },
      assessment: { populate: { approvedBy: { fields: ["documentId"] } } },
    },
  });
  if (!isRecord(request)) return null;
  const requestStatus = typeof request.requestStatus === "string" ? request.requestStatus : "";
  const questionnaire = isRecord(request.questionnaire) ? request.questionnaire : null;
  const assessment = isRecord(request.assessment) && typeof request.assessment.documentId === "string" ? request.assessment : null;

  let openRoundKind: StageFacts["openRoundKind"] = null;
  if (assessment !== null) {
    const assessmentDocumentId = assessment.documentId as string;
    if (await loadOpenResponseRound(strapi as never, assessmentDocumentId)) openRoundKind = "response";
    else if (await loadOpenAcceptanceRound(strapi as never, assessmentDocumentId)) openRoundKind = "acceptance";
  }
  const gate = assessment === null ? null : normalizeDateTime(assessment.sharedWithParticipantsAt);

  return {
    requestStatus,
    returnedToDraft: isSet(request.revertedAt),
    questionnaireReleased: questionnaire !== null && isSet(questionnaire.releasedAt),
    answersSubmitted: questionnaire !== null && questionnaireState(questionnaire) === "submitted",
    assessmentExists: assessment !== null,
    // Read at call time, never at module load: the request module graph imports this one back.
    released: (RELEASED_REQUEST_STATUSES as readonly string[]).includes(requestStatus) || (assessment !== null && isReleased(assessment)),
    openRoundKind,
    gateSetAt: gate === null ? null : gate.toISOString(),
  };
}

const QUESTIONNAIRE_UID = "api::csrm-questionnaire.csrm-questionnaire";
const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";

function relationDocumentId(value: unknown): string | null {
  if (typeof value === "string" && value.length > 0) return value;
  return isRecord(value) && typeof value.documentId === "string" && value.documentId.length > 0 ? value.documentId : null;
}

type DocumentFinder = { findOne: (query: RecordValue) => Promise<RecordValue | null> };

/**
 * The request a questionnaire belongs to, or null when the questionnaire or its link is missing (21-05). A
 * questionnaire's request is set when it is created and never changes (the premise of `lockQuestionnaireAndRequest`), so
 * the read is safe before the act's locks. It never refuses: each act keeps its own refusals.
 */
export async function requestDocumentIdOfQuestionnaire(strapi: StageFactsStrapi, questionnaireDocumentId: string): Promise<string | null> {
  if (typeof questionnaireDocumentId !== "string" || questionnaireDocumentId.length === 0) return null;
  const questionnaire = await (strapi.documents(QUESTIONNAIRE_UID) as DocumentFinder).findOne({
    documentId: questionnaireDocumentId,
    fields: ["documentId"],
    populate: { assessmentRequest: { fields: ["documentId"] } },
  });
  return isRecord(questionnaire) ? relationDocumentId(questionnaire.assessmentRequest) : null;
}

/**
 * The request an assessment belongs to, or null when the assessment or its link is missing (21-05; ruling 9). An act
 * that locks the request first reads it before its locks, then confirms it under them (409 ASSESSMENT_CHANGED). It never
 * refuses: each act keeps its own refusals.
 */
export async function requestDocumentIdOfAssessment(strapi: StageFactsStrapi, assessmentDocumentId: string): Promise<string | null> {
  if (typeof assessmentDocumentId !== "string" || assessmentDocumentId.length === 0) return null;
  const assessment = await (strapi.documents(ASSESSMENT_UID) as DocumentFinder).findOne({
    documentId: assessmentDocumentId,
    fields: ["documentId"],
    populate: { assessmentRequest: { fields: ["documentId"] } },
  });
  return isRecord(assessment) ? relationDocumentId(assessment.assessmentRequest) : null;
}
