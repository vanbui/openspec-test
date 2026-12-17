import type { Database } from "@strapi/database";

import {
  countReviewQueueBucket,
  whereQuestionnaireHasSubmittedAnswer,
  type UnreadNotesViewer,
} from "../../csrm-assessment-request/services/review-queue-repository";
import { activeQuestionnaireGenerationRequestIds } from "../../csrm-questionnaire/services/questionnaire-generation-workflow";
import {
  applyActiveRisk,
  applyDisclosableParent,
  applyReleasedParent,
  applyRiskRequestScope,
  applyUnderAssessmentParent,
} from "../../csrm-risk/services/risk-register";
import { failedWindowStart } from "../../../csrm/insights/ai-run-groups";
import { ALERT_DUE_SOON_WINDOW_DAYS, DASHBOARD_WIDGET_ROW_LIMIT, RECENT_ACTIVITY_LIMIT } from "../../../csrm/insights/insight-constants";
import { mergeRecentActivity, type RecentActivity } from "../../../csrm/insights/recent-activity";
import { ratingCounts, type RatingCounts } from "../../../csrm/insights/report-math";
import {
  applyTreatmentDueStatePredicate,
  deriveTreatmentDueState,
  TREATMENT_GOVERNING_DATE_SQL,
  type TreatmentDueState,
} from "../../../csrm/insights/treatment-due-state";
import { isUtcDate } from "../../../csrm/insights/utc-date";
import { createAiAssistanceRepository } from "./ai-assistance-repository";
import { createCycleTimesRepository, type QueueAgeingFigures } from "./cycle-times-repository";
import { createStrapiRiskRegisterRepository } from "../../csrm-risk/services/risk-register";
import { RISK_REGISTER_DECISION_REVIEWS, type RiskRegisterFilters } from "../../csrm-risk/services/risk-register-query";
import { readRecentActivityCandidates } from "./recent-activity-repository";

/*
 * The analyst dashboard summary (DASH-01, D-34), computed on read. Every
 * figure comes from the definition of the list it opens (D-18, D-24):
 * - the queue counts from countReviewQueueBucket, the definition the review
 *   queue pages use (D-21);
 * - Phase 13 (D-15): the viewer's own counts, the same buckets with the
 *   queue's assignee=me filter (and its notes=unread filter over the open
 *   queue), and the team's pick-up pool, requires-attention with nobody
 *   holding the request, each for the viewer the policy resolved;
 * - submitted Questionnaires from the submitted-answer fact of the
 *   questionnaire review list, and Risk Assessments by status as their list
 *   filters them. Answers stay submitted after the Risk Assessment is drafted
 *   and released, so the Questionnaires figure counts that list rather than
 *   waiting work, and the dashboard labels it "Submitted";
 * - Risk exposure from the Risk Register's two named branches (D-40, D-41,
 *   D-42), never added together: released open Risks (applyReleasedParent), the
 *   confirmed acceptances among them and open Risks under assessment
 *   (applyUnderAssessmentParent), each with the register's own `state=open`
 *   predicate (D-36), so every rating count equals the register list filtered by
 *   that rating, state=open and its stage. Phase 21 (21-15; the follow-up
 *   amendment's item 1, ruling 17): the accepted counts are the Risk Register's
 *   own count with the Accepted risks view's filters (treatmentAction=Accept,
 *   decisionReview=confirmed), so an acceptance not confirmed at its review is
 *   left out;
 * - the High and Critical residual Risks from released open Risks only (D-42),
 *   so the list and its total equal the register's released open Critical and
 *   High lists the widget's footer opens. Phase 21 (21-15; item 2, WA-07; G-16):
 *   each row carries the treatment's governing date, the resolve date where
 *   recorded, else the target date, and the rows sort by it;
 * - treatments due through the one due-state predicate (Phase 20 D-09), over the
 *   register's open, active Risks in scope, so each equals the register's dueState
 *   list and the treatment alert list of its kind, and only a tracked treatment counts;
 * - recent activity from one bounded read per kind of workflow event, merged
 *   newest first and capped at RECENT_ACTIVITY_LIMIT with a truncated flag;
 * - Phase 21 (21-15; D-18, D-21; SC4): failed AI runs of today and the six days
 *   before, 21-06's failedRunCount, the AI assistance report's own failed count,
 *   computed only for a viewer whose granted state carries the run read (D-02,
 *   D-25; 21-09's analystInsightRunRead) and otherwise left out. It is read on
 *   its own promise, so its failure serves null and every other figure is
 *   served (07 D-34);
 * - Phase 21 (21-15; D-12, D-18, D-26): queue ageing, the whole of 21-06's
 *   queueAgeing, the team's open requests and the viewer's own by stage and
 *   working days, Yours read by the numeric IdamBox User id the policy resolved
 *   (F-B21); read on its own promise too, so its failure serves null;
 * - Phase 21 (21-15; D-18, D-20, D-26): reviews due, the released open
 *   acceptances in each decision review state, each the Risk Register's own
 *   count for stage=released&state=open&treatmentAction=Accept with that
 *   decisionReview, so it equals the list its row opens; read on its own
 *   promise, so its failure serves null.
 *
 * Every count is a database aggregate (D-03), read through Number() because
 * PostgreSQL returns COUNT as a string. Each list is capped by a named
 * constant and says when it is truncated. Every column comes from a constant
 * in this module, every value is a bound parameter, and every ORDER BY
 * fragment is a constant.
 */

type Knex = Database["connection"];
type QueryBuilder = ReturnType<Knex["queryBuilder"]>;
type RecordValue = Record<string, unknown>;

/** The residual ratings the High and Critical widget lists, most severe first. */
export const HIGH_CRITICAL_RATINGS = Object.freeze(["Critical", "High"] as const);
export type HighCriticalRating = typeof HIGH_CRITICAL_RATINGS[number];

/**
 * Phase 13 (D-15): the viewer's own queue counts, each the Assigned to me list's total for that queue. No `open`
 * count is served, because no surface shows it.
 */
export type DashboardReviewQueueMine = {
  requiresAttention: number;
  awaitingRequestor: number;
  generationInProgress: number;
  /** Open requests the viewer holds with a note the viewer has not read: Assigned to me's `notes=unread`. */
  withUnreadNotes: number;
};

export type DashboardReviewQueue = {
  requiresAttention: number;
  awaitingRequestor: number;
  generationInProgress: number;
  /**
   * Questionnaires whose answers are submitted: the review list's `status=submitted`, finished work
   * included. The contract names the field; the dashboard labels the figure "Submitted".
   */
  questionnairesReadyForReview: number;
  /** Risk Assessments by status: the assessment list's `status=draft` and `status=in-review`. */
  assessmentsDraft: number;
  assessmentsInReview: number;
  mine: DashboardReviewQueueMine;
  /** Requires attention with nobody holding the request: Requests' `assignee=unassigned` (D-15). */
  unassigned: number;
};

export type DashboardRiskRow = {
  documentId: string;
  riskNumber: string;
  riskStatement: string | null;
  residualRating: HighCriticalRating;
  targetDate: string | null;
  /** The single D-04 rule on the summary's today (D-26). */
  treatmentDueState: TreatmentDueState;
  /** Phase 21 (21-15; item 2, WA-07; G-16): TREATMENT_GOVERNING_DATE_SQL's date, the rows' order after Critical first. */
  governingDate: string | null;
};

export type DashboardHighCriticalRisks = {
  /** At most DASHBOARD_WIDGET_ROW_LIMIT released open High and Critical residual Risks, Critical first (D-42). */
  rows: DashboardRiskRow[];
  total: number;
  truncated: boolean;
};

export type DashboardTreatmentsDue = { overdue: number; dueSoon: number; total: number };

/**
 * Risk exposure by residual rating in the register's two stages (D-40 to D-42). releasedAccepted counts the confirmed
 * acceptances (21-15; item 1). A draft's Accept never counts as accepted, because releasedAccepted reads the released
 * branch only.
 */
export type DashboardRiskExposure = {
  released: RatingCounts;
  releasedAccepted: RatingCounts;
  underAssessment: RatingCounts;
};

/** Phase 21 (D-21; SC4): failed and interrupted AI runs started in today and the six days before; windowStart is UTC. */
export type DashboardFailedAiRuns = { count: number; windowStart: string };

/**
 * The viewer the policy resolved (T-13-46), with whether its granted state carries the AI run read (21-09's
 * analystInsightRunRead): without it, no AI figure is computed (D-02, D-25).
 */
export type DashboardSummaryViewer = UnreadNotesViewer & { runRead: boolean };

/** Phase 21 (D-20): released open acceptances by decision review state, each the register's filtered total. */
export type DashboardReviewsDue = { overdue: number; dueSoon: number; notConfirmed: number; reviewerMissing: number };

export type DashboardSummaryFigures = {
  reviewQueue: DashboardReviewQueue;
  riskExposure: DashboardRiskExposure;
  highCriticalRisks: DashboardHighCriticalRisks;
  treatmentsDue: DashboardTreatmentsDue;
  recentActivity: RecentActivity;
  /** Phase 20 (D-22): released open Risks per request type, Project, BAU, Other, Not set (null), each the register's total. */
  exposureByAssessmentType: Array<{ assessmentType: "Project" | "BAU" | "Other" | null; critical: number; high: number; all: number }>;
  /** Phase 21 (21-15): present only for a viewer with the run read; null when its own read failed. */
  failedAiRuns?: DashboardFailedAiRuns | null;
  /**
   * Phase 21 (21-15; D-12, D-18, D-26): 21-06's queue ageing whole, the team's and the viewer's (by the numeric IdamBox
   * User id), with the history line's facts; null when its own read failed.
   */
  queueAgeing: QueueAgeingFigures | null;
  /** Phase 21 (21-15; D-18, D-20): null when its own read failed. */
  reviewsDue: DashboardReviewsDue | null;
};

const DASHBOARD_ASSESSMENT_TYPES = Object.freeze(["Project", "BAU", "Other", null] as const);

export class DashboardSummaryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DashboardSummaryError";
  }
}

const DATA_INVALID = "CSRM dashboard data is invalid.";

/*
 * Critical before High, then the earliest governing date (21-15; item 2, G-16:
 * the resolve date where recorded, else the target date) with an undated Risk
 * last, then the Risk number, then the documentId, so the order is total. Each
 * fragment is a constant and the one compared value is bound.
 */
const HIGH_CRITICAL_ORDER: ReadonlyArray<readonly [string, readonly string[]]> = Object.freeze([
  ["CASE WHEN r.residual_rating = ? THEN 0 ELSE 1 END ASC", ["Critical"]],
  [`CASE WHEN ${TREATMENT_GOVERNING_DATE_SQL} IS NULL THEN 1 ELSE 0 END ASC`, []],
  [`${TREATMENT_GOVERNING_DATE_SQL} ASC`, []],
  ["r.risk_number ASC", []],
  ["r.document_id ASC", []],
] as const);


function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A database count: a whole number, however the driver returns it. */
function wholeCount(value: unknown): number {
  const count = typeof value === "number" ? value
    : typeof value === "bigint" ? Number(value)
    : typeof value === "string" && /^\d+$/.test(value) ? Number(value)
    : Number.NaN;
  if (!Number.isSafeInteger(count) || count < 0) throw new DashboardSummaryError(DATA_INVALID);
  return count;
}

function requiredText(value: unknown): string {
  if (typeof value !== "string" || value.length === 0) throw new DashboardSummaryError(DATA_INVALID);
  return value;
}

function optionalText(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/** Stored `date` columns hold YYYY-MM-DD; anything else present is invalid data. */
function optionalDate(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (!isUtcDate(value)) throw new DashboardSummaryError(DATA_INVALID);
  return value;
}

/** The open-Risk predicate of the register's `state=open` (D-36). The outer query aliases csrm_risks as `r`. */
function openRisks(query: QueryBuilder): QueryBuilder {
  return query.whereRaw("r.closure_date IS NULL");
}

/**
 * The Risk table as the outer `r`, active Risks only (Phase 16 D-13, applyActiveRisk), as the register's default view
 * reads it: every Risk figure below starts here, so a withdrawn Risk counts in none.
 */
function activeRiskTable(connection: Knex): QueryBuilder {
  return applyActiveRisk(connection.queryBuilder().from("csrm_risks as r"));
}

/** D-40: an open Risk whose risk assessment is released, the register's `stage=released` branch. */
/** D-14, D-36: an open, active Risk in either stage of the Risk Register scope, the risk-treatment alerts' scope. */
function openDisclosableRisks(connection: Knex): QueryBuilder {
  return openRisks(applyDisclosableParent(activeRiskTable(connection)));
}

/** Treatments due in one state on `today`, read with the one rule over the alerts' due-soon window. */
function treatmentsDueCount(connection: Knex, state: "overdue" | "due-soon", today: string): Promise<RecordValue> {
  return readRow(
    // Phase 20 (G-16) switches the governing date in treatment-due-state.ts; this figure follows it.
    applyTreatmentDueStatePredicate(openDisclosableRisks(connection), state, { today, windowDays: ALERT_DUE_SOON_WINDOW_DAYS })
      .countDistinct({ total: "r.id" }),
  );
}

function openReleasedRisks(connection: Knex): QueryBuilder {
  return openRisks(applyReleasedParent(activeRiskTable(connection)));
}

/** D-40: an open Risk whose risk assessment is a draft or in review, the register's `stage=under-assessment` branch. */
function openUnderAssessmentRisks(connection: Knex): QueryBuilder {
  return openRisks(applyUnderAssessmentParent(activeRiskTable(connection)));
}

/** Counts a population by its stored residual rating; ratingCounts folds null and off-ladder values into notRated. */
function residualRatingRows(query: QueryBuilder): QueryBuilder {
  return query.select("r.residual_rating as rating").countDistinct({ total: "r.id" }).groupBy("r.residual_rating");
}

/** D-42: the High and Critical widget reads the released branch only; a Risk under assessment never appears in it. */
function openHighCriticalRisks(connection: Knex): QueryBuilder {
  return openReleasedRisks(connection).whereIn("r.residual_rating", [...HIGH_CRITICAL_RATINGS]);
}

async function readRows(query: QueryBuilder): Promise<RecordValue[]> {
  return await query as RecordValue[];
}

/** One aggregate row; an aggregate without GROUP BY always yields exactly one. */
async function readRow(query: QueryBuilder): Promise<RecordValue> {
  const row = await query.first() as RecordValue | undefined;
  if (!isRecord(row)) throw new DashboardSummaryError(DATA_INVALID);
  return row;
}

function highCriticalRating(value: unknown): HighCriticalRating {
  const rating = HIGH_CRITICAL_RATINGS.find((candidate) => candidate === value);
  if (rating === undefined) throw new DashboardSummaryError(DATA_INVALID);
  return rating;
}

/** Each row is a released, active Risk (openHighCriticalRisks), so it is released and not withdrawn by construction. */
function projectRiskRow(row: RecordValue, today: string): DashboardRiskRow {
  const targetDate = optionalDate(row.target_date);
  return {
    documentId: requiredText(row.document_id),
    riskNumber: requiredText(row.risk_number),
    riskStatement: optionalText(row.risk_statement),
    residualRating: highCriticalRating(row.residual_rating),
    targetDate,
    // Phase 20 D-09: the one rule on the row's tracking facts; the resolve date governs, the target date is its fallback.
    treatmentDueState: deriveTreatmentDueState({
      released: true,
      treatmentAction: optionalText(row.treatment_action),
      withdrawnAt: null,
      closureDate: optionalDate(row.closure_date),
      treatmentProgress: optionalText(row.treatment_progress),
      treatmentStatus: optionalText(row.treatment_status),
      treatmentResolveDate: optionalDate(row.treatment_resolve_date),
      targetDate,
    }, today),
    governingDate: optionalDate(row.governing_date),
  };
}

function exposureCounts(rows: readonly RecordValue[]): RatingCounts {
  return ratingCounts(rows.map((row) => ({ rating: row.rating, total: row.total })));
}

/** Folds the assessment status counts; a status the query does not select cannot occur. */
function assessmentCount(rows: readonly RecordValue[], status: "draft" | "in-review"): number {
  return rows.filter((row) => row.status === status).reduce((sum, row) => sum + wholeCount(row.total), 0);
}

/** The viewer the policy resolved (T-13-46): the IdamBox User's numeric id, never a query value, and its run read. */
function assertViewer(viewer: unknown): asserts viewer is DashboardSummaryViewer {
  if (!isRecord(viewer) || typeof viewer.id !== "number" || !Number.isSafeInteger(viewer.id) || viewer.id < 1
    || typeof viewer.humanAnalyst !== "boolean" || typeof viewer.runRead !== "boolean") {
    throw new DashboardSummaryError("CSRM dashboard viewer is invalid.");
  }
}

/** 21-06's failed AI runs for `today` and the report's window start (D-21; SC4): one aggregate, no run content. */
async function readFailedAiRuns(strapi: unknown, today: string): Promise<DashboardFailedAiRuns> {
  const count = wholeCount(await createAiAssistanceRepository(strapi).failedRunCount({ today }));
  return { count, windowStart: failedWindowStart(today).toISOString() };
}

/** 21-06's queue ageing for `today`, the team's in the whole review scope and `viewerId`'s own (D-12; F-B21). */
async function readQueueAgeing(strapi: unknown, today: string, viewerId: number): Promise<QueueAgeingFigures> {
  return createCycleTimesRepository(strapi).queueAgeing({ today, viewerId, scope: {} });
}

/** The register's residualRating value for each count of a RatingCounts: `none` for not rated (D-35). */
const RATING_COUNT_FILTERS = Object.freeze([
  ["Critical", "Critical"],
  ["High", "High"],
  ["Moderate", "Moderate"],
  ["Low", "Low"],
  ["notRated", "none"],
] as const satisfies ReadonlyArray<readonly [Exclude<keyof RatingCounts, "total">, NonNullable<RiskRegisterFilters["residualRating"]>]>);

/**
 * The confirmed acceptances by residual rating on `today` (21-15; the follow-up amendment's item 1, ruling 17): the Risk
 * Register's own count with the Accepted risks view's filters and each rating, so each figure equals the list its
 * `{n} accepted` link opens (D-26). The five ratings partition the list, so the total is their sum.
 */
async function readConfirmedAcceptances(strapi: unknown, today: string): Promise<RatingCounts> {
  const register = createStrapiRiskRegisterRepository(strapi);
  const counts = await Promise.all(RATING_COUNT_FILTERS.map(([, residualRating]) => register.count(
    { stage: "released", state: "open", treatmentAction: "Accept", decisionReview: "confirmed", residualRating },
    today,
  )));
  const figures: RatingCounts = { Critical: 0, High: 0, Moderate: 0, Low: 0, notRated: 0, total: 0 };
  RATING_COUNT_FILTERS.forEach(([key], index) => {
    figures[key] = wholeCount(counts[index]);
    figures.total += figures[key];
  });
  return figures;
}

/** Each review state's figure in the summary. */
const REVIEWS_DUE_FIGURES = Object.freeze({
  overdue: "overdue",
  "due-soon": "dueSoon",
  "not-confirmed": "notConfirmed",
  "reviewer-missing": "reviewerMissing",
} as const satisfies Record<typeof RISK_REGISTER_DECISION_REVIEWS[number], keyof DashboardReviewsDue>);

/**
 * The released open acceptances in each decision review state on `today` (D-20): the Risk Register's own count, with
 * the filters the row's link carries, so each figure equals the list it opens (D-26). Never a list read.
 */
async function readReviewsDue(strapi: unknown, today: string): Promise<DashboardReviewsDue> {
  const register = createStrapiRiskRegisterRepository(strapi);
  const counts = await Promise.all(RISK_REGISTER_DECISION_REVIEWS.map((decisionReview) => register.count(
    { stage: "released", state: "open", treatmentAction: "Accept", decisionReview },
    today,
  )));
  const figures: DashboardReviewsDue = { overdue: 0, dueSoon: 0, notConfirmed: 0, reviewerMissing: 0 };
  RISK_REGISTER_DECISION_REVIEWS.forEach((decisionReview, index) => {
    figures[REVIEWS_DUE_FIGURES[decisionReview]] = wholeCount(counts[index]);
  });
  return figures;
}

/**
 * Every figure of the analyst dashboard summary on `today`, a YYYY-MM-DD UTC
 * date that fixes each treatment due state and each alert window, with the
 * review queue's own counts for `viewer` (D-15).
 */
/*
 * Phase 21 code review LW-01 (07 D-34): a widget whose read fails is served as its own null, and the failure is logged as
 * a warning naming the widget and the error's name only: never its message, a query or any record content. Logging
 * never changes the answer.
 */
function widgetReadFailed(strapi: unknown, widget: "failedAiRuns" | "queueAgeing" | "reviewsDue"): (error: unknown) => null {
  return (error) => {
    try {
      const log = isRecord(strapi) && isRecord(strapi.log) ? strapi.log : null;
      if (log !== null && typeof log.warn === "function") {
        log.warn("CSRM dashboard widget read failed", { widget, error: error instanceof Error ? error.name : "unknown" });
      }
    } catch { /* logging never changes the answer */ }
    return null;
  };
}

export async function computeDashboardSummary(
  strapi: unknown,
  today: string,
  viewer: DashboardSummaryViewer,
): Promise<DashboardSummaryFigures> {
  if (!isUtcDate(today)) throw new DashboardSummaryError("CSRM dashboard date is invalid.");
  assertViewer(viewer);
  if (!isRecord(strapi) || !isRecord(strapi.db) || typeof strapi.db.connection !== "function") {
    throw new DashboardSummaryError("CSRM dashboard summary is unavailable.");
  }
  const connection = strapi.db.connection as Knex;
  // The requests with an active generation job, as a bounded snapshot shared by the three queue counts.
  const activeIds = await activeQuestionnaireGenerationRequestIds(strapi as never);

  const riskRowsQuery = openHighCriticalRisks(connection).select(
    "r.document_id as document_id",
    "r.risk_number as risk_number",
    "r.risk_statement as risk_statement",
    "r.residual_rating as residual_rating",
    "r.target_date as target_date",
    "r.treatment_status as treatment_status",
    "r.closure_date as closure_date",
    "r.treatment_action as treatment_action",
    "r.treatment_progress as treatment_progress",
    "r.treatment_resolve_date as treatment_resolve_date",
    // Phase 21 (21-15; item 2, G-16): the one governing date expression, a constant; the alias is bound.
    connection.raw(`${TREATMENT_GOVERNING_DATE_SQL} AS ??`, ["governing_date"]),
  );
  for (const [fragment, bindings] of HIGH_CRITICAL_ORDER) riskRowsQuery.orderByRaw(fragment, [...bindings]);

  // Phase 21 (21-15; 07 D-34; T-21-34, T-21-D1): never read without the run read; its failure is its own null.
  const failedAiRunsRead = viewer.runRead ? readFailedAiRuns(strapi, today).catch(widgetReadFailed(strapi, "failedAiRuns")) : null;
  // Phase 21 (21-15; D-12, D-26; F-B21): Yours reads the policy's numeric viewer id, never a documentId; it fails alone.
  const queueAgeingRead = readQueueAgeing(strapi, today, viewer.id).catch(widgetReadFailed(strapi, "queueAgeing"));
  // Phase 21 (21-15; D-20, D-26): the register's counts; their failure is this figure's own null.
  const reviewsDueRead = readReviewsDue(strapi, today).catch(widgetReadFailed(strapi, "reviewsDue"));

  // The viewer's own counts and the pick-up pool use the queue's own assignee and notes filters (13-12).
  const queueViewer: UnreadNotesViewer = { id: viewer.id, humanAnalyst: viewer.humanAnalyst };
  const mine = { assignee: "me" as const, viewer: queueViewer };
  const [
    requiresAttention,
    awaitingRequestor,
    generationInProgress,
    mineRequiresAttention,
    mineAwaitingRequestor,
    mineGenerationInProgress,
    mineWithUnreadNotes,
    unassigned,
    readyForReview,
    assessmentRows,
    releasedRows,
    releasedAccepted,
    underAssessmentRows,
    riskRows,
    riskTotal,
    overdueRow,
    dueSoonRow,
    activityCandidates,
    typeRows,
  ] = await Promise.all([
    countReviewQueueBucket(strapi, "requires-attention", activeIds),
    countReviewQueueBucket(strapi, "awaiting-requestor", activeIds),
    countReviewQueueBucket(strapi, "generation-in-progress", activeIds),
    countReviewQueueBucket(strapi, "requires-attention", activeIds, mine),
    countReviewQueueBucket(strapi, "awaiting-requestor", activeIds, mine),
    countReviewQueueBucket(strapi, "generation-in-progress", activeIds, mine),
    countReviewQueueBucket(strapi, "open", activeIds, { ...mine, notesUnread: true }),
    countReviewQueueBucket(strapi, "requires-attention", activeIds, { assignee: "unassigned", viewer: queueViewer }),
    // The questionnaire review list's `status=submitted`: every answer submitted (D-30).
    readRow(whereQuestionnaireHasSubmittedAnswer(connection.queryBuilder().from("csrm_questionnaires as q"), "q.id")
      .countDistinct({ total: "q.id" })),
    readRows(connection.queryBuilder().from("csrm_assessments as a")
      .whereIn("a.assessment_status", ["draft", "in-review"])
      .select("a.assessment_status as status")
      .countDistinct({ total: "a.id" })
      .groupBy("a.assessment_status")),
    readRows(residualRatingRows(openReleasedRisks(connection))),
    // D-41; 21-15 (item 1, ruling 17): the confirmed acceptances, the register's own count with the Accepted risks view's filters.
    readConfirmedAcceptances(strapi, today),
    readRows(residualRatingRows(openUnderAssessmentRisks(connection))),
    // One more than the cap, so truncation is known without a second list read.
    readRows(riskRowsQuery.limit(DASHBOARD_WIDGET_ROW_LIMIT + 1)),
    readRow(openHighCriticalRisks(connection).countDistinct({ total: "r.id" })),
    treatmentsDueCount(connection, "overdue", today),
    treatmentsDueCount(connection, "due-soon", today),
    readRecentActivityCandidates(strapi),
    // Phase 20 (D-22): each type through the register's own type filter.
    Promise.all(DASHBOARD_ASSESSMENT_TYPES.map((type) => readRows(residualRatingRows(applyRiskRequestScope(openReleasedRisks(connection), { assessmentType: type ?? "none" }))))),
  ]);

  const failedAiRuns = failedAiRunsRead === null ? undefined : await failedAiRunsRead;
  const queueAgeing = await queueAgeingRead;
  const reviewsDue = await reviewsDueRead;
  const rows = riskRows.map((row) => projectRiskRow(row, today));
  // The two states are disjoint, so the total is their sum.
  const overdue = wholeCount(overdueRow.total);
  const dueSoon = wholeCount(dueSoonRow.total);
  return {
    reviewQueue: {
      requiresAttention: wholeCount(requiresAttention),
      awaitingRequestor: wholeCount(awaitingRequestor),
      generationInProgress: wholeCount(generationInProgress),
      questionnairesReadyForReview: wholeCount(readyForReview.total),
      assessmentsDraft: assessmentCount(assessmentRows, "draft"),
      assessmentsInReview: assessmentCount(assessmentRows, "in-review"),
      mine: {
        requiresAttention: wholeCount(mineRequiresAttention),
        awaitingRequestor: wholeCount(mineAwaitingRequestor),
        generationInProgress: wholeCount(mineGenerationInProgress),
        withUnreadNotes: wholeCount(mineWithUnreadNotes),
      },
      unassigned: wholeCount(unassigned),
    },
    riskExposure: {
      released: exposureCounts(releasedRows),
      releasedAccepted,
      underAssessment: exposureCounts(underAssessmentRows),
    },
    highCriticalRisks: {
      rows: rows.slice(0, DASHBOARD_WIDGET_ROW_LIMIT),
      total: wholeCount(riskTotal.total),
      truncated: rows.length > DASHBOARD_WIDGET_ROW_LIMIT,
    },
    treatmentsDue: { overdue, dueSoon, total: overdue + dueSoon },
    recentActivity: mergeRecentActivity(activityCandidates, RECENT_ACTIVITY_LIMIT),
    exposureByAssessmentType: DASHBOARD_ASSESSMENT_TYPES.map((assessmentType, index) => {
      const counts = exposureCounts(typeRows[index]);
      return { assessmentType, critical: counts.Critical, high: counts.High, all: counts.total };
    }),
    ...(failedAiRuns === undefined ? {} : { failedAiRuns }),
    queueAgeing,
    reviewsDue,
  };
}
