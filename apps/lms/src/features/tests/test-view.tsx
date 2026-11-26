import type { ComponentProps } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import type { Failure, Result } from '@/features/shell/result';
import { getTestIntroduction, type TestList } from './test-service';
import { introMetadata, testWindow, type TestSummary, type TestWindow } from './test-schema';
import { WorkList, type WorkItem, type WorkStatus } from '@/components/page/work-list';
import { LocalTime } from '@/components/page/local-time';
import { formatDuration } from '@/lib/format';
import { testFailureMessage } from './test-messages';
import { TestIntro } from './test-intro';
import { PageHeader } from '@/components/page/page-header';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { FailureNotice } from '@/features/shell/states';
export function TestFailure({ result }: { result: Failure }) {
  return <section className="space-y-4"><PageHeader breadcrumb={<Breadcrumb trail={[{ href: '/tests', label: 'Online tests' }]} current="Test unavailable" />} title="Test unavailable" /><FailureNotice message={testFailureMessage(result)}><Link className="lms-inline-link" href="/tests" prefetch={false}>Return to assigned tests</Link></FailureNotice></section>;
}
function Metadata({ test }: { test: TestSummary }) {
  return <dl className="grid min-w-0 gap-4 sm:grid-cols-2">{introMetadata(test).map(([label, value]) => <div key={label} className="min-w-0"><dt className="font-medium">{label}</dt><dd className="wrap-anywhere">{value}</dd></div>)}</dl>;
}
const windowStatus: Record<TestWindow, WorkStatus> = {
  open: { label: 'Open', tone: 'success' }, upcoming: { label: 'Upcoming', tone: 'info' }, closed: { label: 'Closed' }, offline: { label: 'Offline' },
};
/** One list item: type, one date, formatted duration and a window Badge; empty fields hidden (P13-12). */
export function testListItem(test: TestSummary, now: Date): WorkItem {
  const title = test.title?.trim() || 'Assigned test';
  const window = testWindow(test, now);
  const date = test.dueDate ? <LocalTime value={test.dueDate} prefix="Due" /> : test.endDate ? <LocalTime value={test.endDate} prefix="Ends" /> : undefined;
  const duration = formatDuration(test.durationSeconds);
  return {
    key: test.documentId, kind: 'test', title, context: test.testType === 'MODULE' ? 'Module test' : 'Entrance test',
    href: test.deliveryMode === 'ONLINE' ? `/tests/${test.documentId}` : undefined,
    due: date, statuses: [windowStatus[window]], meta: [duration ? `${duration} time limit` : undefined],
    note: test.deliveryMode === 'OFFLINE' ? 'This test is taken offline.' : undefined,
  };
}
export function TestListView({ result }: { result: Result<TestList> }) {
  if (result.status !== 'available') return <TestFailure result={result} />;
  const { tests, page, pageCount } = result.data;
  const now = new Date();
  return <div className="min-w-0 space-y-6 wrap-anywhere"><PageHeader title="Online tests" />
    {!tests.length ? <section><h2 className="lms-section-title">{page > 1 ? 'No tests on this page.' : 'You have no assigned tests yet.'}</h2><p>Tests will appear here when they are assigned to your class.</p><Link className="lms-inline-link" href="/classes">View my classes</Link></section>
      : <WorkList label="Assigned tests" items={tests.map(test => testListItem(test, now))} />}
    <nav aria-label="Assigned test pages" className="flex flex-wrap gap-6">{page > 1 && <Link className="lms-inline-link" href={`/tests?page=${page - 1}`}>Previous page</Link>}{pageCount !== undefined && page < pageCount && <Link className="lms-inline-link" href={`/tests?page=${page + 1}`}>Next page</Link>}</nav>
  </div>;
}
export async function TestIntroductionView({ testId, query, startAction }: { testId: string; query: unknown; startAction?: ComponentProps<typeof TestIntro>['startAction'] }) {
  const result = await getTestIntroduction(testId, query);
  if (result.status !== 'available') return <TestFailure result={result} />;
  const test = result.data;
  return <div className="min-w-0 space-y-6 wrap-anywhere"><TestIntro key={`${testId}:${result.scope}`} testId={testId} scope={result.scope} canStart={result.canStart} startAction={startAction}>
    <PageHeader breadcrumb={<Breadcrumb trail={[{ href: '/tests', label: 'Online tests' }]} current={test.title?.trim() || 'Assigned test'} />} title={test.title?.trim() || 'Assigned test'} /><Card className="space-y-4 p-4 md:p-6"><Metadata test={test} /><p>{test.questions.length} {test.questions.length === 1 ? 'question' : 'questions'}</p><h2 className="lms-section-title">Before you start</h2>{test.durationSeconds !== undefined && <p>Once you start, time continues even if you leave or reload this page.</p>}<p>Choose Start / Resume test only when you are ready. If you have already started, this checks the same attempt.</p><p>Question answering is not available on this introduction.</p></Card>
  </TestIntro></div>;
}
