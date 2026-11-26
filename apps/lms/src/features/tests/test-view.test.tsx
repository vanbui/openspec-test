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
it('only online tests link to the introduction and empty lists never imply submission', () => {
  const html = renderToString(<TestListView result={{ status: 'available', data: { page: 1, tests: [
    { documentId: testId, testType: 'MODULE', deliveryMode: 'ONLINE', title: 'Online title' },
    { documentId: 'f'.repeat(24), testType: 'MODULE', deliveryMode: 'OFFLINE', title: 'Offline title' },
  ] } }} />);
  expect(html).toContain(`href="/tests/${testId}"`); expect(html).not.toContain(`href="/tests/${'f'.repeat(24)}"`);
  const empty = renderToString(<TestListView result={{ status: 'available', data: { page: 1, tests: [] } }} />);
  expect(empty).toContain('You have no assigned tests yet.'); expect(empty).not.toContain('Test submitted');
});
it('failures never render a test control or a successful empty state', () => {
  for (const result of [{ status: 'expired' }, { status: 'refused' }, { status: 'not-found' }, { status: 'rate-limited' }, { status: 'unavailable', reason: 'malformed' }] as const) {
    const html = renderToString(<TestListView result={result} />);
    expect(html).toContain('Test unavailable'); expect(html).not.toContain('<button'); expect(html).not.toContain('You have no assigned tests yet.');
  }
});
it('shows one window Badge, a formatted duration and no empty fields in the list (P13-12)', async () => {
  const { testListItem } = await import('./test-view');
  const now = new Date('2026-12-01T00:00:00Z');
  const open = testListItem({ documentId: testId, testType: 'MODULE', deliveryMode: 'ONLINE', title: 'Unit test', durationSeconds: 600, endDate: '2026-12-05T00:00:00Z' } as never, now);
  expect(open.statuses).toEqual([{ label: 'Open', tone: 'success' }]);
  expect(open.meta).toEqual(['10 min time limit']);
  expect(testListItem({ documentId: testId, testType: 'MODULE', deliveryMode: 'ONLINE', startDate: '2026-12-02T00:00:00Z' } as never, now).statuses?.[0].label).toBe('Upcoming');
  expect(testListItem({ documentId: testId, testType: 'MODULE', deliveryMode: 'ONLINE', endDate: '2026-11-30T00:00:00Z' } as never, now).statuses?.[0].label).toBe('Closed');
  const html = renderToString(<TestListView result={{ status: 'available', data: { page: 1, tests: [{ documentId: testId, testType: 'MODULE', deliveryMode: 'ONLINE', title: 'Bare' }] } }} />);
  expect(html).not.toContain('Not provided');
});
