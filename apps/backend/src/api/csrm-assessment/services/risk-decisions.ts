/*
 * Phase 17.1 risk decisions (D-26 to D-36, D-54, D-55; docs/contract-gaps/phase-17.1-acceptance-rounds-and-decisions.md
 * "Authority and the Appetite", "Decisions", "Notifications" and "Write Discipline").
 *
 * - One batch, `POST /api/v1/risk_assessments/{assessmentId}/risk_decisions`, of 1 to 200 items, one per risk, recorded
 *   by the person named on each risk (its owner, or its executive approver), never by a role: the operation reaches
 *   everyone through the Requestor birthright, and the policy refuses the service identity before the handler.
 * - It runs under Phase 13's request lock, then the assessment's serialisation and row lock (withAssessmentLock), in one
 *   transaction, never under the editable guard: deciding is what an open acceptance round is for. Every item is checked
 *   before anything is written, so any refusal leaves persistence as it was.
 * - Who acts, in which order and when an act still stands is decision-sequence.ts's single definition (allowedActFor,
 *   standingActs, deriveAcceptanceState); the authority and review date come from the appetite (risk-scale.ts); the
 *   fingerprint and snapshot from decision-fingerprint.ts over the risk loaded with DECISION_SCOPE_POPULATE.
 * - Phase 22 (22-07; D-11; ruling 10): the appetite is the open round's criteria snapshot (round-criteria.ts's
 *   criteriaFor), passed explicitly to every rule, so an Admin's change during the round never moves its acts; a
 *   snapshot that cannot be read fails the batch closed before anything is written.
 * - Each act is one new CsrmRiskDecision row. Nothing here updates or deletes a decision row: a revision adds a row that
 *   supersedes the earlier one, and an item byte-equal to the actor's standing act is `unchanged`.
 * - The risk's acceptanceState is written from deriveAcceptanceState in the same transaction as its rows (D-33).
 * - The assigned analyst is told once per batch (`decision-recorded`), and the actor's own requests in the round are
 *   read by the `record-risk-decisions` acting read (D-54, D-55).
 */
import type { Knex } from "knex";

import { isActiveRisk } from "../../../csrm/active-risk";
import {
  allowedActFor,
  completesAuthority,
  deriveAcceptanceState,
  nextRevisionOf,
  standingActs,
  type AcceptanceState,
  type DecisionBecause,
  type DecisionPart,
} from "../../../csrm/acceptance/decision-sequence";
import { DECISION_FINGERPRINT_VERSION, currentDecisionFingerprintOf, decisionFingerprint, decisionSnapshot } from "../../../csrm/decision-fingerprint";
import { addUtcMonths, isUtcDate, utcToday } from "../../../csrm/insights/utc-date";
import { isEligiblePerson, type EligiblePersonUser } from "../../../csrm/people/eligible-person";
import { criteriaAppetite, criteriaFor } from "../../../csrm/configuration/round-criteria";
import { acceptanceAuthority, reviewDateFor, scaleLabel, type AcceptanceAuthority, type RiskAppetite, type RiskRating } from "../../../csrm/risk-scale";
import type { ConflictReason } from "../../../csrm/conflict-reasons";
import { isRegisteredSourceServiceUser } from "../../../platform/source-services";
import { withRequestLock, type RequestLockStrapi } from "../../csrm-assessment-request/services/request-lock";
import { readNotificationsOnActing, readNotificationsOnReversal } from "../../csrm-notification/services/notification-repository";
import { notify, type NotificationEvent, type NotifyStrapi } from "../../csrm-notification/services/notification-service";
import type { OpenAcceptanceRound } from "./acceptance-round-fact";
import { decisionRowFactsOf, loadDecisionRows, loadDecisionScopeRisks, type StoredDecisionRow } from "./acceptance-rounds";
import { participationFactsFrom, participationOf } from "../../../csrm/assessment-participation";
import { AssessmentWorkflowError, assertMutableAssessment, withAssessmentLock, type AssessmentMutationStrapi } from "./assessment-workflow";
import { isReleasedAssessment } from "./released-assessment-read";
import { relationId } from "./response-stage-helpers";
import { readableParticipant } from "./round-responses";

type RecordValue = Record<string, unknown>;

/** The most items one batch holds, one per risk (record 2, "Bounds"). */
export const RISK_DECISION_BATCH_MAX = 200;
/** A rationale's and a treatment plan's bound after trimming (record 2, "Bounds"). */
export const DECISION_TEXT_MAX_LENGTH = 2000;
/** An approval comment's bound after trimming (D-29). */
export const DECISION_COMMENT_MAX_LENGTH = 500;
/** The latest resolve date a Treat may name: this many months after today's UTC date (D-28). */
export const RESOLVE_DATE_HORIZON_MONTHS = 60;

const RISK_UID = "api::csrm-risk.csrm-risk";
const DECISION_UID = "api::csrm-risk-decision.csrm-risk-decision";
const USER_UID = "api::idambox-user.idambox-user";
const DECISION_INVALID = "CSRM risk decision data is invalid.";
const ID_MAX_LENGTH = 255;
/* Plain text: no control character but a tab, line feed or carriage return. */
const DISALLOWED_CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u;
/* The highest acceptance round number (ACCEPTANCE_ROUND_MAX), the bound of an item's roundNumber. */
const ROUND_NUMBER_MAX = 20;

export type RiskDecisionAct = "decide" | "propose" | "approve";
export type RiskDecisionChoice = "Accept" | "Treat";

/** One parsed item (RiskDecisionItem), every optional field null when absent. */
export type RiskDecisionItem = {
  riskId: string;
  roundNumber: number;
  act: RiskDecisionAct;
  choice: RiskDecisionChoice | null;
  rationale: string | null;
  treatmentPlan: string | null;
  treatmentOwnerId: string | null;
  treatmentResolveDate: string | null;
  approvesDecisionId: string | null;
  comment: string | null;
  revisesDecisionId: string | null;
};

/** RiskDecisionBatchResult: the acts recorded, each with the risk's new state, and the byte-equal repeats. */
export type RiskDecisionBatchResult = {
  applied: Array<{ riskId: string; decisionId: string; act: RiskDecisionAct; revision: number; acceptanceState: AcceptanceState }>;
  unchanged: Array<{ riskId: string; decisionId: string }>;
};

/** The per-item refusals (RiskDecisionRefusalErrorResponse's `reason`; new decision 23). */
export type RiskDecisionItemReason =
  | "ACCEPTANCE_ROUND_NOT_OPEN" | "ACCEPTANCE_ROUND_CHANGED" | "RISK_WITHDRAWN" | "DECISION_NOT_AVAILABLE" | "DECISION_CHANGED"
  | "ACCEPT_NOT_AVAILABLE" | "OWNER_NOT_ELIGIBLE";

/** A per-item 409 that names its item by `riskId`, with `because` for DECISION_NOT_AVAILABLE (new decision 23). */
export class RiskDecisionRefusalError extends AssessmentWorkflowError {
  constructor(message: string, reason: RiskDecisionItemReason, public readonly riskId: string, public readonly because: DecisionBecause | null = null) {
    super(409, message, reason as ConflictReason);
    this.name = "RiskDecisionRefusalError";
  }
}

/** RiskDecisionRefusalErrorResponse's details for a per-item refusal, or undefined for any other error. */
export function riskDecisionRefusalDetails(error: unknown): { reason: string; riskId: string; because?: DecisionBecause } | undefined {
  if (!(error instanceof RiskDecisionRefusalError) || typeof error.reason !== "string") return undefined;
  return { reason: error.reason, riskId: error.riskId, ...(error.because === null ? {} : { because: error.because }) };
}

/** The caller: the resolved IdamBox User's documentId and the identity the policy resolved (ctx.state.idamboxUser). */
export type RiskDecisionCaller = { documentId: string; identity: unknown };

/** What the decisions need of Strapi: the Document Service, the request lock and the assessment lock. */
export type RiskDecisionStrapi = AssessmentMutationStrapi & RequestLockStrapi;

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
  return typeof value === "string" && value.length > 0 && value.length <= ID_MAX_LENGTH;
}

function invalid(): never {
  throw new AssessmentWorkflowError(400, DECISION_INVALID);
}

function notFound(message = "CSRM assessment was not found."): never {
  throw new AssessmentWorkflowError(404, message);
}

function malformed(): never {
  throw new Error("CSRM risk decision state is malformed.");
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The body
 * ------------------------------------------------------------------------------------------------------------------- */

const ITEM_KEYS: ReadonlySet<string> = new Set([
  "riskId", "roundNumber", "act", "choice", "rationale", "treatmentPlan", "treatmentOwnerId", "treatmentResolveDate",
  "approvesDecisionId", "comment", "revisesDecisionId",
]);
const ACTS: readonly RiskDecisionAct[] = ["decide", "propose", "approve"];
const CHOICES: readonly RiskDecisionChoice[] = ["Accept", "Treat"];

/* An optional plain text: absent, null or blank after trimming is none; otherwise 1 to `max` characters, else 400. */
function optionalText(value: unknown, max: number): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") invalid();
  const text = value.trim();
  if (text.length === 0) return null;
  if (text.length > max || DISALLOWED_CONTROL.test(text)) invalid();
  return text;
}

function optionalId(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (!isId(value)) invalid();
  return value;
}

/* Present means given and not null. */
function given(item: RecordValue, key: string): boolean {
  return item[key] !== undefined && item[key] !== null;
}

function parseItem(item: unknown, today: string): RiskDecisionItem {
  if (!isRecord(item) || Object.keys(item).some((key) => !ITEM_KEYS.has(key))) invalid();
  if (!isId(item.riskId)) invalid();
  const roundNumber = item.roundNumber;
  if (typeof roundNumber !== "number" || !Number.isSafeInteger(roundNumber) || roundNumber < 1 || roundNumber > ROUND_NUMBER_MAX) invalid();
  const act = ACTS.find((candidate) => candidate === item.act);
  if (!act) invalid();
  const parsed: RiskDecisionItem = {
    riskId: item.riskId,
    roundNumber,
    act,
    choice: null,
    rationale: optionalText(item.rationale, DECISION_TEXT_MAX_LENGTH),
    treatmentPlan: optionalText(item.treatmentPlan, DECISION_TEXT_MAX_LENGTH),
    treatmentOwnerId: optionalId(item.treatmentOwnerId),
    treatmentResolveDate: null,
    approvesDecisionId: optionalId(item.approvesDecisionId),
    comment: optionalText(item.comment, DECISION_COMMENT_MAX_LENGTH),
    revisesDecisionId: optionalId(item.revisesDecisionId),
  };
  if (act === "approve") {
    // D-29: an approval approves that exact decision, with an optional comment, and substitutes nothing.
    for (const key of ["choice", "rationale", "treatmentPlan", "treatmentOwnerId", "treatmentResolveDate"]) if (given(item, key)) invalid();
    if (parsed.approvesDecisionId === null) invalid();
    return parsed;
  }
  if (given(item, "approvesDecisionId") || given(item, "comment")) invalid();
  const choice = CHOICES.find((candidate) => candidate === item.choice);
  if (!choice) invalid();
  parsed.choice = choice;
  if (choice === "Accept") {
    // D-27: Accept retains the risk with no further treatment, and says why.
    if (parsed.rationale === null) invalid();
    if (given(item, "treatmentPlan") || given(item, "treatmentOwnerId") || given(item, "treatmentResolveDate")) invalid();
    return parsed;
  }
  // D-28: Treat commits to a plan, a treatment owner and a resolve date after today and within five years.
  if (parsed.treatmentPlan === null || parsed.treatmentOwnerId === null) invalid();
  const date = item.treatmentResolveDate;
  if (!isUtcDate(date) || date <= today || date > addUtcMonths(today, RESOLVE_DATE_HORIZON_MONTHS)) invalid();
  parsed.treatmentResolveDate = date;
  return parsed;
}

/**
 * The closed batch body (RiskDecisionBatchRequest): exactly `{ items: [...] }`, 1 to 200 items, each a risk once, each
 * item closed per act (record 2, "The decision item"). `today` is the act's UTC calendar date, the resolve date's
 * lower bound. Anything else is the batch's 400.
 */
export function parseRiskDecisionBatch(body: unknown, options: { today: string }): RiskDecisionItem[] {
  if (!isRecord(body) || Object.keys(body).length !== 1 || !Array.isArray(body.items)) invalid();
  const items: unknown[] = body.items;
  if (items.length < 1 || items.length > RISK_DECISION_BATCH_MAX) invalid();
  const seen = new Set<string>();
  return items.map((entry) => {
    const item = parseItem(entry, options.today);
    if (seen.has(item.riskId)) invalid();
    seen.add(item.riskId);
    return item;
  });
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The rules
 * ------------------------------------------------------------------------------------------------------------------- */

/* The part an act is made in under the authority: the executive approver approves (High) and decides (Critical). */
function partFor(authority: AcceptanceAuthority, act: RiskDecisionAct): DecisionPart {
  if (act === "approve") return "executive-approver";
  return act === "decide" && authority === "executive-exception" ? "executive-approver" : "risk-owner";
}

/** What an act records under `appetite` (22-07; D-26, D-36): the authority, its part, and whether it completes it. */
export type DecisionTerms = { authority: AcceptanceAuthority; part: DecisionPart; completes: boolean; reviewDate: string | null };

/**
 * The terms of `act` on a risk at `rating` under `appetite`, the open round's criteria (22-07; ruling 10): the authority
 * the rating needs, the part the act is made in, whether it completes the authority and, if so, its review date, `today`
 * (the act's UTC calendar date) plus the rating's interval. The recorded `authority` and `reviewDate` are these.
 */
export function decisionTermsFor(input: { rating: RiskRating; act: RiskDecisionAct; today: string; appetite: RiskAppetite }): DecisionTerms {
  const authority = acceptanceAuthority(input.rating, input.appetite);
  const part = partFor(authority, input.act);
  const completes = completesAuthority(authority, part, input.act);
  return { authority, part, completes, reviewDate: completes ? reviewDateFor(input.rating, input.today, input.appetite) : null };
}



function storedText(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function storedDate(value: unknown): string | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  return typeof value === "string" && value.length >= 10 ? value.slice(0, 10) : null;
}

/* Whether `item` restates the stored act exactly: the same choice, words, treatment and approval (D-34's repeat). */
function restates(row: RecordValue, item: RiskDecisionItem): boolean {
  return storedText(row.choice) === item.choice
    && storedText(row.rationale) === item.rationale
    && storedText(row.comment) === item.comment
    && storedText(row.treatmentPlan) === item.treatmentPlan
    && relationId(row.treatmentOwner) === item.treatmentOwnerId
    && storedDate(row.treatmentResolveDate) === item.treatmentResolveDate
    && relationId(row.approves) === item.approvesDecisionId;
}

/* D-27: the residual rating counts planned controls, so a risk with a Planned control implementation cannot be accepted. */
function hasPlannedImplementation(risk: RecordValue): boolean {
  const implementations = Array.isArray(risk.controlImplementations) ? risk.controlImplementations : [];
  return implementations.some((implementation) => isRecord(implementation) && implementation.controlStatus === "Planned");
}

/*
 * D-28 (G-17; ASSESS-23): a treatment owner is an eligible person under the one predicate (Phase 17 D-16): an active
 * IdamBox User who is neither the Security Analyst Agent nor a registered source service. An id naming no user is the
 * body's 400.
 */
async function isEligibleTreatmentOwner(strapi: DocumentReader, ownerDocumentId: string): Promise<boolean> {
  const user = await documents(strapi, USER_UID).findOne({
    documentId: ownerDocumentId,
    fields: ["documentId", "accountStatus"],
    populate: { roles: { fields: ["name"] } },
  });
  if (!user) invalid();
  const registeredSourceService = await isRegisteredSourceServiceUser(strapi as never, ownerDocumentId);
  return isEligiblePerson({
    registeredSourceService,
    accountStatus: user.accountStatus,
    roles: Array.isArray(user.roles) ? user.roles as EligiblePersonUser["roles"] : null,
  } as EligiblePersonUser);
}

function refuseItem(item: RiskDecisionItem, reason: RiskDecisionItemReason, message: string, because: DecisionBecause | null = null): never {
  throw new RiskDecisionRefusalError(message, reason, item.riskId, because);
}

/* What one checked item writes. */
type PlannedAct = {
  item: RiskDecisionItem;
  risk: RecordValue;
  rating: RiskRating;
  terms: DecisionTerms;
  part: DecisionPart;
  own: StoredDecisionRow | null;
  approvesId: string | null;
};

/**
 * "Record decisions" (POST /api/v1/risk_assessments/{assessmentId}/risk_decisions, body `{ items }`; D-26 to D-36):
 * records each item's act as the person named on its risk, all or nothing. Refusals, in order: 404 for a reader who may
 * not read the assessment as a participant (403 NOT_A_PARTICIPANT for a human Security Analyst), 400 for the body, then under the locks ASSESSMENT_NOT_MUTABLE, 404 for the
 * batch when an item names a risk the assessment does not hold, 403 DECISION_NOT_PERMITTED for an item on a risk the
 * caller is not named on, then per item (each naming its risk): ACCEPTANCE_ROUND_NOT_OPEN, ACCEPTANCE_ROUND_CHANGED,
 * RISK_WITHDRAWN, DECISION_NOT_AVAILABLE with `because`, DECISION_CHANGED (a revision not naming the standing act, or
 * an approval not naming the owner's standing decision), 400 for an executive decision without a rationale,
 * ACCEPT_NOT_AVAILABLE and OWNER_NOT_ELIGIBLE (400 for a treatment owner naming no user). A byte-equal repeat of the
 * actor's standing act is `unchanged`. A High owner's decision and a Critical proposal ask the executive approver
 * (`executive-approval-requested`); a revision first reads their earlier request about that risk.
 */
export async function recordRiskDecisions(input: {
  strapi: RiskDecisionStrapi;
  assessmentDocumentId: string;
  caller: RiskDecisionCaller;
  body: unknown;
  now?: () => Date;
}): Promise<RiskDecisionBatchResult> {
  const { strapi, assessmentDocumentId, caller } = input;
  // D-31 (W8; Pitfall 4): the one participant path of the response operations: the missing record's 404, or 403
  // NOT_A_PARTICIPANT for a human Security Analyst who takes no part.
  const readable = await readableParticipant(strapi, assessmentDocumentId, caller);
  const now = (input.now ?? (() => new Date()))();
  const today = utcToday(now);
  const items = parseRiskDecisionBatch(input.body, { today });
  const requestDocumentId = relationId(readable.document.assessmentRequest);
  if (!requestDocumentId) notFound();
  return withRequestLock(strapi, requestDocumentId, () => withAssessmentLock(strapi, assessmentDocumentId, async ({ assessment, trx }) => {
    // The assessment moved to another request between the readable read and this one (Phase 17.1 decision 17).
    if (relationId(assessment.assessmentRequest) !== requestDocumentId) {
      throw new AssessmentWorkflowError(409, "CSRM assessment edit transition is invalid.", "ASSESSMENT_CHANGED");
    }
    const facts = participationFactsFrom(assessment, isReleasedAssessment);
    if (!facts) throw new Error("CSRM assessment participation facts are malformed.");
    if (participationOf(caller.documentId, facts).parts.length === 0) notFound();
    assertMutableAssessment(assessment);

    // 404 for the batch, then the named-person rule (D-31): checked on every item before any 409.
    const held = new Map<string, RecordValue>();
    for (const risk of Array.isArray(assessment.risks) ? assessment.risks : []) {
      if (isRecord(risk) && isId(risk.documentId)) held.set(risk.documentId, risk);
    }
    const namedOn = (risk: RecordValue) => ({
      isOwner: relationId(risk.riskOwner) === caller.documentId,
      isExecutive: relationId(risk.executiveApprover) === caller.documentId,
    });
    // Code review BW-11 (Phase 16 D-08): a withdrawn risk the caller is not named on is hidden from them, so it reads
    // as missing (404 for the batch) and never confirms it exists; its named decider still gets RISK_WITHDRAWN below.
    for (const item of items) {
      const risk = held.get(item.riskId);
      if (!risk) notFound("CSRM Risk was not found.");
      const actor = namedOn(risk);
      if (!isActiveRisk(risk) && !actor.isOwner && !actor.isExecutive) notFound("CSRM Risk was not found.");
    }
    for (const item of items) {
      const actor = namedOn(held.get(item.riskId) as RecordValue);
      if (!actor.isOwner && !actor.isExecutive) {
        throw new AssessmentWorkflowError(403, "CSRM risk decision is not permitted on this Risk.", "DECISION_NOT_PERMITTED");
      }
    }

    const open = assessment.openAcceptanceRound as OpenAcceptanceRound | null;
    // 22-07 (D-11; ruling 10): every rule below reads the round's own criteria, read once; unreadable fails closed here.
    const appetite = open ? criteriaAppetite(criteriaFor(open)) : null;
    const scope = new Map((await loadDecisionScopeRisks(strapi, assessmentDocumentId)).map((risk) => [String(risk.documentId), risk]));
    const rows = (await loadDecisionRows(strapi, assessmentDocumentId)).map(decisionRowFactsOf);

    // Every item is checked before anything is written (D-34: all or nothing).
    const planned: PlannedAct[] = [];
    const unchanged: RiskDecisionBatchResult["unchanged"] = [];
    for (const item of items) {
      if (!open) refuseItem(item, "ACCEPTANCE_ROUND_NOT_OPEN", "CSRM assessment has no acceptance round open.");
      if (item.roundNumber !== open.number) refuseItem(item, "ACCEPTANCE_ROUND_CHANGED", "CSRM acceptance round has changed since it was read.");
      const risk = scope.get(item.riskId);
      if (!risk || !isActiveRisk(held.get(item.riskId))) refuseItem(item, "RISK_WITHDRAWN", "CSRM Risk has been withdrawn.");
      // 18-REVIEW BS-02 (E-12 decision 3): the stored rating read through readScaleValue, as readiness reads it.
      const rating = scaleLabel("rating", risk.residualRating);
      if (rating === null) malformed();
      const terms = decisionTermsFor({ rating, act: item.act, today, appetite: appetite as RiskAppetite });
      const part = terms.part;
      const standing = standingActs(rows.filter((row) => row.riskId === item.riskId));
      const own = standing.find((row) => row.part === part && row.act === item.act) ?? null;
      // D-34: a repeat of the actor's own standing act is unchanged, and writes nothing. Code review BW-03: only the
      // caller's own act in a part they hold on the risk, so an act they may not take never answers `unchanged` and
      // reaches allowedActFor's refusal (D-31).
      const actor = namedOn(held.get(item.riskId) as RecordValue);
      const holdsPart = part === "risk-owner" ? actor.isOwner : actor.isExecutive;
      if (own && holdsPart && own.actorId === caller.documentId && restates(own.row, item)) {
        unchanged.push({ riskId: item.riskId, decisionId: own.id });
        continue;
      }
      const allowed = allowedActFor({ rating, standing, actor, act: item.act, roundNumber: open.number, appetite: appetite as RiskAppetite });
      if (!allowed.allowed) {
        if (allowed.reason === "DECISION_NOT_PERMITTED") {
          throw new AssessmentWorkflowError(403, "CSRM risk decision is not permitted on this Risk.", "DECISION_NOT_PERMITTED");
        }
        refuseItem(item, "DECISION_NOT_AVAILABLE", "CSRM risk decision is not available now.", allowed.because);
      }
      if (item.choice === "Accept" && hasPlannedImplementation(risk)) {
        refuseItem(item, "ACCEPT_NOT_AVAILABLE", "CSRM Accept is not available while a control implementation is planned.");
      }
      if (item.treatmentOwnerId !== null && !(await isEligibleTreatmentOwner(strapi, item.treatmentOwnerId))) {
        refuseItem(item, "OWNER_NOT_ELIGIBLE", "CSRM treatment owner is not an eligible person.");
      }
      // D-35 (T-17.1-30): a revision names the act it revises, and a first act names none, so nothing is decided on a
      // stale view; an approval names the risk owner's standing decision (D-29).
      if (own ? item.revisesDecisionId !== own.id : item.revisesDecisionId !== null) {
        refuseItem(item, "DECISION_CHANGED", "CSRM risk decision has changed since it was read.");
      }
      const approved = item.act === "approve" ? standing.find((row) => row.part === "risk-owner" && row.act === "decide") ?? null : null;
      if (item.act === "approve" && approved?.id !== item.approvesDecisionId) {
        refuseItem(item, "DECISION_CHANGED", "CSRM risk decision has changed since it was read.");
      }
      // D-30: the executive approver's decision on a Critical risk is an exception, and always says why.
      if (part === "executive-approver" && item.act === "decide" && item.rationale === null) invalid();
      planned.push({ item, risk, rating, terms, part, own, approvesId: approved?.id ?? null });
    }

    const round = open as OpenAcceptanceRound;
    // The writes: one row per act, then the risk's cached state from the one derivation over its rows (D-32, D-33).
    const recordedAt = now.toISOString();
    const applied: RiskDecisionBatchResult["applied"] = [];
    const asked: Array<{ riskId: string; decisionId: string; approverId: string; revised: boolean }> = [];
    const states = new Map<string, unknown>([...scope].map(([riskId, risk]) => [riskId, risk.acceptanceState ?? null]));
    for (const { item, risk, rating, terms, part, own, approvesId } of planned) {
      const revision = nextRevisionOf(own, round.number);
      const { authority, reviewDate } = terms;
      const fingerprint = decisionFingerprint(risk);
      const created = await documents(strapi, DECISION_UID).create({ data: {
        risk: item.riskId,
        assessment: assessmentDocumentId,
        round: round.documentId,
        actor: caller.documentId,
        part,
        act: item.act,
        choice: item.choice,
        rationale: item.rationale,
        comment: item.comment,
        treatmentPlan: item.treatmentPlan,
        treatmentOwner: item.treatmentOwnerId,
        treatmentResolveDate: item.treatmentResolveDate,
        reviewDate,
        residualRating: rating,
        authority,
        fingerprint,
        fingerprintVersion: DECISION_FINGERPRINT_VERSION,
        snapshot: decisionSnapshot(risk),
        revision,
        supersedes: own?.id ?? null,
        approves: approvesId,
        recordedAt,
      } });
      const decisionId = relationId(created.documentId);
      if (!decisionId) throw new Error("CSRM risk decision was not created.");
      rows.push({
        id: decisionId, riskId: item.riskId, row: created, act: item.act, part, actorId: caller.documentId, choice: item.choice, revision,
        supersedesId: own?.id ?? null, approvesId, voidsIds: null, fingerprint, fingerprintVersion: DECISION_FINGERPRINT_VERSION,
        roundNumber: round.number, reviewDate, recordedAt,
      });
      const acceptanceState = deriveAcceptanceState({ rating, rows: rows.filter((row) => row.riskId === item.riskId), currentFingerprint: currentDecisionFingerprintOf(risk), appetite: appetite as RiskAppetite });
      await documents(strapi, RISK_UID).update({ documentId: item.riskId, data: { acceptanceState } });
      states.set(item.riskId, acceptanceState);
      applied.push({ riskId: item.riskId, decisionId, act: item.act, revision, acceptanceState });
      // D-54: a High risk owner's decision, or a Critical proposal, waits for the named executive approver.
      const approverId = relationId(risk.executiveApprover);
      if (part === "risk-owner" && acceptanceState === "awaiting-executive" && approverId !== null) {
        asked.push({ riskId: item.riskId, decisionId, approverId, revised: own !== null });
      }
    }

    if (applied.length > 0) {
      // D-55 (W17): the actor's own requests in the round no longer wait for them.
      await readNotificationsOnActing(trx as Knex.Transaction, { act: "record-risk-decisions", recipientDocumentId: caller.documentId, subjectDocumentId: assessmentDocumentId, now });
      const base = { actorDocumentId: caller.documentId, requestDocumentId, assessmentDocumentId, roundNumber: round.number, at: now } as const;
      const tell = (event: Omit<NotificationEvent, keyof typeof base>) => notify(strapi as unknown as NotifyStrapi, { ...base, ...event } as NotificationEvent);
      // D-54: the assigned analyst, once per batch; nobody while the request is unassigned.
      const allDecided = [...states.values()].every((state) => state === "decided");
      await tell({ kind: "decision-recorded", acceptance: { actCount: applied.length, allDecided } });
      for (const request of asked) {
        // D-55: a revision reads the approver's earlier request about this risk, and asks again (17.1-07's carry-over:
        // the read names the risk's own decision rows, never another risk's request).
        if (request.revised) {
          await readNotificationsOnReversal(trx as Knex.Transaction, {
            reversal: "revise-high-decision",
            subjectDocumentId: assessmentDocumentId,
            recipientDocumentId: request.approverId,
            decisionIds: rows.filter((row) => row.riskId === request.riskId && row.id !== request.decisionId).map((row) => row.id),
            now,
          });
        }
        await tell({ kind: "executive-approval-requested", executiveApproverDocumentId: request.approverId, acceptance: { decisionId: request.decisionId } });
      }
    }
    return { applied, unchanged };
  }));
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Withdrawal voids (D-39) and the cached state's proof (D-33)
 * ------------------------------------------------------------------------------------------------------------------- */

/**
 * Withdrawing a risk (Phase 16, only between rounds) voids its standing acts at once (D-39): one `void` row naming
 * them, cause `risk-withdrawn`, no round, the withdrawing analyst as actor; the risk's acceptanceState is cleared. It
 * runs in the withdrawal's own mutation and transaction (withdrawRisks), so every read and write joins it. It sends no
 * notification: participants never see the withdrawn risk or its void (Phase 16 D-08). A risk with no standing act
 * gets no row. A reinstated risk is decided again from the next submission, which sets it awaiting its owner.
 */
export async function voidStandingActsForWithdrawnRisk(strapi: DocumentReader, input: {
  riskDocumentId: string;
  assessmentDocumentId: string;
  actorDocumentId: string;
  at: Date;
}): Promise<{ voided: string[] }> {
  const rows = (await loadDecisionRows(strapi, input.assessmentDocumentId)).map(decisionRowFactsOf).filter((row) => row.riskId === input.riskDocumentId);
  const standing = standingActs(rows);
  if (standing.length > 0) {
    await documents(strapi, DECISION_UID).create({ data: {
      risk: input.riskDocumentId,
      assessment: input.assessmentDocumentId,
      round: null,
      actor: input.actorDocumentId,
      act: "void",
      voids: standing.map((row) => row.id),
      voidCause: "risk-withdrawn",
      recordedAt: input.at.toISOString(),
    } });
  }
  await documents(strapi, RISK_UID).update({ documentId: input.riskDocumentId, data: { acceptanceState: null } });
  return { voided: standing.map((row) => row.id) };
}

/** One risk whose stored acceptanceState is not what its rows give. */
export type AcceptanceStateMismatch = { riskId: string; stored: unknown; expected: AcceptanceState | null | "any-unset-without-acts" };

/**
 * The proof of D-33 (a test helper export, research Pattern 1): every risk's stored acceptanceState is the one
 * derivation's result over its rows. A withdrawn risk holds none. An active risk whose state is set holds
 * deriveAcceptanceState over its rows and its current content. An active risk may hold none only between rounds and
 * only with no standing act (added or reinstated since the last submission, which the next one sets); while an
 * acceptance round is open every active risk holds one. Returns the mismatches, none when the store agrees. Only for
 * an unreleased assessment (code review BW-10): release writes the decided treatment into the decision scope, so after
 * it the derivation no longer reads `decided` (deriveAcceptanceState's comment).
 */
export async function assertAcceptanceStateMatchesRows(strapi: DocumentReader, assessmentDocumentId: string): Promise<AcceptanceStateMismatch[]> {
  const all = await documents(strapi, RISK_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } } },
    fields: ["documentId", "withdrawnAt", "acceptanceState"],
    limit: 1_000,
  });
  const scope = new Map((await loadDecisionScopeRisks(strapi, assessmentDocumentId)).map((risk) => [String(risk.documentId), risk]));
  const rows = (await loadDecisionRows(strapi, assessmentDocumentId)).map(decisionRowFactsOf);
  // 22-07 (D-11): the cached state was written under the newest acceptance round's criteria (open, or the last one closed).
  const [latest] = await documents(strapi, "api::csrm-assessment-round.csrm-assessment-round").findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } }, kind: { $eq: "acceptance" } },
    fields: ["documentId", "closedAt", "criteria"],
    sort: ["number:desc"],
    limit: 1,
  });
  const open = latest !== undefined && (latest.closedAt === null || latest.closedAt === undefined);
  const appetite = criteriaAppetite(criteriaFor(latest ?? { criteria: null }));
  const mismatches: AcceptanceStateMismatch[] = [];
  for (const stored of all) {
    const riskId = String(stored.documentId);
    const state = stored.acceptanceState ?? null;
    const risk = scope.get(riskId);
    if (!risk || !isActiveRisk(stored)) {
      if (state !== null) mismatches.push({ riskId, stored: state, expected: null });
      continue;
    }
    // 18-REVIEW BS-02 (E-12 decision 3): the stored rating read through readScaleValue, as readiness reads it.
    const rating = scaleLabel("rating", risk.residualRating);
    if (rating === null) malformed();
    const own = rows.filter((row) => row.riskId === riskId);
    if (state === null) {
      if (open || standingActs(own).length > 0) mismatches.push({ riskId, stored: state, expected: "any-unset-without-acts" });
      continue;
    }
    const expected = deriveAcceptanceState({ rating, rows: own, currentFingerprint: currentDecisionFingerprintOf(risk), appetite });
    if (state !== expected) mismatches.push({ riskId, stored: state, expected });
  }
  return mismatches;
}
