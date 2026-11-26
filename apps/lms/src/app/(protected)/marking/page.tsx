import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getClassesPage } from '@/features/classes/classes-service';
import { MarkingQueue, MarkingQueueResults } from '@/features/marking/marking-queue';
import { getMarkingQueue, getMarkingCounts } from '@/features/marking/marking-service';
import { markingQueueQuerySchema, markingQueueHref, markingQueueLastPage, type MarkingQueueQuery } from '@/features/marking/marking-schema';
import { getShellAccess } from '@/features/access/access-service';
import { hasCapability, markingCapability } from '@/features/access/route-registry';
import { PageHeader } from '@/components/page/page-header';
import { ExpiredState, FailureNotice, LoadingState, UnavailableSection } from '@/features/shell/states';

async function SubmissionCounts({ query, refresh, queueHref }: { query: Record<string, string | string[] | undefined>; refresh: string; queueHref: string }) {
  const result = await getMarkingCounts(query);
  if (result.status === 'expired') return <ExpiredState announce="status" message="Your session has ended." action={<Link className="lms-inline-link" href={`/sign-in?returnTo=${encodeURIComponent(refresh)}`}>Sign in again</Link>} />;
  if (result.status === 'refused' || result.status === 'not-found') return <FailureNotice announce="status" message="Marking unavailable."><Link className="lms-inline-link" href="/dashboard">Return to your dashboard</Link></FailureNotice>;
  if (result.status !== 'available') return <UnavailableSection announce="status" message="Submission counts unavailable. Refresh counts to try again." action={<Link className="lms-inline-link" href={refresh}>Refresh submission counts</Link>} />;
  // Only "Awaiting publish" can filter: it is the queue's one read (P13-01). The other tiles are counts.
  const tile = 'grid gap-1 rounded-lg border border-border bg-surface p-4 text-foreground';
  return <div className="grid gap-2">
    <ul className="grid gap-4 sm:grid-cols-3" aria-describedby="marking-counts-note">
      <li className={tile}><span className="lms-metadata">Submitted</span><span className="lms-section-title tabular-nums">{result.data.submitted}</span></li>
      <li className="min-w-0"><Link href={queueHref} aria-current="true" className={`${tile} relative h-full border-primary hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-ring`}>
        <span className="lms-metadata">Awaiting publish</span><span className="lms-section-title tabular-nums">{result.data.unreleased}</span>
        <span className="lms-metadata lms-inline-link">Show in queue</span>
      </Link></li>
      <li className={tile}><span className="lms-metadata">Published</span><span className="lms-section-title tabular-nums">{result.data.released}</span></li>
    </ul>
    <p id="marking-counts-note" className="lms-metadata text-muted-foreground">The queue lists submitted work that is awaiting publish.</p>
  </div>;
}
async function QueueContent({ query }: { query: MarkingQueueQuery }) {
  const result = await getMarkingQueue({ ...query, page: String(query.page), pageSize: String(query.pageSize) });
  if (result.status === 'available' && query.page > markingQueueLastPage(result.data)) redirect(markingQueueHref({ ...query, page: markingQueueLastPage(result.data) }));
  return <MarkingQueueResults result={result} query={query} />;
}
export default async function MarkingPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  // Navigation visibility is not authorization: the whole page needs the explicit Marking capability (Strapi still decides every read).
  const actor = await getShellAccess();
  if (actor.status !== 'available' || !hasCapability(actor.access, markingCapability)) return <div className="space-y-6"><PageHeader title="Marking" /><FailureNotice announce="status" message="Marking unavailable."><Link className="lms-inline-link" href="/dashboard">Return to your dashboard</Link></FailureNotice></div>;
  const parsed = markingQueueQuerySchema.safeParse(query);
  if (!parsed.success) return <div className="space-y-6"><PageHeader title="Marking" /><FailureNotice announce="status" message="Marking unavailable."><Link className="lms-inline-link" href="/dashboard">Return to your dashboard</Link></FailureNotice></div>;
  const intent = parsed.data;
  // This existing read supplies linked choices only; it does not establish a Tutor membership flag.
  const choices = await getClassesPage({ page: '1', pageSize: '100' });
  if (intent.classId && (choices.status !== 'available' || !choices.data.classes.some(row => row.href === `/classes/${intent.classId}`))) return <div className="space-y-6"><PageHeader title="Marking" /><FailureNotice announce="status" message="Marking unavailable."><Link className="lms-inline-link" href="/marking">View all tutored classes</Link></FailureNotice></div>;
  const key = markingQueueHref(intent);
  const countsQuery = intent.classId ? { classId: intent.classId } : {};
  return <div className="space-y-6">
    <PageHeader title="Marking" />
    <MarkingQueue query={intent} choices={choices} content={<Suspense key={key} fallback={<LoadingState label="marking queue" />}><QueueContent query={intent} /></Suspense>}>
      <section aria-label="Submission counts"><Suspense key={key} fallback={<LoadingState label="submission counts" rows={1} />}><SubmissionCounts query={countsQuery} refresh={key} queueHref={markingQueueHref({ ...intent, page: 1 })} /></Suspense></section>
    </MarkingQueue>
  </div>;
}
