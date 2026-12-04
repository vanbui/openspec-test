import { activeRiskSql } from "../active-risk";
import { RELEASED_PARENT_SQL } from "../insights/treatment-due-state";
import { addUtcDays, addUtcMonths, isUtcDate, normalizeDateTime, utcToday } from "../insights/utc-date";
import { reminderLeadDays } from "../reminders/reminder-policy";
import { acceptanceAuthority, reviewIntervalMonths, RISK_RATINGS, type RiskRating } from "../risk-scale";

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
  /** Withdrawn before its assessment's release (Phase 16 D-08): no review applies (BT-05). Absent reads as active. */
  withdrawn?: boolean;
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

/** Released, active, open, a standing Accept or an exception, and a review date. */
export function isDecisionReviewApplicable(facts: DecisionReviewApplicabilityFacts): boolean {
  return facts.released === true
    && facts.withdrawn !== true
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

/* ---- The SQL twin (Phase 20 20-10; 20-08's deferral) ---- */

/** The two database dialects the backend runs on; only the v1 exception's instant reads differently. */
export type DecisionReviewSqlDialect = "sqlite" | "postgres";

/** The states a register view filters by: `due-soon` holds the states due-soon and due (D-17, D-23). */
export const DECISION_REVIEW_FILTERS = Object.freeze(["due-soon", "overdue", "not-confirmed", "reviewer-missing"] as const);
export type DecisionReviewFilter = typeof DECISION_REVIEW_FILTERS[number];

/** The latest completing act's review date (17.1 D-36): non-null `review_date`, latest `recorded_at`, then `id`. */
export const COMPLETING_ACT_REVIEW_DATE_SQL = "(SELECT drd.review_date FROM csrm_risk_decisions_risk_lnk AS drd_link"
  + " JOIN csrm_risk_decisions AS drd ON drd.id = drd_link.csrm_risk_decision_id"
  + " WHERE drd_link.csrm_risk_id = r.id AND drd.review_date IS NOT NULL ORDER BY drd.recorded_at DESC, drd.id DESC LIMIT 1)";

const HAS_DECISION_ROWS_SQL = "EXISTS (SELECT 1 FROM csrm_risk_decisions_risk_lnk AS drr_link WHERE drr_link.csrm_risk_id = r.id)";

/** The UTC date of the exemption instant: SQLite stores the instant as epoch milliseconds, PostgreSQL as a timestamp. */
function exemptionDateSql(dialect: DecisionReviewSqlDialect): string {
  return dialect === "sqlite"
    ? "date(r.exemption_review_date / 1000, 'unixepoch')"
    : "CAST(r.exemption_review_date AS DATE)";
}

const EXEMPTED_SQL = "(r.is_exempted = TRUE)";

/** decisionReviewDate in SQL, on the outer query that aliases csrm_risks as `r`. */
export function decisionReviewDateSql(dialect: DecisionReviewSqlDialect): string {
  return `COALESCE(r.decision_review_date, ${COMPLETING_ACT_REVIEW_DATE_SQL},`
    + ` CASE WHEN ${EXEMPTED_SQL} AND NOT ${HAS_DECISION_ROWS_SQL} THEN ${exemptionDateSql(dialect)} END)`;
}

function quoted(values: readonly string[]): string {
  return values.map((value) => `'${value}'`).join(", ");
}

/*
 * Who reviews is read from the risk's links alone, as my risks reads it (20-09): the reviewer is missing when the
 * risk names nobody its current rating's authority allows. The ratings come from 17.1 D-58's configuration point.
 */
function reviewerMissingSql(): string {
  const ownerRatings = RISK_RATINGS.filter((rating) => acceptanceAuthority(rating) === "risk-owner");
  const approverRatings = RISK_RATINGS.filter((rating) => !ownerRatings.includes(rating));
  const linked = (table: string) => `EXISTS (SELECT 1 FROM ${table} AS drm_link WHERE drm_link.csrm_risk_id = r.id AND drm_link.idambox_user_id IS NOT NULL)`;
  const owner = linked("csrm_risks_risk_owner_lnk");
  const approver = linked("csrm_risks_executive_approver_lnk");
  const clauses: string[] = [];
  // `IS NOT NULL` first, so an unrated risk reads false, never NULL, and NOT of this clause keeps it (SQL's three values).
  if (ownerRatings.length > 0) clauses.push(`(r.residual_rating IS NOT NULL AND r.residual_rating IN (${quoted(ownerRatings)}) AND NOT ${owner} AND NOT ${approver})`);
  if (approverRatings.length > 0) clauses.push(`(r.residual_rating IS NOT NULL AND r.residual_rating IN (${quoted(approverRatings)}) AND NOT ${approver})`);
  return clauses.length > 0 ? `(${clauses.join(" OR ")})` : "(1 = 0)";
}

/** isDecisionReviewApplicable in SQL: released, active, open, a standing Accept or an exception, and a review date. */
export function decisionReviewApplicableSql(dialect: DecisionReviewSqlDialect): string {
  return `(${RELEASED_PARENT_SQL} AND ${activeRiskSql("r")} AND r.closure_date IS NULL AND (r.treatment_action = 'Accept' OR ${EXEMPTED_SQL})`
    + ` AND ${decisionReviewDateSql(dialect)} IS NOT NULL)`;
}

type DecisionReviewQuery = { whereRaw(sql: string, bindings?: unknown[]): unknown };

/** A standing decision: never reviewed, or reviewed with any outcome but not-confirmed (D-17). */
const CONFIRMABLE_SQL = "(r.decision_review_outcome IS NULL OR r.decision_review_outcome <> 'not-confirmed')";

/**
 * Phase 21 (21-12; the Phase 20 follow-up amendment's item 1, option (a); ruling 17): the acceptances that stand, for a
 * list or a count. A released, active, open risk with treatmentAction Accept whose decision review outcome is not
 * not-confirmed (never-reviewed acceptances included): exactly the register row's `accepted` marker in SQL. The outer
 * query aliases csrm_risks as `r`.
 */
export function applyConfirmedAcceptancePredicate<T extends DecisionReviewQuery>(query: T): T {
  query.whereRaw(`(${RELEASED_PARENT_SQL} AND ${activeRiskSql("r")} AND r.closure_date IS NULL AND r.treatment_action = 'Accept' AND ${CONFIRMABLE_SQL})`);
  return query;
}

/**
 * decisionReviewState in SQL, for a list or a count: narrows `query` to the risks in `filter` on `today`, each branch
 * one rule of decisionReviewState in its order. `due-soon` is the states due-soon and due: the date from today to today
 * plus the lead. `today` and the window end bind as `YYYY-MM-DD` strings.
 */
export function applyDecisionReviewStatePredicate<T extends DecisionReviewQuery>(
  query: T,
  filter: DecisionReviewFilter,
  options: Readonly<{ today: string; dialect: DecisionReviewSqlDialect; leadDays?: number }>,
): T {
  const leadDays = options.leadDays ?? reminderLeadDays();
  assertToday(options.today);
  assertLeadDays(leadDays);
  if (!DECISION_REVIEW_FILTERS.includes(filter)) throw new RangeError("filter must be a decision review filter.");
  const applicable = decisionReviewApplicableSql(options.dialect);
  const notConfirmed = "r.decision_review_outcome = 'not-confirmed'";
  const confirmable = CONFIRMABLE_SQL;
  const date = decisionReviewDateSql(options.dialect);
  if (filter === "not-confirmed") {
    query.whereRaw(`(${applicable} AND ${notConfirmed})`);
  } else if (filter === "reviewer-missing") {
    query.whereRaw(`(${applicable} AND ${confirmable} AND ${reviewerMissingSql()})`);
  } else if (filter === "overdue") {
    query.whereRaw(`(${applicable} AND ${confirmable} AND NOT ${reviewerMissingSql()} AND ${date} < ?)`, [options.today]);
  } else {
    query.whereRaw(`(${applicable} AND ${confirmable} AND NOT ${reviewerMissingSql()} AND ${date} >= ? AND ${date} <= ?)`,
      [options.today, addUtcDays(options.today, leadDays)]);
  }
  return query;
}
