import { PrivateImage } from '@/features/media/private-image';
import { renderMathMarkdown } from '@idambox/math-markdown/render-math-markdown';
import { SafeMath } from '@/features/content/safe-math';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { type SectionRetry, StatePanel } from '@/features/shell/state-panel';
import { EmptyState, FailureNotice, LiveMessage, LoadingState, UnavailableSection } from '@/features/shell/states';
import { homeworkPagination, type WritingList, type WritingPageResult } from './writing-service';
import type { Homework } from './writing-schema';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { PageHeader } from '@/components/page/page-header';
import { WorkList } from '@/components/page/work-list';
import { LocalTime } from '@/components/page/local-time';
import { homeworkStatuses } from './homework-status';

export function WritingSkeleton() {
  return <LoadingState label="homework" className="grid min-w-0 gap-6">
    <div aria-hidden="true" className="grid gap-6">
      {[0, 1, 2].map(key => <Card key={key} className="grid gap-4 p-4 md:p-6">
        <Skeleton className="h-7 w-full" /><Skeleton className="h-5 w-full" />
      </Card>)}
    </div>
  </LoadingState>;
}

function ClassesLink() {
  return <Link className="lms-inline-link" href="/classes">View my classes</Link>;
}

function WritingFailure({ result, retry }: {
  result: Exclude<WritingPageResult<unknown>, { status: 'available' }>; retry: SectionRetry;
}) {
  if (result.status === 'expired') return <p>Your session has ended. Sign in again to continue. Unsaved changes may be lost.</p>;
  if (result.status === 'refused' || result.status === 'not-found') return <FailureNotice announce="none" message="This homework is not available to you." detail="Return to your classes to view work you can access."><ClassesLink /></FailureNotice>;
  if (result.status === 'for-students') return <UnavailableSection announce="none" message="This page is for Students." detail="Review Student submissions for this homework from Marking." action={<Link href="/marking" className="lms-inline-link">Open marking</Link>} />;
  if (result.status === 'unenrolled') return <EmptyState message="You are not enrolled in a class yet." detail="Your learning work will appear after enrolment." action={<Link href="/profile" className="lms-inline-link">View profile</Link>} />;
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
  if (model.stale) return <UnavailableSection announce="none" message="This page of homework is unavailable. Return to the first page to continue." action={<Link className="lms-inline-link" href={model.classId ? `/homework?classId=${model.classId}` : '/homework'}>Back to first page</Link>} />;
  if (!model.homeworks.length) return <EmptyState title="You have no writing homework yet" message="Your class homework will appear here when it is available." action={<ClassesLink />} />;
  const now = new Date();
  return <div className="grid min-w-0 gap-6 wrap-anywhere">
    <WorkList label="Writing homework" items={model.homeworks.map(homework => ({
      key: homework.documentId, kind: 'homework', title: homework.title || 'Writing homework',
      href: `/homework/${homework.documentId}`, actionLabel: 'Open homework',
      due: homework.dueDate ? <LocalTime value={homework.dueDate} prefix="Due" /> : undefined,
      statuses: homeworkStatuses(homework, now),
    }))} />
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

export function HomeworkDetailView({ result, retry, scope, onSubmissionPage = false }: { result: WritingPageResult<Homework>; retry: SectionRetry; scope?: string; onSubmissionPage?: boolean }) {
  if (result.status !== 'available') return <>
    <PageHeader breadcrumb={<Breadcrumb trail={[{ href: '/homework', label: 'Homework' }]} current={onSubmissionPage ? 'Your submission' : 'Homework'} />} title="Homework" headingTabIndex={-1} /><WritingFailure result={result} retry={retry} />
  </>;
  const homework = result.data;
  return <div className="grid min-w-0 gap-8 wrap-anywhere">
    <PageHeader breadcrumb={onSubmissionPage
      ? <Breadcrumb trail={[{ href: '/homework', label: 'Homework' }, { href: `/homework/${homework.documentId}`, label: homework.title || 'Writing homework' }]} current="Your submission" />
      : <Breadcrumb trail={[{ href: '/homework', label: 'Homework' }]} current={homework.title || 'Writing homework'} />} title={homework.title || 'Writing homework'} headingTabIndex={-1} />
    {homework.dueDate && <p><LocalTime value={homework.dueDate} prefix="Due" /></p>}
    <Card className="grid min-w-0 gap-4 p-4 md:p-6">
      <h2 className="lms-section-title">Writing prompt</h2>
      {homework.promptText?.trim() ? <SafeMath html={renderMathMarkdown(homework.promptText)} label="Writing prompt content" /> : <p>The writing prompt is not available yet.</p>}
      {homework.promptImage && (homework.promptImage.documentId && scope ? <PrivateImage fileId={homework.promptImage.documentId} scope={scope} alt={homework.promptImage.name || "Writing prompt image"} /> : <LiveMessage>This image could not be loaded. Required prompt content is unavailable; writing submission is blocked.</LiveMessage>)}
    </Card>
    {!!homework.criteria?.length && <WritingCriteria criteria={homework.criteria} />}
    {!!homework.submissions.length && <section className="grid gap-4">
      <h2 className="lms-section-title">Your writing submissions</h2>
      <ul className="grid gap-2">
        {homework.submissions.map((submission, index) => <li key={submission.documentId}>
          <Link className="lms-inline-link" href={submission.href}>
            View {submission.submissionStatus === 'DRAFT' ? 'your draft' : 'your submission'}{homework.submissions.length > 1 ? ` ${index + 1}` : ''}
          </Link>
        </li>)}
      </ul>
    </section>}
  </div>;
}
