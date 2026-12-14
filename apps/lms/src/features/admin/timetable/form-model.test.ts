import { expect, it } from 'vitest';
import { centreInstant, proposedDates, initialValues, timetableDraft } from './form-model';
import type { AdminClass } from '../classes/schema';
import type { AdminSession } from './schema';
const id = 'a'.repeat(24), ref = { documentId: id, name: 'Term' };
const row: AdminClass = { documentId: id, className: 'Class', description: null, startDate: '2026-09-28', endDate: '2026-10-12', academicPeriod: ref, campus: ref, subjectLevel: ref, classDayTime: null, zoomLink: null, tutors: [], studentCount: 0, updatedAt: '2026-01-01T00:00:00.000Z' };
const session: AdminSession = { documentId: 'b'.repeat(24), updatedAt: '2026-02-01T00:00:00.000Z', class: { ...ref, subjectLevelName: null }, startsAt: '2026-09-27T23:00:00.000Z', endsAt: '2026-09-28T00:00:00.000Z', status: 'SCHEDULED', kind: 'REGULAR', campus: ref, room: 'A', onlineLink: null, originalStartsAt: null, makeUpForStartsAt: null, changeNote: null };
const requestId = '11111111-1111-4111-8111-111111111111';
it('uses Sydney offsets across DST independently of a travelling device', () => {
  const before = process.env.TZ;
  try { process.env.TZ = 'America/Los_Angeles';
    expect(centreInstant('2026-09-28', '09:00')).toBe('2026-09-27T23:00:00.000Z');
    expect(centreInstant('2026-10-05', '09:00')).toBe('2026-10-04T22:00:00.000Z');
    expect(centreInstant('2026-10-04', '02:30')).toBeUndefined();
    expect(centreInstant('2026-04-05', '02:30')).toBeUndefined();
  } finally { process.env.TZ = before; }
});
it('previews own dates then period dates then none and marks loaded duplicates, max 200', () => {
  const dates = proposedDates(row, undefined, 1, '09:00', [session]);
  expect(dates).toHaveLength(3); expect(dates.map(date => date.duplicate)).toEqual([true, false, false]);
  const undated = { ...row, startDate: null, endDate: null };
  expect(proposedDates(undated, { ...ref, startDate: '2026-09-28T00:00:00Z', endDate: '2026-10-05T00:00:00Z' }, 1, '09:00', [])).toHaveLength(2);
  expect(proposedDates(undated, undefined, 1, '09:00', [])).toEqual([]);
  expect(proposedDates({ ...row, startDate: '2026-01-01', endDate: '2099-12-31' }, undefined, 1, '09:00', [])).toHaveLength(200);
  expect(proposedDates(row, undefined, 1, 'bad', [])).toEqual([]);
});
it('takes class version only for generation and session version for each change', () => {
  const values = { ...initialValues(session), reason: 'Administrative reason', changeNote: 'Class note' };
  for (const kind of ['generate', 'cancel', 'move', 'make-up'] as const) {
    const parsed = timetableDraft(kind, values, kind === 'generate' ? row : session, requestId);
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.expectedUpdatedAt).toBe(kind === 'generate' ? row.updatedAt : session.updatedAt);
  }
  for (const durationMinutes of ['0', '481']) expect(timetableDraft('generate', { ...values, durationMinutes }, row, requestId).success).toBe(false);
  for (const patch of [{ changeNote: 'x'.repeat(201) }, { reason: 'x'.repeat(501) }, { reason: '' }]) expect(timetableDraft('cancel', { ...values, ...patch }, session, requestId).success).toBe(false);
});
