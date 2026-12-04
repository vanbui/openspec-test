/*
 * Stage episodes and the two statistics over one sample (Phase 21 D-09 to D-11; 21-RESEARCH R8).
 *
 * An episode runs from a request's stage row to its next row by `sequence`, as the `sequence + 1` self-join reads it;
 * `released` has no episode. A stage's sample is its episodes' elapsed days, newest first under a cap. The median keeps
 * `medianDays`'s definition and one-decimal rounding, and the 90th percentile is the nearest-rank value, served only
 * from `STAGE_PERCENTILE_MIN_SAMPLE` values. Both are computed from the one `elapsedDaysSample`, which `medianDays`
 * reads too, so the two can never use different samples.
 *
 * No percentile, date arithmetic or JSON reaches SQL (R-08-37). The module is pure.
 */
import { isRequestStage } from "../stage-history/stage-derivation";
import type { RequestStage } from "../stage-history/stage-derivation";
import { STAGE_PERCENTILE_MIN_SAMPLE } from "./insight-constants";
import type { ElapsedPair } from "./report-math";

const DAY_MS = 86_400_000;

/** The sample: elapsed days sorted ascending, how many there are, and whether the pairs were capped. */
export type ElapsedDaysSample = { days: number[]; sampleSize: number; truncated: boolean };
export type StageStatistics = { medianDays: number | null; p90Days: number | null; sampleSize: number; truncated: boolean };

/** One stage row of a request, as the recorder wrote it. */
export type StageHistoryRow = {
  sequence: number;
  stage: string;
  enteredAt: Date;
  roundDocumentId: string | null;
  requestDocumentId: string;
};
export type StageEpisode = {
  stage: RequestStage;
  enteredAt: Date;
  leftAt: Date;
  durationDays: number;
  roundDocumentId: string | null;
  requestDocumentId: string;
};

function isValidDate(value: Date | null): value is Date {
  return value instanceof Date && !Number.isNaN(value.getTime());
}

const oneDecimal = (value: number) => Math.round(value * 10) / 10;

/**
 * The elapsed days of at most `cap` pairs, sorted ascending. Pairs arrive newest first; when there are more than
 * `cap`, only the first `cap` are read and the sample says it is truncated. A pair with a missing date or a negative
 * gap is dropped.
 */
export function elapsedDaysSample(pairs: readonly ElapsedPair[], cap: number): ElapsedDaysSample {
  if (!Number.isSafeInteger(cap) || cap < 1) throw new RangeError("cap must be a whole number, one or more.");
  const truncated = pairs.length > cap;
  const days = pairs.slice(0, cap)
    .flatMap(({ from, to }) => {
      if (!isValidDate(from) || !isValidDate(to)) return [];
      const elapsed = (to.getTime() - from.getTime()) / DAY_MS;
      return elapsed >= 0 ? [elapsed] : [];
    })
    .sort((left, right) => left - right);
  return { days, sampleSize: days.length, truncated };
}

/** The median of an ascending sample to one decimal, or null when it is empty. */
export function sampleMedian(sorted: readonly number[]): number | null {
  if (sorted.length === 0) return null;
  const middle = Math.floor(sorted.length / 2);
  return oneDecimal(sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2);
}

/**
 * The nearest-rank `p` quantile of an ascending sample to one decimal: `sorted[ceil(p * n) - 1]`, or null below
 * `minimum` values. The rank is read at nine decimals, so 0.9 × 70 is rank 63, not 64.
 */
export function nearestRank(sorted: readonly number[], p: number, minimum: number): number | null {
  if (!(p > 0 && p <= 1)) throw new RangeError("p must be above 0 and at most 1.");
  if (!Number.isSafeInteger(minimum) || minimum < 0) throw new RangeError("minimum must be a whole number, zero or more.");
  const n = sorted.length;
  if (n === 0 || n < minimum) return null;
  const rank = Math.min(n, Math.max(1, Math.ceil(Number((p * n).toFixed(9)))));
  return oneDecimal(sorted[rank - 1]);
}

/** The median and the nearest-rank 90th percentile of one sample (D-09). */
export function stageStatistics(pairs: readonly ElapsedPair[], cap: number): StageStatistics {
  const { days, sampleSize, truncated } = elapsedDaysSample(pairs, cap);
  return { medianDays: sampleMedian(days), p90Days: nearestRank(days, 0.9, STAGE_PERCENTILE_MIN_SAMPLE), sampleSize, truncated };
}

/**
 * One request's episodes from its rows: each row paired with the row whose `sequence` is one higher, its round the
 * first row's. The last row, a `released` row, a row outside the vocabulary and an invalid instant have no episode.
 */
export function pairEpisodes(rows: readonly StageHistoryRow[]): StageEpisode[] {
  const ordered = [...rows].sort((left, right) => left.sequence - right.sequence);
  const episodes: StageEpisode[] = [];
  for (let index = 0; index + 1 < ordered.length; index += 1) {
    const row = ordered[index];
    const next = ordered[index + 1];
    if (next.sequence !== row.sequence + 1) continue;
    if (!isRequestStage(row.stage) || row.stage === "released") continue;
    if (!isValidDate(row.enteredAt) || !isValidDate(next.enteredAt)) continue;
    episodes.push({
      stage: row.stage,
      enteredAt: row.enteredAt,
      leftAt: next.enteredAt,
      durationDays: (next.enteredAt.getTime() - row.enteredAt.getTime()) / DAY_MS,
      roundDocumentId: row.roundDocumentId,
      requestDocumentId: row.requestDocumentId,
    });
  }
  return episodes;
}
