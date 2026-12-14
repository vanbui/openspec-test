import { Suspense } from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getClassesPage } from '@/features/classes/classes-service';
import { MarkingQueue, MarkingQueueResults } from '@/features/marking/marking-queue';
import { getMarkingQueue, getMarkingCounts } from '@/features/marking/marking-service';
import { MARKING_QUEUE_STATES, MARKING_QUEUE_STATE_LABELS, markingQueueQuerySchema, markingQueueHref, markingQueueLastPage, type MarkingQueueQuery } from '@/features/marking/marking-schema';
import { getClassHomework, getClassStudents } from '@/features/tutor/tutor-service';
import { getShellAccess } from '@/features/access/access-service';
import { hasCapability, markingCapability } from '@/features/access/route-registry';
import { PageHeader } from '@/components/page/page-header';
import { ExpiredState, FailureNotice, LoadingState, UnavailableSection } from '@/features/shell/states';

async function SubmissionCounts({ query, refresh, intent }: { query: Record<string, string | string[] | undefined>; refresh: string; intent: MarkingQueueQuery }) {
  const result = await getMarkingCounts(query);
  if (result.status === 'expired') return <ExpiredState announce="status" message="Your session has ended." action={<Link className="lms-inline-link" href={`/sign-in?returnTo=${encodeURIComponent(refresh)}`}>Sign in again</Link>} />;
  if (result.status === 'refused' || result.status === 'not-found') return <FailureNotice announce="status" message="Marking unavailable."><Link className="lms-inline-link" href="/dashboard">Return to your dashboard</Link></FailureNotice>;
  if (result.status !== 'available') return <UnavailableSection announce="status" message="Submission counts unavailable. Refresh counts to try again." action={<Link className="lms-inline-link" href={refresh}>Refresh submission counts</Link>} />;
  // TUT-10 (UI17-09): each tile is the queue view it counts; the active one is marked by text, border and aria-current.
  const totals = { 'to-mark': result.data.toMark, 'ready-to-publish': result.data.readyToPublish, published: result.data.released };
  return <ul className="grid gap-4 sm:grid-cols-3">
    {MARKING_QUEUE_STATES.map(state => {
      const active = intent.state === state;
      return <li key={state}><Link href={markingQueueHref({ ...intent, state, page: 1 })} aria-current={active ? 'true' : undefined}
        className={`grid min-h-11 gap-1 rounded-lg border bg-surface p-4 text-foreground no-underline hover:bg-surface-muted ${active ? 'border-2 border-primary' : 'border-border'}`}>
        <span className="lms-metadata">{MARKING_QUEUE_STATE_LABELS[state]}</span>
        <span className="lms-section-title tabular-nums">{totals[state]}</span>
      </Link></li>;
    })}
  </ul>;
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
  // QA-06: without the Marking capability the page answers 404, like any other refused page.
  if (actor.status === 'available' && !hasCapability(actor.access, markingCapability)) notFound();
  if (actor.status !== 'available') return <div className="space-y-6"><PageHeader title="Marking" /><FailureNotice announce="status" message="Marking unavailable."><Link className="lms-inline-link" href="/dashboard">Return to your dashboard</Link></FailureNotice></div>;
  const parsed = markingQueueQuerySchema.safeParse(query);
  if (!parsed.success) return <div className="space-y-6"><PageHeader title="Marking" /><FailureNotice announce="status" message="Marking unavailable."><Link className="lms-inline-link" href="/dashboard">Return to your dashboard</Link></FailureNotice></div>;
  const intent = parsed.data;
  // This existing read supplies linked choices only; it does not establish a Tutor membership flag.
  const choices = await getClassesPage({ page: '1', pageSize: '100' });
  if (intent.classId && (choices.status !== 'available' || !choices.data.classes.some(row => row.href === `/classes/${intent.classId}`))) return <div className="space-y-6"><PageHeader title="Marking" /><FailureNotice announce="status" message="Marking unavailable."><Link className="lms-inline-link" href="/marking">View all tutored classes</Link></FailureNotice></div>;
  const key = markingQueueHref(intent);
  const countsQuery = intent.classId ? { classId: intent.classId } : {};
  // Homework and Student choices come from complete Tutor reads of the chosen class; an outage leaves those filters off.
  const [homework, students] = intent.classId ? await Promise.all([getClassHomework(intent.classId), getClassStudents(intent.classId)]) : [undefined, undefined];
  if ((intent.homeworkId && (homework?.status !== 'available' || !homework.data.some(row => row.documentId === intent.homeworkId)))
    || (intent.studentId && (students?.status !== 'available' || !students.data.some(row => row.documentId === intent.studentId)))) {
    return <div className="space-y-6"><PageHeader title="Marking" /><FailureNotice announce="status" message="Marking unavailable."><Link className="lms-inline-link" href={markingQueueHref({ classId: intent.classId })}>Clear filters</Link></FailureNotice></div>;
  }
  const filters = {
    homework: homework?.status === 'available' ? homework.data.map(row => ({ id: row.documentId, title: row.title?.trim() || 'Homework title unavailable' })) : undefined,
    students: students?.status === 'available' ? students.data.map(row => ({ id: row.documentId, title: row.displayName })) : undefined,
  };
  return <div className="space-y-6">
    <PageHeader title="Marking" />
    <MarkingQueue query={intent} choices={choices} filters={filters} content={<Suspense key={key} fallback={<LoadingState label="marking queue" />}><QueueContent query={intent} /></Suspense>}>
      <section aria-label="Submission counts"><Suspense key={key} fallback={<LoadingState label="submission counts" rows={1} />}><SubmissionCounts query={countsQuery} refresh={key} intent={intent} /></Suspense></section>
    </MarkingQueue>
  </div>;
}
