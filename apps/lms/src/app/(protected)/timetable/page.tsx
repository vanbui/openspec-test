import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { PageHeader } from '@/components/page/page-header';
import { addDays } from '@/features/classes/class-schedule';
import { EmptyState, UnavailableSection } from '@/features/shell/states';
import { SessionList } from '@/features/timetable/session-list';
import { dayHeading, groupByDay, parseWeek, rangeText, weekRange, weekStart } from '@/features/timetable/timetable-model';
import { rollTargets } from '@/features/timetable/timetable-roles';
import { getSessions } from '@/features/timetable/timetable-service';
import { centreDate } from '@/features/classes/class-schedule';

export const dynamic = 'force-dynamic';

/** The week view (SCH-03; UI19-02 to UI19-04): the caller's sessions for one centre week, grouped by day. */
export default async function TimetablePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const now = new Date();
  const monday = parseWeek((await searchParams).week, now);
  if (!monday) notFound();
  const { from, to } = weekRange(monday);
  const result = await getSessions(from, to);
  if (result.status === 'expired') redirect(`/sign-in?reason=session-ended&returnTo=${encodeURIComponent('/timetable')}`);
  if (result.status === 'refused' || result.status === 'not-found') notFound();
  const thisWeek = weekStart(centreDate(now));
  const week = (day: string) => day === thisWeek ? '/timetable' : `/timetable?week=${day}`;
  const navigation = <nav aria-label="Weeks" className="flex flex-wrap items-center gap-x-6 gap-y-2">
    <Link className="lms-inline-link inline-flex min-h-11 items-center" href={week(addDays(monday, -7))}>Previous week</Link>
    {monday !== thisWeek && <Link className="lms-inline-link inline-flex min-h-11 items-center" href="/timetable">This week</Link>}
    <Link className="lms-inline-link inline-flex min-h-11 items-center" href={week(addDays(monday, 7))}>Next week</Link>
  </nav>;
  const header = <PageHeader title="Timetable" lead={monday === thisWeek ? 'Your sessions this week.' : 'Your sessions for the week.'} headingTabIndex={-1} />;
  if (result.status !== 'available') return <div className="grid min-w-0 gap-6">{header}<p className="lms-metadata">{rangeText(monday)}</p>
    <UnavailableSection announce="status" message="We couldn't load your timetable. Try again." action={<Link className="lms-inline-link" href={week(monday)} prefetch={false}>Retry timetable</Link>} />{navigation}</div>;
  const days = groupByDay(result.data);
  const rollFor = await rollTargets(week(monday));
  return <div className="grid min-w-0 gap-6 wrap-anywhere">
    {header}
    <p className="lms-metadata">{rangeText(monday)}</p>
    {navigation}
    {days.length ? days.map(group => <section key={group.day} aria-labelledby={`day-${group.day}`} className="grid gap-3">
      <h2 id={`day-${group.day}`} className="lms-section-title">{dayHeading(group.day, now)}</h2>
      <SessionList rows={group.rows} now={now} label={dayHeading(group.day, now)} rollFor={rollFor} />
    </section>) : <EmptyState message="No sessions this week." />}
  </div>;
}
