/*
 * Working days in a stage and the ageing bands (Phase 21 D-12, D-17; 21-RESEARCH R7, Pitfall 7).
 *
 * A request's working days in its stage count the UTC dates `d` with `enteredDate < d <= today` whose weekday is in
 * the working week, so entering today is 0 and a Friday, Saturday or Sunday entry reads 1 on the following Monday. The
 * count never rises as the entry date moves later, so each band is an interval of entry dates: `workingDayCutoff`
 * gives the earliest entry date of each band, which the queue binds against `entered_at` as a `Date` (no date
 * arithmetic in SQL; R-08-37). The bands and the working week live in `insight-constants.ts` (D-12).
 *
 * Every rule takes `today` explicitly (07 D-02) and reads no clock. The module is pure.
 */
import { AGEING_BANDS, AGEING_BAND_BOUNDS, WORKING_WEEKDAYS } from "./insight-constants";
import { addUtcDays, daysBetween, utcDateToInstant } from "./utc-date";

export type AgeBand = (typeof AGEING_BANDS)[number];
/** The earliest entry date (a UTC date) of the `0-2`, `3-5` and `6-10` bands; earlier entries are `over-10`. */
export type AgeBandCutoffs = { c2: string; c5: string; c10: string };

const DAYS_PER_WEEK = 7;

function workingWeek(week: readonly number[]): ReadonlySet<number> {
  const days = new Set<number>();
  for (const day of week) {
    if (!Number.isInteger(day) || day < 0 || day > 6) throw new RangeError("A working weekday must be 0 (Sunday) to 6 (Saturday).");
    days.add(day);
  }
  if (days.size === 0) throw new RangeError("The working week needs one working day or more.");
  return days;
}

function weekdayOf(date: string): number {
  return utcDateToInstant(date).getUTCDay();
}

/** The working days from `enteredDate` (exclusive) to `today` (inclusive); 0 when the entry is today or later. */
export function workingDaysBetween(enteredDate: string, today: string, week: readonly number[] = WORKING_WEEKDAYS): number {
  const days = workingWeek(week);
  const span = daysBetween(enteredDate, today);
  if (span <= 0) return 0;
  // Any seven consecutive dates hold each weekday once; the remainder is the latest dates, ending today.
  let count = Math.floor(span / DAYS_PER_WEEK) * days.size;
  for (let back = 0; back < span % DAYS_PER_WEEK; back += 1) if (days.has(weekdayOf(addUtcDays(today, -back)))) count += 1;
  return count;
}

/** The earliest entry date whose working days to `today` are at most `k` (21-RESEARCH "Code Examples"). */
export function workingDayCutoff(today: string, k: number, week: readonly number[] = WORKING_WEEKDAYS): string {
  if (!Number.isSafeInteger(k) || k < 0) throw new RangeError("k must be a whole number of working days, zero or more.");
  const days = workingWeek(week);
  let date = today;
  let count = 0;
  for (;;) {
    // Moving the entry back across `date` adds `date` to the count when it is a working day.
    const next = count + (days.has(weekdayOf(date)) ? 1 : 0);
    if (next > k) return date;
    date = addUtcDays(date, -1);
    count = next;
  }
}

/** The cut-offs of the bands `[2, 5, 10]` for `today`. */
export function ageBandCutoffs(today: string): AgeBandCutoffs {
  const [low, middle, high] = AGEING_BAND_BOUNDS;
  return { c2: workingDayCutoff(today, low), c5: workingDayCutoff(today, middle), c10: workingDayCutoff(today, high) };
}

/** The band of a working-day count; null (no stage recorded) is `not-recorded`. */
export function ageBandOf(workingDays: number | null): AgeBand {
  if (workingDays === null) return "not-recorded";
  if (!Number.isSafeInteger(workingDays) || workingDays < 0) throw new RangeError("workingDays must be a whole number, zero or more.");
  const [low, middle, high] = AGEING_BAND_BOUNDS;
  if (workingDays <= low) return "0-2";
  if (workingDays <= middle) return "3-5";
  if (workingDays <= high) return "6-10";
  return "over-10";
}

/** Whole UTC days since the entry date (D-17: the Requestor's count); 0 when the entry is today or later. */
export function calendarDaysSince(enteredDate: string, today: string): number {
  return Math.max(0, daysBetween(enteredDate, today));
}
