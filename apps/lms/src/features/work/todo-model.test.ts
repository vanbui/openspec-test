import { describe, expect, it } from 'vitest';
import { bucketWork, centreMidnight, nextCentreMonday, type WorkEntry } from './todo-model';

const entry = (id: string, due?: string, kind: WorkEntry['kind'] = 'homework'): WorkEntry =>
  ({ key: `${kind}:${id}`, kind, documentId: id.padEnd(24, '0'), title: id, due, statuses: [] });
const keys = (rows: WorkEntry[]) => rows.map(row => row.title);

describe('centre calendar boundaries', () => {
  it('finds 00:00 Sydney on standard and daylight-saving days', () => {
    expect(new Date(centreMidnight(2026, 7, 6)).toISOString()).toBe('2026-07-05T14:00:00.000Z'); // AEST +10
    expect(new Date(centreMidnight(2026, 12, 7)).toISOString()).toBe('2026-12-06T13:00:00.000Z'); // AEDT +11
  });
  it('uses next Monday as a calendar day, including across both transitions and from a Monday', () => {
    expect(new Date(nextCentreMonday(new Date('2026-12-03T01:00:00Z'))).toISOString()).toBe('2026-12-06T13:00:00.000Z'); // Thursday
    expect(new Date(nextCentreMonday(new Date('2026-12-06T13:00:00Z'))).toISOString()).toBe('2026-12-13T13:00:00.000Z'); // Monday 00:00 → the next one
    expect(new Date(nextCentreMonday(new Date('2026-12-06T12:59:59Z'))).toISOString()).toBe('2026-12-06T13:00:00.000Z'); // Sunday 23:59:59
    // DST ends Sunday 5 April 2026 and starts Sunday 4 October 2026.
    expect(new Date(nextCentreMonday(new Date('2026-04-02T00:00:00Z'))).toISOString()).toBe('2026-04-05T14:00:00.000Z');
    expect(new Date(nextCentreMonday(new Date('2026-10-01T00:00:00Z'))).toISOString()).toBe('2026-10-04T13:00:00.000Z');
  });
});

describe('bucketWork (R4)', () => {
  const now = new Date('2026-12-03T01:00:00Z'); // Thursday in Sydney; next Monday 00:00 is 2026-12-06T13:00Z
  it('puts known past due work in Overdue, the rest of this week next, then the boundary, later and undated work', () => {
    const buckets = bucketWork([
      entry('undated'), entry('later', '2026-12-20T00:00:00Z'), entry('boundary', '2026-12-06T13:00:00Z'), entry('sunday', '2026-12-06T12:59:59Z'),
      entry('now', now.toISOString()), entry('past', '2026-12-01T00:00:00Z'), entry('invalid', 'not a date'),
    ], now);
    expect(keys(buckets.overdue)).toEqual(['past']);
    expect(keys(buckets.thisWeek)).toEqual(['now', 'sunday']);
    // Equality with next Monday is Later; an invalid date is never a false overdue claim and sorts with undated work.
    expect(keys(buckets.later)).toEqual(['boundary', 'later', 'invalid', 'undated']);
  });
  it('orders ties by type then documentId, independent of the viewer zone', () => {
    const due = '2026-12-04T00:00:00Z';
    expect(keys(bucketWork([entry('b', due, 'test'), entry('c', due), entry('a', due, 'test')], now).thisWeek)).toEqual(['c', 'a', 'b']);
  });
});
