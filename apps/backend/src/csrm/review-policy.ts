import { storedSettingValue } from "./configuration/configuration-store";
import { scaleLabel, type RiskRating } from "./risk-scale";

/*
 * Phase 17.1 (D-11; decision 17): the review policy, in one configuration point. Peer approval is required when any
 * active risk's residual rating is Critical (decision 17's default). The value set is the one Phase 22 needs, and
 * this phase ships the default in code with no environment variable, so Phase 22 replaces only reviewPolicy()'s body.
 * Every caller reads peerApprovalRequirement and never inlines the threshold; the server projects the requirement and
 * its reason, and the web never computes it.
 */

export const REVIEW_POLICY_THRESHOLDS = Object.freeze(["critical", "high", "all", "off"] as const);
export type ReviewPolicyThreshold = (typeof REVIEW_POLICY_THRESHOLDS)[number];

export type ReviewPolicy = Readonly<{ peerApproval: ReviewPolicyThreshold }>;

export const DEFAULT_REVIEW_POLICY: ReviewPolicy = Object.freeze({ peerApproval: "critical" });

/** Each stored policy read once: the same committed value always reads as the same frozen policy. */
const policyReads = new WeakMap<object, ReviewPolicy>();

/** The review policy in force (Phase 22 D-10, D-15): the Admin's committed `review-policy` (22-05's store), else the default. */
export function reviewPolicy(): ReviewPolicy {
  const stored = storedSettingValue("review-policy");
  if (stored === undefined) return DEFAULT_REVIEW_POLICY;
  let read = policyReads.get(stored);
  if (read === undefined) {
    read = Object.freeze({ peerApproval: stored.peerApproval });
    policyReads.set(stored, read);
  }
  return read;
}

export type PeerApprovalRiskFact = Readonly<{ riskNumber: string; residualRating: RiskRating | string | null }>;

export type PeerApprovalRequirement = {
  required: boolean;
  /** The threshold applied and the active risks that meet it, by number, in their order. */
  reason: { threshold: ReviewPolicyThreshold; riskNumbers: string[] };
};

function meets(threshold: ReviewPolicyThreshold, rating: PeerApprovalRiskFact["residualRating"]): boolean {
  switch (threshold) {
    case "off": return false;
    case "all": return true;
    case "high": return rating === "High" || rating === "Critical";
    case "critical": return rating === "Critical";
  }
}

/**
 * Whether submission needs a valid peer approval (D-11, D-14), from the assessment's active risks (the caller passes
 * them after the active-risk rule): `high` means High or Critical, `all` any active risk, `off` never. An unknown
 * threshold is refused, never read as `off`.
 */
export function peerApprovalRequirement(activeRisks: readonly PeerApprovalRiskFact[], policy: ReviewPolicy = reviewPolicy()): PeerApprovalRequirement {
  const threshold = policy.peerApproval;
  if (!(REVIEW_POLICY_THRESHOLDS as readonly string[]).includes(threshold)) throw new RangeError("The review policy threshold is unknown.");
  const riskNumbers = activeRisks
    .filter((risk) => {
      // 18-REVIEW BS-02: the stored rating read through readScaleValue; a rating off the scale meets only "all".
      const rating = risk.residualRating === null ? null : scaleLabel("rating", risk.residualRating);
      return risk.residualRating === null || rating !== null ? meets(threshold, rating) : threshold === "all";
    })
    .map((risk) => risk.riskNumber);
  return { required: riskNumbers.length > 0, reason: { threshold, riskNumbers } };
}
