/*
 * Named thresholds and caps for the analyst dashboard, alerts and reports (D-03).
 *
 * Every window and every limit a Phase 7 handler applies is one of these
 * constants. A capped list can therefore say it is truncated instead of
 * presenting a partial count as a total.
 */

/** D-04, D-10: a treatment, request or review date from today to this many days ahead is due soon. */
export const ALERT_DUE_SOON_WINDOW_DAYS = 14;

/**
 * D-38 (Phase 11): the treatment-performance report counts treatments due within the product's one due-soon
 * window. This reverses Phase 7 D-13's 30 days, so "due soon" means the same on the Risk register, the alerts
 * and the report, and the report's figure equals the due-soon alert list it opens.
 */
export const TREATMENT_REPORT_DUE_WINDOW_DAYS = ALERT_DUE_SOON_WINDOW_DAYS;

/** D-12: the alert list page sizes, and the default. */
export const ALERT_PAGE_SIZES = Object.freeze([5, 10, 25, 50] as const);
export const ALERT_DEFAULT_PAGE_SIZE: typeof ALERT_PAGE_SIZES[number] = 25;

/** The rows each bounded dashboard widget lists. */
export const DASHBOARD_WIDGET_ROW_LIMIT = 5;

/** The dashboard's recent activity items. */
export const RECENT_ACTIVITY_LIMIT = 8;

/** D-13 risk-exposure: the Information Systems listed by High and Critical residual Risks. */
export const EXPOSED_SYSTEMS_LIMIT = 10;

/** D-13 treatment-performance: the most overdue Risks listed. */
export const MOST_OVERDUE_TREATMENTS_LIMIT = 5;

/** D-13 assessment-throughput: the closed period choice in months, and the default. */
export const THROUGHPUT_PERIODS = Object.freeze([6, 12] as const);
export const THROUGHPUT_DEFAULT_PERIOD: typeof THROUGHPUT_PERIODS[number] = 6;

/** The submission-to-release pairs read for the median. A larger sample is flagged as truncated. */
export const THROUGHPUT_SAMPLE_CAP = 5_000;

/** Phase 21 D-12: the ageing bands' upper bounds in working days: `0-2`, `3-5`, `6-10`, then `over-10`. */
export const AGEING_BAND_BOUNDS = Object.freeze([2, 5, 10] as const);

/** Phase 21 D-12: the ageing bands, `not-recorded` for a request whose stage began before its history was recorded. */
export const AGEING_BANDS = Object.freeze(["0-2", "3-5", "6-10", "over-10", "not-recorded"] as const);

/** Phase 21 D-12: the working week as UTC weekdays (0 Sunday to 6 Saturday): Monday to Friday. */
export const WORKING_WEEKDAYS = Object.freeze([1, 2, 3, 4, 5] as const);

/** Phase 21 D-09: the fewest values a 90th percentile is served from; below it, Not available with the sample size. */
export const STAGE_PERCENTILE_MIN_SAMPLE = 10;

/** Phase 21: the slowest items a cycle-time widget lists. */
export const SLOWEST_ITEMS_LIMIT = 5;

/** Phase 21: the rows a report's ranked table lists. */
export const REPORT_TOP_N = 10;

/** Phase 21 D-13: the trend's closed period choice in months, and the default. */
export const TREND_PERIODS = Object.freeze([6, 12] as const);
export const TREND_DEFAULT_PERIOD: typeof TREND_PERIODS[number] = 12;

/** Phase 21 D-13: the released risks the trend folds; over it the trend is Not available (07 D-03: exact or nothing). */
export const TREND_RISK_CAP = 5_000;

/** Phase 21 D-13: the history rows the trend reads; over it the trend is Not available. */
export const TREND_HISTORY_ROW_CAP = 25_000;

/** Phase 21 D-13: the risk ids bound in one history read (R-08-37 item 9's bound). */
export const TREND_ID_CHUNK = 1_000;

/** Phase 21 D-16: the matched risks the heat map folds; over it the map is Not available and only its total is served. */
export const HEAT_MAP_RISK_CAP = 25_000;

/** Phase 21 D-21: the failed AI jobs window: the current UTC day and the six before it. */
export const AI_FAILED_WINDOW_DAYS = 7;

/** Phase 21 D-23: the runs the AI assistance health folds read; a larger read is flagged as truncated. */
export const AI_HEALTH_RUN_CAP = 5_000;

/** Phase 21 D-23: the newest AI-written fields the edit share reads. */
export const AI_FIELD_SAMPLE_CAP = 1_000;

/** Phase 21 D-26: the report drill-down's page sizes, and the default. */
export const REPORT_RECORDS_PAGE_SIZES = Object.freeze([5, 10, 25, 50] as const);
export const REPORT_RECORDS_DEFAULT_PAGE_SIZE: typeof REPORT_RECORDS_PAGE_SIZES[number] = 25;
