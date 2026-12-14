import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const acceptanceActions = vi.hoisted(() => ({
  readAcceptanceRoundsAction: vi.fn(),
  recallAcceptanceRoundAction: vi.fn(),
  setExecutiveApproversAction: vi.fn(),
  recordRiskDecisionsAction: vi.fn(),
}));
const successToast = vi.hoisted(() => vi.fn());
const routerRefresh = vi.hoisted(() => vi.fn());
vi.mock('./acceptance-actions', () => acceptanceActions);
/* The analyst's release and close, which the round panel's module also holds; never called by a participant. */
vi.mock('@/features/assessments/assessment-actions', () => ({ releaseAssessmentAction: vi.fn(), searchActiveUsersAction: vi.fn() }));
vi.mock('@/features/responses/response-actions', () => ({ saveMyResponseAction: vi.fn(), submitMyResponseAction: vi.fn(), readMyResponseAction: vi.fn() }));
vi.mock('@/components/ui/success-toast', () => ({ successToast }));
/* 17.2-11: the contest points panel's actions, which reach the server-only service. */
vi.mock('@/features/contest-points/contest-actions', () => ({ loadContestPointsAction: vi.fn(), loadContestPointAction: vi.fn(), replyToContestPointAction: vi.fn(), raiseContestPointAction: vi.fn(), withdrawContestPointAction: vi.fn(), sendBackAction: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/app/assessments/a1',
  useRouter: () => ({ push: vi.fn(), refresh: routerRefresh, replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

class TestResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', TestResizeObserver);
Element.prototype.scrollIntoView ??= () => {};

import type { ReleasedAssessmentDetailForActor } from '@/features/assessments/assessment-schema';
import { ReleasedAssessmentDetailView } from '@/features/assessments/released-assessment';
import { bob, criticalAuthority, decisionRow, highAuthority, jane, participantRisk, riley, sam, viewerAct, type ParticipantDecisionRisk } from '@/test/participant-decision-fixtures';

/*
 * Phase 17.1 (17.1-15; 17.1-UI-SPEC §6, §7; D-26 to D-38, D-47, D-63, D-65; X-44): Riley Chen, a risk owner, decides her
 * risks on the participant page while acceptance round 1 is open. Jane Doe is the Requestor; Bob Doe the Security
 * Analyst. Controls come only from the served acts; Strapi decides every act (T-17.1-54).
 */

const round1 = { number: 1, message: 'Please decide by Friday.', openedAt: '2026-11-12T01:00:00.000Z', openedByName: 'Bob Doe', closedAt: null, outcome: null, outcomeReason: null };

function awaitingDetail(participation: Partial<Record<string, unknown>> = {}, overrides: Partial<Record<string, unknown>> = {}): ReleasedAssessmentDetailForActor {
  return {
    actor: 'participant',
    aiAssisted: true,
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
      ownRiskIds: ['risk-1'],
      requestorName: 'Jane Doe',
      assignedAnalystName: 'Bob Doe',
      request: {
        requestNumber: 'RAR-2026-0042', title: 'Customer portal security assessment', description: null, assessmentType: null, division: null,
        businessUnit: null, businessCriticality: null, informationSystems: [], informationAssets: [],
      },
      responseRound: null,
      acceptanceRound: round1,
      review: { reviewed: true, peerApproved: false },
      viewerPendingActCount: 1,
      ...participation,
    },
    ...overrides,
  } as unknown as ReleasedAssessmentDetailForActor;
}

const searchOwners = vi.fn(async ({ search }: { search: string }) => ({
  ok: true as const,
  data: [jane, riley, bob].filter((person) => person.displayName.toLowerCase().includes(search.toLowerCase())),
}));

function renderPage(risks: readonly ParticipantDecisionRisk[], detail = awaitingDetail()) {
  return render(<ReleasedAssessmentDetailView assessment={detail} decisions={{ assessmentId: 'a1', ownerKey: 'owner-1', searchOwners }} risks={risks} state="populated" />);
}

beforeEach(() => {
  window.sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  for (const mock of Object.values(acceptanceActions)) mock.mockReset();
  successToast.mockReset();
  routerRefresh.mockReset();
});

describe('a risk owner accepts their Moderate risk and records it (Task 1; §7.1, §7.2)', () => {
  it('opens the decision area with the authority line, the recommendation and Accept pre-set', async () => {
    renderPage([participantRisk()]);
    const area = await screen.findByRole('region', { name: 'Your decision' });
    expect(within(area).getByText('You decide this Moderate risk as its risk owner. Review within 12 months.')).toBeInTheDocument();
    expect(within(area).getByText('The Security Analyst recommends accepting this risk.')).toBeInTheDocument();
    expect(within(area).getByText('“Within appetite while the portal is a pilot.”')).toBeInTheDocument();
    expect(within(area).getByRole('radio', { name: 'Accept' })).toBeChecked();
    expect(within(area).getByRole('radio', { name: 'Treat' })).not.toBeChecked();
    expect(within(area).getByRole('textbox', { name: /Why you accept this risk/ })).toBeRequired();
  });

  it('checks the rationale on Prepare decision, then collapses to Ready to record with Change and shows the record bar', async () => {
    const user = userEvent.setup();
    renderPage([participantRisk()]);
    const area = await screen.findByRole('region', { name: 'Your decision' });
    await user.click(within(area).getByRole('button', { name: 'Prepare decision on RSK-0042' }));
    expect(within(area).getByText('Write why you accept this risk.')).toBeInTheDocument();
    expect(screen.queryByText('1 decision ready to record')).not.toBeInTheDocument();
    await user.type(within(area).getByRole('textbox', { name: /Why you accept this risk/ }), 'Within appetite for the pilot.');
    await user.click(within(area).getByRole('button', { name: 'Prepare decision on RSK-0042' }));
    expect(within(area).getByText('Ready to record: Accept')).toBeInTheDocument();
    /* UI review Top fix 2 (Accessibility contract 2.4.6; WCAG 2.5.3): the repeated control names its risk; its visible word stays. */
    const change = within(area).getByRole('button', { name: 'Change on RSK-0042' });
    expect(change).toHaveTextContent(/^Change$/);
    expect(within(area).queryByRole('button', { name: 'Change' })).not.toBeInTheDocument();
    expect(await screen.findByText('1 decision ready to record')).toBeInTheDocument();
  });

  /*
   * UI review Top fixes 3 and 4 (17.1-UI-SPEC Color and Motion; design direction §3.1, §3.11, §3.12): the record bar sits on
   * the surface token with the one floating-layer shadow, and slides in at --duration-slow on the expo curve, by token.
   */
  it('draws the record bar with the surface, overlay-shadow and motion tokens, no raw values', async () => {
    const user = userEvent.setup();
    renderPage([participantRisk()]);
    const area = await screen.findByRole('region', { name: 'Your decision' });
    await user.type(within(area).getByRole('textbox', { name: /Why you accept this risk/ }), 'Within appetite for the pilot.');
    await user.click(within(area).getByRole('button', { name: 'Prepare decision on RSK-0042' }));
    await screen.findByText('1 decision ready to record');
    const bar = document.querySelector<HTMLElement>('[data-record-bar]');
    expect(bar).not.toBeNull();
    const classes = [...bar!.classList];
    for (const name of ['bg-surface', 'shadow-overlay', 'motion-safe:duration-(--duration-slow)', 'motion-safe:ease-out-expo']) expect(classes, name).toContain(name);
    expect(classes.filter((name) => /^(bg-card|shadow-(sm|md|lg|xl|2xl))$/.test(name) || /\[[^\]]*(ms|cubic-bezier)/.test(name))).toEqual([]);
  });

  /*
   * Code review WD-02 (17.1-UI-SPEC §12 V4; D-34): a round that ends before the decider records tells them their prepared
   * decisions are kept for when they're asked again, so the next round shows what they typed, open to check and prepare
   * again (the risk may have changed), never the recommendation's pre-fill.
   */
  it('keeps the values prepared in round 1 for round 2, open to prepare again', async () => {
    const user = userEvent.setup();
    const view = renderPage([participantRisk()]);
    const area = await screen.findByRole('region', { name: 'Your decision' });
    await user.type(within(area).getByRole('textbox', { name: /Why you accept this risk/ }), 'Kept from round one.');
    await user.click(within(area).getByRole('button', { name: 'Prepare decision on RSK-0042' }));
    expect(await screen.findByText('1 decision ready to record')).toBeInTheDocument();
    view.unmount();

    renderPage([participantRisk()], awaitingDetail({ acceptanceRound: { ...round1, number: 2 } }));
    const next = await screen.findByRole('region', { name: 'Your decision' });
    expect(within(next).getByRole('textbox', { name: /Why you accept this risk/ })).toHaveValue('Kept from round one.');
    expect(within(next).getByRole('button', { name: 'Prepare decision on RSK-0042' })).toBeInTheDocument();
    expect(screen.queryByText('1 decision ready to record')).not.toBeInTheDocument();
  });

  it('records the prepared decision through one confirmation and one dispatch with the served round number', async () => {
    const user = userEvent.setup();
    acceptanceActions.recordRiskDecisionsAction.mockResolvedValueOnce({ ok: true, data: { applied: [{ riskId: 'risk-1', decisionId: 'd-9', act: 'decide', revision: 1, acceptanceState: 'decided' }], unchanged: [] } });
    renderPage([participantRisk()]);
    const area = await screen.findByRole('region', { name: 'Your decision' });
    await user.type(within(area).getByRole('textbox', { name: /Why you accept this risk/ }), 'Within appetite for the pilot.');
    await user.click(within(area).getByRole('button', { name: 'Prepare decision on RSK-0042' }));
    await user.click(await screen.findByRole('button', { name: 'Record decisions' }));
    const dialog = await screen.findByRole('dialog', { name: 'Record 1 decision on ASM-0042?' });
    expect(within(dialog).getByText('RSK-0042 · Accept')).toBeInTheDocument();
    expect(within(dialog).getByText('Authority: Risk owner')).toBeInTheDocument();
    expect(within(dialog).getByText('Review by 14 November 2027')).toBeInTheDocument();
    expect(within(dialog).getByText('Retained without further treatment.')).toBeInTheDocument();
    expect(acceptanceActions.recordRiskDecisionsAction).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Record 1 decision' }));
    await waitFor(() => expect(successToast).toHaveBeenCalledWith('1 decision recorded.'));
    expect(acceptanceActions.recordRiskDecisionsAction).toHaveBeenCalledTimes(1);
    expect(acceptanceActions.recordRiskDecisionsAction).toHaveBeenCalledWith(expect.objectContaining({
      assessmentId: 'a1',
      roundNumber: 1,
      items: [{ riskId: 'risk-1', roundNumber: 1, act: 'decide', choice: 'Accept', rationale: 'Within appetite for the pilot.' }],
    }));
    expect(routerRefresh).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByText('1 decision ready to record')).not.toBeInTheDocument());
    await act(async () => {});
  });

  it('renders the risk as decided once the page reads it again', async () => {
    const decided = participantRisk({
      acceptanceState: 'decided',
      viewerActs: [],
      decisions: [{
        id: 'd-9', riskId: 'risk-1', riskNumber: 'RSK-0042', roundNumber: 1, act: 'decide', part: 'risk-owner', actor: riley, choice: 'Accept', rationale: 'Within appetite.',
        comment: null, treatmentPlan: null, treatmentOwner: null, treatmentResolveDate: null, reviewDate: '2027-11-14', authority: 'risk-owner', residualRating: 'Moderate',
        revision: 1, supersedesId: null, approvesId: null, voidsIds: [], voidCause: null, voidRoundNumber: null, recordedAt: '2026-11-14T01:00:00.000Z',
      }],
    });
    renderPage([decided]);
    const group = await screen.findByRole('region', { name: 'Decision' });
    expect(within(group).getByText('Decided')).toBeInTheDocument();
    expect(within(group).getByText('Accept')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Your decision' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Record decisions' })).not.toBeInTheDocument();
  });
});

/* The phone layout: below 768px (use-response-layout.ts, response-dialog.tsx read these queries). */
function asPhone() {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width'), media: query, addEventListener: () => {}, removeEventListener: () => {} }));
}

const lowWithPlannedControl = () => participantRisk({
  documentId: 'risk-2',
  riskNumber: 'RSK-0043',
  residualRating: 'Low',
  recommendation: { treatmentAction: 'Treat', advice: null, suggestedTreatmentOwner: null, suggestedResolveDate: null },
  viewerActs: [viewerAct({ acceptAvailable: false, plannedControlLabel: 'CTL-0007 File signing' })],
});

describe('Treat with a plan, a treatment owner and a resolve date (Task 2; §7.1, §7.2; D-27, D-28, D-34; G-16)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.stubGlobal('ResizeObserver', TestResizeObserver);
  });

  it('withholds Accept on a risk with a planned control, and says why', async () => {
    renderPage([lowWithPlannedControl()]);
    const area = await screen.findByRole('region', { name: 'Your decision' });
    expect(within(area).queryByRole('radio', { name: 'Accept' })).not.toBeInTheDocument();
    expect(within(area).getByText('Accept isn’t available: CTL-0007 File signing is planned for this risk and counts in its residual rating, so it must be carried out. Treat it.')).toBeInTheDocument();
    expect(within(area).getByRole('textbox', { name: /Treatment plan/ })).toBeRequired();
  });

  it('asks for a plan, a treatment owner found by two letters and a resolve date, with no due marker', async () => {
    const user = userEvent.setup();
    renderPage([lowWithPlannedControl()]);
    const area = await screen.findByRole('region', { name: 'Your decision' });
    expect(within(area).getByText('What will be done to reduce this risk.')).toBeInTheDocument();
    expect(within(area).getByText('Selected treatment owner: Riley Chen')).toBeInTheDocument();
    expect(within(area).getByText('A date after today, within five years.')).toBeInTheDocument();
    expect(within(area).getByRole('textbox', { name: 'Rationale (optional)' })).not.toBeRequired();
    await user.click(within(area).getByRole('button', { name: 'Prepare decision on RSK-0043' }));
    expect(within(area).getByText('Write the treatment plan.')).toBeInTheDocument();
    expect(within(area).getByText('Choose a resolve date after today.')).toBeInTheDocument();
    const owner = within(area).getByRole('combobox', { name: 'Treatment owner' });
    await user.type(owner, 'J');
    expect(await screen.findByText('Type at least 2 letters of a name.')).toBeInTheDocument();
    await user.type(owner, 'a');
    await user.click(await screen.findByRole('option', { name: /Jane Doe/ }));
    expect(within(area).getByText('Selected treatment owner: Jane Doe')).toBeInTheDocument();
    const resolve = within(area).getByLabelText(/Resolve by/);
    await user.type(resolve, '2040-01-01');
    await user.tab();
    expect(within(area).getByText('Choose a resolve date within five years.')).toBeInTheDocument();
    expect(screen.queryByText(/overdue|due soon/i)).not.toBeInTheDocument();
  });

  it('records an Accept and a Treat in one confirmation', async () => {
    const user = userEvent.setup();
    renderPage([participantRisk(), lowWithPlannedControl()]);
    const [first, second] = await screen.findAllByRole('region', { name: 'Your decision' });
    await user.type(within(first!).getByRole('textbox', { name: /Why you accept this risk/ }), 'Within appetite.');
    await user.click(within(first!).getByRole('button', { name: 'Prepare decision on RSK-0042' }));
    await user.type(within(second!).getByRole('textbox', { name: /Treatment plan/ }), 'Sign every release artefact.');
    await user.type(within(second!).getByLabelText(/Resolve by/), '2027-06-30');
    await user.click(within(second!).getByRole('button', { name: 'Prepare decision on RSK-0043' }));
    expect(within(second!).getByText('Ready to record: Treat · Resolve by 30 June 2027 · Treatment owner Riley Chen')).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Record decisions' }));
    const dialog = await screen.findByRole('dialog', { name: 'Record 2 decisions on ASM-0042?' });
    expect(within(dialog).getByText('RSK-0043 · Treat')).toBeInTheDocument();
    expect(within(dialog).getByText('Resolve by 30 June 2027 · Treatment owner Riley Chen')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Record 2 decisions' })).toBeInTheDocument();
  });

  it('keeps prepared and unprepared input across a reload, and resets to the recommendation with Undo', async () => {
    const user = userEvent.setup();
    const view = renderPage([participantRisk()]);
    let area = await screen.findByRole('region', { name: 'Your decision' });
    await user.type(within(area).getByRole('textbox', { name: /Why you accept this risk/ }), 'Kept for later.');
    view.unmount();
    renderPage([participantRisk()]);
    area = await screen.findByRole('region', { name: 'Your decision' });
    expect(within(area).getByRole('textbox', { name: /Why you accept this risk/ })).toHaveValue('Kept for later.');
    const reset = within(area).getByRole('button', { name: 'Reset to recommendation on RSK-0042' });
    expect(reset).toHaveTextContent(/^Reset to recommendation$/);
    await user.click(reset);
    expect(within(area).getByRole('textbox', { name: /Why you accept this risk/ })).toHaveValue('');
    expect(successToast).toHaveBeenCalledWith('Decision on RSK-0042 reset.', expect.objectContaining({ action: expect.anything() }));
  });

  it('below 768px, summarises the area and decides in a full-screen sheet with Close and Done', async () => {
    asPhone();
    const user = userEvent.setup();
    renderPage([participantRisk()]);
    const area = await screen.findByRole('region', { name: 'Your decision' });
    expect(within(area).getByText('Your decision: Awaiting your decision')).toBeInTheDocument();
    await user.click(within(area).getByRole('button', { name: 'Decide RSK-0042' }));
    const sheet = await screen.findByRole('dialog', { name: 'Decide RSK-0042' });
    expect(within(sheet).getByRole('button', { name: 'Close' })).toBeInTheDocument();
    await user.type(within(sheet).getByRole('textbox', { name: /Why you accept this risk/ }), 'Within appetite.');
    await user.click(within(sheet).getByRole('button', { name: 'Prepare decision on RSK-0042' }));
    await user.click(within(sheet).getByRole('button', { name: 'Done' }));
    expect(await screen.findByText('Your decision: Ready to record')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Record decisions' }).className).toContain('w-full');
  });

  it('lists twenty prepared decisions in a confirmation that scrolls and keeps Record 20 decisions reachable', async () => {
    const user = userEvent.setup();
    const risks = Array.from({ length: 20 }, (_, index) => participantRisk({ documentId: `risk-${index + 1}`, riskNumber: `RSK-${String(index + 100)}` }));
    const kept = Object.fromEntries(risks.map((risk) => [risk.documentId, { prepared: true, round: 1, values: { choice: 'Accept', rationale: 'Within appetite.', treatmentPlan: '', treatmentOwner: riley, treatmentResolveDate: '', approve: false, comment: '' } }]));
    window.sessionStorage.setItem('csrm-draft:prepared-risk-decisions:owner-1:a1', JSON.stringify(kept));
    renderPage(risks);
    expect(await screen.findByText('20 decisions ready to record')).toBeInTheDocument();
    await user.keyboard('{Control>}{Enter}{/Control}');
    await user.click(screen.getByRole('button', { name: 'Record decisions' }));
    const dialog = await screen.findByRole('dialog', { name: 'Record 20 decisions on ASM-0042?' });
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(20);
    expect(within(dialog).getByRole('list').className).toContain('overflow-y-auto');
    const record = within(dialog).getByRole('button', { name: 'Record 20 decisions' });
    record.focus();
    expect(record).toHaveFocus();
  });
});

const ownerDecided = decisionRow({ id: 'd-1', authority: 'risk-owner-with-executive-approval', residualRating: 'High', reviewDate: null, rationale: 'Treatment isn’t practicable this year.' });
const highRisk = (overrides: Partial<ParticipantDecisionRisk> = {}) => participantRisk({ residualRating: 'High', authority: highAuthority, executiveApprover: sam, ...overrides });
const criticalRisk = (overrides: Partial<ParticipantDecisionRisk> = {}) => participantRisk({ residualRating: 'Critical', authority: criticalAuthority, executiveApprover: sam, ...overrides });
const proposal = decisionRow({ id: 'p-1', act: 'propose', authority: 'executive-exception', residualRating: 'Critical', choice: 'Treat', rationale: null, treatmentPlan: 'Replace the legacy gateway.', treatmentOwner: jane, treatmentResolveDate: '2027-09-30', reviewDate: null });

describe('High approval, Critical proposal and exception, revisions and voids (Task 3; §7.1, §7.3, §7.6; D-29, D-30, D-35, D-38)', () => {
  it('tells the owner of a High risk who approves their decision next', async () => {
    renderPage([highRisk({ viewerActs: [viewerAct({ previewReviewDate: null })] })]);
    const area = await screen.findByRole('region', { name: 'Your decision' });
    expect(within(area).getByText('You decide this High risk. Then Sam Reyes, the executive approver, approves your decision. Review within 6 months.')).toBeInTheDocument();
    expect(within(area).getByRole('textbox', { name: /Why treatment isn’t practicable/ })).toBeRequired();
  });

  it('asks the High approver to wait until the owner decides, with no checkbox', async () => {
    renderPage([highRisk({ acceptanceState: 'awaiting-owner', viewerActs: [viewerAct({ act: 'approve', part: 'executive-approver', allowed: false, pending: false, because: 'owner-has-not-decided', previewReviewDate: null })] })], awaitingDetail({ parts: ['executive-approver'], ownRiskIds: [] }));
    expect(await screen.findByText('Riley Chen hasn’t decided yet. You’ll be asked to approve once they do.')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Record decisions' })).not.toBeInTheDocument();
  });

  it('lets the High approver approve the owner’s decision with a checkbox and an optional comment', async () => {
    const user = userEvent.setup();
    acceptanceActions.recordRiskDecisionsAction.mockResolvedValueOnce({ ok: true, data: { applied: [], unchanged: [] } });
    renderPage([highRisk({ acceptanceState: 'awaiting-executive', decisions: [ownerDecided], viewerActs: [viewerAct({ act: 'approve', part: 'executive-approver', approvesDecisionId: 'd-1', previewReviewDate: '2027-05-14' })] })], awaitingDetail({ parts: ['executive-approver'], ownRiskIds: [] }));
    const area = await screen.findByRole('region', { name: 'Your decision' });
    expect(within(area).getByText('Riley Chen decided this High risk. As executive approver, you approve their decision.')).toBeInTheDocument();
    expect(within(area).queryByRole('radio')).not.toBeInTheDocument();
    await user.type(within(area).getByRole('textbox', { name: 'Comment (optional)' }), 'Agreed for this year.');
    await user.click(within(area).getByRole('checkbox', { name: 'Approve Riley Chen’s decision' }));
    await user.click(await screen.findByRole('button', { name: 'Record decisions' }));
    const dialog = await screen.findByRole('dialog', { name: 'Record 1 decision on ASM-0042?' });
    expect(within(dialog).getByText('RSK-0042 · Approve Riley Chen’s decision')).toBeInTheDocument();
    expect(within(dialog).getByText('Review by 14 May 2027')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Record 1 decision' }));
    await waitFor(() => expect(acceptanceActions.recordRiskDecisionsAction).toHaveBeenCalledTimes(1));
    expect(acceptanceActions.recordRiskDecisionsAction.mock.calls[0]![0].items).toEqual([{ riskId: 'risk-1', roundNumber: 1, act: 'approve', approvesDecisionId: 'd-1', comment: 'Agreed for this year.' }]);
  });

  it('lets the Critical owner prepare a proposal', async () => {
    renderPage([criticalRisk({ viewerActs: [viewerAct({ act: 'propose', previewReviewDate: null })] })]);
    const area = await screen.findByRole('region', { name: 'Your decision' });
    expect(within(area).getByText('You propose a decision on this Critical risk. Sam Reyes, the executive approver, then decides it as a time-limited exception, reviewed within 3 months.')).toBeInTheDocument();
    expect(within(area).getByText('Proposal')).toBeInTheDocument();
    expect(within(area).getByRole('button', { name: 'Prepare proposal on RSK-0042' })).toBeInTheDocument();
  });

  it('lets the Critical approver decide as a time-limited exception, pre-filled from the proposal, with a required rationale', async () => {
    const user = userEvent.setup();
    renderPage([criticalRisk({ acceptanceState: 'awaiting-executive', decisions: [proposal], viewerActs: [viewerAct({ part: 'executive-approver', previewReviewDate: '2027-02-14' })] })], awaitingDetail({ parts: ['executive-approver'], ownRiskIds: [] }));
    const area = await screen.findByRole('region', { name: 'Your decision' });
    expect(within(area).getByText('You decide this Critical risk as executive approver. It’s recorded as a time-limited exception, reviewed within 3 months.')).toBeInTheDocument();
    expect(within(area).getByRole('radio', { name: 'Treat' })).toBeChecked();
    expect(within(area).getByRole('textbox', { name: /Treatment plan/ })).toHaveValue('Replace the legacy gateway.');
    expect(within(area).getByText('Selected treatment owner: Jane Doe')).toBeInTheDocument();
    const rationale = within(area).getByRole('textbox', { name: /Why the organisation runs this risk as an exception/ });
    expect(rationale).toBeRequired();
    await user.click(within(area).getByRole('button', { name: 'Prepare exception decision on RSK-0042' }));
    expect(within(area).getByText('Write why the organisation runs this risk as an exception.')).toBeInTheDocument();
    expect(within(area).queryByText('Write why you accept this risk.')).not.toBeInTheDocument();
    await user.type(rationale, 'The gateway is retired next year.');
    await user.click(within(area).getByRole('button', { name: 'Prepare exception decision on RSK-0042' }));
    await user.click(await screen.findByRole('button', { name: 'Record decisions' }));
    const dialog = await screen.findByRole('dialog', { name: 'Record 1 decision on ASM-0042?' });
    expect(within(dialog).getByText('Recorded as a time-limited exception, reviewed by 14 February 2027.')).toBeInTheDocument();
  });

  /*
   * Code review WL-02 (17.1-UI-SPEC §1, D-53): the awaiting-executive state keeps its Stamp for the approver it waits on,
   * who reads `Awaiting your decision` on a Critical risk; the risk owner's decision keeps CircleDot.
   */
  it('shows the Critical approver Awaiting your decision under the executive stage’s Stamp, and the owner under CircleDot', async () => {
    const view = renderPage([criticalRisk({ acceptanceState: 'awaiting-executive', decisions: [proposal], viewerActs: [viewerAct({ part: 'executive-approver', previewReviewDate: '2027-02-14' })] })], awaitingDetail({ parts: ['executive-approver'], ownRiskIds: [] }));
    await screen.findByRole('region', { name: 'Your decision' });
    const approverBadges = screen.getAllByText('Awaiting your decision').map((label) => label.closest('[data-slot="badge"]') ?? label.parentElement!);
    expect(approverBadges.some((badge) => badge.querySelector('svg.lucide-stamp') !== null)).toBe(true);
    expect(approverBadges.some((badge) => badge.querySelector('svg.lucide-circle-dot') !== null)).toBe(false);
    view.unmount();
    renderPage([participantRisk()]);
    await screen.findByRole('region', { name: 'Your decision' });
    const ownerBadges = screen.getAllByText('Awaiting your decision').map((label) => label.closest('[data-slot="badge"]') ?? label.parentElement!);
    expect(ownerBadges.some((badge) => badge.querySelector('svg.lucide-circle-dot') !== null)).toBe(true);
  });

  /* 17.1-UI-SPEC amendment 7 (17.1-PLAN-CHECK ruling 34): on blur and on Prepare, for Accept and for Treat. */
  it.each(['Treat', 'Accept'] as const)('words the Critical approver’s exception rationale error for %s on blur and on Prepare', async (choice) => {
    const user = userEvent.setup();
    renderPage([criticalRisk({ acceptanceState: 'awaiting-executive', decisions: [proposal], viewerActs: [viewerAct({ part: 'executive-approver', previewReviewDate: '2027-02-14' })] })], awaitingDetail({ parts: ['executive-approver'], ownRiskIds: [] }));
    const area = await screen.findByRole('region', { name: 'Your decision' });
    if (choice === 'Accept') await user.click(within(area).getByRole('radio', { name: 'Accept' }));
    expect(within(area).getByRole('radio', { name: choice })).toBeChecked();
    const rationale = within(area).getByRole('textbox', { name: /Why the organisation runs this risk as an exception/ });
    await user.click(rationale);
    await user.tab();
    expect(within(area).getByText('Write why the organisation runs this risk as an exception.')).toBeInTheDocument();
    await user.click(within(area).getByRole('button', { name: 'Prepare exception decision on RSK-0042' }));
    expect(within(area).getByText('Write why the organisation runs this risk as an exception.')).toBeInTheDocument();
    expect(within(area).queryByText('Write why you accept this risk.')).not.toBeInTheDocument();
  });

  it('keeps §7.1’s rationale error on blur for a risk owner who accepts', async () => {
    const user = userEvent.setup();
    renderPage([participantRisk()]);
    const area = await screen.findByRole('region', { name: 'Your decision' });
    await user.click(within(area).getByRole('textbox', { name: /Why you accept this risk/ }));
    await user.tab();
    expect(within(area).getByText('Write why you accept this risk.')).toBeInTheDocument();
    expect(within(area).queryByText('Write why the organisation runs this risk as an exception.')).not.toBeInTheDocument();
  });

  it('closes the Critical owner’s proposal once the approver decided', async () => {
    renderPage([criticalRisk({ acceptanceState: 'decided', viewerActs: [viewerAct({ act: 'propose', allowed: false, pending: false, because: 'executive-has-decided', previewReviewDate: null })] })]);
    expect(await screen.findByText('Sam Reyes decided this risk as executive approver, so your proposal is closed for this round.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Prepare proposal( on .+)?$/ })).not.toBeInTheDocument();
  });

  it('revises a recorded decision through the same form and confirmation', async () => {
    const user = userEvent.setup();
    const standing = decisionRow({ id: 'd-1', authority: 'risk-owner-with-executive-approval', residualRating: 'High', rationale: 'Within appetite.' });
    const approval = decisionRow({ id: 'a-1', act: 'approve', part: 'executive-approver', actor: sam, choice: null, rationale: null, approvesId: 'd-1', authority: 'risk-owner-with-executive-approval' });
    renderPage([highRisk({ acceptanceState: 'decided', decisions: [standing, approval], viewerActs: [viewerAct({ pending: false, revisesDecisionId: 'd-1', previewReviewDate: null })] })]);
    const area = await screen.findByRole('region', { name: 'Your decision' });
    const revise = within(area).getByRole('button', { name: 'Revise decision on RSK-0042' });
    expect(revise).toHaveTextContent(/^Revise decision$/);
    await user.click(revise);
    expect(within(area).getByRole('textbox', { name: /Why treatment isn’t practicable/ })).toHaveValue('Within appetite.');
    await user.click(within(area).getByRole('button', { name: 'Prepare decision on RSK-0042' }));
    await user.click(await screen.findByRole('button', { name: 'Record decisions' }));
    const dialog = await screen.findByRole('dialog', { name: 'Record 1 decision on ASM-0042?' });
    expect(within(dialog).getByText(/Replaces your decision from/)).toBeInTheDocument();
    expect(within(dialog).getByText('Sam Reyes will be asked to approve again.')).toBeInTheDocument();
  });

  it('below 768px, offers Revise decision on {risk number} for a recorded decision', async () => {
    asPhone();
    const standing = decisionRow({ id: 'd-1' });
    renderPage([participantRisk({ acceptanceState: 'decided', decisions: [standing], viewerActs: [viewerAct({ pending: false, revisesDecisionId: 'd-1' })] })]);
    const area = await screen.findByRole('region', { name: 'Your decision' });
    expect(within(area).getByRole('button', { name: 'Revise decision on RSK-0042' })).toBeInTheDocument();
    vi.unstubAllGlobals();
    vi.stubGlobal('ResizeObserver', TestResizeObserver);
  });

  it('says a voided decision no longer stands and pre-fills from the recommendation', async () => {
    const voided = decisionRow({ id: 'd-1', roundNumber: 1, rationale: 'Old reason.' });
    const voidRow = decisionRow({ id: 'v-1', act: 'void', roundNumber: 2, choice: null, rationale: null, voidsIds: ['d-1'], voidCause: 'risk-changed', voidRoundNumber: 2, actor: null, part: null, authority: null });
    renderPage([participantRisk({ decisions: [voided, voidRow] })], awaitingDetail({ acceptanceRound: { ...round1, number: 2 } }));
    const area = await screen.findByRole('region', { name: 'Your decision' });
    expect(within(area).getByText('Your decision from round 1 no longer stands because this risk changed. Decide again.')).toBeInTheDocument();
    expect(within(area).getByRole('textbox', { name: /Why you accept this risk/ })).toHaveValue('');
    expect(screen.getByText('Voided')).toBeInTheDocument();
  });
});

/*
 * Verification gap (17.1-UI-SPEC Accessibility contract 2.4.6; WCAG 2.5.3): every risk's decision area is a region named
 * `Your decision`, so the per-risk Prepare action names its risk, `{visible label} on {risk number}`, and keeps its visible words.
 */
describe('the per-risk Prepare action names its risk (Accessibility contract 2.4.6)', () => {
  const bare = /^Prepare (decision|proposal|exception decision)$/;

  it('names Prepare decision on each risk number, so two risks’ actions differ', async () => {
    renderPage([participantRisk({ riskNumber: 'RSK-0107' }), lowWithPlannedControl()]);
    const [first, second] = await screen.findAllByRole('region', { name: 'Your decision' });
    const prepare = within(first!).getByRole('button', { name: 'Prepare decision on RSK-0107' });
    expect(prepare).toHaveTextContent(/^Prepare decision$/);
    expect(within(second!).getByRole('button', { name: 'Prepare decision on RSK-0043' })).toHaveTextContent(/^Prepare decision$/);
    expect(screen.queryByRole('button', { name: bare })).not.toBeInTheDocument();
  });

  it('names Prepare proposal on the Critical owner’s risk number', async () => {
    renderPage([criticalRisk({ riskNumber: 'RSK-0108', viewerActs: [viewerAct({ act: 'propose', previewReviewDate: null })] })]);
    const area = await screen.findByRole('region', { name: 'Your decision' });
    expect(within(area).getByRole('button', { name: 'Prepare proposal on RSK-0108' })).toHaveTextContent(/^Prepare proposal$/);
    expect(screen.queryByRole('button', { name: bare })).not.toBeInTheDocument();
  });

  it('names Prepare exception decision on the Critical approver’s risk number', async () => {
    renderPage([criticalRisk({ riskNumber: 'RSK-0109', acceptanceState: 'awaiting-executive', decisions: [proposal], viewerActs: [viewerAct({ part: 'executive-approver', previewReviewDate: '2027-02-14' })] })], awaitingDetail({ parts: ['executive-approver'], ownRiskIds: [] }));
    const area = await screen.findByRole('region', { name: 'Your decision' });
    expect(within(area).getByRole('button', { name: 'Prepare exception decision on RSK-0109' })).toHaveTextContent(/^Prepare exception decision$/);
    expect(screen.queryByRole('button', { name: bare })).not.toBeInTheDocument();
  });
});

/* 17.1-15 Task 4 (17.1-UI-SPEC §6.1 to §6.4, §7.4; D-31, D-47; UI audit F3; decisions 7 and 11). */
describe('the participant page in acceptance (Task 4; §6.1 to §6.4, §7.4)', () => {
  const second = () => participantRisk({ documentId: 'risk-2', riskNumber: 'RSK-0043' });
  const janesRisk = (overrides: Partial<ParticipantDecisionRisk> = {}) => participantRisk({ documentId: 'risk-3', riskNumber: 'RSK-0044', riskOwner: jane, viewerActs: [], ...overrides });
  const recalledRound = { ...round1, closedAt: '2026-11-13T01:00:00.000Z', outcome: 'recalled', outcomeReason: 'RSK-0043 needs a new control.' };

  it('tells a decider with pending acts how many risks to decide', async () => {
    renderPage([participantRisk(), second()], awaitingDetail({ ownRiskIds: ['risk-1', 'risk-2'], viewerPendingActCount: 2 }));
    expect(await screen.findByText('Acceptance round 1 is open. Decide each of your 2 risks: accept it, or commit to treating it. The Security Analyst releases the assessment once every risk is decided.')).toBeInTheDocument();
  });

  it('tells an executive approver how many risks need them', async () => {
    const asApprover = participantRisk({ viewerActs: [viewerAct({ part: 'executive-approver' })] });
    renderPage([asApprover], awaitingDetail({ parts: ['executive-approver'], ownRiskIds: [] }));
    expect(await screen.findByText('Acceptance round 1 is open. 1 risk needs you as executive approver.')).toBeInTheDocument();
    expect(screen.getByText('Executive approver: you')).toBeInTheDocument();
  });

  it('tells someone with nothing to decide who is still deciding, and when every risk is decided', async () => {
    const view = renderPage([janesRisk({ riskOwner: riley })], awaitingDetail({ parts: ['requestor'], ownRiskIds: [], viewerPendingActCount: 0 }));
    expect(await screen.findByText('Acceptance round 1 is open. You have nothing to decide. Riley Chen is still deciding.')).toBeInTheDocument();
    expect(screen.getByText('0 of 1 risk decided')).toBeInTheDocument();
    view.unmount();
    renderPage([janesRisk({ acceptanceState: 'decided' })], awaitingDetail({ parts: ['requestor'], ownRiskIds: [], viewerPendingActCount: 0 }));
    expect(await screen.findByText('Every risk is decided. The Security Analyst will release the assessment and close the request.')).toBeInTheDocument();
  });

  it('shows the participant round panel with the message, the progress and how to record', async () => {
    renderPage([participantRisk()]);
    const heading = await screen.findByRole('heading', { level: 2, name: 'Acceptance round 1: your decisions' });
    const panel = document.getElementById('your-decisions')!;
    expect(panel).toContainElement(heading);
    expect(panel).toHaveAttribute('tabindex', '-1');
    expect(within(panel).getByText('Message from Bob Doe')).toBeInTheDocument();
    expect(within(panel).getByText('“Please decide by Friday.”')).toBeInTheDocument();
    expect(within(panel).getByText('0 of 1 of your risk decided')).toBeInTheDocument();
    expect(within(panel).getByText('Prepare each decision on its risk, then record them together.')).toBeInTheDocument();
    expect(within(panel).getByText((_content, element) => element?.tagName === 'P' && /^Submitted .+ by Bob Doe$/.test(element.textContent ?? ''))).toBeInTheDocument();
  });

  it('says the viewer’s decisions are recorded once none waits on them', async () => {
    renderPage([participantRisk({ acceptanceState: 'decided', viewerActs: [viewerAct({ pending: false, revisesDecisionId: 'd-1' })], decisions: [decisionRow()] })], awaitingDetail({ viewerPendingActCount: 0 }));
    expect(await screen.findByText('Your decisions are recorded. You can revise them until the assessment is released.')).toBeInTheDocument();
    expect(screen.getByText('1 of 1 of your risk decided')).toBeInTheDocument();
  });

  it('after a recall, says so and shows the recall reason in the round history', async () => {
    renderPage([participantRisk({ viewerActs: [], acceptanceState: null })], awaitingDetail({ acceptanceRound: recalledRound, viewerPendingActCount: 0 }, { stage: 'with-security-analyst' }));
    expect(await screen.findByText('The Security Analyst recalled acceptance round 1 to change the assessment. You’ll be told when there’s more to do.')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 2, name: 'Acceptance round 1 recalled' })).toBeInTheDocument();
    expect(screen.getByText(/Your recorded decisions stand while their risks stay unchanged\.$/)).toBeInTheDocument();
    expect(screen.getByText('Recalled: “RSK-0043 needs a new control.”')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Your decision' })).not.toBeInTheDocument();
  });

  /* 17.2-PLAN-CHECK ruling 23: a returned round is never read as a recall, and its contest points show (17.2-11). */
  it('after a send back, shows the contest points and never the recall sentence', async () => {
    const returnedRound = { ...recalledRound, outcome: 'returned', outcomeReason: 'Please rework R-002.' };
    render(
      <ReleasedAssessmentDetailView
        assessment={awaitingDetail({ acceptanceRound: returnedRound, viewerPendingActCount: 0 }, { stage: 'with-security-analyst' })}
        contestPoints={{ assessmentId: 'a1', canRaise: false, initial: { points: [], pagination: { page: 1, pageSize: 25, pageCount: 0, total: 0 }, counts: { open: 0, answered: 0, closed: 0 } }, roundNumbers: [1] }}
        risks={[participantRisk({ viewerActs: [], acceptanceState: null })]}
        state="populated"
      />,
    );
    expect(await screen.findByRole('heading', { level: 2, name: 'Contest points' })).toBeInTheDocument();
    expect(screen.queryByText(/recalled acceptance round/)).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Your decision' })).not.toBeInTheDocument();
  });

  it('says the AI notice of §6.2 from the served review disclosure', async () => {
    const view = renderPage([participantRisk()], awaitingDetail({ review: { reviewed: true, peerApproved: true } }));
    expect(await screen.findByText('AI helped prepare the first draft of this assessment. A Security Analyst reviewed it, and a second Security Analyst approved it, before asking for decisions.')).toBeInTheDocument();
    view.unmount();
    renderPage([participantRisk()]);
    expect(await screen.findByText('AI helped prepare the first draft of this assessment. A Security Analyst reviewed it before asking for decisions.')).toBeInTheDocument();
  });

  it.each(['released-for-response', 'with-security-analyst', 'awaiting-acceptance'])('renders no stepper and no Assessment status row at %s', async (stage) => {
    renderPage([participantRisk({ viewerActs: [] })], awaitingDetail({}, { stage }));
    await screen.findAllByRole('heading', { level: 2 });
    expect(screen.queryByRole('list', { name: 'Risk assessment lifecycle' })).not.toBeInTheDocument();
    expect(screen.queryByText('Assessment status')).not.toBeInTheDocument();
  });

  it('renders the stepper and the Assessment status row once released, with the closed request notice', async () => {
    renderPage([participantRisk({ viewerActs: [], acceptanceState: 'decided' })], awaitingDetail({ acceptanceRound: { ...round1, closedAt: '2026-11-14T01:00:00.000Z', outcome: 'completed' } }, {
      stage: 'released', assessmentStatus: 'approved', assessmentDate: '2026-11-14T01:00:00.000Z', approvalDate: '2026-11-14T01:00:00.000Z', approvedBy: bob,
    }));
    expect(await screen.findByText('This is the released risk assessment. The request is closed.')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Risk assessment lifecycle' })).toBeInTheDocument();
    expect(screen.getByText('Assessment status')).toBeInTheDocument();
  });

  it('draws no decision control for the Requestor on the risk owner’s risk, an owner awaiting only the approver, or with no round open', async () => {
    const view = renderPage([janesRisk({ riskOwner: riley })], awaitingDetail({ parts: ['requestor'], ownRiskIds: [] }));
    await screen.findByRole('heading', { level: 2, name: /Acceptance round 1/ });
    expect(screen.queryByRole('region', { name: 'Your decision' })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Record decisions' })).not.toBeInTheDocument();
    view.unmount();
    const awaitingApprover = participantRisk({ residualRating: 'Critical', authority: criticalAuthority, executiveApprover: sam, acceptanceState: 'awaiting-executive', viewerActs: [viewerAct({ act: 'propose', pending: false, revisesDecisionId: 'p-1' })] });
    const second = renderPage([awaitingApprover]);
    await screen.findByRole('heading', { level: 2, name: /Acceptance round 1/ });
    expect(screen.queryByRole('region', { name: 'Your decision' })).not.toBeInTheDocument();
    second.unmount();
    renderPage([participantRisk()], awaitingDetail({ acceptanceRound: null }, { stage: 'with-security-analyst' }));
    await screen.findAllByRole('heading', { level: 2 });
    expect(screen.queryByRole('region', { name: 'Your decision' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Record decisions' })).not.toBeInTheDocument();
  });

  it('adds Awaiting your decision ({u}) to Show while acts wait on the viewer', async () => {
    const user = userEvent.setup();
    renderPage([participantRisk(), janesRisk()], awaitingDetail({ parts: ['requestor', 'risk-owner'] }));
    const option = await screen.findByRole('radio', { name: 'Awaiting your decision (1)' });
    await user.click(option);
    expect(screen.queryByRole('heading', { level: 3, name: 'RSK-0044' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'RSK-0042' })).toBeInTheDocument();
  });

  /* Code review WA-11: the address keeps the choice across a reload, and the shown choice never outlives its segment. */
  it('opens on Awaiting your decision when the address asks for it', async () => {
    render(<ReleasedAssessmentDetailView assessment={awaitingDetail({ parts: ['requestor', 'risk-owner'] })} decisions={{ assessmentId: 'a1', ownerKey: 'owner-1', searchOwners }} risks={[participantRisk(), janesRisk()]} show="awaiting" state="populated" />);
    expect(await screen.findByRole('radio', { name: 'Awaiting your decision (1)' })).toBeChecked();
    expect(screen.queryByRole('heading', { level: 3, name: 'RSK-0044' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'RSK-0042' })).toBeInTheDocument();
  });

  it('shows All risks checked once nothing awaits the viewer, after Awaiting your decision was chosen', async () => {
    const user = userEvent.setup();
    const detail = awaitingDetail({ parts: ['requestor', 'risk-owner'] });
    const view = renderPage([participantRisk(), janesRisk()], detail);
    await user.click(await screen.findByRole('radio', { name: 'Awaiting your decision (1)' }));
    view.rerender(<ReleasedAssessmentDetailView assessment={detail} decisions={{ assessmentId: 'a1', ownerKey: 'owner-1', searchOwners }} risks={[participantRisk({ viewerActs: [] }), janesRisk()]} state="populated" />);
    expect(screen.queryByRole('radio', { name: /Awaiting your decision/ })).not.toBeInTheDocument();
    const group = screen.queryByRole('radiogroup', { name: 'Show' });
    if (group) expect(within(group).getByRole('radio', { name: /^All risks/ })).toBeChecked();
    expect(screen.getByRole('heading', { level: 3, name: 'RSK-0042' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'RSK-0044' })).toBeInTheDocument();
  });

  it('shows the authority line in the Decision group, and focuses the round panel’s heading once recorded', async () => {
    const user = userEvent.setup();
    acceptanceActions.recordRiskDecisionsAction.mockResolvedValueOnce({ ok: true, data: { applied: [], unchanged: [] } });
    renderPage([participantRisk()]);
    const group = await screen.findByRole('region', { name: 'Decision' });
    expect(within(group).getByText('Authority: Risk owner · Review within 12 months')).toBeInTheDocument();
    expect(within(group).getByText('Awaiting your decision')).toBeInTheDocument();
    const area = await screen.findByRole('region', { name: 'Your decision' });
    await user.type(within(area).getByRole('textbox', { name: /Why you accept this risk/ }), 'Fine.');
    await user.click(within(area).getByRole('button', { name: 'Prepare decision on RSK-0042' }));
    await user.click(await screen.findByRole('button', { name: 'Record decisions' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Record 1 decision' }));
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Acceptance round 1: your decisions' })).toHaveFocus());
  });

  it('keeps prepared input when the batch is refused, and shows the V4 sentence in the confirmation', async () => {
    const user = userEvent.setup();
    acceptanceActions.recordRiskDecisionsAction.mockResolvedValueOnce({ ok: false, kind: 'blocked', status: 409, reason: 'ACCEPTANCE_ROUND_CHANGED', message: 'Acceptance round 1 has ended, so nothing was recorded. Your prepared decisions are kept for when you’re asked again.' });
    renderPage([participantRisk()]);
    const area = await screen.findByRole('region', { name: 'Your decision' });
    await user.type(within(area).getByRole('textbox', { name: /Why you accept this risk/ }), 'Fine.');
    await user.click(within(area).getByRole('button', { name: 'Prepare decision on RSK-0042' }));
    await user.click(await screen.findByRole('button', { name: 'Record decisions' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Record 1 decision' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Acceptance round 1 has ended, so nothing was recorded. Your prepared decisions are kept for when you’re asked again.');
    expect(screen.getByText('1 decision ready to record')).toBeInTheDocument();
  });

  /* 17.1-UI-SPEC §12 V4 (17.1-PLAN-CHECK ruling 36): the 404 pairs its sentence with `Go to My risk assessments`. */
  it('gives a decider whose access ended the 404 sentence and the way to My risk assessments in the confirmation', async () => {
    const user = userEvent.setup();
    acceptanceActions.recordRiskDecisionsAction.mockResolvedValueOnce({ ok: false, kind: 'blocked', status: 404, message: 'This risk assessment is no longer available to you.' });
    renderPage([participantRisk()]);
    const area = await screen.findByRole('region', { name: 'Your decision' });
    await user.type(within(area).getByRole('textbox', { name: /Why you accept this risk/ }), 'Fine.');
    await user.click(within(area).getByRole('button', { name: 'Prepare decision on RSK-0042' }));
    await user.click(await screen.findByRole('button', { name: 'Record decisions' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByRole('link', { name: 'Go to My risk assessments' })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Record 1 decision' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('This risk assessment is no longer available to you.');
    expect(within(dialog).getByRole('link', { name: 'Go to My risk assessments' })).toHaveAttribute('href', '/app/assessments');
  });

  it('offers no way to My risk assessments for a refusal that is not the 404', async () => {
    const user = userEvent.setup();
    acceptanceActions.recordRiskDecisionsAction.mockResolvedValueOnce({ ok: false, kind: 'blocked', status: 403, message: 'You can’t record decisions on this assessment.' });
    renderPage([participantRisk()]);
    const area = await screen.findByRole('region', { name: 'Your decision' });
    await user.type(within(area).getByRole('textbox', { name: /Why you accept this risk/ }), 'Fine.');
    await user.click(within(area).getByRole('button', { name: 'Prepare decision on RSK-0042' }));
    await user.click(await screen.findByRole('button', { name: 'Record decisions' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Record 1 decision' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('You can’t record decisions on this assessment.');
    expect(within(dialog).queryByRole('link', { name: 'Go to My risk assessments' })).not.toBeInTheDocument();
  });
});

/* 17.1-15 (17.1-UI-SPEC §6.4; Pitfall 17): before release the treatment reads as the Security Analyst's recommendation. */
describe('the recommended treatment on a participant risk card before release (§6.4)', () => {
  it('reads the Ownership and treatment group as Recommended treatment, never as a decision', async () => {
    const risk = participantRisk({
      viewerActs: [],
      treatmentAction: 'Accept',
      recommendation: { treatmentAction: 'Accept', advice: 'Within appetite while the portal is a pilot.', suggestedTreatmentOwner: jane, suggestedResolveDate: '2027-03-31' },
    });
    renderPage([risk], awaitingDetail({ parts: ['requestor'], ownRiskIds: [] }));
    const group = await screen.findByRole('region', { name: 'Recommended treatment' });
    expect(within(group).getByRole('heading', { level: 4, name: 'Recommended treatment' })).toBeInTheDocument();
    expect(within(group).getByText('Recommends accepting')).toBeInTheDocument();
    expect(within(group).getByText('From the Security Analyst')).toBeInTheDocument();
    expect(within(group).getByText('Within appetite while the portal is a pilot.')).toBeInTheDocument();
    expect(within(group).getByText('Suggested treatment owner').nextElementSibling).toHaveTextContent('Jane Doe');
    expect(within(group).getByText('Suggested resolve date').nextElementSibling).toHaveTextContent('31 March 2027');
    expect(within(group).getByText('Executive approver').nextElementSibling).toHaveTextContent('Not needed');
    expect(screen.queryByRole('region', { name: 'Ownership and treatment' })).not.toBeInTheDocument();
    expect(screen.queryByText('Treatment action')).not.toBeInTheDocument();
  });
});

/*
 * Phase 17.2 (17.2-12; D-23; UI-D5; F-I5; 17.2-UI-SPEC §3.1): 17.1's decision-view seams. The contest sentence comes
 * from acceptUnavailableLine, and each control opens the raise form pre-set, only beside the served raise act.
 */
describe('contesting from the decision area (17.2-12)', () => {
  const contestVocabulary = {
    assessmentFields: [{ key: 'summary', label: 'Summary', covers: ['summary'] }],
    riskFields: [
      { key: 'residualRating', label: 'Residual rating', covers: ['residualRating'] },
      { key: 'executiveApprover', label: 'Executive approver', covers: ['executiveApprover'] },
    ],
    controlImplementationCovers: ['control'],
  };
  const contestFacts = { counts: { open: 0, answered: 0, closed: 0 }, byTarget: [], byRisk: [] };
  const mayRaise = { viewerContestActs: { raise: { allowed: true }, sendBack: { allowed: false, ownOpenPointCount: 0 } }, contestTargetVocabulary: contestVocabulary, contestPoints: contestFacts };
  const contestPage = (risks: readonly ParticipantDecisionRisk[], detail: ReleasedAssessmentDetailForActor) => render(
    <ReleasedAssessmentDetailView
      assessment={detail}
      contestPoints={{ assessmentId: 'a1', initial: null, canRaise: true, roundNumbers: [1], draftOwnerKey: 'owner-1' }}
      decisions={{ assessmentId: 'a1', ownerKey: 'owner-1', searchOwners }}
      risks={risks}
      state="populated"
    />,
  );

  it('adds the contest sentence and Contest the rating to Accept not offered, pre-setting the residual rating', async () => {
    const user = userEvent.setup();
    contestPage([lowWithPlannedControl()], awaitingDetail({ ownRiskIds: ['risk-2'], ...mayRaise }));
    const area = await screen.findByRole('region', { name: 'Your decision' });
    /* 17.1's line reads whole on its own (the frozen journeys assert it), then the contest sentence with its link. */
    expect(within(area).getByText('Accept isn’t available: CTL-0007 File signing is planned for this risk and counts in its residual rating, so it must be carried out. Treat it.')).toBeInTheDocument();
    expect(within(area).getByText('If you think this is wrong, contest it.')).toBeInTheDocument();
    await user.click(within(area).getByRole('button', { name: 'Contest the rating' }));
    const form = await screen.findByRole('dialog', { name: 'Raise a contest point' });
    expect(within(form).getByRole('combobox', { name: 'Where' })).toHaveValue('risk-2');
    expect(within(form).getByRole('radio', { name: 'Residual rating' })).toBeChecked();
  });

  it('keeps 17.1’s line and offers no contest control without the raise act', async () => {
    renderPage([lowWithPlannedControl()], awaitingDetail({ ownRiskIds: ['risk-2'] }));
    const area = await screen.findByRole('region', { name: 'Your decision' });
    expect(within(area).getByText('Accept isn’t available: CTL-0007 File signing is planned for this risk and counts in its residual rating, so it must be carried out. Treat it.')).toBeInTheDocument();
    expect(within(area).queryByRole('button', { name: 'Contest the rating' })).not.toBeInTheDocument();
  });

  it('gives the High approver Contest and Ask for another approver, the latter on the Executive approver with its hint', async () => {
    const user = userEvent.setup();
    contestPage(
      [highRisk({ acceptanceState: 'awaiting-executive', decisions: [ownerDecided], viewerActs: [viewerAct({ act: 'approve', part: 'executive-approver', approvesDecisionId: 'd-1', previewReviewDate: '2027-05-14' })] })],
      awaitingDetail({ parts: ['executive-approver'], ownRiskIds: [], ...mayRaise }),
    );
    const area = await screen.findByRole('region', { name: 'Your decision' });
    expect(within(area).getByRole('button', { name: 'Contest' })).toBeInTheDocument();
    await user.click(within(area).getByRole('button', { name: 'Ask for another approver' }));
    const form = await screen.findByRole('dialog', { name: 'Raise a contest point' });
    expect(within(form).getByRole('radio', { name: 'Executive approver' })).toBeChecked();
    expect(within(form).getByText(/The Security Analyst can name another executive approver once the assessment is sent back or the round recalled\.$/)).toBeInTheDocument();
  });
});

/*
 * Phase 17.2 (17.2-13 Task 2; D-11, D-13, D-19, D-26; X-51; 17.2-UI-SPEC §6.1, §6.3 and pilot amendment 3; F-W8;
 * 17.2-PLAN-CHECK ruling 23): who is offered sending back on the participant page, and how a returned round reads to its
 * participants, its nameless forms first.
 */
describe('sending back and the returned round on the participant page (17.2-13)', () => {
  const MESSAGE = 'Point 1 needs the plan owner changed before I can accept.';
  const AT = '2026-11-14T06:00:00.000Z';
  const vocabulary = { assessmentFields: [{ key: 'summary', label: 'Summary', covers: ['summary'] }], riskFields: [], controlImplementationCovers: [] };
  const noCounts = { counts: { open: 0, answered: 0, closed: 0 }, byTarget: [], byRisk: [] };
  const acts = (sendBack: Record<string, unknown>) => ({ viewerContestActs: { raise: { allowed: true }, sendBack }, contestTargetVocabulary: vocabulary, contestPoints: noCounts });
  const returnedRound = { ...round1, closedAt: AT, outcome: 'returned' as const, outcomeReason: MESSAGE };
  const outcome = (closedByName: string | null, message: string | null = MESSAGE) => ({ number: 1, outcome: 'returned' as const, closedAt: AT, closedByName, closedByParts: ['risk-owner' as const], message });
  const page = (risks: readonly ParticipantDecisionRisk[], detail: ReleasedAssessmentDetailForActor) => render(
    <ReleasedAssessmentDetailView
      assessment={detail}
      contestPoints={{ assessmentId: 'a1', initial: null, canRaise: true, roundNumbers: [1], draftOwnerKey: 'owner-1' }}
      decisions={{ assessmentId: 'a1', ownerKey: 'owner-1', searchOwners }}
      risks={risks}
      state="populated"
    />,
  );

  it('words every returned line without a name when none is served (pilot amendment 3), and never renders an empty name', async () => {
    const { returnedRoundLines } = await import('./returned-round-lines');
    const nameless = returnedRoundLines(outcome('  '));
    expect(nameless.heading).toBe('Acceptance round 1 returned');
    expect(nameless.sentBy).toBe(' · Risk owner');
    expect(nameless.messageLabel).toBe('Message');
    expect(nameless.stageNotice).toBe('The assessment was sent back in acceptance round 1. The Security Analyst is answering the contest points and reworking it. You’ll be told when there’s more to do.');
    expect(nameless.analystTail).toBe(' · Risk owner.');
    expect(nameless.earlierLine).toBe(`Returned: “${MESSAGE}”`);
    expect(returnedRoundLines(outcome(null, null)).earlierLine).toBe('Returned');
    for (const line of Object.values(nameless)) expect(String(line)).not.toMatch(/by\s*(·|\.|:|$)|\s{2}/);
  });

  it('words the returned lines with the sender’s name, part and message', async () => {
    const { returnedRoundLines } = await import('./returned-round-lines');
    const named = returnedRoundLines(outcome('Riley Chen'));
    expect(named.sentBy).toBe(' by Riley Chen · Risk owner');
    expect(named.messageLabel).toBe('Message from Riley Chen');
    expect(named.quotedMessage).toBe(`“${MESSAGE}”`);
    expect(named.rework).toBe('The Security Analyst is answering the contest points and reworking the assessment. Your recorded decisions stand while their risks stay unchanged.');
    expect(named.stageNotice).toBe('Riley Chen sent the assessment back in acceptance round 1. The Security Analyst is answering the contest points and reworking it. You’ll be told when there’s more to do.');
    expect(named.analystTail).toBe(' by Riley Chen · Risk owner.');
    expect(named.earlierLine).toBe(`Returned by Riley Chen: “${MESSAGE}”`);
    expect(returnedRoundLines(outcome('Riley Chen', null)).earlierLine).toBe('Returned by Riley Chen');
    expect(returnedRoundLines(outcome('Riley Chen', null)).quotedMessage).toBeNull();
  });

  it('gives an owner whose point was answered the raise-first line with Raise a contest point', async () => {
    const user = userEvent.setup();
    page([participantRisk()], awaitingDetail({ ...acts({ allowed: false, reason: 'SEND_BACK_NEEDS_OPEN_POINT', ownOpenPointCount: 0 }) }));
    const panel = await screen.findByRole('region', { name: 'Acceptance round 1: your decisions' });
    expect(within(panel).getByText('To send the assessment back, raise a contest point first. The Security Analyst answers it before resubmitting.')).toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: 'Send back' })).not.toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: 'Raise a contest point' }));
    expect(await screen.findByRole('dialog', { name: 'Raise a contest point' })).toBeInTheDocument();
  });

  it('gives an owner with an open point of their own Send back in the round panel', async () => {
    page([participantRisk()], awaitingDetail({ ...acts({ allowed: true, ownOpenPointCount: 1 }) }));
    const panel = await screen.findByRole('region', { name: 'Acceptance round 1: your decisions' });
    expect(within(panel).getByRole('button', { name: 'Send back' })).toBeInTheDocument();
  });

  it('tells Jane, who owns and approves no risk, who can send back, and offers her no Send back', async () => {
    page([participantRisk({ viewerActs: [] })], awaitingDetail({ parts: ['requestor'], ownRiskIds: [], viewerPendingActCount: 0, ...acts({ allowed: false, reason: 'SEND_BACK_NOT_PERMITTED', ownOpenPointCount: 0 }) }));
    expect(await screen.findByText('Risk owners and executive approvers can send the assessment back. You can raise contest points, and the Security Analyst answers each one.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send back' })).not.toBeInTheDocument();
  });

  it('reads the returned round to Jane: the heading, Returned, who sent it back in which part and when, the message, and the stage notice', async () => {
    page([participantRisk({ viewerActs: [] })], awaitingDetail({
      parts: ['requestor'], ownRiskIds: [], viewerPendingActCount: 0, acceptanceRound: returnedRound, latestRoundOutcome: outcome('Riley Chen'),
      /* Ruling 33: the server words the stage notice (assessment-server-schema.ts, by returnedRoundLines). */
      returnedStageNotice: 'Riley Chen sent the assessment back in acceptance round 1. The Security Analyst is answering the contest points and reworking it. You’ll be told when there’s more to do.',
      ...acts({ allowed: false, reason: 'ACCEPTANCE_ROUND_NOT_OPEN', ownOpenPointCount: 0 }),
    }, { stage: 'with-security-analyst' }));
    const panel = await screen.findByRole('region', { name: 'Acceptance round 1 returned' });
    expect(within(panel).getByText('Returned')).toBeInTheDocument();
    expect(within(panel).getByText((_, element) => element?.tagName === 'P' && /^Sent back .+ by Riley Chen · Risk owner$/.test(element.textContent ?? ''))).toBeInTheDocument();
    expect(within(panel).getByText('Message from Riley Chen')).toBeInTheDocument();
    expect(within(panel).getByText(`“${MESSAGE}”`)).toBeInTheDocument();
    expect(within(panel).getByText('The Security Analyst is answering the contest points and reworking the assessment. Your recorded decisions stand while their risks stay unchanged.')).toBeInTheDocument();
    expect(within(panel).getByText((_, element) => element?.tagName === 'LI' && new RegExp(`^Acceptance round 1 · .+ to .+ · Returned by Riley Chen: “${MESSAGE}”$`).test(element.textContent ?? ''))).toBeInTheDocument();
    /* U-02 (17.2-UI-SPEC Typography): the returned round's number in tabular-nums. */
    expect(within(panel).getByText((_, element) => element?.tagName === 'LI' && new RegExp(`^Acceptance round 1 · .+ to .+ · Returned by Riley Chen: “${MESSAGE}”$`).test(element.textContent ?? ''))).toHaveClass('tabular-nums');
    expect(screen.getByText('Riley Chen sent the assessment back in acceptance round 1. The Security Analyst is answering the contest points and reworking it. You’ll be told when there’s more to do.')).toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: 'Send back' })).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/recalled/i);
  });

  /* The v2.0 milestone audit (W10): the return's notification opens #acceptance-round, and the participant page holds the round as your-decisions. */
  it('lands the return notification’s #acceptance-round here', async () => {
    const original = Element.prototype.scrollIntoView;
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    window.history.replaceState(null, '', '#acceptance-round');
    try {
      page([participantRisk({ viewerActs: [] })], awaitingDetail({
        parts: ['requestor'], ownRiskIds: [], viewerPendingActCount: 0, acceptanceRound: returnedRound, latestRoundOutcome: outcome('Riley Chen'),
        ...acts({ allowed: false, reason: 'ACCEPTANCE_ROUND_NOT_OPEN', ownOpenPointCount: 0 }),
      }, { stage: 'with-security-analyst' }));
      const panel = await screen.findByRole('region', { name: 'Acceptance round 1 returned' });
      await waitFor(() => expect(panel).toHaveFocus());
      expect(scrolled).toHaveBeenCalled();
    } finally {
      Element.prototype.scrollIntoView = original;
      window.history.replaceState(null, '', '/');
    }
  });

  /* 17.2-PLAN-CHECK ruling 43 (WC-11's form): the earlier-round line's inline send-back message is isolated in bdi. */
  it('isolates the send-back message inline in the earlier-round line in bdi, on both readers, keeping the line’s words', async () => {
    page([participantRisk({ viewerActs: [] })], awaitingDetail({
      parts: ['requestor'], ownRiskIds: [], viewerPendingActCount: 0, acceptanceRound: returnedRound, latestRoundOutcome: outcome('Riley Chen'),
      returnedStageNotice: 'Riley Chen sent the assessment back in acceptance round 1. The Security Analyst is answering the contest points and reworking it. You’ll be told when there’s more to do.',
      ...acts({ allowed: false, reason: 'ACCEPTANCE_ROUND_NOT_OPEN', ownOpenPointCount: 0 }),
    }, { stage: 'with-security-analyst' }));
    const panel = await screen.findByRole('region', { name: 'Acceptance round 1 returned' });
    const line = await within(panel).findByText((_, element) => element?.tagName === 'LI' && new RegExp(`^Acceptance round 1 · .+ to .+ · Returned by Riley Chen: “${MESSAGE}”$`).test(element.textContent ?? ''));
    expect(within(line).getByText(MESSAGE, { selector: 'bdi' })).toBeInTheDocument();
    cleanup();

    // The analyst's earlier rounds (acceptance-round-panel.tsx) read the same line through ReturnedEarlierLine.
    const { ReturnedEarlierLine } = await import('./returned-round');
    render(<ul><li data-testid="earlier"><ReturnedEarlierLine outcome={outcome('Riley Chen')} /></li><li data-testid="no-message"><ReturnedEarlierLine outcome={outcome(null, null)} /></li></ul>);
    const earlier = screen.getByTestId('earlier');
    expect(earlier.textContent).toBe(` · Returned by Riley Chen: “${MESSAGE}”`);
    expect(within(earlier).getByText(MESSAGE, { selector: 'bdi' })).toBeInTheDocument();
    expect(screen.getByTestId('no-message').textContent).toBe(' · Returned');
    expect(screen.getByTestId('no-message').querySelector('bdi')).toBeNull();
  });

  it('reads the returned round without a name when none is served', async () => {
    page([participantRisk({ viewerActs: [] })], awaitingDetail({
      parts: ['requestor'], ownRiskIds: [], viewerPendingActCount: 0, acceptanceRound: returnedRound, latestRoundOutcome: outcome(''),
      returnedStageNotice: 'The assessment was sent back in acceptance round 1. The Security Analyst is answering the contest points and reworking it. You’ll be told when there’s more to do.',
      ...acts({ allowed: false, reason: 'ACCEPTANCE_ROUND_NOT_OPEN', ownOpenPointCount: 0 }),
    }, { stage: 'with-security-analyst' }));
    const panel = await screen.findByRole('region', { name: 'Acceptance round 1 returned' });
    expect(within(panel).getByText((_, element) => element?.tagName === 'P' && /^Sent back .+ · Risk owner$/.test(element.textContent ?? ''))).toBeInTheDocument();
    expect(within(panel).getByText('Message')).toBeInTheDocument();
    expect(screen.getByText('The assessment was sent back in acceptance round 1. The Security Analyst is answering the contest points and reworking it. You’ll be told when there’s more to do.')).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/ by ·| by\./);
  });
});

/*
 * Phase 17.2 (17.2-13 Task 4; D-14, D-24, D-26; X-50 with orchestrator amendment 2; 17.2-UI-SPEC §8; F-B11): in round 2,
 * R-001's decision stands and R-002's was voided because the risk changed. The comparison is the server's, read on demand
 * from the acceptance read, under `As decided` and `Now`.
 */
describe('round n+1: what stands and what to decide again (17.2-13)', () => {
  const round2 = { ...round1, number: 2 };
  const comparison = {
    nothingChanged: false,
    fields: [{ key: 'treatmentPlan', state: 'changed' as const, before: 'Sign every payment file.', after: 'Sign and hash every payment file.' }],
    controlImplementations: [],
  };
  const r001 = () => participantRisk({ acceptanceState: 'decided', decisions: [decisionRow({ id: 'd-1' })], viewerActs: [viewerAct({ pending: false, revisesDecisionId: 'd-1', standsFromRound: 1 })] });
  const round1Decision = decisionRow({ id: 'd-2', riskId: 'risk-2', riskNumber: 'R-002', choice: 'Treat', treatmentPlan: 'Sign every payment file.', treatmentOwner: riley, treatmentResolveDate: '2027-03-31', rationale: 'Treat it this quarter.' });
  const voidRow = decisionRow({ id: 'v-2', riskId: 'risk-2', riskNumber: 'R-002', act: 'void', roundNumber: 2, choice: null, rationale: null, reviewDate: null, voidsIds: ['d-2'], voidCause: 'risk-changed', voidRoundNumber: 2, actor: null, part: null, authority: null });
  const r002 = () => participantRisk({ documentId: 'risk-2', riskNumber: 'R-002', decisions: [round1Decision, voidRow] });

  beforeEach(() => {
    acceptanceActions.readAcceptanceRoundsAction.mockResolvedValue({ ok: true, data: { rounds: [], decisions: [round1Decision, { ...voidRow, comparison }] } });
  });

  it('keeps a standing decision Decided, says it stands from round 1, and offers Revise decision', async () => {
    renderPage([r001()], awaitingDetail({ acceptanceRound: round2, ownRiskIds: ['risk-1'] }));
    const area = await screen.findByRole('region', { name: 'Your decision' });
    expect(within(area).getByText('Your decision from round 1 stands: this risk hasn’t changed. You can revise it until the assessment is released.')).toBeInTheDocument();
    expect(within(area).getByRole('button', { name: 'Revise decision on RSK-0042' })).toBeInTheDocument();
  });

  it('shows what changed since the voided decision under As decided and Now, before the form pre-filled from the recommendation', async () => {
    renderPage([r002()], awaitingDetail({ acceptanceRound: round2, ownRiskIds: ['risk-2'] }));
    const area = await screen.findByRole('region', { name: 'Your decision' });
    expect(within(area).getByText('Your decision from round 1 no longer stands because this risk changed. Decide again.')).toBeInTheDocument();
    const heading = within(area).getByRole('heading', { level: 5, name: 'What changed since you decided' });
    expect(await within(area).findByRole('columnheader', { name: 'As decided' })).toBeInTheDocument();
    expect(within(area).getByRole('columnheader', { name: 'Now' })).toBeInTheDocument();
    expect(within(area).getAllByText('Sign every payment file.').length).toBeGreaterThan(0);
    expect(within(area).getAllByText('Sign and hash every payment file.').length).toBeGreaterThan(0);
    expect(acceptanceActions.readAcceptanceRoundsAction).toHaveBeenCalledWith({ assessmentId: 'a1' });
    /* The form follows the comparison (it stacks above the form at 375px), pre-filled from the recommendation: Accept. */
    const choice = within(area).getByRole('radiogroup');
    expect(heading.compareDocumentPosition(choice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(choice).getByRole('radio', { name: 'Accept' })).toBeChecked();
  });

  it('starts from the round 1 decision with an Undo toast that restores the recommendation', async () => {
    const user = userEvent.setup();
    renderPage([r002()], awaitingDetail({ acceptanceRound: round2, ownRiskIds: ['risk-2'] }));
    const area = await screen.findByRole('region', { name: 'Your decision' });
    await user.click(within(area).getByRole('button', { name: 'Start from your round 1 decision on R-002' }));
    expect(within(area).getByRole('radio', { name: 'Treat' })).toBeChecked();
    expect(within(area).getByRole('textbox', { name: /^Treatment plan/ })).toHaveValue('Sign every payment file.');
    expect(within(area).getByLabelText(/^Resolve by/)).toHaveValue('2027-03-31');
    expect(within(area).getByText('Selected treatment owner: Riley Chen')).toBeInTheDocument();
    expect(successToast).toHaveBeenCalledWith('Decision on R-002 filled from round 1.', expect.objectContaining({ action: expect.anything() }));
    const undo = successToast.mock.calls.at(-1)![1].action;
    act(() => { undo.onClick(); });
    expect(within(area).getByRole('radio', { name: 'Accept' })).toBeChecked();
  });

  it('offers Show what changed on the trail’s void entry, revealing the same comparison inline', async () => {
    const user = userEvent.setup();
    renderPage([r002()], awaitingDetail({ acceptanceRound: round2, ownRiskIds: ['risk-2'] }));
    const show = await screen.findByRole('button', { name: 'Show what changed' });
    await user.click(show);
    expect(show).toHaveAttribute('aria-expanded', 'true');
    const region = document.getElementById(show.getAttribute('aria-controls')!)!;
    expect(await within(region).findByRole('columnheader', { name: 'As decided' })).toBeInTheDocument();
    expect(within(region).getAllByText('Sign and hash every payment file.').length).toBeGreaterThan(0);
  });

  it('adds what stands and what to decide again to the round panel’s progress', async () => {
    renderPage([r001(), r002()], awaitingDetail({ acceptanceRound: round2, ownRiskIds: ['risk-1', 'risk-2'] }));
    expect(await screen.findByText('1 of your decisions stand · 1 to decide again')).toBeInTheDocument();
  });
});
