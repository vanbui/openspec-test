import { isActiveRisk } from "../active-risk";
import type { ContestPointStatus } from "../contest-point-status";
import { hasOpenContestPoint, openContestPointItems, type OpenContestPointItem } from "../contest-readiness";
import { executiveApproverRequired, isRiskRating, ratingsFollowScale, scaleLabel, type RiskAppetite, type RiskBands } from "../risk-scale";
import { peerApprovalRequirement, type ReviewPolicy } from "../review-policy";
import { deriveAcceptanceState, requireAppetite, type DecisionRowFacts } from "./decision-sequence";
import type { PeerApprovalState, ReviewState } from "./review-currency";

/*
 * Phase 17.1 (D-05, D-19, D-20, D-41; 17.1-01 "Readiness keys"; 17.1-UI-SPEC §2.1): submission readiness and
 * release-and-close readiness, each one projection in the published readiness shape (`scope`, `key`, `label`,
 * `state`, optional `destination`, and `riskNumber` with the risk card's anchor on risk items), as v1's
 * projectReleaseReadiness builds it. The operations refuse from these projections and the analyst detail serves them,
 * so the checklist and the refusal never disagree. The peer approval requirement is read through
 * peerApprovalRequirement and the executive approver need through executiveApproverRequired, never inlined. Callers
 * pass plain facts: the module imports nothing from Strapi.
 *
 * Phase 22 (22-07; D-11; ruling 10; G-B11): the module reads no configuration of its own. Each projection takes the
 * appetite, review policy and bands it evaluates under from its caller: submission passes the criteria it records on
 * the round, release and close the open round's snapshot, and the analyst read the configuration in force, explicitly.
 */

/*
 * Phase 22 (22-07; D-11; 22-UI-SPEC §6.7): the setting a requirement follows, so the web can say an item a configuration
 * change raised follows the current risk appetite, rating bands or peer review setting; null for every other item.
 */
export const READINESS_FOLLOWS = Object.freeze(["risk-appetite", "rating-bands", "peer-review"] as const);
export type ReadinessFollows = (typeof READINESS_FOLLOWS)[number];

const FOLLOWS_BY_KEY: Readonly<Record<string, ReadinessFollows>> = Object.freeze({
  executiveApprover: "risk-appetite",
  executiveApproverNotNeeded: "risk-appetite",
  ratingsFollowScale: "rating-bands",
  peerApproval: "peer-review",
});

/** The setting the requirement `key` follows, or null (22-07; every readiness projection serves it on each item). */
export function followsOf(key: string): ReadinessFollows | null {
  return Object.prototype.hasOwnProperty.call(FOLLOWS_BY_KEY, key) ? FOLLOWS_BY_KEY[key] : null;
}

export type ReadinessRequirement = {
  scope: "assessment" | "risk";
  key: string;
  label: string;
  state: "met" | "outstanding";
  /** Phase 22 (22-07): the setting the item follows (followsOf), or null. */
  follows: ReadinessFollows | null;
  destination?: string;
  riskNumber?: string;
  /** Release and close only: who an outstanding risk's decision waits on, by display name. */
  waitingOn?: string[];
  /** Phase 17.2 (D-12): the contest items only, while outstanding: each open point by number with its target label. */
  contestPoints?: OpenContestPointItem[];
};

export type ProjectedReadiness = { ready: boolean; requirements: ReadinessRequirement[] };

export const SUBMISSION_ASSESSMENT_KEYS = Object.freeze([
  "assignedAnalyst", "assessmentEditable", "noResponseRoundOpen", "noAcceptanceRoundOpen", "noAiJobRunning", "summary", "overallRating",
  "overallRiskRationale", "risks", "aiProposalsReviewed", "aiProposalsDecided", "responsesDecided", "contestPointsAnswered", "reviewCurrent",
  "peerApproval",
] as const);
export type SubmissionAssessmentKey = (typeof SUBMISSION_ASSESSMENT_KEYS)[number];

// Phase 18 (F-W6; D-21; the Phase 18 amendment to phase-17.1-acceptance-rounds-and-decisions.md): ratingsFollowScale
// after residualRating.
// Phase 22 (22-07; D-11; 22-UI-SPEC §6.7): executiveApproverNotNeeded last.
export const SUBMISSION_RISK_KEYS = Object.freeze([
  "riskStatement", "inherentRating", "residualRating", "ratingsFollowScale", "riskOwner", "recommendation", "executiveApprover", "executiveApproverNotNeeded",
] as const);
export type SubmissionRiskKey = (typeof SUBMISSION_RISK_KEYS)[number];

export const RELEASE_AND_CLOSE_KEYS = Object.freeze({
  assessment: Object.freeze(["acceptanceRoundOpen", "noContestPointOpen"] as const),
  risk: Object.freeze(["decision"] as const),
});

/* The 17.1-UI-SPEC §2.1 labels, served. */
const SUBMISSION_LABELS: Readonly<Record<SubmissionAssessmentKey | SubmissionRiskKey, string>> = Object.freeze({
  assignedAnalyst: "Request assigned to a Security Analyst",
  assessmentEditable: "Assessment can be changed",
  noResponseRoundOpen: "No response round open",
  noAcceptanceRoundOpen: "No acceptance round open",
  noAiJobRunning: "No AI request running",
  summary: "Summary",
  overallRating: "Overall rating",
  overallRiskRationale: "Overall rationale",
  risks: "At least one Risk",
  aiProposalsReviewed: "Review of AI proposals",
  aiProposalsDecided: "Decisions on AI proposals",
  responsesDecided: "Responses decided",
  contestPointsAnswered: "Every contest point answered",
  reviewCurrent: "Marked reviewed",
  peerApproval: "Peer approval",
  riskStatement: "Risk statement",
  inherentRating: "Inherent risk rating",
  residualRating: "Residual risk rating",
  ratingsFollowScale: "Ratings follow the scale",
  riskOwner: "Eligible risk owner",
  recommendation: "Recommended treatment",
  executiveApprover: "Executive approver",
  executiveApproverNotNeeded: "No executive approver needed",
});

/* The editor's section anchors (v1's destinations, plus the two Phase 17.1 panels). */
const REVIEW_AND_SUBMIT = "review-and-submit";
/* Phase 17.2: the points panel's anchor (17.2-UI-SPEC §7, §11). */
const CONTEST_POINTS = "contest-points";

/**
 * Phase 17.2 (D-12): one point of the assessment as both readiness projections read it, from its cached status and
 * the target label its stored snapshot holds; `targetLabel` is null when the stored snapshot cannot be read.
 */
export type ReadinessContestPointFacts = Readonly<{ number: number; status: ContestPointStatus; targetLabel: string | null }>;

/**
 * The contest item's state and points (D-12): outstanding while any point of the assessment is open, whichever round
 * raised it (hasOpenContestPoint, the one predicate). 17.2-02 decision 12: `openContestPointItems` throws on a missing
 * label, which stored data can reach (a snapshot the closed parser refuses), so a point with no readable label is left
 * out of the list instead. It still blocks: the predicate reads every point, so the gate fails closed and the read
 * never fails. With no labelled open point the item carries no list.
 */
function contestItem(scope: "assessment", key: string, label: string, points: readonly ReadinessContestPointFacts[]): ReadinessRequirement {
  if (!hasOpenContestPoint(points)) return { scope, key, label, state: "met", follows: followsOf(key), destination: CONTEST_POINTS };
  const labelled = points.filter((point) => typeof point.targetLabel === "string" && point.targetLabel.trim().length > 0);
  const labels: Record<number, string> = Object.fromEntries(labelled.map((point) => [point.number, point.targetLabel as string]));
  const contestPoints = openContestPointItems(labelled, labels);
  return { scope, key, label, state: "outstanding", follows: followsOf(key), destination: CONTEST_POINTS, ...(contestPoints.length > 0 ? { contestPoints } : {}) };
}

export type SubmissionRiskFacts = {
  documentId: unknown;
  riskNumber: unknown;
  withdrawnAt?: unknown;
  riskStatement: unknown;
  inherentLikelihood: unknown;
  highestInherentConsequence: unknown;
  inherentRating: unknown;
  residualLikelihood: unknown;
  highestResidualConsequence: unknown;
  residualRating: unknown;
  /** Phase 18 (D-22): why each stored rating departs from the matrix, read by ratingsFollowScale. */
  inherentRatingOverrideReason?: unknown;
  residualRatingOverrideReason?: unknown;
  /** The risk has an owner who is an eligible person (Phase 17 D-16, D-17, D-20). */
  riskOwnerEligible: boolean;
  /** The analyst's recommendation (D-20): the action and its advice text. */
  treatmentAction: unknown;
  treatmentPlan: unknown;
  controlImplementations: ReadonlyArray<{ controlStatus?: unknown }>;
  /** The risk names an eligible executive approver (D-16), read only where the rating needs one. */
  executiveApproverEligible: boolean;
  /** Phase 22 (22-07): the risk names an executive approver at all, eligible or not (executiveApproverNotNeeded). */
  executiveApproverNamed: boolean;
  /** An AI-proposed value on this risk awaits a human's review (assessment-workflow's aiValuesAwaitingReview). */
  aiValuesAwaitingReview: boolean;
};

export type SubmissionReadinessFacts = {
  assigneeId: string | null;
  /** The assessment can still change (unreleased, carrying no release fact). */
  assessmentEditable: boolean;
  openResponseRoundNumber: number | null;
  openAcceptanceRoundNumber: number | null;
  aiJobRunning: boolean;
  summary: unknown;
  overallRating: unknown;
  overallRiskRationale: unknown;
  /** An AI-proposed value on the assessment's own fields awaits review. */
  aiValuesAwaitingReview: boolean;
  /** Open risk AI proposal items (Phase 16 D-42). */
  openAiProposals: number;
  /** Undecided items of submitted responses on active risks, and the first such risk (Phase 17 D-14, D-41). */
  undecidedResponses: number;
  firstUndecidedRiskId: string | null;
  reviewState: ReviewState;
  peerApprovalState: PeerApprovalState;
  risks: readonly SubmissionRiskFacts[];
  /** Phase 17.2 (D-12): every contest point of the assessment, every round's (loadContestPointsForAssessment). */
  openContestPoints: readonly ReadinessContestPointFacts[];
};

function isText(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

/** The risk card anchor, as v1's riskDestination builds it. An invalid identity is refused, never projected. */
export function riskDestination(documentId: unknown): string {
  if (typeof documentId !== "string" || documentId.length === 0 || documentId.length > 255) throw new RangeError("The assessment's Risk identity is invalid.");
  return `risk-${encodeURIComponent(documentId)}`;
}

function riskNumberOf(value: unknown): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 100) throw new RangeError("The assessment's Risk identity is invalid.");
  return value;
}

function stateOf(met: boolean): "met" | "outstanding" {
  return met ? "met" : "outstanding";
}

function assessmentItem(key: SubmissionAssessmentKey, met: boolean, destination?: string): ReadinessRequirement {
  return { scope: "assessment", key, label: SUBMISSION_LABELS[key], state: stateOf(met), follows: followsOf(key), ...(destination === undefined ? {} : { destination }) };
}

/** A recommendation stands when it names an action with advice text, and is not an Accept the owner could not choose. */
function recommendationMet(risk: SubmissionRiskFacts): boolean {
  if ((risk.treatmentAction !== "Accept" && risk.treatmentAction !== "Treat") || !isText(risk.treatmentPlan)) return false;
  return risk.treatmentAction !== "Accept" || !risk.controlImplementations.some((implementation) => implementation?.controlStatus === "Planned");
}

/**
 * Submission readiness (D-19, D-20): every requirement "Submit final assessment" re-checks. With `forReview`, the same
 * projection without `reviewCurrent` and `peerApproval`, which "Mark reviewed" reads (D-05). `peerApproval` is listed
 * only when the policy requires it, and `executiveApprover` only on a risk whose rating needs one; v1's target date is
 * no longer a requirement (D-20). Withdrawn risks have no rows. Phase 22 (22-07): `executiveApproverNotNeeded` only on
 * a risk of an editable assessment that names an approver its rating does not need under the appetite passed.
 */
export function projectSubmissionReadiness(
  facts: SubmissionReadinessFacts,
  options: { forReview?: boolean; policy: ReviewPolicy; appetite: RiskAppetite; bands: RiskBands },
): ProjectedReadiness {
  const appetite = requireAppetite(options?.appetite);
  const policy = options.policy;
  const bands = options.bands;
  if (policy === undefined || policy === null) throw new TypeError("Submission readiness needs the review policy it is judged under.");
  if (bands === undefined || bands === null) throw new TypeError("Submission readiness needs the bands it is judged under.");
  const risks = facts.risks.filter((risk) => isActiveRisk(risk));
  const firstAwaitingAi = risks.find((risk) => risk.aiValuesAwaitingReview);
  const aiReviewed = !facts.aiValuesAwaitingReview && firstAwaitingAi === undefined;
  const aiDestination = !facts.aiValuesAwaitingReview && firstAwaitingAi ? riskDestination(firstAwaitingAi.documentId) : "assessment-details";
  const responsesDecided = facts.undecidedResponses === 0;

  const requirements: ReadinessRequirement[] = [
    assessmentItem("assignedAnalyst", isText(facts.assigneeId)),
    assessmentItem("assessmentEditable", facts.assessmentEditable),
    assessmentItem("noResponseRoundOpen", facts.openResponseRoundNumber === null, "response-round"),
    assessmentItem("noAcceptanceRoundOpen", facts.openAcceptanceRoundNumber === null, "acceptance-round"),
    assessmentItem("noAiJobRunning", !facts.aiJobRunning, "ai-proposals"),
    assessmentItem("summary", isText(facts.summary)),
    assessmentItem("overallRating", isRiskRating(facts.overallRating)),
    assessmentItem("overallRiskRationale", isText(facts.overallRiskRationale)),
    assessmentItem("risks", risks.length > 0, "identified-risks"),
    assessmentItem("aiProposalsReviewed", aiReviewed, aiDestination),
    assessmentItem("aiProposalsDecided", facts.openAiProposals === 0, "ai-proposals"),
    assessmentItem("responsesDecided", responsesDecided, !responsesDecided && isText(facts.firstUndecidedRiskId) ? `${riskDestination(facts.firstUndecidedRiskId)}-responses` : undefined),
  ];

  for (const risk of risks) {
    const destination = riskDestination(risk.documentId);
    const riskNumber = riskNumberOf(risk.riskNumber);
    const item = (key: SubmissionRiskKey, met: boolean): ReadinessRequirement => ({ scope: "risk", key, label: SUBMISSION_LABELS[key], state: stateOf(met), follows: followsOf(key), riskNumber, destination });
    requirements.push(
      item("riskStatement", isText(risk.riskStatement)),
      // 18-REVIEW BS-02: each rating fact through readScaleValue (scaleLabel), as ratingsFollowScale and the grid read it.
      item("inherentRating", scaleLabel("likelihood", risk.inherentLikelihood) !== null && scaleLabel("consequence", risk.highestInherentConsequence) !== null && scaleLabel("rating", risk.inherentRating) !== null),
      item("residualRating", scaleLabel("likelihood", risk.residualLikelihood) !== null && scaleLabel("consequence", risk.highestResidualConsequence) !== null && scaleLabel("rating", risk.residualRating) !== null),
      // Phase 18 (D-21, decision 9): a value off the scale or an override without its reason; a released assessment's
      // risks keep their stored values and are not evaluated.
      ...(facts.assessmentEditable ? [item("ratingsFollowScale", ratingsFollowScale(risk as unknown as Readonly<Record<string, unknown>>, bands).follows)] : []),
      item("riskOwner", risk.riskOwnerEligible),
      item("recommendation", recommendationMet(risk)),
    );
    const residualRating = scaleLabel("rating", risk.residualRating);
    const approverRequired = residualRating !== null && executiveApproverRequired(residualRating, appetite);
    if (approverRequired) {
      requirements.push(item("executiveApprover", risk.executiveApproverEligible));
    } else if (facts.assessmentEditable && risk.executiveApproverNamed) {
      // Phase 22 (22-07; D-11; §6.7): an approver the appetite passed no longer needs (a change since it was named) is
      // outstanding until the analyst clears it; listed only while it stands. A released risk keeps what it was released with.
      requirements.push(item("executiveApproverNotNeeded", false));
    }
  }

  // Phase 17.2 (D-12): right before reviewCurrent, so the forReview projection, without the last two items, keeps it.
  requirements.push(contestItem("assessment", "contestPointsAnswered", SUBMISSION_LABELS.contestPointsAnswered, facts.openContestPoints));
  if (!options.forReview) {
    requirements.push(assessmentItem("reviewCurrent", facts.reviewState === "current", REVIEW_AND_SUBMIT));
    const peer = peerApprovalRequirement(
      risks.map((risk) => ({ riskNumber: riskNumberOf(risk.riskNumber), residualRating: typeof risk.residualRating === "string" ? risk.residualRating : null })),
      policy,
    );
    if (peer.required) requirements.push(assessmentItem("peerApproval", facts.peerApprovalState === "approved", REVIEW_AND_SUBMIT));
  }
  return { ready: requirements.every((requirement) => requirement.state === "met"), requirements };
}

export type ReleaseAndCloseRiskFacts<T extends DecisionRowFacts = DecisionRowFacts> = {
  documentId: unknown;
  riskNumber: unknown;
  withdrawnAt?: unknown;
  residualRating: unknown;
  /** The risk's decision rows, every round. */
  rows: readonly T[];
  /** The risk's current decision fingerprint as loaded, under the given version. */
  currentFingerprint: (version: number) => string;
  ownerName: string | null;
  executiveApproverName: string | null;
};

/**
 * Release-and-close readiness (D-41): an acceptance round open, and every active risk with a valid decision under the
 * authority its rating needs, its acts matching the risk's current fingerprints (deriveAcceptanceState, the single
 * definition). An outstanding risk names who it waits on. An assessment with no active risk is never ready. Phase 17.2
 * (D-12): no contest point of the assessment open, whichever round raised it (`noContestPointOpen`), from the same
 * predicate submission readiness reads.
 */
export function projectReleaseAndCloseReadiness<T extends DecisionRowFacts>(
  facts: { openAcceptanceRoundNumber: number | null; risks: readonly ReleaseAndCloseRiskFacts<T>[]; openContestPoints: readonly ReadinessContestPointFacts[] },
  options: { appetite: RiskAppetite },
): ProjectedReadiness {
  const appetite = requireAppetite(options?.appetite);
  const risks = facts.risks.filter((risk) => isActiveRisk(risk));
  const requirements: ReadinessRequirement[] = [
    { scope: "assessment", key: "acceptanceRoundOpen", label: "Acceptance round open", state: stateOf(facts.openAcceptanceRoundNumber !== null), follows: null, destination: "acceptance-round" },
    contestItem("assessment", "noContestPointOpen", "No contest point open", facts.openContestPoints),
  ];
  for (const risk of risks) {
    const destination = riskDestination(risk.documentId);
    const riskNumber = riskNumberOf(risk.riskNumber);
    // 18-REVIEW BS-02 (E-12 decision 3): the stored rating read through readScaleValue, as readiness reads it at submission.
    const rating = scaleLabel("rating", risk.residualRating);
    const state = rating !== null
      ? deriveAcceptanceState({ rating, rows: risk.rows, currentFingerprint: risk.currentFingerprint, appetite })
      : null;
    const base: ReadinessRequirement = { scope: "risk", key: "decision", label: "Valid decision", state: stateOf(state === "decided"), follows: null, riskNumber, destination };
    if (state === "decided") {
      requirements.push(base);
      continue;
    }
    const name = state === "awaiting-owner" ? risk.ownerName : state === "awaiting-executive" ? risk.executiveApproverName : null;
    requirements.push({ ...base, waitingOn: name ? [name] : [] });
  }
  return { ready: risks.length > 0 && requirements.every((requirement) => requirement.state === "met"), requirements };
}
