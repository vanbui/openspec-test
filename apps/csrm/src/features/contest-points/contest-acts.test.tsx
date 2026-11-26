import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ContestPointDetail, ContestPointList, ContestPointSummary } from './contest-schema';

/*
 * Phase 17.2 (17.2-12; D-04, D-06, D-08, D-09, D-16, D-19, D-23, D-24, D-26; F-W6, F-W8; 17.2-UI-SPEC §2, §3, §5.4, §5.5;
 * orchestrator amendments 1 and 5; pilot amendment 3): every act on a point in the UI, with the contest Server Actions
 * and the toast mocked. Riley Chen is a risk owner on R-002, Jane Doe the Requestor and Bob Doe the Security Analyst.
 * Strapi decides every act; these tests prove only that no control renders for anyone the served acts refuse.
 */

const mocks = vi.hoisted(() => ({
  raiseContestPointAction: vi.fn(),
  withdrawContestPointAction: vi.fn(),
  resolveContestPointAction: vi.fn(),
  undoContestPointAction: vi.fn(),
  answerContestPointAction: vi.fn(),
  replyToContestPointAction: vi.fn(),
  loadContestPointsAction: vi.fn(),
  loadContestPointAction: vi.fn(),
  successToast: vi.fn(),
  toastError: vi.fn(),
  replace: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
  searchParams: new URLSearchParams(),
}));

vi.mock('@/features/contest-points/contest-actions', () => ({
  raiseContestPointAction: mocks.raiseContestPointAction,
  withdrawContestPointAction: mocks.withdrawContestPointAction,
  resolveContestPointAction: mocks.resolveContestPointAction,
  undoContestPointAction: mocks.undoContestPointAction,
  answerContestPointAction: mocks.answerContestPointAction,
  replyToContestPointAction: mocks.replyToContestPointAction,
  loadContestPointsAction: mocks.loadContestPointsAction,
  loadContestPointAction: mocks.loadContestPointAction,
}));
vi.mock('@/components/ui/success-toast', () => ({ successToast: mocks.successToast }));
vi.mock('sonner', () => ({ toast: { error: mocks.toastError, dismiss: vi.fn(), success: vi.fn() }, Toaster: () => null }));
vi.mock('@/features/acceptance/acceptance-actions', () => ({ readAcceptanceRoundsAction: vi.fn(), recallAcceptanceRoundAction: vi.fn(), setExecutiveApproversAction: vi.fn(), recordRiskDecisionsAction: vi.fn() }));
vi.mock('@/features/assessments/assessment-actions', () => ({ releaseAssessmentAction: vi.fn(), searchActiveUsersAction: vi.fn() }));
vi.mock('@/features/responses/response-actions', () => ({ saveMyResponseAction: vi.fn(), submitMyResponseAction: vi.fn(), readMyResponseAction: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/app/assessments/a1',
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh, replace: mocks.replace }),
  useSearchParams: () => mocks.searchParams,
}));

class TestResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', TestResizeObserver);
Element.prototype.scrollIntoView ??= () => {};

import type { ControlImplementation, ReleasedAssessmentDetailForActor } from '@/features/assessments/assessment-schema';
import { ReleasedAssessmentDetailView } from '@/features/assessments/released-assessment';
import { bob, participantRisk, riley, type ParticipantDecisionRisk } from '@/test/participant-decision-fixtures';

export const vocabulary = {
  assessmentFields: [
    { key: 'summary', label: 'Summary', covers: ['summary'] },
    { key: 'overallRating', label: 'Overall rating', covers: ['overallRating', 'overallRiskRationale'] },
  ],
  riskFields: [
    { key: 'riskStatement', label: 'Risk statement', covers: ['riskStatement'] },
    { key: 'residualRating', label: 'Residual rating', covers: ['residualLikelihood', 'highestResidualConsequence', 'residualRating', 'residualRatingRationale'] },
    { key: 'executiveApprover', label: 'Executive approver', covers: ['executiveApprover'] },
    { key: 'treatmentPlan', label: 'Treatment plan', covers: ['treatmentPlan'] },
  ],
  controlImplementationCovers: ['control', 'controlStatus'],
};

const noCounts = { counts: { open: 0, answered: 0, closed: 0 }, byTarget: [], byRisk: [] };
const raiseAllowed = { raise: { allowed: true }, sendBack: { allowed: false, reason: 'SEND_BACK_NEEDS_OPEN_POINT', ownOpenPointCount: 0 } };
const raiseRefused = { raise: { allowed: false, reason: 'NOT_A_PARTICIPANT' }, sendBack: { allowed: false, reason: 'SEND_BACK_NOT_PERMITTED', ownOpenPointCount: 0 } };
const round1 = { number: 1, message: null, openedAt: '2026-11-12T01:00:00.000Z', openedByName: 'Bob Doe', closedAt: null, outcome: null, outcomeReason: null };

export const r002 = (overrides: Partial<Omit<ParticipantDecisionRisk, 'decision'>> = {}) => participantRisk({
  documentId: 'risk-2',
  riskNumber: 'R-002',
  riskStatement: 'Payment files could be altered before upload.',
  treatmentPlan: 'Sign every payment file before upload.',
  viewerActs: [],
  ...overrides,
});

export const paymentSigning: ControlImplementation = {
  documentId: 'ci-1',
  control: 'control-1',
  controlSummary: { documentId: 'control-1', controlNumber: 'PAY-1', name: 'Payment file signing', framework: null },
  controlOwner: null,
  controlStatus: 'Planned',
  effectivenessRating: null,
  evidence: null,
  implementationDueDate: null,
  implementedDate: null,
  reviewDate: null,
} as unknown as ControlImplementation;

export function awaitingDetail(participation: Record<string, unknown> = {}): ReleasedAssessmentDetailForActor {
  return {
    actor: 'participant',
    aiAssisted: false,
    stage: 'awaiting-acceptance',
    assessmentNumber: 'ASM-0042',
    assessmentStatus: 'in-review',
    assessmentDate: null,
    nextReviewDate: null,
    approvalDate: null,
    summary: 'Customer portal assessment.',
    overallRating: 'High',
    overallControlEffectiveness: null,
    recommendationsSummary: null,
    overallRiskRationale: null,
    assessmentRequest: { documentId: 'request-42', requestNumber: 'RAR-2026-0042', title: 'Customer portal security assessment', requestStatus: 'approved' },
    reviewedBy: bob,
    approvedBy: null,
    participation: {
      parts: ['risk-owner'],
      ownRiskIds: ['risk-2'],
      requestorName: 'Jane Doe',
      assignedAnalystName: 'Bob Doe',
      request: { requestNumber: 'RAR-2026-0042', title: 'Customer portal security assessment', description: null, assessmentType: null, division: null, businessUnit: null, businessCriticality: null, informationSystems: [], informationAssets: [] },
      responseRound: null,
      acceptanceRound: round1,
      review: { reviewed: true, peerApproved: false },
      viewerPendingActCount: 0,
      viewerContestActs: raiseAllowed,
      contestTargetVocabulary: vocabulary,
      contestPoints: noCounts,
      ...participation,
    },
  } as unknown as ReleasedAssessmentDetailForActor;
}

export function summary(overrides: Partial<ContestPointSummary> = {}): ContestPointSummary {
  return {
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
    ...overrides,
  };
}

export const closedActs: ContestPointDetail['viewerActs'] = { reply: { allowed: true }, answer: { allowed: false, outcomes: [] }, resolve: { allowed: false }, withdraw: { allowed: false }, undo: { allowed: false } };

export function detail(overrides: Partial<ContestPointDetail> = {}): ContestPointDetail {
  return { ...summary(), snapshot: null, comparison: null, thread: { entries: [], earlierCount: 0 }, viewerActs: { ...closedActs }, ...overrides } as ContestPointDetail;
}

export const emptyList: ContestPointList = { points: [], pagination: { page: 1, pageSize: 25, pageCount: 0, total: 0 }, counts: { open: 0, answered: 0, closed: 0 } };

function renderPage({ detail: view = awaitingDetail(), risks = [r002()], controls = {} as Record<string, readonly ControlImplementation[]>, initial = emptyList } = {}) {
  const participation = (view as { participation?: { viewerContestActs?: { raise: { allowed: boolean } } } }).participation;
  return render(
    <ReleasedAssessmentDetailView
      assessment={view}
      contestPoints={{ assessmentId: 'a1', initial, canRaise: participation?.viewerContestActs?.raise.allowed ?? false, roundNumbers: [1], draftOwnerKey: 'owner-key' }}
      controlsByRisk={controls}
      decisions={{ assessmentId: 'a1', ownerKey: 'owner-key', searchOwners: vi.fn() }}
      risks={risks}
      state="populated"
    />,
  );
}

beforeEach(() => {
  window.sessionStorage.clear();
  mocks.searchParams = new URLSearchParams();
  /* A sheet an earlier test opened left #point-{k}; each test starts at the page's own address. */
  window.history.replaceState(null, '', window.location.pathname);
});

afterEach(() => {
  cleanup();
  for (const mock of Object.values(mocks)) if (typeof mock === 'function') mock.mockReset();
});

describe('a risk owner contests a risk’s treatment plan from its card and can undo it (Task 1; §3.1, §3.2; D-06)', () => {
  it('opens the raise form on the whole risk from the card’s Contest, and shows the chosen field’s current text', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: 'Contest R-002' }));
    const form = await screen.findByRole('dialog', { name: 'Raise a contest point' });
    expect(within(form).getByRole('combobox', { name: 'Where' })).toHaveDisplayValue('R-002 · Payment files could be altered before upload.');
    expect(within(form).getByRole('group', { name: 'What are you contesting?' })).toBeInTheDocument();
    expect(within(form).getByRole('radio', { name: 'The whole risk' })).toBeChecked();
    await user.click(within(form).getByRole('radio', { name: 'Treatment plan' }));
    const now = within(form).getByRole('region', { name: 'What you’re contesting' });
    expect(within(now).getByText('Sign every payment file before upload.')).toBeInTheDocument();
  });

  it('raises at once with Ctrl and Enter: the sheet closes, the point shows pending, the toast offers Undo and focus returns', async () => {
    const user = userEvent.setup();
    let resolveRaise: (value: unknown) => void = () => undefined;
    mocks.raiseContestPointAction.mockReturnValue(new Promise((done) => { resolveRaise = done; }));
    renderPage();
    const opener = screen.getByRole('button', { name: 'Contest R-002' });
    await user.click(opener);
    const form = await screen.findByRole('dialog', { name: 'Raise a contest point' });
    await user.click(within(form).getByRole('radio', { name: 'Treatment plan' }));
    await user.type(within(form).getByRole('textbox', { name: 'Reason' }), 'The plan names no owner for the signing keys.');
    await user.keyboard('{Control>}{Enter}{/Control}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Raise a contest point' })).not.toBeInTheDocument());
    expect(mocks.raiseContestPointAction).toHaveBeenCalledWith({
      assessmentId: 'a1',
      roundNumber: 1,
      target: { kind: 'risk-field', field: 'treatmentPlan', riskId: 'risk-2' },
      reason: 'The plan names no owner for the signing keys.',
      followsUpPointNumber: null,
      targetLabel: 'R-002 · Treatment plan',
    });
    await act(async () => { resolveRaise({ ok: true, data: detail({ number: 3, reason: 'The plan names no owner for the signing keys.' }) }); });
    const row = await screen.findByText(wholeText('Point 3 · R-002 · Treatment plan'));
    expect(row.closest('[data-pending]')).toHaveAttribute('data-pending', 'true');
    expect(mocks.successToast).toHaveBeenCalledWith('Contest point 3 raised on R-002 · Treatment plan. The Security Analyst is told.', expect.objectContaining({ action: expect.objectContaining({ label: 'Undo' }) }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Contest R-002' })).toHaveFocus());
  });

  it('Undo withdraws the point with viaUndo at sequence 0 and confirms it', async () => {
    const user = userEvent.setup();
    mocks.raiseContestPointAction.mockResolvedValue({ ok: true, data: detail({ number: 3 }) });
    mocks.withdrawContestPointAction.mockResolvedValue({ ok: true, data: detail({ number: 3, status: 'withdrawn' }) });
    renderPage();
    await user.click(screen.getByRole('button', { name: 'Contest R-002' }));
    const form = await screen.findByRole('dialog', { name: 'Raise a contest point' });
    await user.click(within(form).getByRole('radio', { name: 'Treatment plan' }));
    await user.type(within(form).getByRole('textbox', { name: 'Reason' }), 'No owner.');
    await user.click(within(form).getByRole('button', { name: 'Raise contest point' }));
    await waitFor(() => expect(mocks.successToast).toHaveBeenCalledTimes(1));
    const [, options] = mocks.successToast.mock.calls[0] as [string, { action: { onClick: (event: unknown) => void } }];
    await act(async () => { options.action.onClick({}); });
    expect(mocks.withdrawContestPointAction).toHaveBeenCalledWith({ assessmentId: 'a1', pointNumber: 3, expectedSequence: 0, viaUndo: true });
    await waitFor(() => expect(mocks.successToast).toHaveBeenLastCalledWith('Contest point 3 withdrawn.'));
    await waitFor(() => expect(screen.queryByText(wholeText('Point 3 · R-002 · Treatment plan'))).not.toBeInTheDocument());
  });

  it('rolls back a refused raise: the pending point leaves and the form reopens with the text and W1’s sentence', async () => {
    const user = userEvent.setup();
    mocks.raiseContestPointAction.mockResolvedValue({ ok: false, refusal: { kind: 'blocked', message: 'Acceptance round 1 has ended, so your point wasn’t raised. Your text is kept.', reason: 'ACCEPTANCE_ROUND_NOT_OPEN' } });
    renderPage();
    await user.click(screen.getByRole('button', { name: 'Contest R-002' }));
    const form = await screen.findByRole('dialog', { name: 'Raise a contest point' });
    await user.type(within(form).getByRole('textbox', { name: 'Reason' }), 'Kept words.');
    await user.click(within(form).getByRole('button', { name: 'Raise contest point' }));
    const reopened = await screen.findByRole('dialog', { name: 'Raise a contest point' });
    expect(within(reopened).getByRole('textbox', { name: 'Reason' })).toHaveValue('Kept words.');
    expect(within(reopened).getByText('Acceptance round 1 has ended, so your point wasn’t raised. Your text is kept.')).toBeInTheDocument();
    expect(screen.queryByText(/R-002 · Payment files|Point \d+ · R-002$/, { selector: '[data-pending] *' })).not.toBeInTheDocument();
    expect(mocks.successToast).not.toHaveBeenCalled();
  });

  it('shows the action’s hidden-character sentence on Reason and keeps the pasted text (pilot amendment 9)', async () => {
    const user = userEvent.setup();
    const sentence = 'Remove the hidden formatting characters from the reason, then raise the point.';
    mocks.raiseContestPointAction.mockResolvedValue({ ok: false, refusal: { kind: 'field', message: sentence } });
    renderPage();
    await user.click(screen.getByRole('button', { name: 'Contest R-002' }));
    const form = await screen.findByRole('dialog', { name: 'Raise a contest point' });
    await user.click(within(form).getByRole('textbox', { name: 'Reason' }));
    await user.paste('Owner\u0007 missing.');
    await user.click(within(form).getByRole('button', { name: 'Raise contest point' }));
    const reopened = await screen.findByRole('dialog', { name: 'Raise a contest point' });
    const reason = within(reopened).getByRole('textbox', { name: 'Reason' });
    expect(reason).toHaveValue('Owner\u0007 missing.');
    expect(reason).toHaveAttribute('aria-invalid', 'true');
    expect(reason).toHaveAccessibleDescription(expect.stringContaining(sentence));
    expect(mocks.successToast).not.toHaveBeenCalled();
  });

  it('renders no Contest control where the served raise act is refused, or for an analyst who takes no part', () => {
    const { unmount } = renderPage({ detail: awaitingDetail({ viewerContestActs: raiseRefused }) });
    expect(screen.queryByRole('button', { name: /^Contest/ })).not.toBeInTheDocument();
    unmount();
    const analystView = { ...awaitingDetail(), actor: 'analyst', participation: undefined, decisionsByRisk: {} } as unknown as ReleasedAssessmentDetailForActor;
    render(<ReleasedAssessmentDetailView assessment={analystView} risks={[r002()]} state="populated" />);
    expect(screen.queryByRole('button', { name: /^Contest/ })).not.toBeInTheDocument();
  });
});

const { RaiseContestPoint } = await import('./raise-contest-point');

/** The raise form's context as the participant page builds it, for the form rendered alone. */
function raiseContext(overrides: Record<string, unknown> = {}) {
  return {
    assessmentId: 'a1',
    assessmentNumber: 'ASM-0042',
    roundNumber: 1,
    vocabulary,
    facts: noCounts,
    assessmentValues: { summary: 'Customer portal assessment.', overallRating: 'High' },
    risks: [{ documentId: 'risk-2', riskNumber: 'R-002', riskStatement: 'Payment files could be altered before upload.', hasExecutiveApprover: false, values: { treatmentPlan: 'Sign every payment file before upload.', treatmentStatus: 'Planned' }, controls: [] }],
    draftOwnerKey: 'owner-key',
    panelPath: '/app/assessments/a1',
    onApplied: vi.fn(),
    ...overrides,
  };
}

describe('every entry point, follow-ups, kept drafts and raise refusals (Task 2; §3.1, §3.2; W1; orchestrator amendment 1)', () => {
  it('pre-sets Assessment details with no field from the overview header, and the control from its row', async () => {
    const user = userEvent.setup();
    renderPage({ controls: { 'risk-2': [paymentSigning] } });
    /* The overview h2 stays the section's own child, so its section still holds the AI notice and the facts. */
    expect(screen.getByRole('heading', { level: 2, name: 'Assessment overview' }).parentElement?.tagName).toBe('SECTION');
    await user.click(screen.getByRole('button', { name: 'Contest the assessment details' }));
    let form = await screen.findByRole('dialog', { name: 'Raise a contest point' });
    expect(within(form).getByRole('combobox', { name: 'Where' })).toHaveDisplayValue('Assessment details');
    expect(within(form).getByRole('radio', { name: 'Summary' })).not.toBeChecked();
    expect(within(form).getByRole('radio', { name: 'Overall rating' })).not.toBeChecked();
    await user.click(within(form).getByRole('button', { name: 'Close and keep draft' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Raise a contest point' })).not.toBeInTheDocument());
    const control = screen.getByRole('button', { name: 'Contest Payment file signing on R-002' });
    expect(within(control).getByText('Contest')).toHaveClass('max-md:sr-only');
    await user.click(control);
    form = await screen.findByRole('dialog', { name: 'Raise a contest point' });
    expect(within(form).getByRole('radio', { name: 'Control: Payment file signing' })).toBeChecked();
  });

  it('opens the panel’s Raise a contest point with nothing chosen', async () => {
    const user = userEvent.setup();
    renderPage();
    /* 17.2-13: the round panel's raise-first line offers its own Raise a contest point, so this is the panel's. */
    await user.click(within(await screen.findByRole('region', { name: 'Contest points' })).getByRole('button', { name: 'Raise a contest point' }));
    const form = await screen.findByRole('dialog', { name: 'Raise a contest point' });
    expect(within(form).getByRole('combobox', { name: 'Where' })).toHaveDisplayValue('Assessment details');
    expect(within(form).queryByRole('radio', { checked: true })).not.toBeInTheDocument();
  });

  /* U-04 (17.2-UI-SPEC Spacing): the raise form's blocks sit 16px apart; the scale has no 20px. */
  it('sets the raise form body’s blocks 16px apart, never 20px (U-04)', async () => {
    render(<RaiseContestPoint {...raiseContext()} onClose={vi.fn()} preset={{ where: { riskId: 'risk-2' }, what: { kind: 'field', field: 'treatmentPlan' } }} />);
    const form = await screen.findByRole('dialog', { name: 'Raise a contest point' });
    const body = within(form).getByRole('combobox', { name: 'Where' }).parentElement!.parentElement!;
    expect(body).toHaveClass('gap-4');
    expect(form.querySelector('.gap-5')).toBeNull();
  });

  it('offers only served fields: no executive approver on a risk without one, and never the treatment status', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: 'Contest R-002' }));
    const form = await screen.findByRole('dialog', { name: 'Raise a contest point' });
    expect(within(form).queryByRole('radio', { name: 'Executive approver' })).not.toBeInTheDocument();
    expect(within(form).queryByRole('radio', { name: /Treatment status/ })).not.toBeInTheDocument();
    expect(within(form).getByRole('radio', { name: 'Residual rating' })).toBeInTheDocument();
  });

  it('names the target’s earlier points with Show them, filtered to the target', async () => {
    const user = userEvent.setup();
    render(<RaiseContestPoint {...raiseContext({ facts: { counts: { open: 2, answered: 0, closed: 0 }, byTarget: [{ key: 'risk:risk-2:treatmentPlan', open: 1, answered: 1, closed: 0 }], byRisk: [{ riskId: 'risk-2', open: 1, answered: 1, closed: 0 }] } })} onClose={vi.fn()} preset={{ where: { riskId: 'risk-2' }, what: { kind: 'field', field: 'treatmentPlan' } }} />);
    const form = await screen.findByRole('dialog', { name: 'Raise a contest point' });
    expect(within(form).getByText(/R-002 already has 2 contest points./)).toBeInTheDocument();
    /* U-02 (17.2-UI-SPEC Typography): the earlier points' count in tabular-nums. */
    expect(within(form).getByText(/R-002 already has 2 contest points./)).toHaveClass('tabular-nums');
    expect(within(form).getByRole('link', { name: 'Show them' })).toHaveAttribute('href', '/app/assessments/a1?points=all&target=risk%3Arisk-2%3AtreatmentPlan#contest-points');
    await user.click(within(form).getByRole('radio', { name: 'The whole risk' }));
    expect(within(form).queryByText(/already has/)).not.toBeInTheDocument();
  });

  it('quotes the answer a follow-up follows, two lines with Show full answer, and sends followsUpPointNumber', async () => {
    const user = userEvent.setup();
    mocks.raiseContestPointAction.mockResolvedValue({ ok: true, data: detail({ number: 4, followsUpNumber: 2 }) });
    render(<RaiseContestPoint {...raiseContext()} followsUp={{ pointNumber: 2, answer: 'Kept: the plan stands for this year.' }} onClose={vi.fn()} preset={{ where: { riskId: 'risk-2' }, what: { kind: 'field', field: 'treatmentPlan' } }} />);
    const form = await screen.findByRole('dialog', { name: 'Raise a contest point' });
    expect(within(form).getByText('Follows up Point 2')).toBeInTheDocument();
    /* U-02 (17.2-UI-SPEC Typography): the followed point's number in tabular-nums. */
    expect(within(form).getByText('Follows up Point 2')).toHaveClass('tabular-nums');
    expect(within(form).getByText('“Kept: the plan stands for this year.”')).toHaveClass('line-clamp-2');
    await user.click(within(form).getByRole('button', { name: 'Show full answer' }));
    expect(within(form).getByText('“Kept: the plan stands for this year.”')).not.toHaveClass('line-clamp-2');
    await user.type(within(form).getByRole('textbox', { name: 'Reason' }), 'Still no owner.');
    await user.click(within(form).getByRole('button', { name: 'Raise contest point' }));
    await waitFor(() => expect(mocks.raiseContestPointAction).toHaveBeenCalledWith(expect.objectContaining({ followsUpPointNumber: 2 })));
  });

  /* WC-10: below 768px the raise form's full-screen sheet has a title row with an outline Close at the touch-target height. */
  it('gives the phone raise form a title-row Close at min-h-11 in place of the corner icon, and Close keeps the draft', async () => {
    const phoneMedia = ((query: string) => ({ matches: query.includes('max-width'), media: query, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
    const original = window.matchMedia;
    window.matchMedia = phoneMedia;
    try {
      const user = userEvent.setup();
      const onClose = vi.fn();
      render(<RaiseContestPoint {...raiseContext()} onClose={onClose} preset={{ where: { riskId: 'risk-2' }, what: { kind: 'field', field: 'treatmentPlan' } }} />);
      const form = await screen.findByRole('dialog', { name: 'Raise a contest point' });
      const close = within(form).getAllByRole('button', { name: 'Close' });
      expect(close).toHaveLength(1);
      expect(close[0]).toHaveClass('min-h-11');
      await user.type(within(form).getByRole('textbox', { name: 'Reason' }), 'Kept for later');
      await user.click(close[0]!);
      expect(onClose).toHaveBeenCalled();
      expect(window.sessionStorage.getItem('csrm-draft:contest-raise:owner-key:a1:risk:risk-2:treatmentPlan')).toContain('Kept for later');
    } finally {
      window.matchMedia = original;
    }
  });

  it('keeps the reason on Close and keep draft and on Escape, and restores it with Restored from earlier in this session.', async () => {
    const user = userEvent.setup();
    const preset = { where: { riskId: 'risk-2' }, what: { kind: 'field', field: 'treatmentPlan' } } as const;
    const first = render(<RaiseContestPoint {...raiseContext()} onClose={vi.fn()} preset={preset} />);
    let form = await screen.findByRole('dialog', { name: 'Raise a contest point' });
    await user.type(within(form).getByRole('textbox', { name: 'Reason' }), 'Half a thought');
    await user.click(within(form).getByRole('button', { name: 'Close and keep draft' }));
    first.unmount();
    const second = render(<RaiseContestPoint {...raiseContext()} onClose={vi.fn()} preset={preset} />);
    form = await screen.findByRole('dialog', { name: 'Raise a contest point' });
    expect(within(form).getByRole('textbox', { name: 'Reason' })).toHaveValue('Half a thought');
    expect(within(form).getByText('Restored from earlier in this session.')).toBeInTheDocument();
    await user.type(within(form).getByRole('textbox', { name: 'Reason' }), ', and more');
    await user.keyboard('{Escape}');
    second.unmount();
    render(<RaiseContestPoint {...raiseContext()} onClose={vi.fn()} preset={preset} />);
    form = await screen.findByRole('dialog', { name: 'Raise a contest point' });
    expect(within(form).getByRole('textbox', { name: 'Reason' })).toHaveValue('Half a thought, and more');
  });

  it('answers §3.2’s reason errors before raising, and shows W1’s refusals with the text kept', async () => {
    const user = userEvent.setup();
    render(<RaiseContestPoint {...raiseContext()} onClose={vi.fn()} preset={{ where: { riskId: 'risk-2' }, what: { kind: 'field', field: 'treatmentPlan' } }} />);
    const form = await screen.findByRole('dialog', { name: 'Raise a contest point' });
    await user.click(within(form).getByRole('button', { name: 'Raise contest point' }));
    expect(within(form).getByText('Write why you’re contesting this.')).toBeInTheDocument();
    const reason = within(form).getByRole('textbox', { name: 'Reason' });
    await user.click(reason);
    await user.paste('r'.repeat(2_001));
    await user.click(within(form).getByRole('button', { name: 'Raise contest point' }));
    expect(within(form).getByText('Keep the reason to 2,000 characters or fewer. It has 2,001.')).toBeInTheDocument();
    expect(mocks.raiseContestPointAction).not.toHaveBeenCalled();
    await user.clear(reason);
    await user.type(reason, 'The plan is wrong.');
    for (const message of ['R-002 · Treatment plan is no longer part of this assessment. Refresh the page.', 'Only the people taking part in this assessment raise contest points.']) {
      mocks.raiseContestPointAction.mockResolvedValueOnce({ ok: false, refusal: { kind: 'blocked', message } });
      await user.click(within(await screen.findByRole('dialog', { name: 'Raise a contest point' })).getByRole('button', { name: 'Raise contest point' }));
      const reopened = await screen.findByRole('dialog', { name: 'Raise a contest point' });
      expect(await within(reopened).findByText(message)).toBeInTheDocument();
      expect(within(reopened).getByRole('textbox', { name: 'Reason' })).toHaveValue('The plan is wrong.');
    }
  });
});

const { ContestPointSheet } = await import('./contest-point-sheet');

const answeredBy = { outcome: 'kept', byName: 'Bob Doe', at: '2026-11-12T05:00:00.000Z' } as const;
/** WC-11: a line whose user-supplied run sits in a <bdi>, matched on the element that holds the whole line. */
const wholeText = (text: string) => (_content: string, element: Element | null): boolean => element?.textContent === text && !Array.from(element.children).some((child) => child.textContent === text);

function openSheet(point: ContestPointDetail, props: Partial<Parameters<typeof ContestPointSheet>[0]> = {}) {
  mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: point });
  return render(<ContestPointSheet actor="analyst" assessmentId="a1" onClose={vi.fn()} openRoundNumber={1} pointNumber={point.number} {...props} />);
}
const mayAnswer = (outcomes: readonly ('changed' | 'kept')[]) => ({ ...closedActs, answer: { allowed: true, outcomes: [...outcomes] } });

describe('the Security Analyst’s answer and the raiser’s resolve, withdraw and undo (Task 3; §5.4, §5.5; W2; pilot amendment 3)', () => {
  it('offers Kept only while the round is open, with the round-open line, and posts at once with a polite status', async () => {
    const user = userEvent.setup();
    let resolveAnswer: (value: unknown) => void = () => undefined;
    mocks.answerContestPointAction.mockReturnValue(new Promise((done) => { resolveAnswer = done; }));
    openSheet(detail({ number: 2, viewerActs: mayAnswer(['kept']) }));
    const sheet = await screen.findByRole('dialog', { name: 'Contest point 2' });
    expect(await within(sheet).findByRole('heading', { level: 3, name: 'Answer' })).toBeInTheDocument();
    expect(within(sheet).queryByRole('radiogroup', { name: 'Outcome' })).not.toBeInTheDocument();
    expect(within(sheet).getByText('Acceptance round 1 is open, so the assessment can’t change yet. You can answer Kept now, or answer once the round is returned or recalled.')).toBeInTheDocument();
    /* U-02 (17.2-UI-SPEC Typography): the round-open line's round number in tabular-nums. */
    expect(within(sheet).getByText('Acceptance round 1 is open, so the assessment can’t change yet. You can answer Kept now, or answer once the round is returned or recalled.')).toHaveClass('tabular-nums');
    await user.type(within(sheet).getByRole('textbox', { name: 'Why it’s kept' }), 'The plan stands for this year.');
    await user.click(within(sheet).getByRole('button', { name: 'Post answer' }));
    expect(mocks.answerContestPointAction).toHaveBeenCalledWith({ assessmentId: 'a1', pointNumber: 2, outcome: 'kept', body: 'The plan stands for this year.', expectedSequence: 0, roundNumber: 1 });
    expect(within(sheet).getByText('The plan stands for this year.').closest('[data-pending]')).toHaveAttribute('data-pending', 'true');
    await act(async () => { resolveAnswer({ ok: true, data: { sequence: 1, kind: 'answer', authorName: 'Bob Doe', authorParts: ['security-analyst'], body: 'The plan stands for this year.', answerOutcome: 'kept', viaUndo: false, postedAt: '2026-11-12T06:00:00.000Z', replacedAt: null } }); });
    expect(await within(sheet).findByText('Answer posted. Riley Chen is told.')).toHaveAttribute('role', 'status');
    expect(within(sheet).getAllByText('Answered').length).toBeGreaterThan(0);
  });

  /* WC-08: the answer's polite status is mounted before posting, so a screen reader announces it reliably. */
  it('says Answer posted. Riley Chen is told. in the answer form’s polite status, mounted and empty before posting', async () => {
    const user = userEvent.setup();
    mocks.answerContestPointAction.mockResolvedValue({ ok: true, data: { sequence: 1, kind: 'answer', authorName: 'Bob Doe', authorParts: ['security-analyst'], body: 'Kept.', answerOutcome: 'kept', viaUndo: false, postedAt: '2026-11-12T06:00:00.000Z', replacedAt: null } });
    openSheet(detail({ number: 2, viewerActs: mayAnswer(['kept']) }));
    const answer = await screen.findByRole('region', { name: 'Answer' });
    const live = within(answer).getAllByRole('status').filter((node) => node.getAttribute('aria-live') === 'polite' && node.classList.contains('sr-only'));
    expect(live).toHaveLength(1);
    expect(live[0]).toHaveTextContent('');
    await user.type(within(answer).getByRole('textbox', { name: 'Why it’s kept' }), 'Kept.');
    await user.click(within(answer).getByRole('button', { name: 'Post answer' }));
    await waitFor(() => expect(live[0]).toHaveTextContent('Answer posted. Riley Chen is told.'));
    expect(live[0]).toBeInTheDocument();
  });

  it('offers Changed and Kept with no default, stacked below 768px, with the unchanged and answering-again captions, and rolls back a refusal', async () => {
    const user = userEvent.setup();
    mocks.answerContestPointAction.mockResolvedValue({ ok: false, refusal: { kind: 'field', message: 'Acceptance round 2 is open, so the assessment can’t change yet. Answer Kept, or answer once the round is returned or recalled.', reason: 'ACCEPTANCE_ROUND_OPEN' } });
    openSheet(detail({ number: 2, status: 'answered', latestAnswer: answeredBy, comparison: { nothingChanged: true, fields: [], controlImplementations: [] } as unknown as ContestPointDetail['comparison'], viewerActs: mayAnswer(['changed', 'kept']) }), { openRoundNumber: null });
    const sheet = await screen.findByRole('dialog', { name: 'Contest point 2' });
    const outcome = await within(sheet).findByRole('radiogroup', { name: 'Outcome' });
    expect(outcome).toHaveClass('grid-flow-row');
    expect(within(outcome).queryByRole('radio', { checked: true })).not.toBeInTheDocument();
    expect(within(sheet).getByText('You’re answering again. Your answer replaces the earlier one, which stays in the thread.')).toBeInTheDocument();
    await user.click(within(outcome).getByRole('radio', { name: 'Changed' }));
    /* WC-11: the target label sits isolated inside the caption's sentence. */
    const caption = within(sheet).getByText(wholeText('R-002 · Treatment plan itself hasn’t changed. Say what changed elsewhere.'));
    expect(within(caption).getByText('R-002 · Treatment plan', { selector: 'bdi' })).toBeInTheDocument();
    await user.type(within(sheet).getByRole('textbox', { name: 'What changed' }), 'Owner named in the plan.');
    await user.click(within(sheet).getByRole('button', { name: 'Post answer' }));
    expect(await within(sheet).findByText('Acceptance round 2 is open, so the assessment can’t change yet. Answer Kept, or answer once the round is returned or recalled.')).toBeInTheDocument();
    expect(within(sheet).getByRole('textbox', { name: 'What changed' })).toHaveValue('Owner named in the plan.');
    expect(within(sheet).queryByText('Owner named in the plan.', { selector: '[data-pending] *' })).not.toBeInTheDocument();
  });

  it('shows the action’s hidden-character sentence on the answer text and keeps the pasted text (pilot amendment 9)', async () => {
    const user = userEvent.setup();
    const sentence = 'Remove the hidden formatting characters from the answer, then post it.';
    mocks.answerContestPointAction.mockResolvedValue({ ok: false, refusal: { kind: 'field', message: sentence } });
    openSheet(detail({ number: 2, viewerActs: mayAnswer(['changed', 'kept']) }));
    const sheet = await screen.findByRole('dialog', { name: 'Contest point 2' });
    await user.click(within(await within(sheet).findByRole('radiogroup', { name: 'Outcome' })).getByRole('radio', { name: 'Kept' }));
    await user.click(within(sheet).getByRole('textbox', { name: 'Why it’s kept' }));
    await user.paste('The plan\u0000 stands.');
    await user.click(within(sheet).getByRole('button', { name: 'Post answer' }));
    await waitFor(() => expect(within(sheet).getByRole('textbox', { name: 'Why it’s kept' })).toHaveAccessibleDescription(expect.stringContaining(sentence)));
    const answer = within(sheet).getByRole('textbox', { name: 'Why it’s kept' });
    expect(answer).toHaveValue('The plan\u0000 stands.');
    expect(answer).toHaveAttribute('aria-invalid', 'true');
  });

  it('reads pilot amendment 3’s nameless forms when the raiser has no name to show', async () => {
    const user = userEvent.setup();
    mocks.answerContestPointAction.mockResolvedValue({ ok: true, data: { sequence: 1, kind: 'answer', authorName: 'Bob Doe', authorParts: ['security-analyst'], body: 'Kept.', answerOutcome: 'kept', viaUndo: false, postedAt: '2026-11-12T06:00:00.000Z', replacedAt: null } });
    openSheet(detail({ number: 2, raisedBy: { name: '  ' }, raiserParts: ['risk-owner'], viewerActs: mayAnswer(['kept']) }));
    const sheet = await screen.findByRole('dialog', { name: 'Contest point 2' });
    expect(await within(sheet).findByText('Say why the assessment stays as it is. Everyone taking part will read it. An answer can’t be changed; you can answer again.')).toBeInTheDocument();
    await user.type(within(sheet).getByRole('textbox', { name: 'Why it’s kept' }), 'Kept.');
    await user.click(within(sheet).getByRole('button', { name: 'Post answer' }));
    expect(await within(sheet).findByText('Answer posted. The risk owner who raised it is told.')).toBeInTheDocument();
  });

  it('gives the requesting analyst and an analyst named risk owner a line, and a participant no answer form', async () => {
    const first = openSheet(detail({ number: 2, viewerActs: { ...closedActs, answer: { allowed: false, reason: 'OWN_REQUEST', outcomes: [] } } }));
    expect(await screen.findByText('You raised this request, so another Security Analyst answers its contest points.')).toBeInTheDocument();
    first.unmount();
    const second = openSheet(detail({ number: 2, viewerActs: { ...closedActs, answer: { allowed: false, reason: 'ACTOR_IS_RISK_OWNER', outcomes: [] } } }));
    expect(await screen.findByText('You’re a risk owner on this assessment, so another Security Analyst answers its contest points.')).toBeInTheDocument();
    second.unmount();
    openSheet(detail({ number: 2, viewerActs: { ...closedActs, answer: { allowed: false, reason: 'NOT_A_PARTICIPANT', outcomes: [] } } }), { actor: 'participant' });
    await screen.findByRole('dialog', { name: 'Contest point 2' });
    await screen.findByText('Reason');
    expect(screen.queryByRole('heading', { name: 'Answer' })).not.toBeInTheDocument();
  });

  it('lets the raiser resolve with Undo while the window lasts, withdraw by name, and reads W2 once Undo is too late', async () => {
    const user = userEvent.setup();
    const future = new Date(Date.now() + 60_000).toISOString();
    const raiserActs = { ...closedActs, resolve: { allowed: true }, withdraw: { allowed: true } };
    mocks.resolveContestPointAction.mockResolvedValue({ ok: true, data: detail({ number: 2, status: 'resolved', thread: { entries: [{ sequence: 2, kind: 'resolved', authorName: 'Riley Chen', authorParts: ['risk-owner'], body: null, answerOutcome: null, viaUndo: false, postedAt: '2026-11-12T07:00:00.000Z', replacedAt: null }], earlierCount: 0 }, viewerActs: { ...closedActs, undo: { allowed: true, until: future } } }) });
    mocks.undoContestPointAction.mockResolvedValue({ ok: true, data: detail({ number: 2, status: 'answered', latestAnswer: answeredBy, viewerActs: raiserActs }) });
    openSheet(detail({ number: 2, status: 'answered', latestAnswer: answeredBy, viewerActs: raiserActs }), { actor: 'participant' });
    const sheet = await screen.findByRole('dialog', { name: 'Contest point 2' });
    expect(await within(sheet).findByRole('button', { name: 'Withdraw contest point 2' })).toBeInTheDocument();
    await user.click(within(sheet).getByRole('button', { name: 'Resolve Point 2' }));
    await waitFor(() => expect(mocks.successToast).toHaveBeenCalledWith('Point 2 resolved.', expect.objectContaining({ action: expect.objectContaining({ label: 'Undo' }) })));
    expect(mocks.resolveContestPointAction).toHaveBeenCalledWith({ assessmentId: 'a1', pointNumber: 2, expectedSequence: 0, raiserName: 'Riley Chen' });
    await waitFor(() => expect(within(sheet).getByRole('heading', { name: 'Contest point 2' })).toHaveFocus());
    const [, options] = mocks.successToast.mock.calls[0] as [string, { action: { onClick: (event: unknown) => void } }];
    await act(async () => { options.action.onClick({}); });
    expect(mocks.undoContestPointAction).toHaveBeenCalledWith({ assessmentId: 'a1', pointNumber: 2, expectedSequence: 2, undoing: 'resolved', raiserName: 'Riley Chen' });
    await waitFor(() => expect(mocks.successToast).toHaveBeenLastCalledWith('Point 2 is answered again.'));
  });

  it('offers no Undo once the window has closed, and says so when the server refuses it', async () => {
    const user = userEvent.setup();
    const past = new Date(Date.now() - 1_000).toISOString();
    const raiserActs = { ...closedActs, resolve: { allowed: true }, withdraw: { allowed: true } };
    mocks.resolveContestPointAction.mockResolvedValueOnce({ ok: true, data: detail({ number: 2, status: 'resolved', viewerActs: { ...closedActs, undo: { allowed: false, reason: 'UNDO_NOT_AVAILABLE', until: past } } }) });
    openSheet(detail({ number: 2, status: 'answered', latestAnswer: answeredBy, viewerActs: raiserActs }), { actor: 'participant' });
    const sheet = await screen.findByRole('dialog', { name: 'Contest point 2' });
    await user.click(await within(sheet).findByRole('button', { name: 'Resolve Point 2' }));
    await waitFor(() => expect(mocks.successToast).toHaveBeenCalledWith('Point 2 resolved.'));
    cleanup();
    mocks.successToast.mockReset();
    const future = new Date(Date.now() + 60_000).toISOString();
    mocks.resolveContestPointAction.mockResolvedValueOnce({ ok: true, data: detail({ number: 2, status: 'resolved', viewerActs: { ...closedActs, undo: { allowed: true, until: future } } }) });
    mocks.undoContestPointAction.mockResolvedValueOnce({ ok: false, refusal: { kind: 'blocked', message: 'It’s too late to undo that. Point 2 stays resolved.', reason: 'UNDO_NOT_AVAILABLE' } });
    openSheet(detail({ number: 2, status: 'answered', latestAnswer: answeredBy, viewerActs: raiserActs }), { actor: 'participant' });
    await user.click(await within(await screen.findByRole('dialog', { name: 'Contest point 2' })).findByRole('button', { name: 'Resolve Point 2' }));
    await waitFor(() => expect(mocks.successToast).toHaveBeenCalledTimes(1));
    const [, options] = mocks.successToast.mock.calls[0] as [string, { action: { onClick: (event: unknown) => void } }];
    await act(async () => { options.action.onClick({}); });
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('It’s too late to undo that. Point 2 stays resolved.'));
  });

  /* WC-02: the raiser's acts carry the sheet's own last sequence, so a reply posted in the sheet never makes them stale. */
  it('resolves with the sequence of a reply the raiser just posted in the sheet', async () => {
    const user = userEvent.setup();
    const raiserActs = { ...closedActs, resolve: { allowed: true }, withdraw: { allowed: true } };
    const answer: ContestPointDetail['thread']['entries'][number] = { sequence: 4, kind: 'answer', authorName: 'Bob Doe', authorParts: ['security-analyst'], body: 'Kept.', answerOutcome: 'kept', viaUndo: false, postedAt: '2026-11-12T05:00:00.000Z', replacedAt: null };
    mocks.replyToContestPointAction.mockResolvedValue({ ok: true, data: { sequence: 5, kind: 'reply', authorName: 'Riley Chen', authorParts: ['risk-owner'], body: 'Thanks, that settles it.', answerOutcome: null, viaUndo: false, postedAt: '2026-11-12T06:00:00.000Z', replacedAt: null } });
    mocks.resolveContestPointAction.mockResolvedValue({ ok: true, data: detail({ number: 2, status: 'resolved' }) });
    openSheet(detail({ number: 2, status: 'answered', latestAnswer: answeredBy, thread: { entries: [answer], earlierCount: 0 }, viewerActs: raiserActs }), { actor: 'participant' });
    const sheet = await screen.findByRole('dialog', { name: 'Contest point 2' });
    await user.type(await within(sheet).findByRole('textbox', { name: 'Reply' }), 'Thanks, that settles it.');
    await user.click(within(sheet).getByRole('button', { name: 'Post reply' }));
    await waitFor(() => expect(within(sheet).getByRole('textbox', { name: 'Reply' })).toHaveValue(''));
    await user.click(within(sheet).getByRole('button', { name: 'Resolve Point 2' }));
    await waitFor(() => expect(mocks.resolveContestPointAction).toHaveBeenCalledTimes(1));
    expect(mocks.resolveContestPointAction).toHaveBeenCalledWith(expect.objectContaining({ pointNumber: 2, expectedSequence: 5 }));
  });

  /* WC-17: the caption reads the sheet's shown status, so a second answer in the same sheet is captioned. */
  it('captions a second answer in the same sheet with You’re answering again…', async () => {
    const user = userEvent.setup();
    mocks.answerContestPointAction.mockResolvedValue({ ok: true, data: { sequence: 1, kind: 'answer', authorName: 'Bob Doe', authorParts: ['security-analyst'], body: 'Kept for now.', answerOutcome: 'kept', viaUndo: false, postedAt: '2026-11-12T06:00:00.000Z', replacedAt: null } });
    openSheet(detail({ number: 2, viewerActs: mayAnswer(['kept']) }));
    const sheet = await screen.findByRole('dialog', { name: 'Contest point 2' });
    expect(await within(sheet).findByRole('heading', { level: 3, name: 'Answer' })).toBeInTheDocument();
    expect(within(sheet).queryByText('You’re answering again. Your answer replaces the earlier one, which stays in the thread.')).not.toBeInTheDocument();
    await user.type(within(sheet).getByRole('textbox', { name: 'Why it’s kept' }), 'Kept for now.');
    await user.click(within(sheet).getByRole('button', { name: 'Post answer' }));
    expect(await within(sheet).findByText('You’re answering again. Your answer replaces the earlier one, which stays in the thread.')).toBeInTheDocument();
  });

  it('shows no resolve or withdraw control to an analyst on a participant’s point, or to another participant', async () => {
    const first = openSheet(detail({ number: 2, status: 'answered', latestAnswer: answeredBy }));
    await screen.findByRole('dialog', { name: 'Contest point 2' });
    await screen.findByText('Reason');
    expect(screen.queryByRole('button', { name: /^Resolve/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Withdraw/ })).not.toBeInTheDocument();
    first.unmount();
    openSheet(detail({ number: 2, status: 'answered', latestAnswer: answeredBy }), { actor: 'participant' });
    await screen.findByText('Reason');
    expect(screen.queryByRole('button', { name: /^Resolve/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Withdraw/ })).not.toBeInTheDocument();
  });
});

describe('the panel re-reads after an act in the sheet (WC-06)', () => {
  it('reads the analyst’s on-demand points again after an answer, so the row reads Answered', async () => {
    const user = userEvent.setup();
    const open = { ...emptyList, points: [summary({ number: 1 })], counts: { open: 1, answered: 0, closed: 0 } };
    const answered = { ...emptyList, points: [summary({ number: 1, status: 'answered', latestAnswer: { outcome: 'kept', byName: 'Bob Doe', at: '2026-11-12T06:00:00.000Z' } })], counts: { open: 0, answered: 1, closed: 0 } };
    mocks.searchParams = new URLSearchParams('points=all');
    mocks.loadContestPointsAction.mockResolvedValueOnce({ ok: true, data: open }).mockResolvedValue({ ok: true, data: answered });
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail({ number: 1, viewerActs: { ...closedActs, answer: { allowed: true, outcomes: ['kept'] } } }) });
    mocks.answerContestPointAction.mockResolvedValue({ ok: true, data: { sequence: 1, kind: 'answer', authorName: 'Bob Doe', authorParts: ['security-analyst'], body: 'Kept.', answerOutcome: 'kept', viaUndo: false, postedAt: '2026-11-12T06:00:00.000Z', replacedAt: null } });
    render(<ContestPointsPanel actor="analyst" assessmentId="a1" canRaise={null} openRoundNumber={1} roundNumbers={[1]} />);
    await user.click(await screen.findByRole('link', { name: 'Point 1 · R-002 · Treatment plan' }));
    const sheet = await screen.findByRole('dialog', { name: 'Contest point 1' });
    await waitFor(() => expect(within(sheet).getByRole('heading', { name: 'Contest point 1' })).toHaveFocus());
    await user.type(await within(sheet).findByRole('textbox', { name: 'Why it’s kept' }), 'Kept.');
    await user.click(within(sheet).getByRole('button', { name: 'Post answer' }));
    await waitFor(() => expect(mocks.loadContestPointsAction).toHaveBeenCalledTimes(2));
    await user.keyboard('{Escape}');
    const row = await screen.findByRole('article', { name: 'Point 1 · R-002 · Treatment plan' });
    await waitFor(() => expect(within(row).getByText('Answered')).toBeInTheDocument());
  });

  it('refreshes the server-read participant page after a resolve', async () => {
    const user = userEvent.setup();
    const answeredPoint = summary({ number: 2, status: 'answered', latestAnswer: { outcome: 'kept', byName: 'Bob Doe', at: '2026-11-12T05:00:00.000Z' } });
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail({ number: 2, status: 'answered', latestAnswer: answeredPoint.latestAnswer, viewerActs: { ...closedActs, resolve: { allowed: true }, withdraw: { allowed: true } } }) });
    mocks.resolveContestPointAction.mockResolvedValue({ ok: true, data: detail({ number: 2, status: 'resolved' }) });
    render(<ContestPointsPanel actor="participant" assessmentId="a1" canRaise={false} initial={{ ...emptyList, points: [answeredPoint], counts: { open: 0, answered: 1, closed: 0 } }} roundNumbers={[1]} />);
    await user.click(screen.getByRole('link', { name: 'Point 2 · R-002 · Treatment plan' }));
    const sheet = await screen.findByRole('dialog', { name: 'Contest point 2' });
    await waitFor(() => expect(within(sheet).getByRole('heading', { name: 'Contest point 2' })).toHaveFocus());
    await user.click(await within(sheet).findByRole('button', { name: 'Resolve Point 2' }));
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalled());
  });
});

describe('the follow-up’s opener (WC-05)', () => {
  it('returns focus from the follow-up’s raise form to the point’s row link, never to the closed sheet’s button', async () => {
    const user = userEvent.setup();
    const answered = summary({ number: 2, status: 'answered', latestAnswer: { outcome: 'kept', byName: 'Bob Doe', at: '2026-11-12T05:00:00.000Z' } });
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail({ number: 2, status: 'answered', latestAnswer: answered.latestAnswer, viewerActs: { ...closedActs, resolve: { allowed: true }, withdraw: { allowed: true } } }) });
    renderPage({ initial: { ...emptyList, points: [answered], counts: { open: 0, answered: 1, closed: 0 } } });
    await user.click(screen.getByRole('link', { name: 'Point 2 · R-002 · Treatment plan' }));
    const sheet = await screen.findByRole('dialog', { name: 'Contest point 2' });
    await waitFor(() => expect(within(sheet).getByRole('heading', { name: 'Contest point 2' })).toHaveFocus());
    await user.click(await within(sheet).findByRole('button', { name: 'Raise a follow-up point' }));
    const form = await screen.findByRole('dialog', { name: 'Raise a contest point' });
    await user.click(within(form).getByRole('button', { name: 'Close and keep draft' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Raise a contest point' })).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('link', { name: 'Point 2 · R-002 · Treatment plan' })).toHaveFocus());
  });
});

const { ContestMarker } = await import('./contest-marker');
const treatmentPlanLabels = { 'risk:risk-2:treatmentPlan': 'R-002 · Treatment plan' };
const { ContestPointsPanel } = await import('./contest-points-panel');

describe('markers beside contested content (Task 4; §2; X-48; pilot amendment 2)', () => {
  it('reads its counts and accessible name, writes ?points=all&target= before the fragment and lands on the panel (WC-03)', async () => {
    const user = userEvent.setup();
    const heading = document.createElement('h2');
    heading.id = 'contest-points';
    heading.tabIndex = -1;
    document.body.append(heading);
    const heard = vi.fn();
    window.addEventListener('csrm:contest-marker', heard);
    render(<ContestMarker counts={{ open: 1, answered: 0, closed: 0 }} targetKey="risk:risk-2:treatmentPlan" targetLabel="R-002 · Treatment plan" />);
    const marker = screen.getByRole('button', { name: '1 contest point on R-002 · Treatment plan: 1 open, 0 answered' });
    expect(marker).toHaveTextContent('1 open');
    expect(marker).toHaveClass('record-link');
    expect(marker.className).not.toMatch(/text-(warning|info|success|destructive)/);
    await user.click(marker);
    expect(mocks.replace).toHaveBeenCalledWith('/app/assessments/a1?points=all&target=risk%3Arisk-2%3AtreatmentPlan#contest-points', { scroll: false });
    expect(heard).toHaveBeenCalledWith(expect.objectContaining({ detail: { targetKey: 'risk:risk-2:treatmentPlan' } }));
    expect(heading).toHaveFocus();
    window.removeEventListener('csrm:contest-marker', heard);
    heading.remove();
    /* U-02 (17.2-UI-SPEC Typography): the marker's counts in tabular-nums (after the clean-up, so a failure leaves no stray h2). */
    expect(marker).toHaveClass('tabular-nums');
  });

  /* 17.2-13 (17.2-PLAN-CHECK ruling 32; 17.2-UI-SPEC pilot amendment 6): a risk's roll-up opens the panel on that risk. */
  it('writes ?points=all&targetRisk= for a risk’s roll-up before the fragment and tells the panel which risk (WC-03)', async () => {
    const user = userEvent.setup();
    const heard = vi.fn();
    window.addEventListener('csrm:contest-marker', heard);
    render(<ContestMarker counts={{ open: 2, answered: 1, closed: 0 }} targetKey={null} targetLabel="R-002" targetRisk="risk-2" />);
    await user.click(screen.getByRole('button', { name: '3 contest points on R-002: 2 open, 1 answered' }));
    expect(mocks.replace).toHaveBeenCalledWith('/app/assessments/a1?points=all&targetRisk=risk-2#contest-points', { scroll: false });
    expect(heard).toHaveBeenCalledWith(expect.objectContaining({ detail: { targetKey: null, targetRisk: 'risk-2' } }));
    window.removeEventListener('csrm:contest-marker', heard);
  });

  /*
   * 18-17 (the contest marker's way back; T2b's item 4): a marker inside a risk's detail sheet on the Risks route names the
   * record's Overview as its panel's page, so it opens the points panel there with the same filter before the fragment, as
   * a new history entry, and lands nothing on the Risks route, which holds no panel.
   */
  it('opens the Overview’s points panel with its filter from a marker in the sheet on the Risks route', async () => {
    const user = userEvent.setup();
    const stray = document.createElement('h2');
    stray.id = 'contest-points';
    stray.tabIndex = -1;
    document.body.append(stray);
    render(
      <>
        <ContestMarker counts={{ open: 1, answered: 0, closed: 0 }} panelPath="/app/review/assessments/a1" targetKey="risk:risk-2:treatmentPlan" targetLabel="R-002 · Treatment plan" />
        <ContestMarker counts={{ open: 2, answered: 1, closed: 0 }} panelPath="/app/review/assessments/a1" targetKey={null} targetLabel="R-002" targetRisk="risk-2" />
      </>,
    );
    await user.click(screen.getByRole('button', { name: '1 contest point on R-002 · Treatment plan: 1 open, 0 answered' }));
    expect(mocks.push).toHaveBeenLastCalledWith('/app/review/assessments/a1?points=all&target=risk%3Arisk-2%3AtreatmentPlan#contest-points');
    await user.click(screen.getByRole('button', { name: '3 contest points on R-002: 2 open, 1 answered' }));
    expect(mocks.push).toHaveBeenLastCalledWith('/app/review/assessments/a1?points=all&targetRisk=risk-2#contest-points');
    expect(mocks.replace).not.toHaveBeenCalled();
    expect(stray).not.toHaveFocus();
    stray.remove();
    /* The panel's own page (the default, or the path it names) still writes the address in place and lands on the panel. */
    cleanup();
    render(<ContestMarker counts={{ open: 1, answered: 0, closed: 0 }} panelPath="/app/assessments/a1" targetKey="risk:risk-2:treatmentPlan" targetLabel="R-002 · Treatment plan" />);
    await user.click(screen.getByRole('button', { name: '1 contest point on R-002 · Treatment plan: 1 open, 0 answered' }));
    expect(mocks.replace).toHaveBeenCalledWith('/app/assessments/a1?points=all&target=risk%3Arisk-2%3AtreatmentPlan#contest-points', { scroll: false });
    expect(mocks.push).toHaveBeenCalledTimes(2);
  });

  /* WR-06: a page with unsaved input (the sheet) guards the marker's move to another page; the move runs only when it says so. */
  it('asks the page’s guard before it opens another page’s panel, and moves only when the guard goes on (WR-06)', async () => {
    const user = userEvent.setup();
    mocks.push.mockClear();
    let go: (() => void) | null = null;
    const guard = vi.fn((next: () => void) => { go = next; });
    render(<ContestMarker counts={{ open: 1, answered: 0, closed: 0 }} panelPath="/app/review/assessments/a1" targetKey="risk:risk-2:treatmentPlan" targetLabel="R-002 · Treatment plan" {...({ guard } as object)} />);
    await user.click(screen.getByRole('button', { name: '1 contest point on R-002 · Treatment plan: 1 open, 0 answered' }));
    expect(guard).toHaveBeenCalledTimes(1);
    expect(mocks.push, 'the marker moved before the page’s guard said so').not.toHaveBeenCalled();
    (go as unknown as () => void)();
    expect(mocks.push).toHaveBeenCalledWith('/app/review/assessments/a1?points=all&target=risk%3Arisk-2%3AtreatmentPlan#contest-points');
  });

  it('reads closed points as closed, its name holding the visible words (R8; WC-09; WCAG 2.5.3), and renders nothing for a target with none', () => {
    const { container, rerender } = render(<ContestMarker counts={{ open: 0, answered: 0, closed: 2 }} targetKey="risk:risk-2" targetLabel="R-002" />);
    expect(screen.getByRole('button', { name: '2 contest points on R-002: 0 open, 0 answered, 2 closed' })).toHaveTextContent('2 closed');
    rerender(<ContestMarker counts={null} targetKey="risk:risk-2" targetLabel="R-002" />);
    expect(container).toBeEmptyDOMElement();
  });

  /* U-03 (§2 anatomy): a field marker sits inside the term's .micro-label (or the editor's uppercase term), whose mono,
     uppercase, tracked face a button inherits; the marker keeps §2's own face, the body sans in caption type at 500. */
  it('keeps §2’s caption face inside a .micro-label term and the editor’s uppercase term, never the label’s mono capitals (U-03)', () => {
    const face = ['font-sans', 'normal-case', 'tracking-normal', 'text-caption', 'font-medium'];
    render(
      <dl>
        <dt className="micro-label flex flex-wrap items-center gap-x-2 text-muted-foreground">Treatment plan<ContestMarker counts={{ open: 1, answered: 2, closed: 0 }} targetKey="risk:risk-2:treatmentPlan" targetLabel="R-002 · Treatment plan" /></dt>
        <dt className="flex flex-wrap items-center gap-x-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Summary<ContestMarker counts={{ open: 1, answered: 0, closed: 0 }} targetKey="assessment:summary" targetLabel="Summary" /></dt>
      </dl>,
    );
    const inLabel = screen.getByRole('button', { name: '3 contest points on R-002 · Treatment plan: 1 open, 2 answered' });
    expect(inLabel.closest('dt')).toHaveClass('micro-label');
    expect(inLabel).toHaveClass(...face);
    const inEditorTerm = screen.getByRole('button', { name: '1 contest point on Summary: 1 open, 0 answered' });
    expect(inEditorTerm.closest('dt')).toHaveClass('uppercase');
    expect(inEditorTerm).toHaveClass(...face);
  });

  it('places field, card roll-up and control markers on the participant page, the card summary showing the roll-up', async () => {
    const facts = {
      counts: { open: 2, answered: 1, closed: 0 },
      byTarget: [{ key: 'risk:risk-2:treatmentPlan', open: 1, answered: 0, closed: 0 }, { key: 'control:ci-1', open: 1, answered: 1, closed: 0 }],
      byRisk: [{ riskId: 'risk-2', open: 2, answered: 1, closed: 0 }],
    };
    renderPage({ detail: awaitingDetail({ contestPoints: facts }), risks: [r002({ recommendation: null })], controls: { 'risk-2': [paymentSigning] } });
    expect(await screen.findByRole('button', { name: '1 contest point on R-002 · Treatment plan: 1 open, 0 answered' })).toHaveTextContent('1 open');
    /* U-03 (§2 anatomy): the page's field marker inside its .micro-label term keeps the caption face. */
    const fieldMarker = screen.getByRole('button', { name: '1 contest point on R-002 · Treatment plan: 1 open, 0 answered' });
    expect(fieldMarker.closest('dt')).toHaveClass('micro-label');
    expect(fieldMarker).toHaveClass('font-sans', 'normal-case', 'tracking-normal');
    const rollUp = screen.getByRole('button', { name: '3 contest points on R-002: 2 open, 1 answered' });
    expect(rollUp).toHaveTextContent('2 open · 1 answered');
    expect(screen.getByRole('heading', { level: 3, name: 'R-002' }).parentElement?.parentElement).toContainElement(rollUp);
    expect(screen.getByRole('button', { name: '2 contest points on R-002 · Payment file signing: 1 open, 1 answered' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /contest points? on R-002 · Risk statement/ })).not.toBeInTheDocument();
    /* Ruling 32: the card's roll-up opens the panel on that risk, its fields and its controls. */
    await userEvent.click(rollUp);
    expect(mocks.replace).toHaveBeenLastCalledWith('/app/assessments/a1?points=all&targetRisk=risk-2#contest-points', { scroll: false });
  });

  it('opens a risk’s one point from its roll-up and lands on the panel for several, with the risk’s chip and Clear', async () => {
    const one = { ...emptyList, points: [summary({ number: 1 })], counts: { open: 1, answered: 0, closed: 0 } };
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail({ number: 1 }) });
    mocks.searchParams = new URLSearchParams('targetRisk=risk-2');
    const riskNumbers = { 'risk-2': 'R-002' };
    const { rerender } = render(<ContestPointsPanel actor="participant" assessmentId="a1" canRaise={false} initial={emptyList} riskNumbers={riskNumbers} roundNumbers={[1]} />);
    expect(screen.getByText('Target: R-002, its fields and controls')).toBeInTheDocument();
    act(() => { window.dispatchEvent(new CustomEvent('csrm:contest-marker', { detail: { targetKey: null, targetRisk: 'risk-2' } })); });
    rerender(<ContestPointsPanel actor="participant" assessmentId="a1" canRaise={false} initial={one} riskNumbers={riskNumbers} roundNumbers={[1]} />);
    expect(await screen.findByRole('dialog', { name: 'Contest point 1' })).toBeInTheDocument();
    cleanup();
    const several = { ...emptyList, points: [summary({ number: 1 }), summary({ number: 2, target: { ...summary().target, kind: 'control-implementation', field: null, key: 'control:ci-1', label: 'R-002 · Payment file signing', controlImplementationId: 'ci-1', controlName: 'Payment file signing' } })], counts: { open: 2, answered: 0, closed: 0 } };
    window.history.replaceState(null, '', window.location.pathname);
    const again = render(<ContestPointsPanel actor="participant" assessmentId="a1" canRaise={false} initial={emptyList} riskNumbers={riskNumbers} roundNumbers={[1]} />);
    act(() => { window.dispatchEvent(new CustomEvent('csrm:contest-marker', { detail: { targetKey: null, targetRisk: 'risk-2' } })); });
    again.rerender(<ContestPointsPanel actor="participant" assessmentId="a1" canRaise={false} initial={several} riskNumbers={riskNumbers} roundNumbers={[1]} />);
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Contest points' })).toHaveFocus());
    expect(screen.queryByRole('dialog', { name: /Contest point/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(mocks.replace).toHaveBeenLastCalledWith('/app/assessments/a1?points=all#contest-points', { scroll: false });
  });

  it('names the risk in the participant page’s chip from the page’s own risks', async () => {
    mocks.searchParams = new URLSearchParams('targetRisk=risk-2');
    renderPage();
    expect(await screen.findByText('Target: R-002, its fields and controls')).toBeInTheDocument();
  });

  it('reads the analyst’s points on that risk with the served riskId, and shows no chip for a risk the page does not show', async () => {
    mocks.loadContestPointsAction.mockResolvedValue({ ok: true, data: emptyList });
    /* WC-03: the roll-up writes every status with the risk, so the analyst's Open default never hides what it counts. */
    mocks.searchParams = new URLSearchParams('points=all&targetRisk=risk-2');
    const view = render(<ContestPointsPanel actor="analyst" assessmentId="a1" canRaise={null} riskNumbers={{ 'risk-2': 'R-002' }} roundNumbers={[1]} />);
    expect(mocks.loadContestPointsAction).toHaveBeenCalledWith({ assessmentId: 'a1', filter: { points: 'all', riskId: 'risk-2' } });
    expect(screen.getByText('Target: R-002, its fields and controls')).toBeInTheDocument();
    view.unmount();
    mocks.loadContestPointsAction.mockClear();
    render(<ContestPointsPanel actor="analyst" assessmentId="a1" canRaise={null} riskNumbers={{ 'risk-1': 'R-001' }} roundNumbers={[1]} />);
    expect(mocks.loadContestPointsAction).toHaveBeenCalledWith({ assessmentId: 'a1', filter: { points: 'all' } });
    expect(screen.queryByText(/its fields and controls/)).not.toBeInTheDocument();
  });

  /* WC-03: an analyst's marker on an answered point opens that point, not the Open list's empty state. */
  it('opens an analyst’s answered point from its marker, the marker writing every status with its target', async () => {
    const user = userEvent.setup();
    const answered = { ...emptyList, points: [summary({ number: 1, status: 'answered', latestAnswer: { outcome: 'kept', byName: 'Bob Doe', at: '2026-11-12T05:00:00.000Z' } })], counts: { open: 0, answered: 1, closed: 0 } };
    mocks.loadContestPointsAction.mockResolvedValue({ ok: true, data: answered });
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail({ number: 1, status: 'answered' }) });
    const panel = (key: number) => <ContestPointsPanel actor="analyst" assessmentId="a1" canRaise={null} key={key} roundNumbers={[1]} targetLabels={{ 'risk:risk-2:treatmentPlan': 'R-002 · Treatment plan' }} />;
    const view = render(<><ContestMarker counts={{ open: 0, answered: 1, closed: 0 }} targetKey="risk:risk-2:treatmentPlan" targetLabel="R-002 · Treatment plan" />{panel(1)}</>);
    await user.click(screen.getByRole('button', { name: '1 contest point on R-002 · Treatment plan: 0 open, 1 answered' }));
    expect(mocks.replace).toHaveBeenCalledWith('/app/assessments/a1?points=all&target=risk%3Arisk-2%3AtreatmentPlan#contest-points', { scroll: false });
    const [written] = mocks.replace.mock.calls[0] as [string];
    mocks.searchParams = new URLSearchParams(written.slice(written.indexOf('?') + 1, written.indexOf('#')));
    view.rerender(<><ContestMarker counts={{ open: 0, answered: 1, closed: 0 }} targetKey="risk:risk-2:treatmentPlan" targetLabel="R-002 · Treatment plan" />{panel(1)}</>);
    await waitFor(() => expect(mocks.loadContestPointsAction).toHaveBeenLastCalledWith({ assessmentId: 'a1', filter: { points: 'all', target: 'risk:risk-2:treatmentPlan' } }));
    expect(await screen.findByRole('dialog', { name: 'Contest point 1' })).toBeInTheDocument();
  });

  /* WC-04: the chip names the target as the reader saw it, from the page's served labels; an unknown key is no filter. */
  it('names a target’s chip from the page’s labels, never the raw key, and reads an unknown target as no filter', async () => {
    const user = userEvent.setup();
    mocks.loadContestPointsAction.mockResolvedValue({ ok: true, data: emptyList });
    mocks.searchParams = new URLSearchParams('points=all&target=risk:risk-2:treatmentPlan');
    const view = render(<ContestPointsPanel actor="analyst" assessmentId="a1" canRaise={null} roundNumbers={[1]} targetLabels={treatmentPlanLabels} />);
    expect(screen.getByText(wholeText('Target: R-002 · Treatment plan'))).toBeInTheDocument();
    expect(screen.queryByText(/risk:risk-2/)).not.toBeInTheDocument();
    expect(mocks.loadContestPointsAction).toHaveBeenCalledWith({ assessmentId: 'a1', filter: { points: 'all', target: 'risk:risk-2:treatmentPlan' } });
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(mocks.replace).toHaveBeenLastCalledWith('/app/assessments/a1?points=all#contest-points', { scroll: false });
    view.unmount();
    mocks.loadContestPointsAction.mockClear();
    mocks.searchParams = new URLSearchParams('points=all&target=risk:risk-9:treatmentPlan');
    render(<ContestPointsPanel actor="analyst" assessmentId="a1" canRaise={null} roundNumbers={[1]} targetLabels={treatmentPlanLabels} />);
    expect(mocks.loadContestPointsAction).toHaveBeenCalledWith({ assessmentId: 'a1', filter: { points: 'all' } });
    expect(screen.queryByText(/^Target:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/risk:risk-9/)).not.toBeInTheDocument();
  });

  it('names the participant page’s field, control and assessment chips from its served vocabulary, risks and controls', async () => {
    for (const [target, chip] of [
      ['risk:risk-2:treatmentPlan', 'Target: R-002 · Treatment plan'],
      ['control:ci-1', 'Target: R-002 · Payment file signing'],
      ['assessment:summary', 'Target: Assessment details · Summary'],
    ] as const) {
      mocks.searchParams = new URLSearchParams({ target });
      const view = renderPage({ controls: { 'risk-2': [paymentSigning] } });
      expect(await screen.findByText(wholeText(chip))).toBeInTheDocument();
      expect(screen.queryByText(new RegExp(`Target: ${target}`))).not.toBeInTheDocument();
      view.unmount();
    }
  });

  it('opens the one point a marker’s target has, and lands on the panel for several', async () => {
    const one = { ...emptyList, points: [summary({ number: 1 })], counts: { open: 1, answered: 0, closed: 0 } };
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail({ number: 1 }) });
    mocks.searchParams = new URLSearchParams('target=risk:risk-2:treatmentPlan');
    const { rerender } = render(<ContestPointsPanel actor="participant" assessmentId="a1" canRaise={false} targetLabels={treatmentPlanLabels} initial={emptyList} roundNumbers={[1]} />);
    act(() => { window.dispatchEvent(new CustomEvent('csrm:contest-marker', { detail: { targetKey: 'risk:risk-2:treatmentPlan' } })); });
    rerender(<ContestPointsPanel actor="participant" assessmentId="a1" canRaise={false} targetLabels={treatmentPlanLabels} initial={one} roundNumbers={[1]} />);
    expect(await screen.findByRole('dialog', { name: 'Contest point 1' })).toBeInTheDocument();
    cleanup();
    const several = { ...emptyList, points: [summary({ number: 1 }), summary({ number: 2 })], counts: { open: 2, answered: 0, closed: 0 } };
    /* The first sheet wrote #point-1; the panel would land on it again. */
    window.history.replaceState(null, '', window.location.pathname);
    const again = render(<ContestPointsPanel actor="participant" assessmentId="a1" canRaise={false} targetLabels={treatmentPlanLabels} initial={emptyList} roundNumbers={[1]} />);
    act(() => { window.dispatchEvent(new CustomEvent('csrm:contest-marker', { detail: { targetKey: 'risk:risk-2:treatmentPlan' } })); });
    again.rerender(<ContestPointsPanel actor="participant" assessmentId="a1" canRaise={false} targetLabels={treatmentPlanLabels} initial={several} roundNumbers={[1]} />);
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Contest points' })).toHaveFocus());
    expect(screen.queryByRole('dialog', { name: /Contest point/ })).not.toBeInTheDocument();
  });
});

export { riley };
