import type { Criterion, Question } from './types';

/* Scoring rules shared by the seed, the player and the result pages. */

export type Outcome = 'RIGHT' | 'WRONG' | 'UNANSWERED';

export function outcomeOf(q: Question, chosen?: number[]): Outcome {
  if (!chosen || chosen.length === 0) return 'UNANSWERED';
  const a = [...chosen].sort((x, y) => x - y).join(',');
  const b = [...q.correct].sort((x, y) => x - y).join(',');
  return a === b ? 'RIGHT' : 'WRONG';
}

/** Whole question or nothing, as in the product */
export function scoreAnswers(qs: Question[], answers: Record<string, number[]>) {
  let points = 0;
  let max = 0;
  for (const q of qs) {
    max += q.points;
    if (outcomeOf(q, answers[q.id]) === 'RIGHT') points += q.points;
  }
  const pct = max ? Math.round((points / max) * 10000) / 100 : 0;
  return { points, max, pct };
}

export function rubricMax(criteria: Criterion[]) {
  return criteria.reduce((s, c) => s + Math.max(...c.tiers.map((t) => t.points)), 0);
}

export function rubricScore(criteria: Criterion[], rubric: Record<string, number>) {
  return criteria.reduce((s, c) => s + (rubric[c.id] ?? 0), 0);
}

export function rubricComplete(criteria: Criterion[], rubric: Record<string, number>) {
  return criteria.every((c) => rubric[c.id] != null);
}

/** Apply a tutor's corrections to a text */
export function applyFixes(text: string, fixes: [string, string][]) {
  return fixes.reduce((t, [a, b]) => t.split(a).join(b), text);
}

export function wordCount(text: string) {
  const m = text.trim().match(/\S+/g);
  return m ? m.length : 0;
}
