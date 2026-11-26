import Link from 'next/link';
import { renderMathMarkdown } from '@idambox/math-markdown/render-math-markdown';
import { SafeMath } from '@/features/content/safe-math';
import { AnnouncementContent } from '@/features/announcements/announcement-content';
import { PrivateImage } from '@/features/media/private-image';
import { validatedReturnTo } from '@/lib/auth/return-to';
import { suppliedText } from '@/features/shell/result';
import { questionMedia } from '@/features/practice/practice-schema';
import { testFailureMessage } from './test-messages';
import { getTestResult, type Outcome } from './result-service';
import { resultRows, type TestResult } from './result-schema';
import { PracticeAction } from './practice-action';
import { PageHeader } from '@/components/page/page-header';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { FailureNotice } from '@/features/shell/states';
import { LocalTime } from '@/components/page/local-time';
export function ResultView({ outcome, scope, canMaterialize = false, analysis = false, testId }: { testId?: string; outcome: Outcome<TestResult>; scope: string; canMaterialize?: boolean; analysis?: boolean }) {
  if (outcome.status !== 'available') return <section aria-label="Test result" className="space-y-4"><PageHeader breadcrumb={<Breadcrumb trail={[{ href: '/tests', label: 'Online tests' }]} current={analysis ? 'Analysis' : 'Result'} />} title="Result unavailable" /><FailureNotice message={outcome.status === 'conflict' ? 'Your result is not available in the current attempt state.' : testFailureMessage(outcome)}><div className="lms-recovery-actions">{outcome.status === 'expired' && testId && <Link className="lms-inline-link" href={`/sign-in?returnTo=${encodeURIComponent(validatedReturnTo(`/tests/${testId}/${analysis ? 'analysis' : 'result'}`))}`} prefetch={false}>Sign in to check your result</Link>}<Link className="lms-inline-link" href="/tests" prefetch={false}>Return to assigned tests</Link></div></FailureNotice></section>;
  const { definition, result } = outcome.data;
  const base = `/tests/${definition.documentId}`;
  const rows = resultRows(outcome.data);
  const labels = (question: typeof rows[number]['question'], indices?: number[]) => indices === undefined ? 'Not provided' : indices.length ? indices.map(index => question.options[index].text).join('; ') : 'None';
  return <AnnouncementContent title="Result unavailable" message="This result is not available. Reload to check your session and test access."><div className="min-w-0 space-y-6 wrap-anywhere"><section aria-label="Test result" className="space-y-4"><PageHeader breadcrumb={<Breadcrumb trail={[{ href: '/tests', label: 'Online tests' }, { href: base, label: definition.title?.trim() || 'Assigned test' }]} current={analysis ? 'Analysis' : 'Result'} />} title={`${analysis ? 'Test analysis' : 'Test result'}: ${definition.title?.trim() || 'Assigned test'}`} /><p>Submitted · Score: {suppliedText(result.score)}</p><p><LocalTime value={result.submittedAt} prefix="Submitted" /></p>
    <div role="group" aria-label="Submitted test"><Link className="lms-inline-link mr-4" href={`${base}/result`} aria-current={!analysis ? 'page' : undefined} prefetch={false}>Result</Link><Link className="lms-inline-link" href={`${base}/analysis`} aria-current={analysis ? 'page' : undefined} prefetch={false}>Analysis</Link></div>
    <p>These are the marks supplied by the server. Missing marks are shown as Not provided.</p>
    {analysis && <div className="max-w-full overflow-x-auto"><table className="w-full table-fixed text-left"><caption className="text-left font-medium">Question analysis</caption><thead><tr>{['Question', 'Correctness', 'Points'].map(label => <th key={label} scope="col" className="p-2">{label}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={row.question.documentId} className="border-t border-border"><th scope="row" className="p-2"><a href={`#result-question-${row.question.documentId}`} className="lms-inline-link">Question {index + 1}</a></th><td className="p-2">{row.isCorrect === undefined ? 'Not provided' : row.isCorrect ? 'Correct' : 'Incorrect'}</td><td className="p-2">{suppliedText(row.points)}</td></tr>)}</tbody></table></div>}
    {rows.map((row, index) => {
      const passage = definition.passages.find(p => p.documentId === row.question.passage?.documentId);
      const files = [...questionMedia(row.question), ...(passage?.images ?? [])].filter((file, index, rows) => rows.findIndex(other => other.documentId === file.documentId) === index);
      return <article key={row.question.documentId} id={`result-question-${row.question.documentId}`} className="min-w-0 space-y-3 rounded-lg border border-border bg-card p-4 md:p-6"><h2 className="lms-section-title">Question {index + 1}</h2>{passage?.body && <SafeMath role="group" label="Question passage" html={renderMathMarkdown(passage.body)} />}<SafeMath role="group" label="Question prompt" html={renderMathMarkdown(row.question.body)} />
        <ol className="list-decimal space-y-2 pl-6">{row.question.options.map((option, index) => <li key={index}><SafeMath role="group" label={`Option ${index + 1}`} html={renderMathMarkdown(option.text)} /></li>)}</ol>{files.map(file => <PrivateImage key={file.documentId} fileId={file.documentId} scope={scope} alt={file.name || 'Question image'} />)}
        <p>Selected: {labels(row.question, row.selected)}</p><p>Correct options: {labels(row.question, row.correct)}</p><p>Correctness: {row.isCorrect === undefined ? 'Not provided' : row.isCorrect ? 'Correct' : 'Incorrect'} · Points: {suppliedText(row.points)}</p>
        {analysis && <><h3 className="font-medium">Explanation</h3>{row.explanation ? <SafeMath role="group" label="Explanation" html={renderMathMarkdown(row.explanation)} /> : <p>No explanation is available for this question.</p>}<h3 className="font-medium">Knowledge points</h3>{row.knowledgePoints?.length ? <ul>{row.knowledgePoints.map((kp, index) => <li key={index}>{suppliedText(kp.code)} · {suppliedText(kp.title)}</li>)}</ul> : <p>Not provided</p>}</>}
      </article>;
    })}</section>
    {canMaterialize && <PracticeAction input={{ testId: definition.documentId, scope, attemptId: result.documentId }} />}
    <Link href="/tests" className="lms-inline-link" prefetch={false}>Return to assigned tests</Link></div></AnnouncementContent>;
}
export async function TestResultPage({ testId, query, analysis = false }: { testId: string; query: unknown; analysis?: boolean }) {
  const outcome = await getTestResult(testId, query);
  return <ResultView testId={testId} outcome={outcome} scope={outcome.status === 'available' ? outcome.scope : ''} canMaterialize={outcome.status === 'available' && outcome.canMaterialize} analysis={analysis} />;
}
