import { describe, expect, it } from 'vitest';
import { set } from '@/features/practice/practice-test-data';
import { aggregateQuery, progressQuerySchema, masteryResponseSchema, trendResponseSchema, statsResponseSchema } from './progress-schema';
import { answersText, filterOptions, groupBySubject, knowledgePointLabel, masteryText, percentageText, subjectTrends, topicSummary, trendGeometry } from './progress-model';
import type { MasteryRow } from './progress-schema';
const level = (subject: string, name = subject) => ({ documentId: subject[0].toLowerCase().repeat(24), subject: { documentId: subject[0].toLowerCase().repeat(24), name }, level: { documentId: 'v'.repeat(24), name: 'Year 5' } });
const point = (day: number, score: number | null, test = String(day).padStart(24, 'n'), subject = 'Mathematics') => ({ date: `2026-11-${day}T09:00:00Z`, score, totalPoints: 10, test: { documentId: test, title: `Test ${day}` }, subjectLevel: level(subject) });
const kp = { title: 'Adding fractions', code: 'MA5-F1', subject: { documentId: 's'.repeat(24), name: 'Mathematics' } };
it('groups topics by subject name, alphabetically, with subjectless topics last (STU-11)', () => {
  const row = (title: string, subject: string | null, id: string) => ({ knowledgePointId: id.repeat(24), correct: 0, total: 0, mastery: null,
    knowledgePoint: { title, code: null, subject: subject ? { documentId: subject[0].toLowerCase().repeat(24), name: subject } : null } });
  const groups = groupBySubject([row('Zebra sums', 'Mathematics', 'a'), row('Loose', null, 'b'), row('Main idea', 'English', 'c'), row('Adding', 'Mathematics', 'd')]);
  expect(groups.map(group => [group.subject, group.rows.map(r => r.knowledgePoint.title)])).toEqual([
    ['English', ['Main idea']], ['Mathematics', ['Adding', 'Zebra sums']], ['Other topics', ['Loose']]]);
});
describe('progress aggregate meaning', () => {
  it('keeps percentages, ratios, no evidence and zero distinct', () => {
    expect(percentageText(0)).toBe('0%'); expect(percentageText(75)).toBe('75%'); expect(percentageText(null)).toBe('No evidence');
    expect(masteryText({ knowledgePointId: 'k'.repeat(24), knowledgePoint: kp, correct: 3, total: 4, mastery: 0.75 })).toBe('75%');
    expect(masteryText({ knowledgePointId: 'k'.repeat(24), knowledgePoint: kp, correct: 0, total: 4, mastery: 0 })).toBe('0%');
    expect(masteryText({ knowledgePointId: 'k'.repeat(24), knowledgePoint: kp, correct: 0, total: 0, mastery: null })).toBe('No answer evidence yet');
    expect(knowledgePointLabel(kp)).toBe('Adding fractions (MA5-F1)');
    expect(knowledgePointLabel({ title: '  ', code: null, subject: null })).toBe('Untitled topic');
    expect(knowledgePointLabel({ title: 'Main idea', code: ' ', subject: null })).toBe('Main idea');
  });
  it('plots empty, one, same-date and many observations on date geometry, with null gaps', () => {
    expect(trendGeometry([])).toEqual([]);
    expect(trendGeometry([point(10, 75)])[0]).toMatchObject({ x: 50, y: 27.5, score: 75 });
    expect(trendGeometry([point(10, 0), point(10, 100)]).map(row => row.x)).toEqual([50, 50]);
    const rows = trendGeometry([point(14, 100), point(11, null), point(10, 0)]);
    expect(rows.map(row => row.x)).toEqual([5, 27.5, 95]); expect(rows.map(row => row.y)).toEqual([95, null, 5]);
  });
  it.each([{ from: '2026-02-30' }, { to: 'yesterday' }, { from: '2026-11-12', to: '2026-11-11' }, { from: ['2026-11-12'] }, { studentId: 'foreign' }, { page: 2 }, { subjectId: 'invalid' }, Object.fromEntries([['__proto__', 'foreign']]), new Date(), { from: '2026-11-12T00:00:00Z' }])('rejects invalid, repeated and unsupported filters: %j', query => {
    expect(progressQuerySchema.safeParse(query).success).toBe(false);
  });
  it('treats blank GET controls as absent and uses inclusive UTC boundaries', () => {
    expect(progressQuerySchema.parse({ subjectId: '', levelId: '', from: '', to: '' })).toEqual({ subjectId: undefined, levelId: undefined, from: undefined, to: undefined });
    expect(aggregateQuery(progressQuerySchema.parse({ from: '2026-11-01', to: '2026-11-12' }))).toMatchObject({ from: '2026-11-01T00:00:00.000Z', to: '2026-11-12T23:59:59.999Z' });
  });
  it('uses only named scoped metadata, never opaque ids or a complete-curriculum denominator', () => {
    expect(filterOptions([set])).toEqual({ subjects: [{ id: set.subjectLevel.subject.documentId, label: 'Mathematics' }], levels: [] });
    expect(filterOptions([{ ...set, subjectLevel: { ...set.subjectLevel, subject: { documentId: 'k'.repeat(24) } } }])).toEqual({ subjects: [], levels: [] });
    expect(filterOptions([set, set]).subjects).toHaveLength(1);
  });
  it('refuses unknown shapes, invalid dates, out-of-unit values and contradictory evidence', () => {
    // Item 4: a point without its named test or subject-level is refused, never matched by date or score.
    const { test: _test, ...untested } = point(10, 75); const { subjectLevel: _level, ...unlevelled } = point(10, 75);
    for (const row of [point(10, -1), point(10, 101), { ...point(10, 75), date: '2026-02-30T00:00:00Z' }, { ...point(10, 75), totalPoints: 0 }, { ...point(10, 75), student: 'foreign' }, { date: point(10, 75).date }, untested, unlevelled]) expect(trendResponseSchema.safeParse({ data: [row] }).success).toBe(false);
    const row = { knowledgePointId: 'k'.repeat(24), knowledgePoint: kp, correct: 1, total: 2, mastery: 0.5 };
    for (const data of [[{ ...row, mastery: 50 }], [{ ...row, correct: 3 }], [{ ...row, total: 0 }], [{ ...row, mastery: null }], [row, row], [{ ...row, name: 'foreign' }]]) expect(masteryResponseSchema.safeParse({ data }).success).toBe(false);
    for (const data of [{ count: 0, meanScore: 0 }, { count: 1, meanScore: null }, { count: -1, meanScore: 0 }, { count: 1, meanScore: 101 }]) expect(statsResponseSchema.safeParse({ data }).success).toBe(false);
    for (const score of [0, 100, null]) expect(trendResponseSchema.safeParse({ data: [point(10, score)] }).success).toBe(true);
    expect(statsResponseSchema.safeParse({ data: { count: 0, meanScore: null } }).success).toBe(true);
    for (const [correct, total, mastery] of [[0, 0, null], [0, 1, 0], [1, 1, 1]] as const) expect(masteryResponseSchema.safeParse({ data: [{ knowledgePointId: 'k'.repeat(24), knowledgePoint: kp, correct, total, mastery }] }).success).toBe(true);
  });
});

const topic = (key: string, correct: number, total: number, title = `Topic ${key}`, subject: string | null = 'j'): MasteryRow => ({ knowledgePointId: key.repeat(24), knowledgePoint: { title, code: 'RAW', subject: subject ? { documentId: subject.repeat(24), name: 'Mathematics' } : null }, correct, total, mastery: total ? correct / total : null });
describe('topicSummary (P16-02, UI16-14)', () => {
  it('ranks three weakest by accuracy, then observations, then title; three strongest from the rest', () => {
    const rows = [topic('a', 1, 2), topic('b', 0, 4), topic('c', 0, 1), topic('d', 3, 3), topic('e', 4, 5), topic('f', 2, 2), topic('g', 0, 0)];
    const { weakest, strongest } = topicSummary(rows);
    expect(weakest.map(row => row.id[0])).toEqual(['b', 'c', 'a']);
    expect(strongest.map(row => row.id[0])).toEqual(['d', 'f', 'e']);
  });
  it('ties break by observation count, then title, then id', () => {
    const { weakest } = topicSummary([topic('b', 1, 2, 'Same'), topic('a', 1, 2, 'Same'), topic('c', 2, 4, 'Zed'), topic('d', 2, 4, 'Alpha')]);
    expect(weakest.map(row => row.id[0])).toEqual(['d', 'c', 'a']);
  });
  it('one observed topic appears only under Topics to practise; unobserved topics never fill a section', () => {
    expect(topicSummary([topic('a', 1, 1), topic('b', 0, 0)])).toMatchObject({ weakest: [{ id: 'a'.repeat(24) }], strongest: [] });
    expect(topicSummary([topic('a', 0, 0)])).toEqual({ weakest: [], strongest: [] });
  });
  it('links with the subject and only a verified level; a missing name or subject gives no link and no raw code', () => {
    const [named, unnamed, subjectless] = topicSummary([topic('a', 0, 2), topic('b', 0, 3, '  '), topic('c', 0, 4, 'Loose', null)]).weakest.sort((x, y) => x.id < y.id ? -1 : 1);
    expect(named.href).toBe(`/practice/${'j'.repeat(24)}?knowledgePointId=${'a'.repeat(24)}`);
    expect(topicSummary([topic('a', 0, 2)], 'v'.repeat(24)).weakest[0].href).toBe(`/practice/${'j'.repeat(24)}?levelId=${'v'.repeat(24)}&knowledgePointId=${'a'.repeat(24)}`);
    expect(unnamed).toMatchObject({ correct: 0, total: 3 }); expect(unnamed.title).toBeUndefined(); expect(unnamed.href).toBeUndefined();
    expect(subjectless.href).toBeUndefined(); expect(JSON.stringify([named, unnamed, subjectless])).not.toContain('RAW');
  });
  it('states counts honestly, singular for one answer', () => {
    expect(answersText({ correct: 3, total: 4 })).toBe('3 right out of 4 answers'); expect(answersText({ correct: 1, total: 1 })).toBe('1 right out of 1 answer');
  });
});
describe('subjectTrends (P16-13)', () => {
  it('groups by subject, keeps same-instant tests apart in a stable order, and never merges by score', () => {
    const trends = subjectTrends([point(12, 50, 'b'.repeat(24)), point(12, 50, 'a'.repeat(24)), point(10, null), point(11, 80, 'c'.repeat(24), 'English')]);
    expect(trends.map(trend => trend.subject)).toEqual(['English', 'Mathematics']);
    expect(trends[1].points.map(row => row.test.documentId[0])).toEqual(['n', 'a', 'b']);
    expect(trends[1].points.map(row => row.score)).toEqual([null, 50, 50]);
  });
});
