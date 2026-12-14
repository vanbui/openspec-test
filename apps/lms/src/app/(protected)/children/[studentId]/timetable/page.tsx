import Link from 'next/link';
import { notFound } from 'next/navigation';
import { addDays, centreDate } from '@/features/classes/class-schedule';
import { childContext } from '@/features/family/family-page';
import { childHref } from '@/features/family/family-model';
import { getChildSessions } from '@/features/family/family-service';
import { ChildFrame, ChildUnavailable } from '@/features/family/family-view';
import { EmptyState, UnavailableSection } from '@/features/shell/states';
import { SessionList } from '@/features/timetable/session-list';
import { dayHeading, groupByDay, parseWeek, rangeText, weekRange, weekStart } from '@/features/timetable/timetable-model';

export const dynamic = 'force-dynamic';

/** UI20-06: the child's week (SCH-03 for parents, FAM-02); no online link and no roll. */
export default async function ChildTimetablePage({ params, searchParams }: { params: Promise<{ studentId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { studentId } = await params;
  const now = new Date();
  const monday = parseWeek((await searchParams).week, now);
  if (!monday) notFound();
  const base = childHref(studentId, 'timetable');
  const context = await childContext(studentId, base);
  if (context.status !== 'available') return <ChildUnavailable href={base} what="this child" />;
  const { from, to } = weekRange(monday);
  const result = await getChildSessions(studentId, from, to);
  if (result.status === 'refused' || result.status === 'not-found') notFound();
  const thisWeek = weekStart(centreDate(now));
  const week = (day: string) => day === thisWeek ? base : `${base}?week=${day}`;
  const navigation = <nav aria-label="Weeks" className="flex flex-wrap items-center gap-x-6 gap-y-2">
    <Link className="lms-inline-link inline-flex min-h-11 items-center" href={week(addDays(monday, -7))}>Previous week</Link>
    {monday !== thisWeek && <Link className="lms-inline-link inline-flex min-h-11 items-center" href={base}>This week</Link>}
    <Link className="lms-inline-link inline-flex min-h-11 items-center" href={week(addDays(monday, 7))}>Next week</Link>
  </nav>;
  return <ChildFrame child={context.child} family={context.children} tab="timetable">
    <p className="lms-metadata">{rangeText(monday)}</p>
    {navigation}
    {result.status !== 'available'
      ? <UnavailableSection announce="status" message={`We couldn't load ${context.child.firstName}'s timetable. Try again.`} action={<Link className="lms-inline-link" href={week(monday)} prefetch={false}>Retry timetable</Link>} />
      : (() => { const days = groupByDay(result.data); return days.length ? days.map(group => <section key={group.day} aria-labelledby={`day-${group.day}`} className="grid gap-3">
        <h2 id={`day-${group.day}`} className="lms-section-title">{dayHeading(group.day, now)}</h2>
        <SessionList rows={group.rows} now={now} label={dayHeading(group.day, now)} />
      </section>) : <EmptyState message="No sessions this week." />; })()}
  </ChildFrame>;
}
