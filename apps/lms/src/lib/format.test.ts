import { describe, expect, it } from 'vitest';
import { formatDuration, localDateText, utcDateText } from './format';

describe('formatDuration (P13-10)', () => {
  it.each([
    [undefined, undefined], [null, undefined], [-1, undefined], [Number.NaN, undefined],
    [0, '0 s'], [45, '45 s'], [60, '1 min'], [600, '10 min'], [3600, '1 h'], [5400, '1 h 30 min'],
  ] as const)('%s seconds → %s', (input, expected) => {
    expect(formatDuration(input)).toBe(expected);
  });
});

describe('dates', () => {
  it('labels the server text as UTC and formats a local zone', () => {
    expect(utcDateText('2026-12-03T09:30:00Z')).toBe('3 Dec 2026, 9:30 am UTC');
    expect(localDateText('2026-12-03T09:30:00Z', 'Australia/Sydney')).toBe('3 Dec 2026, 8:30 pm');
  });
  it('has no text for an invalid date', () => {
    expect(utcDateText('invalid')).toBeUndefined();
    expect(localDateText('invalid')).toBeUndefined();
  });
});
