import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Pagination } from '@/components/ui/pagination';
import { childContext } from '@/features/family/family-page';
import { childHref } from '@/features/family/family-model';
import { getChildResults } from '@/features/family/family-service';
import { ChildFrame, ChildResultsList, ChildUnavailable } from '@/features/family/family-view';
import { EmptyState, UnavailableSection } from '@/features/shell/states';

export const dynamic = 'force-dynamic';
const pageOf = (value: string | string[] | undefined) => typeof value === 'string' && /^[1-9]\d{0,3}$/.test(value) ? Number(value) : value === undefined ? 1 : undefined;

/** UI20-08: published marks and submitted scores only (D-14); never drafts, unpublished or AI text. */
export default async function ChildResultsPage({ params, searchParams }: { params: Promise<{ studentId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { studentId } = await params;
  const page = pageOf((await searchParams).page);
  if (page === undefined) notFound();
  const self = childHref(studentId, 'results');
  const context = await childContext(studentId, self);
  if (context.status !== 'available') return <ChildUnavailable href={self} what="this child" />;
  const result = await getChildResults(studentId, page);
  if (result.status === 'refused' || result.status === 'not-found') notFound();
  if (result.status === 'available' && page > Math.max(1, result.data.meta.pagination.pageCount)) notFound();
  const link = (target: number) => target > 1 ? `${self}?page=${target}` : self;
  return <ChildFrame child={context.child} family={context.children} tab="results">
    {result.status !== 'available'
      ? <UnavailableSection announce="status" message={`We couldn't load ${context.child.firstName}'s results. Try again.`} action={<Link className="lms-inline-link" href={link(page)} prefetch={false}>Retry</Link>} />
      : <>{result.data.data.length ? <ChildResultsList rows={result.data.data} firstName={context.child.firstName} /> : <EmptyState message={`No published results for ${context.child.firstName} yet.`} />}
        {(() => { const { pageCount } = result.data.meta.pagination; return <Pagination model={pageCount > 1 ? { label: `Page ${page} of ${pageCount}`, ...(page > 1 ? { previous: link(page - 1) } : {}), ...(page < pageCount ? { next: link(page + 1) } : {}) } : undefined} />; })()}</>}
  </ChildFrame>;
}
