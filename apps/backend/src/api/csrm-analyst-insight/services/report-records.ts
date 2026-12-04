import {
  createCycleTimesRepository,
  type AcceptanceOutcomeFigure,
  type RoundMeasureFigure,
  type RoundMeasureRecord,
  type StageEpisodeRecord,
  type StageTimes,
} from "./cycle-times-repository";
import { ReportRecordsQueryError, type ReportRecordsRequest, type ReportScope, type ThroughputPeriod, type TrendPointRating } from "./report-query";
import { createRiskTrendRepository, type TrendPointFigure, type TrendPointRecord, type TrendRating } from "./risk-trend-repository";
import { createAiAssistanceRepository, type AiRunRecordsFigure, type AiRunRow, type AiRunWindow } from "./ai-assistance-repository";
import { throughputMonths } from "../../../csrm/insights/report-math";

/*
 * Phase 21 (21-09; D-03 item 2, D-10, D-12, D-26; 21-RESEARCH R10): the records behind a report figure. Each drill-down
 * kind reads one repository function that returns the figure and its rows together, so the list's total is the figure
 * (X-10); the rows are already the figure's capped sample, so the page is cut here, in code. Each row is projected to
 * the published record, which names no internal id. The clock is the caller's `today`: nothing here reads one.
 */

type Round = { kind: string; number: number } | null;

/** One episode behind a stage's figures (spec StageEpisodeRecord). */
export type ServedStageEpisodeRecord = {
  requestDocumentId: string;
  requestNumber: string;
  title: string;
  assessmentDocumentId: string | null;
  assessmentNumber: string | null;
  round: Round;
  enteredAt: string;
  leftAt: string;
  durationDays: number;
};

/** One row behind a round measure, or one acceptance round of an outcome (spec RoundMeasureRecord). */
export type ServedRoundMeasureRecord = {
  assessmentDocumentId: string;
  assessmentNumber: string;
  requestDocumentId: string;
  requestNumber: string;
  title: string;
  round: Round;
  value: number | null;
  unit: "days" | "count";
  at: string | null;
};

/** A round measure's figure, or an acceptance outcome's count as its sample (spec RoundMeasureRecords.figure). */
export type ServedRoundMeasureFigure = RoundMeasureFigure & { roundOutcome: AcceptanceOutcomeFigure["roundOutcome"] | null };

/** The served scope: every key present, null where the read did not give it (as the cycle-times report serves it). */
export type ServedReportRecordsScope = {
  asAt: string;
  period: ThroughputPeriod;
  scope: { assessmentType: NonNullable<ReportScope["assessmentType"]> | null; division: string | null; businessUnit: string | null };
};

/** Phase 21 (21-11; D-14): one Risk counted at a past trend point (spec TrendPointRecord). */
export type ServedTrendPointRecord = {
  riskDocumentId: string;
  riskNumber: string;
  riskStatement: string;
  assessmentDocumentId: string;
  assessmentNumber: string;
  ratingThen: TrendPointRating;
  ratingNow: TrendPointRating;
  ratingNowState: "open" | "closed" | "withdrawn";
  released: string;
};

/** A past trend point as served: its month, its rating in the drill-down's words, and its count (null when not available). */
export type ServedTrendPointFigure = { monthStart: string; rating: TrendPointRating; available: boolean; count: number | null };

export type ReportRecordsPagination = { page: number; pageSize: number; pageCount: number; total: number };

/** Phase 21 (21-14; D-22; G-3): one AI run as served (spec AiRunRow), from 21-06's allow-list, field by field. */
export type ServedAiRunRow = AiRunRow;

export type ReportRecords =
  | { kind: "stage-episodes"; figure: StageTimes; rows: ServedStageEpisodeRecord[]; pagination: ReportRecordsPagination; scope: ServedReportRecordsScope }
  | { kind: "round-measure"; figure: ServedRoundMeasureFigure; rows: ServedRoundMeasureRecord[]; pagination: ReportRecordsPagination; scope: ServedReportRecordsScope }
  | { kind: "trend-point"; figure: ServedTrendPointFigure; rows: ServedTrendPointRecord[]; pagination: ReportRecordsPagination; scope: ServedReportRecordsScope }
  | { kind: "ai-runs"; figure: AiRunRecordsFigure; rows: ServedAiRunRow[]; pagination: ReportRecordsPagination; scope: ServedReportRecordsScope };

function servedRound(round: { kind: string; number: number } | null): Round {
  return round === null ? null : { kind: round.kind, number: round.number };
}

function servedEpisode(row: StageEpisodeRecord): ServedStageEpisodeRecord {
  return {
    requestDocumentId: row.requestDocumentId,
    requestNumber: row.requestNumber,
    title: row.title,
    assessmentDocumentId: row.assessmentDocumentId,
    assessmentNumber: row.assessmentNumber,
    round: servedRound(row.round),
    enteredAt: row.enteredAt,
    leftAt: row.leftAt,
    durationDays: row.durationDays,
  };
}

function servedMeasureRow(row: RoundMeasureRecord, unit: "days" | "count"): ServedRoundMeasureRecord {
  return {
    assessmentDocumentId: row.assessmentDocumentId,
    assessmentNumber: row.assessmentNumber,
    requestDocumentId: row.requestDocumentId,
    requestNumber: row.requestNumber,
    title: row.title,
    round: servedRound(row.round),
    value: row.value,
    unit,
    at: row.at,
  };
}

/** A measure's figure as served; an outcome's count is its sample, with no median or percentile (it lists rounds). */
function servedMeasureFigure(figure: RoundMeasureFigure | AcceptanceOutcomeFigure): ServedRoundMeasureFigure {
  if ("roundOutcome" in figure) {
    return { measure: figure.measure, roundOutcome: figure.roundOutcome, unit: "count", median: null, p90: null, sampleSize: figure.count, truncated: figure.truncated };
  }
  return { measure: figure.measure, roundOutcome: null, unit: figure.unit, median: figure.median, p90: figure.p90, sampleSize: figure.sampleSize, truncated: figure.truncated };
}

/* Phase 21 (21-11; D-14): the drill-down's `not-rated` is the trend's `notRated` (the register's `none`). */
const TREND_RATING_OF: Readonly<Record<TrendPointRating, TrendRating>> = Object.freeze({ Critical: "Critical", High: "High", Moderate: "Moderate", Low: "Low", "not-rated": "notRated" });
const POINT_RATING_OF: Readonly<Record<TrendRating, TrendPointRating>> = Object.freeze({ Critical: "Critical", High: "High", Moderate: "Moderate", Low: "Low", notRated: "not-rated" });

function servedTrendPointRow(row: TrendPointRecord): ServedTrendPointRecord {
  return {
    riskDocumentId: row.riskDocumentId,
    riskNumber: row.riskNumber,
    riskStatement: row.riskStatement,
    assessmentDocumentId: row.assessmentDocumentId,
    assessmentNumber: row.assessmentNumber,
    ratingThen: POINT_RATING_OF[row.ratingThen],
    ratingNow: POINT_RATING_OF[row.ratingNow],
    ratingNowState: row.withdrawn ? "withdrawn" : row.closed ? "closed" : "open",
    released: row.releasedAt,
  };
}

function servedTrendPointFigure(figure: TrendPointFigure, monthStart: string, rating: TrendPointRating): ServedTrendPointFigure {
  return figure.available ? { monthStart: figure.monthStart, rating, available: true, count: figure.count } : { monthStart, rating, available: false, count: null };
}

/**
 * D-14, D-26: a trend point's month must be a complete month of the period ending with today's month. The current
 * month is the register's live count (its link opens the register), and a month outside the period has no point, so
 * either is the drill-down's 400, read against the same `today` as the records.
 */
function completeTrendMonth(point: string, period: ThroughputPeriod, today: string): string {
  const month = throughputMonths(today, period).find((candidate) => candidate.monthStart === `${point}-01`);
  if (!month || month.partial) throw new ReportRecordsQueryError();
  return month.monthStart;
}

/**
 * Phase 21 (21-14; D-22; G-3; T-21-32): an AI run as served, field by field from 21-06's row, so no other property of the
 * run (its instruction, context summary, proposal or decisions) can reach a response even if the row gained one.
 */
function servedAiRunRow(row: AiRunRow): ServedAiRunRow {
  return {
    runDocumentId: row.runDocumentId,
    operation: row.operation,
    providerName: row.providerName,
    startedAt: row.startedAt,
    completedAt: row.completedAt,
    attempt: row.attempt,
    status: row.status,
    recovery: row.recovery,
    failureCode: row.failureCode,
    failureMessage: row.failureMessage,
    target: { kind: row.target.kind, documentId: row.target.documentId, number: row.target.number, title: row.target.title },
    startedBy: row.startedBy === null ? null : { documentId: row.startedBy.documentId, displayName: row.startedBy.displayName },
  };
}

/**
 * D-22, D-26: the AI runs' window must be 7d, the period, or a month of the period ending with today's month (the
 * current month to date included); any other month has no figure, so it is the drill-down's 400, read against the same
 * `today` as the records.
 */
function aiRunWindow(window: string, period: ThroughputPeriod, today: string): AiRunWindow {
  if (window === "7d" || window === "period") return window;
  if (!throughputMonths(today, period).some((candidate) => candidate.monthStart === `${window}-01`)) throw new ReportRecordsQueryError();
  return window as AiRunWindow;
}

function servedScope(request: ReportRecordsRequest, today: string): ServedReportRecordsScope {
  return {
    asAt: today,
    period: request.period,
    scope: { assessmentType: request.scope.assessmentType ?? null, division: request.scope.division ?? null, businessUnit: request.scope.businessUnit ?? null },
  };
}

/** The page of `rows` the request names, and its pagination: the total is every row, which is the figure's sample. */
function page<T>(rows: readonly T[], request: ReportRecordsRequest): { rows: T[]; pagination: ReportRecordsPagination } {
  const total = rows.length;
  const start = (request.page - 1) * request.pageSize;
  return {
    rows: rows.slice(start, start + request.pageSize),
    pagination: { page: request.page, pageSize: request.pageSize, pageCount: Math.ceil(total / request.pageSize), total },
  };
}

/** The figure and the requested page of its records, read once with the caller's `today`. */
export async function readReportRecords(strapi: unknown, request: ReportRecordsRequest, today: string): Promise<ReportRecords> {
  const input = { today, period: request.period, scope: request.scope };
  switch (request.kind) {
    case "stage-episodes": {
      const repository = createCycleTimesRepository(strapi);
      const { figure, rows } = await repository.stageRecords({ ...input, stage: request.stage });
      const paged = page(rows, request);
      return { kind: request.kind, figure, rows: paged.rows.map(servedEpisode), pagination: paged.pagination, scope: servedScope(request, today) };
    }
    case "round-measure": {
      const repository = createCycleTimesRepository(strapi);
      const { figure, rows } = await repository.roundMeasureRecords({ ...input, measure: request.measure, ...(request.roundOutcome === null ? {} : { roundOutcome: request.roundOutcome }) });
      const served = servedMeasureFigure(figure);
      const paged = page(rows, request);
      return { kind: request.kind, figure: served, rows: paged.rows.map((row) => servedMeasureRow(row, served.unit)), pagination: paged.pagination, scope: servedScope(request, today) };
    }
    case "trend-point": {
      // Phase 21 (21-11; D-14, D-26): 21-06's fold at the month's end, so the list's total is the point.
      const monthStart = completeTrendMonth(request.point, request.period, today);
      const { figure, rows } = await createRiskTrendRepository(strapi).trendPointRecords({ ...input, point: request.point, rating: TREND_RATING_OF[request.rating] });
      const paged = page(rows, request);
      return { kind: request.kind, figure: servedTrendPointFigure(figure, monthStart, request.rating), rows: paged.rows.map(servedTrendPointRow), pagination: paged.pagination, scope: servedScope(request, today) };
    }
    case "ai-runs": {
      // Phase 21 (21-14; D-21, D-22, D-26): 21-06's runs list, paginated in SQL (or, for a proposal outcome, in code over the
      // health read), its figure the count it read, so the list's total is the figure that links to it.
      const window = aiRunWindow(request.window, request.period, today);
      const { figure, rows } = await createAiAssistanceRepository(strapi).aiRunRecords({
        today,
        period: request.period,
        outcome: request.outcome,
        ...(request.operation === null ? {} : { operation: request.operation }),
        ...(request.provider === null ? {} : { provider: request.provider }),
        window,
        page: request.page,
        pageSize: request.pageSize,
      });
      const pagination = { page: request.page, pageSize: request.pageSize, pageCount: Math.ceil(figure.count / request.pageSize), total: figure.count };
      return { kind: request.kind, figure, rows: rows.map(servedAiRunRow), pagination, scope: servedScope(request, today) };
    }
    default: {
      const unreachable: never = request;
      throw new Error(`Unknown report records request: ${JSON.stringify(unreachable)}`);
    }
  }
}
