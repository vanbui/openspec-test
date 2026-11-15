import { isActiveRisk } from "../active-risk";
import { executiveApproverRequired, isConsequence, isLikelihood, isRiskRating, riskAppetite, type RiskAppetite } from "../risk-scale";
import { peerApprovalRequirement, reviewPolicy, type ReviewPolicy } from "../review-policy";
import { deriveAcceptanceState, type DecisionRowFacts } from "./decision-sequence";
import type { PeerApprovalState, ReviewState } from "./review-currency";

/*
 * Phase 17.1 (D-05, D-19, D-20, D-41; 17.1-01 "Readiness keys"; 17.1-UI-SPEC §2.1): submission readiness and
 * release-and-close readiness, each one projection in the published readiness shape (`scope`, `key`, `label`,
 * `state`, optional `destination`, and `riskNumber` with the risk card's anchor on risk items), as v1's
 * projectReleaseReadiness builds it. The operations refuse from these projections and the analyst detail serves them,
 * so the checklist and the refusal never disagree. The peer approval requirement is read through
 * peerApprovalRequirement and the executive approver need through executiveApproverRequired, never inlined. Callers
 * pass plain facts: the module imports nothing from Strapi.
 */

export type ReadinessRequirement = {
  scope: "assessment" | "risk";
  key: string;
  label: string;
  state: "met" | "outstanding";
  destination?: string;
  riskNumber?: string;
  /** Release and close only: who an outstanding risk's decision waits on, by display name. */
  waitingOn?: string[];
};

export type ProjectedReadiness = { ready: boolean; requirements: ReadinessRequirement[] };

export const SUBMISSION_ASSESSMENT_KEYS = Object.freeze([
  "assignedAnalyst", "assessmentEditable", "noResponseRoundOpen", "noAcceptanceRoundOpen", "noAiJobRunning", "summary", "overallRating",
  "overallRiskRationale", "risks", "aiProposalsReviewed", "aiProposalsDecided", "responsesDecided", "reviewCurrent", "peerApproval",
] as const);
export type SubmissionAssessmentKey = (typeof SUBMISSION_ASSESSMENT_KEYS)[number];

export const SUBMISSION_RISK_KEYS = Object.freeze(["riskStatement", "inherentRating", "residualRating", "riskOwner", "recommendation", "executiveApprover"] as const);
export type SubmissionRiskKey = (typeof SUBMISSION_RISK_KEYS)[number];

export const RELEASE_AND_CLOSE_KEYS = Object.freeze({
  assessment: Object.freeze(["acceptanceRoundOpen"] as const),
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
  reviewCurrent: "Marked reviewed",
  peerApproval: "Peer approval",
  riskStatement: "Risk statement",
  inherentRating: "Inherent risk rating",
  residualRating: "Residual risk rating",
  riskOwner: "Eligible risk owner",
  recommendation: "Recommended treatment",
  executiveApprover: "Executive approver",
});

/* The editor's section anchors (v1's destinations, plus the two Phase 17.1 panels). */
const REVIEW_AND_SUBMIT = "review-and-submit";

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
  /** The risk has an owner who is an eligible person (Phase 17 D-16, D-17, D-20). */
  riskOwnerEligible: boolean;
  /** The analyst's recommendation (D-20): the action and its advice text. */
  treatmentAction: unknown;
  treatmentPlan: unknown;
  controlImplementations: ReadonlyArray<{ controlStatus?: unknown }>;
  /** The risk names an eligible executive approver (D-16), read only where the rating needs one. */
  executiveApproverEligible: boolean;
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
  return { scope: "assessment", key, label: SUBMISSION_LABELS[key], state: stateOf(met), ...(destination === undefined ? {} : { destination }) };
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
 * no longer a requirement (D-20). Withdrawn risks have no rows.
 */
export function projectSubmissionReadiness(
  facts: SubmissionReadinessFacts,
  options: { forReview?: boolean; policy?: ReviewPolicy; appetite?: RiskAppetite } = {},
): ProjectedReadiness {
  const appetite = options.appetite ?? riskAppetite();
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
    const item = (key: SubmissionRiskKey, met: boolean): ReadinessRequirement => ({ scope: "risk", key, label: SUBMISSION_LABELS[key], state: stateOf(met), riskNumber, destination });
    requirements.push(
      item("riskStatement", isText(risk.riskStatement)),
      item("inherentRating", isLikelihood(risk.inherentLikelihood) && isConsequence(risk.highestInherentConsequence) && isRiskRating(risk.inherentRating)),
      item("residualRating", isLikelihood(risk.residualLikelihood) && isConsequence(risk.highestResidualConsequence) && isRiskRating(risk.residualRating)),
      item("riskOwner", risk.riskOwnerEligible),
      item("recommendation", recommendationMet(risk)),
    );
    if (isRiskRating(risk.residualRating) && executiveApproverRequired(risk.residualRating, appetite)) {
      requirements.push(item("executiveApprover", risk.executiveApproverEligible));
    }
  }

  if (!options.forReview) {
    requirements.push(assessmentItem("reviewCurrent", facts.reviewState === "current", REVIEW_AND_SUBMIT));
    const peer = peerApprovalRequirement(
      risks.map((risk) => ({ riskNumber: riskNumberOf(risk.riskNumber), residualRating: typeof risk.residualRating === "string" ? risk.residualRating : null })),
      options.policy ?? reviewPolicy(),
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
 * definition). An outstanding risk names who it waits on. An assessment with no active risk is never ready.
 */
export function projectReleaseAndCloseReadiness<T extends DecisionRowFacts>(
  facts: { openAcceptanceRoundNumber: number | null; risks: readonly ReleaseAndCloseRiskFacts<T>[] },
  options: { appetite?: RiskAppetite } = {},
): ProjectedReadiness {
  const risks = facts.risks.filter((risk) => isActiveRisk(risk));
  const requirements: ReadinessRequirement[] = [
    { scope: "assessment", key: "acceptanceRoundOpen", label: "Acceptance round open", state: stateOf(facts.openAcceptanceRoundNumber !== null), destination: "acceptance-round" },
  ];
  for (const risk of risks) {
    const destination = riskDestination(risk.documentId);
    const riskNumber = riskNumberOf(risk.riskNumber);
    const state = isRiskRating(risk.residualRating)
      ? deriveAcceptanceState({ rating: risk.residualRating, rows: risk.rows, currentFingerprint: risk.currentFingerprint, appetite: options.appetite })
      : null;
    const base: ReadinessRequirement = { scope: "risk", key: "decision", label: "Valid decision", state: stateOf(state === "decided"), riskNumber, destination };
    if (state === "decided") {
      requirements.push(base);
      continue;
    }
    const name = state === "awaiting-owner" ? risk.ownerName : state === "awaiting-executive" ? risk.executiveApproverName : null;
    requirements.push({ ...base, waitingOn: name ? [name] : [] });
  }
  return { ready: risks.length > 0 && requirements.every((requirement) => requirement.state === "met"), requirements };
}
