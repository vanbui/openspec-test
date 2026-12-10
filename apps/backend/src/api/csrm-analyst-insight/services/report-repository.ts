import type { Database } from "@strapi/database";

import { RELEASED_REQUEST_STATUSES, REVIEWABLE_REQUEST_STATUSES } from "../../csrm-assessment-request/services/collection-scope";
import {
  applyActiveRisk,
  applyDisclosableParent,
  applyReleasedParent,
  applyRiskRequestScope,
  applyUnderAssessmentParent,
  createStrapiRiskRegisterRepository,
  riskHeatMapCounts,
  type RiskHeatMapCounts,
} from "../../csrm-risk/services/risk-register";
import { RISK_REGISTER_DECISION_REVIEWS, type RiskRegisterFilters } from "../../csrm-risk/services/risk-register-query";
import { applyRequestScopeFilters } from "../../csrm-assessment-request/services/review-queue-repository";
import {
  EXPOSED_SYSTEMS_LIMIT,
  MOST_OVERDUE_TREATMENTS_LIMIT,
  REPORT_TOP_N,
  THROUGHPUT_PERIODS,
  TREATMENT_REPORT_DUE_WINDOW_DAYS,
} from "../../../csrm/insights/insight-constants";
import {
  controlStatusCounts,
  effectivenessCounts,
  normaliseRating,
  ratingCounts,
  requestStatusCounts,
  throughputMonths,
  throughputReleased,
  treatmentDueStateCounts,
  treatmentStatusCounts,
  type ControlStatusCounts,
  type EffectivenessCounts,
  type MedianDays,
  type RatingCounts,
  type RequestStatusCounts,
  type ThroughputReleased,
  type TreatmentDueStateCounts,
  type TreatmentStatusCounts,
} from "../../../csrm/insights/report-math";
import {
  applyTreatmentDueStatePredicate,
  applyTreatmentStatusPredicate,
  TREATMENT_STATUS_FILTER_VALUES,
  type TreatmentDueState,
} from "../../../csrm/insights/treatment-due-state";
import { isUtcDate } from "../../../csrm/insights/utc-date";
import { createAlertRepository, projectAlertRow, type AlertItem } from "./alert-repository";
import type { ReportScope, ThroughputPeriod } from "./report-query";
import { timeToReleaseSample, type CycleTimesFigures } from "./cycle-times-repository";

/*
 * The analyst reports, computed on read from database aggregates (D-01, D-03,
 * D-13). Every figure is a COUNT, or a SUM of CASE terms, over one closed
 * scope; every list is capped by a named constant and says when it is
 * truncated, and the median reads a capped, flagged sample.
 *
 * Scope (D-14, D-36, D-40 to D-43): every Risk figure reads the Risk Register's
 * scope with its `state=open` predicate (`r.closure_date IS NULL`).
 * - Risk exposure counts released open Risks only, through the register's
 *   named released branch (applyReleasedParent), and counts the open Risks
 *   under assessment apart through its other branch
 *   (applyUnderAssessmentParent). The two are never added together, so each
 *   figure equals the register list filtered by its stage (D-42).
 * - Treatment performance keeps both stages (applyDisclosableParent, the
 *   union of the two branches), as the alerts do (D-43).
 * - Control effectiveness (Phase 21 21-16; F-W22) counts the Control
 *   Implementations on released open Risks (applyReleasedParent) and those on
 *   open Risks under assessment apart (applyUnderAssessmentParent).
 * Throughput counts only released Risk Assessments (the complete release
 * triple) and requests in the six review-scope statuses. No figure widens
 * those scopes.
 *
 * Every column and alias comes from a constant in this module and every value
 * is a bound parameter.
 */

type Knex = Database["connection"];
type QueryBuilder = ReturnType<Knex["queryBuilder"]>;
type RecordValue = Record<string, unknown>;

/** The rows of the residual-rating by treatment-status table: the ladder, then Risks with no recognised rating. */
export const RATING_KEYS = Object.freeze(["Critical", "High", "Moderate", "Low", "notRated"] as const);
export type RatingKey = typeof RATING_KEYS[number];

export type ResidualByTreatmentStatus = Record<RatingKey, TreatmentStatusCounts>;

export type ExposedSystem = { documentId: string; name: string; critical: number; high: number; total: number };

export type ExposedSystems = {
  /** At most EXPOSED_SYSTEMS_LIMIT systems, most exposed first. */
  rows: ExposedSystem[];
  /** Every Information System carrying at least one released open High or Critical residual Risk. */
  total: number;
  truncated: boolean;
  /** Released open High or Critical residual Risks with no impacted Information System. */
  risksWithoutSystem: number;
};

/** Phase 21 (21-16; D-20): the Information Assets carrying the most released open High and Critical residual Risks. */
export type ExposedInformationAssets = {
  /** At most EXPOSED_SYSTEMS_LIMIT assets, most exposed first, in the systems' order. */
  rows: ExposedSystem[];
  /** Every Information Asset carrying at least one released open High or Critical residual Risk. */
  total: number;
  truncated: boolean;
};

export type RiskTypeExposureRow = { riskTypeDocumentId: string; name: string; critical: number; high: number; all: number };

/** Phase 21 (21-16; D-20): the REPORT_TOP_N Risk Types with the most released open Risks, and how many have any. */
export type RiskTypeExposure = { rows: RiskTypeExposureRow[]; total: number };

export type ReviewStateCounts = { overdue: number; dueSoon: number; notConfirmed: number; reviewerMissing: number };

/** Phase 21 (21-16; D-20, D-26): released open acceptances by decision review state, and the exceptions among them. */
export type AcceptedReviews = { accepted: ReviewStateCounts; exceptions: ReviewStateCounts };

/** D-42: the open Risks whose risk assessment is a draft or in review, counted apart from every released section. */
export type RiskExposureUnderAssessment = { byResidualRating: RatingCounts };

export type RiskExposureFigures = {
  /** Released open Risks (D-40). */
  byResidualRating: RatingCounts;
  byInherentRating: RatingCounts;
  /**
   * Released open Risks whose acceptance stands (treatmentAction Accept and decisionReview confirmed; 21-16, ruling 17);
   * a draft's Accept is never counted (D-41).
   */
  acceptedByResidualRating: RatingCounts;
  residualByTreatmentStatus: ResidualByTreatmentStatus;
  exposedSystems: ExposedSystems;
  underAssessment: RiskExposureUnderAssessment;
  /** Phase 20 (D-22): released open Risks by the request's type and residual rating, each cell the register's total. */
  residualRatingByAssessmentType: ResidualRatingByAssessmentType;
  /** Phase 21 (21-16; D-15; F-B11): 21-12's one heat-map aggregate over the released open Risks in the report's scope. */
  heatMap: RiskHeatMapCounts;
  /** Phase 21 (21-16; D-20, D-26): the most exposed Information Assets, the Risk Types and the review states. */
  exposedInformationAssets: ExposedInformationAssets;
  riskTypes: RiskTypeExposure;
  acceptedReviews: AcceptedReviews;
};

/** Phase 20 (D-22): the four type rows in their fixed order; null is a request with no type (Not set). */
export const REPORT_ASSESSMENT_TYPE_ROWS = Object.freeze(["Project", "BAU", "Other", null] as const);
export type ReportAssessmentType = typeof REPORT_ASSESSMENT_TYPE_ROWS[number];
export type ResidualRatingByAssessmentType = {
  rows: Array<{ assessmentType: ReportAssessmentType; critical: number; high: number; moderate: number; low: number; notRated: number; total: number }>;
  total: number;
};
export type ReleasedByAssessmentType = {
  rows: Array<{ assessmentType: ReportAssessmentType; releasedInPeriod: number; medianDaysToRelease: number | null }>;
};

export type ControlEffectivenessFigures = {
  /** Phase 21 (21-16; F-W22): the Control Implementations on released open Risks. */
  implementationStatus: ControlStatusCounts;
  effectivenessRating: EffectivenessCounts;
  /** Phase 21 (21-16; F-W22): those on open Risks under assessment, apart, by implementation status. */
  underAssessment: { implementationStatus: ControlStatusCounts };
};

export type MostOverdueTreatments = {
  /** At most MOST_OVERDUE_TREATMENTS_LIMIT risk-treatment-overdue alerts, oldest target date first. */
  rows: AlertItem[];
  total: number;
  truncated: boolean;
};

export type DueByTreatmentOwnerRow = {
  treatmentOwner: { documentId: string; displayName: string };
  overdue: number;
  dueSoon: number;
  total: number;
};

/** Phase 21 (21-16; D-20, D-26; G-16): released tracked treatments overdue or due soon, by treatment owner. */
export type DueByTreatmentOwner = {
  /** At most REPORT_TOP_N owners, most overdue first. */
  rows: DueByTreatmentOwnerRow[];
  /** Every treatment owner with at least one released treatment overdue or due soon. */
  total: number;
};

export type TreatmentPerformanceFigures = {
  dueWindowDays: number;
  dueState: TreatmentDueStateCounts;
  treatmentStatus: TreatmentStatusCounts;
  mostOverdue: MostOverdueTreatments;
  dueByTreatmentOwner: DueByTreatmentOwner;
};

/** Phase 21 (21-16; D-04, D-11; F-B17): the 90th percentile of the median's one time-to-release sample. */
export type P90DaysToRelease = { value: number | null; submissionFallbackCount: number };

export type AssessmentThroughputFigures = {
  period: ThroughputPeriod;
  /** The first day of the oldest month in the period. */
  periodStart: string;
  released: ThroughputReleased;
  medianDaysToRelease: MedianDays;
  requestsByStatus: RequestStatusCounts;
  /** Phase 20 (D-22): releases in the period and the median days to release, per request type. */
  releasedByAssessmentType: ReleasedByAssessmentType;
  p90DaysToRelease: P90DaysToRelease;
};

/** Phase 21 (21-08; D-03): the request scope a cycle-times report states, every key present, null where not given. */
export type ServedReportScope = { assessmentType: ReportScope["assessmentType"] | null; division: string | null; businessUnit: string | null };

/** Phase 21 (21-08; D-03, D-08 to D-12, D-18): the cycle-times report's figures as the contract publishes them. */
export type CycleTimesReportFigures = {
  period: ThroughputPeriod;
  scope: ServedReportScope;
  history: { recordedFrom: string | null; predatingOpen: number };
  timeToRelease: CycleTimesFigures["timeToRelease"];
  stages: Array<Omit<CycleTimesFigures["stages"][number], "slowest"> & {
    slowest: Array<{
      requestDocumentId: string;
      requestNumber: string;
      title: string;
      assessmentDocumentId: string | null;
      assessmentNumber: string | null;
      round: { kind: string; number: number } | null;
      durationDays: number;
      leftAt: string;
    }>;
  }>;
  rounds: CycleTimesFigures["rounds"];
  acceptanceRoundOutcomes: CycleTimesFigures["acceptanceRoundOutcomes"];
  queueAgeing: CycleTimesFigures["queueAgeing"];
};

/**
 * 21-06's cycle-times figures in the served shape (D-26): every figure as computed, each slowest episode as the published
 * SlowestItem (its stage and entry instant, and its round's documentId, stay with the records route), the scope with
 * every key. Nothing is recomputed here.
 */
export function cycleTimesReportFigures(figures: CycleTimesFigures, period: ThroughputPeriod, scope: ReportScope): CycleTimesReportFigures {
  return {
    period,
    scope: { assessmentType: scope.assessmentType ?? null, division: scope.division ?? null, businessUnit: scope.businessUnit ?? null },
    history: { recordedFrom: figures.recordedFrom, predatingOpen: figures.predatingOpen },
    timeToRelease: figures.timeToRelease,
    stages: figures.stages.map(({ slowest, ...stage }) => ({
      ...stage,
      slowest: slowest.map((row) => ({
        requestDocumentId: row.requestDocumentId,
        requestNumber: row.requestNumber,
        title: row.title,
        assessmentDocumentId: row.assessmentDocumentId,
        assessmentNumber: row.assessmentNumber,
        round: row.round === null ? null : { kind: row.round.kind, number: row.round.number },
        durationDays: row.durationDays,
        leftAt: row.leftAt,
      })),
    })),
    rounds: figures.rounds,
    acceptanceRoundOutcomes: figures.acceptanceRoundOutcomes,
    queueAgeing: figures.queueAgeing,
  };
}

export type ReportRepository = {
  /** `today` is the UTC calendar date (YYYY-MM-DD) the derived treatment status is evaluated on (Phase 20 D-08). */
  riskExposure: (today: string, scope?: ReportScope) => Promise<RiskExposureFigures>;
  controlEffectiveness: () => Promise<ControlEffectivenessFigures>;
  /** `today` is the UTC calendar date (YYYY-MM-DD) the due window and the overdue list are evaluated on. */
  treatmentPerformance: (today: string) => Promise<TreatmentPerformanceFigures>;
  /** `today` fixes the current, partial month; the period is six or twelve months ending with it. */
  assessmentThroughput: (today: string, period: ThroughputPeriod, scope?: ReportScope) => Promise<AssessmentThroughputFigures>;
};

export class ReportRepositoryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReportRepositoryError";
  }
}

const DATA_INVALID = "CSRM report data is invalid.";

/** D-13: the Information Systems list ranks systems by their open High and Critical residual Risks. */
const HIGH_OR_CRITICAL = Object.freeze(["Critical", "High"] as const);

/*
 * Most exposed first: more Critical residual Risks, then more High and
 * Critical together, then the name, then the documentId, so the order is total.
 */
const EXPOSED_SYSTEM_ORDER = Object.freeze([
  { column: "critical", order: "desc" },
  { column: "total", order: "desc" },
  { column: "s.name", order: "asc" },
  { column: "s.document_id", order: "asc" },
] as const);

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** PostgreSQL returns COUNT as a string, so every count is read through Number() and must be whole. */
function wholeCount(value: unknown): number {
  const count = typeof value === "number" ? value
    : typeof value === "bigint" ? Number(value)
    : typeof value === "string" && /^\d+$/.test(value) ? Number(value)
    : Number.NaN;
  if (!Number.isSafeInteger(count) || count < 0) throw new ReportRepositoryError(DATA_INVALID);
  return count;
}

function requiredText(value: unknown): string {
  if (typeof value !== "string" || value.length === 0) throw new ReportRepositoryError(DATA_INVALID);
  return value;
}

/** The open-Risk predicate of the register's `state=open` (D-36). The outer query aliases csrm_risks as `r`. */
function openRisks(query: QueryBuilder): QueryBuilder {
  return query.whereRaw("r.closure_date IS NULL");
}

/**
 * The Risk table as the outer `r`, active Risks only (Phase 16 D-13, applyActiveRisk), as the register's default view
 * reads it: every Risk figure below starts here, so a withdrawn Risk counts in no report.
 */
function activeRiskTable(connection: Knex): QueryBuilder {
  return applyActiveRisk(connection.queryBuilder().from("csrm_risks as r"));
}

/** D-14, D-36, D-43: an open Risk in either stage of the Risk Register scope, for the figures that keep both. */
function openDisclosableRisks(connection: Knex): QueryBuilder {
  return openRisks(applyDisclosableParent(activeRiskTable(connection)));
}

/** D-40: an open Risk whose risk assessment is released, the register's `stage=released` branch; Phase 20 (D-22) narrows by scope. */
function openReleasedRisks(connection: Knex, scope: ReportScope = {}): QueryBuilder {
  return applyRiskRequestScope(openRisks(applyReleasedParent(activeRiskTable(connection))), scope);
}

/** D-40: an open Risk whose risk assessment is a draft or in review, the register's `stage=under-assessment` branch. */
function openUnderAssessmentRisks(connection: Knex, scope: ReportScope = {}): QueryBuilder {
  return applyRiskRequestScope(openRisks(applyUnderAssessmentParent(activeRiskTable(connection))), scope);
}

/**
 * Phase 21 (21-16; D-15, D-26): the register filters of a released open figure in the report's scope, the query its link
 * opens; each scope key only when given, so a figure read through the register's own count equals that list.
 */
function releasedOpenFilters(scope: ReportScope): RiskRegisterFilters {
  return {
    stage: "released",
    state: "open",
    ...(scope.assessmentType === undefined ? {} : { assessmentType: scope.assessmentType }),
    ...(scope.division === undefined ? {} : { division: scope.division }),
    ...(scope.businessUnit === undefined ? {} : { businessUnit: scope.businessUnit }),
  };
}

/** The register's residualRating value for each count of a RatingCounts: `none` for not rated (D-35). */
const RATING_COUNT_FILTERS = Object.freeze([
  ["Critical", "Critical"],
  ["High", "High"],
  ["Moderate", "Moderate"],
  ["Low", "Low"],
  ["notRated", "none"],
] as const satisfies ReadonlyArray<readonly [Exclude<keyof RatingCounts, "total">, NonNullable<RiskRegisterFilters["residualRating"]>]>);

/** Each review state's figure, by the register's decisionReview value. */
const REVIEW_STATE_FIGURES = Object.freeze({
  overdue: "overdue",
  "due-soon": "dueSoon",
  "not-confirmed": "notConfirmed",
  "reviewer-missing": "reviewerMissing",
} as const satisfies Record<typeof RISK_REGISTER_DECISION_REVIEWS[number], keyof ReviewStateCounts>);

type RegisterCount = (filters: RiskRegisterFilters, today: string) => Promise<number>;

/**
 * Phase 21 (21-16; the follow-up amendment's item 1, ruling 17; D-26): the confirmed acceptances by residual rating, the
 * Risk Register's own count with the Accepted risks view's filters, each rating and the report's scope, so each figure
 * equals the list its Accepted link opens. The five ratings partition the list, so the total is their sum.
 */
async function confirmedAcceptances(count: RegisterCount, scope: ReportScope, today: string): Promise<RatingCounts> {
  const counts = await Promise.all(RATING_COUNT_FILTERS.map(([, residualRating]) => count(
    { ...releasedOpenFilters(scope), treatmentAction: "Accept", decisionReview: "confirmed", residualRating },
    today,
  )));
  const figures: RatingCounts = { Critical: 0, High: 0, Moderate: 0, Low: 0, notRated: 0, total: 0 };
  RATING_COUNT_FILTERS.forEach(([key], index) => {
    figures[key] = wholeCount(counts[index]);
    figures.total += figures[key];
  });
  return figures;
}

/**
 * Phase 21 (21-16; D-20, D-26; 21-UI-SPEC §3.2 item 5): the released open acceptances in each decision review state, and
 * the exceptions among them (`exception: "yes"`), each the Risk Register's own count with the filters its cell's link
 * carries and the report's scope, so each equals the list it opens. Never a list read.
 */
async function acceptedReviewStates(count: RegisterCount, scope: ReportScope, today: string): Promise<AcceptedReviews> {
  const read = async (exception: boolean): Promise<ReviewStateCounts> => {
    const counts = await Promise.all(RISK_REGISTER_DECISION_REVIEWS.map((decisionReview) => count(
      { ...releasedOpenFilters(scope), treatmentAction: "Accept", decisionReview, ...(exception ? { exception: "yes" as const } : {}) },
      today,
    )));
    const figures: ReviewStateCounts = { overdue: 0, dueSoon: 0, notConfirmed: 0, reviewerMissing: 0 };
    RISK_REGISTER_DECISION_REVIEWS.forEach((decisionReview, index) => {
      figures[REVIEW_STATE_FIGURES[decisionReview]] = wholeCount(counts[index]);
    });
    return figures;
  };
  const [accepted, exceptions] = await Promise.all([read(false), read(true)]);
  return { accepted, exceptions };
}

/** Phase 20 (D-22): a released Risk Assessment whose request is in the scope; `a` is csrm_assessments. */
export function assessmentsInScope(query: QueryBuilder, scope: ReportScope): QueryBuilder {
  if (Object.keys(scope).length === 0) return query;
  return query.whereExists((nested) => {
    nested.from("csrm_assessments_assessment_request_lnk as scope_request_link")
      .join("csrm_assessment_requests as scope_request", "scope_request.id", "scope_request_link.csrm_assessment_request_id")
      .whereRaw("scope_request_link.csrm_assessment_id = a.id")
      .select("scope_request_link.id");
    applyRequestScopeFilters(nested as never, scope, "scope_request");
  });
}

/** The type scope of one breakdown row, ANDed with the report's own scope. */
function typeRowScope(scope: ReportScope, type: ReportAssessmentType): ReportScope {
  return { ...scope, assessmentType: type ?? "none" };
}

/** Counts a population by one stored rating column; ratingCounts folds null and off-ladder values into notRated. */
function ratingRowsBy(query: QueryBuilder, column: "r.residual_rating" | "r.inherent_rating"): QueryBuilder {
  return query.select(`${column} as rating`).countDistinct({ total: "r.id" }).groupBy(column);
}

/**
 * A Control Implementation joined to its Risk, which must be open in the given stage of the register's scope: Phase 21
 * (21-16; F-W22) reads the released branch by default and the under-assessment branch apart, so each figure follows the
 * register list its row header opens (`stage=released` or `stage=under-assessment`, with `state=open`).
 */
function implementationsOnOpenRisksIn(connection: Knex, stage: "released" | "under-assessment"): QueryBuilder {
  const query = connection.queryBuilder().from("csrm_control_implementations as ci")
    .join("csrm_control_implementations_risk_lnk as ci_risk", "ci_risk.csrm_control_implementation_id", "ci.id")
    .join("csrm_risks as r", "r.id", "ci_risk.csrm_risk_id");
  const staged = stage === "released" ? applyReleasedParent(query) : applyUnderAssessmentParent(query);
  // Phase 16 D-13: a Control Implementation on a withdrawn Risk counts in no report.
  return openRisks(applyActiveRisk(staged));
}

/** The four due states of a tracked open treatment the report partitions, in the shared rule's vocabulary (D-04; Phase 20 D-09). */
const REPORT_DUE_STATES = Object.freeze(["overdue", "due-soon", "later", "no-target-date"] as const satisfies readonly TreatmentDueState[]);

/**
 * A released Risk Assessment: the complete release triple of an approved
 * status, an approval date and an approver (the same triple the alerts and the
 * Risk Register read). The outer query aliases csrm_assessments as `a`.
 */
export function releasedAssessments(connection: Knex): QueryBuilder {
  return connection.queryBuilder().from("csrm_assessments as a")
    .where("a.assessment_status", "approved")
    .whereNotNull("a.approval_date")
    .whereExists((approver) => {
      approver.from("csrm_assessments_approved_by_lnk as a_approver")
        .whereRaw("a_approver.csrm_assessment_id = a.id")
        .select("a_approver.id");
    });
}

/** Released open Risks rated High or Critical, each joined to the Information System it impacts (D-42). */
function highOrCriticalRisksWithSystem(connection: Knex, scope: ReportScope = {}): QueryBuilder {
  return openReleasedRisks(connection, scope)
    .join("csrm_risks_information_system_impacted_lnk as risk_system", "risk_system.csrm_risk_id", "r.id")
    .join("csrm_information_systems as s", "s.id", "risk_system.csrm_information_system_id")
    .whereIn("r.residual_rating", [...HIGH_OR_CRITICAL]);
}

/** Phase 21 (21-16; D-20): released open Risks rated High or Critical, each joined to the Information Asset it impacts. */
function highOrCriticalRisksWithAsset(connection: Knex, scope: ReportScope = {}): QueryBuilder {
  return openReleasedRisks(connection, scope)
    .join("csrm_risks_information_asset_impacted_lnk as risk_asset", "risk_asset.csrm_risk_id", "r.id")
    .join("csrm_information_assets as ia", "ia.id", "risk_asset.csrm_information_asset_id")
    .whereIn("r.residual_rating", [...HIGH_OR_CRITICAL]);
}

/** Phase 21 (21-16; D-20): released open Risks, each joined to its Risk Type. */
function risksWithRiskType(connection: Knex, scope: ReportScope = {}): QueryBuilder {
  return openReleasedRisks(connection, scope)
    .join("csrm_risks_risk_type_lnk as risk_type_link", "risk_type_link.csrm_risk_id", "r.id")
    .join("csrm_risk_types as rt", "rt.id", "risk_type_link.csrm_risk_type_id");
}

/*
 * Phase 21 (21-16; D-20): the Risk Types with the most released open Risks first, then the most Critical, then the most
 * High, then the name, then the documentId, so the order is total.
 */
const RISK_TYPE_ORDER = Object.freeze([
  { column: "total", order: "desc" },
  { column: "critical", order: "desc" },
  { column: "high", order: "desc" },
  { column: "rt.name", order: "asc" },
  { column: "rt.document_id", order: "asc" },
] as const);

/** The two due states a treatment owner's row counts, each its register dueState value (G-16). */
const OWNER_DUE_STATES = Object.freeze(["overdue", "due-soon"] as const satisfies readonly TreatmentDueState[]);

/*
 * Phase 21 (21-16; D-20): the most overdue owners first, then the most due soon, then the name, then the documentId, so
 * the order is total.
 */
function compareOwnerRows(left: DueByTreatmentOwnerRow, right: DueByTreatmentOwnerRow): number {
  return right.overdue - left.overdue
    || right.dueSoon - left.dueSoon
    || left.treatmentOwner.displayName.localeCompare(right.treatmentOwner.displayName)
    || left.treatmentOwner.documentId.localeCompare(right.treatmentOwner.documentId);
}

async function readRows(query: QueryBuilder): Promise<RecordValue[]> {
  return await query as RecordValue[];
}

/** One aggregate row; an aggregate without GROUP BY always yields exactly one. */
async function readRow(query: QueryBuilder): Promise<RecordValue> {
  const row = await query.first() as RecordValue | undefined;
  if (!isRecord(row)) throw new ReportRepositoryError(DATA_INVALID);
  return row;
}

function ratingKey(value: unknown): RatingKey {
  return normaliseRating(value) ?? "notRated";
}

/** Folds rating rows (rating, total) into the closed RatingCounts. */
function ratingCountsOf(rows: readonly RecordValue[]): RatingCounts {
  return ratingCounts(rows.map((row) => ({ rating: row.rating, total: row.total })));
}

/** Splits the residual rating by treatment status rows into one treatment-status partition per rating. */
function residualByTreatmentStatus(rows: readonly RecordValue[]): ResidualByTreatmentStatus {
  return Object.fromEntries(RATING_KEYS.map((rating) => [
    rating,
    treatmentStatusCounts(rows
      .filter((row) => ratingKey(row.rating) === rating)
      .map((row) => ({ status: row.status, total: row.total }))),
  ])) as ResidualByTreatmentStatus;
}

function assertToday(today: string): void {
  if (!isUtcDate(today)) throw new ReportRepositoryError("CSRM report date is invalid.");
}

function projectRiskType(row: RecordValue): RiskTypeExposureRow {
  return {
    riskTypeDocumentId: requiredText(row.document_id),
    name: requiredText(row.name),
    critical: wholeCount(row.critical),
    high: wholeCount(row.high),
    all: wholeCount(row.total),
  };
}

function projectExposedSystem(row: RecordValue): ExposedSystem {
  return {
    documentId: requiredText(row.document_id),
    name: requiredText(row.name),
    critical: wholeCount(row.critical),
    high: wholeCount(row.high),
    total: wholeCount(row.total),
  };
}

/*
 * Phase 20 D-08: a population by its derived treatment status, one count per register value (the four statuses and
 * `none`) through the register's own predicate, so each figure equals the register's treatmentStatus list. The values
 * partition the population, so the rows add up to it; `none` reads as no status (notProvided).
 */
async function derivedStatusRows(
  population: () => QueryBuilder,
  today: string,
  groupColumn?: "r.residual_rating",
): Promise<RecordValue[]> {
  const parts = await Promise.all(TREATMENT_STATUS_FILTER_VALUES.map(async (status) => {
    const query = applyTreatmentStatusPredicate(population(), status, { today });
    const rows = groupColumn === undefined
      ? [await readRow(query.countDistinct({ total: "r.id" }))]
      : await readRows(query.select(`${groupColumn} as rating`).countDistinct({ total: "r.id" }).groupBy(groupColumn));
    return rows.map((row) => ({ ...row, status: status === "none" ? null : status }));
  }));
  return parts.flat();
}

export function createReportRepository(strapi: unknown): ReportRepository {
  if (!isRecord(strapi) || !isRecord(strapi.db) || typeof strapi.db.connection !== "function") {
    throw new ReportRepositoryError("CSRM report repository is unavailable.");
  }
  const connection = strapi.db.connection as Knex;

  return {
    async riskExposure(today, scope = {}) {
      assertToday(today);
      const register = createStrapiRiskRegisterRepository(strapi);
      const count: RegisterCount = (filters, day) => register.count(filters, day);
      const [
        residualRows, inherentRows, accepted, underAssessmentRows, systemRows, systemTotal, withoutSystem, typeRows, heatMap,
        assetRows, assetTotal, riskTypeRows, riskTypeTotal, acceptedReviews,
      ] = await Promise.all([
        // (a) released open Risks by residual rating and derived treatment status (Phase 20 D-08).
        derivedStatusRows(() => openReleasedRisks(connection, scope), today, "r.residual_rating"),
        // (b) released open Risks by inherent rating.
        readRows(ratingRowsBy(openReleasedRisks(connection, scope), "r.inherent_rating")),
        // D-41; ruling 17 (21-16): the confirmed acceptances, the register's own count of the Accepted risks view's list.
        confirmedAcceptances(count, scope, today),
        // D-42: the open Risks under assessment, never added to a released figure.
        readRows(ratingRowsBy(openUnderAssessmentRisks(connection, scope), "r.residual_rating")),
        // (h) the most exposed systems, one more than the cap so truncation is known.
        readRows(highOrCriticalRisksWithSystem(connection, scope)
          .select(
            "s.document_id as document_id",
            "s.name as name",
            connection.raw("COUNT(DISTINCT CASE WHEN r.residual_rating = ? THEN r.id END) AS ??", ["Critical", "critical"]),
            connection.raw("COUNT(DISTINCT CASE WHEN r.residual_rating = ? THEN r.id END) AS ??", ["High", "high"]),
          )
          .countDistinct({ total: "r.id" })
          .groupBy("s.id", "s.document_id", "s.name")
          .orderBy(EXPOSED_SYSTEM_ORDER.map(({ column, order }) => ({ column, order })))
          .limit(EXPOSED_SYSTEMS_LIMIT + 1)),
        // Every system that would be listed, however many the cap shows.
        readRow(highOrCriticalRisksWithSystem(connection, scope).countDistinct({ total: "s.id" })),
        // Released High or Critical Risks that impact no Information System.
        readRow(openReleasedRisks(connection, scope)
          .whereIn("r.residual_rating", [...HIGH_OR_CRITICAL])
          .whereNotExists((system) => {
            system.from("csrm_risks_information_system_impacted_lnk as risk_system")
              .join("csrm_information_systems as s", "s.id", "risk_system.csrm_information_system_id")
              .whereRaw("risk_system.csrm_risk_id = r.id")
              .select("risk_system.id");
          })
          .countDistinct({ total: "r.id" })),
        // Phase 20 (D-22): each type row through the register's own type filter, so a cell equals its register total.
        Promise.all(REPORT_ASSESSMENT_TYPE_ROWS.map((type) => readRows(ratingRowsBy(applyRiskRequestScope(openReleasedRisks(connection, scope), typeRowScope(scope, type)), "r.residual_rating")))),
        /*
         * Phase 21 (21-16; D-15, D-26; F-B11): the risk matrix is 21-12's one heat-map aggregate, below the register's scope
         * check and query parse (the report's granted state carries the insight scope, not the register's), over the
         * released open query with the report's scope: never a parallel query, so it equals GET /api/v1/risk_heat_map.
         */
        riskHeatMapCounts({ repository: register, filters: releasedOpenFilters(scope), today }),
        // Phase 21 (21-16; D-20, D-26): the most exposed Information Assets, the systems' twin, one more than the cap.
        readRows(highOrCriticalRisksWithAsset(connection, scope)
          .select(
            "ia.document_id as document_id",
            "ia.name as name",
            connection.raw("COUNT(DISTINCT CASE WHEN r.residual_rating = ? THEN r.id END) AS ??", ["Critical", "critical"]),
            connection.raw("COUNT(DISTINCT CASE WHEN r.residual_rating = ? THEN r.id END) AS ??", ["High", "high"]),
          )
          .countDistinct({ total: "r.id" })
          .groupBy("ia.id", "ia.document_id", "ia.name")
          .orderBy([{ column: "critical", order: "desc" }, { column: "total", order: "desc" }, { column: "ia.name", order: "asc" }, { column: "ia.document_id", order: "asc" }])
          .limit(EXPOSED_SYSTEMS_LIMIT + 1)),
        readRow(highOrCriticalRisksWithAsset(connection, scope).countDistinct({ total: "ia.id" })),
        // Phase 21 (21-16; D-20, D-26): the Risk Types with the most released open Risks, and how many have any.
        readRows(risksWithRiskType(connection, scope)
          .select(
            "rt.document_id as document_id",
            "rt.name as name",
            connection.raw("COUNT(DISTINCT CASE WHEN r.residual_rating = ? THEN r.id END) AS ??", ["Critical", "critical"]),
            connection.raw("COUNT(DISTINCT CASE WHEN r.residual_rating = ? THEN r.id END) AS ??", ["High", "high"]),
          )
          .countDistinct({ total: "r.id" })
          .groupBy("rt.id", "rt.document_id", "rt.name")
          .orderBy(RISK_TYPE_ORDER.map(({ column, order }) => ({ column, order })))
          .limit(REPORT_TOP_N)),
        readRow(risksWithRiskType(connection, scope).countDistinct({ total: "rt.id" })),
        // Phase 21 (21-16; D-20, D-26): accepted risks and exceptions by review state, each the register's own count.
        acceptedReviewStates(count, scope, today),
      ]);
      const assets = assetRows.map(projectExposedSystem);
      const systems = systemRows.map(projectExposedSystem);
      const typeCounts = typeRows.map(ratingCountsOf);
      return {
        byResidualRating: ratingCountsOf(residualRows),
        byInherentRating: ratingCountsOf(inherentRows),
        acceptedByResidualRating: accepted,
        residualByTreatmentStatus: residualByTreatmentStatus(residualRows),
        exposedSystems: {
          rows: systems.slice(0, EXPOSED_SYSTEMS_LIMIT),
          total: wholeCount(systemTotal.total),
          truncated: systems.length > EXPOSED_SYSTEMS_LIMIT,
          risksWithoutSystem: wholeCount(withoutSystem.total),
        },
        underAssessment: { byResidualRating: ratingCountsOf(underAssessmentRows) },
        residualRatingByAssessmentType: {
          rows: REPORT_ASSESSMENT_TYPE_ROWS.map((assessmentType, index) => {
            const counts = typeCounts[index];
            return { assessmentType, critical: counts.Critical, high: counts.High, moderate: counts.Moderate, low: counts.Low, notRated: counts.notRated, total: counts.total };
          }),
          total: typeCounts.reduce((sum, counts) => sum + counts.total, 0),
        },
        heatMap,
        exposedInformationAssets: {
          rows: assets.slice(0, EXPOSED_SYSTEMS_LIMIT),
          total: wholeCount(assetTotal.total),
          truncated: assets.length > EXPOSED_SYSTEMS_LIMIT,
        },
        riskTypes: { rows: riskTypeRows.map(projectRiskType), total: wholeCount(riskTypeTotal.total) },
        acceptedReviews,
      };
    },

    async controlEffectiveness() {
      /*
       * (g) Control Implementations on released open Risks, by status and effectiveness together; Phase 21 (21-16; F-W22)
       * counts those on open Risks under assessment apart, by status. The two are never added together.
       */
      const [rows, underAssessmentRows] = await Promise.all([
        readRows(implementationsOnOpenRisksIn(connection, "released")
          .select("ci.control_status as status", "ci.effectiveness_rating as rating")
          .countDistinct({ total: "ci.id" })
          .groupBy("ci.control_status", "ci.effectiveness_rating")),
        readRows(implementationsOnOpenRisksIn(connection, "under-assessment")
          .select("ci.control_status as status")
          .countDistinct({ total: "ci.id" })
          .groupBy("ci.control_status")),
      ]);
      return {
        implementationStatus: controlStatusCounts(rows.map((row) => ({ status: row.status, total: row.total }))),
        effectivenessRating: effectivenessCounts(rows.map((row) => ({ rating: row.rating, total: row.total }))),
        underAssessment: { implementationStatus: controlStatusCounts(underAssessmentRows.map((row) => ({ status: row.status, total: row.total }))) },
      };
    },

    async treatmentPerformance(today) {
      assertToday(today);
      const alerts = createAlertRepository(strapi);
      const overdueKinds = ["risk-treatment-overdue"] as const;
      /*
       * (c) The due-state partition of open treatments in either stage (D-43), one count per state, each read
       * with the shared due-state rule over the product's due-soon window (D-38). Each figure therefore equals
       * the Risk register's dueState list and, for overdue and due soon, the alert list it opens.
       */
      const dueStateCount = (state: typeof REPORT_DUE_STATES[number]) => readRow(
        // Phase 20 (G-16) switches the governing date in treatment-due-state.ts; this figure follows it.
        applyTreatmentDueStatePredicate(openDisclosableRisks(connection), state, { today, windowDays: TREATMENT_REPORT_DUE_WINDOW_DAYS })
          .countDistinct({ total: "r.id" }),
      );
      /*
       * Phase 21 (21-16; D-20, D-26; G-16; F-W22): released open Risks in one due state, by treatment owner, through the
       * same shared rule and window, so each owner's figure equals the register's stage=released&state=open list with
       * that treatmentOwner and dueState. A treatment under assessment is in no owner's row.
       */
      const ownerDueRows = (state: typeof OWNER_DUE_STATES[number]) => readRows(
        // Phase 20 (G-16) switches the governing date in treatment-due-state.ts; this figure follows it.
        applyTreatmentDueStatePredicate(openReleasedRisks(connection), state, { today, windowDays: TREATMENT_REPORT_DUE_WINDOW_DAYS })
          .join("csrm_risks_treatment_owner_lnk as owner_link", "owner_link.csrm_risk_id", "r.id")
          .whereNotNull("owner_link.idambox_user_id")
          .select("owner_link.idambox_user_id as owner_id")
          .countDistinct({ total: "r.id" })
          .groupBy("owner_link.idambox_user_id"),
      );
      const [dueRows, statusRows, overdueRows, overdueTotal, ownerRows] = await Promise.all([
        Promise.all(REPORT_DUE_STATES.map(dueStateCount)),
        // Every open Risk in either stage by its derived treatment status (D-43; Phase 20 D-08).
        derivedStatusRows(() => openDisclosableRisks(connection), today),
        // The most overdue are the risk-treatment-overdue alerts: the same branch, order and projection.
        alerts.listPage({ kinds: overdueKinds, page: 1, pageSize: MOST_OVERDUE_TREATMENTS_LIMIT, today }),
        alerts.count({ kinds: overdueKinds, today }),
        Promise.all(OWNER_DUE_STATES.map(ownerDueRows)),
      ]);
      const [overdue, dueWithinWindow, later, noTargetDate] = dueRows.map((row) => wholeCount(row.total));
      const [overdueByOwner, dueSoonByOwner] = ownerRows.map((rows) => new Map(rows.map((row) => [wholeCount(row.owner_id), wholeCount(row.total)])));
      const ownerIds = [...new Set([...overdueByOwner.keys(), ...dueSoonByOwner.keys()])];
      // The owners' names, read apart from the counts, so the user table is only ever selected from (IAM discipline).
      const owners = ownerIds.length === 0 ? [] : await readRows(connection("idambox_users as owner")
        .whereIn("owner.id", ownerIds)
        .select("owner.id as id", "owner.document_id as document_id", "owner.display_name as display_name"));
      const ownerFigures = owners.map((owner): DueByTreatmentOwnerRow => {
        const id = wholeCount(owner.id);
        const ownerOverdue = overdueByOwner.get(id) ?? 0;
        const ownerDueSoon = dueSoonByOwner.get(id) ?? 0;
        return {
          treatmentOwner: { documentId: requiredText(owner.document_id), displayName: requiredText(owner.display_name) },
          overdue: ownerOverdue,
          dueSoon: ownerDueSoon,
          total: ownerOverdue + ownerDueSoon,
        };
      }).sort(compareOwnerRows);
      return {
        dueWindowDays: TREATMENT_REPORT_DUE_WINDOW_DAYS,
        // The four states partition the tracked open treatments that are not Complete, so their sum is the total.
        dueState: treatmentDueStateCounts({ overdue, dueWithinWindow, later, noTargetDate, total: overdue + dueWithinWindow + later + noTargetDate }),
        treatmentStatus: treatmentStatusCounts(statusRows.map((row) => ({ status: row.status, total: row.total }))),
        mostOverdue: {
          rows: overdueRows.map((row) => projectAlertRow(row, today)),
          total: overdueTotal,
          truncated: overdueTotal > MOST_OVERDUE_TREATMENTS_LIMIT,
        },
        dueByTreatmentOwner: { rows: ownerFigures.slice(0, REPORT_TOP_N), total: ownerFigures.length },
      };
    },

    async assessmentThroughput(today, period, scope = {}) {
      assertToday(today);
      if (!(THROUGHPUT_PERIODS as readonly number[]).includes(period)) throw new ReportRepositoryError("CSRM report period is invalid.");
      const months = throughputMonths(today, period);
      // approval_date and submitted_date are datetime columns, so every bound binds as a JS Date.
      const periodStart = months[0].start;
      const periodEnd = months[months.length - 1].end;
      const released = (rowScope: ReportScope) => assessmentsInScope(releasedAssessments(connection), rowScope);
      // One type row's releases: the report's scope, then the row's type on top of it (WA-10).
      const releasedOfType = (type: ReportAssessmentType) => assessmentsInScope(released(scope), { assessmentType: type ?? "none" });
      /*
       * (f) Phase 21 (21-08; D-04, D-11; F-B17): both medians read the one time-to-release sample, from the request's
       * first intake row, falling back to its submission date, to release, over the period's releases newest first under
       * the cap; the type row narrows on top of the report's scope exactly as releasedOfType does. So for one assessment
       * type the row's median equals the overall, and the cycle-times report's time to release reads the same sample.
       */
      const sample = (type?: ReportAssessmentType) => timeToReleaseSample(connection, { periodStart, periodEnd, scope, ...(type === undefined ? {} : { assessmentType: type }) });
      const median = (figure: Awaited<ReturnType<typeof timeToReleaseSample>>): MedianDays => ({ value: figure.medianDays, sampleSize: figure.sampleSize, truncated: figure.truncated });
      const [monthRow, sampleFigure, statusRows, typeReleased, typeSamples] = await Promise.all([
        // (e) releases per UTC calendar month, one SUM per month in one read.
        readRow(released(scope).select(...months.map((month, index) => connection.raw(
          "SUM(CASE WHEN a.approval_date >= ? AND a.approval_date < ? THEN 1 ELSE 0 END) AS ??",
          [month.start, month.end, `month_${index}`],
        )))),
        sample(),
        // (d) Assessment Requests in the analyst's review scope by status; a draft is never in it. Phase 20 narrows by scope.
        readRows((applyRequestScopeFilters(connection.queryBuilder().from("csrm_assessment_requests as rq") as never, scope, "rq") as unknown as QueryBuilder)
          .whereIn("rq.request_status", [...REVIEWABLE_REQUEST_STATUSES, ...RELEASED_REQUEST_STATUSES])
          .select("rq.request_status as status")
          .countDistinct({ total: "rq.id" })
          .groupBy("rq.request_status")),
        // Phase 20 (D-22): per request type, the releases in the period and their sample, each ANDed with the scope: the
        // report's own type filter narrows a row as risk exposure's does, so under assessmentType=Project the other
        // types' rows are empty (20-review WA-10), never the row's own type in place of the filter.
        Promise.all(REPORT_ASSESSMENT_TYPE_ROWS.map((type) => readRow(releasedOfType(type)
          .where("a.approval_date", ">=", periodStart)
          .where("a.approval_date", "<", periodEnd)
          .countDistinct({ total: "a.id" })))),
        Promise.all(REPORT_ASSESSMENT_TYPE_ROWS.map((type) => sample(type))),
      ]);
      return {
        period,
        periodStart: months[0].monthStart,
        released: throughputReleased(months, months.map((_, index) => monthRow[`month_${index}`])),
        medianDaysToRelease: median(sampleFigure),
        requestsByStatus: requestStatusCounts(statusRows.map((row) => ({ status: row.status, total: row.total }))),
        releasedByAssessmentType: {
          rows: REPORT_ASSESSMENT_TYPE_ROWS.map((assessmentType, index) => ({
            assessmentType,
            releasedInPeriod: wholeCount(typeReleased[index].total),
            medianDaysToRelease: typeSamples[index].medianDays,
          })),
        },
        // Phase 21 (21-16; D-04, D-11; F-B17): the same sample's 90th percentile; its size and cap are the median's.
        p90DaysToRelease: { value: sampleFigure.p90Days, submissionFallbackCount: sampleFigure.submissionFallbackCount },
      };
    },
  };
}
