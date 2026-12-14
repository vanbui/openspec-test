import { describe, expect, it } from 'vitest';
import { centreDate, isPastTerm, nextOccurrence, occurrenceText, parseWeekday } from './class-schedule';

// 2026-11-28 is a Saturday in Sydney (AEDT, UTC+11).
const saturdayMorning = new Date('2026-11-27T22:00:00Z'); // 09:00 Sat 28 Nov in Sydney
describe('class schedule (P18-12, P18-13)', () => {
  it.each([
    ['Saturday 9:00–10:00 am', 5], ['Tuesday 4:30–5:30 pm', 1], ['Monday afternoon', 0], ['wed 4pm', 2], ['Sun', 6], ['Friday, 3 pm', 4],
    ['', undefined], [undefined, undefined], ['Weekly on Monday', undefined], ['Mondays', undefined], ['Mo 4pm', undefined], ['Sat9am', undefined], ['TBC', undefined],
  ] as const)('reads only a leading weekday from %j', (text, weekday) => {
    expect(parseWeekday(text)).toBe(weekday);
  });
  it('uses the centre calendar day, not UTC', () => {
    expect(centreDate(saturdayMorning)).toBe('2026-11-28');
    expect(centreDate(new Date('2026-11-28T13:30:00Z'))).toBe('2026-11-29');
  });
  it('finds the next occurrence on or after today inside the class dates', () => {
    expect(nextOccurrence(5, {}, saturdayMorning)).toBe('2026-11-28');
    expect(nextOccurrence(0, {}, saturdayMorning)).toBe('2026-11-30');
    expect(nextOccurrence(4, {}, saturdayMorning)).toBe('2026-12-04');
    expect(nextOccurrence(0, { startDate: '2027-02-01T00:00:00.000Z' }, saturdayMorning)).toBe('2027-02-01');
    expect(nextOccurrence(0, { endDate: '2026-11-29T00:00:00+11:00' }, saturdayMorning)).toBeUndefined();
  });
  it('labels today, tomorrow and later days', () => {
    expect(occurrenceText('2026-11-28', saturdayMorning)).toBe('Today');
    expect(occurrenceText('2026-11-29', saturdayMorning)).toBe('Tomorrow');
    expect(occurrenceText('2026-12-04', saturdayMorning)).toBe('Friday 4 December');
  });
  it('treats a term that ended before today as past, and a class with no dates as current', () => {
    expect(isPastTerm({ periodEndDate: '2026-11-27T12:00:00Z' }, saturdayMorning)).toBe(true); // 23:00 Fri in Sydney
    expect(isPastTerm({ periodEndDate: '2026-11-28T00:00:00+11:00' }, saturdayMorning)).toBe(false);
    expect(isPastTerm({ endDate: '2026-04-10T00:00:00Z' }, saturdayMorning)).toBe(true);
    expect(isPastTerm({ endDate: '2026-04-10T00:00:00Z', periodEndDate: '2026-12-20T00:00:00Z' }, saturdayMorning)).toBe(false);
    expect(isPastTerm({}, saturdayMorning)).toBe(false);
  });
});
