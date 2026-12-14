import Link from 'next/link';
import { notFound } from 'next/navigation';
import { childContext } from '@/features/family/family-page';
import { childHref } from '@/features/family/family-model';
import { getChildWork } from '@/features/family/family-service';
import { ChildFrame, ChildUnavailable, ChildWorkList } from '@/features/family/family-view';
import { EmptyState, UnavailableSection } from '@/features/shell/states';

export const dynamic = 'force-dynamic';

/** UI20-07: the child's homework and tests with their state; parents read and never act as the child. */
export default async function ChildWorkPage({ params }: { params: Promise<{ studentId: string }> }) {
  const { studentId } = await params;
  const self = childHref(studentId, 'work');
  const context = await childContext(studentId, self);
  if (context.status !== 'available') return <ChildUnavailable href={self} what="this child" />;
  const result = await getChildWork(studentId);
  if (result.status === 'refused' || result.status === 'not-found') notFound();
  return <ChildFrame child={context.child} family={context.children} tab="work">
    {result.status !== 'available'
      ? <UnavailableSection announce="status" message={`We couldn't load ${context.child.firstName}'s work. Try again.`} action={<Link className="lms-inline-link" href={self} prefetch={false}>Retry</Link>} />
      : result.data.length ? <ChildWorkList rows={result.data} label={`${context.child.firstName}'s work`} /> : <EmptyState message={`Nothing due for ${context.child.firstName}.`} />}
  </ChildFrame>;
}
