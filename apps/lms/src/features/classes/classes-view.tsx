import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Pagination } from '@/components/ui/pagination';
import { SectionRefusal, StatePanel, type SectionRetry } from '@/features/shell/state-panel';
import type { Result } from '@/features/shell/result';
import type { ClassesModel, PaginationModel } from './classes-service';
import { ClassCard } from './class-card';

export function ClassesContent({ result, pagination, retry, dashboardAllowed }: { result: Result<ClassesModel>; pagination?: PaginationModel; retry: SectionRetry; dashboardAllowed: boolean }) {
  if (result.status === 'expired') return null;
  if (result.status === 'refused') return <SectionRefusal dashboardAllowed={dashboardAllowed} />;
  if (result.status !== 'available') return <StatePanel message="We couldn’t load your classes. Please try again." retryLabel="Retry classes" retry={retry} rateLimited={result.status === 'rate-limited'} retryAt={result.status === 'rate-limited' ? result.retryAt : undefined} />;
  if (result.data.stale) return <div className="lms-state-panel"><p>This page of classes is unavailable. Return to the first page to continue.</p><Link className="lms-inline-link" href="/classes">Back to first page</Link></div>;
  if (result.data.classes.length === 0) return <div className="lms-state-panel"><h2 className="lms-section-title">No classes yet</h2><p>Your classes will appear here when you’re enrolled. If you expected a class, contact your learning centre.</p></div>;
  return <div className="grid gap-6"><ul className="grid min-w-0 gap-6 lg:grid-cols-2">{result.data.classes.map((item, index) => <li className="min-w-0" key={item.href ?? index}><ClassCard item={item} /></li>)}</ul><Pagination model={pagination} /></div>;
}

export function ClassesSkeleton() {
  return <section aria-busy="true" aria-label="Loading classes" className="grid gap-6"><p role="status" aria-live="polite">Loading classes</p><ul className="grid gap-6 lg:grid-cols-2" aria-hidden="true">{[0, 1, 2, 3].map(row => <li key={row}><Card className="grid gap-4"><Skeleton className="h-7 w-full" /><Skeleton className="h-5 w-full" /><Skeleton className="h-5 w-full" /></Card></li>)}</ul></section>;
}
