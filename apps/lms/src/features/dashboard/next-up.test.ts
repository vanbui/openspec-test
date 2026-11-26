import { describe, expect, it } from 'vitest';
import { selectNextUp, NEXT_UP_LIMIT } from './next-up';

const now = new Date('2026-12-01T00:00:00Z');
const id = (c: string) => c.repeat(24);
const day = 24 * 60 * 60 * 1000;
const iso = (offsetDays: number) => new Date(now.getTime() + offsetDays * day).toISOString();
const homework = (c: string, extra: object = {}) => ({ documentId: id(c), title: `Homework ${c}`, submissions: [], ...extra }) as never;
const submission = (c: string, extra: object) => ({ documentId: id(c), href: `/submissions/${id(c)}`, ...extra });

describe('selectNextUp (UIX-10, P13-02..P13-05)', () => {
  it('lists homework to do, open online tests, recent feedback and new announcements, soonest first', () => {
    const items = selectNextUp({
      homeworks: [homework('a', { dueDate: iso(3) }), homework('b', { dueDate: iso(-1) }),
        homework('c', { submissions: [submission('s', { submissionStatus: 'SUBMITTED', releasedAt: iso(-2) })] })],
      tests: [{ documentId: id('t'), title: 'Quiz', testType: 'MODULE', deliveryMode: 'ONLINE', dueDate: iso(1) } as never],
      announcements: [{ classId: id('k'), classTitle: 'Year 7', rows: [{ documentId: id('n'), title: 'Excursion', targetAudience: 'ALL', startDate: iso(-1) }] }],
    }, now);
    expect(items.map(item => [item.kind, item.status.label])).toEqual([
      ['feedback', 'Feedback ready'], ['homework', 'Overdue'], ['test', 'Open'], ['homework', 'Not started'], ['announcement', 'New'],
    ]);
    expect(items.find(item => item.kind === 'announcement')).toMatchObject({ href: `/announcements/${id('n')}?classId=${id('k')}`, context: 'Year 7' });
    expect(items.find(item => item.kind === 'feedback')?.href).toBe(`/submissions/${id('s')}`);
  });

  it('carries no mark, feedback or correction text', () => {
    const items = selectNextUp({ homeworks: [homework('c', { submissions: [submission('s', { submissionStatus: 'SUBMITTED', releasedAt: iso(-1), finalScore: 9, tutorFeedback: 'secret' })] })] }, now);
    expect(JSON.stringify(items)).not.toMatch(/secret|finalScore|tutorFeedback/);
  });

  it('applies the 14-day feedback and 7-day announcement windows at their edges', () => {
    const feedback = (offset: number) => selectNextUp({ homeworks: [homework('c', { submissions: [submission('s', { submissionStatus: 'SUBMITTED', releasedAt: iso(offset) })] })] }, now).filter(item => item.kind === 'feedback');
    expect(feedback(-14)).toHaveLength(1);
    expect(feedback(-14.01)).toHaveLength(0);
    expect(feedback(1)).toHaveLength(0);
    const announcement = (start: number, end?: number) => selectNextUp({ announcements: [{ classId: id('k'), classTitle: 'Y', rows: [{ documentId: id('n'), targetAudience: 'ALL', startDate: iso(start), ...(end === undefined ? {} : { endDate: iso(end) }) }] }] }, now);
    expect(announcement(-7)).toHaveLength(1);
    expect(announcement(-7.01)).toHaveLength(0);
    expect(announcement(-1, -0.5)).toHaveLength(0);
    expect(announcement(1)).toHaveLength(0);
  });

  it('leaves out submitted homework, offline, upcoming and closed tests, and caps the list', () => {
    expect(selectNextUp({ homeworks: [homework('a', { submissions: [submission('s', { submissionStatus: 'SUBMITTED' })] })] }, now)).toEqual([]);
    expect(selectNextUp({ tests: [
      { documentId: id('o'), testType: 'MODULE', deliveryMode: 'OFFLINE' },
      { documentId: id('u'), testType: 'MODULE', deliveryMode: 'ONLINE', startDate: iso(1) },
      { documentId: id('c'), testType: 'MODULE', deliveryMode: 'ONLINE', endDate: iso(-1) },
    ] as never }, now)).toEqual([]);
    const many = selectNextUp({ homeworks: 'abcdefghij'.split('').map(c => homework(c, { dueDate: iso(1) })) }, now);
    expect(many).toHaveLength(NEXT_UP_LIMIT);
  });
});
