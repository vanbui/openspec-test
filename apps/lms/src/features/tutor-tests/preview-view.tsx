import Link from 'next/link';
import { renderMathMarkdown } from '@idambox/math-markdown/render-math-markdown';
import { SafeMath } from '@/features/content/safe-math';
import { AnnouncementContent } from '@/features/announcements/announcement-content';
import { AnnouncementRefresh } from '@/features/announcements/announcement-refresh';
import { PrivateImage } from '@/features/media/private-image';
import { previewQuestionState, previewGroups } from './tutor-test-schema';
import type { PreviewOutcome } from './tutor-test-service';
import { PageHeader } from '@/components/page/page-header';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { EmptyState, LiveMessage } from '@/features/shell/states';

export function PreviewView({ outcome, testId, scope = '' }: { outcome: PreviewOutcome | { status: 'loading' }; testId: string; scope?: string }) {
  const refresh = <AnnouncementRefresh action={`/tests/${testId}/preview`} label="Refresh test preview" retryAt={outcome.status === 'rate-limited' ? outcome.retryAt : undefined} />;
  if (outcome.status !== 'available') {
    const refused = ['refused', 'not-found', 'expired'].includes(outcome.status);
    return <section aria-label="Test preview" className="space-y-4"><PageHeader breadcrumb={<Breadcrumb trail={[{ href: '/classes', label: 'My Classes' }]} current="Test preview" />} title={refused ? 'Test preview unavailable' : 'Test preview'} />
      <LiveMessage urgent={outcome.status !== 'loading'}>{outcome.status === 'loading' ? 'Loading test preview…' : outcome.status === 'expired' ? 'Your session has ended. Sign in again to continue.' : refused ? 'Return to your classes to choose an available test.' : outcome.status === 'conflict' ? 'This view changed. Refresh it to see the latest available information.' : outcome.status === 'rate-limited' ? 'Too many requests. Wait before refreshing this preview.' : 'Test preview could not be loaded. Try refreshing it.'}</LiveMessage>
      {outcome.status === 'loading' && <div aria-hidden="true" className="h-24 rounded-lg bg-muted motion-safe:animate-pulse" />}
      {outcome.status !== 'loading' && !refused && refresh}
      {outcome.status === 'expired' && <Link href={`/sign-in?returnTo=${encodeURIComponent(`/tests/${testId}/preview`)}`} className="lms-inline-link" prefetch={false}>Sign in again</Link>}
      <Link href="/classes" className="lms-inline-link" prefetch={false}>View my classes</Link></section>;
  }
  const preview = outcome.data;
  const groups = previewGroups(preview);
  return <div className="min-w-0 space-y-6"><AnnouncementContent key={`${scope}:${testId}`} title="Test preview unavailable" message="Return to your classes to choose an available test."><section aria-label="Test preview" className="min-w-0 space-y-6 wrap-anywhere">
    <PageHeader breadcrumb={<Breadcrumb trail={[{ href: '/classes', label: 'My Classes' }]} current="Test preview" />} title="Test preview" /><h2 className="lms-section-title">{preview.title?.trim() || 'Module test'}</h2>
    <p>Read-only Tutor preview — no attempt or progress is recorded.</p>
    {refresh}
    {!preview.questions.length && <EmptyState message="No questions are available in this test preview." detail="Return to your class or refresh this preview." />}
    {!!preview.questions.length && <nav aria-label="Preview questions" className="flex flex-wrap gap-3">{preview.questions.map((question, index) => <a className="lms-inline-link" key={question.documentId} href={`#preview-question-${question.documentId}`}>Question {index + 1}</a>)}</nav>}
    {groups.map((group, index) => <section key={group.passage?.documentId ?? index} aria-label={group.passage ? `Passage ${index + 1}` : `Question group ${index + 1}`} className="min-w-0 space-y-4">
      {group.passage && <div className="space-y-3 rounded-lg border border-border bg-card p-4 md:p-6">{group.passage.body && <SafeMath role="group" label="Question passage" html={renderMathMarkdown(group.passage.body)} />}{group.passage.images?.map(file => <PrivateImage key={file.documentId} fileId={file.documentId} scope={scope} alt={file.name || 'Passage image'} />)}</div>}
      {group.questions.map(({ question, ordinal }) => {
        const state = previewQuestionState(question, group);
        return <article key={question.documentId} className="min-w-0 space-y-3 rounded-lg border border-border bg-card p-4 md:p-6">
        <h3 id={`preview-question-${question.documentId}`} tabIndex={-1} className="lms-section-title scroll-mt-4">Question {ordinal}</h3>
        {group.missingPassage ? <LiveMessage urgent>This question&apos;s required content is unavailable.</LiveMessage> : <>
          <SafeMath role="group" label="Question prompt" html={renderMathMarkdown(question.body)} />
          {question.images?.map(file => <PrivateImage key={file.documentId} fileId={file.documentId} scope={scope} alt={file.name || 'Question image'} />)}
          <ol className="list-decimal space-y-3 pl-6">{question.options.map((option, optionIndex) => <li key={optionIndex}>
            <SafeMath role="group" label={`Option ${optionIndex + 1}`} html={renderMathMarkdown(option.text)} />
            {option.image && <PrivateImage fileId={option.image.documentId} scope={scope} alt={option.image.name || `Option ${optionIndex + 1} image`} />}
            {state.correctAvailable && option.isCorrect && <p className="font-medium"><span aria-hidden="true">✓ </span><span>Correct answer</span></p>}
          </li>)}</ol>
          {!state.correctAvailable && <p>Correct answer unavailable</p>}
          <h4 className="font-medium">Explanation</h4>{question.explanation?.trim() ? <SafeMath role="group" label="Explanation" html={renderMathMarkdown(question.explanation)} /> : <p>No explanation is available for this question.</p>}
          {state.hasMedia && <p role="note">This question includes images that have no text description yet. An accessible alternative is required before this preview is fully usable.</p>}
        </>}
      </article>; })}
    </section>)}
  </section></AnnouncementContent><Link href="/classes" className="lms-inline-link" prefetch={false}>View my classes</Link></div>;
}
