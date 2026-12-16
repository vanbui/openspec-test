import {
  AlarmClock,
  CalendarClock,
  CheckCircle2,
  Circle,
  CircleDot,
  Lock,
  WifiOff,
} from 'lucide-react';
import {
  attemptOf,
  attemptResult,
  attendanceOf,
  availability,
  classById,
  classesOfTutor,
  gradebookCell,
  isPast,
  markingBadge,
  personById,
  testBadge,
  testState,
  type Badge,
  type CellState,
  type GradebookColumn,
  type TestState,
} from '@/lib/domain';
import { daysFromToday, fmtDate, fmtShort, fmtTime, TODAY } from '@/lib/format';
import type { Attempt, Class, DB, Person, Test } from '@/lib/types';

/*
  Tutor-side helpers shared by marking, gradebook, students and tests, so a
  cell, a count or a status reads the same on every teaching screen.
*/

const NOW = TODAY.getTime();

/* ---------- Classes and people ---------- */

export const teaches = (db: DB, tutorId: string, classId: string) =>
  !!classById(db, classId)?.tutorIds.includes(tutorId);

/** Current classes the tutor teaches */
export const currentClasses = (db: DB, tutorId: string) => classesOfTutor(db, tutorId).filter((c) => !isPast(c));

/** Every student in the tutor's current classes, with the classes they share */
export function tutorStudents(db: DB, tutorId: string) {
  const map = new Map<string, { p: Person; classes: Class[] }>();
  for (const c of currentClasses(db, tutorId)) {
    for (const id of c.studentIds) {
      const p = personById(db, id);
      if (!p) continue;
      const row = map.get(id) ?? { p, classes: [] };
      row.classes.push(c);
      map.set(id, row);
    }
  }
  return [...map.values()].sort((a, b) => a.p.name.localeCompare(b.p.name));
}

/** Attendance rows for a student, only in the tutor's classes */
export function attendanceInClasses(db: DB, studentId: string, classIds: string[]) {
  const set = new Set(classIds);
  return attendanceOf(db, studentId).filter(({ s }) => set.has(s.classId));
}

/* ---------- Time ---------- */

/** "12 min ago" · "5 h ago" · "yesterday" · "4 days ago" · "12 Oct 2026" */
export function relTime(iso: string) {
  const mins = Math.round((NOW - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const days = -daysFromToday(iso);
  if (days <= 0) return `${Math.round(mins / 60)} h ago`;
  if (days === 1) return 'yesterday';
  if (days < 28) return `${days} days ago`;
  return fmtDate(iso);
}

/** "in 3 days" · "today" · "2 days ago" */
export function relDue(iso: string) {
  const n = daysFromToday(iso);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}

/** Submitted after the due time: "Late by 2 days" */
export function lateText(submittedAt: string, due: string) {
  const ms = new Date(submittedAt).getTime() - new Date(due).getTime();
  if (ms <= 0) return null;
  const h = Math.round(ms / 3600000);
  if (h < 24) return h <= 1 ? 'Late by 1 h' : `Late by ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'Late by 1 day' : `Late by ${d} days`;
}

/** "21 Nov, 9:00 am – 22 Nov, 11:59 pm" or "12 Dec, 9:00–10:30 am" */
export function windowText(opens: string, closes: string) {
  if (fmtShort(opens) === fmtShort(closes)) {
    const a = fmtTime(opens);
    const b = fmtTime(closes);
    const [at, ap] = a.split(' ');
    const [bt, bp] = b.split(' ');
    return `${fmtShort(opens)}, ${ap === bp ? `${at}–${bt} ${bp}` : `${a} – ${b}`}`;
  }
  return `${fmtShort(opens)}, ${fmtTime(opens)} – ${fmtShort(closes)}, ${fmtTime(closes)}`;
}

/* ---------- Numbers ---------- */

export const round1 = (n: number) => Math.round(n * 10) / 10;
export const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
export function median(xs: number[]) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/* ---------- Gradebook cells ---------- */

export type Cell = ReturnType<typeof gradebookCell>;

export const scoreOf = (cell: Cell) => ('score' in cell ? cell.score : undefined);
export const pctOf = (cell: Cell) => ('pct' in cell ? cell.pct : undefined);
export const subOf = (cell: Cell) => ('sub' in cell ? cell.sub : undefined);

export const kindText: Record<GradebookColumn['kind'], string> = {
  WRITING: 'Writing',
  TEST: 'Test',
  OFFLINE: 'Offline test',
};

const notYet: Badge = { label: 'Not submitted yet', tone: 'neutral', icon: Circle };
const notSubmitted: Badge = { label: 'Not submitted', tone: 'warning', icon: AlarmClock };
const offline: Badge = { label: 'Offline', tone: 'neutral', icon: WifiOff };
const upcoming: Badge = { label: 'Upcoming', tone: 'neutral', icon: CalendarClock };

/** Badge for one gradebook cell, plus the spoken form of a score */
export function cellBadge(db: DB, col: GradebookColumn, cell: Cell): Badge & { spoken?: string } {
  switch (cell.state) {
    case 'NOT_SUBMITTED':
      return notSubmitted;
    case 'NOT_STARTED': {
      if (col.kind === 'WRITING') return notYet;
      const t = db.tests.find((x) => x.id === col.id);
      return t && availability(t) === 'UPCOMING' ? upcoming : testBadge.NOT_STARTED;
    }
    case 'MISSED':
      return testBadge.MISSED;
    case 'IN_PROGRESS':
      return testBadge.IN_PROGRESS;
    case 'OFFLINE':
      return offline;
    case 'TO_MARK':
      return markingBadge.TO_MARK;
    case 'READY':
      return markingBadge.READY;
    case 'PUBLISHED':
      return scoreOf(cell) != null
        ? { label: `${scoreOf(cell)} / ${col.max}`, tone: 'success', icon: CheckCircle2, spoken: `${scoreOf(cell)} out of ${col.max}` }
        : markingBadge.PUBLISHED;
    case 'SUBMITTED':
      return pctOf(cell) != null
        ? { label: `${pctOf(cell)}%`, tone: 'success', icon: CheckCircle2, spoken: `${pctOf(cell)} percent` }
        : { label: 'Submitted', tone: 'success', icon: CheckCircle2 };
    default:
      return notYet;
  }
}

/** Where a cell leads: the marking workspace for writing, insights for tests */
export function cellHref(col: GradebookColumn, cell: Cell) {
  const sub = subOf(cell);
  if (col.kind === 'WRITING' && sub && (cell.state === 'TO_MARK' || cell.state === 'READY' || cell.state === 'PUBLISHED'))
    return `/marking/${sub.id}`;
  if (col.kind === 'TEST' && cell.state === 'SUBMITTED') return `/tests/${col.id}/insights`;
  return null;
}

/** Percentage for averages: published writing and scored tests only */
export function cellPct(col: GradebookColumn, cell: Cell) {
  const score = scoreOf(cell);
  const pct = pctOf(cell);
  if (cell.state === 'PUBLISHED' && score != null && col.max) return (score / col.max) * 100;
  if (cell.state === 'SUBMITTED' && pct != null) return pct;
  return null;
}

/** The student has done their part */
export const isDone = (s: CellState) => s === 'TO_MARK' || s === 'READY' || s === 'PUBLISHED' || s === 'SUBMITTED';

export const needsFollowUp = (s: CellState) => s === 'MISSED' || s === 'NOT_SUBMITTED';

export type CellGroup = 'Not done' | 'In progress' | 'Waiting for you' | 'Done' | 'Offline';
export const groupOrder: CellGroup[] = ['Not done', 'In progress', 'Waiting for you', 'Done', 'Offline'];

export function cellGroup(s: CellState): CellGroup {
  if (s === 'IN_PROGRESS') return 'In progress';
  if (s === 'TO_MARK' || s === 'READY') return 'Waiting for you';
  if (s === 'PUBLISHED' || s === 'SUBMITTED') return 'Done';
  if (s === 'OFFLINE') return 'Offline';
  return 'Not done';
}

/** Sort rank inside one column: what needs attention first, then low scores */
export function cellRank(col: GradebookColumn, cell: Cell) {
  const base: Partial<Record<CellState, number>> = {
    MISSED: 0,
    NOT_SUBMITTED: 1,
    NOT_STARTED: 2,
    DRAFT_HIDDEN: 2,
    IN_PROGRESS: 3,
    TO_MARK: 4,
    READY: 5,
    OFFLINE: 9,
  };
  if (cell.state in base) return base[cell.state]!;
  const p = cellPct(col, cell);
  return 6 + (p ?? 100) / 1000;
}

/* ---------- Tests ---------- */

const statusOf: Record<ReturnType<typeof availability>, Badge> = {
  OPEN: { label: 'Open', tone: 'success', icon: CircleDot },
  UPCOMING: { label: 'Upcoming', tone: 'info', icon: CalendarClock },
  CLOSED: { label: 'Closed', tone: 'neutral', icon: Lock },
  OFFLINE: { label: 'In class', tone: 'neutral', icon: WifiOff },
};

export const testStatus = (t: Test) => statusOf[availability(t)];

export type TestRow = { p: Person; a?: Attempt; state: TestState; pct?: number };

/** One test across its class: per-student state and score, and the summary */
export function testSummary(db: DB, t: Test) {
  const c = classById(db, t.classId);
  const rows: TestRow[] = (c?.studentIds ?? [])
    .map((id) => personById(db, id))
    .filter((p): p is Person => !!p)
    .map((p) => {
      const a = attemptOf(db, t.id, p.id);
      const state = testState(t, a);
      const pct = a && state === 'SUBMITTED' ? (a.score ?? attemptResult(db, t, a).pct) : undefined;
      return { p, a, state, pct };
    });
  const scores = rows.filter((r) => r.pct != null).map((r) => r.pct!);
  return {
    rows,
    total: rows.length,
    submitted: rows.filter((r) => r.state === 'SUBMITTED').length,
    inProgress: rows.filter((r) => r.state === 'IN_PROGRESS').length,
    missed: rows.filter((r) => r.state === 'MISSED').length,
    scores,
    mean: mean(scores),
    median: median(scores),
    min: scores.length ? Math.min(...scores) : null,
    max: scores.length ? Math.max(...scores) : null,
  };
}

/** Tests a tutor can see: module tests in classes they teach */
export function tutorTest(db: DB, tutorId: string, testId: string) {
  const t = db.tests.find((x) => x.id === testId);
  if (!t || t.type !== 'MODULE' || !teaches(db, tutorId, t.classId)) return null;
  return t;
}

export const pctText = (n: number | null | undefined) => (n == null ? '—' : `${round1(n)}%`);
