import {
  availability,
  availabilityBadge,
  byUrgency,
  classById,
  workFor,
  type Availability,
  type Badge,
  type WorkItem,
} from '@/lib/domain';
import { daysFromToday, fmtDate, fmtShort, fmtTime, fmtWeekdayShort, TODAY_KEY, dayKey } from '@/lib/format';
import type { Class, DB, Homework, Test } from '@/lib/types';

/*
  One row model for every work list (To do, Homework, Tests, Results and the
  parent's view of a child): the shared WorkItem plus the record behind it,
  so a list can show availability, duration or feedback without a second
  lookup in every cell.
*/

export type WorkRowModel = {
  w: WorkItem;
  cls: Class;
  hw?: Homework;
  test?: Test;
  av?: Availability;
};

/** Open work most urgent first, then finished work, most recent first */
function listOrder(a: WorkItem, b: WorkItem) {
  if (a.open !== b.open) return a.open ? -1 : 1;
  if (a.open) return byUrgency(a, b);
  return (b.resultAt ?? b.due).localeCompare(a.resultAt ?? a.due);
}

export function workRows(db: DB, studentId: string, opts: { includePast?: boolean } = {}): WorkRowModel[] {
  return workFor(db, studentId, opts)
    .sort(listOrder)
    .map((w) => {
      const cls = classById(db, w.classId)!;
      if (w.kind === 'homework') return { w, cls, hw: db.homework.find((h) => h.id === w.id) };
      const test = db.tests.find((t) => t.id === w.id)!;
      return { w, cls, test, av: availability(test) };
    });
}

/** Verb-first action for a work item, the same words on every list */
export function actionText(w: WorkItem) {
  if (w.kind === 'homework') return w.action === 'View' ? 'View writing' : w.action;
  switch (w.action) {
    case 'Start':
      return 'Start test';
    case 'Resume':
      return 'Resume test';
    case 'See result':
      return 'See result';
    default:
      return 'View test';
  }
}

export const kindText = { homework: 'Writing', test: 'Online test' } as const;

/**
  Second badge for an online test, only where it adds something: "Opens
  10 Dec" before the window, and on the tests list Open or Closed too.
*/
export function secondBadge(r: WorkRowModel, all = false): Badge | null {
  if (!r.test || r.av === 'OFFLINE') return null;
  const label = r.w.badge.label;
  if (label === 'Submitted' || label === 'Missed') return null;
  if (r.av === 'UPCOMING') return availabilityBadge(r.test);
  return all ? availabilityBadge(r.test) : null;
}

/** Due cell: "Today, 6:00 pm" · "Wed 9 Dec, 6:00 pm" · "12 Dec 2026" */
export function dueShort(iso: string) {
  const n = daysFromToday(iso);
  if (n === 0) return `Today, ${fmtTime(iso)}`;
  if (n === 1) return `Tomorrow, ${fmtTime(iso)}`;
  if (n === -1) return `Yesterday, ${fmtTime(iso)}`;
  if (Math.abs(n) < 7) return `${fmtWeekdayShort(iso)} ${fmtShort(iso)}, ${fmtTime(iso)}`;
  return fmtDate(iso);
}

/** "today" · "yesterday" · "4 Dec" for when something came back */
export function whenShort(iso: string) {
  const n = daysFromToday(iso);
  if (n === 0) return 'today';
  if (n === -1) return 'yesterday';
  return dayKey(iso).slice(0, 4) === TODAY_KEY.slice(0, 4) ? fmtShort(iso) : fmtDate(iso);
}

/** Score in one format: tests as a percentage, writing as points */
export function scoreProps(w: WorkItem) {
  if (!w.score) return null;
  return w.kind === 'test' ? { pct: w.score.pct } : { points: w.score.points, max: w.score.max };
}

/** Sort key for a score: share of the maximum, 0–100 */
export function scoreSort(w: WorkItem) {
  if (!w.score) return -1;
  if (w.kind === 'test') return w.score.pct ?? -1;
  return w.score.max ? ((w.score.points ?? 0) / w.score.max) * 100 : -1;
}

/** Per-class summary for Results: mean test score and the writing average */
export function classSummary(rows: WorkRowModel[]) {
  const byClass = new Map<string, { cls: Class; pcts: number[]; pts: number[]; maxes: number[] }>();
  for (const r of rows) {
    if (!r.w.score) continue;
    const e = byClass.get(r.cls.id) ?? { cls: r.cls, pcts: [], pts: [], maxes: [] };
    if (r.w.kind === 'test' && r.w.score.pct != null) e.pcts.push(r.w.score.pct);
    if (r.w.kind === 'homework' && r.w.score.points != null && r.w.score.max) {
      e.pts.push(r.w.score.points);
      e.maxes.push(r.w.score.max);
    }
    byClass.set(r.cls.id, e);
  }
  const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
  const one = (n: number) => Math.round(n * 10) / 10;
  return [...byClass.values()]
    .map(({ cls, pcts, pts, maxes }) => {
      const tp = mean(pcts);
      const wp = mean(pts);
      const wm = mean(maxes);
      return {
        cls,
        tests: tp == null ? null : { mean: Math.round(tp * 100) / 100, count: pcts.length },
        writing: wp == null || wm == null ? null : { points: one(wp), max: one(wm), count: pts.length },
      };
    })
    .sort((a, b) => a.cls.name.localeCompare(b.cls.name));
}
