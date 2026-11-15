import { describe, expect, it } from 'vitest';
import { homeworkResponseSchema, homeworksResponseSchema, writingQuerySchema, writingRouteQuerySchema } from './writing-schema';
const id = 'a'.repeat(24);
describe('writing discovery schemas', () => {
  it('uses documented defaults and supported filters', () => {
    expect(writingQuerySchema.parse({})).toEqual({ page: 1, pageSize: 25 });
    expect(writingRouteQuerySchema.parse({ page: '2', pageSize: '100', classId: id })).toEqual({ page: 2, pageSize: 100, classId: id });
  });
  it.each([{ page: 0 }, { page: 1.5 }, { pageSize: 101 }, { classId: '../private' }, { homeworkId: id }])('rejects invalid service query %j', query => {
    expect(writingQuerySchema.safeParse(query).success).toBe(false);
  });
  it.each([{ page: ['1', '2'] }, { page: '1e2' }, { page: '9007199254740992' }, { pageSize: '-1' }, { classId: ['a', 'b'] }])('rejects malformed route query %j', query => {
    expect(writingRouteQuerySchema.safeParse(query).success).toBe(false);
  });
  it('retains complete prompt, dates, criteria and supplied own parent references only', () => {
    const row = homeworkResponseSchema.parse({ data: { documentId: id, promptText: '<script>plain text</script>\n' + 'Writing '.repeat(1000), dueDate: '2026-11-12T12:00:00Z', criteria: [{ name: 'Ideas', tiers: [{ points: 0, description: 'Begin here' }] }], submissions: [{ documentId: 'b'.repeat(24), writingHomework: { documentId: id }, submissionText: 'essay secret', aiDraftFeedback: undefined, tutorFeedback: 'review secret' }] } }).data;
    // Tutor-only attributes disqualify the nested row even if undefined.
    expect(row.submissions).toEqual([]);
    expect(row.promptText).toContain('<script>plain text</script>');
    expect(row.criteria?.[0].tiers?.[0].points).toBe(0);
    const own = homeworkResponseSchema.parse({ data: { documentId: id, submissions: [{ documentId: 'b'.repeat(24), submissionStatus: 'DRAFT', writingHomework: { documentId: id }, submissionText: 'essay secret' }, { documentId: 'c'.repeat(24), writingHomework: { documentId: 'd'.repeat(24) } }] } }).data;
    expect(own.submissions).toEqual([{ documentId: 'b'.repeat(24), submissionStatus: 'DRAFT', writingHomework: { documentId: id }, href: '/submissions/' + 'b'.repeat(24) }]);
    expect(JSON.stringify(own)).not.toContain('essay secret');
  });
  it('does not forward private media URLs or foreign Tutor submissions', () => {
    const row = homeworkResponseSchema.parse({ data: { documentId: id, promptImage: { documentId: 'b'.repeat(24), downloadUrl: '/private/path' }, submissions: [{ documentId: 'c'.repeat(24), student: { documentId: 'd'.repeat(24) }, submissionText: 'foreign secret' }] } }).data;
    expect(row.promptImage).toEqual({ required: true, documentId: 'b'.repeat(24), name: undefined });
    expect(row.submissions).toEqual([]);
    expect(JSON.stringify(row)).not.toContain('secret');
    expect(JSON.stringify(row)).not.toContain('/private/path');
  });
  it.each([{ documentId: '../private' }, { documentId: id, dueDate: 'yesterday' }, { documentId: id, submissions: [{ documentId: 'bad' }] }, { documentId: id, criteria: [{ tiers: [{ points: '10' }] }] }])('refuses malformed supplied content %j', data => {
    expect(homeworkResponseSchema.safeParse({ data }).success).toBe(false);
  });
  it('bounds collections rather than accepting a fetch-all payload', () => {
    expect(homeworksResponseSchema.safeParse({ data: Array.from({ length: 101 }, () => ({ documentId: id })) }).success).toBe(false);
    expect(homeworksResponseSchema.parse({ data: [] }).data).toEqual([]);
  });
});
