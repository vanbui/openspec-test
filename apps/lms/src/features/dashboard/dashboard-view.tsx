import type { ReactNode } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { SectionRefusal, type SectionRetry, StatePanel } from '@/features/shell/state-panel';
import { EmptyState, LoadingState } from '@/features/shell/states';
import type { DashboardModel } from './dashboard-service';
import { PageHeader } from '@/components/page/page-header';
import { ClassMetadata } from '@/features/classes/class-card';
import { WorkList } from '@/components/page/work-list';
import { LocalTime } from '@/components/page/local-time';
import type { NextUpModel, ToMarkModel } from './dashboard-service';

export function DashboardClasses({ result, retry }: { result: DashboardModel['classes']; retry: SectionRetry }) {
  if (!result || result.status === 'expired') return null;
  if (result.status === 'refused') return <SectionRefusal dashboardAllowed />;
  if (result.status !== 'available') return <StatePanel message="We couldn’t load your classes. Please try again." retryLabel="Retry classes" retry={retry} rateLimited={result.status === 'rate-limited'} retryAt={result.status === 'rate-limited' ? result.retryAt : undefined} />;
  if (result.data.classes.length === 0) return <EmptyState headingLevel={3} title="No classes yet" message="Your classes will appear here when you’re enrolled. If you expected a class, contact your learning centre." />;
  return <ul className="grid min-w-0 gap-6 lg:grid-cols-2">{result.data.classes.map((item, index) => <li key={item.href ?? index} className="min-w-0">
    <Card className="h-full">
      {item.href ? <Link href={item.href} className="grid min-w-0 gap-4 wrap-anywhere text-foreground">
        <div className="flex min-w-0 items-start justify-between gap-4"><h3 className="lms-section-title lms-inline-link">{item.title}</h3><ChevronRight className="lms-icon" aria-hidden="true" /></div>
        <ClassMetadata item={item} />
      </Link> : <div className="grid gap-4 wrap-anywhere"><h3 className="lms-section-title">{item.title}</h3><ClassMetadata item={item} /></div>}
    </Card>
  </li>)}</ul>;
}

export function NextUpView({ model }: { model: NextUpModel }) {
  if (!model.applicable) return null;
  return <section aria-labelledby="next-up-title" className="grid min-w-0 gap-4">
    <h2 id="next-up-title" className="lms-section-title">Next up</h2>
    {model.items.length === 0 && !model.incomplete && <EmptyState headingLevel={3} title="You’re all caught up" message="New homework, open tests, feedback and announcements will appear here." />}
    {model.items.length > 0 && <WorkList label="Next up" headingLevel={3} items={model.items.map(item => ({
      key: item.key, kind: item.kind, title: item.title, href: item.href, context: item.context, statuses: [item.status],
      due: item.date ? <LocalTime value={item.date.value} prefix={item.date.prefix} /> : undefined,
    }))} />}
    {model.incomplete && <p className="lms-metadata">Some items couldn’t be loaded. <Link className="lms-inline-link" href="/dashboard" prefetch={false}>Refresh</Link></p>}
  </section>;
}

export function ToMarkView({ model }: { model: ToMarkModel }) {
  if (!model.applicable) return null;
  const tile = 'relative grid h-full gap-1 rounded-lg border border-border bg-surface p-4 text-foreground hover:bg-surface-hover has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring';
  return <section aria-labelledby="to-mark-title" className="grid min-w-0 gap-4">
    <div className="flex flex-wrap items-baseline justify-between gap-4"><h2 id="to-mark-title" className="lms-section-title">To mark</h2>
      <Link className="lms-inline-link" href="/marking">{model.total !== undefined ? `Open marking (${model.total} awaiting publish)` : 'Open marking'}</Link></div>
    {model.classes.length === 0 ? <p>Your marking counts will appear here for the classes you teach.</p>
      : <ul className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3">{model.classes.map(row => <li key={row.classId} className="min-w-0"><div className={tile}>
        <h3 className="lms-metadata wrap-anywhere"><Link href={`/marking?classId=${row.classId}`} className="lms-inline-link outline-none after:absolute after:inset-0 after:rounded-lg after:content-['']"
          aria-label={row.count === undefined ? `${row.title}: count unavailable` : `${row.title}: ${row.count} to mark`}>{row.title}</Link></h3>
        <p className="lms-section-title tabular-nums">{row.count === undefined ? <span className="lms-metadata">Count unavailable</span> : <>{row.count} <span className="lms-metadata">to mark</span></>}</p>
      </div></li>)}</ul>}
  </section>;
}

export function DashboardView({ model, retry, nextUp, toMark }: { model: DashboardModel; retry: SectionRetry; nextUp?: ReactNode; toMark?: ReactNode }) {
  return <div className="grid gap-8">
    <header className="grid gap-2"><PageHeader title={model.greeting} headingTabIndex={-1} /><p>Here’s what to do next, and your classes.</p>{model.profileAllowed && <Link className="lms-inline-link" href="/profile">View profile</Link>}</header>
    {toMark}
    {nextUp}
    {model.classes && <section aria-labelledby="classes-title" className="grid min-w-0 gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4"><h2 id="classes-title" className="lms-section-title">Your classes</h2><Link className="lms-inline-link" href="/classes">View all classes</Link></div>
      <DashboardClasses result={model.classes} retry={retry} />
    </section>}
  </div>;
}

export function DashboardSkeleton() {
  return <LoadingState label="classes" className="grid gap-6">
    <Skeleton className="h-8 w-full" />
    <div className="grid gap-6 lg:grid-cols-2" aria-hidden="true">{[0, 1].map(row => <Card key={row} className="grid gap-4"><Skeleton className="h-7 w-full" /><Skeleton className="h-5 w-full" /><Skeleton className="h-5 w-full" /></Card>)}</div>
  </LoadingState>;
}
