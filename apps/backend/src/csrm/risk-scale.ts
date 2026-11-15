import { addUtcMonths } from "./insights/utc-date";

// Decision 8 owns this vocabulary and derivation. Phase 18 applies it to risk
// mutations; Phase 22 supplies scales, bands and appetite through these functions.
export const LIKELIHOODS = ["Rare", "Unlikely", "Possible", "Likely", "Almost certain"] as const;
export const CONSEQUENCES = ["Insignificant", "Minor", "Moderate", "Major", "Severe"] as const;
export const RISK_RATINGS = ["Low", "Moderate", "High", "Critical"] as const;

export type Likelihood = typeof LIKELIHOODS[number];
export type Consequence = typeof CONSEQUENCES[number];
export type RiskRating = typeof RISK_RATINGS[number];

export function isLikelihood(value: unknown): value is Likelihood {
  return typeof value === "string" && LIKELIHOODS.includes(value as Likelihood);
}

export function isConsequence(value: unknown): value is Consequence {
  return typeof value === "string" && CONSEQUENCES.includes(value as Consequence);
}

export function isRiskRating(value: unknown): value is RiskRating {
  return typeof value === "string" && RISK_RATINGS.includes(value as RiskRating);
}

export function likelihoodScore(value: Likelihood): number {
  return LIKELIHOODS.indexOf(value) + 1;
}

export function consequenceScore(value: Consequence): number {
  return CONSEQUENCES.indexOf(value) + 1;
}

export function riskScore(likelihood: Likelihood, consequence: Consequence): number {
  return likelihoodScore(likelihood) * consequenceScore(consequence);
}

export function deriveRating(likelihood: Likelihood, consequence: Consequence): RiskRating {
  const score = riskScore(likelihood, consequence);
  if (score <= 4) return "Low";
  if (score <= 9) return "Moderate";
  if (score <= 16) return "High";
  return "Critical";
}

export function compareRiskRatings(left: RiskRating, right: RiskRating): number {
  return RISK_RATINGS.indexOf(left) - RISK_RATINGS.indexOf(right);
}

export function highestRating(ratings: readonly RiskRating[]): RiskRating | null {
  return ratings.reduce<RiskRating | null>((highest, rating) => highest === null || compareRiskRatings(rating, highest) > 0 ? rating : highest, null);
}

export function acceptProposalAllowed(rating: RiskRating): boolean {
  return compareRiskRatings(rating, "Moderate") <= 0;
}

/*
 * Phase 17.1 (D-26, D-36, D-58): decision 8's acceptance authority, review intervals and exception, in one
 * configuration point. Every rule reads them through riskAppetite(), and every function below takes the appetite as
 * its optional last argument, so Phase 22 replaces only the getter's body with the Admin's value and no caller
 * changes. The default ships in code; no environment variable reads it. acceptProposalAllowed above stays its own
 * rule: widening an owner's authority must never let the AI propose Accept for a higher rating.
 */
export type AcceptanceAuthority = "risk-owner" | "risk-owner-with-executive-approval" | "executive-exception";

export type RiskAppetiteEntry = Readonly<{
  authority: AcceptanceAuthority;
  reviewIntervalMonths: number;
  exception: boolean;
  executiveApproverRequired: boolean;
}>;

export type RiskAppetite = Readonly<Record<RiskRating, RiskAppetiteEntry>>;

/** Decision 8's table. A recorded decision keeps the authority, rating and review date it was made under. */
export const DEFAULT_RISK_APPETITE: RiskAppetite = Object.freeze({
  Low: Object.freeze({ authority: "risk-owner", reviewIntervalMonths: 12, exception: false, executiveApproverRequired: false }),
  Moderate: Object.freeze({ authority: "risk-owner", reviewIntervalMonths: 12, exception: false, executiveApproverRequired: false }),
  High: Object.freeze({ authority: "risk-owner-with-executive-approval", reviewIntervalMonths: 6, exception: false, executiveApproverRequired: true }),
  Critical: Object.freeze({ authority: "executive-exception", reviewIntervalMonths: 3, exception: true, executiveApproverRequired: true }),
});

/** The appetite in force. Phase 22 replaces this body with the Admin-maintained value. */
export function riskAppetite(): RiskAppetite {
  return DEFAULT_RISK_APPETITE;
}

function appetiteEntry(rating: RiskRating, appetite: RiskAppetite): RiskAppetiteEntry {
  const entry = isRiskRating(rating) ? appetite[rating] : undefined;
  if (!entry) throw new RangeError("The risk rating has no appetite entry.");
  return entry;
}

export function acceptanceAuthority(rating: RiskRating, appetite: RiskAppetite = riskAppetite()): AcceptanceAuthority {
  return appetiteEntry(rating, appetite).authority;
}

export function reviewIntervalMonths(rating: RiskRating, appetite: RiskAppetite = riskAppetite()): number {
  return appetiteEntry(rating, appetite).reviewIntervalMonths;
}

/** Whether a decision at this rating is a time-limited exception (`isExempted` at release; D-43). */
export function isException(rating: RiskRating, appetite: RiskAppetite = riskAppetite()): boolean {
  return appetiteEntry(rating, appetite).exception;
}

/** Whether a risk at this rating needs a named executive approver (D-17). */
export function executiveApproverRequired(rating: RiskRating, appetite: RiskAppetite = riskAppetite()): boolean {
  return appetiteEntry(rating, appetite).executiveApproverRequired;
}

/**
 * The review date of a completing act (D-36): the act's UTC calendar date plus the rating's interval, a missing month
 * end clamped to the month's last day (`addUtcMonths`), as `YYYY-MM-DD`. The caller passes `utcToday(now)` from the
 * clock reading that stamps the act.
 */
export function reviewDateFor(rating: RiskRating, today: string, appetite: RiskAppetite = riskAppetite()): string {
  return addUtcMonths(today, reviewIntervalMonths(rating, appetite));
}
