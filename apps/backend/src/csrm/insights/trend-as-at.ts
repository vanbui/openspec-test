/*
 * Open released risks by residual rating as at an instant (Phase 21 D-13; 21-RESEARCH R6).
 *
 * The trend's point for a month is "as at" the first instant of the next month, exclusive: an event counts when its
 * time is before it. For one risk and one instant:
 * - it is released when its assessment's `approvalDate` is before the instant (the read keeps released, not withdrawn
 *   risks only: withdrawal is pre-release, 16 D-14, 20 D-15);
 * - it is closed when its latest `risk-closed` or `risk-reopened` row before the instant is a closure. With no such row
 *   before the instant but a first later `risk-reopened` row, it was closed from that row's `closureDate` `from` day
 *   (closed when the change has none). With no closure row at all, a `closureDate` counts from its UTC day, clamped to
 *   today, so the fold at now equals the register's live `closure_date IS NULL`;
 * - its rating is the `to` of its latest `residual-reviewed` row before the instant that changed `residualRating`,
 *   else the `from` of its first later such row, else its live rating; a rating off the ladder is `notRated`.
 *
 * A malformed change envelope on a row the fold reads, an invalid instant on such a row, an invalid `approvalDate` or
 * a `closureDate` that is not a UTC date makes the fold unable to say (null), and the whole trend Not available
 * (16 D-18's fail-safe posture; 07 D-03: exact or nothing). Only complete months are folded: the current partial
 * month is the register's live count, which the caller sets.
 *
 * No JSON or date logic reaches SQL (R-08-37). The module is pure.
 */
import { parseRiskHistoryChanges } from "../risk-history-changes";
import type { HistoryValue } from "../risk-history-changes";
import { normaliseRating } from "./report-math";
import type { RatingCounts, RiskRating, ThroughputMonth } from "./report-math";
import { isUtcDate, utcDateToInstant } from "./utc-date";

/** A released, not withdrawn risk the trend may count (read 1's typed columns). */
export type TrendCandidate = {
  riskDocumentId: string;
  riskNumber: string;
  liveResidualRating: unknown;
  approvalDate: Date;
  closureDate: string | null;
};
/** One history row of a candidate (read 2, the Query Engine, which parses `changes`). */
export type TrendHistoryRow = { riskDocumentId: string; kind: string; occurredAt: Date; changes: unknown };

export type RiskAsAt = { counted: false } | { counted: true; rating: RiskRating | "notRated" };
export type TrendPoint = { monthStart: string; counts: RatingCounts };
export type TrendFold = { available: true; points: TrendPoint[] } | { available: false };

/** The history kinds the fold reads (Phase 20 D-19); every other row is ignored. */
export const TREND_HISTORY_KINDS = Object.freeze(["residual-reviewed", "risk-closed", "risk-reopened"] as const);
const TREND_KIND_SET: ReadonlySet<string> = new Set(TREND_HISTORY_KINDS);

type ClosureEvent = { at: number; closed: boolean; closedFrom: number | null };
type ReviewEvent = { at: number; from: HistoryValue; to: HistoryValue };
type PreparedRisk = {
  approvedAt: number;
  closureDate: string | null;
  liveResidualRating: unknown;
  closures: ClosureEvent[];
  reviews: ReviewEvent[];
};

function validTime(value: unknown): number | null {
  return value instanceof Date && !Number.isNaN(value.getTime()) ? value.getTime() : null;
}

/* The candidate's rows read once, oldest first (ties keep the read's order), or null when one cannot be read. */
function prepareRisk(candidate: TrendCandidate, rows: readonly TrendHistoryRow[]): PreparedRisk | null {
  const approvedAt = validTime(candidate.approvalDate);
  if (approvedAt === null) return null;
  if (candidate.closureDate !== null && !isUtcDate(candidate.closureDate)) return null;
  const closures: ClosureEvent[] = [];
  const reviews: ReviewEvent[] = [];
  const read = rows.filter((row) => row.riskDocumentId === candidate.riskDocumentId && TREND_KIND_SET.has(row.kind));
  const ordered = read.map((row) => ({ row, at: validTime(row.occurredAt) }));
  if (ordered.some(({ at }) => at === null)) return null;
  ordered.sort((left, right) => (left.at as number) - (right.at as number));
  for (const { row, at } of ordered) {
    const changes = parseRiskHistoryChanges(row.changes);
    if (changes === null) return null;
    const time = at as number;
    if (row.kind === "residual-reviewed") {
      const rating = changes.fields.find((change) => change.field === "residualRating");
      // A review that left the rating as it was may carry no residualRating change (20 D-14): skipped.
      if (rating) reviews.push({ at: time, from: rating.from, to: rating.to });
      continue;
    }
    let closedFrom: number | null = null;
    if (row.kind === "risk-reopened") {
      const closure = changes.fields.find((change) => change.field === "closureDate");
      if (closure && typeof closure.from === "string") {
        if (!isUtcDate(closure.from)) return null;
        closedFrom = utcDateToInstant(closure.from).getTime();
      }
    }
    closures.push({ at: time, closed: row.kind === "risk-closed", closedFrom });
  }
  return { approvedAt, closureDate: candidate.closureDate, liveResidualRating: candidate.liveResidualRating, closures, reviews };
}

function closedAt(risk: PreparedRisk, instant: number, today: string): boolean {
  let latestBefore: ClosureEvent | undefined;
  let firstLater: ClosureEvent | undefined;
  for (const event of risk.closures) {
    if (event.at < instant) latestBefore = event;
    else if (firstLater === undefined) firstLater = event;
  }
  if (latestBefore) {
    if (latestBefore.closed) return true;
    /*
     * Phase 21 code review LW-03: a closure written without a row after the latest reopen (a legacy or import path)
     * still closes the risk from its UTC day (from today when later), as the live register reads it. Only when no row
     * follows the reopen, so a recorded closure is always read from its own row.
     */
    if (firstLater === undefined && risk.closureDate !== null) {
      const closedOn = utcDateToInstant(risk.closureDate < today ? risk.closureDate : today).getTime();
      const reopenedOn = utcDateToInstant(new Date(latestBefore.at).toISOString().slice(0, 10)).getTime();
      return closedOn >= reopenedOn && closedOn < instant;
    }
    return false;
  }
  if (firstLater) {
    if (firstLater.closed) return false;
    // A reopening proves a closure before it, from the day it recorded (or, with none, at least since the instant).
    return firstLater.closedFrom === null || firstLater.closedFrom < instant;
  }
  if (risk.closureDate === null) return false;
  const from = risk.closureDate < today ? risk.closureDate : today;
  return utcDateToInstant(from).getTime() < instant;
}

function ratingAt(risk: PreparedRisk, instant: number): RiskRating | "notRated" {
  let latestBefore: ReviewEvent | undefined;
  let firstLater: ReviewEvent | undefined;
  for (const event of risk.reviews) {
    if (event.at < instant) latestBefore = event;
    else if (firstLater === undefined) firstLater = event;
  }
  const value = latestBefore ? latestBefore.to : firstLater ? firstLater.from : risk.liveResidualRating;
  return normaliseRating(value) ?? "notRated";
}

function foldPrepared(risk: PreparedRisk, instant: number, today: string): RiskAsAt {
  if (!(risk.approvedAt < instant)) return { counted: false };
  if (closedAt(risk, instant, today)) return { counted: false };
  return { counted: true, rating: ratingAt(risk, instant) };
}

function requireInstant(instant: Date): number {
  const time = validTime(instant);
  if (time === null) throw new RangeError("instant must be a valid Date.");
  return time;
}

function requireToday(today: string): void {
  if (!isUtcDate(today)) throw new RangeError("today must be a YYYY-MM-DD UTC calendar date.");
}

/** Whether one risk counts as at `instant`, and at which rating; null when its history cannot be read. */
export function foldRiskAsAt(candidate: TrendCandidate, rows: readonly TrendHistoryRow[], instant: Date, today: string): RiskAsAt | null {
  const time = requireInstant(instant);
  requireToday(today);
  const risk = prepareRisk(candidate, rows);
  return risk === null ? null : foldPrepared(risk, time, today);
}

/**
 * The counts by rating at the end of each complete month, oldest first as `months` lists them; Not available when
 * any candidate's history cannot be read. A partial month is skipped: its point is the register's live count.
 */
export function foldTrend(
  candidates: readonly TrendCandidate[],
  rowsByRisk: ReadonlyMap<string, readonly TrendHistoryRow[]>,
  months: readonly ThroughputMonth[],
  today: string,
): TrendFold {
  requireToday(today);
  const complete = months.filter((month) => !month.partial);
  const instants = complete.map((month) => requireInstant(month.end));
  const risks: PreparedRisk[] = [];
  for (const candidate of candidates) {
    const risk = prepareRisk(candidate, rowsByRisk.get(candidate.riskDocumentId) ?? []);
    if (risk === null) return { available: false };
    risks.push(risk);
  }
  const points = complete.map((month, index) => {
    const counts: RatingCounts = { Critical: 0, High: 0, Moderate: 0, Low: 0, notRated: 0, total: 0 };
    for (const risk of risks) {
      const asAt = foldPrepared(risk, instants[index], today);
      if (!asAt.counted) continue;
      counts[asAt.rating] += 1;
      counts.total += 1;
    }
    return { monthStart: month.monthStart, counts };
  });
  return { available: true, points };
}
