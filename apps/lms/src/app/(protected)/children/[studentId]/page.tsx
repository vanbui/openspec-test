import Link from 'next/link';
import { notFound } from 'next/navigation';
import { childContext } from '@/features/family/family-page';
import { childHref, dueSoon } from '@/features/family/family-model';
import { getChildAttendance, getChildResults, getChildSessions, getChildWork } from '@/features/family/family-service';
import { ChildFrame, ChildResultsList, ChildUnavailable, ChildWorkList } from '@/features/family/family-view';
import { addDays, centreDate } from '@/features/classes/class-schedule';
import { EmptyState, UnavailableSection } from '@/features/shell/states';
import { SessionList } from '@/features/timetable/session-list';

export const dynamic = 'force-dynamic';

/** UI20-05: a child's next sessions, due work, latest results and attendance (FAM-02). */
export default async function ChildOverviewPage({ params }: { params: Promise<{ studentId: string }> }) {
  const { studentId } = await params;
  const self = childHref(studentId);
  const context = await childContext(studentId, self);
  if (context.status !== 'available') return <ChildUnavailable href={self} what="this child" />;
  const { child, children } = context;
  const now = new Date();
  const today = centreDate(now);
  const [sessions, work, results, attendance] = await Promise.all([getChildSessions(studentId, today, addDays(today, 27)), getChildWork(studentId),
    getChildResults(studentId, 1), getChildAttendance(studentId, 1)]);
  if ([sessions, work, results, attendance].some(result => result.status === 'not-found' || result.status === 'refused')) notFound();
  const failed = (what: string, tab: string) => <UnavailableSection announce="status" headingLevel={2} message={`We couldn't load ${what}.`}
    action={<Link className="lms-inline-link" href={`${self}/${tab}`} prefetch={false}>Open {what}</Link>} />;
  const seeAll = (tab: string, label: string) => <Link className="lms-inline-link inline-flex min-h-11 items-center" href={`${self}/${tab}`}>{label}</Link>;
  return <ChildFrame child={child} family={children} tab="">
    <section aria-labelledby="overview-sessions" className="grid min-w-0 gap-3"><h2 id="overview-sessions" className="lms-section-title">Next sessions</h2>
      {sessions.status === 'available' ? sessions.data.length ? <SessionList rows={sessions.data.filter(row => Date.parse(row.endsAt) >= now.getTime()).slice(0, 3)} now={now} label="Next sessions" />
        : <EmptyState message={`No sessions coming up for ${child.firstName}.`} /> : failed('sessions', 'timetable')}
      {seeAll('timetable', 'See the timetable')}</section>
    <section aria-labelledby="overview-due" className="grid min-w-0 gap-3"><h2 id="overview-due" className="lms-section-title">Due soon</h2>
      {work.status === 'available' ? (() => { const due = dueSoon(work.data, now).slice(0, 5);
        return due.length ? <ChildWorkList rows={due} label="Due soon" /> : <EmptyState message={`Nothing due this week for ${child.firstName}.`} />; })() : failed('due work', 'work')}
      {seeAll('work', 'See all work')}</section>
    <section aria-labelledby="overview-results" className="grid min-w-0 gap-3"><h2 id="overview-results" className="lms-section-title">Latest results</h2>
      {results.status === 'available' ? results.data.data.length ? <ChildResultsList rows={results.data.data.slice(0, 3)} firstName={child.firstName} />
        : <EmptyState message={`No published results for ${child.firstName} yet.`} /> : failed('results', 'results')}
      {seeAll('results', 'See all results')}</section>
    <section aria-labelledby="overview-attendance" className="grid min-w-0 gap-3"><h2 id="overview-attendance" className="lms-section-title">Attendance</h2>
      {attendance.status === 'available' ? (() => { const { present, late, absent, excused } = attendance.data.meta.counts; const recorded = present + late + absent + excused;
        return <p className="lms-body">{recorded ? `Attended ${present + late} of ${recorded} sessions` : 'No attendance recorded yet.'}</p>; })() : failed('attendance', 'attendance')}
      {seeAll('attendance', 'See attendance')}</section>
  </ChildFrame>;
}
