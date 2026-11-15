import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getClassesPage } from '@/features/classes/classes-service';
import { MarkingQueue, MarkingQueueResults } from '@/features/marking/marking-queue';
import { getMarkingQueue, getMarkingCounts } from '@/features/marking/marking-service';
import { markingQueueQuerySchema, markingQueueHref, markingQueueLastPage, type MarkingQueueQuery } from '@/features/marking/marking-schema';
import { getShellAccess } from '@/features/access/access-service';
import { hasCapability, markingCapability } from '@/features/access/route-registry';

async function SubmissionCounts({ query, refresh }: { query: Record<string, string | string[] | undefined>; refresh: string }) {
  const result = await getMarkingCounts(query);
  if (result.status === 'expired') return <p role="status">Your session has ended. <Link href={`/sign-in?returnTo=${encodeURIComponent(refresh)}`}>Sign in again</Link></p>;
  if (result.status === 'refused' || result.status === 'not-found') return <p role="status">Marking unavailable. <Link href="/dashboard">Return to your dashboard</Link>.</p>;
  if (result.status !== 'available') return <div role="status"><p>Submission counts unavailable. Refresh counts to try again.</p><Link href={refresh}>Refresh submission counts</Link></div>;
  return <dl className="grid gap-4 sm:grid-cols-3">
    {([['Submitted', result.data.submitted], ['Awaiting publish', result.data.unreleased], ['Published', result.data.released]] as const).map(([label, value]) => <div key={label} className="rounded-lg border border-border bg-card p-4 text-card-foreground"><dt className="text-sm text-muted-foreground">{label}</dt><dd className="mt-2 text-2xl font-semibold tabular-nums">{value}</dd></div>)}
  </dl>;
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
  if (actor.status !== 'available' || !hasCapability(actor.access, markingCapability)) return <div className="space-y-6"><h1 className="text-2xl font-semibold">Marking</h1><p role="status">Marking unavailable. <Link href="/dashboard">Return to your dashboard</Link>.</p></div>;
  const parsed = markingQueueQuerySchema.safeParse(query);
  if (!parsed.success) return <div className="space-y-6"><h1 className="text-2xl font-semibold">Marking</h1><p role="status">Marking unavailable. <Link href="/dashboard">Return to your dashboard</Link>.</p></div>;
  const intent = parsed.data;
  // This existing read supplies linked choices only; it does not establish a Tutor membership flag.
  const choices = await getClassesPage({ page: '1', pageSize: '100' });
  if (intent.classId && (choices.status !== 'available' || !choices.data.classes.some(row => row.href === `/classes/${intent.classId}`))) return <div className="space-y-6"><h1 className="text-2xl font-semibold">Marking</h1><p role="status">Marking unavailable. <Link href="/marking">View all tutored classes</Link></p></div>;
  const key = markingQueueHref(intent);
  const countsQuery = intent.classId ? { classId: intent.classId } : {};
  return <div className="space-y-6">
    <h1 className="text-2xl font-semibold">Marking</h1>
    <MarkingQueue query={intent} choices={choices} content={<Suspense key={key} fallback={<p role="status" aria-busy="true">Loading marking queue…</p>}><QueueContent query={intent} /></Suspense>}>
      <section aria-label="Submission counts"><Suspense key={key} fallback={<p role="status" aria-busy="true">Loading submission counts…</p>}><SubmissionCounts query={countsQuery} refresh={key} /></Suspense></section>
    </MarkingQueue>
  </div>;
}
