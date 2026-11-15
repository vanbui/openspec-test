import type { ReactNode } from 'react';
import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { Card } from '@/components/ui/card';
import { SectionRefusal, StatePanel, type SectionRetry } from '@/features/shell/state-panel';
import type { Result } from '@/features/shell/result';
import type { ClassDetailModel, ModulesModel, PaginationModel } from './classes-service';
import { ClassMetadata } from './class-card';

export function ClassUnavailable() {
  return <section className="lms-state-panel"><h1 className="lms-page-title" tabIndex={-1}>Class unavailable</h1><p>This class is unavailable. Return to your classes to continue.</p><Link className="lms-inline-link" href="/classes">Back to classes</Link></section>;
}
export function ModulesView({ result, pagination, retry, dashboardAllowed }: { result: Result<ModulesModel>; pagination?: PaginationModel; retry: SectionRetry; dashboardAllowed: boolean }) {
  if (result.status === 'expired') return null;
  if (result.status === 'refused') return <SectionRefusal dashboardAllowed={dashboardAllowed} />;
  if (result.status !== 'available') return <StatePanel message="We couldn’t load module summaries. Please try again." retryLabel="Retry modules" retry={retry} rateLimited={result.status === 'rate-limited'} retryAt={result.status === 'rate-limited' ? result.retryAt : undefined} />;
  // A stale subordinate page has generic recovery, never an empty-modules claim.
  if (result.data.stale) return <StatePanel message="We couldn’t load module summaries. Please try again." retryLabel="Retry modules" retry={retry} />;
  if (!result.data.modules.length) return <div className="lms-state-panel"><h3 className="lms-section-title">No modules yet</h3><p>Module summaries will appear here when they’re available for your class.</p></div>;
  return <div className="grid gap-6"><ul className="grid gap-4">{result.data.modules.map((item, index) => <li key={index}><Card className="grid gap-4 wrap-anywhere"><h3 className="lms-section-title">{item.title}</h3><p className="whitespace-pre-wrap">{item.description}</p><dl className="grid gap-2 lms-metadata"><div><dt>Type</dt><dd>{item.type}</dd></div><div><dt>Start date</dt><dd>{item.start}</dd></div><div><dt>End date</dt><dd>{item.end}</dd></div></dl>{item.resources?.length > 0 && <ul className="space-y-3">{item.resources.map(resource => <li key={resource.href}><Link className="lms-inline-link" href={resource.href} prefetch={false}>{resource.title}</Link></li>)}</ul>}</Card></li>)}</ul><Pagination model={pagination} /></div>;
}
export function ClassDetailView({ model, pagination, retry, dashboardAllowed, announcements }: { announcements?: ReactNode; model: ClassDetailModel; pagination?: PaginationModel; retry: SectionRetry; dashboardAllowed: boolean }) {
  return <div className="grid min-w-0 gap-8 wrap-anywhere"><Breadcrumb current={model.summary.title} /><section className="grid gap-6"><h1 className="lms-page-title mb-0" tabIndex={-1}>{model.summary.title}</h1><ClassMetadata item={model.summary} />
    {model.meeting ? <div className="grid gap-2"><a className="lms-button inline-flex w-fit items-center gap-2 rounded-full bg-primary text-primary-foreground" href={model.meeting} target="_blank" rel="noopener noreferrer">Join class<ExternalLink className="lms-icon" aria-hidden="true" /></a><p className="lms-metadata">Opens in a new tab</p></div> : <div><p>Meeting link not available</p><p>Check your class schedule or contact your learning centre.</p></div>}
    <p className="whitespace-pre-wrap">{model.description}</p></section>{announcements}<section aria-labelledby="modules-title" className="grid gap-6"><h2 className="lms-section-title" id="modules-title">Modules</h2><ModulesView result={model.modules} pagination={pagination} retry={retry} dashboardAllowed={dashboardAllowed} /></section></div>;
}
export function ClassDetailSkeleton() {
  return <section aria-busy="true" aria-label="Loading module summaries" className="grid gap-6"><p role="status" aria-live="polite">Loading module summaries</p><div aria-hidden="true" className="grid gap-6"><Skeleton className="h-8 w-full" /><Skeleton className="h-6 w-full" />{[0, 1, 2].map(row => <Card key={row} className="grid gap-4"><Skeleton className="h-7 w-full" /><Skeleton className="h-5 w-full" /></Card>)}</div></section>;
}
