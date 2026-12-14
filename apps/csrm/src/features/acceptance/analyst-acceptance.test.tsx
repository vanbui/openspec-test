import { act, renderHook, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const assessmentActions = vi.hoisted(() => ({
  releaseAssessmentAction: vi.fn(),
  createRiskAction: vi.fn(),
  updateRiskAction: vi.fn(),
}));
const acceptanceActions = vi.hoisted(() => ({
  readAcceptanceRoundsAction: vi.fn(),
  recallAcceptanceRoundAction: vi.fn(),
  setExecutiveApproversAction: vi.fn(),
}));
const successToast = vi.hoisted(() => vi.fn());
const routerRefresh = vi.hoisted(() => vi.fn());
vi.mock('@/features/assessments/assessment-actions', () => assessmentActions);
vi.mock('./acceptance-actions', () => acceptanceActions);
vi.mock('@/features/responses/response-actions', () => ({ nominateRiskOwnersAction: vi.fn() }));
vi.mock('@/features/ai-assistance/ai-assistance-actions', () => ({ decideAiProposalsAction: vi.fn() }));
vi.mock('@/components/ui/success-toast', () => ({ successToast }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/app/review/assessments/a1',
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

import type { RiskDecisionView } from '@/features/assessments/assessment-schema';
import type { AnalystRisk } from '@/features/assessments/assessment-schema';
import { RiskDecisionGroup, RiskDecisionOutlook, RiskEditor } from '@/features/assessments/risk-editor';
import { ParticipantsSection, useExecutiveApproverNaming } from '@/features/responses/participants-section';
import type { AcceptanceRoundSummary, AllowedAction } from '@/features/review/review-domain';
import { analystAcceptanceFacts } from '@/test/analyst-acceptance-fixtures';

import { AcceptanceRoundPanel, type AcceptanceRoundPanelProps } from './acceptance-round-panel';
import type { ApproverRisk } from './acceptance-domain';
import { ExecutiveApproverSheet } from './executive-approver-sheet';

/*
 * Phase 17.1 (17.1-UI-SPEC §5.1 to §5.3; D-22, D-23, D-31, D-41, D-42, D-62, D-63; X-45, X-46): the analyst form of the
 * acceptance round panel, release and close through its governance confirmation, and each risk's read-only Decision
 * group. No decision control renders for an analyst (T-17.1-51); Strapi refuses anyway.
 */

const bob = { documentId: 'bob-id', displayName: 'Bob Doe' };
const sam = { documentId: 'sam-id', displayName: 'Sam Reyes' };
const riley = { documentId: 'riley-id', displayName: 'Riley Chen' };
const jane = { documentId: 'jane-id', displayName: 'Jane Doe' };
const round1 = { number: 1, openedAt: '2026-11-10T01:00:00.000Z', openedBy: bob, message: 'Please decide by Friday.', closedAt: null, closedBy: null, outcome: null, outcomeReason: null, closedByParts: null };
const authority = { kind: 'risk-owner' as const, reviewIntervalMonths: 12, exception: false, executiveApproverRequired: false, treatmentExpected: false };

function decide(id: string, riskId: string, choice: 'Accept' | 'Treat'): RiskDecisionView {
  return {
    id, riskId, riskNumber: riskId, roundNumber: 1, act: 'decide', part: 'risk-owner', actor: riley, choice,
    rationale: choice === 'Accept' ? 'Within appetite.' : null, comment: null, treatmentPlan: choice === 'Treat' ? 'Patch it.' : null,
    treatmentOwner: choice === 'Treat' ? jane : null, treatmentResolveDate: choice === 'Treat' ? '2027-02-01' : null, reviewDate: '2027-11-11',
    authority: 'risk-owner', residualRating: 'Moderate', revision: 1, supersedesId: null, approvesId: null, voidsIds: [], voidCause: null,
    voidRoundNumber: null, recordedAt: '2026-11-11T01:00:00.000Z',
  };
}

const openSummary = (decided: number, total = 3): AcceptanceRoundSummary => ({
  current: round1,
  latest: round1,
  progress: { decided, total },
  waitingOn: decided < total ? [{ person: riley, toDecide: total - decided, toApprove: 0 }] : [],
  lastDecisionId: 'd-3',
});
const allowed = (action: AllowedAction['action']): AllowedAction => ({ action, allowed: true, reason: null });
const refused = (action: AllowedAction['action'], reason: NonNullable<AllowedAction['reason']>): AllowedAction => ({ action, allowed: false, reason });

const decidedRisks = [
  { documentId: 'R-1', riskNumber: 'R-1', decision: { authority, decisions: [decide('d-1', 'R-1', 'Accept')] } },
  { documentId: 'R-2', riskNumber: 'R-2', decision: { authority, decisions: [decide('d-2', 'R-2', 'Treat')] } },
  { documentId: 'R-3', riskNumber: 'R-3', decision: { authority, decisions: [decide('d-3', 'R-3', 'Treat')] } },
];

function props(overrides: Partial<AcceptanceRoundPanelProps> = {}): AcceptanceRoundPanelProps {
  return {
    assessmentId: 'a1',
    assessmentNumber: 'ASM-0042',
    requestId: 'req1',
    requestNumber: 'RAR-2026-0042',
    round: openSummary(1),
    actions: [allowed('recall'), refused('release-and-close', 'RELEASE_NOT_READY')],
    assignedAnalyst: bob,
    viewer: bob,
    peerApprovalRequired: false,
    risks: decidedRisks,
    releaseReady: false,
    nextReviewDate: null,
    ownerKey: 'bob-id',
    onShowAwaiting: vi.fn(),
    onReleased: vi.fn(),
    onRecalled: vi.fn(),
    ...overrides,
  };
}

beforeEach(() => {
  for (const mock of [...Object.values(assessmentActions), ...Object.values(acceptanceActions)]) mock.mockReset();
  successToast.mockReset();
  routerRefresh.mockReset();
  /* The recall reason and the approver sheet keep their input in the session store; each case starts without any. */
  window.sessionStorage.clear();
});

describe('the analyst form of the acceptance round panel (§5.1)', () => {
  it('shows the open round, its pause line, who submitted it, the progress and who it waits on', async () => {
    const onShowAwaiting = vi.fn();
    render(<AcceptanceRoundPanel {...props({ onShowAwaiting })} />);
    const section = document.getElementById('acceptance-round')!;
    expect(section).toHaveAttribute('tabindex', '-1');
    expect(within(section).getByRole('heading', { level: 2, name: 'Acceptance round 1 is open' })).toBeInTheDocument();
    expect(within(section).getByText('Editing is paused until you recall round 1, or release the assessment and close the request.')).toBeInTheDocument();
    expect(section).toHaveTextContent(/Submitted .* by Bob Doe/);
    expect(within(section).getByText('Message to the people deciding')).toBeInTheDocument();
    expect(within(section).getByText('“Please decide by Friday.”')).toBeInTheDocument();
    expect(within(section).getByText('1 of 3 risks decided')).toBeInTheDocument();
    expect(within(section).getByText('Waiting on')).toBeInTheDocument();
    expect(within(section).getByText('Riley Chen · 2 to decide')).toBeInTheDocument();
    expect(within(section).getByText('Release and close once every risk has a valid decision.')).toBeInTheDocument();
    await userEvent.click(within(section).getByRole('button', { name: '2 risks await a decision' }));
    expect(onShowAwaiting).toHaveBeenCalledTimes(1);
    expect(within(section).queryByRole('button', { name: 'Release and close' })).not.toBeInTheDocument();
    expect(within(section).getByRole('button', { name: 'Recall round 1' })).toBeInTheDocument();
  });

  /* 22-30 (D-11; 22-UI-SPEC §6.7): a round whose criteria differ from the configuration in force says which it follows. */
  it('says the round follows the criteria as they stood when it opened, only when they differ from the current ones', () => {
    const criteria = { takenAt: '2026-11-10T01:00:00.000Z', scaleVersion: 1, appetiteVersion: 2, reviewPolicyVersion: 1 };
    const view = render(<AcceptanceRoundPanel {...props({ round: { ...openSummary(1), criteria, criteriaDifferFromCurrent: true } })} />);
    const line = screen.getByText(/^This round follows the risk criteria as they stood when it opened on /);
    expect(line).toHaveTextContent(/^This round follows the risk criteria as they stood when it opened on .*10 Nov 2026.*\. The next submission uses the current criteria\.$/);
    expect(line).toHaveClass('text-xs');
    view.unmount();

    const same = render(<AcceptanceRoundPanel {...props({ round: { ...openSummary(1), criteria, criteriaDifferFromCurrent: false } })} />);
    expect(screen.queryByText(/^This round follows the risk criteria/)).toBeNull();
    same.unmount();
    render(<AcceptanceRoundPanel {...props()} />);
    expect(screen.queryByText(/^This round follows the risk criteria/)).toBeNull();
  });

  it('tells another analyst who recalls or releases, and offers them neither', () => {
    render(<AcceptanceRoundPanel {...props({ viewer: sam, actions: [refused('recall', 'NOT_ASSIGNED_ANALYST'), refused('release-and-close', 'NOT_ASSIGNED_ANALYST')] })} />);
    expect(screen.getByText('Bob Doe, the assigned Security Analyst, recalls this round or releases and closes it.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Recall round/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Release and close' })).not.toBeInTheDocument();
  });

  /*
   * Code review WA-02: the readiness line is the round's, from the served release-and-close readiness, which reads the
   * same for every viewer. The act is the viewer's own, refused NOT_ASSIGNED_ANALYST for anyone but the assignee, so it
   * says only who may release.
   */
  it('tells another analyst a fully decided round is ready to release and close, from the served readiness', () => {
    render(<AcceptanceRoundPanel {...props({ viewer: sam, round: openSummary(3), releaseReady: true, actions: [refused('recall', 'NOT_ASSIGNED_ANALYST'), refused('release-and-close', 'NOT_ASSIGNED_ANALYST')] })} />);
    expect(screen.getByText('3 of 3 risks decided')).toBeInTheDocument();
    expect(screen.getByText('Ready to release and close')).toBeInTheDocument();
    expect(screen.queryByText('Release and close once every risk has a valid decision.')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Release and close' })).not.toBeInTheDocument();
  });

  it('tells the assignee a round is not ready from the served readiness, and offers no Release and close', () => {
    render(<AcceptanceRoundPanel {...props({ round: openSummary(1), releaseReady: false, actions: [allowed('recall'), refused('release-and-close', 'RELEASE_NOT_READY')] })} />);
    expect(screen.getByText('Release and close once every risk has a valid decision.')).toBeInTheDocument();
    expect(screen.queryByText('Ready to release and close')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Release and close' })).not.toBeInTheDocument();
  });

  /*
   * 17.1-18 (the journey's release and close): the assignee's actions follow the served acts, never an identity
   * comparison, so they show even when no read served the viewer's IdamBox documentId (code review WD-01).
   */
  it('offers the assigned analyst Recall and Release and close from the served acts when the page holds no IdamBox id for them', () => {
    render(<AcceptanceRoundPanel {...props({ viewer: { documentId: null, displayName: 'Bob Doe' }, round: openSummary(3), actions: [allowed('recall'), allowed('release-and-close')] })} />);
    expect(screen.getByRole('button', { name: 'Recall round 1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Release and close' })).toBeInTheDocument();
    expect(screen.queryByText(/the assigned Security Analyst, recalls this round/)).not.toBeInTheDocument();
  });

  it('offers Release and close once every risk is decided, and never as a destructive action', () => {
    render(<AcceptanceRoundPanel {...props({ round: openSummary(3), releaseReady: true, actions: [allowed('recall'), allowed('release-and-close')] })} />);
    expect(screen.getByText('Ready to release and close')).toBeInTheDocument();
    const release = screen.getByRole('button', { name: 'Release and close' });
    expect(release).not.toHaveAttribute('data-variant', 'destructive');
    expect(screen.queryByRole('button', { name: /risks? awaits? a decision/ })).not.toBeInTheDocument();
  });

  /* §2.4 (code review WA-03): asked after a submission, the panel moves focus to its h2 once, and says so. */
  it('moves focus to its heading when asked, and tells the editor once', () => {
    const onHeadingFocused = vi.fn();
    render(<AcceptanceRoundPanel {...props({ focusHeading: true, onHeadingFocused })} />);
    const heading = screen.getByRole('heading', { level: 2, name: 'Acceptance round 1 is open' });
    expect(heading).toHaveAttribute('tabindex', '-1');
    expect(heading).toHaveFocus();
    expect(onHeadingFocused).toHaveBeenCalledTimes(1);
  });
});

describe('release and close (§5.3)', () => {
  const ready = () => props({ round: openSummary(3), releaseReady: true, actions: [allowed('recall'), allowed('release-and-close')] });

  it('confirms what release and close does, sends the served round and last decision, and lands on the released page', async () => {
    const onReleased = vi.fn();
    const released = { documentId: 'a1', assessmentStatus: 'approved' };
    assessmentActions.releaseAssessmentAction.mockResolvedValueOnce({ ok: true, data: released });
    render(<AcceptanceRoundPanel {...ready()} onReleased={onReleased} />);
    await userEvent.click(screen.getByRole('button', { name: 'Release and close' }));
    const dialog = await screen.findByRole('dialog', { name: 'Release ASM-0042 and close RAR-2026-0042?' });
    for (const item of [
      'The assessment becomes read-only for everyone.',
      'The request closes.',
      'Each risk takes its decision: 1 accepted, 2 treated.',
      'Next review date: 11 November 2027, the earliest decision review date.',
      'Everyone taking part is told.',
    ]) expect(within(dialog).getByText(item)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Keep round open' })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Release and close' }));
    await waitFor(() => expect(onReleased).toHaveBeenCalledWith(released));
    expect(assessmentActions.releaseAssessmentAction).toHaveBeenCalledWith({ assessmentId: 'a1', roundNumber: 1, lastDecisionId: 'd-3', assignedAnalystName: 'Bob Doe' });
    expect(successToast).toHaveBeenCalledWith('ASM-0042 released. RAR-2026-0042 is closed.');
  });

  /*
   * Code review BW-01, ruling 40 (record 3's amendment of 2026-11-15): a round that holds no decision row (a recall that
   * voided nothing, then a resubmission) serves lastDecisionId null, and release and close sends that null as served, so
   * Strapi takes it while the round still holds no row. The panel no longer refuses it with v1's retired sentence.
   */
  it('sends the served null last decision of a round that holds no decision row, and lands on the released page', async () => {
    const onReleased = vi.fn();
    const released = { documentId: 'a1', assessmentStatus: 'approved' };
    assessmentActions.releaseAssessmentAction.mockResolvedValueOnce({ ok: true, data: released });
    render(<AcceptanceRoundPanel {...props({ round: { ...openSummary(3), lastDecisionId: null }, releaseReady: true, actions: [allowed('recall'), allowed('release-and-close')] })} onReleased={onReleased} />);
    await userEvent.click(screen.getByRole('button', { name: 'Release and close' }));
    const dialog = await screen.findByRole('dialog', { name: 'Release ASM-0042 and close RAR-2026-0042?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Release and close' }));
    await waitFor(() => expect(onReleased).toHaveBeenCalledWith(released));
    expect(assessmentActions.releaseAssessmentAction).toHaveBeenCalledWith({ assessmentId: 'a1', roundNumber: 1, lastDecisionId: null, assignedAnalystName: 'Bob Doe' });
    expect(screen.queryByText('This assessment changed or is not ready for release. Reload and try again.')).not.toBeInTheDocument();
  });

  it('keeps the dialog open with V5’s refusal above its actions', async () => {
    const sentence = 'A decision changed since this page loaded. Refresh the page and check it before releasing.';
    assessmentActions.releaseAssessmentAction.mockResolvedValueOnce({ ok: false, formError: sentence });
    render(<AcceptanceRoundPanel {...ready()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Release and close' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Release and close' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(sentence);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(successToast).not.toHaveBeenCalled();
  });
});

describe('each risk’s read-only Decision group in the paused editor (§5.2; X-45)', () => {
  it('shows the decision-state badge with its named icon, who it waits on and no decision control', async () => {
    render(<RiskDecisionGroup acceptanceState="awaiting-owner" block={{ authority, decisions: [] }} waitsOn="Riley Chen" />);
    expect(await screen.findByRole('heading', { level: 4, name: 'Decision' })).toBeInTheDocument();
    const badge = screen.getByText('Awaiting risk owner');
    expect(badge.querySelector('svg')?.getAttribute('class')).toMatch(/lucide-circle-dot/);
    expect(screen.getByText('Waits on Riley Chen')).toBeInTheDocument();
    /* The Prepare action's name carries the risk number (Accessibility contract 2.4.6), so its absence is checked with or without it. */
    for (const name of [/^Accept$/, /^Treat$/, /^Prepare (decision|proposal|exception decision)( on .+)?$/, /^Propose$/, /^Approve decision$/]) {
      expect(screen.queryByRole('button', { name }), String(name)).not.toBeInTheDocument();
      expect(screen.queryByRole('radio', { name }), String(name)).not.toBeInTheDocument();
    }
  });

  it('shows a decided risk’s decision through the one decision record', async () => {
    render(<RiskDecisionGroup acceptanceState="decided" block={{ authority, decisions: [decide('d-1', 'R-1', 'Accept')] }} waitsOn={null} />);
    expect(await screen.findAllByRole('heading', { level: 4, name: 'Decision' })).toHaveLength(1);
    expect(screen.getByText('Decided').querySelector('svg')?.getAttribute('class')).toMatch(/lucide-circle-check-big/);
    expect(screen.getByText('Riley Chen · Risk owner')).toBeInTheDocument();
    expect(screen.queryByText(/^Waits on/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Accept$/ })).not.toBeInTheDocument();
  });

  it('keeps the acceptance fixtures’ empty round for a page with no round open', () => {
    expect(analystAcceptanceFacts.acceptanceRound.current).toBeNull();
  });
});

/* 17.1-14 Task 2 (17.1-UI-SPEC §2.2, §5.1, §5.3, §12 V3; D-25, D-40; X-47; Orchestrator amendments 1 and 4). */
describe('recall with a reason participants will see (§5.3)', () => {
  const reason = 'R-2 needs a new control.';
  const openRecall = async () => {
    await userEvent.click(screen.getByRole('button', { name: 'Recall round 1' }));
    return screen.findByRole('dialog', { name: 'Recall acceptance round 1?' });
  };

  it('opens the governance dialog with §5.3’s body and a required reason, checked on confirm', async () => {
    render(<AcceptanceRoundPanel {...props()} />);
    const dialog = await openRecall();
    expect(dialog).toHaveTextContent('The people deciding can’t act in round 1 once it’s recalled. Decisions already recorded stand only while their risks stay unchanged. You’ll mark the assessment reviewed again before you submit.');
    const field = within(dialog).getByRole('textbox', { name: 'Reason (participants will see this)' });
    expect(field).toBeRequired();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Recall round 1' }));
    expect(within(dialog).getByText('Give a reason for recalling the round.')).toBeInTheDocument();
    expect(field).toHaveFocus();
    await userEvent.click(field);
    await userEvent.paste('x'.repeat(501));
    await userEvent.tab();
    expect(within(dialog).getByText('Keep the reason to 500 characters or fewer.')).toBeInTheDocument();
    expect(acceptanceActions.recallAcceptanceRoundAction).not.toHaveBeenCalled();
    expect(within(dialog).getByRole('button', { name: 'Keep round open' })).toBeInTheDocument();
  });

  it('keeps the reason when Escape closes the dialog', async () => {
    render(<AcceptanceRoundPanel {...props()} />);
    let dialog = await openRecall();
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Reason (participants will see this)' }), reason);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    dialog = await openRecall();
    expect(within(dialog).getByRole('textbox', { name: 'Reason (participants will see this)' })).toHaveValue(reason);
  });

  it('recalls the round, says editing reopens, and hands the recalled round to the editor', async () => {
    const onRecalled = vi.fn();
    const recalled = { ...round1, closedAt: '2026-11-12T01:00:00.000Z', closedBy: bob, outcome: 'recalled', outcomeReason: reason };
    acceptanceActions.recallAcceptanceRoundAction.mockResolvedValueOnce({ ok: true, data: recalled });
    render(<AcceptanceRoundPanel {...props({ onRecalled })} />);
    const dialog = await openRecall();
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Reason (participants will see this)' }), reason);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Recall round 1' }));
    await waitFor(() => expect(onRecalled).toHaveBeenCalledWith(recalled));
    expect(acceptanceActions.recallAcceptanceRoundAction).toHaveBeenCalledWith({ assessmentId: 'a1', requestId: 'req1', roundNumber: 1, reason, assignedAnalystName: 'Bob Doe' });
    expect(successToast).toHaveBeenCalledWith('Acceptance round 1 recalled. You can edit the assessment again.');
  });

  it('shows V3’s refusal and keeps the reason', async () => {
    acceptanceActions.recallAcceptanceRoundAction.mockResolvedValueOnce({ ok: false, kind: 'blocked', status: 409, reason: 'ACCEPTANCE_ROUND_NOT_OPEN', message: 'Acceptance round 1 has already ended. Refresh the page to see where it stands.' });
    render(<AcceptanceRoundPanel {...props()} />);
    const dialog = await openRecall();
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Reason (participants will see this)' }), reason);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Recall round 1' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Acceptance round 1 has already ended. Refresh the page to see where it stands.');
    expect(within(dialog).getByRole('textbox', { name: 'Reason (participants will see this)' })).toHaveValue(reason);
  });

  it('names the peer approval asked again when the policy needs one', async () => {
    render(<AcceptanceRoundPanel {...props({ peerApprovalRequired: true })} />);
    expect(await openRecall()).toHaveTextContent('You’ll mark the assessment reviewed again, and ask for peer approval again, before you submit.');
  });
});

describe('earlier rounds (§5.1; X-36)', () => {
  it('lists each earlier round with its dates and recall reason once the toggle opens it', async () => {
    const round2 = { ...round1, number: 2 };
    const recalled = { ...round1, closedAt: '2026-11-12T01:00:00.000Z', closedBy: bob, outcome: 'recalled', outcomeReason: 'R-2 needs a new control.' };
    acceptanceActions.readAcceptanceRoundsAction.mockResolvedValueOnce({ ok: true, data: { rounds: [round2, recalled], decisions: [] } });
    render(<AcceptanceRoundPanel {...props({ round: { ...openSummary(1), current: round2, latest: round2 } })} />);
    const toggle = screen.getByRole('button', { name: 'Earlier rounds (1)' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const line = await screen.findByText(/^Acceptance round 1 ·/);
    expect(line).toHaveTextContent(/^Acceptance round 1 · .+ to .+ · Recalled: “R-2 needs a new control\.”$/);
    expect(acceptanceActions.readAcceptanceRoundsAction).toHaveBeenCalledWith({ assessmentId: 'a1' });
  });

  it('offers no toggle in the first round', () => {
    render(<AcceptanceRoundPanel {...props()} />);
    expect(screen.queryByRole('button', { name: /^Earlier rounds/ })).not.toBeInTheDocument();
  });
});

describe('between rounds: what a resubmission voids (§2.2; X-47)', () => {
  it('says a standing decision stands if the analyst submits again', async () => {
    render(<RiskDecisionOutlook outlook={{ stands: true, decidedBy: riley, roundNumber: 1 }} />);
    expect(await screen.findByText('Riley Chen’s decision from round 1 stands if you submit again.')).toBeInTheDocument();
    expect(screen.queryByText('Will be decided again')).not.toBeInTheDocument();
  });

  it('marks a changed risk Will be decided again, with its line', async () => {
    render(<RiskDecisionOutlook outlook={{ stands: false, decidedBy: riley, roundNumber: 1 }} />);
    const badge = await screen.findByText('Will be decided again');
    expect(badge).toHaveAttribute('data-tone', 'warning');
    expect(badge.querySelector('svg')?.getAttribute('class')).toMatch(/lucide-rotate-ccw/);
    expect(screen.getByText('Changed since Riley Chen decided in round 1: they will decide again.')).toBeInTheDocument();
  });

  /* 17.2-13 Task 4 (§8; F-W2): the badge gains Show what changed, the server's comparison of the standing act with now. */
  it('offers Show what changed beside Will be decided again, loading the comparison on demand', async () => {
    const user = userEvent.setup();
    const comparison = { nothingChanged: false, fields: [{ key: 'treatmentPlan', state: 'changed' as const, before: 'Old plan.', after: 'New plan.' }], controlImplementations: [] };
    acceptanceActions.readAcceptanceRoundsAction.mockResolvedValueOnce({ ok: true, data: { rounds: [], decisions: [{ id: 'd-1', riskId: 'risk-1', roundNumber: 1, act: 'decide', comparison }] } });
    render(<RiskDecisionOutlook assessmentId="a1" outlook={{ stands: false, decidedBy: riley, roundNumber: 1 }} riskId="risk-1" />);
    await screen.findByText('Will be decided again');
    await user.click(await screen.findByRole('button', { name: 'Show what changed' }));
    expect(await screen.findByRole('columnheader', { name: 'As decided' })).toBeInTheDocument();
    expect(screen.getAllByText('New plan.').length).toBeGreaterThan(0);
    expect(acceptanceActions.readAcceptanceRoundsAction).toHaveBeenCalledWith({ assessmentId: 'a1' });
  });

  it('renders nothing for a risk with no recorded decision', async () => {
    const { container } = render(<RiskDecisionOutlook outlook={null} />);
    await waitFor(() => expect(container.querySelector('[role="status"]')).toBeNull());
    expect(container).toBeEmptyDOMElement();
  });
});

/* 17.1-14 Task 3 (17.1-UI-SPEC §2.6, §4, §13; D-15 to D-17, D-63): executive approvers in Participants, the sheet and the Risk form. */
const approverRisks: ApproverRisk[] = [
  { documentId: 'R-1', riskNumber: 'R-1', riskStatement: 'Portal takeover', riskOwner: 'riley-id', executiveApprover: jane, needsApprover: true },
  { documentId: 'R-2', riskNumber: 'R-2', riskStatement: 'Card data leak', riskOwner: 'riley-id', executiveApprover: null, needsApprover: true },
  { documentId: 'R-3', riskNumber: 'R-3', riskStatement: 'Ransomware', riskOwner: 'jane-id', executiveApprover: null, needsApprover: true },
  { documentId: 'R-4', riskNumber: 'R-4', riskStatement: 'Weak passwords', riskOwner: 'riley-id', executiveApprover: null, needsApprover: false },
];

describe('executive approvers in Participants (§4)', () => {
  const participants = [
    { documentId: 'riley-id', displayName: 'Riley Chen', parts: ['risk-owner' as const], ownedRiskCount: 3, responseStatus: null, submittedAt: null },
    { documentId: 'jane-id', displayName: 'Jane Doe', parts: ['risk-owner' as const, 'executive-approver' as const], ownedRiskCount: 1, responseStatus: null, submittedAt: null },
  ];
  const renderSection = (onOpen = vi.fn(), allowed = true, risks: ApproverRisk[] = approverRisks) => render(
    <ParticipantsSection
      approvers={{ allowed, onOpen, overlay: null, pending: false, risks }}
      densityUserId="bob-id"
      nomination={{ allowed, line: null }}
      onOpenNomination={vi.fn()}
      overlay={null}
      ownerNames={{ 'riley-id': 'Riley Chen', 'jane-id': 'Jane Doe' }}
      participants={participants}
      pending={false}
      risks={risks.map(({ documentId, riskNumber, riskStatement, riskOwner }) => ({ documentId, riskNumber, riskStatement, riskOwner }))}
      roundNumber={null}
      stage="not-shared"
    />,
  );

  /* 17.1-UI-SPEC amendment 11 (ruling 45; code review WL-09): the action's on-demand skeleton names what is loading. */
  it('announces the approver action’s skeleton as Loading the executive approver action', async () => {
    renderSection();
    expect(screen.getByRole('status', { name: 'Loading the executive approver action' })).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Loading' })).not.toBeInTheDocument();
    await screen.findByRole('button', { name: 'Set one executive approver for every risk that needs one' });
  });

  it('lists the approver with the part and the Approves column, and the coverage over the risks that need an executive approver', async () => {
    const onOpen = vi.fn();
    renderSection(onOpen);
    expect(screen.getByRole('columnheader', { name: 'Approves' })).toBeInTheDocument();
    const jane = screen.getByRole('rowheader', { name: 'Jane Doe' }).closest('tr')!;
    expect(within(jane).getByText('Risk owner · Executive approver')).toBeInTheDocument();
    expect(within(jane).getAllByRole('cell').at(-1)).toHaveTextContent('1');
    expect(await screen.findByText('1 of 3 risks that need an executive approver have one')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '2 without an executive approver' }));
    expect(onOpen).toHaveBeenLastCalledWith('selected', ['R-2', 'R-3']);
    const action = await screen.findByRole('button', { name: 'Set one executive approver for every risk that needs one' });
    await userEvent.click(action);
    expect(onOpen).toHaveBeenLastCalledWith('every', []);
    /* Ruling 31: the long action wraps at 375 px and grows with its lines, rather than widening the page. */
    expect(action).toHaveClass('whitespace-normal', 'h-auto');
    expect(action).not.toHaveClass('whitespace-nowrap');
  });

  /*
   * Code review WL-04 (§4: the table adds people with the part Executive approver): while an owner nomination is pending,
   * nobody's served Executive approver part or row is dropped. (A newly named approver who is not yet a participant is
   * counted by the coverage line at once and joins the table at the page's next read: ruling 30's editor budget.)
   */
  it('keeps the executive approvers’ part and rows while owners change', async () => {
    const withSam = [...participants, { documentId: 'sam-id', displayName: 'Sam Reyes', parts: ['executive-approver' as const], ownedRiskCount: 0, responseStatus: null, submittedAt: null }];
    const risks = approverRisks.map(({ documentId, riskNumber, riskStatement, riskOwner }) => ({ documentId, riskNumber, riskStatement, riskOwner }));
    const section = (overlay: Record<string, string | null> | null, approverOverlay: Record<string, { documentId: string; displayName: string } | null> | null) => (
      <ParticipantsSection
        approvers={{ allowed: true, onOpen: vi.fn(), overlay: approverOverlay, pending: approverOverlay !== null, risks: [{ ...approverRisks[0]!, executiveApprover: sam }, ...approverRisks.slice(1)] }}
        densityUserId="bob-id"
        nomination={{ allowed: true, line: null }}
        onOpenNomination={vi.fn()}
        overlay={overlay}
        ownerNames={{ 'riley-id': 'Riley Chen', 'jane-id': 'Jane Doe', 'sam-id': 'Sam Reyes' }}
        participants={withSam}
        pending={overlay !== null}
        risks={risks}
        roundNumber={null}
        stage="not-shared"
      />
    );
    const view = render(section({ 'R-3': 'riley-id' }, null));
    const jane = screen.getByRole('rowheader', { name: 'Jane Doe' }).closest('tr')!;
    expect(within(jane).getByText('Executive approver')).toBeInTheDocument();
    const samRow = screen.getByRole('rowheader', { name: 'Sam Reyes' }).closest('tr')!;
    expect(within(samRow).getByText('Executive approver')).toBeInTheDocument();
    expect(within(samRow).getAllByRole('cell').at(-1)).toHaveTextContent('1');
    view.unmount();

    /*
     * 17.2-13 (WL-04; 17.2-PLAN-CHECK ruling 9): while a naming is pending, a newly named approver who is not yet a
     * participant shows as a pending Executive approver row with what they approve, as a newly named owner does. The
     * row's work loads with the naming's import(), so it shows once that module is in.
     */
    const alex = { documentId: 'alex-id', displayName: 'Alex Kim' };
    render(section(null, { 'R-2': alex }));
    const alexRow = (await screen.findByRole('rowheader', { name: 'Alex Kim' })).closest('tr')!;
    expect(within(alexRow).getByText('Executive approver')).toBeInTheDocument();
    expect(within(alexRow).getAllByRole('cell').at(-1)).toHaveTextContent('1');
  });

  /* 22-26 (amendment 9; P21-E10): the count follows the served needsApprover, so a Moderate risk the appetite gives one counts. */
  it('counts a Moderate risk whose served rating needs an executive approver, in the appetite’s words', async () => {
    renderSection(vi.fn(), true, [
      { documentId: 'R-5', riskNumber: 'R-5', riskStatement: 'Moderate under approval', riskOwner: 'riley-id', executiveApprover: jane, needsApprover: true },
      { documentId: 'R-6', riskNumber: 'R-6', riskStatement: 'Moderate without approval', riskOwner: 'riley-id', executiveApprover: null, needsApprover: true },
      { documentId: 'R-7', riskNumber: 'R-7', riskStatement: 'Low owner decision', riskOwner: 'riley-id', executiveApprover: null, needsApprover: false },
    ]);
    expect(await screen.findByText('1 of 2 risks that need an executive approver have one')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '1 without an executive approver' })).toBeInTheDocument();
  });

  it('offers no approver action where nomination is not allowed', async () => {
    renderSection(vi.fn(), false);
    expect(await screen.findByText('1 of 3 risks that need an executive approver have one')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Set one executive approver for every risk that needs one' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '2 without an executive approver' })).not.toBeInTheDocument();
  });
});

describe('the executive approver sheet (§4)', () => {
  const searchOwners = vi.fn(async () => ({ ok: true as const, data: [sam, riley] }));
  const notEligible = () => (person: { documentId: string }) => (person.documentId === 'riley-id' ? 'Risk owner of this risk - can’t approve it' : null);
  const sheet = (overrides: Partial<Parameters<typeof ExecutiveApproverSheet>[0]> = {}) => (
    <ExecutiveApproverSheet
      assessmentId="a1"
      initialMode="every"
      initialRiskIds={[]}
      notEligibleFor={notEligible}
      onApply={vi.fn()}
      onOpenChange={vi.fn()}
      open
      ownerKey="bob-id"
      risks={approverRisks.filter((risk) => risk.needsApprover)}
      searchOwners={searchOwners}
      suggested={{ label: 'On this request', people: [riley] }}
      {...overrides}
    />
  );

  it('lists only the risks that need one and applies the chosen person to them', async () => {
    const onApply = vi.fn();
    render(sheet({ onApply }));
    const dialog = screen.getByRole('dialog', { name: 'Set executive approvers' });
    expect(within(dialog).getByRole('radio', { name: 'Every risk that needs an executive approver (3)' })).toBeChecked();
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Selected risks' }));
    expect(within(dialog).getByText('Approver: Jane Doe')).toBeInTheDocument();
    expect(within(dialog).getAllByText('No approver')).toHaveLength(2);
    expect(within(dialog).queryByText(/R-4/)).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Every risk that needs an executive approver (3)' }));
    const picker = within(dialog).getByRole('combobox', { name: 'Executive approver' });
    expect(within(dialog).getByText('Approves the risk owner’s decision or decides the risk, as the risk appetite asks. Type at least 2 letters of a name.')).toBeInTheDocument();
    /* The picker needs two letters (its hint says so): one letter sends no search. */
    searchOwners.mockClear();
    await userEvent.type(picker, 'S');
    await new Promise((resolve) => { setTimeout(resolve, 400); });
    expect(searchOwners).not.toHaveBeenCalled();
    await userEvent.type(picker, 'a');
    const riley = await screen.findByRole('option', { name: /Riley Chen/ });
    expect(riley).toHaveAttribute('aria-disabled', 'true');
    expect(riley).toHaveTextContent('Risk owner of this risk - can’t approve it');
    await userEvent.click(await screen.findByRole('option', { name: /Sam Reyes/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Set Sam Reyes as executive approver of 3 risks' }));
    expect(onApply).toHaveBeenCalledWith(sam, ['R-1', 'R-2', 'R-3']);
  });

  it('refuses to apply without a person or a risk, with §4’s field errors', async () => {
    const onApply = vi.fn();
    render(sheet({ onApply, initialMode: 'selected' }));
    const dialog = screen.getByRole('dialog', { name: 'Set executive approvers' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Set executive approver' }));
    expect(within(dialog).getByText('Choose an executive approver.')).toBeInTheDocument();
    expect(within(dialog).getByText('Choose at least one risk.')).toBeInTheDocument();
    expect(onApply).not.toHaveBeenCalled();
  });

  /*
   * Code review WA-04: the not-eligible captions follow the risks chosen now, not the ones the sheet opened with. Jane owns
   * R-3 only, so she can approve R-2, and can't approve every risk.
   */
  describe('captions that follow the risks chosen now', () => {
    const ownerCaption = 'Risk owner of this risk - can’t approve it';
    const notEligibleFor = (riskOwnerIds: readonly (string | null)[]) => (person: { documentId: string }) => (riskOwnerIds.includes(person.documentId) ? ownerCaption : null);
    const searchJane = vi.fn(async () => ({ ok: true as const, data: [jane] }));

    it('lets the analyst choose a risk owner for a risk they do not own after narrowing Every to Selected risks', async () => {
      const onApply = vi.fn();
      render(sheet({ onApply, searchOwners: searchJane, notEligibleFor }));
      const dialog = screen.getByRole('dialog', { name: 'Set executive approvers' });
      await userEvent.click(within(dialog).getByRole('radio', { name: 'Selected risks' }));
      await userEvent.click(within(dialog).getByRole('checkbox', { name: /R-2/ }));
      await userEvent.type(within(dialog).getByRole('combobox', { name: 'Executive approver' }), 'Ja');
      const option = await screen.findByRole('option', { name: /Jane Doe/ });
      expect(option).not.toHaveAttribute('aria-disabled', 'true');
      expect(option).not.toHaveTextContent(ownerCaption);
      await userEvent.click(option);
      await userEvent.click(within(dialog).getByRole('button', { name: 'Set Jane Doe as executive approver of 1 risk' }));
      expect(onApply).toHaveBeenCalledWith(jane, ['R-2']);
    });

    it('captions a risk owner once the analyst widens the figure’s risks to every risk', async () => {
      render(sheet({ initialMode: 'selected', initialRiskIds: ['R-2'], searchOwners: searchJane, notEligibleFor }));
      const dialog = screen.getByRole('dialog', { name: 'Set executive approvers' });
      await userEvent.click(within(dialog).getByRole('radio', { name: 'Every risk that needs an executive approver (3)' }));
      await userEvent.type(within(dialog).getByRole('combobox', { name: 'Executive approver' }), 'Ja');
      const option = await screen.findByRole('option', { name: /Jane Doe/ });
      expect(option).toHaveAttribute('aria-disabled', 'true');
      expect(option).toHaveTextContent(ownerCaption);
    });
  });

  it('opens with the risks the figure link chose', () => {
    render(sheet({ initialMode: 'selected', initialRiskIds: ['R-2', 'R-3'] }));
    expect(screen.getByRole('checkbox', { name: /R-2/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /R-1/ })).not.toBeChecked();
  });

  it('says no risk needs an executive approver when the appetite asks for none at the risks’ ratings', () => {
    render(sheet({ risks: [] }));
    expect(screen.getByText('No risk needs an executive approver')).toBeInTheDocument();
    expect(screen.getByText('The risk appetite doesn’t ask for one at these risks’ residual ratings.')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Executive approver' })).not.toBeInTheDocument();
  });
});

describe('naming executive approvers at once, with Undo (§4; X-14)', () => {
  const hook = () => renderHook(() => useExecutiveApproverNaming({ assessmentId: 'a1', requestId: 'req1', risks: approverRisks }));

  it('applies at once, confirms with Undo, and Undo replays the previous approvers', async () => {
    acceptanceActions.setExecutiveApproversAction
      .mockResolvedValueOnce({ ok: true, data: { applied: [{ riskId: 'R-1', previousApproverId: 'jane-id', approverId: 'sam-id' }, { riskId: 'R-2', previousApproverId: null, approverId: 'sam-id' }], unchanged: [] } })
      .mockResolvedValueOnce({ ok: true, data: { applied: [{ riskId: 'R-1', previousApproverId: 'sam-id', approverId: 'jane-id' }, { riskId: 'R-2', previousApproverId: 'sam-id', approverId: null }], unchanged: [] } });
    const { result } = hook();
    await act(async () => { await result.current.apply(sam, ['R-1', 'R-2']); });
    expect(acceptanceActions.setExecutiveApproversAction).toHaveBeenCalledWith({
      assessmentId: 'a1', requestId: 'req1', items: [{ riskId: 'R-1', approverId: 'sam-id' }, { riskId: 'R-2', approverId: 'sam-id' }], approverName: 'Sam Reyes',
      riskNumbers: { 'R-1': 'R-1', 'R-2': 'R-2', 'R-3': 'R-3', 'R-4': 'R-4' },
    });
    expect(successToast).toHaveBeenCalledWith('Sam Reyes is now the executive approver of 2 risks.', { action: expect.objectContaining({ label: 'Undo' }) });
    const undo = successToast.mock.calls[0]![1].action;
    await act(async () => { undo.onClick(); });
    await waitFor(() => expect(acceptanceActions.setExecutiveApproversAction).toHaveBeenLastCalledWith(expect.objectContaining({ items: [{ riskId: 'R-1', approverId: 'jane-id' }, { riskId: 'R-2', approverId: null }] })));
    await waitFor(() => expect(successToast).toHaveBeenLastCalledWith('Executive approvers restored.'));
  });

  it('says so when every risk already had that approver, and rolls back with V2 on a refusal', async () => {
    const info = vi.spyOn(toast, 'info').mockImplementation(() => 'info');
    const error = vi.spyOn(toast, 'error').mockImplementation(() => 'error');
    acceptanceActions.setExecutiveApproversAction
      .mockResolvedValueOnce({ ok: true, data: { applied: [], unchanged: [{ riskId: 'R-1' }] } })
      .mockResolvedValueOnce({ ok: false, kind: 'field', status: 409, reason: 'EXECUTIVE_APPROVER_NOT_ELIGIBLE', message: 'Sam Reyes can’t approve R-1: risk owner of this risk. Choose someone else.' });
    const { result } = hook();
    await act(async () => { await result.current.apply(jane, ['R-1']); });
    expect(info).toHaveBeenCalledWith('Jane Doe already approves that risk.');
    await act(async () => { await result.current.apply(sam, ['R-1']); });
    expect(error).toHaveBeenCalledWith('Sam Reyes can’t approve R-1: risk owner of this risk. Choose someone else.', expect.anything());
    expect(result.current.overlay).toBeNull();
  });
});

describe('the Risk form’s Executive approver field (§2.6; X-40)', () => {
  const options = { riskTypes: [], users: [jane, sam], requestSystems: [], requestAssets: [], relationLabels: {}, searchSystems: vi.fn(), searchAssets: vi.fn() };
  const highRisk = { documentId: 'R-1', riskNumber: 'R-1', riskStatement: 'Portal takeover', inherentRating: 'High', residualRating: 'High', riskOwner: 'riley-id' } as unknown as AnalystRisk;
  const searchOwners = vi.fn(async () => ({ ok: true as const, data: [sam] }));
  /* 22-26 (WD-11): the residual ratings the served appetite gives an executive approver; the default appetite's are ['High', 'Critical']. */
  const approver = (current: typeof jane | null, required = true, neededAt: readonly ('Low' | 'Moderate' | 'High' | 'Critical')[] = ['High', 'Critical']) => ({ required, current, neededAt, notEligibleFor: () => () => null, suggested: { label: 'On this request', people: [] } });

  /* Ruling 31: the recommendation's two long segments stack below 768 px. */
  it('stacks the recommendation’s segments below md', () => {
    render(<RiskEditor approver={approver(null, false)} assessmentId="a1" mode="edit" options={options} risk={highRisk} searchOwners={searchOwners} />);
    expect(screen.getByRole('radiogroup', { name: 'Recommended treatment' })).toHaveClass('grid-flow-row', 'md:grid-flow-col');
  });

  it('shows only where the served rating needs one, with its hint', async () => {
    const view = render(<RiskEditor approver={approver(null, false)} assessmentId="a1" mode="edit" options={options} risk={highRisk} searchOwners={searchOwners} />);
    expect(screen.queryByRole('combobox', { name: 'Executive approver' })).not.toBeInTheDocument();
    view.unmount();
    render(<RiskEditor approver={approver(jane)} assessmentId="a1" mode="edit" options={options} risk={highRisk} searchOwners={searchOwners} />);
    expect(await screen.findByRole('combobox', { name: 'Executive approver' })).toBeInTheDocument();
    expect(screen.getByText('Approves the risk owner’s decision or decides the risk, as the risk appetite asks. Type at least 2 letters of a name.')).toBeInTheDocument();
  });

  it('names the approver a save clears when the rating drops below High, and says so once saved', async () => {
    assessmentActions.updateRiskAction.mockResolvedValueOnce({ ok: true, data: { ...highRisk, residualRating: 'Moderate' } });
    render(<RiskEditor approver={approver(jane)} assessmentId="a1" mode="edit" options={options} risk={highRisk} searchOwners={searchOwners} />);
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Residual rating' }), 'Moderate');
    expect(await screen.findByText('Saving with a Moderate residual rating clears the executive approver, Jane Doe, because the risk appetite doesn’t ask for one at Moderate.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save risk' }));
    await waitFor(() => expect(assessmentActions.updateRiskAction).toHaveBeenCalled());
    expect(assessmentActions.updateRiskAction.mock.calls[0]![0].values).toEqual({ residualRating: 'Moderate' });
    expect(await screen.findByText(/Executive approver cleared\./)).toBeInTheDocument();
  });

  it('says nothing and keeps a newly chosen approver in the save when the served appetite gives the lowered rating an approver (22-26; WD-11)', async () => {
    assessmentActions.updateRiskAction.mockResolvedValueOnce({ ok: true, data: { ...highRisk, residualRating: 'Moderate' } });
    render(<RiskEditor approver={approver(null, true, ['Moderate', 'High', 'Critical'])} assessmentId="a1" mode="edit" options={options} risk={highRisk} searchOwners={searchOwners} />);
    await userEvent.type(await screen.findByRole('combobox', { name: 'Executive approver' }), 'Sa');
    await userEvent.click(await screen.findByRole('option', { name: /Sam Reyes/ }));
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Residual rating' }), 'Moderate');
    expect(screen.queryByText(/clears the executive approver/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save risk' }));
    await waitFor(() => expect(assessmentActions.updateRiskAction).toHaveBeenCalled());
    expect(assessmentActions.updateRiskAction.mock.calls[0]![0].values).toEqual({ residualRating: 'Moderate', executiveApprover: 'sam-id' });
  });

  it('says nothing when a saved approver’s risk moves to a rating the served appetite gives an approver (22-26; WD-11)', async () => {
    render(<RiskEditor approver={approver(jane, true, ['Moderate', 'High', 'Critical'])} assessmentId="a1" mode="edit" options={options} risk={highRisk} searchOwners={searchOwners} />);
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Residual rating' }), 'Moderate');
    expect(screen.queryByText(/clears the executive approver/)).not.toBeInTheDocument();
  });

  it('saves a chosen approver with the Risk, naming them and the risk for V2', async () => {
    assessmentActions.updateRiskAction.mockResolvedValueOnce({ ok: false, formError: 'Sam Reyes can’t approve R-1: peer approver. Choose someone else.' });
    render(<RiskEditor approver={approver(null)} assessmentId="a1" mode="edit" options={options} risk={highRisk} searchOwners={searchOwners} />);
    await userEvent.type(await screen.findByRole('combobox', { name: 'Executive approver' }), 'Sa');
    await userEvent.click(await screen.findByRole('option', { name: /Sam Reyes/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save risk' }));
    await waitFor(() => expect(assessmentActions.updateRiskAction).toHaveBeenCalledWith({ assessmentId: 'a1', riskId: 'R-1', values: { executiveApprover: 'sam-id' }, bases: { executiveApprover: null }, approverName: 'Sam Reyes', riskNumber: 'R-1' }));
    expect(await screen.findByText('Sam Reyes can’t approve R-1: peer approver. Choose someone else.')).toBeInTheDocument();
  });

  /*
   * Code review WA-06: a chosen approver is input the form holds like any field, so the form is unsaved (withdrawal warns,
   * and the AI sections hold Confirm), and a newer served approver does not replace the pick.
   */
  it('counts a chosen approver as unsaved input', async () => {
    const onUnsavedChange = vi.fn();
    render(<RiskEditor approver={approver(jane)} assessmentId="a1" mode="edit" onUnsavedChange={onUnsavedChange} options={options} risk={highRisk} searchOwners={searchOwners} />);
    await userEvent.type(await screen.findByRole('combobox', { name: 'Executive approver' }), 'Sa');
    await userEvent.click(await screen.findByRole('option', { name: /Sam Reyes/ }));
    await waitFor(() => expect(onUnsavedChange).toHaveBeenLastCalledWith(true));
  });

  it('keeps a chosen approver when the page serves a newer one', async () => {
    const view = render(<RiskEditor approver={approver(jane)} assessmentId="a1" mode="edit" options={options} risk={highRisk} searchOwners={searchOwners} />);
    await userEvent.type(await screen.findByRole('combobox', { name: 'Executive approver' }), 'Sa');
    await userEvent.click(await screen.findByRole('option', { name: /Sam Reyes/ }));
    expect(screen.getByText('Selected executive approver: Sam Reyes')).toBeInTheDocument();
    view.rerender(<RiskEditor approver={approver(riley)} assessmentId="a1" mode="edit" options={options} risk={highRisk} searchOwners={searchOwners} />);
    expect(screen.getByText('Selected executive approver: Sam Reyes')).toBeInTheDocument();
  });

  /*
   * Code review WA-10: the captions read the risk owner chosen in the form, which Save risk sends with the approver, and a
   * rating lowered below High drops a newly chosen approver from the save, as it clears a saved one.
   */
  it('captions the risk owner chosen in the form as unable to approve the risk', async () => {
    const caption = 'Risk owner of this risk - can’t approve it';
    const notEligibleFor = (riskOwnerIds: readonly (string | null)[]) => (person: { documentId: string }) => (riskOwnerIds.includes(person.documentId) ? caption : null);
    render(<RiskEditor approver={{ ...approver(null), notEligibleFor }} assessmentId="a1" mode="edit" options={options} risk={highRisk} searchOwners={searchOwners} />);
    await userEvent.type(screen.getByRole('combobox', { name: 'Risk owner' }), 'Sa');
    await userEvent.click(await screen.findByRole('option', { name: /Sam Reyes/ }));
    await userEvent.type(await screen.findByRole('combobox', { name: 'Executive approver' }), 'Sa');
    const option = await screen.findByRole('option', { name: /Sam Reyes/ });
    expect(option).toHaveAttribute('aria-disabled', 'true');
    expect(option).toHaveTextContent(caption);
  });

  it('leaves a newly chosen approver out of a save that lowers the rating below High', async () => {
    assessmentActions.updateRiskAction.mockResolvedValueOnce({ ok: true, data: { ...highRisk, residualRating: 'Moderate' } });
    render(<RiskEditor approver={approver(null)} assessmentId="a1" mode="edit" options={options} risk={highRisk} searchOwners={searchOwners} />);
    await userEvent.type(await screen.findByRole('combobox', { name: 'Executive approver' }), 'Sa');
    await userEvent.click(await screen.findByRole('option', { name: /Sam Reyes/ }));
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Residual rating' }), 'Moderate');
    await userEvent.click(screen.getByRole('button', { name: 'Save risk' }));
    await waitFor(() => expect(assessmentActions.updateRiskAction).toHaveBeenCalled());
    expect(assessmentActions.updateRiskAction.mock.calls[0]![0].values).toEqual({ residualRating: 'Moderate' });
  });
});

/*
 * Phase 17.2 (17.2-13 Task 3; D-12, D-26; 17.2-UI-SPEC §7 and pilot amendment 2; F-W7): when only contest points block
 * release, the analyst round panel says so, links to the open points before the fragment, and lists the served item.
 */
describe('contest points in the release readiness (17.2-13)', () => {
  const contestOnly = {
    ready: false,
    requirements: [
      { scope: 'assessment' as const, key: 'decisionsValid', label: 'Every risk has a valid decision', state: 'met' as const },
      { scope: 'assessment' as const, key: 'noContestPointOpen', label: 'No contest point open', state: 'outstanding' as const, contestPoints: [{ number: 1, targetLabel: 'R-002 · Treatment plan' }] },
    ],
  };

  it('reads Release and close once every contest point is answered, with the open points link and the served item', () => {
    render(<AcceptanceRoundPanel {...props({ round: openSummary(3), releaseReadiness: contestOnly, openContestPoints: 1 })} />);
    expect(screen.getByText(/^Release and close once every contest point is answered\./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '1 open contest point' })).toHaveAttribute('href', '?points=open#contest-points');
    expect(screen.getByText('No contest point open')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Point 1 · R-002 · Treatment plan' })).toHaveAttribute('href', '#point-1');
    /* U-02 (17.2-UI-SPEC Typography): each open point's number in tabular-nums. */
    expect(screen.getByRole('link', { name: 'Point 1 · R-002 · Treatment plan' })).toHaveClass('tabular-nums');
    expect(screen.queryByText('Release and close once every risk has a valid decision.')).not.toBeInTheDocument();
  });

  it('keeps the decisions line while a decision blocks release too, and lists no answered point', () => {
    const both = { ready: false, requirements: [{ scope: 'assessment' as const, key: 'decisionsValid', label: 'Every risk has a valid decision', state: 'outstanding' as const }, contestOnly.requirements[1]!] };
    render(<AcceptanceRoundPanel {...props({ round: openSummary(1), releaseReadiness: both, openContestPoints: 1 })} />);
    expect(screen.getByText('Release and close once every risk has a valid decision.')).toBeInTheDocument();
    expect(screen.queryByText(/^Release and close once every contest point is answered/)).not.toBeInTheDocument();
  });
});
