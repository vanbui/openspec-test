import { describe, expect, it } from 'vitest';
import { calendarDateText, centreDateText, formatDuration } from './format';

describe('formatDuration (P13-10)', () => {
  it.each([
    [undefined, undefined], [null, undefined], [-1, undefined], [Number.NaN, undefined],
    [0, '0 s'], [45, '45 s'], [60, '1 min'], [600, '10 min'], [3600, '1 h'], [5400, '1 h 30 min'],
  ] as const)('%s seconds → %s', (input, expected) => {
    expect(formatDuration(input)).toBe(expected);
  });
});

describe('centre dates', () => {
  it.each([
    ['2026-12-03T09:30:00Z', '3 Dec 2026, 8:30 pm'],
    ['2026-06-03T09:30:00Z', '3 June 2026, 7:30 pm'],
    ['2026-10-03T15:59:00Z', '4 Oct 2026, 1:59 am'],
    ['2026-10-03T16:00:00Z', '4 Oct 2026, 3:00 am'],
    ['2026-04-04T15:59:00Z', '5 Apr 2026, 2:59 am'],
    ['2026-04-04T16:00:00Z', '5 Apr 2026, 2:00 am'],
    ['1970-01-01T00:00:00Z', '1 Jan 1970, 10:00 am'],
  ])('uses Sydney for %s', (input, expected) => {
    expect(centreDateText(input)).toBe(expected);
  });
  it.each(['UTC', 'America/Los_Angeles', 'Australia/Sydney'])('ignores host zone %s', zone => {
    const previous = process.env.TZ;
    try {
      process.env.TZ = zone;
      expect(centreDateText('2026-12-03T09:30:00Z')).toBe('3 Dec 2026, 8:30 pm');
      expect(calendarDateText('2026-12-03')).toBe('3 Dec 2026');
    } finally { if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous; }
  });
  it.each([undefined, null, '', 'invalid', '0', '2026-02-30', '2026-02-30T00:00:00Z', '2026-01-01T00:00:00'])('omits invalid or missing %s', input => {
    expect(centreDateText(input)).toBeUndefined();
    expect(calendarDateText(input)).toBeUndefined();
  });
  it('preserves calendar days and deliberately date-presented instants', () => {
    expect(calendarDateText('2024-02-29')).toBe('29 Feb 2024');
    expect(calendarDateText('2026-02-29')).toBeUndefined();
    expect(calendarDateText('2026-12-03T23:00:00Z')).toBe('4 Dec 2026');
    expect(centreDateText('2026-12-03T00:00:00Z')).toBe('3 Dec 2026, 11:00 am');
  });
});
