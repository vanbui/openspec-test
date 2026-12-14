import { centreDateText } from '@/lib/format';
import type { SessionRow } from '@/features/timetable/timetable-schema';
import { clockText } from '@/features/timetable/timetable-model';
import type { ChildRow, ConsentKind, ConsentRow, ResultRow, WorkRow } from './family-schema';

/* Pure text for the Parent pages (UI20-02 to UI20-10); no request, no JSX. */
export const childTabs = [
  { segment: '', label: 'Overview' }, { segment: 'timetable', label: 'Timetable' }, { segment: 'work', label: 'To do' },
  { segment: 'results', label: 'Results' }, { segment: 'attendance', label: 'Attendance' }, { segment: 'progress', label: 'Progress' },
  { segment: 'consents', label: 'Consents' },
] as const;
export type ChildTab = (typeof childTabs)[number]['segment'];
export const childHref = (studentId: string, tab: ChildTab = '') => `/children/${studentId}${tab ? `/${tab}` : ''}`;
export const fullName = (child: Pick<ChildRow, 'firstName' | 'lastName'>) => `${child.firstName} ${child.lastName}`.trim();

/** "Y2" → "Year 2"; anything else is shown as nothing rather than a raw code. */
export function yearText(level: string | null): string | undefined {
  const match = level ? /^Y([1-9]|1[0-2])$/.exec(level) : null;
  return match ? `Year ${match[1]}` : undefined;
}
export function classesText(child: ChildRow): string {
  return child.classes.length ? child.classes.map(row => row.name).join(', ') : 'No classes yet';
}

export const WORK_STATE_TEXT: Record<WorkRow['state'], string> = { NOT_STARTED: 'Not started', IN_PROGRESS: 'In progress', SUBMITTED: 'Submitted', MARKED: 'Marked' };
export function dueText(dueAt: string | null): string | undefined {
  const text = centreDateText(dueAt);
  return text ? `Due ${text}` : undefined;
}
/** Work due in the next 7 days and not yet submitted (Home and Overview). */
export function dueSoon(rows: readonly WorkRow[], now: Date, days = 7): WorkRow[] {
  const end = now.getTime() + days * 86_400_000;
  return rows.filter(row => (row.state === 'NOT_STARTED' || row.state === 'IN_PROGRESS') && row.dueAt && Date.parse(row.dueAt) >= now.getTime() && Date.parse(row.dueAt) <= end);
}

export function scoreText(row: Pick<ResultRow, 'score' | 'maxScore'>): string | undefined {
  if (row.score === null) return undefined;
  return row.maxScore !== null ? `Score ${row.score} out of ${row.maxScore}` : `Score ${row.score}`;
}
export function resultLine(row: ResultRow): string {
  const score = scoreText(row);
  const when = centreDateText(row.at);
  return [row.title, score, when ? `${row.kind === 'WRITING' ? 'published' : 'submitted'} ${when}` : undefined].filter(Boolean).join(' · ');
}

export const CONSENT_TEXT: Record<ConsentKind, { title: string; explain: (name: string) => string }> = {
  AI_MARKING: { title: 'AI-assisted marking', explain: name => `Tutors can ask the AI marking assistant for suggested feedback on ${name}'s writing. A Tutor always reviews and decides the mark; nothing from the assistant reaches ${name} unless the Tutor publishes it.` },
  MEDIA: { title: 'Photos and recordings', explain: name => `The centre can include ${name} in class photos and recordings shared with the class.` },
  COMMUNICATION: { title: 'Messages from the centre', explain: name => `The centre can send you messages about ${name}'s classes, sessions and work.` },
};
export function consentStatusText(row: Pick<ConsentRow, 'status' | 'recordedAt'>): string {
  const when = centreDateText(row.recordedAt);
  if (row.status === 'GIVEN') return when ? `Given ${when}` : 'Given';
  if (row.status === 'WITHDRAWN') return when ? `Withdrawn ${when}` : 'Withdrawn';
  return 'Not recorded';
}

const weekdayFormat = new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', weekday: 'long' });
/** UI20-02: the three Home card lines, each only when there is something to say. */
export function familyCardLines(sessions: readonly SessionRow[] | undefined, work: readonly WorkRow[] | undefined, results: readonly ResultRow[] | undefined, now: Date): string[] {
  const lines: string[] = [];
  const next = sessions?.find(row => row.status === 'SCHEDULED' && Date.parse(row.endsAt) >= now.getTime());
  if (next) lines.push(`Next session: ${weekdayFormat.format(new Date(next.startsAt))} ${clockText(next.startsAt)} · ${next.class.name}`);
  const due = work ? dueSoon(work, now).length : 0;
  if (due) lines.push(`Due this week: ${due} item${due === 1 ? '' : 's'}`);
  const latest = results?.[0];
  if (latest) lines.push([`Latest result: ${latest.title}`, scoreText(latest)].filter(Boolean).join(' · '));
  return lines;
}
