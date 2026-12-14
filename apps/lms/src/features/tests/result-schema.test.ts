import { describe, expect, it } from 'vitest';
import { questionPointsText, resultRows, resultScore, resultTopics, scoreText, subjectLevelText, type TestResult } from './result-schema';
import { resultSubjectLevel } from './test-data';

const id = (c: string) => c.repeat(24);
const question = (key: string, points?: number) => ({ documentId: id(key), body: `Question ${key}`, points, answerMode: 'SINGLE', options: [{ text: 'A' }, { text: 'B' }] });
const data = (questions: ReturnType<typeof question>[], result: Record<string, unknown>, subjectLevel: unknown = resultSubjectLevel) =>
  ({ definition: { documentId: id('t'), title: 'Test', questions, passages: [] }, result: { documentId: id('r'), subjectLevel, submissionOrigin: 'EXPLICIT', ...result } }) as unknown as TestResult;
const graded = (key: string, isCorrect: boolean | undefined, pointsAwarded: number | undefined, selected: number[] | undefined = [0], knowledgePoints?: unknown[]) =>
  ({ questionId: id(key), isCorrect, pointsAwarded, selectedOptionIndices: selected, ...(knowledgePoints ? { knowledgePoints } : {}) });

describe('resultScore (STU-21, UI16-11)', () => {
  it('reads stored earned points out of authored maxima, and the stored percentage separately', () => {
    const score = resultScore(data([question('a', 2), question('b', 3)], { score: 60, analysis: [graded('a', true, 2), graded('b', false, 1)] }));
    expect(score).toEqual({ earned: 3, maximum: 5, percentage: 60 });
    expect(scoreText(score)).toEqual({ marks: '3 out of 5', percentage: '60%' });
  });
  it('keeps fractional points and percentages', () => {
    const score = resultScore(data([question('a', 1.5), question('b', 1)], { score: 37.5, analysis: [graded('a', false, 0.75), graded('b', false, 0)] }));
    expect(scoreText(score)).toEqual({ marks: '0.75 out of 2.5', percentage: '37.5%' });
  });
  it('a zero or unknown maximum gives no ratio but keeps a valid percentage (C17)', () => {
    expect(resultScore(data([question('a', 0)], { score: 0, analysis: [graded('a', false, 0)] }))).toEqual({ percentage: 0 });
    expect(resultScore(data([question('a', 2), question('b')], { score: 50, analysis: [graded('a', true, 2), graded('b', false, 0)] }))).toEqual({ percentage: 50 });
    expect(scoreText({ percentage: 50 })).toEqual({ marks: 'Marks unavailable', percentage: '50%' });
  });
  it('missing stored points give no ratio; a missing percentage is unavailable and never derived (C18)', () => {
    const missing = resultScore(data([question('a', 2), question('b', 3)], { analysis: [graded('a', true, 2)] }));
    expect(missing).toEqual({});
    expect(scoreText(missing)).toEqual({ marks: 'Marks unavailable', percentage: 'Score unavailable' });
    expect(resultScore(data([question('a', 2)], { analysis: [graded('a', true, 2)] }))).toEqual({ earned: 2, maximum: 2 });
  });
  it('never shows NaN, Infinity, negative or out-of-range values', () => {
    for (const score of [Number.NaN, Infinity, -1, 101]) expect(resultScore(data([question('a', 2)], { score, analysis: [graded('a', true, 2)] })).percentage).toBeUndefined();
    expect(resultScore(data([question('a', 2)], { analysis: [graded('a', true, 3)] }))).toEqual({});
  });
});

describe('resultRows (UI16-13)', () => {
  it('distinguishes right, wrong, unanswered and unknown from stored evidence only', () => {
    const rows = resultRows(data([question('a', 1), question('b', 1), question('c', 1), question('d', 1), question('e', 1)], { analysis: [graded('a', true, 1), graded('b', false, 0), graded('c', false, 0, []), graded('d', undefined, undefined), graded('e', undefined, undefined, [])] }));
    expect(rows.map(row => row.outcome)).toEqual(['right', 'wrong', 'unanswered', 'unknown', 'unanswered']);
    expect(rows.map(row => questionPointsText(row))).toEqual(['1 out of 1 point', '0 out of 1 point', '0 out of 1 point', 'Points unavailable', 'Points unavailable']);
  });
  it('treats a blank explanation as absent', () => {
    expect(resultRows(data([question('a', 1)], { analysis: [{ ...graded('a', true, 1), explanation: '  ' }] }))[0].explanation).toBeUndefined();
  });
});

describe('resultTopics (UI16-20)', () => {
  const kp = (key: string, title?: string) => ({ documentId: id(key), code: 'RAW', ...(title === undefined ? {} : { title }) });
  it('lists distinct named topics from stored wrong and unanswered answers with the verified subject and level', () => {
    const value = resultTopics(data([question('a', 1), question('b', 1), question('c', 1)], { analysis: [graded('a', false, 0, [1], [kp('k', 'Fractions')]), graded('b', false, 0, [], [kp('k', 'Fractions'), kp('m', 'Algebra')]), graded('c', true, 1, [0], [kp('n', 'Geometry')])] }));
    expect(value.unavailable).toBe(false);
    expect(value.topics).toEqual([
      { id: id('m'), title: 'Algebra', href: `/practice/${id('j')}?levelId=${id('v')}&knowledgePointId=${id('m')}` },
      { id: id('k'), title: 'Fractions', href: `/practice/${id('j')}?levelId=${id('v')}&knowledgePointId=${id('k')}` },
    ]);
  });
  it('unknown correctness never suggests a topic', () => {
    expect(resultTopics(data([question('a', 1)], { analysis: [graded('a', undefined, undefined, [], [kp('k', 'Fractions')])] })).topics).toEqual([]);
  });
  it('an unnamed topic or an unverified subject is unavailable evidence, never a raw code (C23)', () => {
    const unnamed = resultTopics(data([question('a', 1)], { analysis: [graded('a', false, 0, [1], [kp('k'), { code: 'X1', title: 'No id' }])] }));
    expect(unnamed).toMatchObject({ topics: [], unavailable: true });
    const unverified = resultTopics(data([question('a', 1)], { analysis: [graded('a', false, 0, [1], [kp('k', 'Fractions')])] }, { documentId: id('l'), subject: { documentId: 'bad' } }));
    expect(unverified).toEqual({ topics: [], unavailable: true });
  });
  it('no topic evidence offers the subject without guessing (C20)', () => {
    expect(resultTopics(data([question('a', 1)], { analysis: [graded('a', true, 1)] }))).toEqual({ topics: [], unavailable: false, subjectHref: `/practice/${id('j')}?levelId=${id('v')}` });
  });
  it('the subject line uses supplied names only', () => {
    expect(subjectLevelText(data([question('a', 1)], {}))).toBe('Maths · Year 7');
    expect(subjectLevelText(data([question('a', 1)], {}, { documentId: id('l'), subject: { documentId: id('j') } }))).toBeUndefined();
  });
});
