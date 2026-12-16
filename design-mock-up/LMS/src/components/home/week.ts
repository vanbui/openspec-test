import { byUrgency, classesOfStudent, isPast, sessionsFor, workFor, type WorkItem } from '@/lib/domain';
import {
  addDays,
  dayKey,
  daysFromToday,
  fmtDuration,
  fmtShort,
  fmtTime,
  fmtWeekday,
  fmtWeekdayShort,
  keyToIso,
  minutesBetween,
  relDays,
  TODAY,
  TODAY_KEY,
} from '@/lib/format';
import type { Class, DB, Session } from '@/lib/types';

/*
  The school week as Home shows it: seven days starting today, each with its
  classes and the work due that day; overdue work pinned in front; what is
  due after the week counted, never dropped.
*/

export const WEEK_DAYS = 7;

export type DayPlan = {
  key: string;
  /** Noon on the day, for formatting */
  iso: string;
  today: boolean;
  sessions: Session[];
  work: WorkItem[];
};

export type WeekPlan = {
  classes: Class[];
  days: DayPlan[];
  /** Past its due date and still needing the student */
  overdue: WorkItem[];
  /** Open work due after the last day shown */
  later: WorkItem[];
  work: WorkItem[];
};

export function weekPlan(db: DB, studentId: string): WeekPlan {
  const classes = classesOfStudent(db, studentId).filter((c) => !isPast(c));
  const work = workFor(db, studentId);
  const overdue = work.filter((w) => w.overdue || (w.open && daysFromToday(w.due) < 0)).sort(byUrgency);
  const pinned = new Set(overdue.map((w) => w.key));
  const sessions = sessionsFor(
    db,
    classes.map((c) => c.id),
  );
  const days = Array.from({ length: WEEK_DAYS }, (_, i) => {
    const key = addDays(TODAY_KEY, i);
    return {
      key,
      iso: keyToIso(key),
      today: i === 0,
      sessions: sessions.filter((s) => dayKey(s.start) === key),
      work: work.filter((w) => !pinned.has(w.key) && dayKey(w.due) === key).sort((a, b) => a.due.localeCompare(b.due)),
    };
  });
  const later = work.filter((w) => w.open && !pinned.has(w.key) && daysFromToday(w.due) >= WEEK_DAYS).sort(byUrgency);
  return { classes, days, overdue, later, work };
}

/** "Sat 5 to Fri 11 Dec" */
export function weekRangeText(days: DayPlan[]) {
  const a = days[0].iso;
  const b = days[days.length - 1].iso;
  const sameMonth = a.slice(0, 7) === b.slice(0, 7);
  return `${fmtWeekdayShort(a)} ${sameMonth ? Number(days[0].key.slice(8)) : fmtShort(a)} to ${fmtWeekdayShort(b)} ${fmtShort(b)}`;
}

/** "Wednesday, 4:30 pm, in 4 days" · "Today, 11:00 am, in 1 h 28 min" · "Tomorrow, 4:30 pm" */
export function whenText(start: string) {
  const n = daysFromToday(start);
  const time = fmtTime(start);
  if (n === 0) return `Today, ${time}, in ${fmtDuration(Math.max(60, minutesBetween(TODAY, start) * 60))}`;
  if (n === 1) return `Tomorrow, ${time}`;
  if (n < 7) return `${fmtWeekday(start)}, ${time}, ${relDays(start)}`;
  return `${fmtWeekdayShort(start)} ${fmtShort(start)}, ${time}, ${relDays(start)}`;
}

/** How far through a session the mock's "now" is */
export function sessionProgress(s: Session) {
  const total = Math.max(1, minutesBetween(s.start, s.end));
  const gone = minutesBetween(s.start, TODAY);
  const started = gone >= 0;
  const elapsed = Math.min(total, Math.max(0, gone));
  return {
    started,
    total,
    elapsed,
    left: total - elapsed,
    /** Minutes until it starts, when it has not yet */
    until: started ? 0 : -gone,
    pct: Math.round((elapsed / total) * 100),
  };
}

/** "58 min" · "1 h 5 min" */
export const minutesText = (min: number) => fmtDuration(min * 60);

/** Results and feedback that came back within the last `days` days, newest first */
export function cameBack(work: WorkItem[], days: number) {
  return work
    .filter((w) => w.resultAt && w.score && daysFromToday(w.resultAt) >= -days)
    .sort((a, b) => b.resultAt!.localeCompare(a.resultAt!));
}

/** "Feedback yesterday" · "Submitted 21 Nov" */
export function returnedText(w: WorkItem) {
  const when = w.resultAt!;
  const n = daysFromToday(when);
  const day = n === 0 ? 'today' : n === -1 ? 'yesterday' : fmtShort(when);
  return w.kind === 'homework' ? `Feedback ${day}` : `Submitted ${day}`;
}
