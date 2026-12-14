import { describe, expect, it } from 'vitest';
import type { ListedTest } from '@/features/tests/test-schema';
import type { Homework } from '@/features/writing/writing-schema';
import { cameBack, selectResults } from './results-model';

const now = new Date('2026-11-28T00:00:00Z');
const id = (c: string) => c.repeat(24);
const homework = (doc: string, releasedAt?: string, title = 'Recount'): Homework => ({ documentId: id(doc), title, criteria: [],
  submissions: [{ documentId: id(doc === 'a' ? 'x' : 'y'), submissionStatus: 'SUBMITTED', ...(releasedAt ? { releasedAt } : {}), href: '' }] } as unknown as Homework);
const test = (doc: string, own: ListedTest['ownAttempt'], testType: 'MODULE' | 'ENTRANCE' = 'MODULE'): ListedTest =>
  ({ documentId: id(doc), title: `Test ${doc}`, testType, deliveryMode: 'ONLINE', ownAttempt: own }) as ListedTest;

describe('results (P18-10, P18-15)', () => {
  it('lists released writing and submitted tests newest first, with no unreleased or unfinished work', () => {
    const results = selectResults({
      homeworks: [homework('a', '2026-11-20T00:00:00Z'), homework('b'), homework('c', '2026-12-01T00:00:00Z')],
      tests: [test('d', { state: 'SUBMITTED', attemptId: id('e'), score: 62.5, submittedAt: '2026-11-25T00:00:00Z' }),
        test('f', { state: 'IN_PROGRESS', attemptId: id('g') }), test('h', { state: 'MISSED' }),
        test('i', { state: 'SUBMITTED', attemptId: id('j'), score: null, submittedAt: '2026-11-01T00:00:00Z' }, 'ENTRANCE')],
      classOf: new Map([[id('a'), 'English A'], [id('d'), 'Maths B']]),
    }, now);
    expect(results.map(item => [item.title, item.href, item.context, item.score, item.status.label])).toEqual([
      ['Test d', `/tests/${id('d')}/result`, 'Maths B', '62.5%', 'Result ready'],
      ['Recount', `/homework/${id('a')}`, 'English A', undefined, 'Feedback ready'],
      ['Test i', `/tests/${id('i')}/result`, 'Entrance test', undefined, 'Result ready'],
    ]);
    expect(JSON.stringify(results)).not.toMatch(/essay|correction|aiFeedback|tutorFeedback/i);
  });
  it('keeps Came back to the last two weeks and five items', () => {
    const tests = Array.from({ length: 7 }, (_, n) => test(String.fromCharCode(107 + n), { state: 'SUBMITTED', attemptId: id('z'), score: 50, submittedAt: `2026-11-${String(27 - n).padStart(2, '0')}T00:00:00Z` }));
    const recent = cameBack(selectResults({ tests: [...tests, test('v', { state: 'SUBMITTED', attemptId: id('w'), score: 1, submittedAt: '2026-11-01T00:00:00Z' })] }, now), now);
    expect(recent.map(item => item.date?.value)).toEqual(['2026-11-27T00:00:00Z', '2026-11-26T00:00:00Z', '2026-11-25T00:00:00Z', '2026-11-24T00:00:00Z', '2026-11-23T00:00:00Z']);
  });
  it('keeps a submitted test with no recorded time, after dated results and off Came back (WR-04)', () => {
    const results = selectResults({ tests: [test('p', { state: 'SUBMITTED', attemptId: id('q'), score: 40, submittedAt: null }),
      test('r', { state: 'SUBMITTED', attemptId: id('s'), score: 90, submittedAt: '2026-11-27T00:00:00Z' })] }, now);
    expect(results.map(item => [item.title, item.date?.value])).toEqual([['Test r', '2026-11-27T00:00:00Z'], ['Test p', undefined]]);
    expect(cameBack(results, now).map(item => item.title)).toEqual(['Test r']);
  });
});
