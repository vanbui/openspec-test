import { describe, expect, it } from 'vitest';
import { attendanceText, changes, clockText, dayHeading, groupByDay, parseWeek, place, rangeText, rollIsOpen, summaryLine, timeRange, upcomingChanges, weekStart } from './timetable-model';
import type { SessionRow } from './timetable-schema';

const id = (c: string) => c.repeat(24);
const row = (over: Partial<SessionRow> = {}): SessionRow => ({ documentId: id('s'), class: { documentId: id('c'), name: 'Maths 5A', subjectLevelName: null },
  // Tuesday 1 December 2026, 9:00–10:00 am in Sydney (AEDT, UTC+11).
  startsAt: '2026-11-30T22:00:00.000Z', endsAt: '2026-11-30T23:00:00.000Z', status: 'SCHEDULED', kind: 'REGULAR',
  campus: { documentId: id('p'), name: 'North' }, room: '4', onlineLink: null, makeUpForStartsAt: null, originalStartsAt: null, changeNote: null, ...over });
const now = new Date('2026-11-30T21:00:00.000Z'); // Tuesday 1 December, 8:00 am in Sydney

describe('centre weeks (UI19-02)', () => {
  it('starts weeks on Monday in centre time and accepts only real Mondays', () => {
    expect(weekStart('2026-12-01')).toBe('2026-11-30');
    expect(parseWeek(undefined, now)).toBe('2026-11-30');
    expect(parseWeek('2026-12-07', now)).toBe('2026-12-07');
    for (const bad of ['2026-12-08', '2026-02-30', 'monday', ['2026-12-07']]) expect(parseWeek(bad as never, now)).toBeUndefined();
    expect(rangeText('2026-11-30')).toBe('Monday 30 November to Sunday 6 December');
    expect(dayHeading('2026-12-01', now)).toBe('Today · Tuesday 1 December');
    expect(dayHeading('2026-12-02', now)).toBe('Wednesday 2 December');
  });
});

describe('sessions (UI19-03, UI19-04)', () => {
  it('shows centre times and groups by centre day, Monday first', () => {
    expect(timeRange(row())).toBe('9:00 am – 10:00 am');
    expect(clockText('2026-12-01T03:30:00.000Z')).toBe('2:30 pm');
    const late = row({ documentId: id('t'), startsAt: '2026-12-01T12:30:00.000Z', endsAt: '2026-12-01T13:30:00.000Z' }); // 11:30 pm Tuesday
    const monday = row({ documentId: id('u'), startsAt: '2026-11-29T22:00:00.000Z', endsAt: '2026-11-29T23:00:00.000Z' });
    expect(groupByDay([late, row(), monday]).map(group => [group.day, group.rows.map(entry => entry.documentId[0])])).toEqual([
      ['2026-11-30', ['u']], ['2026-12-01', ['s', 't']]]);
  });
  it('names the place, and an online link only on scheduled sessions', () => {
    expect(place(row())).toEqual({ text: 'North · Room 4', online: false });
    expect(place(row({ room: null })).text).toBe('North');
    expect(place(row({ campus: null, room: null, onlineLink: 'https://meet.example.test/a' }))).toEqual({ text: 'Online', online: true, link: 'https://meet.example.test/a' });
    expect(place(row({ campus: null, room: null, status: 'CANCELLED', onlineLink: null }))).toEqual({ text: 'Online', online: true });
  });
  it('says cancelled, moved and make-up in words', () => {
    expect(changes(row())).toEqual({ badges: [], lines: [], cancelled: false });
    expect(changes(row({ status: 'CANCELLED', changeNote: 'Staff training' }))).toEqual({ badges: [{ label: 'Cancelled', tone: 'warning' }], lines: ['Staff training'], cancelled: true });
    expect(changes(row({ originalStartsAt: '2026-11-28T22:00:00.000Z' })).lines).toEqual(['Moved from Sunday 9:00 am']);
    expect(changes(row({ kind: 'MAKE_UP', makeUpForStartsAt: '2026-11-28T22:00:00.000Z' }))).toEqual({ badges: [{ label: 'Make-up', tone: 'info' }], lines: ['Make-up for Sunday 29 November'], cancelled: false });
  });
  it('opens the roll from 30 minutes before to 14 days after, on scheduled sessions only', () => {
    expect(rollIsOpen(row(), new Date('2026-11-30T21:29:00.000Z'))).toBe(false);
    expect(rollIsOpen(row(), new Date('2026-11-30T21:30:00.000Z'))).toBe(true);
    expect(rollIsOpen(row(), new Date('2026-12-14T23:00:00.000Z'))).toBe(true);
    expect(rollIsOpen(row(), new Date('2026-12-14T23:00:01.000Z'))).toBe(false);
    expect(rollIsOpen(row({ status: 'CANCELLED' }), new Date('2026-11-30T22:00:00.000Z'))).toBe(false);
  });
  it('lists up to five changes in the next 14 days, soonest first', () => {
    const days = (n: number, over: Partial<SessionRow>) => row({ documentId: id(String.fromCharCode(97 + n)), startsAt: new Date(Date.parse('2026-11-30T22:00:00.000Z') + n * 86400000).toISOString(),
      endsAt: new Date(Date.parse('2026-11-30T23:00:00.000Z') + n * 86400000).toISOString(), ...over });
    const rows = [days(20, { status: 'CANCELLED' }), days(1, {}), ...[6, 2, 3, 4, 5].map(n => days(n, { status: 'CANCELLED' })), days(-3, { kind: 'MAKE_UP', makeUpForStartsAt: null })];
    expect(upcomingChanges(rows, now).map(entry => entry.documentId[0])).toEqual(['c', 'd', 'e', 'f', 'g']);
  });
});

describe('attendance (UI19-07)', () => {
  it('words statuses with their reason, and the summary line', () => {
    expect(attendanceText('PRESENT', null)).toBe('Present');
    expect(attendanceText('ABSENT', 'SICK')).toBe('Absent – Sick');
    expect(attendanceText('EXCUSED', 'APPOINTMENT')).toBe('Excused – Appointment');
    expect(summaryLine({ present: 9, late: 1, absent: 1, excused: 0, notRecorded: 2 })).toBe('Present 9 · Late 1 · Absent 1 · Excused 0 · Not recorded 2');
  });
});
