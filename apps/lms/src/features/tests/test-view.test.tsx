// @vitest-environment node
import { renderToString } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('./test-service', () => ({ getTestIntroduction: vi.fn() }));
import { getTestIntroduction } from './test-service';
import { TestIntroductionView, TestListView } from './test-view';
const testId = 't'.repeat(24);
it('renders supplied introduction metadata but keeps complete question definitions out of the rendered introduction', async () => {
  vi.mocked(getTestIntroduction).mockResolvedValue({ status: 'available', scope: 'b'.repeat(64), canStart: true, data: {
    documentId: testId, title: '<script>Test title</script>', testType: 'ENTRANCE', deliveryMode: 'ONLINE', durationSeconds: 600,
    passages: [{ documentId: 'p'.repeat(24), body: 'Unrendered passage' }],
    questions: [{ documentId: 'q'.repeat(24), body: 'Unrendered prompt', answerMode: 'SINGLE', options: [{ text: 'Unrendered choice one' }, { text: 'Unrendered choice two' }] }],
  } });
  const html = renderToString(await TestIntroductionView({ testId, query: {} })).replaceAll('<!-- -->', '');
  for (const value of ['Entrance', '10 min', '1 question', 'Once you start, time continues']) expect(html).toContain(value);
  for (const value of ['Unrendered passage', 'Unrendered prompt', 'Unrendered choice', '<script>', '/result', '/analysis']) expect(html).not.toContain(value);
  expect(html).toContain('&lt;script&gt;');
});
const notStarted = { state: 'NOT_STARTED' as const };
it('only online tests link to the introduction and empty lists never imply submission', () => {
  const html = renderToString(<TestListView result={{ status: 'available', data: { page: 1, tests: [
    { documentId: testId, testType: 'MODULE', deliveryMode: 'ONLINE', title: 'Online title', ownAttempt: notStarted },
    { documentId: 'f'.repeat(24), testType: 'MODULE', deliveryMode: 'OFFLINE', title: 'Offline title', ownAttempt: notStarted },
  ] } }} />);
  expect(html).toContain(`href="/tests/${testId}"`); expect(html).not.toContain(`href="/tests/${'f'.repeat(24)}"`);
  expect(html).toContain('Your Tutor will tell you how to complete this test.');
  const empty = renderToString(<TestListView result={{ status: 'available', data: { page: 1, tests: [] } }} />);
  expect(empty).toContain('No tests yet'); expect(empty).not.toContain('Test submitted');
});
it('failures never render a test control or a successful empty state', () => {
  for (const result of [{ status: 'expired' }, { status: 'refused' }, { status: 'not-found' }, { status: 'rate-limited' }, { status: 'unavailable', reason: 'malformed' }] as const) {
    const html = renderToString(<TestListView result={result} />);
    expect(html).toContain('Test unavailable'); expect(html).not.toContain('<button'); expect(html).not.toContain('No tests yet');
  }
});
it('shows the own state before a separate availability Badge, a formatted duration and one next action (R1)', async () => {
  const { testListItem } = await import('./test-view');
  const now = new Date('2026-12-01T00:00:00Z');
  const base = { documentId: testId, testType: 'MODULE' as const, deliveryMode: 'ONLINE' as const, title: 'Unit test', durationSeconds: 600 };
  const open = testListItem({ ...base, endDate: '2026-12-05T00:00:00Z', ownAttempt: notStarted }, now);
  expect(open.statuses).toEqual([{ label: 'Not started', tone: 'neutral' }, { label: 'Open', tone: 'success' }]);
  expect([open.href, open.actionLabel]).toEqual([`/tests/${testId}`, 'Start test']);
  expect(open.meta).toEqual(['10 min time limit']);
  const upcoming = testListItem({ ...base, startDate: '2026-12-02T00:00:00Z', ownAttempt: notStarted }, now);
  expect(upcoming.statuses?.[1].label).toMatch(/^Opens /); expect(upcoming.actionLabel).toBe('View test');
  const closed = testListItem({ ...base, endDate: '2026-11-30T00:00:00Z', ownAttempt: { state: 'MISSED' } }, now);
  expect(closed.statuses?.map(status => status.label)).toEqual(['Missed', 'Closed']); expect(closed.href).toBeUndefined();
  const resume = testListItem({ ...base, endDate: '2026-11-30T00:00:00Z', ownAttempt: { state: 'IN_PROGRESS', attemptId: 'a'.repeat(24) } }, now);
  expect([resume.statuses?.[0].label, resume.href, resume.actionLabel]).toEqual(['In progress', `/tests/${testId}`, 'Resume test']);
  const done = testListItem({ ...base, ownAttempt: { state: 'SUBMITTED', attemptId: 'a'.repeat(24), score: 60, submittedAt: null } }, now);
  expect(done.statuses?.map(status => status.label)).toEqual(['Submitted', '60%']); expect([done.href, done.actionLabel]).toEqual([`/tests/${testId}/result`, 'View result']);
  const unscored = testListItem({ ...base, ownAttempt: { state: 'SUBMITTED', attemptId: 'a'.repeat(24), score: null, submittedAt: null } }, now);
  expect(unscored.statuses?.[1].label).toBe('Score unavailable');
  const html = renderToString(<TestListView result={{ status: 'available', data: { page: 1, tests: [{ documentId: testId, testType: 'MODULE', deliveryMode: 'ONLINE', title: 'Bare', ownAttempt: notStarted }] } }} />);
  expect(html).not.toContain('Not provided');
});
