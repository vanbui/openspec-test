import type { LucideIcon } from 'lucide-react';
import {
  AlarmClock,
  CalendarClock,
  CheckCircle2,
  Circle,
  CircleDashed,
  CircleDot,
  Clock,
  FileCheck2,
  Hourglass,
  Lock,
  PenLine,
  Send,
  WifiOff,
  XCircle,
} from 'lucide-react';
import type { Tone } from '@/components/ui/badge';
import { daysFromToday, fmtShort, fmtTime, TODAY } from './format';
import { outcomeOf, rubricMax, rubricScore, scoreAnswers } from './scoring';
import type {
  AbsenceReason,
  Attempt,
  Attendance,
  AttendanceStatus,
  Class,
  ConsentKind,
  DB,
  Homework,
  Person,
  Question,
  Session,
  Submission,
  Test,
} from './types';

/*
  Every derived state lives here, so a status reads the same on every screen
  (To do, Results, class page, gradebook, parent views).
*/

const NOW = TODAY.getTime();
const ms = (iso: string) => new Date(iso).getTime();

export type Badge = { label: string; tone: Tone; icon: LucideIcon };

/* ---------- People and classes ---------- */

export const personById = (db: DB, id: string) => db.people.find((p) => p.id === id);
export const classById = (db: DB, id: string) => db.classes.find((c) => c.id === id);
export const subjectLevelOf = (db: DB, c: Class) => db.subjectLevels.find((s) => s.id === c.subjectLevelId)!;

export const isPast = (c: Class) => ms(`${c.end}T23:59:00+11:00`) < NOW;

/** Classes a student is enrolled in, current first */
export function classesOfStudent(db: DB, studentId: string) {
  return db.classes
    .filter((c) => c.studentIds.includes(studentId))
    .sort((a, b) => Number(isPast(a)) - Number(isPast(b)) || a.name.localeCompare(b.name));
}

export function classesOfTutor(db: DB, tutorId: string) {
  return db.classes
    .filter((c) => c.tutorIds.includes(tutorId))
    .sort((a, b) => Number(isPast(a)) - Number(isPast(b)) || a.name.localeCompare(b.name));
}

export function classesFor(db: DB, me: Person) {
  return me.roles.includes('tutor') ? classesOfTutor(db, me.id) : classesOfStudent(db, me.id);
}

export const isEnrolled = (db: DB, studentId: string) => db.classes.some((c) => c.studentIds.includes(studentId));

export function childrenOf(db: DB, parentId: string) {
  return db.links
    .filter((l) => l.parentId === parentId && l.status === 'ACTIVE')
    .map((l) => ({ link: l, child: personById(db, l.studentId)! }));
}

export function canSeeStudent(db: DB, me: Person, studentId: string) {
  if (me.id === studentId) return true;
  if (me.roles.includes('parent') && childrenOf(db, me.id).some((c) => c.child.id === studentId)) return true;
  if (me.roles.includes('tutor')) return classesOfTutor(db, me.id).some((c) => c.studentIds.includes(studentId));
  return false;
}

/* ---------- Writing homework ---------- */

export type HomeworkState = 'NOT_STARTED' | 'DRAFT' | 'SUBMITTED' | 'FEEDBACK';

export const submissionOf = (db: DB, homeworkId: string, studentId: string) =>
  db.submissions.find((s) => s.homeworkId === homeworkId && s.studentId === studentId);

export function homeworkState(sub?: Submission): HomeworkState {
  if (!sub) return 'NOT_STARTED';
  if (sub.status === 'DRAFT') return 'DRAFT';
  if (sub.marking?.publishedAt) return 'FEEDBACK';
  return 'SUBMITTED';
}

export const isOverdue = (h: Homework, state: HomeworkState) =>
  (state === 'NOT_STARTED' || state === 'DRAFT') && ms(h.due) < NOW;

export const isClosed = (h: Homework) => ms(h.closes) < NOW;

export const homeworkBadge: Record<HomeworkState, Badge> = {
  NOT_STARTED: { label: 'Not started', tone: 'neutral', icon: Circle },
  DRAFT: { label: 'Draft', tone: 'info', icon: PenLine },
  SUBMITTED: { label: 'Submitted', tone: 'info', icon: Send },
  FEEDBACK: { label: 'Feedback ready', tone: 'success', icon: CheckCircle2 },
};
export const overdueBadge: Badge = { label: 'Overdue', tone: 'warning', icon: AlarmClock };

/** Score of a published submission */
export function writingScore(db: DB, sub: Submission) {
  const h = db.homework.find((x) => x.id === sub.homeworkId)!;
  if (!sub.marking?.publishedAt) return null;
  return { points: rubricScore(h.criteria, sub.marking.rubric), max: rubricMax(h.criteria) };
}

/* ---------- Marking (tutor) ---------- */

export type MarkingState = 'TO_MARK' | 'READY' | 'PUBLISHED';

export function markingState(sub: Submission): MarkingState | null {
  if (sub.status !== 'SUBMITTED') return null;
  if (sub.marking?.publishedAt) return 'PUBLISHED';
  if (sub.marking?.markedAt) return 'READY';
  return 'TO_MARK';
}

export const markingBadge: Record<MarkingState, Badge> = {
  TO_MARK: { label: 'To mark', tone: 'neutral', icon: CircleDashed },
  READY: { label: 'Ready to publish', tone: 'info', icon: FileCheck2 },
  PUBLISHED: { label: 'Published', tone: 'success', icon: CheckCircle2 },
};

/** Submissions a tutor can see: submitted work in classes they teach */
export function markingQueue(db: DB, tutorId: string) {
  const classIds = new Set(classesOfTutor(db, tutorId).map((c) => c.id));
  return db.submissions
    .filter((s) => s.status === 'SUBMITTED')
    .map((s) => ({ sub: s, hw: db.homework.find((h) => h.id === s.homeworkId)! }))
    .filter(({ hw }) => classIds.has(hw.classId))
    .map((x) => ({ ...x, state: markingState(x.sub)!, student: personById(db, x.sub.studentId)! }));
}

export function hasConsent(db: DB, studentId: string, kind: ConsentKind) {
  return consentStatus(db, studentId, kind) === 'GIVEN';
}

/* ---------- Online tests ---------- */

export type TestState = 'NOT_STARTED' | 'IN_PROGRESS' | 'SUBMITTED' | 'MISSED';
export type Availability = 'OPEN' | 'UPCOMING' | 'CLOSED' | 'OFFLINE';

export const attemptOf = (db: DB, testId: string, studentId: string) =>
  db.attempts.find((a) => a.testId === testId && a.studentId === studentId);

export function availability(t: Test): Availability {
  if (t.delivery === 'OFFLINE') return 'OFFLINE';
  if (ms(t.opens) > NOW) return 'UPCOMING';
  if (ms(t.closes) < NOW) return 'CLOSED';
  return 'OPEN';
}

export function testState(t: Test, a?: Attempt): TestState {
  if (a?.status === 'SUBMITTED') return 'SUBMITTED';
  if (a?.status === 'IN_PROGRESS') return availability(t) === 'CLOSED' ? 'SUBMITTED' : 'IN_PROGRESS';
  if (availability(t) === 'CLOSED') return 'MISSED';
  return 'NOT_STARTED';
}

export const testBadge: Record<TestState, Badge> = {
  NOT_STARTED: { label: 'Not started', tone: 'neutral', icon: Circle },
  IN_PROGRESS: { label: 'In progress', tone: 'warning', icon: Hourglass },
  SUBMITTED: { label: 'Submitted', tone: 'info', icon: Send },
  MISSED: { label: 'Missed', tone: 'danger', icon: XCircle },
};

export function availabilityBadge(t: Test): Badge {
  const a = availability(t);
  if (a === 'OPEN') return { label: 'Open', tone: 'success', icon: CircleDot };
  if (a === 'UPCOMING') return { label: `Opens ${fmtShort(t.opens)}`, tone: 'info', icon: CalendarClock };
  if (a === 'OFFLINE') return { label: 'In class', tone: 'neutral', icon: WifiOff };
  return { label: 'Closed', tone: 'neutral', icon: Lock };
}

export const testQuestions = (db: DB, t: Test): Question[] =>
  t.questionIds.map((id) => db.questions.find((q) => q.id === id)!).filter(Boolean);

export function attemptResult(db: DB, t: Test, a: Attempt) {
  const qs = testQuestions(db, t);
  const s = scoreAnswers(qs, a.answers);
  const per = qs.map((q) => ({ q, outcome: outcomeOf(q, a.answers[q.id]), chosen: a.answers[q.id] ?? [] }));
  return { ...s, per };
}

/** Seconds left on a timed attempt, from its stored elapsed time */
export function secondsLeft(t: Test, a: Attempt) {
  if (!t.durationSec) return null;
  return Math.max(0, t.durationSec - a.elapsedSec);
}

/* ---------- One work list for a student ---------- */

export type WorkItem = {
  key: string;
  kind: 'homework' | 'test';
  id: string;
  title: string;
  classId: string;
  className: string;
  due: string;
  href: string;
  badge: Badge;
  overdue: boolean;
  /** Needs the student to act */
  open: boolean;
  /** Finished, with a result to see */
  done: boolean;
  score?: { text: string; points?: number; max?: number; pct?: number };
  /** When the result came back (feedback published, test submitted) */
  resultAt?: string;
  action: string;
};

export function workFor(db: DB, studentId: string, opts: { includePast?: boolean } = {}): WorkItem[] {
  const classes = classesOfStudent(db, studentId).filter((c) => opts.includePast || !isPast(c));
  const out: WorkItem[] = [];
  for (const c of classes) {
    for (const h of db.homework.filter((x) => x.classId === c.id)) {
      const sub = submissionOf(db, h.id, studentId);
      const state = homeworkState(sub);
      const overdue = isOverdue(h, state);
      const sc = sub ? writingScore(db, sub) : null;
      out.push({
        key: `hw-${h.id}`,
        kind: 'homework',
        id: h.id,
        title: h.title,
        classId: c.id,
        className: c.name,
        due: h.due,
        href: `/homework/${h.id}`,
        badge: homeworkBadge[state],
        overdue,
        open: state === 'NOT_STARTED' || state === 'DRAFT',
        done: state === 'FEEDBACK',
        score: sc ? { text: `${sc.points} / ${sc.max}`, points: sc.points, max: sc.max } : undefined,
        resultAt: sub?.marking?.publishedAt,
        action: state === 'NOT_STARTED' ? 'Start writing' : state === 'DRAFT' ? 'Keep writing' : state === 'FEEDBACK' ? 'See feedback' : 'View',
      });
    }
    for (const t of db.tests.filter((x) => x.classId === c.id && x.type === 'MODULE')) {
      const a = attemptOf(db, t.id, studentId);
      const state = testState(t, a);
      const av = availability(t);
      const res = a?.status === 'SUBMITTED' ? attemptResult(db, t, a) : null;
      out.push({
        key: `test-${t.id}`,
        kind: 'test',
        id: t.id,
        title: t.title,
        classId: c.id,
        className: c.name,
        due: t.due,
        href: state === 'SUBMITTED' ? `/tests/${t.id}/result` : `/tests/${t.id}`,
        badge: av === 'OFFLINE' && state === 'NOT_STARTED' ? availabilityBadge(t) : testBadge[state],
        overdue: false,
        open: (state === 'NOT_STARTED' || state === 'IN_PROGRESS') && av !== 'CLOSED',
        done: state === 'SUBMITTED' || state === 'MISSED',
        score: res ? { text: `${res.pct}%`, pct: res.pct, points: res.points, max: res.max } : undefined,
        resultAt: a?.submittedAt,
        action:
          av === 'OFFLINE'
            ? 'View'
            : state === 'IN_PROGRESS'
              ? 'Resume'
              : state === 'SUBMITTED'
                ? 'See result'
                : av === 'UPCOMING'
                  ? 'View'
                  : state === 'MISSED'
                    ? 'View'
                    : 'Start',
      });
    }
  }
  return out;
}

/** Most urgent first: overdue, in progress, then by due date */
export function byUrgency(a: WorkItem, b: WorkItem) {
  const rank = (w: WorkItem) => (w.overdue ? 0 : w.badge.label === 'In progress' || w.badge.label === 'Draft' ? 1 : 2);
  return rank(a) - rank(b) || a.due.localeCompare(b.due);
}

/* ---------- Sessions, rolls and attendance ---------- */

export const sessionsOfClass = (db: DB, classId: string) =>
  db.sessions.filter((s) => s.classId === classId).sort((a, b) => a.start.localeCompare(b.start));

export function sessionsFor(db: DB, classIds: string[]) {
  const set = new Set(classIds);
  return db.sessions.filter((s) => set.has(s.classId)).sort((a, b) => a.start.localeCompare(b.start));
}

export function isLive(s: Session, leadMin = 15) {
  return s.status === 'SCHEDULED' && ms(s.start) - leadMin * 60000 <= NOW && NOW <= ms(s.end);
}

/** The session happening now (or within 15 min), else the next one */
export function liveOrNext(db: DB, classIds: string[]) {
  const list = sessionsFor(db, classIds).filter((s) => s.status === 'SCHEDULED');
  const live = list.find((s) => isLive(s));
  if (live) return { session: live, live: true };
  const next = list.find((s) => ms(s.start) > NOW);
  return next ? { session: next, live: false } : null;
}

export type RollState =
  | { kind: 'cancelled' }
  | { kind: 'not-yet'; opensAt: string }
  | { kind: 'due'; marked: number; total: number }
  | { kind: 'done'; total: number }
  | { kind: 'closed'; marked: number; total: number };

export function rollState(db: DB, s: Session): RollState {
  const c = classById(db, s.classId)!;
  const total = c.studentIds.length;
  if (s.status === 'CANCELLED') return { kind: 'cancelled' };
  const opens = ms(s.start) - 30 * 60000;
  const closes = ms(s.end) + 14 * 86400000;
  const marked = db.attendance.filter((a) => a.sessionId === s.id).length;
  if (NOW < opens) return { kind: 'not-yet', opensAt: new Date(opens).toISOString() };
  if (marked >= total) return { kind: 'done', total };
  if (NOW > closes) return { kind: 'closed', marked, total };
  return { kind: 'due', marked, total };
}

export function rollLabel(r: RollState) {
  switch (r.kind) {
    case 'cancelled':
      return 'No roll';
    case 'not-yet':
      return `Roll opens ${fmtTime(r.opensAt)}`;
    case 'due':
      return r.marked ? `${r.marked} of ${r.total} marked` : 'Roll due';
    case 'done':
      return `Roll taken · ${r.total}`;
    case 'closed':
      return 'Roll closed';
  }
}

export const attendanceLabel: Record<AttendanceStatus, string> = {
  PRESENT: 'Present',
  LATE: 'Late',
  ABSENT: 'Absent',
  EXCUSED: 'Excused',
};
export const reasonLabel: Record<AbsenceReason, string> = {
  SICK: 'Sick',
  FAMILY: 'Family',
  APPOINTMENT: 'Appointment',
  TRAVEL: 'Travel',
  OTHER: 'Other',
};
export const attendanceTone: Record<AttendanceStatus, Tone> = {
  PRESENT: 'success',
  LATE: 'warning',
  ABSENT: 'danger',
  EXCUSED: 'info',
};
export const attendanceIcon: Record<AttendanceStatus, LucideIcon> = {
  PRESENT: CheckCircle2,
  LATE: Clock,
  ABSENT: XCircle,
  EXCUSED: CircleDot,
};

/** "Absent – Sick" */
export const attendanceText = (a: Pick<Attendance, 'status' | 'reason'>) =>
  a.reason ? `${attendanceLabel[a.status]} – ${reasonLabel[a.reason]}` : attendanceLabel[a.status];

export function attendanceOf(db: DB, studentId: string, classId?: string) {
  return db.attendance
    .filter((a) => a.studentId === studentId)
    .map((a) => ({ a, s: db.sessions.find((s) => s.id === a.sessionId)! }))
    .filter(({ s }) => !classId || s.classId === classId)
    .sort((x, y) => y.s.start.localeCompare(x.s.start));
}

/** Share of recorded sessions attended (present or late) */
export function attendanceRate(rows: { a: Attendance }[]) {
  if (!rows.length) return null;
  const came = rows.filter(({ a }) => a.status === 'PRESENT' || a.status === 'LATE').length;
  return Math.round((came / rows.length) * 100);
}

/* ---------- Practice and mastery ---------- */

/** Due on or before today (centre time), so "ask again later today" stays in today's count */
export const isDue = (p: { nextReviewAt?: string; resolvedAt?: string }) =>
  !!p.nextReviewAt && daysFromToday(p.nextReviewAt) <= 0;

export function practiceDue(db: DB, studentId: string) {
  return db.practice.filter((p) => p.studentId === studentId && isDue(p));
}

/** Days until a question comes back after this answer */
export function nextInterval(streak: number) {
  return [0, 7, 14, 30, 60, 90][Math.min(streak, 5)];
}

export type Band = 'NOT_ENOUGH' | 'STARTING' | 'BUILDING' | 'SECURE' | 'MASTERED';
export const bandLabel: Record<Band, string> = {
  NOT_ENOUGH: 'Not enough answers yet',
  STARTING: 'Starting',
  BUILDING: 'Building',
  SECURE: 'Secure',
  MASTERED: 'Mastered',
};
export const bandOrder: Band[] = ['STARTING', 'BUILDING', 'SECURE', 'MASTERED'];

export function band(correct: number, total: number): Band {
  if (total < 3) return 'NOT_ENOUGH';
  const p = correct / total;
  if (p < 0.5) return 'STARTING';
  if (p < 0.7) return 'BUILDING';
  if (p < 0.9) return 'SECURE';
  return 'MASTERED';
}

/** Evidence per topic from submitted tests and practice answers */
export function mastery(db: DB, studentId: string) {
  const tally = new Map<string, { correct: number; total: number; last?: string }>();
  const add = (topicId: string, ok: boolean, when?: string) => {
    const t = tally.get(topicId) ?? { correct: 0, total: 0 };
    t.total += 1;
    if (ok) t.correct += 1;
    if (when && (!t.last || when > t.last)) t.last = when;
    tally.set(topicId, t);
  };
  for (const a of db.attempts.filter((x) => x.studentId === studentId && x.status === 'SUBMITTED')) {
    const t = db.tests.find((x) => x.id === a.testId)!;
    for (const q of testQuestions(db, t)) {
      const o = outcomeOf(q, a.answers[q.id]);
      for (const tp of q.topicIds) add(tp, o === 'RIGHT', a.submittedAt);
    }
  }
  for (const p of db.practice.filter((x) => x.studentId === studentId)) {
    const q = db.questions.find((x) => x.id === p.questionId)!;
    for (const ans of p.answers) for (const tp of q.topicIds) add(tp, ans.correct, ans.at);
  }
  const subjectIds = new Set(classesOfStudent(db, studentId).map((c) => c.subjectLevelId));
  return db.topics
    .filter((t) => subjectIds.has(t.subjectLevelId))
    .map((t) => {
      const e = tally.get(t.id) ?? { correct: 0, total: 0 };
      return { topic: t, ...e, band: band(e.correct, e.total) };
    });
}

/* ---------- Gradebook and follow-up ---------- */

export type CellState =
  | 'NOT_SUBMITTED'
  | 'NOT_STARTED'
  | 'MISSED'
  | 'IN_PROGRESS'
  | 'OFFLINE'
  | 'TO_MARK'
  | 'READY'
  | 'PUBLISHED'
  | 'SUBMITTED'
  | 'DRAFT_HIDDEN';

export type GradebookColumn = { id: string; kind: 'WRITING' | 'TEST' | 'OFFLINE'; title: string; due: string; max: number; href: string };

export function gradebookColumns(db: DB, classId: string): GradebookColumn[] {
  const mods = db.modules.filter((m) => m.classId === classId).sort((a, b) => a.order - b.order);
  const cols: GradebookColumn[] = [];
  for (const m of mods) {
    for (const t of db.tests.filter((x) => x.moduleId === m.id && x.type === 'MODULE'))
      cols.push({
        id: t.id,
        kind: t.delivery === 'OFFLINE' ? 'OFFLINE' : 'TEST',
        title: t.title,
        due: t.due,
        max: 100,
        href: `/tests/${t.id}/insights`,
      });
    for (const h of db.homework.filter((x) => x.moduleId === m.id))
      cols.push({ id: h.id, kind: 'WRITING', title: h.title, due: h.due, max: rubricMax(h.criteria), href: `/classes/${classId}/homework/${h.id}` });
  }
  return cols;
}

export function gradebookCell(db: DB, col: GradebookColumn, studentId: string) {
  if (col.kind === 'WRITING') {
    const sub = submissionOf(db, col.id, studentId);
    if (!sub || sub.status === 'DRAFT') {
      const h = db.homework.find((x) => x.id === col.id)!;
      const late = ms(h.due) < NOW;
      return { state: (late ? 'NOT_SUBMITTED' : 'NOT_STARTED') as CellState, sub, late };
    }
    const st = markingState(sub)!;
    const score = writingScore(db, sub);
    return { state: (st === 'READY' ? 'READY' : st) as CellState, sub, score: score ? score.points : undefined };
  }
  const t = db.tests.find((x) => x.id === col.id)!;
  if (col.kind === 'OFFLINE') return { state: 'OFFLINE' as CellState };
  const a = attemptOf(db, t.id, studentId);
  const st = testState(t, a);
  if (st === 'SUBMITTED') return { state: 'SUBMITTED' as CellState, pct: a?.score };
  if (st === 'MISSED') return { state: 'MISSED' as CellState };
  if (st === 'IN_PROGRESS') return { state: 'IN_PROGRESS' as CellState };
  return { state: 'NOT_STARTED' as CellState };
}

/** Missed tests and overdue writing for one student in the tutor's classes */
export function followUps(db: DB, tutorId: string, studentId: string) {
  let missed = 0;
  let overdue = 0;
  for (const c of classesOfTutor(db, tutorId).filter((x) => x.studentIds.includes(studentId) && !isPast(x))) {
    for (const col of gradebookColumns(db, c.id)) {
      const cell = gradebookCell(db, col, studentId);
      if (cell.state === 'MISSED') missed++;
      if (cell.state === 'NOT_SUBMITTED') overdue++;
    }
  }
  return { missed, overdue, total: missed + overdue };
}

export function followUpText(f: { missed: number; overdue: number }) {
  const parts: string[] = [];
  if (f.missed) parts.push(`${f.missed} missed test${f.missed === 1 ? '' : 's'}`);
  if (f.overdue) parts.push(`${f.overdue} overdue homework`);
  return parts.join(', ');
}

/* ---------- Announcements ---------- */

export function announcementsFor(db: DB, me: Person) {
  const classIds = new Set(classesFor(db, me).map((c) => c.id));
  const tutor = me.roles.includes('tutor');
  return db.announcements
    .filter((a) => ms(a.start) <= NOW && NOW <= ms(a.end))
    .filter((a) => a.audience === 'ALL' || (tutor ? a.audience === 'TUTORS' : a.audience === 'STUDENTS'))
    .filter((a) => a.classIds.some((id) => classIds.has(id)))
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.start.localeCompare(a.start));
}

export const unreadCount = (db: DB, me: Person) =>
  announcementsFor(db, me).filter((a) => !a.readBy.includes(me.id)).length;

/* ---------- Consents ---------- */

export const consentKinds: { kind: ConsentKind; label: string; body: string }[] = [
  {
    kind: 'AI_MARKING',
    label: 'AI-assisted marking',
    body: 'Tutors may ask for AI-suggested feedback on writing. A tutor always reads the work and decides the mark.',
  },
  {
    kind: 'MEDIA',
    label: 'Photos and recordings',
    body: 'Your child may appear in class photos and in class recordings shared with their class.',
  },
  {
    kind: 'COMMUNICATION',
    label: 'Messages from the centre',
    body: 'Messages about your child’s classes, sessions and work.',
  },
];

export function consentOf(db: DB, studentId: string, kind: ConsentKind) {
  return db.consents.find((c) => c.studentId === studentId && c.kind === kind);
}

export function consentStatus(db: DB, studentId: string, kind: ConsentKind): 'GIVEN' | 'WITHDRAWN' | 'NOT_RECORDED' {
  const c = consentOf(db, studentId, kind);
  return c?.history.at(-1)?.status ?? 'NOT_RECORDED';
}

/* ---------- Misc ---------- */

export const daysLeftText = (iso: string) => {
  const n = daysFromToday(iso);
  return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n > 0 ? `in ${n} days` : `${-n} days ago`;
};

export const yearText = (y?: number) => (y ? `Year ${y}` : 'Not provided');
