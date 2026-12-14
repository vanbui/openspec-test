import Link from 'next/link';
import { notFound } from 'next/navigation';
import { childContext } from '@/features/family/family-page';
import { childHref } from '@/features/family/family-model';
import { getChildProgress } from '@/features/family/family-service';
import { ChildFrame, ChildUnavailable } from '@/features/family/family-view';
import { ScoreTrend, TopicSummary } from '@/features/progress/progress-charts';
import { EmptyState, UnavailableSection } from '@/features/shell/states';

export const dynamic = 'force-dynamic';

/** UI20-09: the child's topic summary and score trend, as the child sees them. */
export default async function ChildProgressPage({ params }: { params: Promise<{ studentId: string }> }) {
  const { studentId } = await params;
  const self = childHref(studentId, 'progress');
  const context = await childContext(studentId, self);
  if (context.status !== 'available') return <ChildUnavailable href={self} what="this child" />;
  const result = await getChildProgress(studentId);
  if (result.status === 'refused' || result.status === 'not-found') notFound();
  const name = context.child.firstName;
  return <ChildFrame child={context.child} family={context.children} tab="progress">
    {result.status !== 'available'
      ? <UnavailableSection announce="status" message={`We couldn't load ${name}'s progress. Try again.`} action={<Link className="lms-inline-link" href={self} prefetch={false}>Retry</Link>} />
      : <>
        <section aria-labelledby="child-topics" className="grid min-w-0 gap-3"><h2 id="child-topics" className="lms-section-title">{name}&apos;s topics</h2>
          {result.data.mastery.length ? <TopicSummary rows={result.data.mastery} /> : <EmptyState message={`No topic results for ${name} yet.`} />}</section>
        <section aria-labelledby="child-trend" className="grid min-w-0 gap-3"><h2 id="child-trend" className="lms-section-title">{name}&apos;s test scores</h2>
          {result.data.scoreTrend.length ? <ScoreTrend rows={result.data.scoreTrend} /> : <EmptyState message={`No test scores for ${name} yet.`} />}</section>
      </>}
  </ChildFrame>;
}
