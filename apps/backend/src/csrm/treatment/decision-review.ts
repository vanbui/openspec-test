import { addUtcDays, addUtcMonths, isUtcDate, normalizeDateTime, utcToday } from "../insights/utc-date";
import { reminderLeadDays } from "../reminders/reminder-policy";
import { acceptanceAuthority, reviewIntervalMonths, type RiskRating } from "../risk-scale";

/*
 * Decision reviews after release (Phase 20 D-17; decision 8; G-14; record 1, "Decision Reviews").
 *
 * A released, open risk with a standing Accept decision, or with an exception, is reviewed on its review date by
 * the person holding the authority its current residual rating needs. This module reads the date, derives the
 * state, names the reviewer and computes the next date. The authority and the interval come only from 17.1 D-58's
 * configuration point (risk-scale.ts's acceptanceAuthority and reviewIntervalMonths); the lead comes only from the
 * reminder policy. Its SQL mirror is 20-08's.
 *
 * Pure: no Strapi import, no write and no clock. Today is the UTC calendar date the caller passes.
 */

export const DECISION_REVIEW_STATES = Object.freeze([
  "not-applicable",
  "not-confirmed",
  "reviewer-missing",
  "overdue",
  "due",
  "due-soon",
  "later",
] as const);
export type DecisionReviewState = typeof DECISION_REVIEW_STATES[number];

export type DecisionReviewerPart = "risk-owner" | "executive-approver";

export type DecisionReviewDateFacts = Readonly<{
  /** The `decisionReviewDate` column, once a review or Phase 20 has set it. */
  decisionReviewDate: string | null;
  /** The latest completing act's `reviewDate` (17.1 D-36: non-null `reviewDate`, latest `recordedAt`, then `id`). */
  completingActReviewDate: string | null;
  isExempted: boolean;
  /** The risk's `exemptionReviewDate` instant, as the driver returns it. */
  exemptionReviewDate: string | Date | null;
  /** The risk has acceptance decision rows (a release under 17.1's flow). */
  hasDecisionRows: boolean;
}>;

export type DecisionReviewApplicabilityFacts = Readonly<{
  released: boolean;
  closureDate: string | null;
  treatmentAction: string | null;
  isExempted: boolean;
  reviewDate: string | null;
}>;

export type DecisionReviewFacts = DecisionReviewApplicabilityFacts & Readonly<{
  /** `decisionReviewOutcome`: `confirmed`, `not-confirmed` or null. */
  outcome: string | null;
  /** decisionReviewers(...).missing for the current rating. */
  reviewerMissing: boolean;
}>;

export type DecisionReviewers = Readonly<{
  required: DecisionReviewerPart;
  /** documentIds allowed to review now, in the order risk owner, executive approver. */
  allowed: string[];
  missing: boolean;
}>;

function isPresent(value: string | null | undefined): value is string {
  return typeof value === "string" && value !== "";
}

function assertToday(today: string): void {
  if (!isUtcDate(today)) throw new RangeError("today must be a YYYY-MM-DD UTC calendar date.");
}

function assertLeadDays(leadDays: number): void {
  if (!Number.isSafeInteger(leadDays) || leadDays < 0) throw new RangeError("leadDays must be a whole number of days, zero or more.");
}

/**
 * The review date: the column; else the latest completing act's date; else, for a v1 exception (exempted with no
 * decision rows), the UTC date of `exemptionReviewDate`; else null. Risks released before Phase 20 need no migration.
 */
export function decisionReviewDate(facts: DecisionReviewDateFacts): string | null {
  if (isUtcDate(facts.decisionReviewDate)) return facts.decisionReviewDate;
  if (isUtcDate(facts.completingActReviewDate)) return facts.completingActReviewDate;
  if (facts.isExempted && !facts.hasDecisionRows) {
    const instant = normalizeDateTime(facts.exemptionReviewDate);
    return instant ? utcToday(instant) : null;
  }
  return null;
}

/** Released, open, a standing Accept or an exception, and a review date. */
export function isDecisionReviewApplicable(facts: DecisionReviewApplicabilityFacts): boolean {
  return facts.released === true
    && !isPresent(facts.closureDate)
    && (facts.treatmentAction === "Accept" || facts.isExempted === true)
    && isUtcDate(facts.reviewDate);
}

/**
 * Who reviews, by the current residual rating's authority: the risk owner for a rating the risk owner accepts (Low,
 * Moderate), where a named eligible executive approver's confirmation stands for the delegation; the executive
 * approver alone otherwise (High, Critical). `eligible` is the caller's isEligiblePerson answer. Missing when nobody
 * allowed is eligible.
 */
export function decisionReviewers(input: Readonly<{
  residualRating: RiskRating;
  riskOwner: string | null;
  executiveApprover: string | null;
  eligible: (documentId: string) => boolean;
}>): DecisionReviewers {
  const ownerAccepts = acceptanceAuthority(input.residualRating) === "risk-owner";
  const candidates = ownerAccepts ? [input.riskOwner, input.executiveApprover] : [input.executiveApprover];
  const allowed: string[] = [];
  for (const candidate of candidates) {
    if (isPresent(candidate) && !allowed.includes(candidate) && input.eligible(candidate)) allowed.push(candidate);
  }
  return Object.freeze({ required: ownerAccepts ? "risk-owner" : "executive-approver", allowed, missing: allowed.length === 0 });
}

/** The first day the review is open: `leadDays` before its date. */
export function decisionReviewOpensOn(reviewDate: string, leadDays: number = reminderLeadDays()): string {
  assertLeadDays(leadDays);
  return addUtcDays(reviewDate, -leadDays);
}

/**
 * The review state on `today`, the first matching rule winning:
 * not-applicable; not-confirmed; reviewer-missing; overdue (the date before today); due (on the date); due-soon (from
 * the date less the lead to the day before); later.
 */
export function decisionReviewState(facts: DecisionReviewFacts, today: string, leadDays: number = reminderLeadDays()): DecisionReviewState {
  assertToday(today);
  assertLeadDays(leadDays);
  if (!isDecisionReviewApplicable(facts)) return "not-applicable";
  if (facts.outcome === "not-confirmed") return "not-confirmed";
  if (facts.reviewerMissing) return "reviewer-missing";
  const reviewDate = facts.reviewDate as string;
  if (reviewDate < today) return "overdue";
  if (reviewDate === today) return "due";
  if (decisionReviewOpensOn(reviewDate, leadDays) <= today) return "due-soon";
  return "later";
}

/** The date a confirmation moves the review to: today plus the appetite's interval for the current rating. */
export function nextDecisionReviewDate(today: string, residualRating: RiskRating): string {
  assertToday(today);
  return addUtcMonths(today, reviewIntervalMonths(residualRating));
}
