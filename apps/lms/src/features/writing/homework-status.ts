import type { WorkStatus } from '@/components/page/work-list';
import type { Homework } from './writing-schema';

export type HomeworkProgress = 'not-started' | 'draft' | 'submitted' | 'feedback-ready';

/** The Student's own state for one homework, from their own submissions on the row (P13-11). */
export function homeworkProgress(homework: Pick<Homework, 'submissions'>): HomeworkProgress {
  const rows = homework.submissions;
  if (rows.some(row => row.releasedAt)) return 'feedback-ready';
  if (rows.some(row => row.submissionStatus === 'SUBMITTED')) return 'submitted';
  if (rows.length) return 'draft';
  return 'not-started';
}

export function homeworkOverdue(homework: Pick<Homework, 'submissions' | 'dueDate'>, now: Date): boolean {
  const due = homework.dueDate ? Date.parse(homework.dueDate) : Number.NaN;
  const progress = homeworkProgress(homework);
  return Number.isFinite(due) && due < now.getTime() && (progress === 'not-started' || progress === 'draft');
}

const labels: Record<HomeworkProgress, WorkStatus> = {
  'not-started': { label: 'Not started' },
  draft: { label: 'Draft', tone: 'info' },
  submitted: { label: 'Submitted', tone: 'info' },
  'feedback-ready': { label: 'Feedback ready', tone: 'success' },
};

export function homeworkStatuses(homework: Pick<Homework, 'submissions' | 'dueDate'>, now: Date): WorkStatus[] {
  const statuses = [labels[homeworkProgress(homework)]];
  if (homeworkOverdue(homework, now)) statuses.push({ label: 'Overdue', tone: 'warning' });
  return statuses;
}
