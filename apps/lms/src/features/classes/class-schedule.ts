import { CENTRE_TIME_ZONE } from '@/lib/format';

/**
 * classDayTime is authored free text ("Saturday 9:00–10:00 am", "Monday afternoon"). Only a leading English weekday is
 * read; the rest is shown as written and never interpreted (P18-12). Phase 19 replaces this with dated sessions.
 */
const names = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // Monday = 0
export const weekdayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

export function parseWeekday(text: string | undefined): Weekday | undefined {
  const match = text?.trim().match(/^([A-Za-z]+)(?=$|[\s,.:;–—-])/);
  if (!match) return undefined;
  const word = match[1].toLowerCase();
  const index = names.findIndex(name => word === name || (word.length === 3 && name.startsWith(word)));
  return index < 0 ? undefined : index as Weekday;
}

const centreDay = new Intl.DateTimeFormat('en-CA', { timeZone: CENTRE_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
/** The centre calendar day of an instant as YYYY-MM-DD. */
export function centreDate(at: Date): string { return centreDay.format(at); }
/** Monday-based weekday of a YYYY-MM-DD calendar day. */
export function weekdayOf(day: string): Weekday {
  return ((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7) as Weekday;
}
export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
const dayOfValue = (value: string | undefined) => {
  if (!value) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const at = new Date(value);
  return Number.isFinite(at.getTime()) ? centreDate(at) : undefined;
};

export type ClassDates = { startDate?: string; endDate?: string; periodEndDate?: string };
/** Past when the term (or, without one, the class) ended before today in centre time. No dates means current (P18-13). */
export function isPastTerm(dates: ClassDates, now: Date): boolean {
  const end = dayOfValue(dates.periodEndDate) ?? dayOfValue(dates.endDate);
  return end !== undefined && end < centreDate(now);
}

/** The next day on or after today, in centre time, that falls on the weekday and inside the class's own dates. */
export function nextOccurrence(weekday: Weekday, dates: ClassDates, now: Date): string | undefined {
  const today = centreDate(now);
  const start = dayOfValue(dates.startDate);
  const end = dayOfValue(dates.endDate) ?? dayOfValue(dates.periodEndDate);
  let day = start && start > today ? start : today;
  day = addDays(day, (weekday - weekdayOf(day) + 7) % 7);
  return end !== undefined && day > end ? undefined : day;
}

const longDate = new Intl.DateTimeFormat('en-AU', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
/** "Today", "Tomorrow" or "Saturday 6 December" for a centre calendar day. */
export function occurrenceText(day: string, now: Date): string {
  const today = centreDate(now);
  if (day === today) return 'Today';
  if (day === addDays(today, 1)) return 'Tomorrow';
  return longDate.format(new Date(`${day}T00:00:00Z`));
}
