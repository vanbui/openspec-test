import { notFound } from 'next/navigation';
import Link from 'next/link';
import { Check, CircleHelp, Minus, X } from 'lucide-react';
import { renderMathMarkdown } from '@idambox/math-markdown/render-math-markdown';
import { SafeMath } from '@/features/content/safe-math';
import { AnnouncementContent } from '@/features/announcements/announcement-content';
import { PrivateImage } from '@/features/media/private-image';
import { validatedReturnTo } from '@/lib/auth/return-to';
import { questionMedia } from '@/features/practice/practice-schema';
import { testFailureMessage } from './test-messages';
import { getTestResult, type Outcome } from './result-service';
import { questionPointsText, resultRows, resultScore, resultTopics, scoreText, subjectLevelText, type AnswerOutcome, type ResultRow, type TestResult } from './result-schema';
import { PracticeAction } from './practice-action';
import { PageHeader } from '@/components/page/page-header';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { Badge } from '@/components/ui/badge';
import { SecondaryDetails } from '@/components/page/secondary-details';
import { FailureNotice } from '@/features/shell/states';
import { LocalTime } from '@/components/page/local-time';

const breadcrumb = <Breadcrumb trail={[{ href: '/tests', label: 'Online tests' }]} current="Result" />;
/** UI16-13: correctness is text with an icon, never colour alone; unknown grading is not Wrong. */
const outcomes: Record<AnswerOutcome, { label: string; Icon: typeof Check }> = {
  right: { label: 'Right', Icon: Check }, wrong: { label: 'Wrong', Icon: X },
  unanswered: { label: 'Unanswered', Icon: Minus }, unknown: { label: 'Answer result unavailable', Icon: CircleHelp },
};
function choices(row: ResultRow, indices: number[] | undefined, empty: string, missing: string) {
  if (indices === undefined) return missing;
  return indices.length ? indices.map(index => row.question.options[index].text).join('; ') : empty;
}

function QuestionResult({ row, index, data, scope }: { row: ResultRow; index: number; data: TestResult; scope: string }) {
  const { label, Icon } = outcomes[row.outcome];
  const passage = data.definition.passages.find(p => p.documentId === row.question.passage?.documentId);
  const files = [...questionMedia(row.question), ...(passage?.images ?? [])].filter((file, at, all) => all.findIndex(other => other.documentId === file.documentId) === at);
  return <li className="min-w-0 space-y-2 rounded-lg border border-border bg-card p-4 md:p-6">
    <h3 className="lms-section-title flex flex-wrap items-center gap-x-3 gap-y-1"><span>Question {index + 1}</span>
      <span className="lms-metadata inline-flex items-center gap-1 font-medium"><Icon className="lms-icon" aria-hidden="true" />{label}</span>
      <span className="lms-metadata font-normal">{questionPointsText(row)}</span></h3>
    <SecondaryDetails summary={`Question ${index + 1} details`}>
      <div className="min-w-0 space-y-3">
        {passage?.body && <SafeMath role="group" label="Question passage" html={renderMathMarkdown(passage.body)} />}
        <SafeMath role="group" label="Question prompt" html={renderMathMarkdown(row.question.body)} />
        <ol className="list-decimal space-y-2 pl-6">{row.question.options.map((option, at) => <li key={at}><SafeMath role="group" label={`Option ${at + 1}`} html={renderMathMarkdown(option.text)} /></li>)}</ol>
        {files.map(file => <PrivateImage key={file.documentId} fileId={file.documentId} scope={scope} alt={file.name || 'Question image'} />)}
        <p>Your answer: {choices(row, row.selected, 'No answer', 'Answer unavailable')}</p>
        <p>Correct answer: {choices(row, row.correct, 'None', 'Correct answer unavailable')}</p>
        <h4 className="font-medium">Explanation</h4>
        {row.explanation ? <SafeMath role="group" label="Explanation" html={renderMathMarkdown(row.explanation)} /> : <p>No explanation is available for this question.</p>}
      </div>
    </SecondaryDetails>
  </li>;
}

export function ResultView({ outcome, scope, canMaterialize = false, testId }: { testId?: string; outcome: Outcome<TestResult>; scope: string; canMaterialize?: boolean }) {
  if (outcome.status !== 'available') return <section aria-label="Test result" className="space-y-4"><PageHeader breadcrumb={breadcrumb} title="Result unavailable" /><FailureNotice message={outcome.status === 'conflict' ? 'Your result is available after you submit your test.' : testFailureMessage(outcome)}><div className="lms-recovery-actions">{outcome.status === 'expired' && testId && <Link className="lms-inline-link" href={`/sign-in?returnTo=${encodeURIComponent(validatedReturnTo(`/tests/${testId}/result`))}`} prefetch={false}>Sign in to check your result</Link>}<Link className="lms-inline-link" href="/tests" prefetch={false}>View tests</Link></div></FailureNotice></section>;
  const data = outcome.data;
  const { definition, result } = data;
  const rows = resultRows(data);
  const score = scoreText(resultScore(data));
  const practice = resultTopics(data);
  const subject = subjectLevelText(data);
  const mistakes = rows.some(row => row.isCorrect === false);
  const title = definition.title.trim() || 'Assigned test';
  return <AnnouncementContent title="Result unavailable" message="This result is not available. Reload to check your session and test access."><div className="min-w-0 space-y-6 wrap-anywhere">
    <section aria-label="Test result" className="min-w-0 space-y-6">
      <PageHeader breadcrumb={breadcrumb} title={`Test result: ${title}`} />
      <div className="min-w-0 space-y-2">
        {subject && <p className="lms-metadata">{subject}</p>}
        <p className="flex flex-wrap items-center gap-3"><Badge tone="info">Submitted</Badge><LocalTime value={result.submittedAt} prefix="Submitted" /></p>
        <p className="lms-section-title">{score.marks === 'Marks unavailable' || score.percentage === 'Score unavailable' ? `${score.marks} · ${score.percentage}` : `${score.marks} (${score.percentage})`}</p>
        {result.submissionOrigin === 'TIMER_EXPIRED' && <p>Time ran out. Your answers were submitted.</p>}
      </div>
      <section aria-labelledby="result-practice" className="min-w-0 space-y-3">
        <h2 id="result-practice" className="lms-section-title">Practise these</h2>
        {practice.topics.length > 0 && <ul className="space-y-2">{practice.topics.map(topic => <li key={topic.id}><Link className="lms-inline-link inline-flex min-h-11 items-center" href={topic.href} prefetch={false}>Practise {topic.title}</Link></li>)}</ul>}
        {practice.unavailable && <p>Topic details unavailable.</p>}
        {!practice.topics.length && <p className="flex flex-wrap items-center gap-x-3">{!practice.unavailable && <span>No topics to suggest from this test.</span>}<Link className="lms-inline-link inline-flex min-h-11 items-center" href={practice.subjectHref ?? '/practice'} prefetch={false}>Choose a subject</Link></p>}
        {canMaterialize && mistakes && <PracticeAction input={{ testId: definition.documentId, scope, attemptId: result.documentId }} />}
      </section>
      <section aria-labelledby="result-answers" className="min-w-0 space-y-3">
        <h2 id="result-answers" className="lms-section-title">Your answers</h2>
        <ol className="min-w-0 space-y-4">{rows.map((row, index) => <QuestionResult key={row.question.documentId} row={row} index={index} data={data} scope={scope} />)}</ol>
      </section>
    </section>
    <Link href="/tests" className="lms-inline-link" prefetch={false}>Return to assigned tests</Link></div></AnnouncementContent>;
}
export async function TestResultPage({ testId, query }: { testId: string; query: unknown }) {
  const outcome = await getTestResult(testId, query);
  // QA-06: refused and missing read the same, as a 404, decided before anything streams.
  if (outcome.status === 'refused' || outcome.status === 'not-found') notFound();
  return <ResultView testId={testId} outcome={outcome} scope={outcome.status === 'available' ? outcome.scope : ''} canMaterialize={outcome.status === 'available' && outcome.canMaterialize} />;
}
/** P16-10: /analysis is an admitted redirect; admission resolves first, so a refusal is the same 404 before streaming. */
export async function admitAnalysis(testId: string, query: unknown): Promise<string> {
  const outcome = await getTestResult(testId, query);
  if (outcome.status === 'refused' || outcome.status === 'not-found') notFound();
  return `/tests/${testId}/result`;
}
