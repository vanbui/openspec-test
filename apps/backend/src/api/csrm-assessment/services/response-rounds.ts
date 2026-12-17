/*
 * Phase 17 response rounds (D-09 to D-14; docs/contract-gaps/phase-17-response-rounds.md "Rounds" and
 * "Release-for-Response Readiness and the Editable Guard"). Only the request's assigned analyst, a human Security
 * Analyst, releases an assessment for response ("Release for response"), which opens a numbered round, asks every
 * participant for a response and, on the first round, writes the gate pair that nothing clears.
 *
 * - Release-for-response readiness (D-10) is a pure projection of facts the caller reads: an active Risk; per active
 *   Risk a statement, an inherent and a residual rating and an eligible owner who is not the assigned analyst (G-11);
 *   no AI-proposed value awaiting review (the assessment's own and each active Risk's), no open AI proposal and no AI
 *   job running, so nothing the AI wrote reaches first-line people unconfirmed; no round open; an editable assessment;
 *   an assigned request. The open operation refuses with RELEASE_FOR_RESPONSE_NOT_READY and the outstanding keys.
 * - Opening runs under Phase 13's request lock, then the assessment serialisation (withAssessmentLock), in one
 *   transaction: the assignee rule (assertAssignedAnalyst), the one editable guard, readiness, the 20-round limit, then
 *   the round, one requested response per participant (participantsOf, the one enumeration of participants) and the
 *   gate pair. This module is the gate pair's one write site (RB-W3). Plan 17-11 (D-34): each response starts from the
 *   same person's not-submitted draft of the previous round (carryForwardDraft), kept to the Risks they may still
 *   respond on and to eligible owners, and records `carriedFromRound`.
 * - Closing ("Close round {n}", D-12) runs under the same locks: the assignee rule, the guard's named variant for a
 *   close (every step but the round check), the round number must be the open round's (RESPONSE_ROUND_NOT_OPEN), then
 *   the round records who closed it and when, and every unsubmitted response becomes `not-submitted`, its draft kept.
 * - The open round fact (`loadOpenResponseRound`) is read inside the caller's transaction: the Document Service joins
 *   the transaction its caller opened (strapi.db.transaction), so the read sees what the lock holds.
 * - Plan 17-12 (D-57; W17): opening a round reads every earlier round's unread `response-requested` first, then tells
 *   each participant it asks through Phase 19.1's `notify`, in the round's own transaction, so a failure rolls both
 *   back with the round. Closing it reads the outstanding participants' requests and the assignee's unread submissions.
 */
import { activeRisks, isActiveRisk } from "../../../csrm/active-risk";
import { isEligiblePerson } from "../../../csrm/people/eligible-person";
import { activeRiskProposalJobs } from "../../../csrm/ai/risk-proposals/risk-proposal-workflow";
import { openRiskProposalSummary } from "../../../csrm/ai/risk-proposals/risk-proposals-read";
import type { Knex } from "knex";

import { isRegisteredSourceServiceUser } from "../../../platform/source-services";
import { withRequestLock, type RequestLockStrapi } from "../../csrm-assessment-request/services/request-lock";
import type { StageRecordingStrapi } from "../../../csrm/stage-history/stage-recorder";
import { readNotificationsOnReversal } from "../../csrm-notification/services/notification-repository";
import { notify, type NotificationEvent, type NotifyStrapi } from "../../csrm-notification/services/notification-service";
import { assertAssignedAnalyst, AssignedAnalystRefusal, type EligibilityUser } from "../../csrm-assessment-request/services/request-assignment-policy";
import { mayRespondOn, participantsOf, participationFactsFrom, participationOf } from "../../../csrm/assessment-participation";
import { carryForwardDraft, parseResponseDraft, responseDraftOwnerIds } from "./response-drafts";
import type { AnalystResponseStageFacts } from "./assessment-scope";
import { isReleasedAssessment } from "./released-assessment-read";
import { loadOpenAcceptanceRound } from "./acceptance-round-fact";
import { instant, personOf, relationId, RESPONSE_STATUSES, type ResponseStatus } from "./response-stage-helpers";
import {
  AssessmentWorkflowError,
  aiValuesAwaitingReview,
  assertAssessmentEditable,
  assertAssessmentEditableForRoundClose,
  isAssessmentRating,
  isMutableAssessment,
  withAssessmentLock,
  type AssessmentActor,
  type AssessmentMutationStrapi,
} from "./assessment-workflow";

type RecordValue = Record<string, unknown>;

/** The most response rounds one assessment holds (D-13; research §B). */
export const RESPONSE_ROUND_MAX = 20;
/** The round message's bound after trimming (D-09). */
export const ROUND_MESSAGE_MAX_LENGTH = 2000;

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";
const RESPONSE_UID = "api::csrm-round-response.csrm-round-response";
const ITEM_UID = "api::csrm-response-item.csrm-response-item";
const USER_UID = "api::idambox-user.idambox-user";
const ROUND_KIND = "response";
const ROUND_INVALID = "CSRM response round data is invalid.";
/* Plain text: no control character but a tab, line feed or carriage return. */
const DISALLOWED_CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u;

type Documents = {
  findOne: (query: RecordValue) => Promise<RecordValue | null>;
  findMany: (query: RecordValue) => Promise<RecordValue[]>;
  create: (query: { data: RecordValue }) => Promise<RecordValue>;
  update: (query: { documentId: string; data: RecordValue }) => Promise<RecordValue>;
  count: (query: RecordValue) => Promise<number>;
};
type DocumentReader = { documents: (uid: string) => unknown };
const documents = (strapi: DocumentReader, uid: string): Documents => strapi.documents(uid) as Documents;

/** What the round operations need of Strapi: the Document Service, the request lock and the assessment lock. */
export type ResponseRoundStrapi = AssessmentMutationStrapi & RequestLockStrapi;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 255;
}

function invalid(): never {
  throw new AssessmentWorkflowError(400, ROUND_INVALID);
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The open round fact
 * ------------------------------------------------------------------------------------------------------------------- */

/** The open response round of an assessment: at most one is open at a time (D-12). */
export type OpenResponseRound = { documentId: string; number: number };

/**
 * The assessment's open response round, the newest `response` round whose `closedAt` is null, or null. Called inside a
 * lock it reads in that transaction, so the guard decides on what the lock holds (W13). A malformed row fails closed.
 */
export async function loadOpenResponseRound(strapi: DocumentReader, assessmentDocumentId: string): Promise<OpenResponseRound | null> {
  const rows = await documents(strapi, ROUND_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } }, kind: { $eq: ROUND_KIND }, closedAt: { $null: true } },
    fields: ["documentId", "number"],
    sort: ["number:desc"],
    limit: 1,
  });
  const row = rows[0];
  if (!row) return null;
  if (!isId(row.documentId) || !Number.isSafeInteger(row.number) || (row.number as number) < 1) {
    throw new Error("CSRM response round state is malformed.");
  }
  return { documentId: row.documentId, number: row.number as number };
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Release-for-response readiness (D-10)
 * ------------------------------------------------------------------------------------------------------------------- */

/** The closed requirement keys (ReleaseForResponseRequirementKey). */
export const RELEASE_FOR_RESPONSE_KEYS = [
  "activeRisk", "riskStatement", "inherentRating", "residualRating", "eligibleOwner", "aiValuesConfirmed", "aiProposalsDecided",
  "noAiJobRunning", "noRoundOpen", "noAcceptanceRoundOpen", "assessmentEditable", "requestAssigned",
] as const;
export type ReleaseForResponseKey = (typeof RELEASE_FOR_RESPONSE_KEYS)[number];

/** The facts the projection decides from; the caller reads them, under the locks when it acts on them. */
export type ReleaseForResponseFacts = {
  /** The assessment with its Risks (statement, ratings, owner, withdrawal and AI provenance) and its own AI provenance. */
  assessment: unknown;
  /** The request's current assigned analyst, or null when nobody holds it. */
  assignedAnalystId: string | null;
  /** The owners of active Risks who are eligible people (active, not the Security Analyst Agent, not a source service). */
  eligibleOwnerIds: ReadonlySet<string>;
  /** The open risk AI proposals (Phase 16 D-42). */
  openAiProposals: number;
  /** Whether a risk AI proposal job of the assessment is queued or running. */
  aiJobRunning: boolean;
  /** Whether a response round is open. */
  responseRoundOpen: boolean;
  /** Phase 17.1 (D-22): whether an acceptance round is open; at most one round of either kind is open. */
  acceptanceRoundOpen: boolean;
  /** The undecided items of submitted responses of earlier rounds, on active Risks (D-13). */
  undecidedFromEarlierRounds: number;
};

export type ReleaseForResponseRequirement = {
  key: ReleaseForResponseKey;
  label: string;
  state: "met" | "outstanding";
  destination: string;
  riskId?: string;
};

export type ReleaseForResponseReadiness = {
  ready: boolean;
  requirements: ReleaseForResponseRequirement[];
  undecidedFromEarlierRounds: number;
};

const LABELS: Readonly<Record<ReleaseForResponseKey, string>> = {
  activeRisk: "At least one Risk",
  riskStatement: "Risk statement",
  inherentRating: "Inherent risk rating",
  residualRating: "Residual risk rating",
  eligibleOwner: "Eligible risk owner",
  aiValuesConfirmed: "Review of AI proposals",
  aiProposalsDecided: "Decisions on AI proposals",
  noAiJobRunning: "No AI request running",
  noRoundOpen: "No response round open",
  noAcceptanceRoundOpen: "No acceptance round open",
  assessmentEditable: "Assessment can be changed",
  requestAssigned: "Request assigned to a Security Analyst",
};

function riskAnchor(riskId: string): string {
  return `risk-${encodeURIComponent(riskId)}`;
}

/**
 * Release-for-response readiness (D-10), in 17-UI-SPEC §3.1's order: the active Risk, each active Risk's four rows (with
 * its riskId and its card's anchor), then the assessment's rows. Destinations are bare anchors, as release readiness's
 * are, because the web prefixes `#`. Pure: it reads nothing.
 */
export function projectReleaseForResponseReadiness(facts: ReleaseForResponseFacts): ReleaseForResponseReadiness {
  const assessment = isRecord(facts.assessment) ? facts.assessment : {};
  const risks = activeRisks(Array.isArray(assessment.risks) ? assessment.risks : []).filter(isRecord);
  const requirements: ReleaseForResponseRequirement[] = [];
  const row = (key: ReleaseForResponseKey, met: boolean, destination: string, riskId?: string) => {
    requirements.push({ key, label: LABELS[key], state: met ? "met" : "outstanding", destination, ...(riskId === undefined ? {} : { riskId }) });
  };
  row("activeRisk", risks.length > 0, "identified-risks");
  const riskIds: string[] = [];
  for (const risk of risks) {
    const riskId = relationId(risk.documentId);
    if (riskId === null) throw new AssessmentWorkflowError(400, "CSRM assessment Risk identity is invalid.");
    riskIds.push(riskId);
    const destination = riskAnchor(riskId);
    const ownerId = relationId(risk.riskOwner);
    row("riskStatement", typeof risk.riskStatement === "string" && risk.riskStatement.trim().length > 0, destination, riskId);
    row("inherentRating", isAssessmentRating(risk.inherentRating), destination, riskId);
    row("residualRating", isAssessmentRating(risk.residualRating), destination, riskId);
    row("eligibleOwner", ownerId !== null && ownerId !== facts.assignedAnalystId && facts.eligibleOwnerIds.has(ownerId), destination, riskId);
  }
  // Worker instruction 1: the assessment's own AI values count as well as each active Risk's (the participant
  // projection masks only Risks, D-26). The row leads to the first record awaiting review.
  const assessmentAwaits = aiValuesAwaitingReview(assessment, "assessment");
  const riskAwaiting = risks.findIndex((risk) => aiValuesAwaitingReview(risk, "risk"));
  row("aiValuesConfirmed", !assessmentAwaits && riskAwaiting < 0, assessmentAwaits || riskAwaiting < 0 ? "assessment-details" : riskAnchor(riskIds[riskAwaiting]));
  row("aiProposalsDecided", facts.openAiProposals <= 0, "ai-proposals");
  row("noAiJobRunning", !facts.aiJobRunning, "ai-proposals");
  row("noRoundOpen", !facts.responseRoundOpen, "response-round");
  // Phase 17.1 (D-22; the Phase 17 amendment): at most one round of either kind is open.
  row("noAcceptanceRoundOpen", !facts.acceptanceRoundOpen, "acceptance-round");
  row("assessmentEditable", isMutableAssessment(assessment), "assessment-details");
  row("requestAssigned", facts.assignedAnalystId !== null, "assignment");
  return {
    ready: requirements.every((requirement) => requirement.state === "met"),
    requirements,
    undecidedFromEarlierRounds: Math.max(0, facts.undecidedFromEarlierRounds),
  };
}

/** The outstanding keys, each named once, in the readiness order (ReleaseForResponseNotReadyErrorResponse). */
export function outstandingReleaseForResponseKeys(readiness: ReleaseForResponseReadiness): ReleaseForResponseKey[] {
  return [...new Set(readiness.requirements.filter((requirement) => requirement.state === "outstanding").map((requirement) => requirement.key))];
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The facts readiness reads
 * ------------------------------------------------------------------------------------------------------------------- */

/** The eligible people among `ownerIds` (Phase 19.1's isEligiblePerson; a registered source service never is). */
async function eligibleOwnerIdsOf(strapi: DocumentReader, ownerIds: ReadonlySet<string>): Promise<Set<string>> {
  const eligible = new Set<string>();
  for (const ownerId of ownerIds) {
    const registeredSourceService = await isRegisteredSourceServiceUser(strapi as never, ownerId);
    const user = await documents(strapi, USER_UID).findOne({ documentId: ownerId, fields: ["documentId", "accountStatus"], populate: { roles: { fields: ["name"] } } });
    if (!user || user.documentId !== ownerId) continue;
    if (isEligiblePerson({ registeredSourceService, accountStatus: user.accountStatus, roles: Array.isArray(user.roles) ? user.roles as Array<{ name?: unknown }> : null })) {
      eligible.add(ownerId);
    }
  }
  return eligible;
}

/**
 * The decisions still owed on submitted responses (D-13, D-41): undecided items on active Risks, the first such Risk,
 * and how many of them belong to closed rounds (the earlier rounds' count while a round is open).
 */
export type ResponseDecisionFacts = { undecidedCount: number; firstUndecidedRiskId: string | null; closedRoundsUndecidedCount: number };

/*
 * The one filter both reads below share: the undecided items of the assessment's submitted responses (a comment takes
 * no decision) on its active Risks (an item on a withdrawn Risk lapses with the withdrawal, D-40).
 */
async function loadUndecidedResponseItems(strapi: DocumentReader, assessmentDocumentId: string): Promise<RecordValue[]> {
  const items = await documents(strapi, ITEM_UID).findMany({
    filters: {
      assessment: { documentId: { $eq: assessmentDocumentId } },
      decision: { $null: true },
      kind: { $ne: "comment" },
      response: { status: { $eq: "submitted" } },
    },
    fields: ["documentId"],
    populate: { risk: { fields: ["documentId", "riskNumber", "withdrawnAt"] }, round: { fields: ["closedAt"] } },
  });
  return items.filter((item) => isRecord(item.risk) && isActiveRisk(item.risk));
}

/**
 * Phase 18 (18-09; F-W8): the undecided response items per active Risk, by loadResponseDecisionFacts's own filter, for
 * the risk table export's `responsesAwaitingDecision` column. A Risk with none is absent.
 */
export async function loadUndecidedResponseCountsByRisk(strapi: DocumentReader, assessmentDocumentId: string): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const item of await loadUndecidedResponseItems(strapi, assessmentDocumentId)) {
    const riskId = relationId((item.risk as RecordValue).documentId);
    if (riskId) counts[riskId] = (counts[riskId] ?? 0) + 1;
  }
  return counts;
}

/**
 * The undecided items of the assessment's submitted responses on its active Risks: their count and the first such Risk
 * by risk number. An item on a withdrawn Risk lapses with the withdrawal (D-40) and is not counted, and a comment takes
 * no decision (D-38, D-41; 17-13), so it never awaits one.
 */
export async function loadResponseDecisionFacts(strapi: DocumentReader, assessmentDocumentId: string): Promise<ResponseDecisionFacts> {
  const undecided = await loadUndecidedResponseItems(strapi, assessmentDocumentId);
  const risks = undecided.map((item) => item.risk as RecordValue);
  const first = [...risks].sort((left, right) => String(left.riskNumber ?? "").localeCompare(String(right.riskNumber ?? "")))[0];
  const closedRoundsUndecidedCount = undecided.filter((item) => isRecord(item.round) && item.round.closedAt !== null && item.round.closedAt !== undefined).length;
  return { undecidedCount: undecided.length, firstUndecidedRiskId: first ? relationId(first.documentId) : null, closedRoundsUndecidedCount };
}

/** The request's facts the round operations decide on, read under the request lock. */
type RoundRequest = { documentId: string; requestorId: string | null; assigneeId: string | null };

async function loadRoundRequest(strapi: DocumentReader, requestDocumentId: string): Promise<RoundRequest> {
  const request = await documents(strapi, REQUEST_UID).findOne({
    documentId: requestDocumentId,
    fields: ["documentId"],
    populate: { requestor: { fields: ["documentId"] }, assignedAnalyst: { fields: ["documentId"] } },
  });
  if (!request) throw new AssessmentWorkflowError(404, "CSRM assessment was not found.");
  return { documentId: requestDocumentId, requestorId: relationId(request.requestor), assigneeId: relationId(request.assignedAnalyst) };
}

/** The request an assessment belongs to, read before the locks so the request lock is taken first. */
async function assessmentRequestId(strapi: DocumentReader, assessmentDocumentId: string): Promise<string> {
  if (!isId(assessmentDocumentId)) throw new AssessmentWorkflowError(404, "CSRM assessment was not found.");
  const assessment = await documents(strapi, ASSESSMENT_UID).findOne({
    documentId: assessmentDocumentId,
    fields: ["documentId"],
    populate: { assessmentRequest: { fields: ["documentId"] } },
  });
  if (!assessment) throw new AssessmentWorkflowError(404, "CSRM assessment was not found.");
  const requestDocumentId = relationId(assessment.assessmentRequest);
  // Phase 17.1 (decision 17): an assessment that holds no request is a broken record, never a stale view.
  if (!requestDocumentId) throw new AssessmentWorkflowError(409, "CSRM assessment edit transition is invalid.", "ASSESSMENT_RECORD_UNAVAILABLE");
  return requestDocumentId;
}

/* The grants eligibility reads (isEligibleAssignee): each role's functions and their FunctionApis. */
const ELIGIBILITY_ROLES_POPULATE = {
  roles: { fields: ["name"], populate: { functions: { fields: ["name"], populate: { functionApis: { fields: ["url"] } } } } },
} as const;

/** The caller as the assignee rule reads it at the moment of use: their own user with its grants; null for a source service. */
async function loadCallerUser(strapi: DocumentReader, documentId: string): Promise<EligibilityUser | null> {
  if (await isRegisteredSourceServiceUser(strapi as never, documentId)) return null;
  const user = await documents(strapi, USER_UID).findOne({ documentId, fields: ["documentId", "accountStatus"], populate: ELIGIBILITY_ROLES_POPULATE });
  if (!user || typeof user.documentId !== "string") return null;
  return { documentId: user.documentId, accountStatus: user.accountStatus, roles: Array.isArray(user.roles) ? user.roles as EligibilityUser["roles"] : [] };
}

/*
 * The current owners of the locked assessment's non-withdrawn Risks (G-11), as the assignee rule reads them (BA-04),
 * and, from Phase 17.1 (17.1-06; 17.1-05's review acts' rule), their named executive approvers, read from the same
 * locked load (assessmentReleasePopulate loads `executiveApprover`): neither controls the assessment's rounds.
 */
function namedOwnersOfLocked(assessment: RecordValue): ReadonlySet<string> {
  const facts = participationFactsFrom(assessment, isReleasedAssessment);
  if (!facts) throw new Error("CSRM assessment participation facts are malformed.");
  const named = new Set(facts.risks.filter((risk) => risk.active && risk.ownerId !== null).map((risk) => risk.ownerId as string));
  for (const risk of Array.isArray(assessment.risks) ? assessment.risks : []) {
    const approverId = isRecord(risk) && isActiveRisk(risk) ? relationId(risk.executiveApprover) : null;
    if (approverId !== null) named.add(approverId);
  }
  return named;
}

/*
 * Phase 13's assignee rule (D-10), re-evaluated at use with the named owners of the assessment held under the lock
 * (17-REVIEW BA-04), answered as this workflow's error with its closed reason.
 */
function assertRoundController(request: RoundRequest, actor: AssessmentActor & { humanAnalyst: boolean }, callerUser: EligibilityUser | null, namedOwnerDocumentIds: ReadonlySet<string>): void {
  try {
    assertAssignedAnalyst({
      request: { requestorDocumentId: request.requestorId, assigneeDocumentId: request.assigneeId, namedOwnerDocumentIds },
      caller: { documentId: actor.documentId, humanAnalyst: actor.humanAnalyst },
      callerUser,
    });
  } catch (error) {
    if (error instanceof AssignedAnalystRefusal) throw new AssessmentWorkflowError(error.status, error.message, error.reason);
    throw error;
  }
}

/** Release-for-response readiness of a loaded assessment, with the facts read beside it. */
export async function readReleaseForResponseReadiness(strapi: DocumentReader, input: {
  assessment: RecordValue;
  assessmentDocumentId: string;
  assignedAnalystId: string | null;
  responseRoundOpen: boolean;
  acceptanceRoundOpen: boolean;
}): Promise<ReleaseForResponseReadiness> {
  const owners = new Set<string>();
  for (const risk of activeRisks(Array.isArray(input.assessment.risks) ? input.assessment.risks : [])) {
    const ownerId = isRecord(risk) ? relationId(risk.riskOwner) : null;
    if (ownerId !== null) owners.add(ownerId);
  }
  return projectReleaseForResponseReadiness({
    assessment: input.assessment,
    assignedAnalystId: input.assignedAnalystId,
    eligibleOwnerIds: await eligibleOwnerIdsOf(strapi, owners),
    openAiProposals: (await openRiskProposalSummary(strapi as never, input.assessmentDocumentId)).openCount,
    aiJobRunning: (await activeRiskProposalJobs(strapi as never, input.assessmentDocumentId)).length > 0,
    responseRoundOpen: input.responseRoundOpen,
    acceptanceRoundOpen: input.acceptanceRoundOpen,
    undecidedFromEarlierRounds: (await loadResponseDecisionFacts(strapi, input.assessmentDocumentId)).closedRoundsUndecidedCount,
  });
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The round as the operations answer it (ResponseRound)
 * ------------------------------------------------------------------------------------------------------------------- */

/** One round with who opened and closed it and its response counts (ResponseRound). */
export function projectResponseRound(round: RecordValue, counts: { askedCount: number; submittedCount: number }): RecordValue {
  return {
    number: round.number,
    openedAt: instant(round.openedAt),
    openedBy: personOf(round.openedBy),
    message: typeof round.message === "string" ? round.message : null,
    closedAt: instant(round.closedAt),
    closedBy: personOf(round.closedBy),
    askedCount: counts.askedCount,
    submittedCount: counts.submittedCount,
  };
}

const ROUND_PEOPLE_POPULATE = { openedBy: { fields: ["documentId", "displayName"] }, closedBy: { fields: ["documentId", "displayName"] } } as const;

async function roundCounts(strapi: DocumentReader, roundDocumentId: string): Promise<{ askedCount: number; submittedCount: number }> {
  const responses = await documents(strapi, RESPONSE_UID).findMany({ filters: { round: { documentId: { $eq: roundDocumentId } } }, fields: ["status"] });
  return { askedCount: responses.length, submittedCount: responses.filter((response) => response.status === "submitted").length };
}

async function projectedRound(strapi: DocumentReader, roundDocumentId: string): Promise<RecordValue> {
  const round = await documents(strapi, ROUND_UID).findOne({ documentId: roundDocumentId, populate: ROUND_PEOPLE_POPULATE });
  if (!round) throw new Error("CSRM response round was not found after its write.");
  return projectResponseRound(round, await roundCounts(strapi, roundDocumentId));
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Carry-forward (D-34)
 * ------------------------------------------------------------------------------------------------------------------- */

/**
 * The not-submitted drafts of round `roundNumber` of the assessment, by responder: what each person left when that
 * round closed. Empty before the first round, and for a person who submitted or never saved.
 */
async function previousRoundDrafts(strapi: DocumentReader, assessmentDocumentId: string, roundNumber: number): Promise<Map<string, unknown>> {
  const drafts = new Map<string, unknown>();
  if (roundNumber < 1) return drafts;
  const [previous] = await documents(strapi, ROUND_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } }, kind: { $eq: ROUND_KIND }, number: { $eq: roundNumber } },
    fields: ["documentId"],
    limit: 1,
  });
  if (!previous || !isId(previous.documentId)) return drafts;
  const responses = await documents(strapi, RESPONSE_UID).findMany({
    filters: { round: { documentId: { $eq: previous.documentId } }, status: { $eq: "not-submitted" } },
    fields: ["draft"],
    populate: { responder: { fields: ["documentId"] } },
  });
  for (const response of responses) {
    const responderId = relationId(response.responder);
    if (responderId !== null && response.draft !== null && response.draft !== undefined) drafts.set(responderId, response.draft);
  }
  return drafts;
}

/** Every owner the carried drafts name (control owners and proposed owners), so their eligibility is read once. */
function carriedOwnerIds(drafts: Iterable<unknown>): Set<string> {
  const ids = new Set<string>();
  for (const value of drafts) {
    const draft = parseResponseDraft(value);
    if (!draft) continue;
    const { controlOwnerIds, proposedOwnerIds } = responseDraftOwnerIds(draft);
    for (const id of [...controlOwnerIds, ...proposedOwnerIds]) ids.add(id);
  }
  return ids;
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Release for response: open round n
 * ------------------------------------------------------------------------------------------------------------------- */

/** The closed open body: `{}` or `{ message }`, the message plain text of at most 2,000 characters after trimming. */
export function parseResponseRoundOpen(body: unknown): { message: string | null } {
  if (body === undefined || body === null) return { message: null };
  if (!isRecord(body) || Object.keys(body).some((key) => key !== "message")) invalid();
  if (body.message === undefined) return { message: null };
  if (typeof body.message !== "string") invalid();
  const message = body.message.trim();
  if (message.length > ROUND_MESSAGE_MAX_LENGTH || DISALLOWED_CONTROL.test(message)) invalid();
  return { message: message.length === 0 ? null : message };
}

/**
 * "Release for response" (D-09 to D-11, D-13): opens round n of the assessment as its assigned analyst, in one
 * transaction under the request lock then the assessment serialisation. Refusals, in order: 400 for the body, 404 for
 * an unknown assessment, Phase 13's REQUEST_UNASSIGNED (409) and NOT_ASSIGNED_ANALYST (403), the one editable guard
 * (ASSESSMENT_NOT_MUTABLE, RESPONSE_ROUND_OPEN, ACCEPTANCE_ROUND_OPEN, ACTOR_IS_RISK_OWNER, ACTOR_IS_EXECUTIVE_APPROVER), RELEASE_FOR_RESPONSE_NOT_READY with the outstanding
 * keys, then RESPONSE_ROUND_LIMIT beyond 20 rounds. A refusal writes nothing.
 */
export async function openResponseRound(input: {
  strapi: ResponseRoundStrapi;
  assessmentDocumentId: string;
  /** The acting IdamBox User and whether the policy admitted them through the human Security Analyst role. */
  actor: AssessmentActor & { humanAnalyst: boolean };
  body: unknown;
  now?: () => Date;
}): Promise<RecordValue> {
  const { strapi, assessmentDocumentId, actor } = input;
  const { message } = parseResponseRoundOpen(input.body);
  if (!isId(actor.documentId)) invalid();
  // Phase 21 (D-07): read at call time, because the stage history's fact reader imports this module.
  const { withStageRecording } = await import("../../../csrm/stage-history/stage-recorder");
  const requestDocumentId = await assessmentRequestId(strapi, assessmentDocumentId);
  return withRequestLock(strapi, requestDocumentId, () => withAssessmentLock(strapi, assessmentDocumentId, async ({ assessment, trx }) => {
    // Phase 17.1 (decision 17): the assessment moved to another request between the read before the locks and this one.
    if (relationId(assessment.assessmentRequest) !== requestDocumentId) throw new AssessmentWorkflowError(409, "CSRM assessment edit transition is invalid.", "ASSESSMENT_CHANGED");
    const request = await loadRoundRequest(strapi, requestDocumentId);
    assertRoundController(request, actor, await loadCallerUser(strapi, actor.documentId), namedOwnersOfLocked(assessment));
    assertAssessmentEditable({ assessment, actor });
    const readiness = await readReleaseForResponseReadiness(strapi, {
      assessment,
      assessmentDocumentId,
      assignedAnalystId: request.assigneeId,
      responseRoundOpen: assessment.openResponseRound !== null,
      acceptanceRoundOpen: assessment.openAcceptanceRound !== null,
    });
    if (!readiness.ready) {
      throw new AssessmentWorkflowError(409, "CSRM assessment is not ready to release for response.", "RELEASE_FOR_RESPONSE_NOT_READY", outstandingReleaseForResponseKeys(readiness));
    }
    const rounds = documents(strapi, ROUND_UID);
    const latest = await rounds.findMany({
      filters: { assessment: { documentId: { $eq: assessmentDocumentId } }, kind: { $eq: ROUND_KIND } },
      fields: ["number"], sort: ["number:desc"], limit: 1,
    });
    const highest = latest.length > 0 && Number.isSafeInteger(latest[0].number) ? latest[0].number as number : 0;
    if (highest >= RESPONSE_ROUND_MAX) {
      throw new AssessmentWorkflowError(409, "CSRM assessment has had its 20 response rounds.", "RESPONSE_ROUND_LIMIT");
    }
    const facts = participationFactsFrom(assessment, isReleasedAssessment);
    if (!facts) throw new Error("CSRM assessment participation facts are malformed.");
    const openedAt = (input.now ?? (() => new Date()))().toISOString();
    /*
     * Phase 21 (D-05, D-07, D-10): the round's opening is the request's entry to the response stage, recorded at the
     * round's openedAt with the round, in this transaction after the request lock (the recorder re-takes the held row).
     */
    let openedRoundId: string | null = null;
    return withStageRecording(strapi as unknown as StageRecordingStrapi, {
      requestDocumentId, cause: "response-round-opened", actorDocumentId: actor.documentId, at: new Date(openedAt),
      roundDocumentId: () => openedRoundId,
    }, async () => {
      // D-34: read before this round exists, the previous round's not-submitted drafts, which seed each person's response.
      const carried = await previousRoundDrafts(strapi, assessmentDocumentId, highest);
      const round = await rounds.create({ data: {
        assessment: assessmentDocumentId, kind: ROUND_KIND, number: highest + 1, openedAt, openedBy: actor.documentId, message,
      } });
      const roundDocumentId = relationId(round.documentId);
      if (!roundDocumentId) throw new Error("CSRM response round was not created.");
      openedRoundId = roundDocumentId;
      // This round opens the gate (on round 1, below), so who may respond on what is asked of the facts with it set.
      const gated = { ...facts, sharedWithParticipantsAt: facts.sharedWithParticipantsAt ?? openedAt };
      const activeRiskIds = facts.risks.filter((risk) => risk.active).map((risk) => risk.documentId);
      const eligibleOwnerIds = await eligibleOwnerIdsOf(strapi, carriedOwnerIds(carried.values()));
      const asked: NonNullable<NotificationEvent["participants"]>[number][] = [];
      // D-09: one requested response per participant, with the parts and the active Risks they hold at opening; D-34: a
      // person's not-submitted draft of the previous round seeds it, kept to the Risks they may still respond on
      // (mayRespondOn) and to eligible owners, and the response records the round it came from.
      // Phase 17.1 (D-18): a response round asks the Requestor and the risk owners; an executive approver responds on
      // nothing, so a person who is only that is not asked, and the parts at opening are the respondents' two.
      for (const participant of participantsOf(facts).filter((person) => person.parts.includes("requestor") || person.parts.includes("risk-owner"))) {
        const respondentParts = participant.parts.filter((part) => part !== "executive-approver");
        // D-57: told once, in the requestor part when they are the Requestor (whatever Risks they also own).
        asked.push({ documentId: participant.personId, part: participant.parts.includes("requestor") ? "requestor" : "risk-owner" });
        const participation = participationOf(participant.personId, gated);
        const permittedRiskIds = activeRiskIds.filter((riskId) => mayRespondOn(participation, riskId, activeRiskIds));
        const previous = carried.get(participant.personId);
        const seed = previous === undefined
          ? null
          : carryForwardDraft(previous, { permittedRiskIds, eligibleOwnerIds, assignedAnalystId: request.assigneeId });
        await documents(strapi, RESPONSE_UID).create({ data: {
          round: roundDocumentId,
          assessment: assessmentDocumentId,
          responder: participant.personId,
          partsAtOpening: { schemaVersion: 1, parts: respondentParts, ownedRiskIds: [...participant.ownRiskIds] },
          status: "requested",
          draft: seed,
          nothingToAdd: false,
          ...(seed === null ? {} : { carriedFromRound: highest }),
        } });
      }
      const at = new Date(openedAt);
      // W17: every earlier round's unread request is read first, so this read never reaches the round's own (below).
      await readNotificationsOnReversal(trx as Knex.Transaction, { reversal: "open-response-round", subjectDocumentId: assessmentDocumentId, now: at });
      // D-57: each participant asked is told in the round's transaction; notify drops the actor and anyone ineligible.
      await notify(strapi as unknown as NotifyStrapi, {
        kind: "response-requested",
        actorDocumentId: actor.documentId,
        requestDocumentId,
        assessmentDocumentId,
        roundNumber: highest + 1,
        participants: asked,
        at,
      });
      // D-11 (RB-W3): the gate pair, on the first release for response only, the one place it is ever written; never cleared.
      if (facts.sharedWithParticipantsAt === null) {
        await documents(strapi, ASSESSMENT_UID).update({
          documentId: assessmentDocumentId,
          data: { sharedWithParticipantsAt: openedAt, sharedWithParticipantsBy: actor.documentId },
        });
      }
      return projectedRound(strapi, roundDocumentId);
    });
  }));
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Close round {n}
 * ------------------------------------------------------------------------------------------------------------------- */

/** The close's round number, a whole number from the path, and its closed body: none or `{}`. */
export function parseResponseRoundClose(roundNumber: unknown, body: unknown): number {
  if (typeof roundNumber !== "string" || !/^[1-9][0-9]{0,8}$/u.test(roundNumber)) invalid();
  if (body !== undefined && body !== null && (!isRecord(body) || Object.keys(body).length > 0)) invalid();
  return Number(roundNumber);
}

/**
 * "Close round {n}" (D-12): closes the assessment's open response round as the request's assigned analyst, in one
 * transaction under the request lock then the assessment serialisation. Refusals, in order: 400 for the number or the
 * body, 404 for an unknown assessment, Phase 13's REQUEST_UNASSIGNED and NOT_ASSIGNED_ANALYST, the guard's close variant
 * (ASSESSMENT_NOT_MUTABLE, ACTOR_IS_RISK_OWNER), then RESPONSE_ROUND_NOT_OPEN when `roundNumber` is not the open round.
 * The gate pair is never touched.
 */
export async function closeResponseRound(input: {
  strapi: ResponseRoundStrapi;
  assessmentDocumentId: string;
  roundNumber: unknown;
  actor: AssessmentActor & { humanAnalyst: boolean };
  body: unknown;
  now?: () => Date;
}): Promise<RecordValue> {
  const { strapi, assessmentDocumentId, actor } = input;
  const roundNumber = parseResponseRoundClose(input.roundNumber, input.body);
  if (!isId(actor.documentId)) invalid();
  // Phase 21 (D-07): read at call time, because the stage history's fact reader imports this module.
  const { withStageRecording } = await import("../../../csrm/stage-history/stage-recorder");
  const requestDocumentId = await assessmentRequestId(strapi, assessmentDocumentId);
  return withRequestLock(strapi, requestDocumentId, () => withAssessmentLock(strapi, assessmentDocumentId, async ({ assessment, trx }) => {
    // Phase 17.1 (decision 17): the assessment moved to another request between the read before the locks and this one.
    if (relationId(assessment.assessmentRequest) !== requestDocumentId) throw new AssessmentWorkflowError(409, "CSRM assessment edit transition is invalid.", "ASSESSMENT_CHANGED");
    const request = await loadRoundRequest(strapi, requestDocumentId);
    assertRoundController(request, actor, await loadCallerUser(strapi, actor.documentId), namedOwnersOfLocked(assessment));
    assertAssessmentEditableForRoundClose({ assessment, actor });
    const open = assessment.openResponseRound as OpenResponseRound | null;
    if (!open || open.number !== roundNumber) {
      throw new AssessmentWorkflowError(409, "CSRM response round is not the open round.", "RESPONSE_ROUND_NOT_OPEN");
    }
    const closedAt = (input.now ?? (() => new Date()))().toISOString();
    // Phase 21 (D-05, D-07, D-10): the close is the request's entry to rework, at the round's closedAt, with the round.
    return withStageRecording(strapi as unknown as StageRecordingStrapi, {
      requestDocumentId, cause: "response-round-closed", actorDocumentId: actor.documentId, at: new Date(closedAt),
      roundDocumentId: open.documentId,
    }, async () => {
      await documents(strapi, ROUND_UID).update({ documentId: open.documentId, data: { closedAt, closedBy: actor.documentId, outcome: "closed" } });
      // Every response still awaited ends this round as not submitted; its draft is kept for the next round (D-12, D-34).
      const awaited = await documents(strapi, RESPONSE_UID).findMany({
        filters: { round: { documentId: { $eq: open.documentId } }, status: { $in: ["requested", "draft"] } },
        fields: ["documentId"],
      });
      for (const response of awaited) {
        if (isId(response.documentId)) await documents(strapi, RESPONSE_UID).update({ documentId: response.documentId, data: { status: "not-submitted" } });
      }
      // W17 (D-21): no response waits now. Every unread request and submission on the assessment is this round's.
      await readNotificationsOnReversal(trx as Knex.Transaction, { reversal: "close-response-round", subjectDocumentId: assessmentDocumentId, now: new Date(closedAt) });
      return projectedRound(strapi, open.documentId);
    });
  }));
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The response stage as the detail reads it (D-06, D-10, D-13, D-37)
 * ------------------------------------------------------------------------------------------------------------------- */

function responseStatusOf(value: unknown): ResponseStatus | null {
  return typeof value === "string" && (RESPONSE_STATUSES as readonly string[]).includes(value) ? value as ResponseStatus : null;
}

/*
 * What the analyst detail's response stage reads beside the detail: the participation facts (the requestor, every Risk
 * with its current owner by risk number, the gate) with the people's names, the assigned analyst, and the release
 * facts. No `fields` list on the assessment: the gate is a private attribute, which a query's `fields` refuses.
 */
const STAGE_POPULATE = {
  assessmentRequest: { populate: { requestor: { fields: ["documentId", "displayName"] }, assignedAnalyst: { fields: ["documentId", "displayName"] } } },
  risks: { sort: ["riskNumber:asc"], populate: { riskOwner: { fields: ["documentId", "displayName"] } } },
  approvedBy: true,
} as const;

/**
 * The analyst detail's response stage facts (D-06, D-10, D-13, D-37), read outside any lock: the participants and their
 * names, every response round newest first with its counts, each participant's response in the open round or else the
 * latest one, the closed rounds' undecided items, release-for-response readiness, the assigned analyst, and whether the
 * viewer may release and close (the assignee, an eligible human Security Analyst who owns no Risk of it).
 */
export async function loadAnalystResponseStage(strapi: DocumentReader, input: {
  assessmentDocumentId: string;
  viewerId: string | null;
  /** The policy's fact: a human Security Analyst held by an eligible person (WR-101). */
  eligibleHumanAnalyst: boolean;
}): Promise<AnalystResponseStageFacts> {
  const { assessmentDocumentId } = input;
  const document = await documents(strapi, ASSESSMENT_UID).findOne({ documentId: assessmentDocumentId, populate: STAGE_POPULATE });
  if (!document) throw new AssessmentWorkflowError(404, "CSRM assessment was not found.");
  const facts = participationFactsFrom(document, isReleasedAssessment);
  if (!facts) throw new Error("CSRM assessment participation facts are malformed.");
  const request = isRecord(document.assessmentRequest) ? document.assessmentRequest : {};
  const names = new Map<string, string>();
  for (const person of [request.requestor, ...(Array.isArray(document.risks) ? document.risks.map((risk) => (isRecord(risk) ? risk.riskOwner : null)) : [])]) {
    const known = personOf(person);
    if (known) names.set(known.documentId, known.displayName);
  }

  const roundRows = await documents(strapi, ROUND_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } }, kind: { $eq: ROUND_KIND } },
    populate: ROUND_PEOPLE_POPULATE,
    sort: ["number:desc"],
    limit: RESPONSE_ROUND_MAX,
  });
  const responses = await documents(strapi, RESPONSE_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } } },
    fields: ["status", "submittedAt"],
    populate: { round: { fields: ["documentId"] }, responder: { fields: ["documentId"] } },
  });
  const byRound = new Map<string, RecordValue[]>();
  for (const response of responses) {
    const roundId = relationId(response.round);
    if (roundId === null) continue;
    byRound.set(roundId, [...(byRound.get(roundId) ?? []), response]);
  }
  const rounds = roundRows.map((round) => {
    const asked = byRound.get(String(round.documentId)) ?? [];
    return projectResponseRound(round, { askedCount: asked.length, submittedCount: asked.filter((response) => response.status === "submitted").length });
  });
  const open = roundRows.find((round) => round.closedAt === null || round.closedAt === undefined);
  const focus = open ?? roundRows[0];
  const focusResponses = new Map<string, { status: ResponseStatus | null; submittedAt: string | null }>();
  for (const response of focus ? byRound.get(String(focus.documentId)) ?? [] : []) {
    const responderId = relationId(response.responder);
    if (responderId !== null) focusResponses.set(responderId, { status: responseStatusOf(response.status), submittedAt: instant(response.submittedAt) });
  }

  const assignedAnalyst = personOf(request.assignedAnalyst);
  const viewerOwns = input.viewerId !== null && participationOf(input.viewerId, facts).ownRiskIds.length > 0;
  const acceptanceRoundOpen = (await loadOpenAcceptanceRound(strapi, assessmentDocumentId)) !== null;
  return {
    facts,
    names,
    released: isReleasedAssessment(document),
    responseRoundOpen: open !== undefined,
    acceptanceRoundOpen,
    rounds,
    focusResponses,
    undecidedCount: (await loadResponseDecisionFacts(strapi, assessmentDocumentId)).closedRoundsUndecidedCount,
    releaseForResponseReadiness: await readReleaseForResponseReadiness(strapi, {
      assessment: document,
      assessmentDocumentId,
      assignedAnalystId: assignedAnalyst?.documentId ?? null,
      responseRoundOpen: open !== undefined,
      acceptanceRoundOpen,
    }),
    assignedAnalyst,
    viewerId: input.viewerId,
    viewerMayAct: input.eligibleHumanAnalyst && input.viewerId !== null && input.viewerId === assignedAnalyst?.documentId && !viewerOwns,
  };
}

/**
 * The participant detail's round (ParticipantRoundSummary; D-25, D-37): the open round, or else the latest one, with
 * who opened it and the viewer's own response status in it; null before the first round.
 */
export async function loadParticipantRoundSummary(strapi: DocumentReader, assessmentDocumentId: string, viewerId: string): Promise<RecordValue | null> {
  const [latest] = await documents(strapi, ROUND_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } }, kind: { $eq: ROUND_KIND } },
    populate: { openedBy: { fields: ["documentId", "displayName"] } },
    sort: ["number:desc"],
    limit: 1,
  });
  if (!latest || !isId(latest.documentId)) return null;
  const [mine] = await documents(strapi, RESPONSE_UID).findMany({
    filters: { round: { documentId: { $eq: latest.documentId } }, responder: { documentId: { $eq: viewerId } } },
    fields: ["status"],
    limit: 1,
  });
  return {
    number: latest.number,
    openedAt: instant(latest.openedAt),
    openedByName: personOf(latest.openedBy)?.displayName ?? null,
    message: typeof latest.message === "string" ? latest.message : null,
    closedAt: instant(latest.closedAt),
    yourResponseStatus: mine ? responseStatusOf(mine.status) : null,
  };
}
