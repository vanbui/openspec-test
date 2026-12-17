/*
 * Phase 17.1 acceptance rounds (D-19 to D-25, D-33, D-38, D-54, D-55; docs/contract-gaps/phase-17.1-acceptance-rounds-and-
 * decisions.md "Submission and Acceptance Rounds", "The Lock", "Fingerprints and Voids" and "Notifications").
 *
 * - "Submit final assessment" is the request's assigned human Security Analyst's act. Under Phase 13's request lock, then
 *   the assessment's serialisation and row lock (withAssignedAnalystAct: OWN_REQUEST, Phase 13's assignee rule, then the
 *   one editable guard, whose ACCEPTANCE_ROUND_OPEN refuses a second submission), it re-evaluates submission readiness
 *   in the transaction (SUBMISSION_NOT_READY with the outstanding items; PEER_APPROVAL_REQUIRED when the peer approval
 *   is the only one), refuses a 21st round (ACCEPTANCE_ROUND_LIMIT), then writes, in this order: round n of kind
 *   `acceptance` (max + 1 under the lock), Phase 17's gate pair when no round ever wrote it, one `void` row per active
 *   risk whose standing acts no longer match its decision fingerprint (cause `risk-changed`, voidRoundNumber n), every
 *   active risk's `acceptanceState` from deriveAcceptanceState (the single definition), then the notifications, one
 *   per recipient: `acceptance-requested`, or `decision-voided` for a decider whose acts were voided now, and
 *   `executive-approval-requested` per risk awaiting its executive approver. A refusal writes nothing.
 * - Phase 22 (22-07; D-01 item 6, D-11): the submission reads the configuration once, at the start of its transaction
 *   (round-criteria.ts's currentCriteria), re-checks readiness and sets the first states and notifications under it, and
 *   records it on the round as `criteria`, so the round's every act evaluates as it opened.
 * - The open acceptance round fact (loadOpenAcceptanceRound, acceptance-round-fact.ts) is what the guard's loaders
 *   attach, so every analyst content mutation by any route is refused while the round is open.
 */
import type { Knex } from "knex";
import { overlayReleaseBaselines } from "../../../csrm/treatment/release-baseline-overlay";

import { ACTIVE_RISK_FILTER, activeRisks, isActiveRisk } from "../../../csrm/active-risk";
import { deriveAcceptanceState, standingActs, type DecisionRowFacts } from "../../../csrm/acceptance/decision-sequence";
import {
  criteriaAppetite,
  criteriaBands,
  criteriaDifferFromCurrent,
  criteriaFor,
  criteriaReviewPolicy,
  currentCriteria,
  type RoundCriteriaV1,
} from "../../../csrm/configuration/round-criteria";
import { projectSubmissionReadiness, type ProjectedReadiness, type ReleaseAndCloseRiskFacts } from "../../../csrm/acceptance/readiness";
import { currentDecisionFingerprintOf } from "../../../csrm/decision-fingerprint";
import { utcToday } from "../../../csrm/insights/utc-date";
import { reviewPolicy } from "../../../csrm/review-policy";
import { riskAppetite, riskBands, scaleLabel, type RiskAppetite } from "../../../csrm/risk-scale";
import { parseOptionalContestText, SEND_BACK_MESSAGE_MAX_LENGTH, sendBackDecision, type ContestDecision, type ContestRefusalReason } from "../../../csrm/contest-rules";
import { contestViewerOf, countOwnOpenPointsInRound, loadParticipantProjection } from "../../csrm-contest-point/services/contest-points";
import { cutContestSnapshot, type ContestSnapshotValue } from "../../../csrm/contest-snapshot";
import type { SnapshotComparison } from "../../../csrm/snapshot-comparison";
import { parseReasonText } from "../../csrm-assessment-request/services/revert-reason";
import { readNotificationsOnReversal } from "../../csrm-notification/services/notification-repository";
import { notify, type NotificationEvent, type NotifyStrapi } from "../../csrm-notification/services/notification-service";
import { isHumanSecurityAnalyst } from "../../../policies/csrm-authorization";
import { withRequestLock } from "../../csrm-assessment-request/services/request-lock";
import type { StageRecordingStrapi } from "../../../csrm/stage-history/stage-recorder";
import { CSRM_ASSESSMENT_OPERATIONS } from "../operations";
import { ACCEPTANCE_ROUND_KIND, type OpenAcceptanceRound } from "./acceptance-round-fact";
import {
  projectAcceptanceRound,
  projectAcceptanceRoundSummary,
  decisionSnapshotIds,
  projectAcceptanceView,
  projectDecisionComparisons,
  RISK_DECISION_POPULATE,
  voidsIdsOf,
  type AcceptanceRoundSummaryView,
  type AcceptanceRoundView,
  type AcceptanceViewer,
} from "./acceptance-projection";
import {
  AcceptanceReadinessError,
  assignedAnalystRefusal,
  loadReviewContext,
  loadSubmissionFacts,
  outstandingItems,
  peerApproverStillEligible,
  projectReviewState,
  raisedTheRequest,
  reviewLogTakesEntry,
  withAssignedAnalystAct,
  type AssessmentReviewState,
  type AssessmentReviewStrapi,
  type ReviewCaller,
} from "./assessment-review";
import { allowedAcceptanceActions, type AssessmentAllowedAction } from "./assessment-scope";
import { loadOpenResponseRound } from "./response-rounds";
import { participantsOf, participationFactsFrom, type ParticipantPart } from "../../../csrm/assessment-participation";
import {
  AssessmentWorkflowError,
  assertActorNotExecutiveApprover,
  assertActorNotRiskOwner,
  assertAssessmentEditable,
  assertAssessmentEditableForAcceptanceRecall,
  isMutableAssessment,
  projectReleaseReadiness,
  releaseReadinessRoundFacts,
  withAssessmentLock,
} from "./assessment-workflow";
import { findReadableAssessment, isReleasedAssessment } from "./released-assessment-read";
import { instant, personOf, relationId } from "./response-stage-helpers";

export { loadOpenAcceptanceRound, type OpenAcceptanceRound } from "./acceptance-round-fact";

type RecordValue = Record<string, unknown>;

/** The most acceptance rounds one assessment holds (record 2, "Bounds"). */
export const ACCEPTANCE_ROUND_MAX = 20;
/** The submission message's bound after trimming (D-21). */
export const ACCEPTANCE_MESSAGE_MAX_LENGTH = 2000;

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";
const RISK_UID = "api::csrm-risk.csrm-risk";
const DECISION_UID = "api::csrm-risk-decision.csrm-risk-decision";
const SUBMIT_INVALID = "CSRM acceptance round data is invalid.";
/* Plain text: no control character but a tab, line feed or carriage return. */
const DISALLOWED_CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u;
/*
 * The read bound on one assessment's decision rows. It is not a ceiling the bounds guarantee: MAX_ASSESSMENT_RISKS
 * (1,000) risks, ACCEPTANCE_ROUND_MAX (20) rounds and DECISION_REVISION_MAX (20) revisions per actor per risk per round
 * allow far more rows than this. So the read fails closed past it (code review BW-05): every rule that reads the rows
 * decides on the whole history or not at all, and never on one missing its newest rows.
 */
const DECISION_ROWS_READ_LIMIT = 100_000;

type Documents = {
  findOne: (query: RecordValue) => Promise<RecordValue | null>;
  findMany: (query: RecordValue) => Promise<RecordValue[]>;
  create: (query: { data: RecordValue }) => Promise<RecordValue>;
  update: (query: { documentId: string; data: RecordValue }) => Promise<RecordValue>;
  count: (query: RecordValue) => Promise<number>;
};
type DocumentReader = { documents: (uid: string) => unknown };
const documents = (strapi: DocumentReader, uid: string): Documents => strapi.documents(uid) as Documents;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 255;
}

function invalid(): never {
  throw new AssessmentWorkflowError(400, SUBMIT_INVALID);
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The decision-scope reads
 * ------------------------------------------------------------------------------------------------------------------- */

const ID_ONLY = { fields: ["documentId"] } as const;

/**
 * Every relation the decision scope names, populated to its documentId (decision-fingerprint.ts reads a relation as its
 * documentId, so an unpopulated one would read as null and move every fingerprint). Every reader that compares a
 * decision's fingerprint with its risk's current one loads the risk with this set.
 */
export const DECISION_SCOPE_POPULATE = {
  riskOwner: ID_ONLY,
  executiveApprover: ID_ONLY,
  treatmentOwner: ID_ONLY,
  riskType: ID_ONLY,
  informationSystemImpacted: ID_ONLY,
  informationAssetImpacted: ID_ONLY,
  controlImplementations: { populate: { control: ID_ONLY, controlOwner: ID_ONLY } },
} as const;

/** The assessment's active risks as the decision scope reads them (the one active-risk rule), in risk-number order. */
export async function loadDecisionScopeRisks(strapi: DocumentReader, assessmentDocumentId: string): Promise<RecordValue[]> {
  return documents(strapi, RISK_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } }, ...ACTIVE_RISK_FILTER },
    populate: DECISION_SCOPE_POPULATE,
    sort: ["riskNumber:asc"],
    limit: 1_000,
  });
}

/** A stored decision row with the rules' facts beside its relations (decision-sequence.ts's DecisionRowFacts). */
export type StoredDecisionRow = DecisionRowFacts & { riskId: string; row: RecordValue };

/** One stored row as the decision rules read it; a row the rules cannot read fails closed. */
export function decisionRowFactsOf(row: RecordValue): StoredDecisionRow {
  const id = relationId(row.documentId);
  const riskId = relationId(row.risk);
  const act = row.act;
  if (id === null || riskId === null || (act !== "decide" && act !== "propose" && act !== "approve" && act !== "void")) {
    throw new Error("CSRM risk decision state is malformed.");
  }
  const part = row.part === "risk-owner" || row.part === "executive-approver" ? row.part : null;
  const choice = row.choice === "Accept" || row.choice === "Treat" ? row.choice : null;
  const roundNumber = isRecord(row.round) && Number.isSafeInteger(row.round.number) ? row.round.number as number : 0;
  return {
    id,
    riskId,
    row,
    act,
    part,
    actorId: relationId(row.actor),
    choice,
    revision: Number.isSafeInteger(row.revision) ? row.revision as number : 1,
    supersedesId: relationId(row.supersedes),
    approvesId: relationId(row.approves),
    voidsIds: act === "void" ? voidsIdsOf(row.voids) : null,
    fingerprint: typeof row.fingerprint === "string" ? row.fingerprint : null,
    fingerprintVersion: Number.isSafeInteger(row.fingerprintVersion) ? row.fingerprintVersion as number : null,
    roundNumber,
    reviewDate: typeof row.reviewDate === "string" ? row.reviewDate.slice(0, 10) : null,
    recordedAt: typeof row.recordedAt === "string" ? row.recordedAt : row.recordedAt instanceof Date ? row.recordedAt.toISOString() : "",
  };
}

/**
 * Every decision row of the assessment, oldest first, read in the caller's transaction when it has one. A history
 * beyond DECISION_ROWS_READ_LIMIT throws, so the act's transaction rolls back rather than decide on a truncated history.
 */
export async function loadDecisionRows(strapi: DocumentReader, assessmentDocumentId: string): Promise<RecordValue[]> {
  const rows = await documents(strapi, DECISION_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } } },
    populate: RISK_DECISION_POPULATE,
    sort: ["recordedAt:asc", "id:asc"],
    limit: DECISION_ROWS_READ_LIMIT + 1,
  });
  if (rows.length > DECISION_ROWS_READ_LIMIT) throw new Error("CSRM assessment decision rows exceed the read bound.");
  return rows;
}


/** Whether a standing act still matches its risk: its fingerprint equals the risk's under the act's own version. */
function stillMatches(act: DecisionRowFacts, current: (version: number) => string): boolean {
  return typeof act.fingerprint === "string" && typeof act.fingerprintVersion === "number" && act.fingerprint === current(act.fingerprintVersion);
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Submit final assessment (D-19 to D-22, D-33, D-38, D-54)
 * ------------------------------------------------------------------------------------------------------------------- */

/** The closed submit body: none, `{}` or `{ message }`, the message plain text of at most 2,000 characters after trim. */
export function parseSubmitFinalAssessment(body: unknown): { message: string | null } {
  if (body === undefined || body === null) return { message: null };
  if (!isRecord(body) || Object.keys(body).some((key) => key !== "message")) invalid();
  if (body.message === undefined || body.message === null) return { message: null };
  if (typeof body.message !== "string") invalid();
  const message = body.message.trim();
  if (message.length > ACCEPTANCE_MESSAGE_MAX_LENGTH || DISALLOWED_CONTROL.test(message)) invalid();
  return { message: message.length === 0 ? null : message };
}

const ROUND_PEOPLE_POPULATE = { openedBy: { fields: ["documentId", "displayName"] }, closedBy: { fields: ["documentId", "displayName"] } } as const;

async function projectedRound(strapi: DocumentReader, roundDocumentId: string): Promise<AcceptanceRoundView> {
  const round = await documents(strapi, ROUND_UID).findOne({ documentId: roundDocumentId, populate: ROUND_PEOPLE_POPULATE });
  if (!round) throw new Error("CSRM acceptance round was not found after its write.");
  return projectAcceptanceRound(round);
}

/* What one risk of the new round holds after the voids: its state, its deciders, and what the round asks of whom. */
type RiskOutcome = {
  riskId: string;
  ownerId: string | null;
  approverId: string | null;
  state: ReturnType<typeof deriveAcceptanceState>;
  /** The deciders whose acts on this risk this submission voided. */
  voidedActors: ReadonlySet<string>;
  /** For a risk awaiting its executive approver: the owner's standing act the approver acts on. */
  awaitedActId: string | null;
};

/* One person told at the round's opening, in one part, with their counts. */
type Recipient = { part: "requestor" | "risk-owner" | "executive-approver"; awaiting: Set<string>; voided: Set<string> };

/**
 * The recipients at opening (record 2, "Notifications"): a risk owner with risks awaiting them gets
 * `acceptance-requested` with their count, or `decision-voided` (voided and new counts) when any of their acts on them
 * was voided now, never both; an executive approver whose act was voided now gets `decision-voided` in their part. The
 * Requestor is told in the requestor part (Phase 17 D-57's rule). `notify` drops the actor, the service identity and
 * inactive users.
 */
function recipientsAtOpening(outcomes: readonly RiskOutcome[], requestorId: string | null): Map<string, Recipient> {
  const recipients = new Map<string, Recipient>();
  const recipient = (personId: string, part: Recipient["part"]): Recipient => {
    const held = recipients.get(personId) ?? { part, awaiting: new Set<string>(), voided: new Set<string>() };
    // A person told as a decider of the owner's part keeps it; the executive approver part is theirs only otherwise.
    if (held.part === "executive-approver" && part !== "executive-approver") held.part = part;
    recipients.set(personId, held);
    return held;
  };
  for (const outcome of outcomes) {
    if (outcome.state === "awaiting-owner" && outcome.ownerId !== null) {
      const held = recipient(outcome.ownerId, outcome.ownerId === requestorId ? "requestor" : "risk-owner");
      held.awaiting.add(outcome.riskId);
      if (outcome.voidedActors.has(outcome.ownerId)) held.voided.add(outcome.riskId);
    }
    if (outcome.approverId !== null && outcome.voidedActors.has(outcome.approverId)) {
      recipient(outcome.approverId, "executive-approver").voided.add(outcome.riskId);
    }
  }
  return recipients;
}

/**
 * "Submit final assessment" (POST /api/v1/risk_assessments/{assessmentId}/acceptance_rounds, body `{ message? }`):
 * opens acceptance round n as the request's assigned analyst and answers the round (201). Refusals, in order: 400 for
 * the body, 404, OWN_REQUEST, REQUEST_UNASSIGNED, NOT_ASSIGNED_ANALYST, the guard's (ASSESSMENT_NOT_MUTABLE,
 * RESPONSE_ROUND_OPEN, ACCEPTANCE_ROUND_OPEN, ACTOR_IS_RISK_OWNER, ACTOR_IS_EXECUTIVE_APPROVER), PEER_APPROVAL_REQUIRED
 * or SUBMISSION_NOT_READY with the outstanding items, then ACCEPTANCE_ROUND_LIMIT beyond 20 rounds.
 */
export async function submitFinalAssessment(input: {
  strapi: AssessmentReviewStrapi;
  assessmentDocumentId: string;
  caller: ReviewCaller;
  body: unknown;
  now?: () => Date;
}): Promise<AcceptanceRoundView> {
  const { message } = parseSubmitFinalAssessment(input.body);
  const { strapi, assessmentDocumentId, caller } = input;
  // Phase 21 (D-07): read at call time, because the stage history's fact reader imports this module.
  const { withStageRecording } = await import("../../../csrm/stage-history/stage-recorder");
  return withAssignedAnalystAct(strapi, {
    assessmentDocumentId,
    caller,
    act: async ({ requestDocumentId, transaction, assessment }) => {
      const now = (input.now ?? (() => new Date()))();
      // 22-07 (D-11): the configuration, read once; the re-check, the first states and the round's record all use it.
      const criteria = currentCriteria(now);
      const appetite = criteriaAppetite(criteria);
      // D-19, D-21: readiness is re-evaluated here, in the transaction, from what the locks hold.
      const readiness = projectSubmissionReadiness(await loadSubmissionFacts(strapi, assessmentDocumentId), {
        appetite, policy: criteriaReviewPolicy(criteria), bands: criteriaBands(criteria),
      });
      if (!readiness.ready) {
        const items = outstandingItems(readiness);
        if (items.length === 1 && items[0].scope === "assessment" && items[0].key === "peerApproval") {
          throw new AssessmentWorkflowError(409, "CSRM assessment needs its peer approval before it is submitted.", "PEER_APPROVAL_REQUIRED");
        }
        throw new AcceptanceReadinessError("CSRM assessment is not ready to submit for acceptance.", "SUBMISSION_NOT_READY", items);
      }
      // Pitfall 23: the number is computed under the assessment's lock, so two submissions never share it.
      const rounds = documents(strapi, ROUND_UID);
      const [latest] = await rounds.findMany({
        filters: { assessment: { documentId: { $eq: assessmentDocumentId } }, kind: { $eq: ACCEPTANCE_ROUND_KIND } },
        fields: ["number"], sort: ["number:desc"], limit: 1,
      });
      const highest = latest && Number.isSafeInteger(latest.number) ? latest.number as number : 0;
      if (highest >= ACCEPTANCE_ROUND_MAX) {
        throw new AssessmentWorkflowError(409, "CSRM assessment has had its 20 acceptance rounds.", "ACCEPTANCE_ROUND_LIMIT");
      }
      const number = highest + 1;
      const openedAt = now.toISOString();
      /*
       * Phase 21 (D-05, D-07, D-10): the submission is the request's entry to the acceptance stage, recorded at the
       * round's openedAt with the round, in this transaction under the request lock (the recorder re-takes the held row).
       */
      let openedRoundId: string | null = null;
      return withStageRecording(strapi as unknown as StageRecordingStrapi, {
        requestDocumentId, cause: "final-assessment-submitted", actorDocumentId: caller.documentId, at: now,
        roundDocumentId: () => openedRoundId,
      }, async () => {

        // 1. The round, the submission record (G-15).
        const round = await rounds.create({ data: {
          assessment: assessmentDocumentId, kind: ACCEPTANCE_ROUND_KIND, number, openedAt, openedBy: caller.documentId, message, criteria,
        } });
        const roundDocumentId = relationId(round.documentId);
        if (!roundDocumentId) throw new Error("CSRM acceptance round was not created.");
        openedRoundId = roundDocumentId;

        // 2. Phase 17's gate pair, when no round ever wrote it (Phase 17 D-11; ASSESS-22 criterion 1).
        const facts = participationFactsFrom(assessment, isReleasedAssessment);
        if (!facts) throw new Error("CSRM assessment participation facts are malformed.");
        if (facts.sharedWithParticipantsAt === null) {
          await documents(strapi, ASSESSMENT_UID).update({
            documentId: assessmentDocumentId,
            data: { sharedWithParticipantsAt: openedAt, sharedWithParticipantsBy: caller.documentId },
          });
        }

        // 3. The voids (D-38): each active risk's standing acts that no longer match it, in one void row per risk.
        const risks = activeRisks(await loadDecisionScopeRisks(strapi, assessmentDocumentId)).filter(isRecord);
        const rows = (await loadDecisionRows(strapi, assessmentDocumentId)).map(decisionRowFactsOf);
        const outcomes: RiskOutcome[] = [];
        for (const risk of risks) {
          const riskId = relationId(risk.documentId);
          if (riskId === null || !isActiveRisk(risk)) continue;
          // 18-REVIEW BS-02 (E-12 decision 3): the stored rating read through readScaleValue, as readiness reads it.
          const rating = scaleLabel("rating", risk.residualRating);
          if (rating === null) throw new Error("CSRM assessment Risk rating is malformed.");
          const current = currentDecisionFingerprintOf(risk);
          const own: DecisionRowFacts[] = rows.filter((row) => row.riskId === riskId);
          const changed = standingActs(own).filter((act) => !stillMatches(act, current));
          const voidedActors = new Set(changed.map((act) => act.actorId).filter((id): id is string => id !== null));
          if (changed.length > 0) {
            const voidRow = await documents(strapi, DECISION_UID).create({ data: {
              risk: riskId,
              assessment: assessmentDocumentId,
              round: roundDocumentId,
              actor: caller.documentId,
              act: "void",
              voids: changed.map((act) => act.id),
              voidCause: "risk-changed",
              voidRoundNumber: number,
              recordedAt: openedAt,
            } });
            own.push({
              id: String(voidRow.documentId), act: "void", part: null, actorId: caller.documentId, choice: null, revision: 1,
              supersedesId: null, approvesId: null, voidsIds: changed.map((act) => act.id), fingerprint: null, fingerprintVersion: null,
              roundNumber: number, reviewDate: null, recordedAt: openedAt,
            });
          }
          // 4. The cached state, from the one derivation over the rows as they now stand (D-33).
          const state = deriveAcceptanceState({ rating, rows: own, currentFingerprint: current, appetite });
          await documents(strapi, RISK_UID).update({ documentId: riskId, data: { acceptanceState: state } });
          const awaited = state === "awaiting-executive"
            ? standingActs(own).find((act) => act.part === "risk-owner" && stillMatches(act, current)) ?? null
            : null;
          outcomes.push({
            riskId,
            ownerId: relationId(risk.riskOwner),
            approverId: relationId(risk.executiveApprover),
            state,
            voidedActors,
            awaitedActId: awaited?.id ?? null,
          });
        }

        // Phase 17.2 (D-18): the rework is submitted, so no return waits on anyone any more: the assigned analyst's and every
        // participant's unread assessment-returned on the assessment are read, before this round's notifications are written.
        await readNotificationsOnReversal(transaction as Knex.Transaction, { reversal: "submit-final-assessment", subjectDocumentId: assessmentDocumentId, now });

        // 5. The notifications, one per recipient, in the round's transaction (D-54, D-55).
        const base = { actorDocumentId: caller.documentId, requestDocumentId, assessmentDocumentId, roundNumber: number, at: now } as const;
        const tell = (event: Omit<NotificationEvent, keyof typeof base>) => notify(strapi as unknown as NotifyStrapi, { ...base, ...event } as NotificationEvent);
        for (const [personId, recipient] of recipientsAtOpening(outcomes, facts.requestorId)) {
          const participants = [{ documentId: personId, part: recipient.part }];
          if (recipient.voided.size > 0) {
            const newCount = [...recipient.awaiting].filter((riskId) => !recipient.voided.has(riskId)).length;
            await tell({ kind: "decision-voided", participants, acceptance: { voidedCount: recipient.voided.size, newCount } });
          } else if (recipient.awaiting.size > 0) {
            await tell({ kind: "acceptance-requested", participants, acceptance: { riskCount: recipient.awaiting.size } });
          }
        }
        for (const outcome of outcomes) {
          if (outcome.state !== "awaiting-executive" || outcome.approverId === null || outcome.awaitedActId === null) continue;
          await tell({ kind: "executive-approval-requested", executiveApproverDocumentId: outcome.approverId, acceptance: { decisionId: outcome.awaitedActId } });
        }
        return projectedRound(strapi, roundDocumentId);
      });
    },
  });
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Recall round {n} (D-25)
 * ------------------------------------------------------------------------------------------------------------------- */

/** The recall's round number, a whole number from the path, and its closed body `{ reason }` (parseReasonText, 1 to 500). */
export function parseAcceptanceRecall(roundNumber: unknown, body: unknown): { roundNumber: number; reason: string } {
  if (typeof roundNumber !== "string" || !/^[1-9][0-9]{0,8}$/u.test(roundNumber)) invalid();
  if (!isRecord(body) || Object.keys(body).length !== 1 || !("reason" in body)) invalid();
  const reason = parseReasonText(body.reason);
  if (reason === null) invalid();
  return { roundNumber: Number(roundNumber), reason };
}

/**
 * Every participant a recall tells (record 2, "Notifications": every participant, in their part): the Requestor and each
 * current owner of an active risk, as the participation module enumerates them, then each named executive approver of
 * an active risk who is neither. `notify` drops the actor, the service identity and inactive users.
 */
function recallRecipients(assessment: RecordValue): Array<{ documentId: string; part: "requestor" | "risk-owner" | "executive-approver" }> {
  const facts = participationFactsFrom(assessment, isReleasedAssessment);
  if (!facts) throw new Error("CSRM assessment participation facts are malformed.");
  // 17.1-08 (D-18): the participation module names the executive approvers too, each in their first part.
  return participantsOf(facts).map((participant) => ({
    documentId: participant.personId,
    part: participant.parts.includes("requestor") ? "requestor" : participant.parts.includes("risk-owner") ? "risk-owner" : "executive-approver",
  }));
}

/**
 * "Recall round {n}" (POST /api/v1/risk_assessments/{assessmentId}/acceptance_rounds/{roundNumber}/recall, body
 * `{ reason }`; D-25): the request's assigned analyst closes the open acceptance round as `recalled` with its reason, by
 * and when, under the request lock then the assessment's serialisation and row lock. Nothing is written on any decision
 * or acceptanceState: the acts stand provisionally until the next submission compares them (D-38). Every participant's
 * unread round-scoped requests, and the analyst's recorded-decision notices, are read (the `recall-acceptance-round`
 * reversal), and every participant is told `acceptance-round-recalled`. Refusals, in order: 400 for the number or the
 * body, 404, OWN_REQUEST, REQUEST_UNASSIGNED, NOT_ASSIGNED_ANALYST, the guard's recall variant (ASSESSMENT_NOT_MUTABLE,
 * RESPONSE_ROUND_OPEN, ACTOR_IS_RISK_OWNER, ACTOR_IS_EXECUTIVE_APPROVER), then ACCEPTANCE_ROUND_NOT_OPEN when
 * `roundNumber` is not the open acceptance round. Editing is open again, and the next submission needs a fresh review
 * (record 1's currency: a review before the recall is `reviewed-before-recall`). Since 17.2-05 the close runs through
 * closeAcceptanceRoundAndReopen, which send back shares; recall keeps its wrapper, guard variant, checks and reason.
 */
export async function recallAcceptanceRound(input: {
  strapi: AssessmentReviewStrapi;
  assessmentDocumentId: string;
  roundNumber: unknown;
  caller: ReviewCaller;
  body: unknown;
  now?: () => Date;
}): Promise<AcceptanceRoundView> {
  const { roundNumber, reason } = parseAcceptanceRecall(input.roundNumber, input.body);
  const { strapi, assessmentDocumentId, caller } = input;
  return withAssignedAnalystAct(strapi, {
    assessmentDocumentId,
    caller,
    guard: "acceptance-recall",
    act: async ({ requestDocumentId, transaction, assessment }) => {
      const open = assessment.openAcceptanceRound as OpenAcceptanceRound | null;
      if (!open || open.number !== roundNumber) {
        throw new AssessmentWorkflowError(409, "CSRM acceptance round is not the open round.", "ACCEPTANCE_ROUND_NOT_OPEN");
      }
      // 17.2-05 (D-11, D-18; ruling 13): the close, its reversal read and acceptance-round-recalled run on the path send
      // back shares; the reason was bounded 1 to 500 by parseAcceptanceRecall before any of it.
      return closeAcceptanceRoundAndReopen({
        strapi,
        transaction,
        requestDocumentId,
        assessmentDocumentId,
        assessment,
        round: open,
        outcome: "recalled",
        actor: caller.documentId,
        actorParts: [],
        text: reason,
        now: (input.now ?? (() => new Date()))(),
      });
    },
  });
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The one closing path of an early close: recall and send back (17.1 D-25; 17.2 D-11, D-18)
 * ------------------------------------------------------------------------------------------------------------------- */

/** How an acceptance round closes early: recalled by the assigned analyst, or returned by a risk owner or approver. */
export type EarlyCloseOutcome = "recalled" | "returned";

/**
 * Closes the open acceptance round early, the one writer of a `recalled` or `returned` outcome (17.1 D-25; record
 * "Sending Back and Readiness"; the static test acceptance-round-close.unit.test.ts proves no other path writes either).
 * It is called only inside an open withAssessmentLock transaction that holds the request lock first (Phase 21 ruling 9):
 * recall passes withAssignedAnalystAct's act context (`requestDocumentId`, `transaction`, `assessment`), send back, under
 * withRequestLock then withAssessmentLock, its `trx` and the request it read before the locks and confirmed on the
 * locked assessment. In that transaction, in this order (Phase 21: recorded as the request's entry to rework):
 * 1. the round, through the Document Service: `outcome`, `outcomeReason` (`text`, which each caller bounds before the
 *    call: recall's reason 1 to 500, send back's message at most 2,000; ruling 13), `closedAt` from `now`, `closedBy`,
 *    and on `returned` only `closedByParts` `{ schemaVersion: 1, parts }`;
 * 2. nothing on any decision row, acceptanceState or review fact: decisions stand while their risks stay unchanged
 *    (17.1 D-38), and the review stops being current by the currency rule, because it was recorded before this close;
 * 3. the recall's reversal read for both outcomes (D-18): every participant's unread round-scoped requests and the
 *    analyst's recorded-decision notices (`recall-acceptance-round`);
 * 4. on `recalled`, every participant told `acceptance-round-recalled` (17.1's behaviour, unchanged); on `returned`
 *    (17.2-09, D-17), the assigned analyst and every participant but the sender told `assessment-returned`.
 * Reopening is no separate write: the round's `closedAt` makes `openAcceptanceRound` read null under the next lock, so
 * the editable guard lets edits through again. Release and close's `completed` close stays outside this path.
 */
export async function closeAcceptanceRoundAndReopen(input: {
  strapi: AssessmentReviewStrapi;
  transaction: unknown;
  requestDocumentId: string;
  assessmentDocumentId: string;
  assessment: RecordValue;
  round: OpenAcceptanceRound;
  outcome: EarlyCloseOutcome;
  actor: string;
  actorParts: readonly ParticipantPart[];
  text: string | null;
  now: Date;
}): Promise<AcceptanceRoundView> {
  const { strapi, transaction, requestDocumentId, assessmentDocumentId, assessment, round, outcome, actor, now } = input;
  const closedAt = now.toISOString();
  // Phase 21 (D-07): read at call time, because the stage history's fact reader imports this module.
  const { withStageRecording } = await import("../../../csrm/stage-history/stage-recorder");
  /*
   * Phase 21 (D-05, D-07, D-10; F-I4): an early close is the request's entry to rework, recorded at the round's closedAt
   * with the round, as the recaller or the sending participant. Both callers hold the request lock first (ruling 9), so
   * the recorder re-takes the held request row inside this transaction.
   */
  return withStageRecording(strapi as unknown as StageRecordingStrapi, {
    requestDocumentId,
    cause: outcome === "recalled" ? "acceptance-round-recalled" : "acceptance-round-returned",
    actorDocumentId: actor,
    at: now,
    roundDocumentId: round.documentId,
  }, async () => {
    await documents(strapi, ROUND_UID).update({
      documentId: round.documentId,
      data: {
        outcome,
        outcomeReason: input.text,
        closedAt,
        closedBy: actor,
        ...(outcome === "returned" ? { closedByParts: { schemaVersion: 1, parts: [...input.actorParts] } } : {}),
      },
    });
    // 19.1 D-21 (record 2, "Notifications"), 17.2 D-18: nobody's decision waits in this round any more.
    await readNotificationsOnReversal(transaction as Knex.Transaction, { reversal: "recall-acceptance-round", subjectDocumentId: assessmentDocumentId, now });
    if (outcome === "recalled") {
      await notify(strapi as unknown as NotifyStrapi, {
        kind: "acceptance-round-recalled",
        actorDocumentId: actor,
        requestDocumentId,
        assessmentDocumentId,
        roundNumber: round.number,
        participants: recallRecipients(assessment),
        at: now,
      });
    } else {
      // 17.2 D-17: the assigned analyst (the returned-participants rule) and every participant in their part; notify drops
      // the sender, so a failure here fails the close and the reads with it.
      await notify(strapi as unknown as NotifyStrapi, {
        kind: "assessment-returned",
        actorDocumentId: actor,
        requestDocumentId,
        assessmentDocumentId,
        roundNumber: round.number,
        participants: recallRecipients(assessment),
        at: now,
      });
    }
    return projectedRound(strapi, round.documentId);
  });
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Send back (D-11, D-19)
 * ------------------------------------------------------------------------------------------------------------------- */

/**
 * The send back's round number, a whole number from the path, and its closed body: none, `{}` or `{ message }`, the
 * message optional plain text of at most SEND_BACK_MESSAGE_MAX_LENGTH (2,000) after trim, blank reading as none.
 */
export function parseReturnAcceptanceRound(roundNumber: unknown, body: unknown): { roundNumber: number; message: string | null } {
  if (typeof roundNumber !== "string" || !/^[1-9][0-9]{0,8}$/u.test(roundNumber)) invalid();
  if (body === undefined || body === null) return { roundNumber: Number(roundNumber), message: null };
  if (!isRecord(body) || Object.keys(body).some((key) => key !== "message")) invalid();
  const message = parseOptionalContestText(body.message, SEND_BACK_MESSAGE_MAX_LENGTH);
  if (!message.ok) invalid();
  return { roundNumber: Number(roundNumber), message: message.text };
}

/* The send back's refusals, each a server message with its closed reason (never UI copy: the web has its own). */
const SEND_BACK_REFUSAL_MESSAGES: Readonly<Partial<Record<ContestRefusalReason, string>>> = Object.freeze({
  NOT_A_PARTICIPANT: "CSRM assessment can be sent back only by one of its participants.",
  SEND_BACK_NOT_PERMITTED: "CSRM assessment can be sent back only by a risk owner or executive approver.",
  ASSESSMENT_NOT_MUTABLE: "CSRM assessment is not mutable.",
  ACCEPTANCE_ROUND_NOT_OPEN: "CSRM assessment has no acceptance round open.",
  ACCEPTANCE_ROUND_CHANGED: "CSRM acceptance round has changed since it was read.",
  SEND_BACK_NEEDS_OPEN_POINT: "CSRM assessment can be sent back only with an open contest point of yours in the round.",
});

/* Throws sendBackDecision's refusal before anything is written, or returns when it allows the send back. */
function enforceSendBack(decision: ContestDecision): void {
  if (decision.allowed) return;
  if (decision.status === 404) notFound();
  const message = decision.reason === null ? undefined : SEND_BACK_REFUSAL_MESSAGES[decision.reason];
  if (decision.reason === null || message === undefined) throw new AssessmentWorkflowError(decision.status === 400 ? 400 : 403, "CSRM FunctionAPI access is denied.");
  throw new AssessmentWorkflowError(decision.status, message, decision.reason);
}

/** The caller of a send back: the resolved IdamBox User's documentId and the identity the policy resolved. */
export type SendBackCaller = { documentId: string; identity: unknown };

/**
 * "Send back" (POST /api/v1/risk_assessments/{assessmentId}/acceptance_rounds/{roundNumber}/return, body
 * `{ message? }`; D-11): a current risk owner or executive approver of the assessment with an open contest point of
 * their own in the open round closes it as `returned`, with themselves, their participant parts, the time and the
 * message, through closeAcceptanceRoundAndReopen. Phase 21 (ruling 9; F-B9; R-08-37): it runs under the request's lock
 * (withRequestLock, in withAssignedAnalystAct's order but never through it: its caller rules are the assigned analyst's),
 * then the assessment's serialisation and row lock, and never through the editable guard (the open round would refuse
 * it); an assessment whose request changed since it was read before the locks is 409 ASSESSMENT_CHANGED. Refusals, each
 * before any write and in
 * sendBackDecision's order: 400 for the number or the body; the policy's 403 for the service identity; then, under the
 * lock, 404 for a caller who may not read the assessment, 403 NOT_A_PARTICIPANT (an analyst taking no part), 403
 * SEND_BACK_NOT_PERMITTED (a participant who owns and approves no risk), 409 ASSESSMENT_NOT_MUTABLE, 409
 * ACCEPTANCE_ROUND_NOT_OPEN, 409 ACCEPTANCE_ROUND_CHANGED, then 409 SEND_BACK_NEEDS_OPEN_POINT when no point the
 * caller raised in that round is `open` (another participant's does not count, nor an answered one). An assessment
 * without its request (only stored data reaches it, BR-04) is checked under the lock before anything else: nobody can
 * be its participant, so a caller who is not a human Security Analyst may not read it and gets the missing record's
 * 404, and a human Security Analyst, who may, gets 409 ASSESSMENT_RECORD_UNAVAILABLE, as recall's guard answers it.
 */
export async function returnAcceptanceRound(input: {
  strapi: AssessmentReviewStrapi;
  assessmentDocumentId: string;
  roundNumber: unknown;
  caller: SendBackCaller;
  body: unknown;
  now?: () => Date;
}): Promise<AcceptanceRoundView> {
  const { roundNumber, message } = parseReturnAcceptanceRound(input.roundNumber, input.body);
  const { strapi, assessmentDocumentId, caller } = input;
  if (!isId(assessmentDocumentId) || !isRecord(caller) || !isId(caller.documentId)) notFound();
  const isHumanAnalyst = await isHumanSecurityAnalyst(strapi as never, caller.identity, CSRM_ASSESSMENT_OPERATIONS.findOne);
  /*
   * Phase 21 ruling 9: the request's lock first, as every stage-changing act takes it. The request is read before the
   * locks and confirmed under them. An assessment without its request (BR-04) or no assessment reads null: the one
   * assessment lock then runs alone, and its refusals below answer as before, writing nothing.
   */
  const { requestDocumentIdOfAssessment } = await import("../../../csrm/stage-history/stage-facts");
  const readRequestDocumentId = await requestDocumentIdOfAssessment(strapi as never, assessmentDocumentId);
  const underTheRequestLock = <T>(work: () => Promise<T>): Promise<T> => (readRequestDocumentId === null
    ? work()
    : withRequestLock(strapi as never, readRequestDocumentId, () => work()));
  return underTheRequestLock(() => withAssessmentLock(strapi as never, assessmentDocumentId, async ({ assessment, trx }) => {
    const requestDocumentId = isRecord(assessment.assessmentRequest) ? relationId(assessment.assessmentRequest.documentId) : null;
    if (requestDocumentId === null) {
      if (!isHumanAnalyst) notFound();
      throw new AssessmentWorkflowError(409, "CSRM assessment edit transition is invalid.", "ASSESSMENT_RECORD_UNAVAILABLE");
    }
    // Ruling 9: the assessment moved to another request since it was read, so the lock held is not its request's.
    if (requestDocumentId !== readRequestDocumentId) {
      throw new AssessmentWorkflowError(409, "CSRM assessment edit transition is invalid.", "ASSESSMENT_CHANGED");
    }
    const viewer = contestViewerOf(assessment, caller.documentId, isHumanAnalyst);
    const open = (assessment.openAcceptanceRound ?? null) as OpenAcceptanceRound | null;
    const facts = {
      viewer: {
        isServiceIdentity: false,
        mayRead: viewer.mayRead,
        isParticipant: viewer.isParticipant,
        isRiskOwnerOrApprover: viewer.isRiskOwnerOnAssessment || viewer.isExecutiveApproverOnAssessment,
      },
      released: !isMutableAssessment(assessment),
      openRoundNumber: open?.number ?? null,
      roundNumberSeen: roundNumber,
    };
    // Participation, mutability and the round first: the caller's points are counted only for a caller they admit.
    enforceSendBack(sendBackDecision({ ...facts, ownOpenPointsInRound: 1 }));
    const round = open as OpenAcceptanceRound;
    const ownOpenPointsInRound = await countOwnOpenPointsInRound(strapi as never, { assessmentDocumentId, roundDocumentId: round.documentId, callerId: caller.documentId });
    enforceSendBack(sendBackDecision({ ...facts, ownOpenPointsInRound }));
    return closeAcceptanceRoundAndReopen({
      strapi,
      transaction: trx,
      requestDocumentId,
      assessmentDocumentId,
      assessment,
      round,
      outcome: "returned",
      actor: caller.documentId,
      actorParts: viewer.participantParts,
      text: message,
      now: (input.now ?? (() => new Date()))(),
    });
  }));
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The acceptance read (D-22, D-47 as amended)
 * ------------------------------------------------------------------------------------------------------------------- */

/** The caller of the acceptance read: the resolved IdamBox User's documentId and the identity the policy resolved. */
export type AcceptanceReader = { documentId: string; identity: unknown };

function notFound(): never {
  throw new AssessmentWorkflowError(404, "CSRM assessment was not found.");
}

/**
 * The acceptance read (GET /api/v1/risk_assessments/{assessmentId}/acceptance_rounds; AcceptanceView): every acceptance
 * round of the assessment, newest first, and every decision row, projected for the viewer by the one projector. A human
 * Security Analyst reads through the analyst read; anyone else through Phase 17's record-read check as a participant,
 * the missing record's 404 when they may not read it now (Maya, and a participant before the gate). The service
 * identity never reaches here: the policy refuses it (SERVICE_IDENTITY_REFUSED_OPERATIONS). Fingerprints and
 * snapshots are never projected; a participant sees no row on a withdrawn risk and no withdrawal's void.
 */
export async function listAcceptanceRounds(input: {
  strapi: DocumentReader;
  assessmentDocumentId: string;
  caller: AcceptanceReader;
}): Promise<ReturnType<typeof projectAcceptanceView>> {
  const { strapi, assessmentDocumentId, caller } = input;
  if (!isId(assessmentDocumentId) || !isRecord(caller) || !isId(caller.documentId)) notFound();
  const analyst = await isHumanSecurityAnalyst(strapi as never, caller.identity, CSRM_ASSESSMENT_OPERATIONS.findOne);
  const viewer: AcceptanceViewer = analyst ? "analyst" : "participant";
  const readable = await findReadableAssessment({
    documents: documents(strapi, ASSESSMENT_UID) as never,
    rounds: strapi.documents(ROUND_UID) as never,
    viewer: analyst ? { kind: "analyst" } : { kind: "participant", documentId: caller.documentId },
    documentId: assessmentDocumentId,
  });
  if (!readable || (viewer === "participant" && readable.participation.parts.length === 0)) notFound();
  const rounds = await documents(strapi, ROUND_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } }, kind: { $eq: ACCEPTANCE_ROUND_KIND } },
    populate: ROUND_PEOPLE_POPULATE,
    sort: ["number:desc"],
    limit: ACCEPTANCE_ROUND_MAX,
  });
  const risks = Array.isArray(readable.document.risks) ? readable.document.risks.filter(isRecord) : [];
  const rows = await loadDecisionRows(strapi, assessmentDocumentId);
  const comparisons = await loadDecisionComparisons(strapi, { assessmentDocumentId, viewer, viewerId: caller.documentId, rows: rows.map(decisionRowFactsOf) });
  return projectAcceptanceView({ viewer, rounds, rows, risks, comparisons });
}

const USER_UID = "api::idambox-user.idambox-user";
const CONTROL_UID = "api::csrm-control.csrm-control";
const INFORMATION_SYSTEM_UID = "api::csrm-information-system.csrm-information-system";
const INFORMATION_ASSET_UID = "api::csrm-information-asset.csrm-information-asset";

/*
 * Every documentId and label a snapshot's references name, so the systems and assets a risk names now read named (the
 * ones a decision snapshot named before are looked up in loadDecisionComparisons, BR-02).
 */
function referenceLabels(values: ReadonlyArray<ContestSnapshotValue>, into: Record<string, string>): void {
  for (const value of values) {
    if (typeof value === "object" && value !== null && typeof value.label === "string") into[value.documentId] ??= value.label;
  }
}

/**
 * Phase 17.2 (D-14; 17.2-07): each acceptance-read row's comparison, built once per read from 17.1's stored decision
 * snapshots and the participant-visible content now (contest-points.ts's projector, the one every viewer's snapshots are
 * cut from), with one batched lookup each of the users, controls, information systems and assets for the snapshots' labels. Nothing is read when no row
 * needs a comparison. The analyst's read also cuts the withdrawn risks, for a withdrawal's void; a participant's never
 * does, and projectAcceptanceView never shows them a row on one (17.1 D-39). The assessment history (17.2-08) reads its
 * voids' comparisons through this one loader, so the history and the acceptance read never disagree.
 */
export async function loadDecisionComparisons(strapi: DocumentReader, input: {
  assessmentDocumentId: string;
  viewer: AcceptanceViewer;
  viewerId: string;
  rows: StoredDecisionRow[];
}): Promise<Map<string, SnapshotComparison>> {
  const { assessmentDocumentId, rows } = input;
  const scopeRisks = await loadDecisionScopeRisks(strapi, assessmentDocumentId);
  const fingerprints = new Map(scopeRisks.map((risk) => [String(risk.documentId), currentDecisionFingerprintOf(risk)]));
  const changed = (row: StoredDecisionRow): boolean => {
    const current = fingerprints.get(row.riskId);
    return current !== undefined && !(typeof row.fingerprint === "string" && typeof row.fingerprintVersion === "number" && row.fingerprint === current(row.fingerprintVersion));
  };
  const needed = rows.some((row) => (row.act === "void" && (row.voidsIds ?? []).length > 0)) || [...new Set(rows.map((row) => row.riskId))]
    .some((riskId) => standingActs(rows.filter((row) => row.riskId === riskId)).some(changed));
  if (!needed) return new Map();
  const projection = await loadParticipantProjection(strapi as never, assessmentDocumentId, input.viewerId, { includeWithdrawnRisks: input.viewer === "analyst" });
  if (projection === null) return new Map();
  const nowByRisk = new Map<string, ReturnType<typeof cutContestSnapshot>>();
  const nowOf = (riskId: string) => {
    if (!nowByRisk.has(riskId)) nowByRisk.set(riskId, cutContestSnapshot({ target: { kind: "risk", riskId }, projection }));
    const cut = nowByRisk.get(riskId);
    return cut !== undefined && cut.ok ? cut.snapshot : null;
  };
  const ids = decisionSnapshotIds(rows);
  const people = ids.people.length === 0 ? [] : await documents(strapi, USER_UID).findMany({ filters: { documentId: { $in: ids.people } }, fields: ["documentId", "displayName"], limit: ids.people.length });
  const controls = ids.controls.length === 0 ? [] : await documents(strapi, CONTROL_UID).findMany({ filters: { documentId: { $in: ids.controls } }, fields: ["documentId", "controlNumber", "name"], limit: ids.controls.length });
  // BR-02: the systems and assets the snapshots name, labelled by `name` as the participant projection labels them.
  const systems = ids.systems.length === 0 ? [] : await documents(strapi, INFORMATION_SYSTEM_UID).findMany({ filters: { documentId: { $in: ids.systems } }, fields: ["documentId", "name"], limit: ids.systems.length });
  const assets = ids.assets.length === 0 ? [] : await documents(strapi, INFORMATION_ASSET_UID).findMany({ filters: { documentId: { $in: ids.assets } }, fields: ["documentId", "name"], limit: ids.assets.length });
  const names: Record<string, string> = {};
  for (const person of people) if (isId(person.documentId) && typeof person.displayName === "string") names[person.documentId] = person.displayName;
  for (const record of [...systems, ...assets]) if (isId(record.documentId) && typeof record.name === "string" && record.name.length > 0) names[record.documentId] = record.name;
  for (const riskId of new Set(rows.map((row) => row.riskId))) {
    const now = nowOf(riskId);
    if (now === null) continue;
    referenceLabels(now.fields.map((field) => field.value), names);
    for (const implementation of now.controlImplementations ?? []) referenceLabels(implementation.fields.map((field) => field.value), names);
  }
  const controlLabels: Record<string, { controlNumber: string; controlName: string }> = {};
  for (const control of controls) {
    if (isId(control.documentId) && typeof control.controlNumber === "string" && typeof control.name === "string") {
      controlLabels[control.documentId] = { controlNumber: control.controlNumber, controlName: control.name };
    }
  }
  return projectDecisionComparisons({
    assessmentId: assessmentDocumentId,
    rows,
    currentFingerprintOf: (riskId) => fingerprints.get(riskId) ?? null,
    nowOf,
    labels: { names, controls: controlLabels },
  });
}

/**
 * Phase 17.2 (17.2-PLAN-CHECK ruling 7; 17.2-07): for each of `riskDocumentIds`, the row ids of the people whose acts its
 * void rows voided, in two reads (the void rows, then the voided acts with their actors). My risk assessments counts a
 * risk the viewer decides again by it (assessment-participation-repository.ts's pendingRedecideCount).
 */
export async function loadVoidedActorRowIdsByRisk(strapi: DocumentReader, riskDocumentIds: readonly string[]): Promise<Map<string, Set<number>>> {
  const byRisk = new Map<string, Set<number>>();
  const ids = [...new Set(riskDocumentIds.filter(isId))];
  if (ids.length === 0) return byRisk;
  const voids = await documents(strapi, DECISION_UID).findMany({
    filters: { act: { $eq: "void" }, risk: { documentId: { $in: ids } } },
    fields: ["documentId", "voids"],
    populate: { risk: { fields: ["documentId"] } },
    limit: DECISION_ROWS_READ_LIMIT,
  });
  const voidedRisk = new Map<string, string>();
  for (const row of voids) {
    const riskId = relationId(row.risk);
    if (riskId === null) continue;
    for (const voided of voidsIdsOf(row.voids)) voidedRisk.set(voided, riskId);
  }
  if (voidedRisk.size === 0) return byRisk;
  const acts = await documents(strapi, DECISION_UID).findMany({
    filters: { documentId: { $in: [...voidedRisk.keys()] } },
    fields: ["documentId"],
    populate: { actor: { fields: ["documentId"] } },
    limit: voidedRisk.size,
  });
  for (const act of acts) {
    const riskId = typeof act.documentId === "string" ? voidedRisk.get(act.documentId) : undefined;
    const actorRowId = isRecord(act.actor) && Number.isSafeInteger(act.actor.id) ? act.actor.id as number : null;
    if (riskId === undefined || actorRowId === null) continue;
    const actors = byRisk.get(riskId) ?? new Set<number>();
    actors.add(actorRowId);
    byRisk.set(riskId, actors);
  }
  return byRisk;
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The detail reads' acceptance facts (17.1-09; D-47 as amended, D-48)
 * ------------------------------------------------------------------------------------------------------------------- */

const NAMED = { fields: ["documentId", "displayName"] } as const;

/**
 * The decision scope's relations (DECISION_SCOPE_POPULATE, so each fingerprint is the one submission computes), with
 * the owner and the executive approver named and each control's number and name for the planned-control label.
 */
export const ACCEPTANCE_READ_RISK_POPULATE = {
  ...DECISION_SCOPE_POPULATE,
  riskOwner: NAMED,
  executiveApprover: NAMED,
  controlImplementations: { populate: { control: { fields: ["documentId", "controlNumber", "name"] }, controlOwner: ID_ONLY } },
} as const;

/** What the detail reads project the acceptance facts from: every round, every decision row and the active risks. */
export type AcceptanceReadFacts = {
  /** Every acceptance round, newest first, with who opened and closed it. */
  rounds: RecordValue[];
  /** Every decision row of the assessment, oldest first, as the rules read it. */
  rows: StoredDecisionRow[];
  /** The assessment's active risks, read with ACCEPTANCE_READ_RISK_POPULATE, in risk-number order. */
  risks: RecordValue[];
  openRoundNumber: number | null;
  /**
   * Phase 22 (22-07; D-11; ruling 10): the open round's criteria snapshot (round-criteria.ts's criteriaFor), null
   * between rounds; and the appetite every acceptance projection reads: the snapshot's while a round is open, the
   * appetite in force otherwise.
   */
  openRoundCriteria: RoundCriteriaV1 | null;
  /** Whether the open round recorded its criteria (false for a round opened before Phase 22, which follows the defaults). */
  openRoundCriteriaRecorded: boolean;
  appetite: RiskAppetite;
  /** Today's UTC calendar date, for the review date an act would record (D-36). */
  today: string;
};

/** The acceptance facts of an assessment for the detail reads, read now. */
export async function loadAcceptanceReadFacts(strapi: DocumentReader, assessmentDocumentId: string, now: Date = new Date()): Promise<AcceptanceReadFacts> {
  const rounds = await documents(strapi, ROUND_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } }, kind: { $eq: ACCEPTANCE_ROUND_KIND } },
    populate: ROUND_PEOPLE_POPULATE,
    sort: ["number:desc"],
    limit: ACCEPTANCE_ROUND_MAX,
  });
  const risks = await documents(strapi, RISK_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } }, ...ACTIVE_RISK_FILTER },
    populate: ACCEPTANCE_READ_RISK_POPULATE,
    sort: ["riskNumber:asc"],
    limit: 1_000,
  });
  const open = rounds.find((round) => round.closedAt === null || round.closedAt === undefined);
  const openRoundCriteria = open ? criteriaFor(open) : null;
  return {
    rounds,
    rows: (await loadDecisionRows(strapi, assessmentDocumentId)).map(decisionRowFactsOf),
    // Phase 20 (D-06): a released assessment's risks as released, so the decision block (17.1 D-51) reads the record its
    // deciders decided on; a no-op before release, when no baseline exists.
    risks: activeRisks(await overlayReleaseBaselines(strapi, assessmentDocumentId, risks)),
    openRoundNumber: open && Number.isSafeInteger(open.number) ? open.number as number : null,
    openRoundCriteria,
    openRoundCriteriaRecorded: open !== undefined && open.criteria !== null && open.criteria !== undefined,
    appetite: openRoundCriteria === null ? riskAppetite() : criteriaAppetite(openRoundCriteria),
    today: utcToday(now),
  };
}

/**
 * Each active risk's release-and-close facts (D-41): its rows, its current fingerprint as loaded and who it waits on by
 * name. The analyst detail and release and close (17.1-10, in its transaction) read readiness through this one mapping,
 * so the checklist the page shows and the refusal the operation makes never disagree.
 */
export function releaseAndCloseRiskFactsOf(facts: Pick<AcceptanceReadFacts, "risks" | "rows">): ReleaseAndCloseRiskFacts<StoredDecisionRow>[] {
  return facts.risks.map((risk) => ({
    documentId: risk.documentId,
    riskNumber: risk.riskNumber,
    withdrawnAt: risk.withdrawnAt,
    residualRating: risk.residualRating,
    rows: facts.rows.filter((row) => row.riskId === risk.documentId),
    currentFingerprint: currentDecisionFingerprintOf(risk),
    ownerName: personOf(risk.riskOwner)?.displayName ?? null,
    executiveApproverName: personOf(risk.executiveApprover)?.displayName ?? null,
  }));
}

/** The analyst detail's acceptance facts (D-08, D-09, D-40, D-48): the review, both readinesses, the round and the acts. */
export type AnalystAcceptanceDetail = {
  review: AssessmentReviewState;
  submissionReadiness: ProjectedReadiness;
  /** Release-and-close readiness (17.1-10; D-41), served as `releaseReadiness`, with Phase 17's two round keys. */
  releaseReadiness: ProjectedReadiness;
  acceptanceRound: AcceptanceRoundSummaryView;
  actions: AssessmentAllowedAction[];
  /** The facts each risk's decision block and outlook are projected from (assessment-scope.ts). */
  facts: AcceptanceReadFacts;
};

/* The reason a guard step refuses, or null; a 400 for a blank actor reads as the assignee rule's refusal. */
function refusalOf(check: () => void): string | null {
  try {
    check();
    return null;
  } catch (error) {
    if (error instanceof AssessmentWorkflowError) return typeof error.reason === "string" ? error.reason : "NOT_ASSIGNED_ANALYST";
    throw error;
  }
}

/**
 * The analyst detail's acceptance facts, read outside any lock (17.1-09; UX-06 criterion 1; research Pattern 2): the
 * review block (17.1-05's projectReviewState), submission readiness, the round summary, and the viewer's allowed
 * actions, each computed by the same functions the operations call, in their non-throwing form: the assigned-analyst
 * rules, the one editable guard (and its recall variant), the readiness projections, the review log's bound, the named
 * colleague's eligibility, and release-and-close readiness over each risk's rows and current fingerprint. So the
 * analyst page never offers an act Strapi would refuse, and never withholds one it would take.
 */
export async function loadAnalystAcceptanceDetail(strapi: DocumentReader, input: {
  assessmentDocumentId: string;
  viewerId: string | null;
  humanAnalyst: boolean;
}): Promise<AnalystAcceptanceDetail> {
  const { assessmentDocumentId, viewerId } = input;
  const context = await loadReviewContext(strapi, assessmentDocumentId);
  const facts = await loadAcceptanceReadFacts(strapi, assessmentDocumentId);
  // 22-07 (D-11): submission readiness previews the next submission, so it reads the configuration in force, explicitly.
  const current = { appetite: riskAppetite(), policy: reviewPolicy(), bands: riskBands() };
  const submission = projectSubmissionReadiness(context.submission, current);
  const forReview = projectSubmissionReadiness(context.submission, { ...current, forReview: true });
  const assessment: RecordValue = {
    ...context.assessment,
    openResponseRound: await loadOpenResponseRound(strapi, assessmentDocumentId),
    openAcceptanceRound: facts.openRoundNumber === null ? null : { number: facts.openRoundNumber },
  };
  const actor = { documentId: viewerId ?? "" };
  const controllerRefusal = viewerId === null
    ? "NOT_ASSIGNED_ANALYST"
    : await assignedAnalystRefusal(strapi, { requestDocumentId: context.requestDocumentId, assessmentDocumentId, caller: { documentId: viewerId, humanAnalyst: input.humanAnalyst } });
  const reviewedAt = instant(context.assessment.reviewedAt);
  const requestedAt = instant(context.assessment.peerApprovalRequestedAt);
  const viewerIsNamedPeer = viewerId !== null && input.humanAnalyst && context.peerApproverId === viewerId;
  // 17.1-10 (D-41; W6): the checklist release and close refuses from, Phase 17's round keys included.
  const releaseAndClose = projectReleaseReadiness({
    mutable: isMutableAssessment(context.assessment),
    openAcceptanceRoundNumber: facts.openRoundNumber,
    responseRounds: await releaseReadinessRoundFacts(strapi, assessmentDocumentId, assessment.openResponseRound as Parameters<typeof releaseReadinessRoundFacts>[2]),
    risks: releaseAndCloseRiskFactsOf(facts),
    // 22-07 (D-11; ruling 10): the open round's snapshot during a round, the appetite in force otherwise.
    appetite: facts.appetite,
    // Phase 17.2 (D-12): the review context's read of every contest point, the one submission readiness reads.
    openContestPoints: context.submission.openContestPoints,
  });
  const actions = allowedAcceptanceActions({
    controllerRefusal,
    // The acts' own OWN_REQUEST rule (G-1, D-57), for approving as peer, which reads it before the named-colleague rule.
    ownRequest: viewerId !== null && raisedTheRequest(context.requestorId, viewerId),
    editableRefusal: refusalOf(() => assertAssessmentEditable({ assessment, actor })),
    recallGuardRefusal: refusalOf(() => assertAssessmentEditableForAcceptanceRecall({ assessment, actor })),
    namedRefusal: refusalOf(() => {
      assertActorNotRiskOwner({ assessment, actor });
      assertActorNotExecutiveApprover({ assessment, actor });
    }),
    mutable: isMutableAssessment(context.assessment),
    responseRoundOpen: assessment.openResponseRound !== null,
    acceptanceRoundOpen: facts.openRoundNumber !== null,
    forReview,
    submission,
    releaseAndClose,
    historyTakesEntry: reviewLogTakesEntry(context.log),
    reviewCurrent: context.reviewState === "current",
    peerRequired: context.requirement.required,
    viewerIsNamedPeer,
    viewerPeerEligible: viewerIsNamedPeer && viewerId !== null && await peerApproverStillEligible(strapi, context, viewerId),
    peerAskedForCurrentReview: reviewedAt !== null && requestedAt !== null && Date.parse(requestedAt) >= Date.parse(reviewedAt),
    roundCount: facts.rounds.length,
    roundLimit: ACCEPTANCE_ROUND_MAX,
  });
  return {
    review: projectReviewState(context),
    submissionReadiness: submission,
    releaseReadiness: releaseAndClose,
    acceptanceRound: projectAcceptanceRoundSummary({
      rounds: facts.rounds, rows: facts.rows, risks: facts.risks, appetite: facts.appetite,
      // 22-07 (D-11; 22-UI-SPEC §6.7): the criteria the open round recorded, and whether they differ from those in force now.
      criteria: facts.openRoundCriteriaRecorded ? facts.openRoundCriteria : null,
      criteriaDifferFromCurrent: facts.openRoundCriteria !== null && criteriaDifferFromCurrent(facts.openRoundCriteria, new Date()),
    }),
    actions,
    facts,
  };
}
