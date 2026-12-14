import { calendarDateText } from '@/lib/format';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { Card } from '@/components/ui/card';
import { SectionRefusal, type SectionRetry, StatePanel } from '@/features/shell/state-panel';
import { EmptyState, FailureNotice, LoadingState } from '@/features/shell/states';
import { type Result } from '@/features/shell/result';
import type { ClassDetailModel, ModulesModel, PaginationModel } from './classes-service';
import { ClassMetadata } from './class-card';
import { PageHeader } from '@/components/page/page-header';
import { DescriptionList } from '@/components/page/description-list';
import { WorkList } from '@/components/page/work-list';
import { Badge } from '@/components/ui/badge';
import { SecondaryDetails } from '@/components/page/secondary-details';

export function ClassUnavailable() {
  return <section className="grid gap-6"><PageHeader title="Class unavailable" headingTabIndex={-1} /><FailureNotice announce="none" message="This class is unavailable. Return to your classes to continue."><Link className="lms-inline-link" href="/classes">Back to classes</Link></FailureNotice></section>;
}
export function ModulesView({ result, pagination, retry, dashboardAllowed }: { result: Result<ModulesModel>; pagination?: PaginationModel; retry: SectionRetry; dashboardAllowed: boolean }) {
  if (result.status === 'expired') return null;
  if (result.status === 'refused') return <SectionRefusal dashboardAllowed={dashboardAllowed} />;
  if (result.status !== 'available') return <StatePanel message="We couldn't load your modules. Try again." retryLabel="Retry modules" retry={retry} rateLimited={result.status === 'rate-limited'} retryAt={result.status === 'rate-limited' ? result.retryAt : undefined} />;
  // A stale subordinate page has generic recovery, never an empty-modules claim.
  if (result.data.stale) return <StatePanel message="We couldn't load your modules. Try again." retryLabel="Retry modules" retry={retry} />;
  if (!result.data.modules.length) return <EmptyState headingLevel={3} title="No modules yet" message="Your Tutor will add work here." />;
  // R2: below 768px the first module with something to do starts open and the rest closed; wider, all start open.
  const firstActionable = result.data.modules.findIndex(module => module.resources.some(resource => resource.actionable));
  return <div className="grid gap-6"><ul className="grid gap-4">{result.data.modules.map((item, index) => <li key={item.id ?? index}><Card className="grid gap-4 wrap-anywhere">
    <SecondaryDetails key={item.id ?? index} mobileOpen={index === firstActionable} summary={<span className="flex flex-wrap items-center gap-x-4 gap-y-2"><h3 className="lms-section-title">{item.title}</h3>{item.type && <Badge>{item.type}</Badge>}</span>}><div className="grid gap-4">
    {item.description?.trim() && <p className="whitespace-pre-wrap">{item.description.trim()}</p>}
    <DescriptionList className="lms-metadata gap-2" items={[{ term: 'Starts', value: calendarDateText(item.start) ? <time dateTime={item.start}>{calendarDateText(item.start)}</time> : undefined }, { term: 'Ends', value: calendarDateText(item.end) ? <time dateTime={item.end}>{calendarDateText(item.end)}</time> : undefined }]} />
    {item.resources?.length > 0 && <WorkList label={`${item.title}: items`} headingLevel={4} items={item.resources.map(resource => ({
      key: resource.key, kind: resource.type, title: resource.title, statuses: resource.statuses, actionLabel: resource.actionLabel,
      ...(resource.kind === 'link' ? { href: resource.href } : { note: resource.note }),
    }))} />}
    </div></SecondaryDetails>
  </Card></li>)}</ul><Pagination model={pagination} /></div>;
}
export function ClassDetailView({ model, pagination, retry, dashboardAllowed, announcements }: { announcements?: ReactNode; model: ClassDetailModel; pagination?: PaginationModel; retry: SectionRetry; dashboardAllowed: boolean }) {
  return <div className="grid min-w-0 gap-8 wrap-anywhere"><section className="grid gap-6"><PageHeader breadcrumb={<Breadcrumb current={model.summary.title} />} title={model.summary.title} headingTabIndex={-1} /><ClassMetadata item={model.summary} />
    {model.meeting ? <div className="grid gap-2"><a className="lms-button inline-flex w-fit items-center gap-2 rounded-full bg-primary text-primary-foreground" href={model.meeting} target="_blank" rel="noopener noreferrer">Join class<ExternalLink className="lms-icon" aria-hidden="true" /></a><p className="lms-metadata">Opens in a new tab</p></div> : <div><p>Meeting link not available</p><p>Check your class schedule or contact your learning centre.</p></div>}
    {model.description?.trim() && <p className="whitespace-pre-wrap">{model.description.trim()}</p>}</section>{announcements}<section aria-labelledby="modules-title" className="grid gap-6"><h2 className="lms-section-title" id="modules-title">Modules</h2><ModulesView result={model.modules} pagination={pagination} retry={retry} dashboardAllowed={dashboardAllowed} /></section></div>;
}
export function ClassDetailSkeleton() {
  return <LoadingState label="modules" className="grid gap-6"><div aria-hidden="true" className="grid gap-6"><Skeleton className="h-8 w-full" /><Skeleton className="h-6 w-full" />{[0, 1, 2].map(row => <Card key={row} className="grid gap-4"><Skeleton className="h-7 w-full" /><Skeleton className="h-5 w-full" /></Card>)}</div></LoadingState>;
}
