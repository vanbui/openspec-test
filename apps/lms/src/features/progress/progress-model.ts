
import { centreDateText } from '@/lib/format';
import type { PracticeSet } from '@/features/practice/practice-schema';
import type { KnowledgePointName, MasteryRow, TrendPoint } from './progress-schema';
import { practiceHref } from '@/features/practice/practice-links';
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
/** A knowledge point by title and code (STU-11, TUT-06); never its identifier. */
export function knowledgePointLabel(point: KnowledgePointName): string {
  const title = point.title.trim() || 'Untitled topic';
  const code = point.code?.trim();
  return code ? `${title} (${code})` : title;
}
/** Rows grouped by subject name, subjects and topics in alphabetical order; rows without a subject come last. */
export function groupBySubject<T extends { knowledgePoint: KnowledgePointName }>(rows: readonly T[]): { subject: string; rows: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const subject = row.knowledgePoint.subject?.name.trim() || '';
    groups.set(subject, [...(groups.get(subject) ?? []), row]);
  }
  const byLabel = (a: T, b: T) => knowledgePointLabel(a.knowledgePoint).localeCompare(knowledgePointLabel(b.knowledgePoint), 'en');
  return [...groups.entries()].sort(([a], [b]) => a === '' ? 1 : b === '' ? -1 : a.localeCompare(b, 'en'))
    .map(([subject, members]) => ({ subject: subject || 'Other topics', rows: [...members].sort(byLabel) }));
}
export function dateText(value: string): string { return centreDateText(value) ?? ''; }
/** Dates determine horizontal position; missing observations break the line. Ties keep the given (submitted) order. */
export function trendGeometry(rows: TrendPoint[]) {
  const ordered = [...rows].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const start = ordered.length ? Date.parse(ordered[0].date) : 0;
  const span = ordered.length ? Date.parse(ordered[ordered.length - 1].date) - start : 0;
  return ordered.map(row => ({ ...row, x: span === 0 ? 50 : 5 + 90 * (Date.parse(row.date) - start) / span, y: row.score === null ? null : 95 - row.score * 0.9 }));
}

/** UI16-14: a topic summary row; it never states a level the evidence does not carry. */
export type TopicSummaryRow = { id: string; title?: string; subject?: string; correct: number; total: number; href?: string };
const accuracy = (row: MasteryRow) => row.correct / row.total;
const tieBreak = (a: MasteryRow, b: MasteryRow) => b.total - a.total || a.knowledgePoint.title.trim().localeCompare(b.knowledgePoint.title.trim(), 'en') || (a.knowledgePointId < b.knowledgePointId ? -1 : a.knowledgePointId > b.knowledgePointId ? 1 : 0);
/**
 * P16-02 / UI16-14: up to three topics to practise (lowest accuracy first, then most observations, then title and id)
 * and up to three strongest from the rest (highest accuracy first, same ties). Unobserved and duplicate topics are left
 * out, so one observed topic appears only once, under Topics to practise. Practice links carry the subject and, only when
 * the filter verified it, the level; the destination asks for the level otherwise.
 */
export function topicSummary(rows: readonly MasteryRow[], levelId?: string): { weakest: TopicSummaryRow[]; strongest: TopicSummaryRow[] } {
  const seen = new Set<string>();
  const observed = rows.filter(row => row.total > 0 && !seen.has(row.knowledgePointId) && (seen.add(row.knowledgePointId), true));
  const weakest = [...observed].sort((a, b) => accuracy(a) - accuracy(b) || tieBreak(a, b)).slice(0, 3);
  const taken = new Set(weakest.map(row => row.knowledgePointId));
  const strongest = observed.filter(row => !taken.has(row.knowledgePointId)).sort((a, b) => accuracy(b) - accuracy(a) || tieBreak(a, b)).slice(0, 3);
  const present = (row: MasteryRow): TopicSummaryRow => {
    const title = row.knowledgePoint.title.trim() || undefined;
    const subjectId = row.knowledgePoint.subject?.documentId;
    const href = title && subjectId ? practiceHref({ subjectId, levelId, knowledgePointId: row.knowledgePointId }) : undefined;
    return { id: row.knowledgePointId, ...(title ? { title } : {}), ...(row.knowledgePoint.subject?.name.trim() ? { subject: row.knowledgePoint.subject.name.trim() } : {}), correct: row.correct, total: row.total, ...(href ? { href } : {}) };
  };
  return { weakest: weakest.map(present), strongest: strongest.map(present) };
}
export function answersText(row: Pick<TopicSummaryRow, 'correct' | 'total'>): string {
  return `${row.correct} right out of ${row.total} ${row.total === 1 ? 'answer' : 'answers'}`;
}

/** P16-13: one named test-score trend per subject, in submitted order; a point without its test or subject is never matched by date or score. */
export type SubjectTrend = { subjectId: string; subject: string; points: TrendPoint[] };
export function subjectTrends(rows: readonly TrendPoint[]): SubjectTrend[] {
  const groups = new Map<string, SubjectTrend>();
  for (const row of rows) {
    const subject = row.subjectLevel.subject;
    const group = groups.get(subject.documentId) ?? { subjectId: subject.documentId, subject: subject.name?.trim() || row.subjectLevel.displayName?.trim() || 'Subject name unavailable', points: [] };
    group.points.push(row);
    groups.set(subject.documentId, group);
  }
  for (const group of groups.values()) group.points.sort((a, b) => Date.parse(a.date) - Date.parse(b.date) || (a.test.documentId < b.test.documentId ? -1 : a.test.documentId > b.test.documentId ? 1 : 0));
  return [...groups.values()].sort((a, b) => a.subject.localeCompare(b.subject, 'en') || (a.subjectId < b.subjectId ? -1 : 1));
}
export function testTitle(point: TrendPoint): string { return point.test.title.trim() || 'Test name unavailable'; }
