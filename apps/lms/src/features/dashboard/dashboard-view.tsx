import type { ReactNode } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { SectionRefusal, type SectionRetry, StatePanel } from '@/features/shell/state-panel';
import { EmptyState, FailureNotice, LoadingState } from '@/features/shell/states';
import type { DashboardModel, NewsModel, ToMarkModel } from './dashboard-service';
import { currentClasses } from './dashboard-model';
import { PageHeader } from '@/components/page/page-header';
import { ClassMetadata } from '@/features/classes/class-card';
import type { ClassCardModel } from '@/features/classes/classes-service';
import { WorkList } from '@/components/page/work-list';
import { LocalTime } from '@/components/page/local-time';
import { workItem } from '@/features/work/todo-view';
import { bucketWork } from '@/features/work/todo-model';
import type { WorkInventory } from '@/features/work/work-service';
import { cameBack, type ResultItem } from '@/features/work/results-model';
import { nextOccurrence, occurrenceText, parseWeekday, weekdayOf, centreDate } from '@/features/classes/class-schedule';
import { followUpRows, reasonText, type FollowUpRow } from '@/features/tutor/roster-model';
import type { Rosters } from '@/features/tutor/roster-service';
import { SessionItem, SessionList } from '@/features/timetable/session-list';
import { sessionsOn, upcomingChanges } from '@/features/timetable/timetable-model';
import type { SessionRow } from '@/features/timetable/timetable-schema';

function Section({ id, title, action, children }: { id: string; title: string; action?: ReactNode; children: ReactNode }) {
  return <section aria-labelledby={`${id}-title`} className="grid min-w-0 gap-4">
    <div className="flex flex-wrap items-baseline justify-between gap-4"><h2 id={`${id}-title`} className="lms-section-title">{title}</h2>{action}</div>
    {children}
  </section>;
}

export function DashboardClasses({ result, retry }: { result: DashboardModel['classes']; retry: SectionRetry }) {
  if (!result || result.status === 'expired') return null;
  if (result.status === 'refused') return <SectionRefusal dashboardAllowed />;
  if (result.status !== 'available') return <StatePanel message="We couldn’t load your classes. Please try again." retryLabel="Retry classes" retry={retry} rateLimited={result.status === 'rate-limited'} retryAt={result.status === 'rate-limited' ? result.retryAt : undefined} />;
  const { current, pastHidden } = currentClasses(result.data.classes);
  if (result.data.classes.length === 0) return <EmptyState headingLevel={3} title="No classes yet" message="Your classes will appear here when you’re enrolled. If you expected a class, contact your learning centre." />;
  return <div className="grid gap-4">
    {current.length === 0 ? <p>You have no classes this term.</p> : <ul className="grid min-w-0 gap-6 lg:grid-cols-2">{current.map((item, index) => <li key={item.href ?? index} className="min-w-0">
      <Card className="h-full">
        {item.href ? <Link href={item.href} className="grid min-w-0 gap-4 wrap-anywhere text-foreground">
          <div className="flex min-w-0 items-start justify-between gap-4"><h3 className="lms-section-title lms-inline-link">{item.title}</h3><ChevronRight className="lms-icon" aria-hidden="true" /></div>
          <ClassMetadata item={item} />
        </Link> : <div className="grid gap-4 wrap-anywhere"><h3 className="lms-section-title">{item.title}</h3><ClassMetadata item={item} /></div>}
      </Card>
    </li>)}</ul>}
    {pastHidden > 0 && <p className="lms-metadata">Past classes are on <Link className="lms-inline-link" href="/classes">My classes</Link>.</p>}
  </div>;
}

/** Next class (UI18-06): the soonest current class with a recognised day; never a guessed time (P18-12). */
/** Classes with no dated session in the window keep the Phase 18 usual-day reading (P19-02, P19-12). */
const withoutSessions = (items: ClassCardModel[], scheduled?: ReadonlySet<string>) => scheduled ? items.filter(item => !item.href || !scheduled.has(item.href)) : items;
const classHrefs = (sessions: readonly SessionRow[]) => new Set(sessions.map(row => `/classes/${row.class.documentId}`));

export function NextClassView({ classes, now, teaching = new Set(), sessions }: { classes: DashboardModel['classes']; now: Date; teaching?: ReadonlySet<string>; sessions?: readonly SessionRow[] }) {
  if (!classes || classes.status !== 'available' || classes.data.classes.length === 0) return null;
  // P19-12: the soonest dated session of a class the caller learns in; a cancelled one still shows, with its badge.
  const upcoming = sessions?.filter(row => !teaching.has(`/classes/${row.class.documentId}`) && Date.parse(row.endsAt) >= now.getTime())
    .sort((a, b) => a.startsAt < b.startsAt ? -1 : 1)[0];
  if (upcoming) return <Section id="next-class" title="Next class"><ul className="grid min-w-0 gap-3"><SessionItem row={upcoming} now={now} /></ul></Section>;
  // A person with both roles: the classes they teach are on Today, not Next class (WR-02).
  const next = withoutSessions(currentClasses(classes.data.classes).current, sessions ? classHrefs(sessions) : undefined).filter(item => !item.href || !teaching.has(item.href)).flatMap(item => {
    const weekday = parseWeekday(item.schedule === 'Not provided' ? undefined : item.schedule);
    const day = weekday === undefined ? undefined : nextOccurrence(weekday, item.dates ?? {}, now);
    return day ? [{ item, day }] : [];
  }).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0) || a.item.title.localeCompare(b.item.title, 'en-AU'))[0];
  return <Section id="next-class" title="Next class">
    {next ? <Card className="grid min-w-0 gap-2 wrap-anywhere">
      <h3 className="lms-section-title">{next.item.href ? <Link className="lms-inline-link" href={next.item.href}>{next.item.title}</Link> : next.item.title}</h3>
      <p><time dateTime={next.day}>{occurrenceText(next.day, now)}</time></p>
      <p className="lms-metadata">{next.item.schedule}</p>
    </Card> : <p>Your class times are listed under Your classes.</p>}
  </Section>;
}

/** Due this week (UI18-07): every Overdue and This week item, Later as one line, never capped (P18-09). */
export function DueThisWeekView({ inventory, now }: { inventory: WorkInventory | undefined; now: Date }) {
  if (!inventory?.applicable) return null;
  const buckets = bucketWork(inventory.entries, now);
  const due = [...buckets.overdue, ...buckets.thisWeek];
  const later = buckets.later.length;
  return <Section id="due" title="Due this week" action={<Link className="lms-inline-link" href="/todo">View all to do</Link>}>
    {!inventory.complete && <FailureNotice message="Some of your work couldn’t be loaded. Please try again." announce="status"><Link className="lms-inline-link" href="/dashboard" prefetch={false}>Retry</Link></FailureNotice>}
    {due.length > 0 ? <WorkList label="Due this week" headingLevel={3} items={due.map(entry => {
      const item = workItem(entry);
      return buckets.overdue.includes(entry) ? { ...item, statuses: [{ label: 'Overdue', tone: 'warning' as const }, ...(item.statuses ?? [])] } : item;
    })} /> : inventory.complete && <p>Nothing due this week.</p>}
    {later > 0 && inventory.complete && <Link className="lms-inline-link w-fit" href="/todo">{later} more due later</Link>}
  </Section>;
}

function resultItem(item: ResultItem) {
  return { key: item.key, kind: item.kind, title: item.title, href: item.href, context: item.context, statuses: [item.status],
    due: item.date ? <LocalTime value={item.date.value} prefix={item.date.prefix} /> : undefined, ...(item.score ? { meta: [`Score ${item.score}`] } : {}) };
}
export { resultItem };

/** Came back (UI18-08): the newest results from the last two weeks; every other result is one click away. */
export function CameBackView({ inventory, results, now }: { inventory: WorkInventory | undefined; results: ResultItem[]; now: Date }) {
  if (!inventory?.applicable) return null;
  const recent = cameBack(results, now);
  return <Section id="came-back" title="Came back" action={<Link className="lms-inline-link" href="/results">All results</Link>}>
    {!inventory.complete && recent.length === 0 ? <p className="lms-metadata">Some results couldn’t be loaded. <Link className="lms-inline-link" href="/results">All results</Link></p>
      : recent.length > 0 ? <WorkList label="Came back" headingLevel={3} items={recent.map(resultItem)} /> : <p>Nothing new in the last two weeks.</p>}
    {!inventory.complete && recent.length > 0 && <p className="lms-metadata">Some results couldn’t be loaded. <Link className="lms-inline-link" href="/results">All results</Link></p>}
  </Section>;
}

/** News (UI18-09): its own section, so work never crowds announcements out (LUAT-031). */
export function NewsView({ model }: { model: NewsModel }) {
  if (!model.applicable) return null;
  return <Section id="news" title="News" action={<Link className="lms-inline-link" href="/announcements">All announcements</Link>}>
    {model.items.length > 0 ? <WorkList label="News" headingLevel={3} items={model.items.map(item => ({ key: item.key, kind: 'announcement' as const, title: item.title,
      href: item.href, context: item.context, statuses: [{ label: 'New', tone: 'info' as const }], due: <LocalTime value={item.posted} prefix="Posted" /> }))} />
      : !model.incomplete && <p>No new announcements.</p>}
    {model.incomplete && <p className="lms-metadata">Some announcements couldn’t be loaded. <Link className="lms-inline-link" href="/dashboard" prefetch={false}>Retry</Link></p>}
  </Section>;
}

/** Today (UI18-14): the Tutor's current classes whose usual day is today; Phase 19 switches this to sessions. */
export function TodayView({ classes, now, teaching, sessions, rollFor }: { classes: DashboardModel['classes']; now: Date; teaching?: ReadonlySet<string>; sessions?: readonly SessionRow[]; rollFor?: ReadonlySet<string> | 'all' }) {
  if (!classes || classes.status !== 'available') return null;
  const today = centreDate(now);
  const tutored = (href: string | undefined) => !teaching || (href !== undefined && teaching.has(href));
  // P19-12: today's dated sessions of tutored classes, cancelled ones included with their badge.
  const dated = sessions ? sessionsOn(sessions, today).filter(row => tutored(`/classes/${row.class.documentId}`)) : [];
  // Only classes the caller tutors (WR-02), on a day inside the class's own dates (WR-03), and only those without sessions.
  const usual = withoutSessions(currentClasses(classes.data.classes).current, sessions ? classHrefs(sessions) : undefined).filter(item => tutored(item.href)
    && (() => { const weekday = parseWeekday(item.schedule); return weekday !== undefined && weekdayOf(today) === weekday && nextOccurrence(weekday, item.dates ?? {}, now) === today; })());
  const fallback = !sessions || currentClasses(classes.data.classes).current.some(item => tutored(item.href) && item.href !== undefined && !classHrefs(sessions).has(item.href));
  return <Section id="today" title="Today">
    {dated.length > 0 && <SessionList rows={dated} now={now} label="Today’s sessions" rollFor={rollFor} />}
    {usual.length > 0 && <ul className="grid min-w-0 gap-3">{usual.map((item: ClassCardModel, index) => <li key={item.href ?? index} className="min-w-0 wrap-anywhere">
      <Card className="grid gap-1"><h3 className="lms-section-title">{item.href ? <Link className="lms-inline-link" href={item.href}>{item.title}</Link> : item.title}</h3><p className="lms-metadata">{item.schedule}</p></Card>
    </li>)}</ul>}
    {dated.length + usual.length === 0 && <p>No classes today.</p>}
    {fallback && <p className="lms-metadata">Based on each class’s usual day.</p>}
  </Section>;
}

/** Changes to your timetable (UI19-09): cancelled, moved and make-up sessions in the next 14 days; omitted when none. */
export function TimetableChangesView({ sessions, now }: { sessions?: readonly SessionRow[]; now: Date }) {
  const rows = sessions ? upcomingChanges(sessions, now) : [];
  if (!rows.length) return null;
  return <Section id="timetable-changes" title="Changes to your timetable" action={<Link className="lms-inline-link" href="/timetable">Full timetable</Link>}>
    <SessionList rows={rows} now={now} label="Changes to your timetable" />
  </Section>;
}

const tile = 'relative grid h-full gap-1 rounded-lg border border-border bg-surface p-4 text-foreground hover:bg-surface-hover has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring';
const stretchedLink = "lms-inline-link outline-none after:absolute after:inset-0 after:rounded-lg after:content-['']";

/** Marking (UI18-15): To mark and Ready to publish across all tutored classes, then To mark per class. */
export function ToMarkView({ model }: { model: ToMarkModel }) {
  if (!model.applicable) return null;
  const figure = (count: number | undefined, label: string, state: string) => <li className="min-w-0"><div className={tile}>
    <p className="lms-section-title tabular-nums"><Link href={`/marking?state=${state}`} className={stretchedLink} aria-label={count === undefined ? `${label}: count unavailable` : `${count} ${label}`}>
      {count === undefined ? <span className="lms-metadata">Count unavailable</span> : count}</Link></p>
    <p className="lms-metadata">{label}</p>
  </div></li>;
  return <Section id="to-mark" title="Marking" action={<Link className="lms-inline-link" href="/marking">Open marking</Link>}>
    <ul className="grid min-w-0 gap-4 sm:grid-cols-2">{figure(model.totals?.toMark, 'to mark', 'to-mark')}{figure(model.totals?.readyToPublish, 'ready to publish', 'ready-to-publish')}</ul>
    {model.classes.length > 0 && <div className="grid gap-3"><h3 className="lms-section-title">By class</h3>
      <ul className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3">{model.classes.map(row => <li key={row.classId} className="min-w-0"><div className={tile}>
        <p className="lms-metadata wrap-anywhere"><Link href={`/marking?classId=${row.classId}`} className={stretchedLink}
          aria-label={row.count === undefined ? `${row.title}: count unavailable` : `${row.title}: ${row.count} to mark`}>{row.title}</Link></p>
        <p className="lms-section-title tabular-nums">{row.count === undefined ? <span className="lms-metadata">Count unavailable</span> : <>{row.count} <span className="lms-metadata">to mark</span></>}</p>
      </div></li>)}</ul></div>}
  </Section>;
}

export const FOLLOW_UP_LIMIT = 8;
/** Students to follow up (UI18-16): one click from Home to the Student page (SC2). */
export function FollowUpView({ rosters, now }: { rosters: Rosters; now: Date }) {
  if (!rosters.applicable) return null;
  const rows: FollowUpRow[] = followUpRows(rosters.rosters, now);
  const shown = rows.slice(0, FOLLOW_UP_LIMIT);
  return <Section id="follow-up" title="Students to follow up" action={<Link className="lms-inline-link" href="/students">All Students</Link>}>
    {shown.length > 0 ? <ul className="grid min-w-0 gap-3">{shown.map(row => <li key={`${row.studentId}:${row.classId}`} className="min-w-0 wrap-anywhere">
      <Card className="grid gap-1"><h3 className="lms-section-title"><Link className="lms-inline-link" href={`/students/${row.studentId}?classId=${row.classId}`}>{row.name}</Link></h3>
        <p className="lms-metadata">{row.className} · {reasonText(row.reasons)}</p></Card>
    </li>)}</ul> : rosters.failedClasses === 0 && !rosters.truncated && <p>No one needs following up.</p>}
    {rows.length > shown.length && <Link className="lms-inline-link w-fit" href="/students?followUp=1">{rows.length - shown.length} more</Link>}
    {rosters.failedClasses > 0 && <p className="lms-metadata">We couldn’t check {rosters.failedClasses} of your classes. <Link className="lms-inline-link" href="/dashboard" prefetch={false}>Retry</Link></p>}
    {rosters.truncated && <p className="lms-metadata">Showing 25 of your classes.</p>}
  </Section>;
}

export function DashboardView({ model, retry, sections }: { model: DashboardModel; retry: SectionRetry; sections?: ReactNode }) {
  return <div className="grid gap-8">
    <header className="grid gap-2"><PageHeader title={model.greeting} headingTabIndex={-1} /><p>{model.intro}</p></header>
    {sections}
    {model.classes && <Section id="classes" title="Your classes" action={<Link className="lms-inline-link" href="/classes">View all classes</Link>}>
      <DashboardClasses result={model.classes} retry={retry} />
    </Section>}
  </div>;
}

export function DashboardSkeleton() {
  return <LoadingState label="classes" className="grid gap-6">
    <Skeleton className="h-8 w-full" />
    <div className="grid gap-6 lg:grid-cols-2" aria-hidden="true">{[0, 1].map(row => <Card key={row} className="grid gap-4"><Skeleton className="h-7 w-full" /><Skeleton className="h-5 w-full" /><Skeleton className="h-5 w-full" /></Card>)}</div>
  </LoadingState>;
}
