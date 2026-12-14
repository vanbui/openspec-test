import type { Roll } from '@/features/timetable/timetable-schema';
import { attendanceText } from '@/features/timetable/timetable-model';
import { correctionSchema } from './schema';
export type Mark = { status: NonNullable<Roll['entries'][number]['attendance']>['status'] | null; absenceReason: NonNullable<Roll['entries'][number]['attendance']>['absenceReason']; note: string };
export type Marks = Record<string, Mark>;
export const SELF_ROLL = 'Another authorised centre administrator must correct your attendance.';
export const STALE_ROLL = 'Someone else changed this roll. Reload it and review your corrections.';
export const UNKNOWN_ROLL = "We couldn't confirm whether the roll was saved. Retry the same request.";
export const needsReason = (status: Mark['status']) => status === 'ABSENT' || status === 'EXCUSED';
export const rollMarks = (roll: Roll): Marks => Object.fromEntries(roll.entries.map(entry => [entry.student.documentId, { status: entry.attendance?.status ?? null, absenceReason: entry.attendance?.absenceReason ?? null, note: entry.attendance?.note ?? '' }]));
export const learnerName = (entry: Roll['entries'][number]) => entry.student.displayName?.trim() || 'Student name unavailable';
export const markText = (mark: Mark) => mark.status ? attendanceText(mark.status, mark.absenceReason) : 'Not marked';
export function correctionChanges(roll: Roll, marks: Marks, selfId?: string) {
  const baseline = rollMarks(roll);
  return roll.entries.filter(entry => entry.student.documentId !== selfId && JSON.stringify(baseline[entry.student.documentId]) !== JSON.stringify(marks[entry.student.documentId]))
    .map(entry => ({ id: entry.student.documentId, name: learnerName(entry), before: baseline[entry.student.documentId], after: marks[entry.student.documentId] }));
}
export function correctionDraft(roll: Roll, marks: Marks, reason: string, selfId?: string) {
  const fields: Record<string, string> = {};
  if (roll.session.status === 'CANCELLED') fields.form = "This session is cancelled. Its roll can't be corrected.";
  const permitted = roll.entries.filter(entry => entry.student.documentId !== selfId);
  if (!permitted.length) fields.form = roll.entries.length ? SELF_ROLL : "No learners are on this session's roster.";
  for (const entry of permitted) {
    const id = entry.student.documentId, mark = marks[id];
    if (!mark?.status) fields[`status-${id}`] = 'Mark every permitted learner before reviewing.';
    else if (needsReason(mark.status) && !mark.absenceReason) fields[`reason-${id}`] = 'Choose a reason.';
    if (mark?.note.length > 200) fields[`note-${id}`] = 'Use 200 characters or fewer.';
  }
  const input = { sessionId: roll.session.documentId, expectedUpdatedAt: roll.updatedAt, reason, requestId: crypto.randomUUID(), entries: permitted.map(entry => {
    const mark = marks[entry.student.documentId];
    return { studentId: entry.student.documentId, status: mark?.status, absenceReason: mark?.absenceReason ?? null, note: mark?.note.trim() || null };
  }) };
  const parsed = correctionSchema.safeParse(input);
  if (!parsed.success) for (const issue of parsed.error.issues) fields[issue.path[0] === 'reason' ? 'correction-reason' : 'form'] ??= issue.message;
  return parsed.success && !Object.keys(fields).length ? { ok: true as const, input: parsed.data } : { ok: false as const, fields };
}
/** Preserve local edits, show new server values for untouched rows; removed learners cannot be resubmitted. */
export function rebaseRollDraft(previous: Roll, latest: Roll, marks: Marks): Marks {
  const changed = new Set(correctionChanges(previous, marks).map(row => row.id));
  const fresh = rollMarks(latest);
  return Object.fromEntries(latest.entries.map(entry => { const id = entry.student.documentId; return [id, changed.has(id) ? marks[id] : fresh[id]]; }));
}
