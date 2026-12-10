/*
 * Centre time for the timetable (lms-phase-19-timetable-attendance; P19-08): calendar days and wall-clock times in
 * Australia/Sydney, converted to and from instants without a time-zone library, so a daylight-saving change never
 * moves a 9 am class.
 */
export const CENTRE_TIME_ZONE = "Australia/Sydney";
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const parts = new Intl.DateTimeFormat("en-CA", {
  timeZone: CENTRE_TIME_ZONE, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
});

/** The centre wall-clock reading of an instant. */
function wall(at: number): { year: number; month: number; day: number; hour: number; minute: number; second: number } {
  const read = Object.fromEntries(parts.formatToParts(new Date(at)).filter(part => part.type !== "literal").map(part => [part.type, Number(part.value)]));
  return { year: read.year, month: read.month, day: read.day, hour: read.hour, minute: read.minute, second: read.second };
}
/** Minutes the centre is ahead of UTC at an instant. */
function offset(at: number): number {
  const w = wall(at);
  return Math.round((Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second) - Math.floor(at / 1000) * 1000) / 60000);
}

export function isCalendarDay(day: string): boolean {
  const match = DAY.exec(day);
  if (!match) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.toISOString().slice(0, 10) === day;
}

/** Sydney wall time: choose the earlier instant in an overlap; move a skipped time forward by the gap. */
export function centreInstant(day: string, hour = 0, minute = 0): Date {
  const match = DAY.exec(day);
  if (!match || !isCalendarDay(day)) throw new RangeError("Invalid calendar day");
  const naive = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), hour, minute);
  // Inspect both sides of a transition. Iterating offsets alone oscillates in a spring gap.
  const candidates = [...new Set([offset(naive - 86400000), offset(naive + 86400000)])]
    .map(minutes => naive - minutes * 60000).sort((a, b) => a - b);
  const exact = candidates.find(at => {
    const w = wall(at);
    return Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute) === naive;
  });
  return new Date(exact ?? candidates[candidates.length - 1]);
}

/** The centre calendar day of an instant, as YYYY-MM-DD. */
export function centreDay(at: Date): string {
  const w = wall(at.getTime());
  return `${String(w.year).padStart(4, "0")}-${String(w.month).padStart(2, "0")}-${String(w.day).padStart(2, "0")}`;
}

export function addDays(day: string, days: number): string {
  const match = DAY.exec(day);
  if (!match) throw new RangeError("Invalid calendar day");
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days)).toISOString().slice(0, 10);
}

/** Whole days from one calendar day to another. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}

/** ISO weekday of a calendar day: Monday 1 to Sunday 7. */
export function isoWeekday(day: string): number {
  return ((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
}
