import { describe, expect, it } from 'vitest';
import { set } from '@/features/practice/practice-test-data';
import { aggregateQuery, progressQuerySchema, masteryResponseSchema, trendResponseSchema, statsResponseSchema } from './progress-schema';
import { filterOptions, knowledgePointLabel, masteryText, percentageText, trendGeometry } from './progress-model';
const point = (day: number, score: number | null) => ({ date: `2026-11-${day}T09:00:00Z`, score, totalPoints: 10 });
describe('progress aggregate meaning', () => {
  it('keeps percentages, ratios, no evidence and zero distinct', () => {
    expect(percentageText(0)).toBe('0%'); expect(percentageText(75)).toBe('75%'); expect(percentageText(null)).toBe('No evidence');
    expect(masteryText({ knowledgePointId: 'k'.repeat(24), correct: 3, total: 4, mastery: 0.75 })).toBe('75%');
    expect(masteryText({ knowledgePointId: 'k'.repeat(24), correct: 0, total: 4, mastery: 0 })).toBe('0%');
    expect(masteryText({ knowledgePointId: 'k'.repeat(24), correct: 0, total: 0, mastery: null })).toBe('No answer evidence yet');
    expect(knowledgePointLabel(0)).toBe('Knowledge point name unavailable (row 1)');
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
    for (const row of [point(10, -1), point(10, 101), { ...point(10, 75), date: '2026-02-30T00:00:00Z' }, { ...point(10, 75), totalPoints: 0 }, { ...point(10, 75), student: 'foreign' }, { date: point(10, 75).date }]) expect(trendResponseSchema.safeParse({ data: [row] }).success).toBe(false);
    const row = { knowledgePointId: 'k'.repeat(24), correct: 1, total: 2, mastery: 0.5 };
    for (const data of [[{ ...row, mastery: 50 }], [{ ...row, correct: 3 }], [{ ...row, total: 0 }], [{ ...row, mastery: null }], [row, row], [{ ...row, name: 'foreign' }]]) expect(masteryResponseSchema.safeParse({ data }).success).toBe(false);
    for (const data of [{ count: 0, meanScore: 0 }, { count: 1, meanScore: null }, { count: -1, meanScore: 0 }, { count: 1, meanScore: 101 }]) expect(statsResponseSchema.safeParse({ data }).success).toBe(false);
    for (const score of [0, 100, null]) expect(trendResponseSchema.safeParse({ data: [point(10, score)] }).success).toBe(true);
    expect(statsResponseSchema.safeParse({ data: { count: 0, meanScore: null } }).success).toBe(true);
    for (const [correct, total, mastery] of [[0, 0, null], [0, 1, 0], [1, 1, 1]] as const) expect(masteryResponseSchema.safeParse({ data: [{ knowledgePointId: 'k'.repeat(24), correct, total, mastery }] }).success).toBe(true);
  });
});
