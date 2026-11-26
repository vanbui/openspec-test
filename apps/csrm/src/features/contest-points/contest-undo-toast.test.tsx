import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Toaster } from '@/components/ui/sonner';

import type { ContestPointDetail, ContestPointList } from './contest-schema';

/*
 * Phase 17.2's code review, WC-01 (ruling 39 decision 4's must-fix; 17.2-UI-SPEC pilot amendment 8, R6): after `Resolve` or
 * `Withdraw`, the point sheet closes, focus returns to the point's row link (or the panel's h2 when the active filter no
 * longer lists the point), and only then is the Undo toast raised, so mouse, `Alt+T` and screen-reader users all reach
 * `Undo`. Unlike contest-acts.test.tsx, this file mocks neither sonner nor success-toast: the real Toaster renders beside a
 * real ContestPointsPanel, so the sheet's focus trap and pointer lock are the ones the browser meets.
 */

const mocks = vi.hoisted(() => ({
  resolveContestPointAction: vi.fn(),
  withdrawContestPointAction: vi.fn(),
  undoContestPointAction: vi.fn(),
  loadContestPointsAction: vi.fn(),
  loadContestPointAction: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
  searchParams: new URLSearchParams(),
}));

vi.mock('@/features/contest-points/contest-actions', () => ({
  raiseContestPointAction: vi.fn(),
  answerContestPointAction: vi.fn(),
  replyToContestPointAction: vi.fn(),
  resolveContestPointAction: mocks.resolveContestPointAction,
  withdrawContestPointAction: mocks.withdrawContestPointAction,
  undoContestPointAction: mocks.undoContestPointAction,
  loadContestPointsAction: mocks.loadContestPointsAction,
  loadContestPointAction: mocks.loadContestPointAction,
}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/app/assessments/a1',
  useRouter: () => ({ push: vi.fn(), refresh: mocks.refresh, replace: mocks.replace }),
  useSearchParams: () => mocks.searchParams,
}));

class TestResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', TestResizeObserver);
Element.prototype.scrollIntoView ??= () => {};
/* jsdom has no pointer capture, which sonner asks for as a pointer presses a toast. */
Element.prototype.setPointerCapture ??= () => {};
Element.prototype.releasePointerCapture ??= () => {};
Element.prototype.hasPointerCapture ??= () => false;
window.matchMedia ??= ((query: string) => ({ matches: false, media: query, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia;

const { ContestPointsPanel } = await import('./contest-points-panel');

const answeredBy = { outcome: 'kept', byName: 'Bob Doe', at: '2026-11-12T05:00:00.000Z' } as const;
const target = { kind: 'risk-field', field: 'treatmentPlan', key: 'risk:risk-2:treatmentPlan', label: 'R-002 · Treatment plan', riskId: 'risk-2', riskNumber: 'R-002', controlImplementationId: null, controlName: null } as const;
const noActs = { reply: { allowed: true }, answer: { allowed: false, outcomes: [] }, resolve: { allowed: false }, withdraw: { allowed: false }, undo: { allowed: false } };
const raiserActs = { ...noActs, resolve: { allowed: true }, withdraw: { allowed: true } };

function point(overrides: Partial<ContestPointDetail> = {}): ContestPointDetail {
  return {
    number: 2,
    status: 'answered',
    target,
    leftAssessment: false,
    reason: 'The plan names a tool we retired.',
    raisedBy: { name: 'Riley Chen' },
    raiserParts: ['risk-owner'],
    roundNumber: 1,
    raisedAt: '2026-11-12T03:00:00.000Z',
    latestAnswer: answeredBy,
    replyCount: 0,
    followsUpNumber: null,
    snapshot: null,
    comparison: null,
    thread: { entries: [{ sequence: 1, kind: 'answer', authorName: 'Bob Doe', authorParts: ['security-analyst'], body: 'Kept.', answerOutcome: 'kept', viaUndo: false, postedAt: '2026-11-12T05:00:00.000Z', replacedAt: null }], earlierCount: 0 },
    viewerActs: raiserActs,
    ...overrides,
  } as ContestPointDetail;
}

function list(detail: ContestPointDetail): ContestPointList {
  const { snapshot: _snapshot, comparison: _comparison, thread: _thread, viewerActs: _viewerActs, ...summary } = detail;
  return { points: [summary], pagination: { page: 1, pageSize: 25, pageCount: 1, total: 1 }, counts: { open: detail.status === 'open' ? 1 : 0, answered: detail.status === 'answered' ? 1 : 0, closed: 0 } } as ContestPointList;
}

function closedPoint(status: 'resolved' | 'withdrawn'): ContestPointDetail {
  const until = new Date(Date.now() + 60_000).toISOString();
  return point({
    status,
    thread: { entries: [...point().thread.entries, { sequence: 2, kind: status, authorName: 'Riley Chen', authorParts: ['risk-owner'], body: null, answerOutcome: null, viaUndo: false, postedAt: '2026-11-12T07:00:00.000Z', replacedAt: null }], earlierCount: 0 },
    viewerActs: { ...noActs, undo: { allowed: true, until } },
  } as Partial<ContestPointDetail>);
}

function renderPanel(loaded: ContestPointDetail) {
  mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: loaded });
  return render(
    <>
      <ContestPointsPanel actor="participant" assessmentId="a1" canRaise={false} initial={list(loaded)} roundNumbers={[1]} />
      <Toaster />
    </>,
  );
}

/* Alt+T focuses the toast list (sonner's hotkey); Tab then moves through the toast's controls to Undo. */
async function reachUndo(user: ReturnType<typeof userEvent.setup>) {
  await user.keyboard('{Alt>}t{/Alt}');
  const undo = await screen.findByRole('button', { name: 'Undo' });
  for (let step = 0; step < 3 && document.activeElement !== undo; step += 1) await user.tab();
  return undo;
}

beforeEach(() => {
  window.sessionStorage.clear();
  window.history.replaceState(null, '', window.location.pathname);
  mocks.searchParams = new URLSearchParams();
});

afterEach(async () => {
  cleanup();
  for (const mock of Object.values(mocks)) if (typeof mock === 'function') mock.mockReset();
  await act(async () => { (await import('sonner')).toast.dismiss(); });
});

describe('the Undo toast after Resolve or Withdraw is reachable (WC-01; ruling 39 decision 4; pilot amendment 8, R6)', () => {
  it('closes the sheet on Resolve, returns focus to the point’s row link, then raises a toast whose Undo Alt+T and Tab reach', async () => {
    const user = userEvent.setup();
    mocks.resolveContestPointAction.mockResolvedValue({ ok: true, data: closedPoint('resolved') });
    mocks.undoContestPointAction.mockResolvedValue({ ok: true, data: point() });
    renderPanel(point());
    await user.click(screen.getByRole('link', { name: 'Point 2 · R-002 · Treatment plan' }));
    const sheet = await screen.findByRole('dialog', { name: 'Contest point 2' });
    await user.click(await within(sheet).findByRole('button', { name: 'Resolve Point 2' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Contest point 2' })).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('link', { name: 'Point 2 · R-002 · Treatment plan' })).toHaveFocus());
    expect(await screen.findByText('Point 2 resolved.')).toBeInTheDocument();
    const undo = await reachUndo(user);
    expect(undo).toHaveFocus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(mocks.undoContestPointAction).toHaveBeenCalledTimes(1));
    expect(mocks.undoContestPointAction).toHaveBeenCalledWith({ assessmentId: 'a1', pointNumber: 2, expectedSequence: 2, undoing: 'resolved', raiserName: 'Riley Chen' });
  });

  it('does the same for Withdraw, and the pointer reaches Undo too', async () => {
    const user = userEvent.setup();
    mocks.withdrawContestPointAction.mockResolvedValue({ ok: true, data: closedPoint('withdrawn') });
    mocks.undoContestPointAction.mockResolvedValue({ ok: true, data: point() });
    renderPanel(point());
    await user.click(screen.getByRole('link', { name: 'Point 2 · R-002 · Treatment plan' }));
    const sheet = await screen.findByRole('dialog', { name: 'Contest point 2' });
    await user.click(await within(sheet).findByRole('button', { name: 'Withdraw contest point 2' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Contest point 2' })).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('link', { name: 'Point 2 · R-002 · Treatment plan' })).toHaveFocus());
    expect(await screen.findByText('Point 2 withdrawn.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(mocks.undoContestPointAction).toHaveBeenCalledTimes(1));
    expect(mocks.undoContestPointAction).toHaveBeenCalledWith(expect.objectContaining({ pointNumber: 2, undoing: 'withdrawn' }));
  });

  it('returns focus to the panel’s h2 when the active filter no longer lists the point, then Alt+T and Tab reach Undo', async () => {
    const user = userEvent.setup();
    mocks.searchParams = new URLSearchParams('points=answered');
    mocks.resolveContestPointAction.mockResolvedValue({ ok: true, data: closedPoint('resolved') });
    mocks.undoContestPointAction.mockResolvedValue({ ok: true, data: point() });
    renderPanel(point());
    await user.click(screen.getByRole('link', { name: 'Point 2 · R-002 · Treatment plan' }));
    const sheet = await screen.findByRole('dialog', { name: 'Contest point 2' });
    await user.click(await within(sheet).findByRole('button', { name: 'Resolve Point 2' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Contest point 2' })).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Contest points' })).toHaveFocus());
    const undo = await reachUndo(user);
    expect(undo).toHaveFocus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(mocks.undoContestPointAction).toHaveBeenCalledTimes(1));
  });
});
