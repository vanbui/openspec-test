import { classesOfStudent, isDue, isPast, practiceDue } from '@/lib/domain';
import { TODAY, TODAY_KEY, addDays, fmtShort, keyToIso } from '@/lib/format';
import type { DB, Question, SubjectLevel } from '@/lib/types';

/* Practice selections: which subjects a student can practise and which questions a session asks. */

/** Subject levels from the student's classes, current classes first */
export function studentSubjects(db: DB, studentId: string): (SubjectLevel & { past: boolean })[] {
  const out: (SubjectLevel & { past: boolean })[] = [];
  for (const c of classesOfStudent(db, studentId)) {
    if (out.some((s) => s.id === c.subjectLevelId)) continue;
    const sl = db.subjectLevels.find((s) => s.id === c.subjectLevelId);
    if (sl) out.push({ ...sl, past: isPast(c) });
  }
  return out;
}

export const questionById = (db: DB, id: string) => db.questions.find((q) => q.id === id);

/** Practice items due today for one subject level, oldest first */
export function dueIn(db: DB, studentId: string, subjectLevelId: string) {
  return practiceDue(db, studentId)
    .filter((p) => questionById(db, p.questionId)?.subjectLevelId === subjectLevelId)
    .sort((a, b) => (a.nextReviewAt ?? '').localeCompare(b.nextReviewAt ?? ''));
}

/** The pretend subject id for a deck of everything due, in every subject: /practice/all?review=due */
export const EVERY_SUBJECT = 'all';

/** Everything due across the student's subjects: subject by subject (current classes first), oldest first */
export function dueEverywhere(db: DB, studentId: string) {
  return studentSubjects(db, studentId).flatMap((s) => dueIn(db, studentId, s.id));
}

export type PracticeMode = 'due' | 'all' | 'topic';

export const SESSION_MAX = 10;

/**
  The questions for one session, fixed when it starts:
  due: everything due now in this subject; topic: that topic's questions;
  all: a mix from every topic. Due first, then questions not tried yet,
  then the ones whose next review is soonest.
*/
export function buildQueue(db: DB, studentId: string, subjectLevelId: string, mode: PracticeMode, topicId?: string): string[] {
  if (mode === 'due') {
    const due = subjectLevelId === EVERY_SUBJECT ? dueEverywhere(db, studentId) : dueIn(db, studentId, subjectLevelId);
    return due.slice(0, SESSION_MAX).map((p) => p.questionId);
  }
  const pool: Question[] = db.questions.filter(
    (q) => q.subjectLevelId === subjectLevelId && (mode !== 'topic' || (topicId != null && q.topicIds.includes(topicId))),
  );
  const item = (q: Question) => db.practice.find((p) => p.studentId === studentId && p.questionId === q.id);
  const rank = (q: Question) => {
    const p = item(q);
    if (!p) return 1;
    if (isDue(p)) return 0;
    return 2;
  };
  const next = (q: Question) => item(q)?.nextReviewAt ?? '';
  return [...pool]
    .sort((a, b) => rank(a) - rank(b) || next(a).localeCompare(next(b)) || a.id.localeCompare(b.id, 'en', { numeric: true }))
    .slice(0, SESSION_MAX)
    .map((q) => q.id);
}

/** "Back in 7 days" after a right answer; a wrong one is due again straight away */
export function comesBackText(correct: boolean, days: number) {
  if (!correct) {
    const hour = Number(new Intl.DateTimeFormat('en-AU', { hour: 'numeric', hour12: false, timeZone: 'Australia/Sydney' }).format(TODAY));
    return hour < 17 ? 'We’ll ask again later today' : 'This one comes back tomorrow';
  }
  if (days >= 90) return 'Back in 3 months';
  if (days >= 60) return 'Back in 2 months';
  if (days >= 30) return 'Back in a month';
  if (days === 14) return 'Back in 2 weeks';
  return `Back in ${days} days`;
}

/**
  What comes back when, soonest first: answers grouped by their interval
  (wrong ones together, then 7 days, 2 weeks ...), each with the day it
  falls on.
*/
export function comesBackGroups<T extends { correct: boolean; days: number }>(results: T[]) {
  const groups = new Map<number, T[]>();
  for (const r of results) {
    const key = r.correct ? r.days : 0;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([days, items]) => ({
      days,
      label: comesBackText(days > 0, days),
      /** "12 Dec", or nothing for the same day */
      date: days > 0 ? fmtShort(keyToIso(addDays(TODAY_KEY, days))) : null,
      items,
    }));
}
