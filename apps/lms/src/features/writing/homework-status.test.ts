import { describe, expect, it } from 'vitest';
import { homeworkProgress, homeworkStatuses } from './homework-status';

const now = new Date('2026-12-01T00:00:00Z');
const link = (extra: object) => ({ documentId: 's'.repeat(24), href: '/submissions/x', ...extra });

describe('homework status (P13-11)', () => {
  it('derives the Student state from their own submissions', () => {
    expect(homeworkProgress({ submissions: [] })).toBe('not-started');
    expect(homeworkProgress({ submissions: [link({ submissionStatus: 'DRAFT' })] })).toBe('draft');
    expect(homeworkProgress({ submissions: [link({ submissionStatus: 'SUBMITTED' })] })).toBe('submitted');
    expect(homeworkProgress({ submissions: [link({ submissionStatus: 'SUBMITTED', releasedAt: '2026-11-30T00:00:00Z' })] })).toBe('feedback-ready');
  });
  it('adds Overdue only to unsubmitted work past its due date', () => {
    expect(homeworkStatuses({ submissions: [], dueDate: '2026-11-30T00:00:00Z' }, now)).toEqual([{ label: 'Not started' }, { label: 'Overdue', tone: 'warning' }]);
    expect(homeworkStatuses({ submissions: [], dueDate: '2026-12-02T00:00:00Z' }, now)).toEqual([{ label: 'Not started' }]);
    expect(homeworkStatuses({ submissions: [link({ submissionStatus: 'SUBMITTED' })], dueDate: '2026-11-30T00:00:00Z' }, now)).toEqual([{ label: 'Submitted', tone: 'info' }]);
  });
});
