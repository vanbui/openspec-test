import type { ComponentProps } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import type { Failure, Result } from '@/features/shell/result';
import { getTestIntroduction, type TestList } from './test-service';
import { introMetadata, type TestSummary } from './test-schema';
import { testFailureMessage } from './test-messages';
import { TestIntro } from './test-intro';
export function TestFailure({ result }: { result: Failure }) {
  return <section className="space-y-4"><h1 className="lms-page-title">Test unavailable</h1><p role="alert">{testFailureMessage(result)}</p><Link className="lms-inline-link" href="/tests" prefetch={false}>Return to assigned tests</Link></section>;
}
function Metadata({ test }: { test: TestSummary }) {
  return <dl className="grid min-w-0 gap-4 sm:grid-cols-2">{introMetadata(test).map(([label, value]) => <div key={label} className="min-w-0"><dt className="font-semibold">{label}</dt><dd className="wrap-anywhere">{value}</dd></div>)}</dl>;
}
export function TestListView({ result }: { result: Result<TestList> }) {
  if (result.status !== 'available') return <TestFailure result={result} />;
  const { tests, page, pageCount } = result.data;
  return <div className="min-w-0 space-y-6 wrap-anywhere"><h1 className="lms-page-title">Online tests</h1>
    {!tests.length ? <section><h2 className="lms-section-title">{page > 1 ? 'No tests on this page.' : 'You have no assigned tests yet.'}</h2><p>Tests will appear here when they are assigned to your class.</p><Link className="lms-inline-link" href="/classes">View my classes</Link></section>
      : <ul className="grid gap-4">{tests.map(test => <li key={test.documentId}><Card className="space-y-4 p-4 md:p-6"><h2 className="lms-section-title">{test.deliveryMode === 'ONLINE' ? <Link href={`/tests/${test.documentId}`} prefetch={false} className="lms-inline-link">{test.title?.trim() || 'Assigned test'}</Link> : test.title?.trim() || 'Assigned test'}</h2><Metadata test={test} />{test.deliveryMode === 'OFFLINE' && <p>This test is taken offline.</p>}</Card></li>)}</ul>}
    <nav aria-label="Assigned test pages" className="flex flex-wrap gap-6">{page > 1 && <Link href={`/tests?page=${page - 1}`}>Previous page</Link>}{pageCount !== undefined && page < pageCount && <Link href={`/tests?page=${page + 1}`}>Next page</Link>}</nav>
  </div>;
}
export async function TestIntroductionView({ testId, query, startAction }: { testId: string; query: unknown; startAction?: ComponentProps<typeof TestIntro>['startAction'] }) {
  const result = await getTestIntroduction(testId, query);
  if (result.status !== 'available') return <TestFailure result={result} />;
  const test = result.data;
  return <div className="min-w-0 space-y-6 wrap-anywhere"><TestIntro key={`${testId}:${result.scope}`} testId={testId} scope={result.scope} canStart={result.canStart} startAction={startAction}>
    <h1 className="lms-page-title">{test.title?.trim() || 'Assigned test'}</h1><Card className="space-y-4 p-4 md:p-6"><Metadata test={test} /><p>{test.questions.length} {test.questions.length === 1 ? 'question' : 'questions'}</p><h2 className="lms-section-title">Before you start</h2>{test.durationSeconds !== undefined && <p>Once you start, time continues even if you leave or reload this page.</p>}<p>Choose Start / Resume test only when you are ready. If you have already started, this checks the same attempt.</p><p>Question answering is not available on this introduction.</p></Card>
  </TestIntro><Link href="/tests" className="lms-inline-link" prefetch={false}>Return to assigned tests</Link></div>;
}
