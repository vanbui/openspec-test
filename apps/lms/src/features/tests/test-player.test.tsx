import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/features/media/private-image', () => ({ PrivateImage: () => <p>Private image</p> }));
import { TestPlayer, type PlayerControls } from './test-player';
import { completeSnapshot } from './answer-snapshot';
import { testDefinition, attemptId, scope } from './test-data';
import type { SaveOutcome } from './autosave-queue';
const now = Date.parse('2026-11-13T09:00:00Z');
const answers = completeSnapshot(testDefinition, []);
const admission = { definition: testDefinition, attemptId, answers, startedAt: new Date(now).toISOString(), elapsedSeconds: 0, receivedAt: now };
const props = { scope, admission, content: [<p key="one">Prompt one</p>, <p key="two">Prompt two</p>], optionContent: [[<span key="one">One</span>, <span key="two">Two</span>], [<span key="three">Three</span>, <span key="four">Four</span>]] };
const region = () => screen.getByRole('region', { name: 'Online test player' });
const status = () => within(region()).getAllByRole('status')[0];
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(now); });
afterEach(() => vi.useRealTimers());
it('keeps selections, clears explicitly, and only marks the acknowledged current revision saved', async () => {
  let finish!: (value: SaveOutcome) => void;
  const save = vi.fn().mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })).mockImplementation(async input => ({ status: 'available', data: input.answers }));
  render(<TestPlayer {...props} saveAction={save} />);
  fireEvent.click(screen.getByRole('radio', { name: 'One' })); expect(status()).toHaveTextContent('Unsaved changes');
  await act(async () => vi.advanceTimersByTimeAsync(1000)); expect(status()).toHaveTextContent('Saving');
  fireEvent.click(screen.getByRole('radio', { name: 'Two' }));
  expect(screen.getByRole('radio', { name: 'Two' })).toBeChecked(); expect(save).toHaveBeenCalledTimes(1);
  await act(async () => finish({ status: 'available', data: save.mock.calls[0][0].answers }));
  expect(status()).toHaveTextContent('Saved'); expect(screen.getByRole('radio', { name: 'Two' })).toBeChecked();
  fireEvent.click(screen.getByRole('button', { name: 'Clear answer' })); await act(async () => vi.advanceTimersByTimeAsync(1000));
  expect(save.mock.calls.at(-1)![0].answers.map((answer: { selectedOptionIndices: number[] }) => answer.selectedOptionIndices)).toEqual([[], []]);
  expect(screen.queryByRole('button', { name: /submit/i })).toBeNull();
});
it.each(['refused', 'expired', 'not-found', 'conflict'] as const)('a %s save hides content without discarding local selections', async failure => {
  let controls: PlayerControls | undefined;
  const save = vi.fn(async () => ({ status: failure }));
  render(<TestPlayer {...props} saveAction={save} onControls={value => { controls = value; }} />);
  fireEvent.click(screen.getByRole('radio', { name: 'One' })); await act(async () => vi.advanceTimersByTimeAsync(1000));
  expect(status()).toHaveTextContent('Unsaved changes'); expect(screen.queryByText('Prompt one')).toBeNull();
  expect(controls!.queue.getState().desired[0].selectedOptionIndices).toEqual([0]); expect(controls!.queue.getState().accepted[0].selectedOptionIndices).toEqual([]);
  expect(within(region()).getByRole('alert')).toHaveTextContent('Your answers are still here');
});
it('exposes expiry and queue controls, cancels pending newer work and never submits at expiry', async () => {
  let finish!: (value: SaveOutcome) => void; let controls: PlayerControls | undefined;
  const save = vi.fn(() => new Promise<SaveOutcome>(resolve => { finish = resolve; }));
  render(<TestPlayer {...props} saveAction={save} onControls={value => { controls = value; }} />);
  fireEvent.click(screen.getByRole('radio', { name: 'One' })); await act(async () => vi.advanceTimersByTimeAsync(1000));
  fireEvent.click(screen.getByRole('radio', { name: 'Two' })); await act(async () => vi.advanceTimersByTimeAsync(600_000));
  expect(controls!.expired).toBe(true); expect(controls!.remaining).toBe(0); expect(screen.getByRole('radio', { name: 'Two' })).toBeDisabled();
  await act(async () => finish({ status: 'available', data: [{ ...answers[0], selectedOptionIndices: [0] }, answers[1]] }));
  expect(save).toHaveBeenCalledTimes(1); expect(status()).toHaveTextContent('Unsaved changes');
  expect(within(region()).getByRole('alert')).toHaveTextContent('Your test has not been sent yet'); expect(await controls!.queue.flush()).toBe(false);
});
it('wall-clock background passage and backward clock changes never replenish the mounted timer', async () => {
  render(<TestPlayer {...props} saveAction={vi.fn()} />);
  vi.setSystemTime(now + 400_000); fireEvent(document, new Event('visibilitychange')); expect(screen.getByRole('timer')).toHaveTextContent('03:20');
  vi.setSystemTime(now + 10_000); fireEvent(window, new Event('focus')); expect(screen.getByRole('timer')).toHaveTextContent('03:20');
  // The 600-second test warns once at 150 seconds (a quarter of its duration); 200 seconds left is not yet the line.
  expect(within(region()).getAllByRole('status').some(node => node.textContent?.includes('or less remaining'))).toBe(false);
});
it('warns once on crossing min(5 minutes, a quarter of the duration), never at start or again', async () => {
  render(<TestPlayer {...props} admission={{ ...admission, definition: { ...testDefinition, durationSeconds: 120 } }} saveAction={vi.fn()} />);
  await act(async () => vi.advanceTimersByTimeAsync(1000)); expect(region()).not.toHaveTextContent('or less remaining');
  await act(async () => vi.advanceTimersByTimeAsync(89_000)); expect(region()).toHaveTextContent('30 seconds or less remaining.');
  await act(async () => vi.advanceTimersByTimeAsync(20_000)); expect(region()).toHaveTextContent('30 seconds or less remaining.'); expect(region()).not.toHaveTextContent('One minute');
});
it('a resume already below the warning line does not warn on arrival', async () => {
  render(<TestPlayer {...props} admission={{ ...admission, elapsedSeconds: 500, receivedAt: now + 500_000 }} saveAction={vi.fn()} />);
  vi.setSystemTime(now + 500_000); await act(async () => vi.advanceTimersByTimeAsync(5000)); expect(region()).not.toHaveTextContent('or less remaining');
});
it('auth change cancels queued work while retaining selections in the mounted owner', async () => {
  let controls: PlayerControls | undefined; const save = vi.fn();
  render(<TestPlayer {...props} saveAction={save} onControls={value => { controls = value; }} />);
  fireEvent.click(screen.getByRole('radio', { name: 'One' })); fireEvent(window, new StorageEvent('storage', { key: 'auth-change' }));
  await act(async () => vi.advanceTimersByTimeAsync(1000)); expect(save).not.toHaveBeenCalled();
  expect(screen.getByRole('heading', { name: 'Test unavailable' })).toBeVisible(); expect(controls!.queue.getState().desired[0].selectedOptionIndices).toEqual([0]);
});
it('single and multiple choice navigation keeps local selections and moves focus to question context', () => {
  render(<TestPlayer {...props} saveAction={vi.fn()} />); fireEvent.click(screen.getByRole('radio', { name: 'One' }));
  fireEvent.click(screen.getByRole('button', { name: 'Next question' })); expect(screen.getByRole('heading', { name: 'Question 2 of 2' })).toHaveFocus();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Three' })); fireEvent.click(screen.getByRole('checkbox', { name: 'Four' }));
  expect(screen.getByRole('checkbox', { name: 'Three' })).toBeChecked(); expect(screen.getByRole('checkbox', { name: 'Four' })).toBeChecked();
  fireEvent.click(screen.getByRole('button', { name: 'Previous question' })); expect(screen.getByRole('radio', { name: 'One' })).toBeChecked();
});
it('an untimed test shows no timer, never expires and stays editable as time passes', async () => {
  const save = vi.fn(async (input: { answers: typeof answers }): Promise<SaveOutcome> => ({ status: 'available', data: input.answers }));
  const untimed = { ...admission, definition: { ...testDefinition, durationSeconds: undefined } };
  render(<TestPlayer {...props} admission={untimed} saveAction={save} />);
  expect(within(region()).queryByRole('timer')).toBeNull(); expect(region()).toHaveTextContent('No time limit');
  await act(async () => vi.advanceTimersByTimeAsync(24 * 3600_000));
  expect(region()).not.toHaveTextContent('Time is up');
  fireEvent.click(screen.getByRole('radio', { name: 'One' })); expect(screen.getByRole('radio', { name: 'One' })).toBeChecked();
  await act(async () => vi.advanceTimersByTimeAsync(1000)); expect(save).toHaveBeenCalledTimes(1);
});
it('Student admissions keep the Student failure and conflict wording exactly', async () => {
  const save = vi.fn(async () => ({ status: 'not-found' as const }));
  render(<TestPlayer {...props} saveAction={save} />);
  fireEvent.click(screen.getByRole('radio', { name: 'One' })); await act(async () => vi.advanceTimersByTimeAsync(1000));
  expect(within(region()).getByRole('alert')).toHaveTextContent('This test could not be found. Return to your assigned tests. Your answers are still here.');
});
it('an untimed exam-link admission counts down to the link end less the margin, warns and freezes', async () => {
  const save = vi.fn(async (input: { answers: typeof answers }): Promise<SaveOutcome> => ({ status: 'available', data: input.answers }));
  const linked = { ...admission, definition: { ...testDefinition, durationSeconds: undefined }, linkExpiresAt: new Date(now + 7 * 60_000).toISOString() };
  render(<TestPlayer {...props} admission={linked} saveAction={save} />);
  await act(async () => vi.advanceTimersByTimeAsync(250));
  expect(region()).toHaveTextContent('Complete this test by');
  expect(within(region()).getByRole('timer')).toHaveTextContent('06:00');
  await act(async () => vi.advanceTimersByTimeAsync(61_000)); expect(region()).toHaveTextContent('Five minutes or less remaining.');
  // The Student player warns once; the separate exam-link player keeps its own five- and one-minute warnings.
  await act(async () => vi.advanceTimersByTimeAsync(240_000)); expect(region()).not.toHaveTextContent('One minute or less remaining.');
  await act(async () => vi.advanceTimersByTimeAsync(60_000)); expect(region()).toHaveTextContent('Time is up');
  expect(screen.getByRole('radio', { name: 'One' })).toBeDisabled();
});
