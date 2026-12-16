import { addDays, fmtLong, keyToIso, TODAY, TODAY_KEY, weekStart } from '@/lib/format';
import type { Session } from '@/lib/types';

/*
  Week and roll-window helpers for the timetable, the roll and the child
  timetable. Weeks are keyed by their Monday (YYYY-MM-DD, centre time).
*/

export const THIS_WEEK = weekStart(TODAY_KEY);

/** A `?week=` value as a Monday key: any real date snaps to its Monday, anything else is this week */
export function parseWeek(raw: string | null | undefined): string {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return THIS_WEEK;
  const d = new Date(`${raw}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== raw) return THIS_WEEK;
  return weekStart(raw);
}

export const weekDays = (monday: string) => Array.from({ length: 7 }, (_, i) => addDays(monday, i));

const dayMonth = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'long', timeZone: 'Australia/Sydney' });

/** "30 November – 6 December 2026", with both years when the week crosses one */
export function fmtWeekRange(monday: string) {
  const sunday = addDays(monday, 6);
  if (monday.slice(0, 4) === sunday.slice(0, 4)) {
    return `${dayMonth.format(new Date(keyToIso(monday)))} – ${fmtLong(keyToIso(sunday))}`;
  }
  return `${fmtLong(keyToIso(monday))} – ${fmtLong(keyToIso(sunday))}`;
}

/** Weeks between this week and another Monday: 0 this week, -1 last week */
export function weeksFromNow(monday: string) {
  return Math.round((Date.parse(`${monday}T00:00:00Z`) - Date.parse(`${THIS_WEEK}T00:00:00Z`)) / (7 * 86400000));
}

export function weekLabel(monday: string) {
  const n = weeksFromNow(monday);
  if (n === 0) return 'This week';
  if (n === -1) return 'Last week';
  if (n === 1) return 'Next week';
  return n < 0 ? `${-n} weeks ago` : `In ${n} weeks`;
}

export type RollPhase = 'cancelled' | 'before' | 'open' | 'after';

/** The roll opens 30 minutes before the start and closes 14 days after the end */
export function rollWindow(s: Session): { opens: string; closes: string; phase: RollPhase } {
  const opens = new Date(Date.parse(s.start) - 30 * 60000).toISOString();
  const closes = new Date(Date.parse(s.end) + 14 * 86400000).toISOString();
  const now = TODAY.getTime();
  const phase: RollPhase =
    s.status === 'CANCELLED' ? 'cancelled' : now < Date.parse(opens) ? 'before' : now > Date.parse(closes) ? 'after' : 'open';
  return { opens, closes, phase };
}

/** Surname first, for rolls and rosters */
export const bySurname = (a: { name: string }, b: { name: string }) => {
  const last = (n: string) => n.split(' ').slice(-1)[0];
  return last(a.name).localeCompare(last(b.name)) || a.name.localeCompare(b.name);
};
