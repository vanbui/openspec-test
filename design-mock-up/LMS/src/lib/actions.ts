import { NOW_ISO, TODAY, addDays, dayKey } from './format';
import { nextInterval, testQuestions } from './domain';
import { outcomeOf, rubricComplete, rubricScore, scoreAnswers } from './scoring';
import type { AttendanceStatus, AbsenceReason, ConsentKind, DB, Enrolment, Marking, Submission } from './types';

/*
  Every change the mock-up can make, as plain functions on a draft copy of
  the data (see mutate() in store.tsx). Times use the mock's fixed "now",
  nudged forward so the order of events stays readable.
*/

let tick = 0;
/** Fixed "now" plus a few seconds per action, so new events sort after old ones */
export function now() {
  tick += 1;
  return new Date(TODAY.getTime() + tick * 1000).toISOString();
}

const findSub = (db: DB, id: string) => db.submissions.find((s) => s.id === id)!;

/* ---------- Student: writing ---------- */

/** Autosave: the first save creates the draft */
export function saveDraft(db: DB, homeworkId: string, studentId: string, text: string) {
  let sub = db.submissions.find((s) => s.homeworkId === homeworkId && s.studentId === studentId);
  const t = now();
  if (!sub) {
    sub = {
      id: `sub-${homeworkId.slice(3)}-${studentId.slice(2)}`,
      homeworkId,
      studentId,
      text,
      status: 'DRAFT',
      startedAt: t,
      savedAt: t,
    };
    db.submissions.push(sub);
  } else if (sub.status === 'DRAFT') {
    sub.text = text;
    sub.savedAt = t;
  }
  return sub;
}

export function submitWriting(db: DB, homeworkId: string, studentId: string, text: string) {
  const sub = saveDraft(db, homeworkId, studentId, text);
  sub.status = 'SUBMITTED';
  sub.submittedAt = now();
  sub.ai = { status: 'none' };
  return sub;
}

/* ---------- Student: tests ---------- */

export function startAttempt(db: DB, testId: string, studentId: string) {
  const existing = db.attempts.find((a) => a.testId === testId && a.studentId === studentId);
  if (existing) return existing;
  const a = {
    id: `at-${testId.slice(5)}-${studentId.slice(2)}`,
    testId,
    studentId,
    status: 'IN_PROGRESS' as const,
    startedAt: now(),
    elapsedSec: 0,
    answers: {},
    flagged: [],
  };
  db.attempts.push(a);
  return a;
}

export function answerQuestion(db: DB, attemptId: string, questionId: string, chosen: number[], elapsedSec?: number) {
  const a = db.attempts.find((x) => x.id === attemptId);
  if (!a || a.status !== 'IN_PROGRESS') return;
  if (chosen.length) a.answers[questionId] = chosen;
  else delete a.answers[questionId];
  if (elapsedSec != null) a.elapsedSec = Math.max(a.elapsedSec, Math.round(elapsedSec));
}

export function toggleFlag(db: DB, attemptId: string, questionId: string) {
  const a = db.attempts.find((x) => x.id === attemptId);
  if (!a) return;
  a.flagged = a.flagged.includes(questionId) ? a.flagged.filter((q) => q !== questionId) : [...a.flagged, questionId];
}

export function saveElapsed(db: DB, attemptId: string, elapsedSec: number) {
  const a = db.attempts.find((x) => x.id === attemptId);
  if (a && a.status === 'IN_PROGRESS') a.elapsedSec = Math.max(a.elapsedSec, Math.round(elapsedSec));
}

/** Submit and add every wrong or blank question to practice */
export function submitAttempt(db: DB, attemptId: string, origin: 'EXPLICIT' | 'TIMER_EXPIRED' = 'EXPLICIT') {
  const a = db.attempts.find((x) => x.id === attemptId);
  if (!a || a.status === 'SUBMITTED') return a;
  const t = db.tests.find((x) => x.id === a.testId)!;
  const qs = testQuestions(db, t);
  a.status = 'SUBMITTED';
  a.submittedAt = now();
  a.origin = origin;
  a.score = scoreAnswers(qs, a.answers).pct;
  for (const q of qs) {
    if (outcomeOf(q, a.answers[q.id]) === 'RIGHT') continue;
    if (db.practice.some((p) => p.studentId === a.studentId && p.questionId === q.id)) continue;
    db.practice.push({
      id: `pr-${a.studentId.slice(2)}-${q.id}`,
      studentId: a.studentId,
      questionId: q.id,
      source: 'TEST',
      addedAt: a.submittedAt,
      streak: 0,
      nextReviewAt: a.submittedAt,
      answers: [],
    });
  }
  return a;
}

/* ---------- Student: practice ---------- */

/** Record an answer; returns how many days until the question comes back */
export function answerPractice(db: DB, studentId: string, questionId: string, correct: boolean) {
  let p = db.practice.find((x) => x.studentId === studentId && x.questionId === questionId);
  const t = now();
  if (!p) {
    p = { id: `pr-${studentId.slice(2)}-${questionId}`, studentId, questionId, source: 'PRACTICE', addedAt: t, streak: 0, answers: [] };
    db.practice.push(p);
  }
  p.answers.push({ at: t, correct });
  p.streak = correct ? p.streak + 1 : 0;
  if (p.streak >= 2 && !p.resolvedAt) p.resolvedAt = t;
  const days = correct ? nextInterval(p.streak) : 0;
  p.nextReviewAt = correct ? `${addDays(dayKey(t), days)}T08:00:00+11:00` : t;
  return days;
}

/* ---------- Tutor: marking ---------- */

function ensureMarking(sub: Submission): Marking {
  if (!sub.marking) sub.marking = { feedback: '', correction: '', rubric: {}, version: 0, history: [] };
  return sub.marking;
}

/** Autosave of marking: feedback, correction and rubric choices */
export function saveMarking(db: DB, subId: string, patch: Partial<Pick<Marking, 'feedback' | 'correction' | 'rubric'>>) {
  const sub = findSub(db, subId);
  const m = ensureMarking(sub);
  Object.assign(m, patch);
  const t = now();
  m.savedAt = t;
  // "Ready to publish" means publishable: every criterion has a tier and there is feedback
  const h = db.homework.find((x) => x.id === sub.homeworkId);
  const complete = !!h && rubricComplete(h.criteria, m.rubric) && m.feedback.trim().length > 0;
  m.markedAt = complete ? (m.markedAt ?? t) : undefined;
}

export function publishMarking(db: DB, subId: string, tutorId: string) {
  const sub = findSub(db, subId);
  const h = db.homework.find((x) => x.id === sub.homeworkId)!;
  const m = ensureMarking(sub);
  const t = now();
  m.publishedAt = t;
  m.publishedBy = tutorId;
  m.version = 1;
  m.history = [{ version: 1, at: t, score: rubricScore(h.criteria, m.rubric), by: tutorId }];
}

/** Amend published marking in place; a note is required */
export function amendMarking(
  db: DB,
  subId: string,
  tutorId: string,
  note: string,
  patch: Partial<Pick<Marking, 'feedback' | 'correction' | 'rubric'>>,
) {
  const sub = findSub(db, subId);
  const h = db.homework.find((x) => x.id === sub.homeworkId)!;
  const m = ensureMarking(sub);
  Object.assign(m, patch);
  const t = now();
  m.version += 1;
  m.amendedAt = t;
  m.amendNote = note;
  m.savedAt = t;
  m.history.push({ version: m.version, at: t, score: rubricScore(h.criteria, m.rubric), by: tutorId, note });
}

/** Clears marking, AI suggestions and publication */
export function resetMarking(db: DB, subId: string) {
  const sub = findSub(db, subId);
  sub.marking = undefined;
  sub.ai = { status: 'none' };
}

export function requestAi(db: DB, subId: string) {
  const sub = findSub(db, subId);
  sub.ai = { status: 'queued', requestedAt: now() };
}

/** The mock "finishes" the AI job after a short wait */
export function completeAi(db: DB, subId: string, suggestion: { feedback: string; correction: string; rubric: Record<string, number> }) {
  const sub = findSub(db, subId);
  sub.ai = { ...sub.ai, status: 'ready', ...suggestion, adopted: [] };
}

export function setAiStatus(db: DB, subId: string, status: NonNullable<Submission['ai']>['status']) {
  const sub = findSub(db, subId);
  sub.ai = { ...(sub.ai ?? {}), status };
}

export function markAdopted(db: DB, subId: string, part: 'feedback' | 'correction' | 'rubric', adopted: boolean) {
  const sub = findSub(db, subId);
  if (!sub.ai) return;
  const set = new Set(sub.ai.adopted ?? []);
  if (adopted) set.add(part);
  else set.delete(part);
  sub.ai.adopted = [...set];
}

/* ---------- Tutor: roll ---------- */

export type RollEntry = { studentId: string; status: AttendanceStatus; reason?: AbsenceReason; note?: string };

export function saveRoll(db: DB, sessionId: string, tutorId: string, entries: RollEntry[]) {
  const t = now();
  for (const e of entries) {
    const id = `att-${sessionId.slice(3)}-${e.studentId.slice(2)}`;
    const existing = db.attendance.find((a) => a.sessionId === sessionId && a.studentId === e.studentId);
    const row = {
      id,
      sessionId,
      studentId: e.studentId,
      status: e.status,
      reason: e.status === 'ABSENT' || e.status === 'EXCUSED' ? e.reason : undefined,
      note: e.note?.trim() || undefined,
      recordedAt: t,
      recordedBy: tutorId,
    };
    if (existing) Object.assign(existing, row);
    else db.attendance.push(row);
  }
}

/* ---------- Everyone ---------- */

export function markAnnouncementRead(db: DB, id: string, personId: string) {
  const a = db.announcements.find((x) => x.id === id);
  if (a && !a.readBy.includes(personId)) a.readBy.push(personId);
}

export function setConsent(db: DB, studentId: string, kind: ConsentKind, status: 'GIVEN' | 'WITHDRAWN', by: string) {
  let c = db.consents.find((x) => x.studentId === studentId && x.kind === kind);
  if (!c) {
    c = { id: `cn-${studentId.slice(2)}-${kind.toLowerCase()}`, studentId, kind, history: [] };
    db.consents.push(c);
  }
  c.history.push({ status, at: now(), via: 'PARENT', by });
}

export function requestProfileChange(db: DB, personId: string, message: string) {
  db.changeRequests.push({ id: `cr-${++db.seq}`, personId, message, at: now() });
}

export function submitEnrolment(db: DB, e: Omit<Enrolment, 'id' | 'reference' | 'submittedAt' | 'status'>) {
  db.seq += 1;
  const reference = `ENR-${String(db.seq).padStart(5, '0')}`;
  const row: Enrolment = { ...e, id: `en-${db.seq}`, reference, submittedAt: now(), status: 'PENDING' };
  db.enrolments.push(row);
  return row;
}

export function submitExam(db: DB, token: string, answers: Record<string, number[]>) {
  const link = db.examLinks.find((l) => l.token === token);
  if (!link || link.submitted) return link;
  db.seq += 1;
  const code = Math.abs(token.split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)).toString(36).toUpperCase().slice(0, 4);
  link.submitted = { at: now(), reference: `PL-${code}-${db.seq % 100}`, answers };
  return link;
}

export { NOW_ISO };
