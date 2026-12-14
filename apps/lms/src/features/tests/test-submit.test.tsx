import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/features/media/private-image', () => ({ PrivateImage: () => null }));
import { TestPlayer } from './test-player';
import { completeSnapshot } from './answer-snapshot';
import { testDefinition, attemptId, scope } from './test-data';
import type { SaveInput } from './test-service';
const now = Date.parse('2026-11-13T09:00:00Z');
const admission = { definition: testDefinition, attemptId, answers: completeSnapshot(testDefinition, []), startedAt: new Date(now).toISOString(), elapsedSeconds: 0, receivedAt: now };
const props = { scope, admission, content: [<p key="one">Question one</p>, <p key="two">Question two</p>], optionContent: [[<span key="one">One</span>, <span key="two">Two</span>], [<span key="three">Three</span>, <span key="four">Four</span>]] };
const save = async (input: SaveInput) => ({ status: 'available' as const, data: input.answers });
const submitted = { status: 'available' as const, data: { documentId: attemptId } };
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(now); push.mockReset(); });
afterEach(() => vi.useRealTimers());
it('confirmation shows answered counts, keeps answering, then flushes before submit even for untimed tests', async () => {
  const order: string[] = [];
  const submit = vi.fn(async () => { order.push('submit'); return submitted; });
  render(<TestPlayer {...props} admission={{ ...admission, definition: { ...testDefinition, durationSeconds: undefined } }} saveAction={async input => { order.push('save'); return save(input); }} submitAction={submit} />);
  fireEvent.click(screen.getByRole('radio', { name: 'Two' })); fireEvent.click(screen.getByRole('button', { name: 'Submit test' }));
  expect(screen.getByRole('alertdialog')).toHaveTextContent('1 answered; 1 unanswered');
  fireEvent.click(screen.getByRole('button', { name: 'Keep answering' })); expect(screen.queryByRole('alertdialog')).toBeNull(); expect(submit).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Submit test' }));
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Confirm submit' })));
  expect(order).toEqual(['save', 'submit']); expect(push).toHaveBeenCalledWith(`/tests/${testDefinition.documentId}/result`);
  // The Student's own confirmed submit is EXPLICIT.
  expect(submit).toHaveBeenCalledWith({ testId: testDefinition.documentId, scope, attemptId }, 'EXPLICIT');
  expect(screen.queryByRole('timer')).toBeNull();
});
it('failed flush keeps choices available and never calls submit', async () => {
  const submit = vi.fn(); render(<TestPlayer {...props} saveAction={async () => ({ status: 'unavailable', reason: 'network' })} submitAction={submit} />);
  fireEvent.click(screen.getByRole('radio', { name: 'Two' })); fireEvent.click(screen.getByRole('button', { name: 'Submit test' }));
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Confirm submit' })));
  expect(screen.getByRole('radio', { name: 'Two' })).toBeChecked(); expect(screen.getByRole('radio', { name: 'Two' })).toBeEnabled(); expect(submit).not.toHaveBeenCalled();
  expect(within(screen.getByRole('region', { name: 'Online test player' })).getAllByRole('alert').some(node => node.textContent?.includes('We couldn’t save your latest answers'))).toBe(true);
});
it('expiry warns persistently about unsaved choices and only links after server acknowledgment', async () => {
  const submit = vi.fn(async () => submitted); const saveAction = vi.fn(save);
  render(<TestPlayer {...props} saveAction={saveAction} submitAction={submit} />);
  fireEvent.click(screen.getByRole('radio', { name: 'Two' }));
  vi.setSystemTime(now + 600_000); await act(async () => fireEvent(window, new Event('focus')));
  expect(saveAction).not.toHaveBeenCalled(); expect(submit).toHaveBeenCalledOnce(); expect(push).not.toHaveBeenCalled();
  // Only the timer path claims TIMER_EXPIRED; the server decides whether its deadline agrees.
  expect(submit).toHaveBeenCalledWith({ testId: testDefinition.documentId, scope, attemptId }, 'TIMER_EXPIRED');
  expect(screen.getByRole('radio', { name: 'Two' })).toBeDisabled(); expect(screen.getByRole('link', { name: 'View your result' })).toHaveAttribute('href', `/tests/${testDefinition.documentId}/result`);
  expect(screen.getByText(/only server-accepted answers were submitted/)).toBeVisible();
});
it('a refused submit removes sensitive content without navigating to an inferred result', async () => {
  render(<TestPlayer {...props} saveAction={save} submitAction={async () => ({ status: 'refused' })} />);
  fireEvent.click(screen.getByRole('button', { name: 'Submit test' }));
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Confirm submit' })));
  expect(screen.queryByText('Question one')).toBeNull(); expect(screen.queryByRole('radio')).toBeNull(); expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Test unavailable'); expect(push).not.toHaveBeenCalled();
});
it('untimed submission respects Retry-After and only enables an explicit retry when it ends', async () => {
  const submit = vi.fn(async () => ({ status: 'rate-limited' as const, retryAt: now + 1000 }));
  render(<TestPlayer {...props} admission={{ ...admission, definition: { ...testDefinition, durationSeconds: undefined } }} saveAction={save} submitAction={submit} />);
  fireEvent.click(screen.getByRole('button', { name: 'Submit test' })); await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Confirm submit' })));
  // An unconfirmed submit offers Retry submission for the same attempt once Retry-After ends.
  expect(screen.getByRole('button', { name: 'Retry submission' })).toBeDisabled();
  await act(async () => vi.advanceTimersByTimeAsync(1000)); expect(screen.getByRole('button', { name: 'Retry submission' })).toBeEnabled(); expect(submit).toHaveBeenCalledOnce();
});
