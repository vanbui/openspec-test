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
 * - The open acceptance round fact (loadOpenAcceptanceRound, acceptance-round-fact.ts) is what the guard's loaders
 *   attach, so every analyst content mutation by any route is refused while the round is open.
 */
import type { Knex } from "knex";

import { ACTIVE_RISK_FILTER, activeRisks, isActiveRisk } from "../../../csrm/active-risk";
import { deriveAcceptanceState, standingActs, type DecisionRowFacts } from "../../../csrm/acceptance/decision-sequence";
import { projectSubmissionReadiness, type ProjectedReadiness, type ReleaseAndCloseRiskFacts } from "../../../csrm/acceptance/readiness";
import { decisionFingerprint } from "../../../csrm/decision-fingerprint";
import { utcToday } from "../../../csrm/insights/utc-date";
import { isRiskRating } from "../../../csrm/risk-scale";
import { parseReasonText } from "../../csrm-assessment-request/services/revert-reason";
import { readNotificationsOnReversal } from "../../csrm-notification/services/notification-repository";
import { notify, type NotificationEvent, type NotifyStrapi } from "../../csrm-notification/services/notification-service";
import { isHumanSecurityAnalyst } from "../../../policies/csrm-authorization";
import { CSRM_ASSESSMENT_OPERATIONS } from "../operations";
import { ACCEPTANCE_ROUND_KIND, type OpenAcceptanceRound } from "./acceptance-round-fact";
import {
  projectAcceptanceRound,
  projectAcceptanceRoundSummary,
  projectAcceptanceView,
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
import { participantsOf, participationFactsFrom } from "./assessment-participation";
import {
  AssessmentWorkflowError,
  assertActorNotExecutiveApprover,
  assertActorNotRiskOwner,
  assertAssessmentEditable,
  assertAssessmentEditableForAcceptanceRecall,
  isMutableAssessment,
  projectReleaseReadiness,
  releaseReadinessRoundFacts,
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
/* Every decision row of one assessment: 20 rounds of at most 20 revisions per actor per risk keep far below it. */
const DECISION_ROWS_READ_LIMIT = 100_000;

type Documents = {
  findOne: (query: RecordValue) => Promise<RecordValue | null>;
  findMany: (query: RecordValue) => Promise<RecordValue[]>;
  create: (query: { data: RecordValue }) => Promise<RecordValue>;
  update: (query: { documentId: string; data: RecordValue }) => Promise<RecordValue>;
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

/** Every decision row of the assessment, oldest first, read in the caller's transaction when it has one. */
export async function loadDecisionRows(strapi: DocumentReader, assessmentDocumentId: string): Promise<RecordValue[]> {
  return documents(strapi, DECISION_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } } },
    populate: RISK_DECISION_POPULATE,
    sort: ["recordedAt:asc", "id:asc"],
    limit: DECISION_ROWS_READ_LIMIT,
  });
}

/** The risk's current decision fingerprint under `version`, or null for a version this code cannot compute. */
function currentFingerprintOf(risk: RecordValue): (version: number) => string {
  return (version: number) => {
    try {
      return decisionFingerprint(risk, version);
    } catch (error) {
      if (error instanceof RangeError) return "";
      throw error;
    }
  };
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
  return withAssignedAnalystAct(strapi, {
    assessmentDocumentId,
    caller,
    act: async ({ requestDocumentId, assessment }) => {
      // D-19, D-21: readiness is re-evaluated here, in the transaction, from what the locks hold.
      const readiness = projectSubmissionReadiness(await loadSubmissionFacts(strapi, assessmentDocumentId));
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
      const now = (input.now ?? (() => new Date()))();
      const openedAt = now.toISOString();

      // 1. The round, the submission record (G-15).
      const round = await rounds.create({ data: {
        assessment: assessmentDocumentId, kind: ACCEPTANCE_ROUND_KIND, number, openedAt, openedBy: caller.documentId, message,
      } });
      const roundDocumentId = relationId(round.documentId);
      if (!roundDocumentId) throw new Error("CSRM acceptance round was not created.");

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
        if (!isRiskRating(risk.residualRating)) throw new Error("CSRM assessment Risk rating is malformed.");
        const current = currentFingerprintOf(risk);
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
        const state = deriveAcceptanceState({ rating: risk.residualRating, rows: own, currentFingerprint: current });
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
 * (record 1's currency: a review before the recall is `reviewed-before-recall`).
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
      const now = (input.now ?? (() => new Date()))();
      const closedAt = now.toISOString();
      await documents(strapi, ROUND_UID).update({
        documentId: open.documentId,
        data: { outcome: "recalled", outcomeReason: reason, closedAt, closedBy: caller.documentId },
      });
      // 19.1 D-21 (record 2, "Notifications"): nobody's decision waits in this round any more.
      await readNotificationsOnReversal(transaction as Knex.Transaction, { reversal: "recall-acceptance-round", subjectDocumentId: assessmentDocumentId, now });
      await notify(strapi as unknown as NotifyStrapi, {
        kind: "acceptance-round-recalled",
        actorDocumentId: caller.documentId,
        requestDocumentId,
        assessmentDocumentId,
        roundNumber,
        participants: recallRecipients(assessment),
        at: now,
      });
      return projectedRound(strapi, open.documentId);
    },
  });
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
  return projectAcceptanceView({ viewer, rounds, rows: await loadDecisionRows(strapi, assessmentDocumentId), risks });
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
  return {
    rounds,
    rows: (await loadDecisionRows(strapi, assessmentDocumentId)).map(decisionRowFactsOf),
    risks: activeRisks(risks),
    openRoundNumber: open && Number.isSafeInteger(open.number) ? open.number as number : null,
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
    currentFingerprint: currentFingerprintOf(risk),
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
  const submission = projectSubmissionReadiness(context.submission);
  const forReview = projectSubmissionReadiness(context.submission, { forReview: true });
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
    acceptanceRound: projectAcceptanceRoundSummary({ rounds: facts.rounds, rows: facts.rows, risks: facts.risks }),
    actions,
    facts,
  };
}
