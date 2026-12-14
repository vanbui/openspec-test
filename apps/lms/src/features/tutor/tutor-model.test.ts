import { describe, expect, it } from 'vitest';
import { cellView, earlierMarks, rosterGroups } from './tutor-model';
import type { Gradebook, GradebookColumn, TutoredStudent } from './tutor-schema';
import { releasedFeedback } from '@/features/writing/released-feedback';
import { markingQueueHref, markingQueueContext, markingReturnQuerySchema } from '@/features/marking/marking-schema';

const id = (c: string) => c.repeat(24);
const writing: GradebookColumn = { columnId: id('h'), kind: 'WRITING_HOMEWORK', title: 'Recount', moduleId: id('m'), dueAt: null, maxPoints: 4 };
const quiz: GradebookColumn = { columnId: id('t'), kind: 'ONLINE_TEST', title: 'Quiz', moduleId: id('m'), dueAt: null, maxPoints: 5 };

describe('Tutor presentation (UI17-05 to UI17-07)', () => {
  it('names every state in text and never fabricates a ratio', () => {
    expect(cellView({ columnId: writing.columnId, state: 'PUBLISHED', submissionId: id('s'), finalScore: 3, releasedAt: null }, writing)).toMatchObject({ label: '3 out of 4', href: `/marking/${id('s')}` });
    expect(cellView({ columnId: writing.columnId, state: 'PUBLISHED', submissionId: id('s'), finalScore: 3, releasedAt: null }, { ...writing, maxPoints: null }).label).toBe('Published');
    expect(cellView({ columnId: quiz.columnId, state: 'SUBMITTED', score: null, submittedAt: null }, quiz).label).toBe('Submitted');
    expect(cellView({ columnId: writing.columnId, state: 'NOT_SUBMITTED' }, writing).label).toBe('Not submitted');
    expect(cellView({ columnId: writing.columnId, state: 'NOT_SUBMITTED' }, writing).href).toBeUndefined();
    expect(cellView(undefined, writing).label).toBe('Unavailable');
  });
  it('groups the roster with who is behind first and names sorted within a group', () => {
    const gradebook: Gradebook = { data: { class: { documentId: id('a'), name: 'A' }, columns: [writing], rows: [
      { student: { documentId: id('b'), displayName: 'Zed' }, cells: [{ columnId: writing.columnId, state: 'TO_MARK', submissionId: id('s'), submittedAt: null }] },
      { student: { documentId: id('c'), displayName: 'Bea' }, cells: [{ columnId: writing.columnId, state: 'NOT_SUBMITTED' }] },
      { student: { documentId: id('d'), displayName: 'Ann' }, cells: [{ columnId: writing.columnId, state: 'NOT_SUBMITTED' }] },
    ] }, meta: { pagination: { page: 1, pageSize: 100, pageCount: 1, total: 3 } } };
    expect(rosterGroups(gradebook, writing.columnId).map(group => [group.heading, group.rows.map(row => row.name)])).toEqual([['Not done', ['Ann', 'Bea']], ['Waiting for you', ['Zed']]]);
    expect(rosterGroups(gradebook, id('x'))).toEqual([]);
  });
  it('lists only other published writing of the same class, newest first', () => {
    const other: GradebookColumn = { ...writing, columnId: id('i'), title: 'Narrative' };
    const student: TutoredStudent = { student: { documentId: id('p') }, testResults: [], classes: [{ class: { documentId: id('a'), name: 'Class A', subjectLevel: null }, columns: [writing, other, quiz], cells: [
      { columnId: writing.columnId, state: 'PUBLISHED', submissionId: id('s'), finalScore: 3, releasedAt: '2026-01-02T00:00:00.000Z' },
      { columnId: other.columnId, state: 'PUBLISHED', submissionId: id('r'), finalScore: 2, releasedAt: '2026-01-03T00:00:00.000Z' },
      { columnId: quiz.columnId, state: 'SUBMITTED', score: 50, submittedAt: null }] }] };
    expect(earlierMarks(student, writing.columnId, id('s'))).toEqual({ className: 'Class A', rows: [{ submissionId: id('r'), title: 'Narrative', score: '2 out of 4', releasedAt: '2026-01-03T00:00:00.000Z' }] });
    expect(earlierMarks(student, id('z'), id('s'))).toEqual({ rows: [] });
  });
});

describe('amendments reach the Student only with the release (UI17-16)', () => {
  const base = { documentId: id('s'), submissionText: 'x', submissionStatus: 'SUBMITTED' as const, writingHomework: { documentId: id('h') }, releasedAt: '2026-01-02T00:00:00.000Z' };
  it('shows the update and note from version 2', () => {
    expect(releasedFeedback({ ...base, markVersion: 2, amendedAt: '2026-01-05T00:00:00.000Z', amendmentNote: ' Score corrected. ' })).toMatchObject({ amendment: { at: '2026-01-05T00:00:00.000Z', note: 'Score corrected.' } });
    expect(releasedFeedback({ ...base, markVersion: 1 })).not.toHaveProperty('amendment');
  });
});

describe('queue intent (UI17-08, UI17-11)', () => {
  it('omits defaults, keeps filters only with a class and carries context without paging', () => {
    expect(markingQueueHref({ page: 1, state: 'to-mark', sort: 'submitted-asc' })).toBe('/marking');
    expect(markingQueueHref({ classId: id('a'), homeworkId: id('h'), state: 'published', sort: 'due-asc', page: 2 })).toBe(`/marking?page=2&classId=${id('a')}&state=published&homeworkId=${id('h')}&sort=due-asc`);
    expect(markingQueueHref({ homeworkId: id('h') })).toBe('/marking');
    expect(markingQueueContext({ page: 3, classId: id('a'), state: 'ready-to-publish' })).toEqual({ classId: id('a'), state: 'ready-to-publish', homeworkId: undefined, studentId: undefined, sort: undefined });
    expect(markingReturnQuerySchema.safeParse({ homeworkId: id('h') }).success).toBe(false);
    expect(markingReturnQuerySchema.safeParse({ state: 'everything' }).success).toBe(false);
  });
});
