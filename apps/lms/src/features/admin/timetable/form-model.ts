import { addDays, centreDate, weekdayOf } from '@/features/classes/class-schedule';
import type { AdminClass, Reference } from '../classes/schema';
import { writeSchema, type AdminSession, type TimetableWrite } from './schema';
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Australia/Sydney', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export function centreClock(instant: string) { return clock.format(new Date(instant)); }
/** Resolve a centre wall time independently of the device zone. Reject missing or ambiguous DST times. */
export function centreInstant(day: string, time: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return;
  const wall = Date.parse(`${day}T${time}:00Z`);
  if (!Number.isFinite(wall)) return;
  const candidates = [10, 11].map(offset => new Date(wall - offset * 3600000)).filter(date => centreDate(date) === day && clock.format(date) === time);
  return candidates.length === 1 ? candidates[0].toISOString() : undefined;
}
const day = (value: string) => {
  if (!Number.isFinite(Date.parse(value))) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return new Date(value).toISOString().slice(0, 10) === value ? value : '';
  return centreDate(new Date(value));
};
export function proposedDates(row: AdminClass, period: Reference | undefined, weekday: number, time: string, sessions: AdminSession[]) {
  const start = row.startDate ?? period?.startDate, end = row.endDate ?? period?.endDate;
  if (!start || !end || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || !Number.isInteger(weekday) || weekday < 1 || weekday > 7) return [];
  const first = day(start), last = day(end);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(first) || !/^\d{4}-\d{2}-\d{2}$/.test(last)) return [];
  const result: { date: string; startsAt: string; duplicate: boolean }[] = [];
  for (let date = addDays(first, (weekday - 1 - weekdayOf(first) + 7) % 7); date <= last && result.length < 200; date = addDays(date, 7)) {
    const startsAt = centreInstant(date, time);
    if (startsAt) result.push({ date, startsAt, duplicate: sessions.some(session => session.class.documentId === row.documentId && Date.parse(session.startsAt) === Date.parse(startsAt)) });
  }
  return result;
}
export type Values = Record<'weekday' | 'startTime' | 'durationMinutes' | 'date' | 'endTime' | 'campusId' | 'room' | 'onlineLink' | 'changeNote' | 'reason', string>;
export function initialValues(session?: AdminSession): Values {
  return { weekday: '1', startTime: session ? centreClock(session.startsAt) : '09:00', durationMinutes: '60', date: session ? centreDate(new Date(session.startsAt)) : '', endTime: session ? centreClock(session.endsAt) : '10:00', campusId: session?.campus?.documentId ?? '', room: session?.room ?? '', onlineLink: session?.onlineLink ?? '', changeNote: '', reason: '' };
}
export function timetableDraft(kind: TimetableWrite, values: Values, target: AdminClass | AdminSession, requestId: string) {
  const location = { ...(values.campusId ? { campusId: values.campusId } : {}), ...(values.room ? { room: values.room } : {}), ...(values.onlineLink ? { onlineLink: values.onlineLink } : {}) };
  const common = { requestId, expectedUpdatedAt: target.updatedAt, reason: values.reason };
  const input = kind === 'generate' ? { ...common, ...location, classId: target.documentId, weekday: Number(values.weekday), startTime: values.startTime, durationMinutes: Number(values.durationMinutes) }
    : { ...common, sessionId: target.documentId, changeNote: values.changeNote, ...(kind === 'cancel' ? {} : { ...location, startsAt: centreInstant(values.date, values.startTime), endsAt: centreInstant(values.date, values.endTime) }) };
  return writeSchema(kind).safeParse(input);
}
export const confirmationCopy = {
  generate: { title: 'Generate sessions', submit: 'Create sessions', exit: 'Keep timetable unchanged', description: "Sessions will be created within this class's academic period. Existing sessions at the same start time will be skipped.", success: '' },
  cancel: { title: 'Cancel session', submit: 'Cancel session', exit: 'Keep session scheduled', description: 'The class will see the change note. The session and its history will be kept.', success: 'Session cancelled.' },
  move: { title: 'Move session', submit: 'Move session', exit: 'Keep session time', description: 'The class will see the new time and change note.', success: 'Session moved.' },
  'make-up': { title: 'Book make-up', submit: 'Book make-up', exit: 'Keep timetable unchanged', description: 'A separate make-up session will be added for this class.', success: 'Make-up session booked.' },
};
export function confirmationFields(kind: TimetableWrite) {
  return [...(kind === 'generate' ? ['weekday', 'startTime', 'durationMinutes'] : kind === 'cancel' ? [] : ['date', 'startTime', 'endTime']), ...(kind === 'cancel' ? [] : ['campusId', 'room', 'onlineLink']), ...(kind === 'generate' ? [] : ['changeNote']), 'reason'] as (keyof Values)[];
}
export const fieldLabels: Record<keyof Values, string> = { weekday: 'Weekday', startTime: 'Start time', durationMinutes: 'Duration in minutes', date: 'Date', endTime: 'End time', campusId: 'Campus', room: 'Room', onlineLink: 'Online link', changeNote: 'Change note', reason: 'Reason' };

export function sessionOperations(allowed: TimetableWrite[], row: AdminSession) {
  return allowed.filter(kind => kind !== 'generate' && (row.status !== 'CANCELLED' || kind === 'make-up'));
}
