import assert from "node:assert/strict";
import test from "node:test";

import {
  AGEING_BANDS,
  AGEING_BAND_BOUNDS,
  AI_FAILED_WINDOW_DAYS,
  AI_FIELD_SAMPLE_CAP,
  AI_HEALTH_RUN_CAP,
  REPORT_RECORDS_DEFAULT_PAGE_SIZE,
  REPORT_RECORDS_PAGE_SIZES,
  REPORT_TOP_N,
  SLOWEST_ITEMS_LIMIT,
  STAGE_PERCENTILE_MIN_SAMPLE,
  TREND_DEFAULT_PERIOD,
  TREND_HISTORY_ROW_CAP,
  TREND_ID_CHUNK,
  TREND_PERIODS,
  TREND_RISK_CAP,
  WORKING_WEEKDAYS,
} from "../src/csrm/insights/insight-constants";
import { addUtcDays, utcDateToInstant } from "../src/csrm/insights/utc-date";
import {
  ageBandCutoffs,
  ageBandOf,
  calendarDaysSince,
  workingDayCutoff,
  workingDaysBetween,
} from "../src/csrm/insights/working-days";

/* Monday 2 November 2026 to Sunday 8 November 2026: each weekday as today. */
const WEEK = ["2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07", "2026-11-08"];

const weekday = (date: string) => utcDateToInstant(date).getUTCDay();

/** The direct count: every date after the entry date up to today, one at a time. */
function directCount(entered: string, today: string, week: readonly number[] = [1, 2, 3, 4, 5]): number {
  let count = 0;
  for (let date = addUtcDays(entered, 1); date <= today; date = addUtcDays(date, 1)) if (week.includes(weekday(date))) count += 1;
  return count;
}

test("Phase 21's constants are one configuration point (D-12)", () => {
  assert.deepEqual([...AGEING_BAND_BOUNDS], [2, 5, 10]);
  assert.deepEqual([...AGEING_BANDS], ["0-2", "3-5", "6-10", "over-10", "not-recorded"]);
  assert.deepEqual([...WORKING_WEEKDAYS], [1, 2, 3, 4, 5]);
  assert.deepEqual([...TREND_PERIODS], [6, 12]);
  assert.deepEqual([...REPORT_RECORDS_PAGE_SIZES], [5, 10, 25, 50]);
  for (const list of [AGEING_BAND_BOUNDS, AGEING_BANDS, WORKING_WEEKDAYS, TREND_PERIODS, REPORT_RECORDS_PAGE_SIZES]) assert.ok(Object.isFrozen(list));
  assert.equal(STAGE_PERCENTILE_MIN_SAMPLE, 10);
  assert.equal(SLOWEST_ITEMS_LIMIT, 5);
  assert.equal(REPORT_TOP_N, 10);
  assert.equal(TREND_DEFAULT_PERIOD, 12);
  assert.ok((TREND_PERIODS as readonly number[]).includes(TREND_DEFAULT_PERIOD));
  assert.equal(TREND_RISK_CAP, 5_000);
  assert.equal(TREND_HISTORY_ROW_CAP, 25_000);
  assert.equal(TREND_ID_CHUNK, 1_000);
  assert.equal(AI_FAILED_WINDOW_DAYS, 7);
  assert.equal(AI_HEALTH_RUN_CAP, 5_000);
  assert.equal(AI_FIELD_SAMPLE_CAP, 1_000);
  assert.equal(REPORT_RECORDS_DEFAULT_PAGE_SIZE, 25);
  assert.ok((REPORT_RECORDS_PAGE_SIZES as readonly number[]).includes(REPORT_RECORDS_DEFAULT_PAGE_SIZE));
});

test("the working days equal a direct count for every entry date over six weeks, each weekday as today (Pitfall 7)", () => {
  assert.deepEqual(WEEK.map(weekday), [1, 2, 3, 4, 5, 6, 0]);
  for (const today of WEEK) {
    for (let back = 0; back <= 42; back += 1) {
      const entered = addUtcDays(today, -back);
      assert.equal(workingDaysBetween(entered, today), directCount(entered, today), `${entered} to ${today}`);
    }
  }
});

test("the band of every entry date equals its place among the cut-offs (the cut-off property)", () => {
  for (const today of WEEK) {
    const { c2, c5, c10 } = ageBandCutoffs(today);
    assert.ok(c10 < c5 && c5 < c2 && c2 <= today, `${today}: ${c10} < ${c5} < ${c2}`);
    for (let back = 0; back <= 42; back += 1) {
      const entered = addUtcDays(today, -back);
      const byCutoff = entered >= c2 ? "0-2" : entered >= c5 ? "3-5" : entered >= c10 ? "6-10" : "over-10";
      assert.equal(ageBandOf(workingDaysBetween(entered, today)), byCutoff, `${entered} to ${today}`);
    }
    for (const k of [0, 1, 2, 5, 10]) {
      const cutoff = workingDayCutoff(today, k);
      assert.ok(workingDaysBetween(cutoff, today) <= k, `${today} k=${k}: the cut-off is in`);
      assert.ok(workingDaysBetween(addUtcDays(cutoff, -1), today) > k, `${today} k=${k}: the day before is out`);
    }
  }
});

test("entering today is 0, and Friday, Saturday and Sunday entries read 1 on Monday", () => {
  for (const today of WEEK) assert.equal(workingDaysBetween(today, today), 0, today);
  const monday = "2026-11-09";
  assert.equal(workingDaysBetween("2026-11-06", monday), 1, "Friday");
  assert.equal(workingDaysBetween("2026-11-07", monday), 1, "Saturday");
  assert.equal(workingDaysBetween("2026-11-08", monday), 1, "Sunday");
  assert.equal(workingDaysBetween("2026-11-05", monday), 2, "Thursday");
  assert.equal(workingDaysBetween("2026-11-07", "2026-11-08"), 0, "Saturday to Sunday");
  assert.equal(workingDayCutoff(monday, 0), monday);
  assert.equal(workingDayCutoff(monday, 1), "2026-11-06");
  assert.equal(workingDaysBetween("2026-11-10", monday), 0, "an entry after today counts nothing");
});

test("the working week is configurable and validated", () => {
  const sixDays = [1, 2, 3, 4, 5, 6] as const;
  for (let back = 0; back <= 21; back += 1) {
    const entered = addUtcDays("2026-11-09", -back);
    assert.equal(workingDaysBetween(entered, "2026-11-09", sixDays), directCount(entered, "2026-11-09", sixDays), entered);
  }
  assert.equal(workingDayCutoff("2026-11-09", 1, sixDays), "2026-11-07");
  assert.throws(() => workingDaysBetween("2026-11-02", "2026-11-09", []), RangeError);
  assert.throws(() => workingDaysBetween("2026-11-02", "2026-11-09", [7]), RangeError);
  assert.throws(() => workingDayCutoff("2026-11-09", 1, []), RangeError);
  assert.throws(() => workingDayCutoff("2026-11-09", -1), RangeError);
  assert.throws(() => workingDayCutoff("2026-11-09", 1.5), RangeError);
  assert.throws(() => workingDaysBetween("2026-11-31", "2026-12-01"), RangeError);
});

test("the ageing bands and the calendar days (D-12, D-17)", () => {
  const bands: Array<[number | null, string]> = [[0, "0-2"], [2, "0-2"], [3, "3-5"], [5, "3-5"], [6, "6-10"], [10, "6-10"], [11, "over-10"], [400, "over-10"], [null, "not-recorded"]];
  for (const [days, band] of bands) assert.equal(ageBandOf(days), band, String(days));
  assert.throws(() => ageBandOf(-1), RangeError);
  assert.throws(() => ageBandOf(1.5), RangeError);
  assert.equal(calendarDaysSince("2026-11-01", "2026-11-04"), 3);
  assert.equal(calendarDaysSince("2026-11-04", "2026-11-04"), 0);
  assert.equal(calendarDaysSince("2026-02-27", "2026-03-02"), 3, "across the month end");
  assert.equal(calendarDaysSince("2026-11-05", "2026-11-04"), 0, "an entry after today is 0");
  assert.throws(() => calendarDaysSince("2026-11-01T00:00:00Z", "2026-11-04"), RangeError);
});
