import type { Database } from "@strapi/database";

import { applyActiveRisk, applyDisclosableParent, applyRiskRequestScope, createStrapiRiskRegisterRepository } from "../../csrm-risk/services/risk-register";
import { parseRiskRegisterQuery } from "../../csrm-risk/services/risk-register-query";
import { TREND_HISTORY_ROW_CAP, TREND_ID_CHUNK, TREND_PERIODS, TREND_RISK_CAP } from "../../../csrm/insights/insight-constants";
import { normaliseRating, throughputMonths, type RatingCounts, type ThroughputMonth } from "../../../csrm/insights/report-math";
import { foldRiskAsAt, foldTrend, TREND_HISTORY_KINDS, type TrendCandidate, type TrendHistoryRow } from "../../../csrm/insights/trend-as-at";
import { addUtcDays, isUtcDate, normalizeDateTime, utcDateToInstant } from "../../../csrm/insights/utc-date";
import type { ReportScope } from "./report-query";

/*
 * Open released Risks by residual rating at the end of each month, and the Risks behind a past point (Phase 21 D-13,
 * D-14, D-25, D-26; 21-RESEARCH R6, Pitfall 5; docs/contract-gaps/phase-21-stage-history.md, "Trend and Heat Map").
 *
 * Read 1 is knex over typed columns only: the active (Phase 16 D-13), released Risks the trend may count, with the
 * register's disclosure predicate and the report scope, bounded by TREND_RISK_CAP (a count first). Read 2 is the Query
 * Engine over their review, closure and reopen history (its `changes` JSON parsed by the Query Engine and read in
 * code, never in SQL), in TREND_ID_CHUNK chunks, bounded by TREND_HISTORY_ROW_CAP. `foldTrend` folds each complete
 * month; the current month's point is the Risk Register's own live count (`createStrapiRiskRegisterRepository().count`
 * over `parseRiskRegisterQuery`'s `state=open&stage=released&residualRating=`), so it equals the register list it opens
 * by construction. Over a cap, or on history that cannot be read, the whole trend is Not available (07 D-03: exact or
 * nothing). A past point's records run the same reads and the same fold, so their total is the point.
 *
 * Portability (R-08-37, D-24): datetime columns compared only with bound `Date`s, the date column `closure_date` with a
 * bound UTC date, counts through `Number()`, an `id` order on every bounded read; no JSON path or operator in SQL.
 * The clock is the caller's `today`.
 */

type Knex = Database["connection"];
type RecordValue = Record<string, unknown>;

const HISTORY_UID = "api::csrm-risk-history-event.csrm-risk-history-event";

/** A trend rating: the register's four, and `notRated` (the register's `none`). */
export const TREND_RATINGS = Object.freeze(["Critical", "High", "Moderate", "Low", "notRated"] as const);
export type TrendRating = (typeof TREND_RATINGS)[number];
const REGISTER_RATING: Readonly<Record<TrendRating, string>> = Object.freeze({ Critical: "Critical", High: "High", Moderate: "Moderate", Low: "Low", notRated: "none" });

export type TrendPeriod = (typeof TREND_PERIODS)[number];
export type TrendMonth = { monthStart: string; partial: boolean; counts: RatingCounts };
export type RiskTrend = { available: true; months: TrendMonth[] } | { available: false };

export type TrendPointRecord = {
  riskDocumentId: string;
  riskNumber: string;
  riskStatement: string;
  assessmentDocumentId: string;
  assessmentNumber: string;
  ratingThen: TrendRating;
  ratingNow: TrendRating;
  released: boolean;
  /** Phase 21 (21-11; 21-UI-SPEC §5.1): the instant the Risk's risk assessment was released (its approval date), ISO. */
  releasedAt: string;
  /** Always false: the trend reads active Risks only (Phase 16 D-13), so no withdrawn Risk is counted or listed (F-W12). */
  withdrawn: boolean;
  /** Whether the Risk is closed now. */
  closed: boolean;
};
export type TrendPointFigure = { available: true; monthStart: string; rating: TrendRating; count: number } | { available: false };

export type RiskTrendInput = { today: string; period: TrendPeriod; scope: ReportScope };

/**
 * Phase 21 (21-11; D-03, D-13; spec RiskTrendReport): the trend as GET /api/v1/reports/risk-trend serves it beside its key and
 * today: the period read, whether the trend is available, and its months (none when it is not), never a partial total.
 */
export type RiskTrendReportFigures = { period: TrendPeriod; available: boolean; months: TrendMonth[] };

export function riskTrendReportFigures(trend: RiskTrend, period: TrendPeriod): RiskTrendReportFigures {
  return trend.available
    ? { period, available: true, months: trend.months.map((month) => ({ monthStart: month.monthStart, partial: month.partial, counts: { ...month.counts } })) }
    : { period, available: false, months: [] };
}

export type RiskTrendRepository = {
  riskTrend: (input: RiskTrendInput) => Promise<RiskTrend>;
  /** The Risks behind one past point (`point` a complete month `YYYY-MM` in the period) and rating, sorted by Risk number. */
  trendPointRecords: (input: RiskTrendInput & { point: string; rating: TrendRating }) => Promise<{ figure: TrendPointFigure; rows: TrendPointRecord[] }>;
};

/** The caps, options so a test can set them low; each defaults to its named constant. */
export type RiskTrendOptions = { riskCap?: number; historyRowCap?: number; idChunk?: number };

export class RiskTrendRepositoryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RiskTrendRepositoryError";
  }
}

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function wholeCount(value: unknown): number {
  const count = typeof value === "number" ? value
    : typeof value === "bigint" ? Number(value)
    : typeof value === "string" && /^\d+$/.test(value) ? Number(value)
    : Number.NaN;
  if (!Number.isSafeInteger(count) || count < 0) throw new RiskTrendRepositoryError("CSRM risk trend data is invalid.");
  return count;
}

function positiveWhole(value: number | undefined, fallback: number): number {
  const chosen = value ?? fallback;
  if (!Number.isSafeInteger(chosen) || chosen < 1) throw new RiskTrendRepositoryError("CSRM risk trend cap is invalid.");
  return chosen;
}

/** A stored `date` column: SQLite and PostgreSQL (Strapi's DATE parser) both read it as text. */
function utcDateOrNull(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const date = typeof value === "string" ? value.slice(0, 10) : "";
  return isUtcDate(date) ? date : "invalid";
}

function ratingOf(value: unknown): TrendRating {
  return normaliseRating(value) ?? "notRated";
}

type Candidate = TrendCandidate & { riskId: number; riskStatement: string; assessmentDocumentId: string; assessmentNumber: string };
type TrendInputs = { available: false } | { available: true; months: ThroughputMonth[]; candidates: Candidate[]; rowsByRisk: Map<string, TrendHistoryRow[]> };

export function createRiskTrendRepository(strapi: unknown, options: RiskTrendOptions = {}): RiskTrendRepository {
  if (!isRecord(strapi) || !isRecord(strapi.db) || typeof strapi.db.connection !== "function" || typeof strapi.db.query !== "function") {
    throw new RiskTrendRepositoryError("CSRM risk trend repository is unavailable.");
  }
  const connection = strapi.db.connection as Knex;
  const database = strapi.db as unknown as { query: (uid: string) => {
    count: (input: RecordValue) => Promise<unknown>;
    findMany: (input: RecordValue) => Promise<RecordValue[]>;
  } };
  // Called on the database, so the query engine keeps its `this`.
  const query = (uid: string) => database.query(uid);
  const riskCap = positiveWhole(options.riskCap, TREND_RISK_CAP);
  const historyRowCap = positiveWhole(options.historyRowCap, TREND_HISTORY_ROW_CAP);
  const idChunk = positiveWhole(options.idChunk, TREND_ID_CHUNK);

  /**
   * Read 1: the active, released Risks of the register's scope whose assessment was released before `asOf`, and that
   * were open at some time in the period (a Risk whose latest closure predates the period was closed throughout it).
   */
  function candidateRisks(asOf: Date, periodStartDate: string, scope: ReportScope) {
    // Phase 16 D-13: a withdrawn Risk is never a trend candidate, so it is in no point and no point's records.
    const risks = applyActiveRisk(connection.queryBuilder().from("csrm_risks as r"));
    applyDisclosableParent(risks);
    risks.join("csrm_risks_assessment_lnk as trend_assessment_link", "trend_assessment_link.csrm_risk_id", "r.id")
      .join("csrm_assessments as a", "a.id", "trend_assessment_link.csrm_assessment_id")
      .where("a.assessment_status", "approved")
      .whereNotNull("a.approval_date")
      .whereExists((approver) => {
        approver.from("csrm_assessments_approved_by_lnk as trend_approver")
          .whereRaw("trend_approver.csrm_assessment_id = a.id")
          .select("trend_approver.id");
      })
      .where("a.approval_date", "<", asOf)
      .where((open) => { open.whereNull("r.closure_date").orWhere("r.closure_date", ">=", periodStartDate); });
    return applyRiskRequestScope(risks, scope);
  }

  async function readInputs(input: RiskTrendInput): Promise<TrendInputs> {
    if (!isUtcDate(input.today)) throw new RiskTrendRepositoryError("CSRM report date is invalid.");
    if (!(TREND_PERIODS as readonly number[]).includes(input.period)) throw new RiskTrendRepositoryError("CSRM report period is invalid.");
    const months = throughputMonths(input.today, input.period);
    const asOf = utcDateToInstant(addUtcDays(input.today, 1));
    const periodStartDate = months[0].monthStart;
    const countRow = await candidateRisks(asOf, periodStartDate, input.scope).countDistinct({ total: "r.id" }).first() as RecordValue | undefined;
    if (wholeCount(countRow?.total ?? 0) > riskCap) return { available: false };
    const rows = await candidateRisks(asOf, periodStartDate, input.scope)
      .select(
        "r.id as risk_id",
        "r.document_id as risk_document_id",
        "r.risk_number as risk_number",
        "r.risk_statement as risk_statement",
        "r.residual_rating as residual_rating",
        "r.closure_date as closure_date",
        "a.approval_date as approval_date",
        "a.document_id as assessment_document_id",
        "a.assessment_number as assessment_number",
      )
      .orderBy("r.id", "asc")
      .limit(riskCap + 1) as RecordValue[];
    if (rows.length > riskCap) return { available: false };
    const candidates: Candidate[] = [];
    for (const row of rows) {
      const closureDate = utcDateOrNull(row.closure_date);
      const approvalDate = normalizeDateTime(row.approval_date);
      if (closureDate === "invalid" || approvalDate === null) return { available: false };
      candidates.push({
        riskId: wholeCount(row.risk_id),
        riskDocumentId: String(row.risk_document_id),
        riskNumber: String(row.risk_number ?? ""),
        riskStatement: String(row.risk_statement ?? ""),
        liveResidualRating: row.residual_rating,
        approvalDate,
        closureDate,
        assessmentDocumentId: String(row.assessment_document_id ?? ""),
        assessmentNumber: String(row.assessment_number ?? ""),
      });
    }
    // Read 2: the candidates' review, closure and reopen rows before asOf, in id chunks, under the history cap.
    const history = query(HISTORY_UID);
    const chunks: number[][] = [];
    for (let index = 0; index < candidates.length; index += idChunk) chunks.push(candidates.slice(index, index + idChunk).map((candidate) => candidate.riskId));
    const where = (ids: number[]) => ({ kind: { $in: [...TREND_HISTORY_KINDS] }, occurredAt: { $lt: asOf }, risk: { id: { $in: ids } } });
    let historyRows = 0;
    for (const ids of chunks) {
      historyRows += wholeCount(await history.count({ where: where(ids) }));
      if (historyRows > historyRowCap) return { available: false };
    }
    const rowsByRisk = new Map<string, TrendHistoryRow[]>();
    for (const ids of chunks) {
      const found = await history.findMany({
        where: where(ids),
        select: ["id", "kind", "occurredAt", "changes"],
        populate: { risk: { select: ["id", "documentId"] } },
        orderBy: [{ occurredAt: "asc" }, { id: "asc" }],
        limit: historyRowCap + 1,
      });
      for (const row of found) {
        const riskDocumentId = isRecord(row.risk) && typeof row.risk.documentId === "string" ? row.risk.documentId : null;
        if (riskDocumentId === null) return { available: false };
        const list = rowsByRisk.get(riskDocumentId) ?? [];
        list.push({ riskDocumentId, kind: String(row.kind), occurredAt: normalizeDateTime(row.occurredAt) ?? new Date(Number.NaN), changes: row.changes });
        rowsByRisk.set(riskDocumentId, list);
      }
    }
    return { available: true, months, candidates, rowsByRisk };
  }

  /** The current month's point: the register's live count for each rating, by the register's own SQL (D-14). */
  async function livePoint(today: string, scope: ReportScope): Promise<RatingCounts> {
    const register = createStrapiRiskRegisterRepository(strapi);
    const scopeQuery = Object.fromEntries(Object.entries(scope).filter(([, value]) => value !== undefined));
    const counts = await Promise.all(TREND_RATINGS.map(async (rating) => {
      const { filters } = parseRiskRegisterQuery({ state: "open", stage: "released", residualRating: REGISTER_RATING[rating], ...scopeQuery });
      return register.count(filters, today);
    }));
    const [Critical, High, Moderate, Low, notRated] = counts;
    return { Critical, High, Moderate, Low, notRated, total: Critical + High + Moderate + Low + notRated };
  }

  return {
    async riskTrend(input) {
      const inputs = await readInputs(input);
      if (!inputs.available) return { available: false };
      const fold = foldTrend(inputs.candidates, inputs.rowsByRisk, inputs.months, input.today);
      if (!fold.available) return { available: false };
      const byMonth = new Map(fold.points.map((point) => [point.monthStart, point.counts]));
      const live = await livePoint(input.today, input.scope);
      return {
        available: true,
        months: inputs.months.map((month) => ({
          monthStart: month.monthStart,
          partial: month.partial,
          counts: month.partial ? live : byMonth.get(month.monthStart) as RatingCounts,
        })),
      };
    },
    async trendPointRecords(input) {
      if (!(TREND_RATINGS as readonly unknown[]).includes(input.rating)) throw new RiskTrendRepositoryError("CSRM risk trend rating is invalid.");
      if (typeof input.point !== "string" || !/^\d{4}-\d{2}$/.test(input.point)) throw new RiskTrendRepositoryError("CSRM risk trend point is invalid.");
      const inputs = await readInputs(input);
      if (!inputs.available) return { figure: { available: false }, rows: [] };
      const month = inputs.months.find((candidate) => candidate.monthStart === `${input.point}-01`);
      // The current, partial month is the register's live count, which the register list opens (D-14).
      if (!month || month.partial) throw new RiskTrendRepositoryError("CSRM risk trend point is invalid.");
      const rows: TrendPointRecord[] = [];
      for (const candidate of inputs.candidates) {
        const asAt = foldRiskAsAt(candidate, inputs.rowsByRisk.get(candidate.riskDocumentId) ?? [], month.end, input.today);
        if (asAt === null) return { figure: { available: false }, rows: [] };
        if (!asAt.counted || asAt.rating !== input.rating) continue;
        rows.push({
          riskDocumentId: candidate.riskDocumentId,
          riskNumber: candidate.riskNumber,
          riskStatement: candidate.riskStatement,
          assessmentDocumentId: candidate.assessmentDocumentId,
          assessmentNumber: candidate.assessmentNumber,
          ratingThen: asAt.rating,
          ratingNow: ratingOf(candidate.liveResidualRating),
          released: true,
          releasedAt: candidate.approvalDate.toISOString(),
          withdrawn: false,
          closed: candidate.closureDate !== null,
        });
      }
      rows.sort((left, right) => (left.riskNumber < right.riskNumber ? -1 : left.riskNumber > right.riskNumber ? 1
        : left.riskDocumentId < right.riskDocumentId ? -1 : left.riskDocumentId > right.riskDocumentId ? 1 : 0));
      return { figure: { available: true, monthStart: month.monthStart, rating: input.rating, count: rows.length }, rows };
    },
  };
}
