import { THROUGHPUT_DEFAULT_PERIOD, THROUGHPUT_PERIODS, TREND_DEFAULT_PERIOD } from "../../../csrm/insights/insight-constants";
import { RUN_PROPOSAL_OUTCOMES } from "../../../csrm/insights/ai-run-groups";
import { AI_RUN_OPERATIONS } from "../../csrm-ai-run/services/ai-run-record";
import { isReportKey, type ReportKey } from "./report-definitions";
import {
  EPISODE_STAGES,
  ROUND_MEASURES,
  ROUND_OUTCOME_FILTERS,
  type EpisodeStage,
  type RoundMeasure,
  type RoundOutcomeFilter,
} from "./cycle-times-repository";

/*
 * The closed report request (D-13). A report is chosen by its key; its only query parameters are those its entry in
 * REPORT_PARAMETERS names (Phase 21 F-B16): the period, one of THROUGHPUT_PERIODS, and Phase 20's request scope, so no
 * caller-supplied grouping or other filter can reach a report. Anything else is one safe 400, and a key outside the
 * closed set is a 404.
 */

type RecordValue = Record<string, unknown>;

export type ThroughputPeriod = typeof THROUGHPUT_PERIODS[number];

/** Phase 20 (D-22): the request scope two reports narrow by; division and business unit stay filters, never breakdowns. */
export type ReportScope = Readonly<{ assessmentType?: "Project" | "BAU" | "Other" | "none"; division?: string; businessUnit?: string }>;
const REPORT_SCOPE_KEYS = ["assessmentType", "division", "businessUnit"] as const;
const REPORT_ASSESSMENT_TYPES = ["Project", "BAU", "Other", "none"] as const;

/**
 * Phase 21 (21-08; ruling 15; F-B16): which report takes the period and which the request scope. Strapi's read parser,
 * the report export's body parser (through the read parser) and the web's export action and report page (through its
 * zod-free mirror, report-periods.ts) all read this one table.
 */
export const REPORT_PARAMETERS: Readonly<Record<ReportKey, Readonly<{ period: boolean; scope: boolean }>>> = Object.freeze({
  "risk-exposure": Object.freeze({ period: false, scope: true }),
  "treatment-performance": Object.freeze({ period: false, scope: false }),
  "assessment-throughput": Object.freeze({ period: true, scope: true }),
  "control-effectiveness": Object.freeze({ period: false, scope: false }),
  "cycle-times": Object.freeze({ period: true, scope: true }),
  // Phase 21 (21-11; D-13; F-B16): the trend takes the period (TREND_PERIODS, 12 by default) and the request scope.
  "risk-trend": Object.freeze({ period: true, scope: true }),
  // Phase 21 (21-14; D-03, D-21 to D-23; F-B16): AI assistance takes the period (6 by default) and no report scope: a run
  // counts in the analyst's review scope (D-25), never narrowed by the request's type, division or business unit.
  "ai-assistance": Object.freeze({ period: true, scope: false }),
});

/** The keys whose REPORT_PARAMETERS entry takes a period: the report requests that carry one. */
type PeriodKey = "assessment-throughput" | "cycle-times" | "risk-trend" | "ai-assistance";

/**
 * Each period report's period when the query names none: six months, and twelve for the risk trend (21-11; D-13;
 * TREND_DEFAULT_PERIOD; UI-D10). TREND_PERIODS are THROUGHPUT_PERIODS' values, so one parser reads every period.
 */
export const REPORT_DEFAULT_PERIODS: Readonly<Record<PeriodKey, ThroughputPeriod>> = Object.freeze({
  "assessment-throughput": THROUGHPUT_DEFAULT_PERIOD,
  "cycle-times": THROUGHPUT_DEFAULT_PERIOD,
  "risk-trend": TREND_DEFAULT_PERIOD,
  // Phase 21 (21-14; UI-D10): AI assistance reads six months by default.
  "ai-assistance": THROUGHPUT_DEFAULT_PERIOD,
});

export type ReportRequest =
  | { key: "assessment-throughput"; period: ThroughputPeriod; scope: ReportScope }
  | { key: "cycle-times"; period: ThroughputPeriod; scope: ReportScope }
  | { key: "risk-trend"; period: ThroughputPeriod; scope: ReportScope }
  | { key: "ai-assistance"; period: ThroughputPeriod; scope: ReportScope }
  | { key: "risk-exposure"; period: null; scope: ReportScope }
  | { key: "treatment-performance" | "control-effectiveness"; period: null; scope: ReportScope };

export class ReportQueryError extends Error {
  readonly status = 400;

  constructor() {
    super("CSRM report query is invalid.");
    this.name = "ReportQueryError";
  }
}

export class ReportNotFoundError extends Error {
  readonly status = 404;

  constructor() {
    super("CSRM report was not found.");
    this.name = "ReportNotFoundError";
  }
}

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** GET /api/v1/reports takes no query: any key is refused before anything is read. */
export function assertEmptyReportQuery(query: unknown): void {
  if (!isRecord(query) || Object.keys(query).length > 0) throw new ReportQueryError();
}

/** `period` is exactly "6" or "12" (or the numbers), once; absent, the key's default. A list, an operator object or any other form is refused. */
function parsePeriod(value: unknown, fallback: ThroughputPeriod): ThroughputPeriod {
  if (value === undefined) return fallback;
  const period = THROUGHPUT_PERIODS.find((candidate) => value === candidate || value === String(candidate));
  if (period === undefined) throw new ReportQueryError();
  return period;
}

/** One scope text: 1 to 200 characters after trim, once. */
function scopeText(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || value.trim().length < 1 || value.trim().length > 200) throw new ReportQueryError();
  return value.trim();
}

/** Phase 20 (D-22): the scope of a report that takes one, each value refused when malformed. */
function parseScope(query: RecordValue): ReportScope {
  const type = query.assessmentType;
  if (type !== undefined && (typeof type !== "string" || !(REPORT_ASSESSMENT_TYPES as readonly string[]).includes(type))) throw new ReportQueryError();
  const scope = { assessmentType: type as ReportScope["assessmentType"], division: scopeText(query.division), businessUnit: scopeText(query.businessUnit) };
  return Object.fromEntries(Object.entries(scope).filter(([, value]) => value !== undefined)) as ReportScope;
}

function takesPeriod(key: ReportKey): key is PeriodKey {
  return REPORT_PARAMETERS[key].period;
}

/**
 * GET /api/v1/reports/{reportKey}: the key must name a report, and the query may hold only what the key's entry in
 * REPORT_PARAMETERS admits: `period` (default six months) and the three scope keys, each once and closed.
 */
export function parseReportRequest(reportKey: unknown, query: unknown): ReportRequest {
  if (!isReportKey(reportKey)) throw new ReportNotFoundError();
  if (!isRecord(query)) throw new ReportQueryError();
  const parameters = REPORT_PARAMETERS[reportKey];
  const allowed: readonly string[] = [...(parameters.period ? ["period"] : []), ...(parameters.scope ? REPORT_SCOPE_KEYS : [])];
  if (!Object.keys(query).every((key) => allowed.includes(key))) throw new ReportQueryError();
  const scope = parameters.scope ? parseScope(query) : {};
  if (takesPeriod(reportKey)) return { key: reportKey, period: parsePeriod(query.period, REPORT_DEFAULT_PERIODS[reportKey]), scope };
  return { key: reportKey as Exclude<ReportKey, PeriodKey>, period: null, scope };
}

/** The keys a report export body may hold (D-16; UI-D5: no `columns`). */
const REPORT_EXPORT_BODY_KEYS: ReadonlySet<string> = new Set(["format", "table", "timeZone", "query"]);
/** The most query parameters a report export may pass to its report, and the longest value. */
export const REPORT_EXPORT_QUERY_MAX_KEYS = 16;
export const REPORT_EXPORT_QUERY_VALUE_MAX = 200;

/** The report export's body once parsed: the report request, and the export controls the export pipeline validates. */
export type ReportExportBody = {
  readonly request: ReportRequest;
  readonly format: unknown;
  readonly table: unknown;
  readonly timeZone: unknown;
};

/** The body's `query`: absent, or an object of at most 16 text values of at most 200 characters each. */
function reportExportQuery(value: unknown): RecordValue {
  if (value === undefined) return {};
  if (!isRecord(value)) throw new ReportQueryError();
  const entries = Object.entries(value);
  if (entries.length > REPORT_EXPORT_QUERY_MAX_KEYS) throw new ReportQueryError();
  if (entries.some(([, entry]) => typeof entry !== "string" || entry.length > REPORT_EXPORT_QUERY_VALUE_MAX)) throw new ReportQueryError();
  return value;
}

/**
 * POST /api/v1/reports/{reportKey}/export (Phase 19 D-16, D-22; UI-D5): the key must name a report (404 otherwise).
 * The body is a closed object of `format`, `table`, `timeZone` and `query`; any other key, `columns` included, is a
 * 400. `query` holds the report's own query parameters as text, parsed by parseReportRequest unchanged, so the export
 * runs the report its read would. `format`, `table` and `timeZone` are validated by the export pipeline, which knows
 * the report's tables.
 */
export function parseReportExportBody(reportKey: unknown, body: unknown): ReportExportBody {
  if (!isReportKey(reportKey)) throw new ReportNotFoundError();
  if (!isRecord(body)) throw new ReportQueryError();
  if (Object.keys(body).some((key) => !REPORT_EXPORT_BODY_KEYS.has(key))) throw new ReportQueryError();
  const request = parseReportRequest(reportKey, reportExportQuery(body.query));
  return { request, format: body.format, table: body.table, timeZone: body.timeZone };
}

/*
 * Phase 21 (21-09; D-03 items 2 and 7, D-10, D-12, D-26; docs/contract-gaps/phase-21-stage-history.md "Drill-downs"):
 * GET /api/v1/reports/{reportKey}/records, the records behind a report figure. A key outside RECORDS_REPORT_KEYS (an
 * unknown key, or a report with no drill-down) is the read's 404. The query is closed and exact: each parameter once,
 * as text, from the key's own list; anything else is one 400 with the reason REPORT_RECORDS_QUERY_INVALID.
 */

/** The report keys with a drill-down, in REPORT_KEYS order. */
export const RECORDS_REPORT_KEYS = Object.freeze(["cycle-times", "risk-trend", "ai-assistance"] as const satisfies readonly ReportKey[]);
export type RecordsReportKey = (typeof RECORDS_REPORT_KEYS)[number];

/** The page sizes a drill-down serves (25 by default), and its highest page. */
export const REPORT_RECORDS_PAGE_SIZES = Object.freeze([5, 10, 25, 50] as const);
export type ReportRecordsPageSize = (typeof REPORT_RECORDS_PAGE_SIZES)[number];
export const REPORT_RECORDS_DEFAULT_PAGE_SIZE: ReportRecordsPageSize = 25;
export const REPORT_RECORDS_MAX_PAGE = 1_000_000;

export class ReportRecordsQueryError extends Error {
  readonly status = 400;
  readonly reason = "REPORT_RECORDS_QUERY_INVALID" as const;

  constructor() {
    super("CSRM report records query is invalid.");
    this.name = "ReportRecordsQueryError";
  }
}

type ReportRecordsPaging = { period: ThroughputPeriod; scope: ReportScope; page: number; pageSize: ReportRecordsPageSize };

/**
 * Phase 21 (21-11; D-14; record 1's drill-down vocabulary): the residual rating a trend point's Risks had at the month end,
 * `not-rated` for a Risk with no rating (the register's `none`, the trend's `notRated`).
 */
export const TREND_POINT_RATINGS = Object.freeze(["Critical", "High", "Moderate", "Low", "not-rated"] as const);
export type TrendPointRating = (typeof TREND_POINT_RATINGS)[number];
/** A trend point: a calendar month written `YYYY-MM`. Whether it is a complete month of the period needs today (report-records.ts). */
const TREND_POINT_PATTERN = /^[0-9]{4}-(0[1-9]|1[0-2])$/;

/*
 * Phase 21 (21-14; D-21, D-22, D-26; 21-RESEARCH R10): the AI runs' closed filters. `outcome` lists a run status
 * (failed-or-interrupted, the default; failed; interrupted; completed; any, every run started in the window) or one of
 * record 2's proposal outcomes; `operation` one of Phase 12's run operations; `provider` the provider's stored name,
 * exact; `window` the failed-jobs window (7d, the default), the whole period, or one `YYYY-MM` month, whose place in the
 * period needs today (report-records.ts).
 */
export const AI_RUNS_STATUS_FILTERS = Object.freeze(["failed-or-interrupted", "failed", "interrupted", "completed", "any"] as const);
export const AI_RUNS_OUTCOME_FILTERS = Object.freeze([...AI_RUNS_STATUS_FILTERS, ...RUN_PROPOSAL_OUTCOMES] as const);
export type AiRunsOutcomeFilter = (typeof AI_RUNS_OUTCOME_FILTERS)[number];
export type AiRunOperationValue = (typeof AI_RUN_OPERATIONS)[number];
/*
 * Phase 21 code review MD-03: a run's providerName is the configured provider label, which is free text, so the filter
 * takes any stored name exactly, 1 to 200 characters. It is only ever bound as a value (an exact `where`).
 */
const AI_RUN_PROVIDER_MAX_LENGTH = 200;
const AI_RUN_WINDOW_PATTERN = /^(7d|period|[0-9]{4}-(0[1-9]|1[0-2]))$/;

/** One parsed drill-down: the key, the kind of records it lists with that kind's own selector, and the paging. */
export type ReportRecordsRequest =
  | ({ key: "cycle-times"; kind: "stage-episodes"; stage: EpisodeStage } & ReportRecordsPaging)
  | ({ key: "cycle-times"; kind: "round-measure"; measure: RoundMeasure; roundOutcome: RoundOutcomeFilter | null } & ReportRecordsPaging)
  | ({ key: "risk-trend"; kind: "trend-point"; point: string; rating: TrendPointRating } & ReportRecordsPaging)
  | ({ key: "ai-assistance"; kind: "ai-runs"; outcome: AiRunsOutcomeFilter; operation: AiRunOperationValue | null; provider: string | null; window: string } & ReportRecordsPaging);

/** The query keys each drill-down takes beyond the paging: its selectors, then the period and its report's scope. */
const RECORDS_SELECTOR_KEYS: Readonly<Record<RecordsReportKey, readonly string[]>> = Object.freeze({
  "cycle-times": Object.freeze(["stage", "measure", "roundOutcome"]),
  "risk-trend": Object.freeze(["point", "rating"]),
  "ai-assistance": Object.freeze(["outcome", "operation", "provider", "window"]),
});

function isRecordsReportKey(value: unknown): value is RecordsReportKey {
  return isReportKey(value) && (RECORDS_REPORT_KEYS as readonly string[]).includes(value);
}

/** One closed text value, or undefined when absent; a list, an operator object or a value outside `allowed` is refused. */
function closedValue<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) throw new ReportRecordsQueryError();
  return value as T;
}

/** `page`: a whole number written in digits, 1 to REPORT_RECORDS_MAX_PAGE; 1 when absent. */
function recordsPage(value: unknown): number {
  if (value === undefined) return 1;
  if (typeof value !== "string" || !/^[1-9][0-9]{0,6}$/.test(value) || Number(value) > REPORT_RECORDS_MAX_PAGE) throw new ReportRecordsQueryError();
  return Number(value);
}

/** The report's own period and scope parsers, their refusal named as the drill-down's (one 400 with its reason). */
function asRecordsQuery<T>(read: () => T): T {
  try {
    return read();
  } catch (error) {
    if (error instanceof ReportQueryError) throw new ReportRecordsQueryError();
    throw error;
  }
}

/** `pageSize`: one of REPORT_RECORDS_PAGE_SIZES; the default when absent. */
function recordsPageSize(value: unknown): ReportRecordsPageSize {
  if (value === undefined) return REPORT_RECORDS_DEFAULT_PAGE_SIZE;
  const size = REPORT_RECORDS_PAGE_SIZES.find((candidate) => value === String(candidate));
  if (size === undefined) throw new ReportRecordsQueryError();
  return size;
}

/**
 * GET /api/v1/reports/{reportKey}/records: the key must name a report with a drill-down (404 otherwise); the query may
 * hold only the key's selectors, `period` and its report's scope where REPORT_PARAMETERS takes them, `page` and
 * `pageSize`. For cycle-times the stage (every stage but released) or the round measure chooses the records, and
 * `roundOutcome` (any, recalled or returned) narrows the acceptance rounds. For risk-trend a point (`YYYY-MM`) and a
 * rating choose the Risks counted at that month's end; whether the point is a complete month of the period is read
 * against today by readReportRecords.
 */
export function parseReportRecordsRequest(reportKey: unknown, query: unknown): ReportRecordsRequest {
  if (!isRecordsReportKey(reportKey)) throw new ReportNotFoundError();
  if (!isRecord(query)) throw new ReportRecordsQueryError();
  const parameters = REPORT_PARAMETERS[reportKey];
  const allowed: readonly string[] = [
    ...RECORDS_SELECTOR_KEYS[reportKey],
    ...(parameters.period ? ["period"] : []),
    ...(parameters.scope ? REPORT_SCOPE_KEYS : []),
    "page",
    "pageSize",
  ];
  if (!Object.keys(query).every((key) => allowed.includes(key))) throw new ReportRecordsQueryError();
  const paging: ReportRecordsPaging = {
    period: asRecordsQuery(() => parsePeriod(query.period, REPORT_DEFAULT_PERIODS[reportKey])),
    scope: parameters.scope ? asRecordsQuery(() => parseScope(query)) : {},
    page: recordsPage(query.page),
    pageSize: recordsPageSize(query.pageSize),
  };
  if (reportKey === "ai-assistance") {
    // Phase 21 (21-14; D-22): each filter at most once, closed and exact; absent, the failed or interrupted runs of the last 7 days.
    const outcome = closedValue(query.outcome, AI_RUNS_OUTCOME_FILTERS) ?? "failed-or-interrupted";
    const operation = closedValue(query.operation, AI_RUN_OPERATIONS) ?? null;
    const provider = query.provider;
    if (provider !== undefined && (typeof provider !== "string" || provider.length < 1 || provider.length > AI_RUN_PROVIDER_MAX_LENGTH)) throw new ReportRecordsQueryError();
    const window = query.window;
    if (window !== undefined && (typeof window !== "string" || !AI_RUN_WINDOW_PATTERN.test(window))) throw new ReportRecordsQueryError();
    return { key: reportKey, kind: "ai-runs", outcome, operation, provider: provider ?? null, window: window ?? "7d", ...paging };
  }
  if (reportKey === "risk-trend") {
    // Phase 21 (21-11; D-14): both of a point and a rating, each once and closed.
    const point = query.point;
    if (typeof point !== "string" || !TREND_POINT_PATTERN.test(point)) throw new ReportRecordsQueryError();
    const rating = closedValue(query.rating, TREND_POINT_RATINGS);
    if (rating === undefined) throw new ReportRecordsQueryError();
    return { key: reportKey, kind: "trend-point", point, rating, ...paging };
  }
  const stage = closedValue(query.stage, EPISODE_STAGES);
  const measure = closedValue(query.measure, ROUND_MEASURES);
  const roundOutcome = closedValue(query.roundOutcome, ROUND_OUTCOME_FILTERS);
  // Exactly one of a stage or a measure chooses the records; the outcome narrows the acceptance rounds alone.
  if ((stage === undefined) === (measure === undefined)) throw new ReportRecordsQueryError();
  if (roundOutcome !== undefined && measure !== "acceptance-rounds") throw new ReportRecordsQueryError();
  if (stage !== undefined) return { key: reportKey, kind: "stage-episodes", stage, ...paging };
  return { key: reportKey, kind: "round-measure", measure: measure as RoundMeasure, roundOutcome: roundOutcome ?? null, ...paging };
}
