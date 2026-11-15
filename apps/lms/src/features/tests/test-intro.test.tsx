import { act, fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('./test-actions', () => ({ startOrResumeTest: vi.fn() }));
import { startOrResumeTest } from './test-actions';
import { TestIntro } from './test-intro';
import type { AttemptReceipt } from './test-schema';
import type { Result } from '@/features/shell/result';
const props = { testId: 't'.repeat(24), scope: 'b'.repeat(64), children: <h1>Own test</h1> };
const receipt = { documentId: 'a'.repeat(24), attemptStatus: 'IN_PROGRESS' as const, startedAt: '2026-11-13T09:00:00Z', elapsedSeconds: 0 };
const click = () => fireEvent.click(screen.getByRole('button'));
beforeEach(() => vi.resetAllMocks());
it('read-only server render and mount never start, and controls wait for hydration', () => {
  expect(renderToString(<TestIntro {...props} />)).toMatch(/<button[^>]*disabled=""/);
  render(<TestIntro {...props} />); expect(screen.getByRole('button')).toBeEnabled(); expect(startOrResumeTest).not.toHaveBeenCalled();
});
it('deduplicates same-tick clicks and resumes with the acknowledged owned id', async () => {
  let finish!: (value: Result<AttemptReceipt>) => void;
  vi.mocked(startOrResumeTest).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })).mockResolvedValue({ status: 'available', data: receipt });
  render(<TestIntro {...props} />); click(); click(); expect(startOrResumeTest).toHaveBeenCalledOnce(); expect(screen.getByRole('status')).toHaveTextContent('Checking');
  await act(async () => finish({ status: 'available', data: receipt }));
  expect(screen.getByRole('button', { name: 'Resume test' })).toBeEnabled();
  await act(async () => click());
  expect(vi.mocked(startOrResumeTest).mock.calls[1][0]).toEqual({ testId: props.testId, scope: props.scope, attemptId: receipt.documentId });
});
it('retains the same reconciliation input after ambiguous response and never claims success', async () => {
  vi.mocked(startOrResumeTest).mockRejectedValueOnce(new Error('private transport detail')).mockResolvedValueOnce({ status: 'available', data: receipt });
  render(<TestIntro {...props} />); await act(async () => click());
  expect(screen.getByRole('alert')).toHaveTextContent('could not confirm the attempt'); expect(screen.getByRole('alert')).not.toHaveTextContent('private transport detail');
  expect(screen.getByRole('button', { name: 'Retry Start/Resume' })).toBeEnabled();
  await act(async () => click()); expect(vi.mocked(startOrResumeTest).mock.calls[0]).toEqual(vi.mocked(startOrResumeTest).mock.calls[1]);
});
it.each(['refused', 'expired', 'not-found'] as const)('%s replaces metadata and all mutation controls', async status => {
  vi.mocked(startOrResumeTest).mockResolvedValue({ status });
  render(<TestIntro {...props} />); await act(async () => click());
  expect(screen.getByRole('heading')).toHaveTextContent('Test unavailable'); expect(screen.queryByText('Own test')).toBeNull(); expect(screen.queryByRole('button')).toBeNull();
});
it('submitted acknowledgment links to the own result without a retake', async () => {
  vi.mocked(startOrResumeTest).mockResolvedValue({ status: 'available', data: { documentId: receipt.documentId, attemptStatus: 'SUBMITTED' } });
  render(<TestIntro {...props} />); await act(async () => click());
  expect(screen.getByRole('status')).toHaveTextContent('Test submitted.'); expect(screen.queryByRole('button')).toBeNull(); expect(screen.getByRole('link', { name: 'View your result' })).toHaveAttribute('href', `/tests/${props.testId}/result`);
});
it('rate-limit retry waits for Retry-After without issuing an automatic mutation', async () => {
  vi.useFakeTimers();
  try {
    vi.mocked(startOrResumeTest).mockResolvedValue({ status: 'rate-limited', retryAt: Date.now() + 1000 });
    render(<TestIntro {...props} />); await act(async () => click()); expect(screen.getByRole('button')).toBeDisabled();
    await act(async () => vi.advanceTimersByTime(1000)); expect(screen.getByRole('button')).toBeEnabled(); expect(startOrResumeTest).toHaveBeenCalledOnce();
  } finally { vi.useRealTimers(); }
});
it('a read-only grant never exposes a start control', () => {
  render(<TestIntro {...props} canStart={false} />); expect(screen.getByRole('heading')).toHaveTextContent('Own test'); expect(screen.queryByRole('button')).toBeNull(); expect(startOrResumeTest).not.toHaveBeenCalled();
});

it('an uncertain resume never claims a fresh in-progress acknowledgment', async () => {
  vi.mocked(startOrResumeTest).mockResolvedValueOnce({ status: 'available', data: receipt }).mockResolvedValueOnce({ status: 'unavailable', reason: 'malformed' });
  render(<TestIntro {...props} />); await act(async () => click()); expect(screen.getByRole('status')).toHaveTextContent('in progress');
  await act(async () => click()); expect(screen.getByRole('alert')).toHaveTextContent('valid definition or attempt'); expect(screen.queryByRole('status')).toBeNull();
});
