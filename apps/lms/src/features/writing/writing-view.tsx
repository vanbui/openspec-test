import { PrivateImage } from '@/features/media/private-image';
import { renderMathMarkdown } from '@idambox/math-markdown/render-math-markdown';
import { SafeMath } from '@/features/content/safe-math';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { StatePanel, type SectionRetry } from '@/features/shell/state-panel';
import { homeworkDate, homeworkPagination, type WritingList, type WritingPageResult } from './writing-service';
import type { Homework } from './writing-schema';

export function WritingSkeleton() {
  return <section aria-busy="true" aria-label="Loading homework" className="grid min-w-0 gap-6">
    <p role="status" aria-live="polite">Loading homework…</p>
    <div aria-hidden="true" className="grid gap-6">
      {[0, 1, 2].map(key => <Card key={key} className="grid gap-4 p-4 md:p-6">
        <Skeleton className="h-7 w-full" /><Skeleton className="h-5 w-full" />
      </Card>)}
    </div>
  </section>;
}

function ClassesLink() {
  return <Link className="lms-inline-link" href="/classes">View my classes</Link>;
}

function WritingFailure({ result, retry }: {
  result: Exclude<WritingPageResult<unknown>, { status: 'available' }>; retry: SectionRetry;
}) {
  if (result.status === 'expired') return <p>Your session has ended. Sign in again to continue. Unsaved changes may be lost.</p>;
  if (result.status === 'refused' || result.status === 'not-found') return <div className="lms-state-panel p-4 md:p-6">
    <p>This homework is not available to you.</p>
    <p>Return to your classes to view work you can access.</p>
    <ClassesLink />
  </div>;
  if (result.status === 'unenrolled') return <div className="lms-state-panel p-4 md:p-6">
    <p>You are not enrolled in a class yet.</p>
    <p>Your learning work will appear after enrolment.</p>
    <Link href="/profile" className="lms-inline-link">View profile</Link>
  </div>;
  const membership = result.status === 'membership-unavailable';
  const message = result.status === 'rate-limited' ? 'Please wait before trying again.'
    : membership ? 'We could not check your class access.'
      : result.status === 'unavailable' && result.reason !== 'malformed'
        ? 'Learning services are unavailable right now. Try again shortly.'
        : 'We could not load your homework. Try loading it again.';
  return <StatePanel message={message} retryLabel={membership ? 'Retry class access' : 'Retry homework'}
    retry={retry} retryAt={result.status === 'rate-limited' ? result.retryAt : undefined} />;
}

export function HomeworkListView({ result, retry }: { result: WritingPageResult<WritingList>; retry: SectionRetry }) {
  if (result.status !== 'available') return <WritingFailure result={result} retry={retry} />;
  const model = result.data;
  if (model.stale) return <div className="lms-state-panel p-4 md:p-6">
    <p>This page of homework is unavailable. Return to the first page to continue.</p>
    <Link className="lms-inline-link" href={model.classId ? `/homework?classId=${model.classId}` : '/homework'}>Back to first page</Link>
  </div>;
  if (!model.homeworks.length) return <div className="lms-state-panel p-4 md:p-6">
    <h2 className="lms-section-title">You have no writing homework yet.</h2>
    <p>Your class homework will appear here when it is available.</p>
    <ClassesLink />
  </div>;
  return <div className="grid min-w-0 gap-6 wrap-anywhere">
    <ul className="grid gap-4">
      {model.homeworks.map(homework => <li key={homework.documentId}>
        <Card className="grid gap-2 p-4 md:p-6">
          <h2 className="lms-section-title">{homework.title || 'Writing homework'}</h2>
          {homework.dueDate && <p>Due {homeworkDate(homework.dueDate)}</p>}
          <Link className="lms-inline-link" href={`/homework/${homework.documentId}`} aria-label={`Open homework: ${homework.title || 'Writing homework'}`}>
            Open homework
          </Link>
        </Card>
      </li>)}
    </ul>
    <Pagination model={homeworkPagination(model)} />
  </div>;
}

function WritingCriteria({ criteria }: { criteria: NonNullable<Homework['criteria']> }) {
  return <details className="lms-state-panel p-4 md:p-6">
    <summary className="lms-inline-link">Writing criteria</summary>
    <ul className="grid gap-4 mt-4">
      {criteria.map((criterion, index) => <li key={criterion.documentId ?? index}>
        <h2 className="lms-section-title">{criterion.name || 'Writing criterion'}</h2>
        {criterion.description && <p className="whitespace-pre-wrap">{criterion.description}</p>}
        {criterion.tiers && <ul className="grid gap-2">
          {criterion.tiers.map((tier, i) => <li key={i}>
            {tier.points !== undefined && <span>{tier.points} points: </span>}<span>{tier.description}</span>
          </li>)}
        </ul>}
      </li>)}
    </ul>
  </details>;
}

export function HomeworkDetailView({ result, retry, scope }: { result: WritingPageResult<Homework>; retry: SectionRetry; scope?: string }) {
  if (result.status !== 'available') return <>
    <h1 className="lms-page-title" tabIndex={-1}>Homework</h1><WritingFailure result={result} retry={retry} />
  </>;
  const homework = result.data;
  return <div className="grid min-w-0 gap-8 wrap-anywhere">
    <Link href="/homework" className="lms-inline-link">Back to homework</Link>
    <h1 className="lms-page-title mb-0" tabIndex={-1}>{homework.title || 'Writing homework'}</h1>
    {homework.dueDate && <p>Due {homeworkDate(homework.dueDate)}</p>}
    <Card className="grid min-w-0 gap-4 p-4 md:p-6">
      <h2 className="lms-section-title">Writing prompt</h2>
      {homework.promptText?.trim() ? <SafeMath html={renderMathMarkdown(homework.promptText)} label="Writing prompt content" /> : <p>The writing prompt is not available yet.</p>}
      {homework.promptImage && (homework.promptImage.documentId && scope ? <PrivateImage fileId={homework.promptImage.documentId} scope={scope} alt={homework.promptImage.name || "Writing prompt image"} /> : <p role="status">This image could not be loaded. Required prompt content is unavailable; writing submission is blocked.</p>)}
    </Card>
    {!!homework.criteria?.length && <WritingCriteria criteria={homework.criteria} />}
    {!!homework.submissions.length && <section className="grid gap-4">
      <h2 className="lms-section-title">Your writing submissions</h2>
      <ul className="grid gap-2">
        {homework.submissions.map((submission, index) => <li key={submission.documentId}>
          <Link className="lms-inline-link" href={submission.href}>
            View {submission.submissionStatus === 'DRAFT' ? 'draft' : 'writing submission'} {index + 1}
          </Link>
        </li>)}
      </ul>
    </section>}
  </div>;
}
