import { CENTRE_TIME_ZONE } from '@/lib/format';
import { addDays, centreDate, weekdayOf } from '@/features/classes/class-schedule';
import type { BadgeTone } from '@/components/ui/badge';
import { absenceReasons, attendanceStatuses, type SessionRow } from './timetable-schema';

/*
 * Pure timetable presentation (UI19-02 to UI19-09): centre weeks, day groups, times, places and change labels.
 * Every date and time is centre time (Australia/Sydney), never the device's.
 */
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const longDay = new Intl.DateTimeFormat('en-AU', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const shortDay = new Intl.DateTimeFormat('en-AU', { weekday: 'long', day: 'numeric', month: 'long', timeZone: CENTRE_TIME_ZONE });
const clock = new Intl.DateTimeFormat('en-AU', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: CENTRE_TIME_ZONE });
const weekdayName = new Intl.DateTimeFormat('en-AU', { weekday: 'long', timeZone: CENTRE_TIME_ZONE });
export const MAX_RANGE_DAYS = 42;

const realDay = (value: string) => DAY.test(value) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
/** The Monday of the centre week holding a calendar day. */
export function weekStart(day: string): string { return addDays(day, -weekdayOf(day)); }
/** `?week=` must be a real Monday; absent means this week; anything else is not a page (404). */
export function parseWeek(value: string | string[] | undefined, now: Date): string | undefined {
  if (value === undefined) return weekStart(centreDate(now));
  if (typeof value !== 'string' || !realDay(value) || weekdayOf(value) !== 0) return undefined;
  return value;
}
export function weekRange(monday: string): { from: string; to: string } { return { from: monday, to: addDays(monday, 6) }; }
export function dayText(day: string): string { return longDay.format(new Date(`${day}T00:00:00Z`)); }
export function rangeText(monday: string): string { return `${dayText(monday)} to ${dayText(addDays(monday, 6))}`; }
export function dayHeading(day: string, now: Date): string { return day === centreDate(now) ? `Today · ${dayText(day)}` : dayText(day); }

/** "9:00 am" in centre time; lower-case am/pm as the voice guide writes it. */
export function clockText(at: string): string { return clock.format(new Date(at)).replace(/\s?([AP])M$/i, (_m, x: string) => ` ${x.toLowerCase()}m`); }
export function timeRange(row: Pick<SessionRow, 'startsAt' | 'endsAt'>): string { return `${clockText(row.startsAt)} – ${clockText(row.endsAt)}`; }

/** Sessions grouped by their centre day, Monday first, days without sessions left out (UI19-03). */
export function groupByDay(rows: readonly SessionRow[]): { day: string; rows: SessionRow[] }[] {
  const days = new Map<string, SessionRow[]>();
  for (const row of [...rows].sort((a, b) => a.startsAt < b.startsAt ? -1 : a.startsAt > b.startsAt ? 1 : a.documentId < b.documentId ? -1 : 1)) {
    const day = centreDate(new Date(row.startsAt));
    days.set(day, [...days.get(day) ?? [], row]);
  }
  return [...days].sort(([a], [b]) => a < b ? -1 : 1).map(([day, list]) => ({ day, rows: list }));
}

export type PlaceView = { text: string; online: boolean; link?: string };
export function place(row: SessionRow): PlaceView {
  if (row.campus) return { text: row.room ? `${row.campus.name} · Room ${row.room}` : row.campus.name, online: false };
  return { text: 'Online', online: true, ...(row.status === 'SCHEDULED' && row.onlineLink ? { link: row.onlineLink } : {}) };
}

export type ChangeView = { badges: { label: string; tone: BadgeTone }[]; lines: string[]; cancelled: boolean };
/** Cancelled, moved and make-up sessions say so in words (UI19-04), never by colour or strike-through alone. */
export function changes(row: SessionRow): ChangeView {
  const badges: ChangeView['badges'] = [], lines: string[] = [];
  const cancelled = row.status === 'CANCELLED';
  if (cancelled) badges.push({ label: 'Cancelled', tone: 'warning' });
  if (row.originalStartsAt && row.originalStartsAt !== row.startsAt) {
    badges.push({ label: 'Moved', tone: 'info' });
    lines.push(`Moved from ${weekdayName.format(new Date(row.originalStartsAt))} ${clockText(row.originalStartsAt)}`);
  }
  if (row.kind === 'MAKE_UP') {
    badges.push({ label: 'Make-up', tone: 'info' });
    if (row.makeUpForStartsAt) lines.push(`Make-up for ${shortDay.format(new Date(row.makeUpForStartsAt))}`);
  }
  if (row.changeNote?.trim()) lines.push(row.changeNote.trim());
  return { badges, lines, cancelled };
}
export const isChanged = (row: SessionRow) => row.status === 'CANCELLED' || row.kind === 'MAKE_UP' || (!!row.originalStartsAt && row.originalStartsAt !== row.startsAt);

/** The roll opens 30 minutes before the start and closes 14 days after the end, on scheduled sessions (P19-15). */
export function rollIsOpen(row: Pick<SessionRow, 'status' | 'startsAt' | 'endsAt'>, now: Date): boolean {
  const start = Date.parse(row.startsAt), end = Date.parse(row.endsAt), at = now.getTime();
  return row.status === 'SCHEDULED' && at >= start - 30 * 60 * 1000 && at <= end + 14 * 24 * 60 * 60 * 1000;
}

/** Up to five changed sessions in the next 14 days, soonest first (UI19-09). */
export function upcomingChanges(rows: readonly SessionRow[], now: Date, limit = 5): SessionRow[] {
  const from = now.getTime(), to = from + 14 * 24 * 60 * 60 * 1000;
  return rows.filter(row => isChanged(row) && Date.parse(row.endsAt) >= from && Date.parse(row.startsAt) <= to)
    .sort((a, b) => a.startsAt < b.startsAt ? -1 : 1).slice(0, limit);
}
export function sessionsOn(rows: readonly SessionRow[], day: string): SessionRow[] {
  return groupByDay(rows).find(group => group.day === day)?.rows ?? [];
}

const STATUS_TEXT: Record<(typeof attendanceStatuses)[number], string> = { PRESENT: 'Present', LATE: 'Late', ABSENT: 'Absent', EXCUSED: 'Excused' };
export const REASON_TEXT: Record<(typeof absenceReasons)[number], string> = { SICK: 'Sick', FAMILY: 'Family', APPOINTMENT: 'Appointment', TRAVEL: 'Travel', OTHER: 'Other' };
export const statusText = (status: (typeof attendanceStatuses)[number]) => STATUS_TEXT[status];
export function attendanceText(status: (typeof attendanceStatuses)[number], reason: (typeof absenceReasons)[number] | null): string {
  return reason && (status === 'ABSENT' || status === 'EXCUSED') ? `${STATUS_TEXT[status]} – ${REASON_TEXT[reason]}` : STATUS_TEXT[status];
}
export function summaryLine(counts: { present: number; late: number; absent: number; excused: number; notRecorded: number }): string {
  return `Present ${counts.present} · Late ${counts.late} · Absent ${counts.absent} · Excused ${counts.excused} · Not recorded ${counts.notRecorded}`;
}
export function sessionDateText(at: string): string { return shortDay.format(new Date(at)); }
