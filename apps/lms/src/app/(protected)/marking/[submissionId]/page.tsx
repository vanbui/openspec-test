import Link from 'next/link';
import { notFound } from 'next/navigation';
import { renderMathMarkdown } from '@idambox/math-markdown/render-math-markdown';
import { SafeMath } from '@/features/content/safe-math';
import { getMarkingWorkspace } from '@/features/marking/marking-service';
import { MarkingWorkspace } from '@/features/marking/marking-workspace';
import { PageHeader } from '@/components/page/page-header';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { FailureNotice } from '@/features/shell/states';
import { createMarkingQueueService } from '@/features/marking/marking-service';
import { markingQueueContext, markingQueueHref, markingReturnQuerySchema, type MarkingQueueIntent } from '@/features/marking/marking-schema';
import { getTutoredStudent } from '@/features/tutor/tutor-service';
import { earlierMarks } from '@/features/tutor/tutor-model';
import { MarkingHistory } from '@/features/tutor/marking-history';
import { AmendMark } from '@/features/marking/amend-mark';

/** Publish and next (UI17-12): the first row of the same queue, read fresh, that is not the item just published. */
async function nextInQueue(context: MarkingQueueIntent, after: string): Promise<string | null> {
  const result = await createMarkingQueueService({ baseUrl: process.env.LMS_API_BASE_URL })({ ...context, page: '1', pageSize: '25' });
  if (result.status !== 'available') return null;
  const next = result.data.rows.find(row => row.documentId !== after);
  return next ? markingQueueHref(markingQueueContext(context), `/marking/${next.documentId}`) : null;
}

export default async function MarkingDetailPage({ params, searchParams }: { params: Promise<{ submissionId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { submissionId } = await params;
  // An unknown or malformed queue context is dropped rather than refused: the item itself is still the Tutor's to mark.
  const parsedContext = markingReturnQuerySchema.safeParse(await searchParams);
  const context = parsedContext.success ? markingQueueContext(parsedContext.data) : {};
  const result = await getMarkingWorkspace(submissionId);
  // QA-06: a submission outside the Tutor's classes and a missing one are the same 404.
  if (result.status === 'refused' || result.status === 'not-found') notFound();
  if (result.status !== 'available') return <div className="space-y-4">
    <PageHeader breadcrumb={<Breadcrumb trail={[{ href: '/marking', label: 'Marking' }]} current="Submission" />} title="Marking" />
    <FailureNotice announce="status" message={result.status === 'expired' ? 'Your session has ended.' : result.status === 'unavailable' ? 'Submission could not be loaded. Try again.' : 'Submission unavailable.'}>
      <div className="lms-recovery-actions">{result.status === 'expired' && <Link href="/sign-in" className="lms-inline-link">Sign in again</Link>}
        <Link href="/marking" className="lms-inline-link">Return to marking</Link></div>
    </FailureNotice>
  </div>;
  const prompt = result.data.writingHomework.promptText;
  const queueHref = markingQueueHref(context);
  // Class context and the Student's earlier marks come from the Tutor Student page read; an outage leaves them out.
  const student = await getTutoredStudent(result.data.student.documentId);
  const history = student.status === 'available' ? earlierMarks(student.data, result.data.writingHomework.documentId, result.data.documentId) : undefined;
  async function next() {
    'use server';
    return nextInQueue(context, submissionId);
  }
  return <MarkingWorkspace key={`${result.scope}:${result.data.documentId}`} initial={result.data} scope={result.scope} canSave={result.canSave}
    context={{ queueHref, className: history?.className, next,
      amend: result.data.published && result.data.releasedAt && result.canSave ? <AmendMark initial={result.data} scope={result.scope} /> : undefined,
      history: history ? <MarkingHistory rows={history.rows} studentHref={`/students/${result.data.student.documentId}`} /> : undefined }}
    prompt={prompt?.trim() ? <SafeMath html={renderMathMarkdown(prompt)} label="Writing prompt content" /> : <p>Marking context incomplete. The prompt needed for publishing is unavailable.</p>} />;
}
