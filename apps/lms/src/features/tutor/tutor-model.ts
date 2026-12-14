import type { BadgeTone } from '@/components/ui/badge';
import type { Gradebook, GradebookCell, GradebookColumn, TutoredStudent } from './tutor-schema';

/* Pure Tutor presentation rules (UI17-05 to UI17-07, UI17-13). No JSX, no transport. */
export type CellView = { label: string; tone: BadgeTone; href?: string; rank: number };
const KIND_LABEL: Record<GradebookColumn['kind'], string> = { WRITING_HOMEWORK: 'Writing', ONLINE_TEST: 'Test', OFFLINE_TEST: 'Offline test' };
export const columnKindLabel = (column: GradebookColumn) => KIND_LABEL[column.kind];

/** UI17-06: text always carries the state; a ratio only when its maximum is known; no fabricated value. */
export function cellView(cell: GradebookCell | undefined, column: GradebookColumn): CellView {
  if (!cell) return { label: 'Unavailable', tone: 'neutral', rank: 9 };
  switch (cell.state) {
    case 'NOT_SUBMITTED': return { label: 'Not submitted', tone: 'warning', rank: 0 };
    case 'NOT_STARTED': return { label: 'Not started', tone: 'warning', rank: 0 };
    case 'MISSED': return { label: 'Missed', tone: 'destructive', rank: 0 };
    case 'IN_PROGRESS': return { label: 'In progress', tone: 'info', rank: 1 };
    case 'OFFLINE': return { label: 'Offline', tone: 'neutral', rank: 4 };
    case 'TO_MARK': return { label: 'To mark', tone: 'neutral', rank: 2, href: `/marking/${cell.submissionId}` };
    case 'READY_TO_PUBLISH': return { label: 'Ready to publish', tone: 'info', rank: 2, href: `/marking/${cell.submissionId}` };
    case 'PUBLISHED': return { label: cell.finalScore !== null && column.maxPoints !== null ? `${cell.finalScore} out of ${column.maxPoints}` : 'Published',
      tone: 'success', rank: 3, href: `/marking/${cell.submissionId}` };
    case 'SUBMITTED': return { label: cell.score !== null ? `${Math.round(cell.score * 10) / 10}%` : 'Submitted', tone: 'success', rank: 3 };
  }
}

export type RosterGroup = { heading: string; rows: { studentId: string; name: string; cell: CellView }[] };
const GROUPS = ['Not done', 'In progress', 'Waiting for you', 'Done', 'Offline'] as const;
/** UI17-05: who is behind first, then in progress, then work waiting for the Tutor, then done. Names sort within a group. */
export function rosterGroups(gradebook: Gradebook, columnId: string): RosterGroup[] {
  const column = gradebook.data.columns.find(entry => entry.columnId === columnId);
  if (!column) return [];
  const groups = new Map<number, RosterGroup['rows']>();
  for (const row of gradebook.data.rows) {
    const cell = cellView(row.cells.find(entry => entry.columnId === columnId), column);
    const rank = Math.min(cell.rank, 4);
    groups.set(rank, [...(groups.get(rank) ?? []), { studentId: row.student.documentId, name: row.student.displayName?.trim() || 'Student name unavailable', cell }]);
  }
  return [...groups.entries()].sort(([a], [b]) => a - b)
    .map(([rank, rows]) => ({ heading: GROUPS[rank]!, rows: rows.sort((a, b) => a.name.localeCompare(b.name, 'en-AU')) }));
}

export type HistoryRow = { submissionId: string; title: string; score: string; releasedAt: string | null };
/** UI17-13: the Student's other published writing in the same class, newest first. */
export function earlierMarks(student: TutoredStudent, homeworkId: string, submissionId: string): { className?: string; rows: HistoryRow[] } {
  const shared = student.classes.find(entry => entry.columns.some(column => column.columnId === homeworkId));
  if (!shared) return { rows: [] };
  const rows = shared.columns.flatMap((column, index) => {
    const cell = shared.cells[index];
    if (column.kind !== 'WRITING_HOMEWORK' || cell?.columnId !== column.columnId || cell.state !== 'PUBLISHED' || cell.submissionId === submissionId) return [];
    return [{ submissionId: cell.submissionId, title: column.title.trim() || 'Homework title unavailable', score: cellView(cell, column).label, releasedAt: cell.releasedAt }];
  }).sort((a, b) => (b.releasedAt ?? '').localeCompare(a.releasedAt ?? ''));
  return { className: shared.class.name, rows };
}
