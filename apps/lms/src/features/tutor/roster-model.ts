import type { GradebookCell, GradebookColumn } from './tutor-schema';

/** One current tutored class, read to completion from the Phase 17 gradebook (P18-19 to P18-22). */
export type ClassRoster = {
  classId: string; className: string; columns: GradebookColumn[];
  rows: { student: { documentId: string; displayName?: string }; cells: GradebookCell[] }[];
};
export type FollowUp = { missedTests: number; overdueHomework: number };
export type FollowUpRow = { studentId: string; name: string; classId: string; className: string; reasons: FollowUp; total: number };
export type DirectoryRow = { studentId: string; name: string; classes: { classId: string; className: string }[]; reasons: FollowUp };

export const studentName = (student: { displayName?: string }) => student.displayName?.trim() || 'Student';

/** A Student needs following up for a missed test, or for writing not submitted after its due time. */
export function followUpFor(columns: readonly GradebookColumn[], cells: readonly GradebookCell[], now: Date): FollowUp {
  const due = new Map(columns.map(column => [column.columnId, column]));
  let missedTests = 0, overdueHomework = 0;
  for (const cell of cells) {
    const column = due.get(cell.columnId);
    if (!column) continue;
    if (cell.state === 'MISSED') missedTests++;
    else if (cell.state === 'NOT_SUBMITTED' && column.kind === 'WRITING_HOMEWORK' && column.dueAt !== null && Date.parse(column.dueAt) < now.getTime()) overdueHomework++;
  }
  return { missedTests, overdueHomework };
}

export function reasonText(reasons: FollowUp): string {
  return [reasons.missedTests ? `${reasons.missedTests} missed ${reasons.missedTests === 1 ? 'test' : 'tests'}` : undefined,
    reasons.overdueHomework ? `${reasons.overdueHomework} overdue homework` : undefined].filter(Boolean).join(', ');
}

const byName = (a: { name: string; studentId: string }, b: { name: string; studentId: string }) => a.name.localeCompare(b.name, 'en-AU') || (a.studentId < b.studentId ? -1 : a.studentId > b.studentId ? 1 : 0);

/** One row per Student per class with any reason, most reasons first, then by name. */
export function followUpRows(rosters: readonly ClassRoster[], now: Date): FollowUpRow[] {
  const rows: FollowUpRow[] = [];
  for (const roster of rosters) for (const row of roster.rows) {
    const reasons = followUpFor(roster.columns, row.cells, now);
    const total = reasons.missedTests + reasons.overdueHomework;
    if (total > 0) rows.push({ studentId: row.student.documentId, name: studentName(row.student), classId: roster.classId, className: roster.className, reasons, total });
  }
  return rows.sort((a, b) => b.total - a.total || byName(a, b) || a.className.localeCompare(b.className, 'en-AU'));
}

/** Every Student once, with each shared class and their reasons summed across those classes. */
export function studentDirectory(rosters: readonly ClassRoster[], now: Date): DirectoryRow[] {
  const people = new Map<string, DirectoryRow>();
  for (const roster of rosters) for (const row of roster.rows) {
    const reasons = followUpFor(roster.columns, row.cells, now);
    const entry = people.get(row.student.documentId) ?? { studentId: row.student.documentId, name: studentName(row.student), classes: [], reasons: { missedTests: 0, overdueHomework: 0 } };
    entry.classes.push({ classId: roster.classId, className: roster.className });
    entry.reasons = { missedTests: entry.reasons.missedTests + reasons.missedTests, overdueHomework: entry.reasons.overdueHomework + reasons.overdueHomework };
    people.set(row.student.documentId, entry);
  }
  return [...people.values()].sort(byName);
}

export const needsFollowUp = (reasons: FollowUp) => reasons.missedTests + reasons.overdueHomework > 0;

/** The test columns of each class, in module order as the gradebook gives them. */
export function classTests(rosters: readonly ClassRoster[]) {
  return rosters.map(roster => ({ classId: roster.classId, className: roster.className,
    tests: roster.columns.filter(column => column.kind !== 'WRITING_HOMEWORK') }));
}
