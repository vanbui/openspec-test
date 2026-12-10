/*
 * Phase 17.1 explicit review and peer approval (D-05, D-08, D-09, D-11 to D-14, D-54 to D-57;
 * docs/contract-gaps/phase-17.1-review-and-peer-approval.md "Explicit Review", "Peer Approval and the Review Policy",
 * "Operations, Functions, Reasons and Bounds" and "Write Discipline").
 *
 * - "Mark reviewed" is the request's assigned analyst's act alone. Under Phase 13's request lock, then the assessment's
 *   serialisation and row lock (withMutableAssessmentMutation with `transition: "none"`: a review is a fact about the
 *   content, never a content edit), it checks, in order: OWN_REQUEST (403) for an analyst who raised the request, Phase
 *   13's assertAssignedAnalyst (REQUEST_UNASSIGNED 409, NOT_ASSIGNED_ANALYST 403), the one editable guard
 *   (ASSESSMENT_NOT_MUTABLE, RESPONSE_ROUND_OPEN, ACTOR_IS_RISK_OWNER), then submission readiness without its last two
 *   requirements (REVIEW_NOT_READY with the outstanding items). It writes `reviewedBy`, `reviewedAt`, clears the
 *   withdrawal facts and appends a `reviewed` entry with the review-scope fingerprints, in one transaction, and changes
 *   no status. Its Undo, bound to the `reviewedAt` the toast offered, withdraws that review (record 1: the withdrawal
 *   facts and an `undone` entry), so an Undo for an older review never withdraws a newer one (REVIEW_NOT_CURRENT).
 * - Asking a colleague (`setPeerApprover`) is the assigned analyst's too, a compare-and-set on `expectedApproverId`; the
 *   colleague is told `peer-approval-requested` in the ask's transaction, and a replaced colleague's unread ask is read.
 * - Only the named colleague approves (`approveAsPeer`), bound to the review it attests (`reviewedAt`), re-checked for
 *   eligibility at the moment of use; the assignee is told `peer-approval-given`, and the colleague's ask is read.
 * - The eligible-colleague read (`listPeerApprovers`) returns exactly the people peerApproverEligibility admits, at most
 *   PEER_APPROVERS_LIMIT, as documentId and display name only.
 *
 * Gates read the review facts only, never the log (record 1); every act that appends refuses with 409
 * HISTORY_UNAVAILABLE and writes nothing when the log cannot take its entry (unreadable, or at REVIEW_LOG_MAX_ENTRIES).
 * Every refusal leaves persistence unchanged: each act decides before its one write, inside its transaction.
 */
import type { Knex } from "knex";

import { activeRisks, isActiveRisk } from "../../../csrm/active-risk";
import { overlayReleaseBaselines } from "../../../csrm/treatment/release-baseline-overlay";
import { activeRiskProposalJobs } from "../../../csrm/ai/risk-proposals/risk-proposal-workflow";
import { openRiskProposalSummary } from "../../../csrm/ai/risk-proposals/risk-proposals-read";
import {
  executiveApproverEligibility,
  peerApproverEligibility,
  type EligibilityCandidate,
  type PeerApproverIneligibilityReason,
} from "../../../csrm/acceptance/eligibility";
import { projectSubmissionReadiness, type SubmissionReadinessFacts, type SubmissionRiskFacts } from "../../../csrm/acceptance/readiness";
import {
  changedSections,
  latestReviewedEntry,
  parseReviewLog,
  PEER_APPROVAL_STATES,
  peerApprovalState,
  REVIEW_LOG_MAX_ENTRIES,
  REVIEW_STATES,
  reviewCurrency,
  reviewProgressOf,
  type ChangedSections,
  type PeerApprovalState,
  type ReviewEdit,
  type ReviewLog,
  type ReviewLogEntry,
  type ReviewState,
} from "../../../csrm/acceptance/review-currency";
import { reviewFingerprints, reviewFingerprintsMatching } from "../../../csrm/decision-fingerprint";
import { normalizeDateTime } from "../../../csrm/insights/utc-date";
import { isEligiblePerson } from "../../../csrm/people/eligible-person";
import { peerApprovalRequirement, reviewPolicy, type PeerApprovalRequirement } from "../../../csrm/review-policy";
import { riskAppetite, riskBands } from "../../../csrm/risk-scale";
import { HUMAN_SECURITY_ANALYST_ROLE_NAME } from "../../../policies/csrm-authorization";
import { isRegisteredSourceServiceUser, registeredSourceServiceUserDocumentIds } from "../../../iam/identity/source-principal";
import { assertAssignedAnalyst, AssignedAnalystRefusal, type EligibilityUser } from "../../csrm-assessment-request/services/request-assignment-policy";
import { withRequestLock, type RequestLockStrapi } from "../../csrm-assessment-request/services/request-lock";
import { projectPerson, resolvePeople, type Person } from "../../csrm-assessment-request/services/request-people";
import { readNotificationsOnActing, readNotificationsOnReversal } from "../../csrm-notification/services/notification-repository";
import { notify, type NotifyStrapi } from "../../csrm-notification/services/notification-service";
import {
  AssessmentWorkflowError,
  aiValuesAwaitingReview,
  assertMutableAssessment,
  assertNoResponseRoundOpen,
  assertAssessmentEditableForAcceptanceRecall,
  isMutableAssessment,
  withAssessmentLock,
  withMutableAssessmentMutation,
  type AssessmentMutationStrapi,
} from "./assessment-workflow";
import { participationOf } from "./assessment-participation";
import { loadOpenResponseRound, loadResponseDecisionFacts } from "./response-rounds";

type RecordValue = Record<string, unknown>;

/** The most people the eligible-colleague read returns (record 1, "Bounds"), in the form of Phase 13's assignable read. */
export const PEER_APPROVERS_LIMIT = 50;
/** The bound of the one candidate read the eligible colleagues are filtered from. */
const PEER_CANDIDATES_LIMIT = 200;
/** The eligible-colleague read's search term, 1 to 100 characters after trimming. */
export const PEER_APPROVER_SEARCH_MAX_LENGTH = 100;

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";
const USER_UID = "api::idambox-user.idambox-user";
const ACCEPTANCE_ROUND_KIND = "acceptance";
const ID_MAX_LENGTH = 255;

const REVIEW_INVALID = "CSRM assessment review data is invalid.";
const PEER_INVALID = "CSRM assessment peer approval data is invalid.";

/** What the review operations need of Strapi: the Document Service, the assessment lock and the request lock. */
export type AssessmentReviewStrapi = AssessmentMutationStrapi & RequestLockStrapi;

/** The caller: the resolved IdamBox User and whether the policy admitted them through the human Security Analyst role. */
export type ReviewCaller = { documentId: string; humanAnalyst: boolean };

type Documents = {
  findOne: (query: RecordValue) => Promise<RecordValue | null>;
  findMany: (query: RecordValue) => Promise<RecordValue[]>;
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

function relationId(value: unknown): string | null {
  if (isId(value)) return value;
  return isRecord(value) && isId(value.documentId) ? value.documentId : null;
}

function instant(value: unknown): string | null {
  return normalizeDateTime(value)?.toISOString() ?? null;
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Refusals
 * ------------------------------------------------------------------------------------------------------------------- */

/** One outstanding readiness requirement, as AcceptanceReadinessOutstandingItem publishes it. */
export type AcceptanceReadinessItem = { scope: "assessment" | "risk"; key: string; riskNumber?: string; contestPoints?: Array<{ number: number; targetLabel: string }> };

/**
 * REVIEW_NOT_READY (and, from 17.1-07, SUBMISSION_NOT_READY) with the requirements still outstanding, each named once,
 * served in AcceptanceReadinessErrorResponse. It is an AssessmentWorkflowError, so any handler that does not know it
 * still answers its 409 with the closed reason.
 */
export class AcceptanceReadinessError extends AssessmentWorkflowError {
  constructor(
    message: string,
    reason: "REVIEW_NOT_READY" | "SUBMISSION_NOT_READY",
    readonly items: readonly AcceptanceReadinessItem[],
  ) {
    super(409, message, reason);
    this.name = "AcceptanceReadinessError";
  }
}

const REVIEW_NOT_READY_MESSAGE = "CSRM assessment is not ready to be marked reviewed.";

function reviewNotReady(items: readonly AcceptanceReadinessItem[]): never {
  throw new AcceptanceReadinessError(REVIEW_NOT_READY_MESSAGE, "REVIEW_NOT_READY", items);
}

function reviewNotCurrent(): never {
  throw new AssessmentWorkflowError(409, "CSRM assessment review is not the current review.", "REVIEW_NOT_CURRENT");
}

function ownRequest(): never {
  throw new AssessmentWorkflowError(403, "CSRM assessment review is denied on a request you raised.", "OWN_REQUEST");
}

/*
 * G-1 (D-57): whether the caller raised the request, decided by the one participation rule (T-19-33; Phase 17 RB-B2's
 * participationOf, in its requestor part), never by a requestor compare of this module's own.
 */
export function raisedTheRequest(requestorId: string | null, callerDocumentId: string): boolean {
  return participationOf(callerDocumentId, { requestorId, sharedWithParticipantsAt: null, released: false, risks: [] }).parts.includes("requestor");
}

/* Record 1 "Bounds": a log that cannot take the act's entry refuses the act with nothing written. */
function assertLogTakesEntry(log: ReviewLog): void {
  if (!log.readable || log.entries.length >= REVIEW_LOG_MAX_ENTRIES) {
    throw new AssessmentWorkflowError(409, "CSRM assessment review history cannot record more changes.", "HISTORY_UNAVAILABLE");
  }
}

/** The log with `entry` appended, written back as v1 (append-only: no entry is removed, reordered or rewritten). */
export function appendReviewLogEntry(stored: unknown, entry: ReviewLogEntry): { schemaVersion: 1; entries: ReviewLogEntry[] } {
  const log = parseReviewLog(stored);
  assertLogTakesEntry(log);
  return { schemaVersion: 1, entries: [...log.entries, entry] };
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Bodies (record 1: every body is parsed closed, 400 on an unknown key or a malformed value)
 * ------------------------------------------------------------------------------------------------------------------- */

function invalid(message = REVIEW_INVALID): never {
  throw new AssessmentWorkflowError(400, message);
}

function hasExactKeys(value: RecordValue, keys: readonly string[]): boolean {
  const actual = Object.keys(value);
  return actual.length === keys.length && keys.every((key) => Object.prototype.hasOwnProperty.call(value, key));
}

/** Mark reviewed takes no body: none, or `{}`; an object carrying any key is refused. */
export function parseMarkReviewed(body: unknown): void {
  if (body === undefined || body === null) return;
  if (!isRecord(body) || Object.keys(body).length > 0) invalid();
}

function reviewedAtOf(value: unknown, message: string): string {
  if (typeof value !== "string" || value.length > 64) invalid(message);
  const at = normalizeDateTime(value);
  if (at === null) invalid(message);
  return at.toISOString();
}

/** The Undo's and the approval's body: exactly `{ reviewedAt }`, an ISO 8601 date-time. */
export function parseReviewToken(body: unknown, message = REVIEW_INVALID): { reviewedAt: string } {
  if (!isRecord(body) || !hasExactKeys(body, ["reviewedAt"])) invalid(message);
  return { reviewedAt: reviewedAtOf(body.reviewedAt, message) };
}

/** Asking: exactly `{ approverId, expectedApproverId }`, each a user documentId or null. */
export function parsePeerApproverRequest(body: unknown): { approverId: string | null; expectedApproverId: string | null } {
  if (!isRecord(body) || !hasExactKeys(body, ["approverId", "expectedApproverId"])) invalid(PEER_INVALID);
  const id = (value: unknown): string | null => {
    if (value === null) return null;
    if (!isId(value) || value.trim() !== value) invalid(PEER_INVALID);
    return value;
  };
  return { approverId: id(body.approverId), expectedApproverId: id(body.expectedApproverId) };
}

/** The eligible-colleague read's query: none, or only `q`, 1 to 100 characters after trimming. */
export function parsePeerApproverQuery(query: unknown): string | null {
  if (query === undefined || query === null) return null;
  if (!isRecord(query) || Object.keys(query).some((key) => key !== "q")) invalid(PEER_INVALID);
  if (query.q === undefined) return null;
  const term = typeof query.q === "string" ? query.q.trim() : "";
  if (term.length < 1 || term.length > PEER_APPROVER_SEARCH_MAX_LENGTH) invalid(PEER_INVALID);
  return term;
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The review context: everything the acts and the projection decide on, read in the caller's transaction
 * ------------------------------------------------------------------------------------------------------------------- */

/* The grants eligibility reads (Phase 13's human-grant test): each role's functions and their FunctionApis. */
const ELIGIBILITY_ROLES_POPULATE = {
  roles: { fields: ["name"], populate: { functions: { fields: ["name"], populate: { functionApis: { fields: ["url"] } } } } },
} as const;

const ID_ONLY = { fields: ["documentId"] } as const;

/*
 * The assessment with every relation the review scope fingerprints read as a documentId (decision-fingerprint.ts), so the
 * same record gives the same fingerprints at Mark reviewed and at every later read. No `fields` list: the review facts
 * and the log are plain attributes, and the private gate is not read here.
 */
const REVIEW_POPULATE = {
  assessmentRequest: { fields: ["documentId", "requestStatus"], populate: { requestor: ID_ONLY, assignedAnalyst: ID_ONLY } },
  approvedBy: ID_ONLY,
  reviewedBy: ID_ONLY,
  reviewWithdrawnBy: ID_ONLY,
  peerApprover: ID_ONLY,
  peerApprovedBy: ID_ONLY,
  risks: {
    populate: {
      riskOwner: ID_ONLY,
      executiveApprover: ID_ONLY,
      treatmentOwner: ID_ONLY,
      riskType: ID_ONLY,
      informationSystemImpacted: ID_ONLY,
      informationAssetImpacted: ID_ONLY,
      controlImplementations: { populate: { control: ID_ONLY, controlOwner: ID_ONLY } },
    },
  },
} as const;

/** The review context of one assessment (17.1-07's submission and 17.1-09's detail read it through the exports below). */
export type ReviewContext = {
  assessmentDocumentId: string;
  assessment: RecordValue;
  requestDocumentId: string;
  requestorId: string | null;
  assigneeId: string | null;
  reviewedById: string | null;
  peerApproverId: string | null;
  peerApprovedById: string | null;
  riskOwnerIds: ReadonlySet<string>;
  executiveApproverIds: ReadonlySet<string>;
  log: ReviewLog;
  reviewState: ReviewState;
  requirement: PeerApprovalRequirement;
  approverEligible: boolean;
  peerState: PeerApprovalState;
  submission: SubmissionReadinessFacts;
  people: ReadonlyMap<string, Person>;
};

async function loadCandidate(strapi: DocumentReader, documentId: string): Promise<EligibilityCandidate | null> {
  const registeredSourceService = await isRegisteredSourceServiceUser(strapi as never, documentId);
  const user = await documents(strapi, USER_UID).findOne({ documentId, fields: ["documentId", "accountStatus"], populate: ELIGIBILITY_ROLES_POPULATE });
  if (!user || user.documentId !== documentId) return null;
  return {
    documentId,
    accountStatus: user.accountStatus,
    roles: Array.isArray(user.roles) ? user.roles as EligibilityUser["roles"] : [],
    registeredSourceService,
  };
}

/* The acceptance rounds' facts (17.1-07 opens them): the open round's number and when the latest one closed. */
async function acceptanceRoundFacts(strapi: DocumentReader, assessmentDocumentId: string): Promise<{ openNumber: number | null; latestClosedAt: string | null }> {
  const rounds = await documents(strapi, ROUND_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } }, kind: { $eq: ACCEPTANCE_ROUND_KIND } },
    fields: ["number", "closedAt"],
    sort: ["number:desc"],
    limit: 100,
  });
  const open = rounds.find((round) => round.closedAt === null || round.closedAt === undefined);
  let latestClosedAt: string | null = null;
  for (const round of rounds) {
    const closedAt = instant(round.closedAt);
    if (closedAt !== null && (latestClosedAt === null || closedAt > latestClosedAt)) latestClosedAt = closedAt;
  }
  return { openNumber: open && Number.isSafeInteger(open.number) ? open.number as number : null, latestClosedAt };
}

/**
 * The review context of `assessmentDocumentId`, read through the Document Service, which joins the caller's transaction,
 * so an act decides on what its lock holds. 404 when the assessment is gone; an assessment with no request is a broken
 * record (ASSESSMENT_RECORD_UNAVAILABLE).
 */
export async function loadReviewContext(strapi: DocumentReader, assessmentDocumentId: string): Promise<ReviewContext> {
  const assessment = await documents(strapi, ASSESSMENT_UID).findOne({ documentId: assessmentDocumentId, populate: REVIEW_POPULATE });
  if (!assessment) throw new AssessmentWorkflowError(404, "CSRM assessment was not found.");
  const request = isRecord(assessment.assessmentRequest) ? assessment.assessmentRequest : null;
  const requestDocumentId = request ? relationId(request.documentId) : null;
  if (!request || !requestDocumentId) {
    throw new AssessmentWorkflowError(409, "CSRM assessment edit transition is invalid.", "ASSESSMENT_RECORD_UNAVAILABLE");
  }
  const requestorId = relationId(request.requestor);
  const assigneeId = relationId(request.assignedAnalyst);
  const reviewedById = relationId(assessment.reviewedBy);
  const peerApproverId = relationId(assessment.peerApprover);
  const peerApprovedById = relationId(assessment.peerApprovedBy);
  // Phase 20 (D-06): a released assessment's risks as released, so the analyst detail's readiness and review facts read
  // the record as released; a no-op before release, when no baseline exists.
  const loadedRisks = (Array.isArray(assessment.risks) ? assessment.risks : []).filter(isRecord);
  const risks = activeRisks(await overlayReleaseBaselines(strapi, assessmentDocumentId, loadedRisks)).filter(isRecord);
  const riskOwnerIds = new Set<string>();
  const executiveApproverIds = new Set<string>();
  for (const risk of risks) {
    const ownerId = relationId(risk.riskOwner);
    const approverId = relationId(risk.executiveApprover);
    if (ownerId) riskOwnerIds.add(ownerId);
    if (approverId) executiveApproverIds.add(approverId);
  }

  // Every person a decision or the projection reads, each loaded once.
  const candidates = new Map<string, EligibilityCandidate | null>();
  for (const id of [...riskOwnerIds, ...executiveApproverIds, ...(peerApproverId ? [peerApproverId] : [])]) {
    if (!candidates.has(id)) candidates.set(id, await loadCandidate(strapi, id));
  }

  const openResponseRound = await loadOpenResponseRound(strapi, assessmentDocumentId);
  const acceptance = await acceptanceRoundFacts(strapi, assessmentDocumentId);
  const reviewState = reviewCurrency({
    reviewedAt: assessment.reviewedAt,
    reviewedById,
    reviewWithdrawnAt: assessment.reviewWithdrawnAt,
    assigneeId,
    latestAcceptanceRoundClosedAt: acceptance.latestClosedAt,
  }).state;
  const requirement = peerApprovalRequirement(risks.map((risk) => ({
    riskNumber: String(risk.riskNumber ?? ""),
    residualRating: typeof risk.residualRating === "string" ? risk.residualRating : null,
  })));
  const approverEligible = peerApproverId !== null && peerApproverEligibility({
    candidate: candidates.get(peerApproverId) ?? null,
    facts: { requestorId, assigneeId, reviewerId: reviewedById, riskOwnerIds, executiveApproverIds },
  }).eligible;
  const peerState = peerApprovalState({
    required: requirement.required,
    peerApproverId,
    peerApprovalRequestedAt: assessment.peerApprovalRequestedAt,
    peerApprovedById,
    peerApprovedAt: assessment.peerApprovedAt,
    reviewedAt: assessment.reviewedAt,
    reviewIsCurrent: reviewState === "current",
    approverEligible,
  });

  const riskFacts: SubmissionRiskFacts[] = risks.map((risk) => {
    const ownerId = relationId(risk.riskOwner);
    const owner = ownerId ? candidates.get(ownerId) ?? null : null;
    const approverId = relationId(risk.executiveApprover);
    const approver = approverId ? candidates.get(approverId) ?? null : null;
    return {
      documentId: risk.documentId,
      riskNumber: risk.riskNumber,
      withdrawnAt: risk.withdrawnAt,
      riskStatement: risk.riskStatement,
      inherentLikelihood: risk.inherentLikelihood,
      highestInherentConsequence: risk.highestInherentConsequence,
      inherentRating: risk.inherentRating,
      residualLikelihood: risk.residualLikelihood,
      highestResidualConsequence: risk.highestResidualConsequence,
      residualRating: risk.residualRating,
      // Phase 18 (D-21, D-22): the reasons ratingsFollowScale reads beside the ratings.
      inherentRatingOverrideReason: risk.inherentRatingOverrideReason,
      residualRatingOverrideReason: risk.residualRatingOverrideReason,
      riskOwnerEligible: owner !== null && isEligiblePerson(owner),
      treatmentAction: risk.treatmentAction,
      treatmentPlan: risk.treatmentPlan,
      controlImplementations: Array.isArray(risk.controlImplementations) ? risk.controlImplementations.filter(isRecord) : [],
      executiveApproverEligible: approver !== null && executiveApproverEligibility({
        candidate: approver,
        riskOwnerId: ownerId,
        facts: { assigneeId, reviewerId: reviewedById, peerApproverId },
      }).eligible,
      // Phase 22 (22-07): whether any approver is named, so readiness can say one the appetite no longer needs.
      executiveApproverNamed: approverId !== null,
      aiValuesAwaitingReview: aiValuesAwaitingReview(risk, "risk"),
    };
  });
  const responses = await loadResponseDecisionFacts(strapi, assessmentDocumentId);
  /*
   * Phase 17.2 (D-12): every contest point of the assessment, every round's, read in the caller's transaction. Read at
   * call time: the contest service imports the acceptance and workflow modules, which import this one.
   */
  const { loadContestPointsForAssessment, readinessContestPointsOf } = await import("../../csrm-contest-point/services/contest-points");
  const openContestPoints = readinessContestPointsOf(await loadContestPointsForAssessment(strapi as never, assessmentDocumentId));
  const submission: SubmissionReadinessFacts = {
    assigneeId,
    assessmentEditable: isMutableAssessment(assessment),
    openResponseRoundNumber: openResponseRound?.number ?? null,
    openAcceptanceRoundNumber: acceptance.openNumber,
    aiJobRunning: activeRiskProposalJobs(strapi as never, assessmentDocumentId).length > 0,
    summary: assessment.summary,
    overallRating: assessment.overallRating,
    overallRiskRationale: assessment.overallRiskRationale,
    aiValuesAwaitingReview: aiValuesAwaitingReview(assessment, "assessment"),
    openAiProposals: (await openRiskProposalSummary(strapi as never, assessmentDocumentId)).openCount,
    undecidedResponses: responses.undecidedCount,
    firstUndecidedRiskId: responses.firstUndecidedRiskId,
    reviewState,
    peerApprovalState: peerState,
    risks: riskFacts,
    openContestPoints,
  };

  const personIds = [reviewedById, relationId(assessment.reviewWithdrawnBy), peerApproverId, peerApprovedById].filter(isId);
  const people = await resolvePeople(strapi as never, personIds);
  return {
    assessmentDocumentId,
    assessment,
    requestDocumentId,
    requestorId,
    assigneeId,
    reviewedById,
    peerApproverId,
    peerApprovedById,
    riskOwnerIds,
    executiveApproverIds,
    log: parseReviewLog(assessment.reviewLog),
    reviewState,
    requirement,
    approverEligible,
    peerState,
    submission,
    people,
  };
}

/**
 * The submission readiness facts of an assessment (17.1-02's SubmissionReadinessFacts), read in the caller's
 * transaction: Mark reviewed reads them `forReview`, and 17.1-07's "Submit final assessment" in full.
 */
export async function loadSubmissionFacts(strapi: DocumentReader, assessmentDocumentId: string): Promise<SubmissionReadinessFacts> {
  return (await loadReviewContext(strapi, assessmentDocumentId)).submission;
}

/** Where the review stands for the request lifecycle (D-49), with the named colleague's display name for its sentence. */
export type LifecycleReviewFacts = { recorded: boolean; peerApproval: PeerApprovalState; peerApproverName: string | null };

/** The most assessments one lifecycle review read takes: a page of My requests or one batch of an export's hydration. */
const MAX_LIFECYCLE_REVIEW_ASSESSMENTS = 500;

/**
 * The review facts of each of `assessmentDocumentIds` as the request lifecycle reads them (Phase 17.1 D-49; 17.1-UI-SPEC
 * §11.4), keyed by assessment documentId: the same rules loadReviewContext applies (reviewCurrency, the review policy's
 * requirement over the active risks, the peer approver's eligibility and peerApprovalState, through reviewProgressOf),
 * in a fixed number of reads whatever the page's size, plus one eligibility read per distinct named colleague. An
 * assessment the read does not find is absent from the map. The name is the colleague's display name alone.
 */
export async function loadLifecycleReviewFacts(strapi: DocumentReader, assessmentDocumentIds: readonly string[]): Promise<Map<string, LifecycleReviewFacts>> {
  const facts = new Map<string, LifecycleReviewFacts>();
  const ids = [...new Set(assessmentDocumentIds)];
  if (ids.length === 0) return facts;
  if (ids.length > MAX_LIFECYCLE_REVIEW_ASSESSMENTS) throw new RangeError("CSRM lifecycle review read is too large.");
  const assessments = await documents(strapi, ASSESSMENT_UID).findMany({
    filters: { documentId: { $in: ids } },
    fields: ["documentId", "reviewedAt", "reviewWithdrawnAt", "peerApprovalRequestedAt", "peerApprovedAt"],
    populate: {
      assessmentRequest: { fields: ["documentId"], populate: { requestor: ID_ONLY, assignedAnalyst: ID_ONLY } },
      reviewedBy: ID_ONLY,
      peerApprover: { fields: ["documentId", "displayName"] },
      peerApprovedBy: ID_ONLY,
      risks: { fields: ["documentId", "riskNumber", "residualRating", "withdrawnAt"], populate: { riskOwner: ID_ONLY, executiveApprover: ID_ONLY } },
    },
    limit: ids.length,
  });
  const rounds = await documents(strapi, ROUND_UID).findMany({
    filters: { assessment: { documentId: { $in: ids } }, kind: { $eq: ACCEPTANCE_ROUND_KIND }, closedAt: { $notNull: true } },
    fields: ["closedAt"],
    populate: { assessment: ID_ONLY },
  });
  const latestClosedAt = new Map<string, string>();
  for (const round of rounds) {
    const assessmentId = relationId(round.assessment);
    const closedAt = instant(round.closedAt);
    if (!assessmentId || closedAt === null) continue;
    const latest = latestClosedAt.get(assessmentId);
    if (latest === undefined || closedAt > latest) latestClosedAt.set(assessmentId, closedAt);
  }
  // Each named colleague is read once, only where an ask stands to be weighed.
  const candidates = new Map<string, EligibilityCandidate | null>();
  for (const assessment of assessments) {
    const approverId = relationId(assessment.peerApprover);
    if (approverId && !candidates.has(approverId)) candidates.set(approverId, await loadCandidate(strapi, approverId));
  }
  for (const assessment of assessments) {
    const assessmentId = relationId(assessment);
    if (!assessmentId) continue;
    const request = isRecord(assessment.assessmentRequest) ? assessment.assessmentRequest : {};
    const assigneeId = relationId(request.assignedAnalyst);
    const reviewedById = relationId(assessment.reviewedBy);
    const peerApproverId = relationId(assessment.peerApprover);
    const risks = activeRisks(Array.isArray(assessment.risks) ? assessment.risks : []).filter(isRecord);
    const riskOwnerIds = new Set(risks.map((risk) => relationId(risk.riskOwner)).filter(isId));
    const executiveApproverIds = new Set(risks.map((risk) => relationId(risk.executiveApprover)).filter(isId));
    const approverEligible = peerApproverId !== null && peerApproverEligibility({
      candidate: candidates.get(peerApproverId) ?? null,
      facts: { requestorId: relationId(request.requestor), assigneeId, reviewerId: reviewedById, riskOwnerIds, executiveApproverIds },
    }).eligible;
    const progress = reviewProgressOf({
      reviewedAt: assessment.reviewedAt,
      reviewedById,
      reviewWithdrawnAt: assessment.reviewWithdrawnAt,
      assigneeId,
      latestAcceptanceRoundClosedAt: latestClosedAt.get(assessmentId) ?? null,
      activeRisks: risks.map((risk) => ({ riskNumber: String(risk.riskNumber ?? ""), residualRating: typeof risk.residualRating === "string" ? risk.residualRating : null })),
      peerApproverId,
      peerApprovalRequestedAt: assessment.peerApprovalRequestedAt,
      peerApprovedById: relationId(assessment.peerApprovedBy),
      peerApprovedAt: assessment.peerApprovedAt,
      approverEligible,
    });
    const approver = isRecord(assessment.peerApprover) ? assessment.peerApprover : null;
    const name = approver && typeof approver.displayName === "string" && approver.displayName.trim().length > 0 ? approver.displayName.trim() : null;
    facts.set(assessmentId, Object.freeze({ recorded: progress.recorded, peerApproval: progress.peerApproval, peerApproverName: name }));
  }
  return facts;
}

/**
 * Phase 17.1 (UI-D14; D-12 to D-14): the documentIds of the unreleased assessments whose peer approval is asked of
 * `viewerDocumentId` and not yet given: they are the named peer approver and peerApprovalState reads `asked` (the ask
 * stands for the current review, they are still eligible, and no valid approval of it exists), by the same rules the
 * review block applies (loadLifecycleReviewFacts). The analyst list's `filters[peer]=me` and its export match exactly
 * these. The candidates are read in pages of MAX_LIFECYCLE_REVIEW_ASSESSMENTS, so every standing ask is weighed.
 */
export async function peerApprovalsAskedOf(strapi: DocumentReader, viewerDocumentId: string): Promise<string[]> {
  if (!isId(viewerDocumentId)) return [];
  const asked: string[] = [];
  for (let start = 0; ; start += MAX_LIFECYCLE_REVIEW_ASSESSMENTS) {
    const candidates = await documents(strapi, ASSESSMENT_UID).findMany({
      filters: {
        peerApprover: { documentId: { $eq: viewerDocumentId } },
        peerApprovalRequestedAt: { $notNull: true },
        assessmentStatus: { $eq: "in-review" },
      },
      fields: ["documentId"],
      sort: ["id:asc"],
      start,
      limit: MAX_LIFECYCLE_REVIEW_ASSESSMENTS,
    });
    const ids = candidates.map((candidate) => candidate.documentId).filter(isId);
    const facts = await loadLifecycleReviewFacts(strapi, ids);
    for (const id of ids) if (facts.get(id)?.peerApproval === "asked") asked.push(id);
    if (candidates.length < MAX_LIFECYCLE_REVIEW_ASSESSMENTS) return asked;
  }
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The projection (AssessmentReviewState)
 * ------------------------------------------------------------------------------------------------------------------- */

export type AssessmentReviewState = {
  state: ReviewState;
  reviewedAt: string | null;
  reviewedBy: Person | null;
  /** Who withdrew the review, when, and by which edit (null for its Undo); null while the review stands or none exists. */
  withdrawal: { at: string; by: Person | null; edit: ReviewEdit | null } | null;
  /** What differs from the latest review; null when the review history is unavailable (a log that does not parse). */
  changed: ChangedSections | null;
  peerApproval: {
    state: PeerApprovalState;
    required: boolean;
    reason: PeerApprovalRequirement["reason"];
    approver: Person | null;
    requestedAt: string | null;
    approvedAt: string | null;
    approvedBy: Person | null;
  };
};

/** The state vocabularies the projection serves (the specification's enums). */
export const ASSESSMENT_REVIEW_STATES = REVIEW_STATES;
export const ASSESSMENT_PEER_APPROVAL_STATES = PEER_APPROVAL_STATES;

/* The latest entry that withdrew a review: an edit's `withdrawn` (with its descriptor) or the reviewer's `undone`. */
function latestWithdrawalEdit(log: ReviewLog): ReviewEdit | null {
  for (let index = log.entries.length - 1; index >= 0; index -= 1) {
    const entry = log.entries[index];
    if (entry.action === "withdrawn") return entry.edit;
    if (entry.action === "undone" || entry.action === "reviewed") return null;
  }
  return null;
}

/**
 * The analyst's review block (record 1, "Changed Since Review and Currency"; 17.1-09 embeds it in the analyst detail):
 * the review state and its facts, who withdrew it and by which edit, what changed since the latest review, and the
 * peer approval with the policy's requirement and reason. Analyst-only working facts: no participant projection
 * carries it. People are documentId and display name only.
 */
export function projectReviewState(context: ReviewContext): AssessmentReviewState {
  const { assessment, log, people } = context;
  const person = (id: string | null): Person | null => (id === null ? null : people.get(id) ?? { documentId: id, displayName: "" });
  const withdrawnAt = instant(assessment.reviewWithdrawnAt);
  const latest = log.readable ? latestReviewedEntry(log) : null;
  const risks = activeRisks(Array.isArray(assessment.risks) ? assessment.risks : []).filter(isRecord);
  return {
    state: context.reviewState,
    reviewedAt: instant(assessment.reviewedAt),
    reviewedBy: person(context.reviewedById),
    withdrawal: context.reviewState === "withdrawn" && withdrawnAt !== null
      ? { at: withdrawnAt, by: person(relationId(assessment.reviewWithdrawnBy)), edit: log.readable ? latestWithdrawalEdit(log) : null }
      : null,
    changed: log.readable
      // Phase 18 (F-W9): each section under the version it was stored at, so a pre-Phase-18 review reads as it did.
      ? changedSections({ latestReviewed: latest?.sections ?? null, current: reviewFingerprintsMatching(latest?.sections ?? null, { assessment, risks }) })
      : null,
    peerApproval: {
      state: context.peerState,
      required: context.requirement.required,
      reason: { threshold: context.requirement.reason.threshold, riskNumbers: [...context.requirement.reason.riskNumbers] },
      approver: person(context.peerApproverId),
      requestedAt: instant(assessment.peerApprovalRequestedAt),
      approvedAt: instant(assessment.peerApprovedAt),
      approvedBy: person(context.peerApprovedById),
    },
  };
}

/** The review block of an assessment, read now (a convenience for the detail read and the acts' responses). */
export async function loadReviewState(strapi: DocumentReader, assessmentDocumentId: string): Promise<AssessmentReviewState> {
  return projectReviewState(await loadReviewContext(strapi, assessmentDocumentId));
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The caller rules
 * ------------------------------------------------------------------------------------------------------------------- */

/** The request an assessment belongs to, read before the locks so the request lock is taken first (Phase 13's order). */
async function assessmentRequestDocumentId(strapi: DocumentReader, assessmentDocumentId: string): Promise<string> {
  if (!isId(assessmentDocumentId)) throw new AssessmentWorkflowError(404, "CSRM assessment was not found.");
  const assessment = await documents(strapi, ASSESSMENT_UID).findOne({
    documentId: assessmentDocumentId,
    fields: ["documentId"],
    populate: { assessmentRequest: ID_ONLY },
  });
  if (!assessment) throw new AssessmentWorkflowError(404, "CSRM assessment was not found.");
  const requestDocumentId = relationId(assessment.assessmentRequest);
  if (!requestDocumentId) throw new AssessmentWorkflowError(409, "CSRM assessment edit transition is invalid.", "ASSESSMENT_RECORD_UNAVAILABLE");
  return requestDocumentId;
}

type LockedRequest = { requestorId: string | null; assigneeId: string | null };

/* The request's requestor and assignee, read under the request lock. */
async function loadLockedRequest(strapi: DocumentReader, requestDocumentId: string): Promise<LockedRequest> {
  const request = await documents(strapi, REQUEST_UID).findOne({
    documentId: requestDocumentId,
    fields: ["documentId"],
    populate: { requestor: ID_ONLY, assignedAnalyst: ID_ONLY },
  });
  if (!request) throw new AssessmentWorkflowError(404, "CSRM assessment was not found.");
  return { requestorId: relationId(request.requestor), assigneeId: relationId(request.assignedAnalyst) };
}

/*
 * The named participants of the assessment's active Risks (G-11; record 1 "Explicit Review"): their current owners and,
 * from 17.1-05 Task 3, their named executive approvers, read under the request lock every owner change takes. Neither
 * takes a review act, so the assignee rule reads both (isEligibleAssignee's named-participant input).
 */
async function namedParticipantsOf(strapi: DocumentReader, assessmentDocumentId: string): Promise<ReadonlySet<string>> {
  const assessment = await documents(strapi, ASSESSMENT_UID).findOne({
    documentId: assessmentDocumentId,
    fields: ["documentId"],
    populate: { risks: { fields: ["documentId", "withdrawnAt"], populate: { riskOwner: ID_ONLY, executiveApprover: ID_ONLY } } },
  });
  const participants = new Set<string>();
  for (const risk of Array.isArray(assessment?.risks) ? assessment.risks : []) {
    if (!isActiveRisk(risk)) continue;
    for (const id of [relationId((risk as RecordValue).riskOwner), relationId((risk as RecordValue).executiveApprover)]) {
      if (id) participants.add(id);
    }
  }
  return participants;
}

/* The caller as the assignee rule reads them at the moment of use: their own user with its grants; null for a service. */
async function loadCallerUser(strapi: DocumentReader, documentId: string): Promise<EligibilityUser | null> {
  const candidate = await loadCandidate(strapi, documentId);
  if (!candidate || candidate.registeredSourceService === true) return null;
  return { documentId: candidate.documentId, accountStatus: candidate.accountStatus, roles: candidate.roles };
}

/*
 * The assigned analyst's acts (Mark reviewed, its Undo, asking): OWN_REQUEST first for an analyst who raised the
 * request (G-1, D-57), then Phase 13's assignee rule, re-evaluated at use with the named owners (17-REVIEW BA-04),
 * answered as this workflow's error with its closed reason.
 */
async function assertReviewController(strapi: DocumentReader, input: {
  requestDocumentId: string;
  assessmentDocumentId: string;
  caller: ReviewCaller;
}): Promise<void> {
  const request = await loadLockedRequest(strapi, input.requestDocumentId);
  if (raisedTheRequest(request.requestorId, input.caller.documentId)) ownRequest();
  try {
    assertAssignedAnalyst({
      request: {
        requestorDocumentId: request.requestorId,
        assigneeDocumentId: request.assigneeId,
        namedOwnerDocumentIds: await namedParticipantsOf(strapi, input.assessmentDocumentId),
      },
      caller: { documentId: input.caller.documentId, humanAnalyst: input.caller.humanAnalyst },
      callerUser: await loadCallerUser(strapi, input.caller.documentId),
    });
  } catch (error) {
    if (error instanceof AssignedAnalystRefusal) throw new AssessmentWorkflowError(error.status, error.message, error.reason);
    throw error;
  }
}

/**
 * 17.1-09 (UX-06 criterion 1; research Pattern 2): the assigned-analyst rules of the acts in their non-throwing form,
 * for the analyst detail's allowed actions: the reason the act would be refused before its guard (OWN_REQUEST,
 * REQUEST_UNASSIGNED, NOT_ASSIGNED_ANALYST), or null. The same check the acts run, read outside any lock.
 */
export async function assignedAnalystRefusal(strapi: DocumentReader, input: {
  requestDocumentId: string;
  assessmentDocumentId: string;
  caller: ReviewCaller;
}): Promise<string | null> {
  try {
    await assertReviewController(strapi, input);
    return null;
  } catch (error) {
    if (error instanceof AssessmentWorkflowError) return typeof error.reason === "string" ? error.reason : "NOT_ASSIGNED_ANALYST";
    throw error;
  }
}

/** 17.1-09: whether the review log can take another entry, the acts' HISTORY_UNAVAILABLE rule in its non-throwing form. */
export function reviewLogTakesEntry(log: ReviewLog): boolean {
  return log.readable && log.entries.length < REVIEW_LOG_MAX_ENTRIES;
}

/** 17.1-09: the named colleague's eligibility, as approving as peer re-checks it at the moment of use (D-13). */
export async function peerApproverStillEligible(strapi: DocumentReader, context: ReviewContext, documentId: string): Promise<boolean> {
  return (await peerEligibilityOf(strapi, context, documentId)).eligible;
}

function assertCaller(caller: ReviewCaller): void {
  if (!isRecord(caller) || !isId(caller.documentId)) invalid();
}

/*
 * One act of the assigned analyst: the request lock, the caller rules, then the assessment's serialisation, row lock
 * and the one editable guard (withMutableAssessmentMutation with no edit transition), then `act` in that transaction
 * with the assessment the lock loaded. 17.1-07's "Submit final assessment" is one too (acceptance-rounds.ts). With
 * `guard: "acceptance-recall"` (17.1-07's recall), the lock core runs the guard's recall variant instead (every step
 * but the acceptance round check), with the same request checks. With `guard: "release-and-close"` (17.1-10; record 3,
 * "The order"), the lock core runs no guard at all, because the acceptance round is open by design: release and close
 * makes its own record checks (ASSESSMENT_NOT_MUTABLE, the request present and under review, then G-11) in `act`.
 */
export async function withAssignedAnalystAct<T>(strapi: AssessmentReviewStrapi, input: {
  assessmentDocumentId: string;
  caller: ReviewCaller;
  guard?: "editable" | "acceptance-recall" | "release-and-close";
  act: (context: { requestDocumentId: string; transaction: unknown; assessment: RecordValue }) => Promise<T>;
}): Promise<T> {
  assertCaller(input.caller);
  const requestDocumentId = await assessmentRequestDocumentId(strapi, input.assessmentDocumentId);
  return withRequestLock(strapi, requestDocumentId, async () => {
    await assertReviewController(strapi, { requestDocumentId, assessmentDocumentId: input.assessmentDocumentId, caller: input.caller });
    if (input.guard === "release-and-close") {
      return withAssessmentLock(strapi, input.assessmentDocumentId, async ({ assessment, trx }) => input.act({ requestDocumentId, transaction: trx, assessment }));
    }
    if (input.guard === "acceptance-recall") {
      return withAssessmentLock(strapi, input.assessmentDocumentId, async ({ assessment, trx }) => {
        assertAssessmentEditableForAcceptanceRecall({ assessment, actor: { documentId: input.caller.documentId } });
        const lockedRequestId = isRecord(assessment.assessmentRequest) ? relationId(assessment.assessmentRequest.documentId) : null;
        if (lockedRequestId === null) {
          throw new AssessmentWorkflowError(409, "CSRM assessment edit transition is invalid.", "ASSESSMENT_RECORD_UNAVAILABLE");
        }
        if (lockedRequestId !== requestDocumentId) {
          throw new AssessmentWorkflowError(409, "CSRM assessment edit transition is invalid.", "ASSESSMENT_CHANGED");
        }
        return input.act({ requestDocumentId, transaction: trx, assessment });
      });
    }
    return withMutableAssessmentMutation({
      // 18-REVIEW BB-03: the request lock is taken above, before the assessment queue.
      requestLock: "held",
      strapi,
      assessmentDocumentId: input.assessmentDocumentId,
      analystDocumentId: input.caller.documentId,
      // A review, its Undo and an ask are facts about the content, never content edits (record 1, D-07).
      transition: "none",
      mutate: async ({ assessment, assessmentRequest, transaction }) => {
        if (assessmentRequest.documentId !== requestDocumentId) {
          throw new AssessmentWorkflowError(409, "CSRM assessment edit transition is invalid.", "ASSESSMENT_CHANGED");
        }
        return input.act({ requestDocumentId, transaction, assessment });
      },
    });
  });
}

/** The outstanding requirements of a readiness projection, each named once, as AcceptanceReadinessOutstandingItem. */
export function outstandingItems(readiness: ReturnType<typeof projectSubmissionReadiness>): AcceptanceReadinessItem[] {
  const seen = new Set<string>();
  const items: AcceptanceReadinessItem[] = [];
  for (const requirement of readiness.requirements) {
    if (requirement.state !== "outstanding") continue;
    const key = `${requirement.scope}:${requirement.key}:${requirement.riskNumber ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(requirement.scope === "risk" && requirement.riskNumber !== undefined
      ? { scope: "risk", key: requirement.key, riskNumber: requirement.riskNumber }
      // Phase 17.2 (D-12): the contest item names its open points, as the readiness projection lists them.
      : { scope: requirement.scope, key: requirement.key, ...(requirement.contestPoints ? { contestPoints: requirement.contestPoints.map((point) => ({ ...point })) } : {}) });
  }
  return items;
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Mark reviewed and its Undo (D-05)
 * ------------------------------------------------------------------------------------------------------------------- */

/**
 * "Mark reviewed" (POST /api/v1/risk_assessments/{assessmentId}/review): the assigned analyst records the review, with
 * the review-scope fingerprints in a `reviewed` entry, and changes no status; on a review already current it writes
 * nothing (code review BW-04). Refusals in order: 400 for a body, 404,
 * OWN_REQUEST, REQUEST_UNASSIGNED, NOT_ASSIGNED_ANALYST, the guard's (ASSESSMENT_NOT_MUTABLE, RESPONSE_ROUND_OPEN,
 * ACTOR_IS_RISK_OWNER), REVIEW_NOT_READY with the outstanding items, HISTORY_UNAVAILABLE.
 */
export async function markReviewed(input: {
  strapi: AssessmentReviewStrapi;
  assessmentDocumentId: string;
  caller: ReviewCaller;
  body: unknown;
  now?: () => Date;
}): Promise<AssessmentReviewState> {
  parseMarkReviewed(input.body);
  const { strapi, assessmentDocumentId, caller } = input;
  return withAssignedAnalystAct(strapi, {
    assessmentDocumentId,
    caller,
    act: async () => {
      const context = await loadReviewContext(strapi, assessmentDocumentId);
      // 22-07 (D-11): "Mark reviewed" is between rounds, so it reads the configuration in force, explicitly.
      const readiness = projectSubmissionReadiness(context.submission, { forReview: true, appetite: riskAppetite(), policy: reviewPolicy(), bands: riskBands() });
      if (!readiness.ready) reviewNotReady(outstandingItems(readiness));
      const risks = activeRisks(Array.isArray(context.assessment.risks) ? context.assessment.risks : []).filter(isRecord);
      const sections = reviewFingerprints({ assessment: context.assessment, risks });
      // Code review BW-04: a review that is already current, recorded by the caller with the very fingerprints the
      // content has now, has nothing new to record. A repeat from a stale tab or a double submit writes nothing and
      // answers the review block as it stands: a fresh reviewedAt would silently discard the standing ask and any
      // approval of that review.
      const latest = context.log.readable ? latestReviewedEntry(context.log) : null;
      if (context.reviewState === "current" && latest !== null && latest.by === caller.documentId
        && JSON.stringify(latest.sections) === JSON.stringify(sections)) {
        return loadReviewState(strapi, assessmentDocumentId);
      }
      const at = (input.now ?? (() => new Date()))().toISOString();
      const reviewLog = appendReviewLogEntry(context.assessment.reviewLog, { action: "reviewed", by: caller.documentId, at, sections });
      await documents(strapi, ASSESSMENT_UID).update({
        documentId: assessmentDocumentId,
        data: { reviewedBy: caller.documentId, reviewedAt: at, reviewWithdrawnAt: null, reviewWithdrawnBy: null, reviewLog },
      });
      return loadReviewState(strapi, assessmentDocumentId);
    },
  });
}

/**
 * The Undo of "Mark reviewed" (POST /api/v1/risk_assessments/{assessmentId}/review/undo, body `{ reviewedAt }`):
 * withdraws the review the toast offered, recorded as `undone` by the reviewer (record 1: `reviewWithdrawnAt`,
 * `reviewWithdrawnBy` and the entry). The same caller rules as Mark reviewed; REVIEW_NOT_CURRENT when `reviewedAt` is
 * not the current review's time or the review is already withdrawn. A colleague asked about the review has their
 * unread ask read: the review they were asked about is gone.
 */
export async function undoReview(input: {
  strapi: AssessmentReviewStrapi;
  assessmentDocumentId: string;
  caller: ReviewCaller;
  body: unknown;
  now?: () => Date;
}): Promise<AssessmentReviewState> {
  const { reviewedAt } = parseReviewToken(input.body);
  const { strapi, assessmentDocumentId, caller } = input;
  return withAssignedAnalystAct(strapi, {
    assessmentDocumentId,
    caller,
    act: async ({ transaction }) => {
      const context = await loadReviewContext(strapi, assessmentDocumentId);
      const stored = instant(context.assessment.reviewedAt);
      const withdrawn = context.assessment.reviewWithdrawnAt !== null && context.assessment.reviewWithdrawnAt !== undefined;
      if (stored === null || stored !== reviewedAt || withdrawn) reviewNotCurrent();
      const now = (input.now ?? (() => new Date()))();
      const at = now.toISOString();
      const reviewLog = appendReviewLogEntry(context.assessment.reviewLog, { action: "undone", by: caller.documentId, at });
      if (context.peerApproverId !== null) {
        await readNotificationsOnReversal(transaction as Knex.Transaction, {
          reversal: "review-withdrawn", subjectDocumentId: assessmentDocumentId, recipientDocumentId: context.peerApproverId, now,
        });
      }
      await documents(strapi, ASSESSMENT_UID).update({
        documentId: assessmentDocumentId,
        data: { reviewWithdrawnAt: at, reviewWithdrawnBy: caller.documentId, reviewLog },
      });
      return loadReviewState(strapi, assessmentDocumentId);
    },
  });
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Peer approval (D-11 to D-14)
 * ------------------------------------------------------------------------------------------------------------------- */

function peerNotEligible(): never {
  throw new AssessmentWorkflowError(409, "CSRM assessment peer approver is not eligible.", "PEER_APPROVER_NOT_ELIGIBLE");
}

/** The colleague's eligibility, read at the moment of use against the context's facts (D-13). */
async function peerEligibilityOf(strapi: DocumentReader, context: ReviewContext, documentId: string): Promise<{ eligible: true } | { eligible: false; reason: PeerApproverIneligibilityReason }> {
  return peerApproverEligibility({
    candidate: await loadCandidate(strapi, documentId),
    facts: {
      requestorId: context.requestorId,
      assigneeId: context.assigneeId,
      reviewerId: context.reviewedById,
      riskOwnerIds: context.riskOwnerIds,
      executiveApproverIds: context.executiveApproverIds,
    },
  });
}

/**
 * GET /api/v1/risk_assessments/{assessmentId}/peer_approvers: exactly the colleagues peerApproverEligibility admits
 * for the assessment (active human Security Analysts holding the analyst grant; never the assignee, the reviewer of
 * record, the requestor, a current risk owner or executive approver of the assessment, an inactive user or the service
 * identity), at most PEER_APPROVERS_LIMIT by display name, searchable with `q`, as documentId and display name only.
 * Human Security Analyst only; an analyst who raised the request is refused OWN_REQUEST. A read, so it takes no lock.
 */
export async function listPeerApprovers(input: {
  strapi: AssessmentReviewStrapi;
  assessmentDocumentId: string;
  caller: ReviewCaller;
  q: string | null;
}): Promise<Person[]> {
  const { strapi, assessmentDocumentId, caller, q } = input;
  assertCaller(caller);
  if (caller.humanAnalyst !== true) throw new AssessmentWorkflowError(403, "CSRM assessment review requires a human Security Analyst.");
  if (!isId(assessmentDocumentId)) throw new AssessmentWorkflowError(404, "CSRM assessment was not found.");
  const context = await loadReviewContext(strapi, assessmentDocumentId);
  if (raisedTheRequest(context.requestorId, caller.documentId)) ownRequest();
  const serviceIds = await registeredSourceServiceUserDocumentIds(strapi as never);
  const candidates = await documents(strapi, USER_UID).findMany({
    filters: {
      ...(serviceIds.length === 0 ? {} : { documentId: { $notIn: serviceIds } }),
      accountStatus: { $eq: "active" },
      roles: { name: { $eq: HUMAN_SECURITY_ANALYST_ROLE_NAME } },
      ...(q === null ? {} : { displayName: { $containsi: q } }),
    },
    fields: ["documentId", "displayName", "accountStatus"],
    populate: ELIGIBILITY_ROLES_POPULATE,
    sort: ["displayName:asc", "id:asc"],
    limit: PEER_CANDIDATES_LIMIT,
  });
  const people: Person[] = [];
  for (const candidate of candidates) {
    if (people.length >= PEER_APPROVERS_LIMIT) break;
    if (!isId(candidate.documentId)) continue;
    const eligibility = peerApproverEligibility({
      candidate: {
        documentId: candidate.documentId,
        accountStatus: candidate.accountStatus,
        roles: Array.isArray(candidate.roles) ? candidate.roles as EligibilityUser["roles"] : [],
        registeredSourceService: false,
      },
      facts: {
        requestorId: context.requestorId,
        assigneeId: context.assigneeId,
        reviewerId: context.reviewedById,
        riskOwnerIds: context.riskOwnerIds,
        executiveApproverIds: context.executiveApproverIds,
      },
    });
    if (!eligibility.eligible) continue;
    const person = projectPerson(candidate);
    if (person) people.push(person);
  }
  return people;
}

/**
 * Asking a colleague (PUT /api/v1/risk_assessments/{assessmentId}/peer_approver, `{ approverId, expectedApproverId }`):
 * the assigned analyst names, replaces or (with `approverId: null`, the Undo) clears the colleague asked. After the
 * caller rules and the guard: REVIEW_NOT_CURRENT when `expectedApproverId` is not the stored colleague (the stale view);
 * naming someone needs a current review (REVIEW_NOT_READY, key `reviewCurrent`) and a policy that needs approval
 * (REVIEW_NOT_READY, key `peerApproval`; PEER_APPROVAL_REQUIRED is never returned here) and an eligible colleague
 * (PEER_APPROVER_NOT_ELIGIBLE). A naming writes `peerApprover`, `peerApprovalRequestedAt` and a
 * `peer-approval-requested` entry and tells the colleague; the colleague it replaces has their unread ask read.
 */
export async function setPeerApprover(input: {
  strapi: AssessmentReviewStrapi;
  assessmentDocumentId: string;
  caller: ReviewCaller;
  body: unknown;
  now?: () => Date;
}): Promise<AssessmentReviewState> {
  const change = parsePeerApproverRequest(input.body);
  const { strapi, assessmentDocumentId, caller } = input;
  return withAssignedAnalystAct(strapi, {
    assessmentDocumentId,
    caller,
    act: async ({ requestDocumentId, transaction }) => {
      const context = await loadReviewContext(strapi, assessmentDocumentId);
      if (change.expectedApproverId !== context.peerApproverId) reviewNotCurrent();
      const now = (input.now ?? (() => new Date()))();
      const at = now.toISOString();
      const data: RecordValue = {};
      if (change.approverId === null) {
        // The Undo of an ask: nobody is asked. The closed v1 log has no entry for it; the facts are cleared.
        data.peerApprover = null;
        data.peerApprovalRequestedAt = null;
      } else {
        if (context.reviewState !== "current") reviewNotReady([{ scope: "assessment", key: "reviewCurrent" }]);
        if (!context.requirement.required) reviewNotReady([{ scope: "assessment", key: "peerApproval" }]);
        if (!(await peerEligibilityOf(strapi, context, change.approverId)).eligible) peerNotEligible();
        data.peerApprover = change.approverId;
        data.peerApprovalRequestedAt = at;
        data.reviewLog = appendReviewLogEntry(context.assessment.reviewLog, {
          action: "peer-approval-requested", by: caller.documentId, at, approverId: change.approverId,
        });
      }
      if (context.peerApproverId !== null) {
        // D-55: the colleague the ask replaces (or a re-ask of the same colleague's earlier one) no longer waits on it.
        await readNotificationsOnReversal(transaction as Knex.Transaction, {
          reversal: "replace-peer-approver", subjectDocumentId: assessmentDocumentId, recipientDocumentId: context.peerApproverId, now,
        });
      }
      await documents(strapi, ASSESSMENT_UID).update({ documentId: assessmentDocumentId, data });
      if (change.approverId !== null) {
        // D-54: the colleague asked is told in the ask's transaction; notify never tells the actor.
        await notify(strapi as unknown as NotifyStrapi, {
          kind: "peer-approval-requested",
          actorDocumentId: caller.documentId,
          requestDocumentId,
          assessmentDocumentId,
          peerApproverDocumentId: change.approverId,
          at: now,
        });
      }
      return loadReviewState(strapi, assessmentDocumentId);
    },
  });
}

/**
 * Approving as peer (POST /api/v1/risk_assessments/{assessmentId}/peer_approval, `{ reviewedAt }`): only the named
 * colleague approves the current review. Under the request lock, then the assessment's serialisation and row lock, in
 * order: 403 OWN_REQUEST for the requestor; 403 NOT_PEER_APPROVER for anyone not named, the assignee included (the
 * pilot's G-6 ruling 1); 409 PEER_APPROVER_NOT_ELIGIBLE when the named colleague is no longer eligible (Pitfall 9: a
 * colleague who has since become a risk owner or executive approver of the assessment); the record checks
 * (ASSESSMENT_NOT_MUTABLE, RESPONSE_ROUND_OPEN); then 409 REVIEW_NOT_CURRENT when `reviewedAt` is not the current
 * review's, the review is not current, or the ask was made for an earlier review. It writes `peerApprovedBy`,
 * `peerApprovedAt` and a `peer-approval-given` entry, tells the assigned analyst, and reads the colleague's own ask.
 */
export async function approveAsPeer(input: {
  strapi: AssessmentReviewStrapi;
  assessmentDocumentId: string;
  caller: ReviewCaller;
  body: unknown;
  now?: () => Date;
}): Promise<AssessmentReviewState> {
  const { reviewedAt } = parseReviewToken(input.body, PEER_INVALID);
  const { strapi, assessmentDocumentId, caller } = input;
  assertCaller(caller);
  const requestDocumentId = await assessmentRequestDocumentId(strapi, assessmentDocumentId);
  return withRequestLock(strapi, requestDocumentId, () => withAssessmentLock(strapi, assessmentDocumentId, async ({ assessment: locked, trx }) => {
    const context = await loadReviewContext(strapi, assessmentDocumentId);
    if (context.requestDocumentId !== requestDocumentId) {
      throw new AssessmentWorkflowError(409, "CSRM assessment edit transition is invalid.", "ASSESSMENT_CHANGED");
    }
    if (raisedTheRequest(context.requestorId, caller.documentId)) ownRequest();
    if (caller.humanAnalyst !== true || context.peerApproverId === null || context.peerApproverId !== caller.documentId) {
      throw new AssessmentWorkflowError(403, "CSRM assessment peer approval is reserved to the colleague asked.", "NOT_PEER_APPROVER");
    }
    if (!(await peerEligibilityOf(strapi, context, caller.documentId)).eligible) peerNotEligible();
    assertMutableAssessment(locked);
    assertNoResponseRoundOpen(locked);
    const stored = instant(context.assessment.reviewedAt);
    const requestedAt = normalizeDateTime(context.assessment.peerApprovalRequestedAt);
    if (context.reviewState !== "current" || stored === null || stored !== reviewedAt
      || requestedAt === null || requestedAt.getTime() < new Date(stored).getTime()) {
      reviewNotCurrent();
    }
    const now = (input.now ?? (() => new Date()))();
    const at = now.toISOString();
    const reviewLog = appendReviewLogEntry(context.assessment.reviewLog, { action: "peer-approval-given", by: caller.documentId, at });
    await documents(strapi, ASSESSMENT_UID).update({
      documentId: assessmentDocumentId,
      data: { peerApprovedBy: caller.documentId, peerApprovedAt: at, reviewLog },
    });
    // D-55: the colleague's own ask no longer waits for them; D-54: the assignee is told, in this transaction.
    await readNotificationsOnActing(trx as Knex.Transaction, {
      act: "approve-as-peer", recipientDocumentId: caller.documentId, subjectDocumentId: assessmentDocumentId, now,
    });
    await notify(strapi as unknown as NotifyStrapi, {
      kind: "peer-approval-given",
      actorDocumentId: caller.documentId,
      requestDocumentId,
      assessmentDocumentId,
      at: now,
    });
    return loadReviewState(strapi, assessmentDocumentId);
  }));
}
