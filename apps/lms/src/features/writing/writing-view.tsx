import { PrivateImage } from '@/features/media/private-image';
import { renderMathMarkdown } from '@idambox/math-markdown/render-math-markdown';
import { SafeMath } from '@/features/content/safe-math';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { type SectionRetry, StatePanel } from '@/features/shell/state-panel';
import { EmptyState, FailureNotice, LiveMessage, LoadingState, UnavailableSection } from '@/features/shell/states';
import { homeworkPagination, type WritingList, type WritingPageResult } from './writing-service';
import type { Homework } from './writing-schema';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { PageHeader } from '@/components/page/page-header';
import { WorkList, type WorkStatus } from '@/components/page/work-list';
import { Badge } from '@/components/ui/badge';
import { LocalTime } from '@/components/page/local-time';
import { homeworkStatuses } from './homework-status';
import { rubricMaximum } from './rubric-presentation';
import type { OwnWritingResult } from './submission-service';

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

/** Required prompt context is safe to write against: prompt text, and any required image's id. */
export function promptReady(homework: Homework): boolean {
  return !!homework.promptText?.trim() && (!homework.promptImage || !!homework.promptImage.documentId);
}

/** C13: a listed own submission that can't be read blocks editing; it never becomes an empty editor. */
export function OwnWritingUnavailable({ retry }: { retry: SectionRetry }) {
  return <StatePanel message="We couldn't load your writing. Please try again." retryLabel="Retry homework" retry={retry} />;
}

function ownStatus(own: OwnWritingResult | undefined): WorkStatus | undefined {
  if (!own || own.status === 'unavailable' || own.status === 'expired') return undefined;
  if (own.status === 'none') return { label: 'Not started', tone: 'neutral' };
  if (own.writing.submissionStatus === 'DRAFT') return { label: 'Draft', tone: 'info' };
  return own.feedback.status === 'released' ? { label: 'Feedback ready', tone: 'success' } : { label: 'Submitted', tone: 'info' };
}

/** R5: the rubric is primary context, open on every width, with its validated total or C15, never an invented total. */
function MarkingRubric({ criteria }: { criteria: NonNullable<Homework['criteria']> }) {
  const total = rubricMaximum(criteria);
  return <Card className="grid min-w-0 gap-4 p-4 md:p-6"><section aria-labelledby="rubric-title" className="grid min-w-0 gap-4">
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 id="rubric-title" className="lms-section-title">Marking rubric</h2>
      <p className="font-medium">{total === undefined ? 'Total marks unavailable' : `Total: ${total} ${total === 1 ? 'mark' : 'marks'}`}</p>
    </div>
    {total === undefined && <p>Some marking details aren't available right now.</p>}
    <ul className="grid gap-4">
      {criteria.map((criterion, index) => <li key={criterion.documentId ?? index} className="grid gap-2">
        <h3 className="font-medium">{criterion.name || 'Writing criterion'}</h3>
        {criterion.description && <p className="whitespace-pre-wrap">{criterion.description}</p>}
        {criterion.tiers && <ul className="grid gap-1">
          {criterion.tiers.map((tier, i) => <li key={i}>
            {tier.points !== undefined && <span>{tier.points} {tier.points === 1 ? 'point' : 'points'}: </span>}<span>{tier.description}</span>
          </li>)}
        </ul>}
      </li>)}
    </ul>
  </section></Card>;
}

export function HomeworkDetailView({ result, retry, scope, own, work, submitted }: {
  result: WritingPageResult<Homework>; retry: SectionRetry; scope?: string; own?: OwnWritingResult; work?: ReactNode; submitted?: ReactNode;
}) {
  if (result.status !== 'available') return <>
    <PageHeader breadcrumb={<Breadcrumb trail={[{ href: '/homework', label: 'Homework' }]} current="Homework" />} title="Homework" headingTabIndex={-1} /><WritingFailure result={result} retry={retry} />
  </>;
  const homework = result.data;
  const status = ownStatus(own);
  const ready = promptReady(homework);
  const released = own?.status === 'available' && own.feedback.status === 'released';
  const jump = released ? { href: '#feedback', label: 'Read feedback' } : ready && work ? { href: '#write', label: 'Write your answer' } : undefined;
  return <div className="grid min-w-0 gap-8 wrap-anywhere">
    <PageHeader breadcrumb={<Breadcrumb trail={[{ href: '/homework', label: 'Homework' }]} current={homework.title || 'Writing homework'} />} title={homework.title || 'Writing homework'} headingTabIndex={-1} />
    {(status || homework.dueDate || jump) && <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      {status && <Badge tone={status.tone}>{status.label}</Badge>}
      {homework.dueDate && <span><LocalTime value={homework.dueDate} prefix="Due" /></span>}
      {jump && <a className="lms-inline-link inline-flex min-h-11 items-center" href={jump.href}>{jump.label}</a>}
    </div>}
    <div className="grid min-w-0 gap-8 xl:grid-cols-2 xl:items-start">
      <div className="grid min-w-0 content-start gap-6">
        <Card className="grid min-w-0 gap-4 p-4 md:p-6">
          <h2 className="lms-section-title">Writing prompt</h2>
          {homework.promptText?.trim() ? <SafeMath html={renderMathMarkdown(homework.promptText)} label="Writing prompt content" />
            : <StatePanel message="Your writing task isn't available right now. Please try again." retryLabel="Retry homework" retry={retry} />}
          {homework.promptImage && (homework.promptImage.documentId && scope ? <PrivateImage fileId={homework.promptImage.documentId} scope={scope} alt={homework.promptImage.name || 'Writing prompt image'} /> : <LiveMessage>This image could not be loaded. Required prompt content is unavailable; writing submission is blocked.</LiveMessage>)}
        </Card>
        {!!homework.criteria?.length && <MarkingRubric criteria={homework.criteria} />}
      </div>
      {(work || submitted) && <div id="write" className="grid min-w-0 scroll-mt-24 content-start gap-6">{work}{submitted}</div>}
    </div>
  </div>;
}
