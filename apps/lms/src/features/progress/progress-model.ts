import type { PracticeSet } from '@/features/practice/practice-schema';
import type { MasteryRow, TrendPoint } from './progress-schema';
export type FilterOption = { id: string; label: string };
export function filterOptions(sets: PracticeSet[]) {
  const subjects = new Map<string, string>();
  const levels = new Map<string, string>();
  for (const { subjectLevel: pair } of sets) {
    if (pair.subject.name?.trim()) subjects.set(pair.subject.documentId, pair.subject.name);
    if (pair.level?.name?.trim()) levels.set(pair.level.documentId, pair.level.name);
  }
  const options = (map: Map<string, string>): FilterOption[] => [...map].map(([id, label]) => ({ id, label }));
  return { subjects: options(subjects), levels: options(levels) };
}
export function percentageText(value: number | null): string { return value === null ? 'No evidence' : `${value}%`; }
export function masteryText(row: MasteryRow): string { return row.mastery === null ? 'No answer evidence yet' : `${Math.round(row.mastery * 100)}%`; }
/** Names are not supplied with this evidence, so rows are numbered rather than labelled "unavailable" (P13-15). */
export function knowledgePointLabel(index: number): string { return `Knowledge point ${index + 1}`; }
export function dateText(value: string): string { return new Date(value).toISOString().replace('T', ' ').replace('Z', ' UTC'); }
/** Dates determine horizontal position; missing observations break the line. */
export function trendGeometry(rows: TrendPoint[]) {
  const ordered = [...rows].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const start = ordered.length ? Date.parse(ordered[0].date) : 0;
  const span = ordered.length ? Date.parse(ordered[ordered.length - 1].date) - start : 0;
  return ordered.map(row => ({ ...row, x: span === 0 ? 50 : 5 + 90 * (Date.parse(row.date) - start) / span, y: row.score === null ? null : 95 - row.score * 0.9 }));
}
