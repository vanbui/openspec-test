import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ParticipantAcceptanceRound } from '@/features/assessments/assessment-schema';

import type { ContestPointList, ContestPointSummary } from './contest-schema';

/*
 * Phase 17.2 (17.2-13 Task 1; D-11, D-19, D-24, D-26; X-51; 17.2-UI-SPEC §6.1, §6.2, §12 W3): a risk owner sends the open
 * acceptance round back from the participant round panel through the phase's one governance confirmation, with the
 * contest Server Actions and the toast mocked. Strapi decides the act; these tests prove what the reader is offered and
 * that the message is never lost.
 */

const mocks = vi.hoisted(() => ({
  sendBackAction: vi.fn(),
  loadContestPointsAction: vi.fn(),
  successToast: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock('@/features/contest-points/contest-actions', () => ({
  sendBackAction: mocks.sendBackAction,
  loadContestPointsAction: mocks.loadContestPointsAction,
  raiseContestPointAction: vi.fn(),
  withdrawContestPointAction: vi.fn(),
  resolveContestPointAction: vi.fn(),
  undoContestPointAction: vi.fn(),
  answerContestPointAction: vi.fn(),
  replyToContestPointAction: vi.fn(),
  loadContestPointAction: vi.fn(),
}));
vi.mock('@/components/ui/success-toast', () => ({ successToast: mocks.successToast }));
vi.mock('@/features/acceptance/acceptance-actions', () => ({ readAcceptanceRoundsAction: vi.fn(), recallAcceptanceRoundAction: vi.fn(), setExecutiveApproversAction: vi.fn(), recordRiskDecisionsAction: vi.fn() }));
vi.mock('@/features/assessments/assessment-actions', () => ({ releaseAssessmentAction: vi.fn(), searchActiveUsersAction: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/app/assessments/a1',
  useRouter: () => ({ push: vi.fn(), refresh: mocks.refresh, replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const { ParticipantAcceptanceRoundPanel } = await import('@/features/acceptance/acceptance-round-panel');

const round1 = { number: 1, message: null, openedAt: '2026-11-12T01:00:00.000Z', openedByName: 'Bob Doe', closedAt: null, outcome: null, outcomeReason: null } as ParticipantAcceptanceRound;
const MESSAGE = 'Point 1 needs the plan owner changed before I can accept.';

const ownPoint: ContestPointSummary = {
  number: 1,
  status: 'open',
  target: { kind: 'risk-field', field: 'treatmentPlan', key: 'risk:risk-2:treatmentPlan', label: 'R-002 · Treatment plan', riskId: 'risk-2', riskNumber: 'R-002', controlImplementationId: null, controlName: null },
  leftAssessment: false,
  reason: 'The plan names a tool we retired.',
  raisedBy: { name: 'Riley Chen' },
  raiserParts: ['risk-owner'],
  roundNumber: 1,
  raisedAt: '2026-11-12T03:00:00.000Z',
  latestAnswer: null,
  replyCount: 0,
  followsUpNumber: null,
} as ContestPointSummary;
const ownList: ContestPointList = { points: [ownPoint], pagination: { page: 1, pageSize: 25, pageCount: 1, total: 1 }, counts: { open: 1, answered: 0, closed: 0 } };

type SendBack = { allowed: boolean; reason?: 'SEND_BACK_NEEDS_OPEN_POINT' | 'SEND_BACK_NOT_PERMITTED'; ownOpenPointCount: number };
const allowed: SendBack = { allowed: true, ownOpenPointCount: 1 };

function renderPanel(sendBack: SendBack | null = allowed, onRaise: (() => void) | null = null) {
  return render(
    <ParticipantAcceptanceRoundPanel
      contest={{ assessmentId: 'a1', assessmentNumber: 'AS-0042', sendBack, draftOwnerKey: 'owner-key', onRaise }}
      risks={[]}
      round={round1}
      stage="awaiting-acceptance"
    />,
  );
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Send back' }));
  return screen.findByRole('dialog', { name: 'Send AS-0042 back to the Security Analyst?' });
}

beforeEach(() => {
  window.sessionStorage.clear();
  mocks.loadContestPointsAction.mockResolvedValue({ ok: true, data: ownList });
});

afterEach(() => {
  vi.unstubAllGlobals();
  for (const mock of Object.values(mocks)) mock.mockReset();
});

describe('sending the assessment back from the round panel (§6.1, §6.2; D-11, D-24)', () => {
  it('offers Send back to an owner with an open point of their own, and its confirmation lists their open points', async () => {
    const user = userEvent.setup();
    renderPanel();
    const control = screen.getByRole('button', { name: 'Send back' });
    expect(control).toHaveAttribute('data-variant', 'outline');
    const dialog = await openDialog(user);
    expect(mocks.loadContestPointsAction).toHaveBeenCalledWith({ assessmentId: 'a1', filter: { points: 'open', round: 1, mine: true } });
    expect(within(dialog).getByText('Acceptance round 1 closes as returned for everyone, and the Security Analyst can change the assessment again.')).toBeInTheDocument();
    expect(within(dialog).getByText('Your open contest points')).toBeInTheDocument();
    /* WC-11: each line's target label is isolated after its point number. */
    const line = (await within(dialog).findByText('R-002 · Treatment plan', { selector: 'bdi' })).closest('li')!;
    expect(line).toHaveTextContent('Point 1 · R-002 · Treatment plan');
    /* U-02 (17.2-UI-SPEC Typography): the round number and each point number in tabular-nums. */
    expect(within(dialog).getByText('Acceptance round 1 closes as returned for everyone, and the Security Analyst can change the assessment again.')).toHaveClass('tabular-nums');
    expect(line.closest('.tabular-nums')).not.toBeNull();
    expect(within(dialog).getByText('Shown with round 1’s return. Plain text, up to 2,000 characters.')).toHaveClass('tabular-nums');
    expect(within(dialog).getByText('Decisions already recorded stand only while their risks stay unchanged.')).toBeInTheDocument();
    expect(within(dialog).getByText('The Security Analyst answers every contest point, reviews the assessment again and resubmits it. You’ll be told when there’s more to do.')).toBeInTheDocument();
    expect(within(dialog).getByRole('textbox', { name: 'Message to the Security Analyst and everyone taking part (optional)' })).toHaveAccessibleDescription('Shown with round 1’s return. Plain text, up to 2,000 characters.');
    expect(within(dialog).getByRole('button', { name: 'Send back' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Keep round open' })).toBeInTheDocument();
  });

  it('sends the round back with the message, says so with no Undo and moves focus to the round panel’s heading', async () => {
    const user = userEvent.setup();
    let finish: (value: unknown) => void = () => undefined;
    mocks.sendBackAction.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    renderPanel();
    const dialog = await openDialog(user);
    await user.type(within(dialog).getByRole('textbox', { name: /Message to the Security Analyst/ }), MESSAGE);
    await user.click(within(dialog).getByRole('button', { name: 'Send back' }));
    expect(mocks.sendBackAction).toHaveBeenCalledWith({ assessmentId: 'a1', roundNumber: 1, message: MESSAGE });
    expect(within(dialog).getByText('Sending back…')).toBeInTheDocument();
    finish({ ok: true, data: { number: 1 } });
    await waitFor(() => expect(mocks.successToast).toHaveBeenCalledWith('AS-0042 sent back. Acceptance round 1 is closed as returned.'));
    expect(mocks.successToast.mock.calls[0]).toHaveLength(1);
    expect(mocks.refresh).toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Acceptance round 1 is open' })).toHaveFocus());
    expect(window.sessionStorage.length).toBe(0);
  });

  it('shows W3 above the actions on a refusal and keeps the message', async () => {
    const user = userEvent.setup();
    mocks.sendBackAction.mockResolvedValueOnce({ ok: false, refusal: { kind: 'blocked', message: 'Raise a contest point first. You can send the assessment back once you have an open point in this round.', reason: 'SEND_BACK_NEEDS_OPEN_POINT' } });
    renderPanel();
    const dialog = await openDialog(user);
    const field = within(dialog).getByRole('textbox', { name: /Message to the Security Analyst/ });
    await user.type(field, MESSAGE);
    await user.click(within(dialog).getByRole('button', { name: 'Send back' }));
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('Raise a contest point first. You can send the assessment back once you have an open point in this round.');
    expect(alert.compareDocumentPosition(within(dialog).getByRole('button', { name: 'Keep round open' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(field).toHaveValue(MESSAGE);
    mocks.sendBackAction.mockResolvedValueOnce({ ok: false, refusal: { kind: 'blocked', message: 'Acceptance round 1 has already ended. Refresh the page to see where it stands.', reason: 'ACCEPTANCE_ROUND_CHANGED' } });
    await user.click(within(dialog).getByRole('button', { name: 'Send back' }));
    await waitFor(() => expect(within(dialog).getByRole('alert')).toHaveTextContent('Acceptance round 1 has already ended. Refresh the page to see where it stands.'));
    expect(field).toHaveValue(MESSAGE);
    expect(mocks.successToast).not.toHaveBeenCalled();
  });

  it('shows the action’s hidden-character sentence on the message and keeps the pasted text (pilot amendment 9)', async () => {
    const user = userEvent.setup();
    const sentence = 'Remove the hidden formatting characters from the message, then send it back.';
    mocks.sendBackAction.mockResolvedValueOnce({ ok: false, refusal: { kind: 'field', message: sentence } });
    renderPanel();
    const dialog = await openDialog(user);
    const field = within(dialog).getByRole('textbox', { name: /Message to the Security Analyst/ });
    await user.click(field);
    await user.paste('Point 1\u0007 needs work.');
    await user.click(within(dialog).getByRole('button', { name: 'Send back' }));
    await waitFor(() => expect(field).toHaveAccessibleDescription(expect.stringContaining(sentence)));
    expect(field).toHaveValue('Point 1\u0007 needs work.');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveFocus();
    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();
    expect(mocks.successToast).not.toHaveBeenCalled();
  });

  it('keeps the message on Escape and restores it when the confirmation opens again', async () => {
    const user = userEvent.setup();
    renderPanel();
    const dialog = await openDialog(user);
    await user.type(within(dialog).getByRole('textbox', { name: /Message to the Security Analyst/ }), MESSAGE);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(mocks.sendBackAction).not.toHaveBeenCalled();
    const again = await openDialog(user);
    expect(within(again).getByRole('textbox', { name: /Message to the Security Analyst/ })).toHaveValue(MESSAGE);
  });

  it('renders the confirmation as a full-screen sheet below 768px', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width'), media: query, addEventListener: () => {}, removeEventListener: () => {} }));
    const user = userEvent.setup();
    renderPanel();
    const dialog = await openDialog(user);
    expect(dialog).toHaveAttribute('data-response-dialog', 'phone-sheet');
    /* R10 (pilot amendment 8; WC-16): the phone's title-row close shows its name, Keep round open, as its visible text. */
    const keep = within(dialog).getAllByRole('button', { name: 'Keep round open' });
    expect(keep).toHaveLength(2);
    for (const button of keep) expect(button).toHaveTextContent('Keep round open');
    expect(within(dialog).queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
  });

  /* WC-16: the micro-label stands only over lines it lists. */
  it('hides Your open contest points when the read fails or lists none', async () => {
    const user = userEvent.setup();
    mocks.loadContestPointsAction.mockResolvedValue({ ok: false, refusal: { kind: 'retryable', message: 'x' } });
    const failed = renderPanel();
    let dialog = await openDialog(user);
    await waitFor(() => expect(mocks.loadContestPointsAction).toHaveBeenCalled());
    await waitFor(() => expect(within(dialog).queryByText('Your open contest points')).not.toBeInTheDocument());
    failed.unmount();
    mocks.loadContestPointsAction.mockResolvedValue({ ok: true, data: { ...ownList, points: [], counts: { open: 0, answered: 0, closed: 0 } } });
    renderPanel();
    dialog = await openDialog(user);
    await waitFor(() => expect(mocks.loadContestPointsAction).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(within(dialog).queryByText('Your open contest points')).not.toBeInTheDocument());
    expect(within(dialog).getByText('Decisions already recorded stand only while their risks stay unchanged.')).toBeInTheDocument();
  });
});

describe('who is offered Send back (§6.1; D-19)', () => {
  it('reads the raise-first line with Raise a contest point to an owner whose point was answered', async () => {
    const user = userEvent.setup();
    const onRaise = vi.fn();
    renderPanel({ allowed: false, reason: 'SEND_BACK_NEEDS_OPEN_POINT', ownOpenPointCount: 0 }, onRaise);
    expect(screen.getByText('To send the assessment back, raise a contest point first. The Security Analyst answers it before resubmitting.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send back' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Raise a contest point' }));
    expect(onRaise).toHaveBeenCalled();
  });

  it('reads who can send back to the Requestor who owns and approves no risk, and nothing to an analyst who takes no part', () => {
    const view = renderPanel({ allowed: false, reason: 'SEND_BACK_NOT_PERMITTED', ownOpenPointCount: 0 });
    expect(screen.getByText('Risk owners and executive approvers can send the assessment back. You can raise contest points, and the Security Analyst answers each one.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send back' })).not.toBeInTheDocument();
    view.unmount();
    renderPanel(null);
    expect(screen.queryByRole('button', { name: 'Send back' })).not.toBeInTheDocument();
    expect(screen.queryByText(/send the assessment back/)).not.toBeInTheDocument();
  });
});
