import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Pagination } from '@/components/ui/pagination';
import { SectionRefusal, type SectionRetry, StatePanel } from '@/features/shell/state-panel';
import { EmptyState, LoadingState, UnavailableSection } from '@/features/shell/states';
import type { Result } from '@/features/shell/result';
import type { ClassesModel, PaginationModel } from './classes-service';
import { ClassCard } from './class-card';

export function ClassesContent({ result, pagination, retry, dashboardAllowed, audience = 'student' }: { result: Result<ClassesModel>; pagination?: PaginationModel; retry: SectionRetry; dashboardAllowed: boolean; audience?: 'tutor' | 'student' }) {
  if (result.status === 'expired') return null;
  if (result.status === 'refused') return <SectionRefusal dashboardAllowed={dashboardAllowed} />;
  if (result.status !== 'available') return <StatePanel message="We couldn’t load your classes. Please try again." retryLabel="Retry classes" retry={retry} rateLimited={result.status === 'rate-limited'} retryAt={result.status === 'rate-limited' ? result.retryAt : undefined} />;
  if (result.data.stale) return <UnavailableSection announce="none" message="This page of classes is unavailable. Return to the first page to continue." action={<Link className="lms-inline-link" href="/classes">Back to first page</Link>} />;
  if (result.data.classes.length === 0 && audience === 'tutor') return <EmptyState title="No assigned classes yet" message="Classes you teach will appear here once your learning centre assigns them to you." />;
  if (result.data.classes.length === 0) return <EmptyState title="No classes yet" message="Your classes will appear here when you’re enrolled. If you expected a class, contact your learning centre." />;
  return <div className="grid gap-6"><ul className="grid min-w-0 gap-6 lg:grid-cols-2">{[...result.data.classes.filter(item => !item.past), ...result.data.classes.filter(item => item.past)].map((item, index) => <li className="min-w-0" key={item.href ?? index}><ClassCard item={item} /></li>)}</ul><Pagination model={pagination} /></div>;
}

export function ClassesSkeleton() {
  return <LoadingState label="classes" className="grid gap-6"><ul className="grid gap-6 lg:grid-cols-2" aria-hidden="true">{[0, 1, 2, 3].map(row => <li key={row}><Card className="grid gap-4"><Skeleton className="h-7 w-full" /><Skeleton className="h-5 w-full" /><Skeleton className="h-5 w-full" /></Card></li>)}</ul></LoadingState>;
}
