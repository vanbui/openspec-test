import { describe, expect, it } from 'vitest';
import { selectNews } from './next-up';

const now = new Date('2026-12-01T00:00:00Z');
const id = (c: string) => c.repeat(24);
const day = 24 * 60 * 60 * 1000;
const iso = (offsetDays: number) => new Date(now.getTime() + offsetDays * day).toISOString();

describe('selectNews (P18-11)', () => {
  it('lists current announcements newest first, once each, with their class', () => {
    const items = selectNews([
      { classId: id('k'), classTitle: 'Year 7', rows: [{ documentId: id('n'), title: 'Excursion', targetAudience: 'ALL', startDate: iso(-3) }, { documentId: id('m'), title: 'Book week', targetAudience: 'ALL', startDate: iso(-1) }] },
      { classId: id('j'), classTitle: 'Year 8', rows: [{ documentId: id('n'), title: 'Excursion', targetAudience: 'ALL', startDate: iso(-3) }] },
    ] as never, now);
    expect(items.map(item => [item.title, item.context, item.href])).toEqual([
      ['Book week', 'Year 7', `/announcements/${id('m')}?classId=${id('k')}`], ['Excursion', 'Year 7', `/announcements/${id('n')}?classId=${id('k')}`],
    ]);
  });
  it('applies the 7-day window and leaves out ended and future announcements', () => {
    const one = (start: number, end?: number) => selectNews([{ classId: id('k'), classTitle: 'Y', rows: [{ documentId: id('n'), targetAudience: 'ALL', startDate: iso(start), ...(end === undefined ? {} : { endDate: iso(end) }) }] }] as never, now);
    expect(one(-7)).toHaveLength(1);
    expect(one(-7.01)).toHaveLength(0);
    expect(one(-1, -0.5)).toHaveLength(0);
    expect(one(1)).toHaveLength(0);
  });
  it('carries no announcement body', () => {
    const items = selectNews([{ classId: id('k'), classTitle: 'Y', rows: [{ documentId: id('n'), targetAudience: 'ALL', startDate: iso(-1), body: 'secret body' }] }] as never, now);
    expect(JSON.stringify(items)).not.toContain('secret');
  });
});
