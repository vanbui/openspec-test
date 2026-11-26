import type { WorkKind, WorkStatus } from '@/components/page/work-list';
import type { Announcement } from '@/features/announcements/announcement-service';
import type { TestSummary } from '@/features/tests/test-schema';
import { testWindow } from '@/features/tests/test-schema';
import type { Homework } from '@/features/writing/writing-schema';
import { homeworkOverdue, homeworkProgress } from '@/features/writing/homework-status';
import { dayMs } from '@/lib/format';

/** A plain model: no score, feedback, correction or essay text ever enters it (P13-03). */
export type NextUpItem = {
  key: string; kind: WorkKind; title: string; href: string; context?: string;
  date?: { prefix: string; value: string }; status: WorkStatus;
};
export type NextUpSources = {
  homeworks?: Homework[];
  tests?: TestSummary[];
  announcements?: { classId: string; classTitle: string; rows: Announcement[] }[];
};

export const NEXT_UP_LIMIT = 6;
export const FEEDBACK_WINDOW_DAYS = 14;
export const ANNOUNCEMENT_WINDOW_DAYS = 7;
const kindOrder: Partial<Record<WorkKind, number>> = { feedback: 0, homework: 1, test: 2, announcement: 3 };

function time(value: string | undefined) {
  const parsed = value ? Date.parse(value) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : undefined;
}

/** Next up for a Student: homework to do, open tests, feedback newly published and new announcements (UIX-10). */
export function selectNextUp(sources: NextUpSources, now: Date): NextUpItem[] {
  const at = now.getTime();
  const rows: (NextUpItem & { sortAt?: number })[] = [];
  for (const homework of sources.homeworks ?? []) {
    const title = homework.title?.trim() || 'Writing homework';
    const progress = homeworkProgress(homework);
    if (progress === 'not-started' || progress === 'draft') {
      const overdue = homeworkOverdue(homework, now);
      rows.push({ key: `homework:${homework.documentId}`, kind: 'homework', title, href: `/homework/${homework.documentId}`,
        ...(homework.dueDate ? { date: { prefix: 'Due', value: homework.dueDate } } : {}),
        status: overdue ? { label: 'Overdue', tone: 'warning' } : progress === 'draft' ? { label: 'Draft', tone: 'info' } : { label: 'Not started' },
        sortAt: time(homework.dueDate) });
    }
    for (const submission of homework.submissions) {
      const released = time(submission.releasedAt);
      if (released === undefined || released > at || at - released > FEEDBACK_WINDOW_DAYS * dayMs) continue;
      rows.push({ key: `feedback:${submission.documentId}`, kind: 'feedback', title, href: submission.href,
        date: { prefix: 'Published', value: submission.releasedAt! }, status: { label: 'Feedback ready', tone: 'success' }, sortAt: released });
    }
  }
  for (const test of sources.tests ?? []) {
    if (testWindow(test, now) !== 'open') continue;
    const due = test.dueDate ?? test.endDate;
    rows.push({ key: `test:${test.documentId}`, kind: 'test', title: test.title?.trim() || 'Assigned test', href: `/tests/${test.documentId}`,
      ...(due ? { date: { prefix: test.dueDate ? 'Due' : 'Ends', value: due } } : {}), status: { label: 'Open', tone: 'success' }, sortAt: time(due) });
  }
  for (const group of sources.announcements ?? []) {
    for (const row of group.rows) {
      const start = time(row.startDate), end = time(row.endDate);
      if (start === undefined || start > at || at - start > ANNOUNCEMENT_WINDOW_DAYS * dayMs || (end !== undefined && end < at)) continue;
      rows.push({ key: `announcement:${group.classId}:${row.documentId}`, kind: 'announcement', title: row.title?.trim() || 'Announcement',
        href: `/announcements/${row.documentId}?classId=${group.classId}`, context: group.classTitle,
        date: { prefix: 'Posted', value: row.startDate! }, status: { label: 'New', tone: 'info' }, sortAt: undefined });
    }
  }
  // Dated items first, soonest first; undated last; ties by kind then title. Feedback sorts by its release time.
  return rows.sort((a, b) => (a.sortAt ?? Infinity) - (b.sortAt ?? Infinity) || (kindOrder[a.kind] ?? 9) - (kindOrder[b.kind] ?? 9) || a.title.localeCompare(b.title))
    .slice(0, NEXT_UP_LIMIT).map(({ sortAt: _sortAt, ...item }) => item);
}
