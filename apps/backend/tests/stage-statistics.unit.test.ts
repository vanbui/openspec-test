import assert from "node:assert/strict";
import test from "node:test";

import { STAGE_PERCENTILE_MIN_SAMPLE } from "../src/csrm/insights/insight-constants";
import { medianDays } from "../src/csrm/insights/report-math";
import type { ElapsedPair } from "../src/csrm/insights/report-math";
import {
  elapsedDaysSample,
  nearestRank,
  pairEpisodes,
  stageStatistics,
} from "../src/csrm/insights/stage-statistics";

const DAY_MS = 86_400_000;
const base = Date.UTC(2026, 9, 1);
const pair = (days: number): ElapsedPair => ({ from: new Date(base), to: new Date(base + days * DAY_MS) });
const pairs = (values: readonly number[]) => values.map(pair);
const range = (count: number) => Array.from({ length: count }, (_, index) => index + 1);

test("below ten values the 90th percentile is not available, with its sample size (D-09)", () => {
  assert.equal(STAGE_PERCENTILE_MIN_SAMPLE, 10);
  assert.deepEqual(stageStatistics(pairs(range(9)), 5_000), { medianDays: 5, p90Days: null, sampleSize: 9, truncated: false });
  assert.deepEqual(stageStatistics([], 5_000), { medianDays: null, p90Days: null, sampleSize: 0, truncated: false });
});

test("the nearest-rank 90th percentile: the 9th of 10, the 18th of 20, the 63rd of 70", () => {
  assert.deepEqual(stageStatistics(pairs(range(10)), 5_000), { medianDays: 5.5, p90Days: 9, sampleSize: 10, truncated: false });
  assert.deepEqual(stageStatistics(pairs(range(20).reverse()), 5_000), { medianDays: 10.5, p90Days: 18, sampleSize: 20, truncated: false });
  assert.equal(stageStatistics(pairs(range(70)), 5_000).p90Days, 63, "0.9 × 70 is 63.00000000000001 in floating point");
  assert.equal(stageStatistics(pairs(range(11)), 5_000).p90Days, 10, "ceil(9.9) is the 10th");
  assert.equal(nearestRank([1.04, 2, 3], 1, 1), 3);
  assert.equal(nearestRank([1.04, 2.25, 3.96], 0.3, 1), 1, "one decimal");
  assert.equal(nearestRank([1.04, 2.25, 3.96], 0.5, 1), 2.3);
  assert.equal(nearestRank([1, 2, 3], 0.9, 4), null);
  assert.equal(nearestRank([], 0.9, 0), null);
  assert.throws(() => nearestRank([1], 0, 1), RangeError);
  assert.throws(() => nearestRank([1], 1.1, 1), RangeError);
  assert.throws(() => nearestRank([1], 0.9, -1), RangeError);
});

test("over the cap the sample is the newest cap pairs and says it is truncated", () => {
  const cap = 12;
  const statistics = stageStatistics(pairs(range(cap + 1)), cap);
  assert.equal(statistics.truncated, true);
  assert.equal(statistics.sampleSize, cap);
  assert.equal(statistics.medianDays, 6.5, "the first cap pairs, newest first");
  assert.equal(statistics.p90Days, 11);
  assert.throws(() => stageStatistics([], 0), RangeError);
});

test("negative and missing pairs drop out of the one sample", () => {
  const sample = elapsedDaysSample([pair(4), pair(-1), { from: null, to: new Date(base) }, { from: new Date(base), to: null }, { from: new Date(Number.NaN), to: new Date(base) }, pair(0), pair(2.5)], 100);
  assert.deepEqual(sample, { days: [0, 2.5, 4], sampleSize: 3, truncated: false });
  assert.deepEqual(stageStatistics([pair(4), pair(-1), pair(0), pair(2.5)], 100), { medianDays: 2.5, p90Days: null, sampleSize: 3, truncated: false });
});

test("the median and the 90th percentile come from one sample, and medianDays keeps its outputs (D-09, D-11)", () => {
  const cases: Array<[ElapsedPair[], number]> = [
    [pairs([10, 4, 7]), 5],
    [pairs([10, 4, 7, 1]), 5],
    [pairs([1.5]), 5],
    [pairs([10, -2, 4]), 5],
    [[{ from: null, to: new Date(base) }, pair(3)], 5],
    [[], 5],
    [pairs([1, 2, 3, 100]), 3],
    [pairs(range(37).map((value) => (value * 7) % 23 + 0.25)), 30],
  ];
  for (const [input, cap] of cases) {
    const median = medianDays(input, cap);
    const statistics = stageStatistics(input, cap);
    const sample = elapsedDaysSample(input, cap);
    assert.deepEqual({ value: statistics.medianDays, sampleSize: statistics.sampleSize, truncated: statistics.truncated }, median);
    assert.equal(sample.sampleSize, median.sampleSize);
    assert.equal(sample.days.length, sample.sampleSize);
    assert.deepEqual(sample.days, [...sample.days].sort((left, right) => left - right), "sorted ascending");
  }
  assert.deepEqual(medianDays(pairs([10, 4, 7]), 5), { value: 7, sampleSize: 3, truncated: false });
  assert.deepEqual(medianDays(pairs([1, 2, 3, 100]), 3), { value: 2, sampleSize: 3, truncated: true });
  assert.throws(() => medianDays(pairs([1]), 0), RangeError);
  assert.throws(() => elapsedDaysSample([], 1.5), RangeError);
});

test("pairEpisodes pairs each row with the request's next row by sequence", () => {
  const at = (day: number, hours = 0) => new Date(base + day * DAY_MS + hours * 3_600_000);
  const rows = [
    { sequence: 3, stage: "response", enteredAt: at(9), roundDocumentId: "round-1", requestDocumentId: "request-1" },
    { sequence: 1, stage: "intake", enteredAt: at(0), roundDocumentId: null, requestDocumentId: "request-1" },
    { sequence: 2, stage: "questionnaire", enteredAt: at(2, 12), roundDocumentId: null, requestDocumentId: "request-1" },
  ];
  assert.deepEqual(pairEpisodes(rows), [
    { stage: "intake", enteredAt: at(0), leftAt: at(2, 12), durationDays: 2.5, roundDocumentId: null, requestDocumentId: "request-1" },
    { stage: "questionnaire", enteredAt: at(2, 12), leftAt: at(9), durationDays: 6.5, roundDocumentId: null, requestDocumentId: "request-1" },
  ]);
  const withRounds = pairEpisodes([
    { sequence: 1, stage: "response", enteredAt: at(0), roundDocumentId: "round-1", requestDocumentId: "request-2" },
    { sequence: 2, stage: "rework", enteredAt: at(3), roundDocumentId: "round-1", requestDocumentId: "request-2" },
    { sequence: 3, stage: "acceptance", enteredAt: at(4), roundDocumentId: "round-2", requestDocumentId: "request-2" },
    { sequence: 4, stage: "released", enteredAt: at(6), roundDocumentId: "round-2", requestDocumentId: "request-2" },
  ]);
  assert.deepEqual(withRounds.map(({ stage, roundDocumentId, durationDays }) => [stage, roundDocumentId, durationDays]), [
    ["response", "round-1", 3],
    ["rework", "round-1", 1],
    ["acceptance", "round-2", 2],
  ]);
  assert.deepEqual(pairEpisodes([rows[1]]), [], "the last row has no episode");
  assert.deepEqual(pairEpisodes([]), []);
  assert.deepEqual(
    pairEpisodes([
      { sequence: 1, stage: "intake", enteredAt: at(0), roundDocumentId: null, requestDocumentId: "request-3" },
      { sequence: 3, stage: "drafting", enteredAt: at(5), roundDocumentId: null, requestDocumentId: "request-3" },
    ]),
    [],
    "a gap in the sequence pairs nothing, as the sequence + 1 self-join does",
  );
  const episodes = pairEpisodes(rows);
  const statistics = stageStatistics(episodes.map(({ enteredAt, leftAt }) => ({ from: enteredAt, to: leftAt })), 10);
  assert.deepEqual(statistics, { medianDays: 4.5, p90Days: null, sampleSize: 2, truncated: false });
});
