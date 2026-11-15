import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { SectionRefusal, StatePanel, type SectionRetry } from '@/features/shell/state-panel';
import type { DashboardModel } from './dashboard-service';

export function DashboardClasses({ result, retry }: { result: DashboardModel['classes']; retry: SectionRetry }) {
  if (!result || result.status === 'expired') return null;
  if (result.status === 'refused') return <SectionRefusal dashboardAllowed />;
  if (result.status !== 'available') return <StatePanel message="We couldn’t load your classes. Please try again." retryLabel="Retry classes" retry={retry} rateLimited={result.status === 'rate-limited'} retryAt={result.status === 'rate-limited' ? result.retryAt : undefined} />;
  if (result.data.classes.length === 0) return <div className="lms-state-panel"><h3 className="lms-section-title">No classes yet</h3><p>Your classes will appear here when you’re enrolled. If you expected a class, contact your learning centre.</p></div>;
  return <ul className="grid min-w-0 gap-6 lg:grid-cols-2">{result.data.classes.map((item, index) => <li key={item.href ?? index} className="min-w-0">
    <Card className="h-full">
      {item.href ? <Link href={item.href} className="grid min-w-0 gap-4 wrap-anywhere text-foreground">
        <div className="flex min-w-0 items-start justify-between gap-4"><h3 className="lms-section-title lms-inline-link">{item.title}</h3><ChevronRight className="lms-icon" aria-hidden="true" /></div>
        <ClassMetadata item={item} />
      </Link> : <div className="grid gap-4 wrap-anywhere"><h3 className="lms-section-title">{item.title}</h3><ClassMetadata item={item} /></div>}
    </Card>
  </li>)}</ul>;
}

function ClassMetadata({ item }: { item: { subjectLevel: string; period: string; schedule: string } }) {
  return <dl className="grid gap-2 lms-metadata"><div><dt>Subject / level</dt><dd>{item.subjectLevel}</dd></div><div><dt>Period</dt><dd>{item.period}</dd></div><div><dt>Schedule</dt><dd>{item.schedule}</dd></div></dl>;
}

export function DashboardView({ model, retry }: { model: DashboardModel; retry: SectionRetry }) {
  return <div className="grid gap-8">
    <header><h1 className="lms-page-title" tabIndex={-1}>{model.greeting}</h1><p>Continue with your classes, or check your profile.</p>{model.profileAllowed && <Link className="lms-inline-link" href="/profile">View profile</Link>}</header>
    {model.classes && <section aria-labelledby="classes-title" className="grid min-w-0 gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4"><h2 id="classes-title" className="lms-section-title">Your classes</h2><Link className="lms-inline-link" href="/classes">View all classes</Link></div>
      <DashboardClasses result={model.classes} retry={retry} />
    </section>}
  </div>;
}

export function DashboardSkeleton() {
  return <section aria-busy="true" aria-label="Loading classes" className="grid gap-6">
    <p role="status" aria-live="polite">Loading classes</p><Skeleton className="h-8 w-full" />
    <div className="grid gap-6 lg:grid-cols-2" aria-hidden="true">{[0, 1].map(row => <Card key={row} className="grid gap-4"><Skeleton className="h-7 w-full" /><Skeleton className="h-5 w-full" /><Skeleton className="h-5 w-full" /></Card>)}</div>
  </section>;
}
