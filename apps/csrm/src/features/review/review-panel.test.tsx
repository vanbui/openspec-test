import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const actions = vi.hoisted(() => ({
  markReviewedAction: vi.fn(),
  undoReviewAction: vi.fn(),
  listPeerApproversAction: vi.fn(),
  setPeerApproverAction: vi.fn(),
  approveAsPeerAction: vi.fn(),
  submitFinalAssessmentAction: vi.fn(),
}));
const successToast = vi.hoisted(() => vi.fn());
const routerRefresh = vi.hoisted(() => vi.fn());
vi.mock('./review-actions', () => actions);
/* 22-30 (D-11; §6.7): readiness's Clear names the executive approver through the acceptance batch action. */
const acceptance = vi.hoisted(() => ({ setExecutiveApproversAction: vi.fn() }));
vi.mock('@/features/acceptance/acceptance-actions', () => acceptance);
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

import { analystAcceptanceFacts } from '@/test/analyst-acceptance-fixtures';

import type { AllowedAction, AssessmentReviewState } from './review-domain';
import { PeerApprovalSection, type PeerApprovalSectionProps } from './peer-approval';
import { ReviewPanel, type ReviewPanelProps } from './review-panel';

const bob = { documentId: 'bob-id', displayName: 'Bob Doe' };
const notReviewed = analystAcceptanceFacts.review as unknown as AssessmentReviewState;
const reviewedAt = '2026-11-14T01:00:00.000Z';
const current: AssessmentReviewState = { ...notReviewed, state: 'current', reviewedAt, reviewedBy: bob };
const allowed = (action: AllowedAction['action']): AllowedAction => ({ action, allowed: true, reason: null });
const refused = (action: AllowedAction['action'], reason: NonNullable<AllowedAction['reason']>): AllowedAction => ({ action, allowed: false, reason });

const readiness = {
  ready: false,
  requirements: [
    { scope: 'assessment' as const, key: 'summary', label: 'Summary', state: 'met' as const },
    { scope: 'risk' as const, key: 'riskStatement', label: 'Risk statement', state: 'met' as const, riskNumber: 'RSK-1', destination: 'risk-r1' },
    { scope: 'assessment' as const, key: 'reviewCurrent', label: 'Marked reviewed', state: 'outstanding' as const, destination: 'review-and-submit' },
  ],
};

function props(overrides: Partial<ReviewPanelProps> = {}): ReviewPanelProps {
  return {
    assessmentId: 'a1',
    assessmentNumber: 'ASM-0042',
    requestId: 'req1',
    ownerKey: 'bob-id',
    review: notReviewed,
    submissionReadiness: readiness,
    actions: [allowed('mark-reviewed'), refused('ask-peer', 'REVIEW_NOT_READY'), refused('submit', 'SUBMISSION_NOT_READY')],
    acceptanceRound: analystAcceptanceFacts.acceptanceRound,
    assignedAnalystName: 'Bob Doe',
    viewer: bob,
    participants: [],
    risks: [],
    ...overrides,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolver) => { resolve = resolver; });
  return { promise, resolve };
}

beforeEach(() => {
  for (const mock of Object.values(actions)) mock.mockReset();
  successToast.mockReset();
  routerRefresh.mockReset();
});
afterEach(() => vi.restoreAllMocks());

const stepByTitle = (title: string) => screen.getByRole('heading', { level: 3, name: title }).closest('li') as HTMLElement;

/* 17.1-UI-SPEC §2.1 (D-05, D-06, D-19, D-62, D-63; X-43): the panel, its readiness, its steps and Mark reviewed. */
describe('the Review and submit panel (§2.1)', () => {
  it('renders its heading, description, served readiness and the ordered steps', () => {
    render(<ReviewPanel {...props()} />);
    const heading = screen.getByRole('heading', { level: 2, name: 'Review and submit' });
    expect(heading).toHaveAttribute('id', 'review-and-submit');
    expect(heading).toHaveAttribute('tabindex', '-1');
    expect(screen.getByText('Mark the assessment reviewed once it’s complete, then submit it so each risk owner decides their risks. Editing pauses while they decide.')).toBeInTheDocument();
    expect(screen.getByText('2 of 3 requirements met')).toBeInTheDocument();
    const steps = screen.getByRole('list', { name: 'Steps' });
    expect(steps.tagName).toBe('OL');
    expect(within(steps).getAllByRole('heading', { level: 3 }).map((step) => step.textContent)).toEqual(['Review', 'Submit']);
    expect(within(stepByTitle('Review')).getByText('Not reviewed')).toBeInTheDocument();
    expect(within(stepByTitle('Submit')).getByText('Submit once every requirement is met.')).toBeInTheDocument();
    expect(screen.getAllByRole('button').filter((button) => button.dataset.emphasis === 'primary')).toHaveLength(1);
  });

  it('applies Mark reviewed at once, confirms it with an Undo toast, and keeps focus on the step', async () => {
    const user = userEvent.setup();
    const sent = deferred<unknown>();
    actions.markReviewedAction.mockReturnValue(sent.promise);
    render(<ReviewPanel {...props()} />);
    await user.click(screen.getByRole('button', { name: 'Mark reviewed' }));
    expect(within(stepByTitle('Review')).getByText('Reviewed')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Review' })).toHaveFocus();
    expect(actions.markReviewedAction).toHaveBeenCalledWith({ assessmentId: 'a1', requestId: 'req1', assignedAnalystName: 'Bob Doe' });
    await act(async () => { sent.resolve({ ok: true, data: current }); });
    expect(successToast).toHaveBeenCalledWith('ASM-0042 marked reviewed.', { action: expect.objectContaining({ label: 'Undo' }) });
    expect(within(stepByTitle('Review')).getByText('Reviewed')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark reviewed' })).not.toBeInTheDocument();
  });

  it('rolls back a refused Mark reviewed and shows V1’s sentence', async () => {
    const user = userEvent.setup();
    const error = vi.spyOn(toast, 'error');
    const message = 'This assessment can’t be marked reviewed yet: Summary. The checklist shows what’s outstanding.';
    actions.markReviewedAction.mockResolvedValue({ ok: false, kind: 'blocked', status: 409, reason: 'REVIEW_NOT_READY', message });
    render(<ReviewPanel {...props()} />);
    await user.click(screen.getByRole('button', { name: 'Mark reviewed' }));
    await waitFor(() => expect(error).toHaveBeenCalledWith(message, expect.objectContaining({ action: expect.objectContaining({ label: 'Refresh page' }) })));
    expect(within(stepByTitle('Review')).getByText('Not reviewed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mark reviewed' })).toBeInTheDocument();
  });

  it('withdraws the review with Undo and confirms Review undone.', async () => {
    const user = userEvent.setup();
    actions.markReviewedAction.mockResolvedValue({ ok: true, data: current });
    actions.undoReviewAction.mockResolvedValue({ ok: true, data: { ...current, state: 'withdrawn', withdrawal: { at: reviewedAt, by: bob, edit: null } } });
    render(<ReviewPanel {...props()} />);
    await user.click(screen.getByRole('button', { name: 'Mark reviewed' }));
    await waitFor(() => expect(successToast).toHaveBeenCalledTimes(1));
    const [, { action }] = successToast.mock.calls[0] as [string, { action: { onClick: () => void } }];
    await act(async () => { action.onClick(); });
    expect(actions.undoReviewAction).toHaveBeenCalledWith({ assessmentId: 'a1', requestId: 'req1', reviewedAt });
    await waitFor(() => expect(successToast).toHaveBeenLastCalledWith('Review undone.'));
    expect(screen.getByRole('button', { name: 'Mark reviewed' })).toBeInTheDocument();
  });

  it('offers Submit final assessment as the one primary once the review is current', () => {
    render(<ReviewPanel {...props({ review: current, submissionReadiness: { ...readiness, ready: true }, actions: [refused('mark-reviewed', 'REVIEW_NOT_READY'), refused('ask-peer', 'REVIEW_NOT_READY'), allowed('submit')] })} />);
    expect(screen.getByText('Ready to submit')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Submit final assessment' })).toHaveAttribute('data-emphasis', 'primary');
    expect(screen.getByText('No peer approval needed: no residual risk is Critical.')).toBeInTheDocument();
    expect(within(stepByTitle('Review')).getByText((_, element) => element?.tagName === 'P' && /^Reviewed .+ by Bob Doe$/.test(element.textContent ?? ''))).toBeInTheDocument();
  });
});

/* 17.1-UI-SPEC §2.1, §2.2 and §2.5 (D-08 to D-10, D-56, D-57): changed since review, its figure link, and who may act. */
describe('changed since review and who may act (§2.1, §2.5)', () => {
  const riley = { documentId: 'riley-id', displayName: 'Riley Chen' };
  const withdrawn: AssessmentReviewState = {
    ...current,
    state: 'withdrawn',
    withdrawal: { at: '2026-11-14T03:00:00.000Z', by: riley, edit: { target: 'risk', riskId: 'r2', riskNumber: 'RSK-2', kind: 'fields' } },
    changed: { assessmentChanged: true, changedRiskNumbers: ['RSK-2'], addedRiskNumbers: [], withdrawnRiskNumbers: [] },
  };

  /* Phase 18 (ruling 11; 18-UI-SPEC pilot amendment 4): the withdrawn line for a table save and an import commit, named and nameless. */
  it.each([
    ['table-saved', riley, /^Riley Chen saved changes in the risk table .+, which withdrew the review\. The first changed risk is RSK-2\.$/],
    ['import-committed', riley, /^Riley Chen imported changes from a spreadsheet .+, which withdrew the review\. The first changed risk is RSK-2\.$/],
    ['table-saved', null, /^Changes saved in the risk table .+ withdrew the review\. The first changed risk is RSK-2\.$/],
    ['import-committed', null, /^Changes imported from a spreadsheet .+ withdrew the review\. The first changed risk is RSK-2\.$/],
  ] as const)('reads a %s withdrawal in pilot amendment 4’s words', (kind, by, line) => {
    render(<ReviewPanel {...props({ review: { ...withdrawn, withdrawal: { at: '2026-11-14T03:00:00.000Z', by, edit: { target: 'risk', riskId: 'r2', riskNumber: 'RSK-2', kind } } } })} />);
    expect(within(stepByTitle('Review')).getByText((_, element) => element?.tagName === 'P' && line.test(element.textContent ?? ''))).toBeInTheDocument();
  });

  it('reads Changed since review with who changed what, links to the changed sections and offers Mark reviewed', () => {
    render(<ReviewPanel {...props({ review: withdrawn })} />);
    const step = stepByTitle('Review');
    expect(within(step).getByText('Changed since review')).toBeInTheDocument();
    expect(within(step).getByText((_, element) => element?.tagName === 'P' && /^Riley Chen changed RSK-2 .+, which withdrew the review\.$/.test(element.textContent ?? ''))).toBeInTheDocument();
    expect(within(step).getByRole('link', { name: '2 changed sections' })).toHaveAttribute('href', '#assessment-details');
    expect(within(step).getByRole('button', { name: 'Mark reviewed' })).toHaveAttribute('data-emphasis', 'primary');
  });

  it('reads Review needed again with the served reason', () => {
    render(<ReviewPanel {...props({ review: { ...current, state: 'reviewed-before-reassignment' } })} />);
    const step = stepByTitle('Review');
    expect(within(step).getByText('Review needed again')).toBeInTheDocument();
    expect(within(step).getByText('Reviewed by Bob Doe before the request was reassigned.')).toBeInTheDocument();
  });

  it('shows another analyst, an unassigned viewer, the requesting analyst and a named risk owner one line and no control', () => {
    const cases: Array<[NonNullable<AllowedAction['reason']>, string | null, string, boolean]> = [
      ['NOT_ASSIGNED_ANALYST', 'Riley Chen', 'Riley Chen, the assigned Security Analyst, marks this assessment reviewed and submits it.', false],
      ['REQUEST_UNASSIGNED', null, 'Pick up this request to review and submit its assessment.', false],
      ['OWN_REQUEST', 'Riley Chen', 'You raised this request, so another Security Analyst reviews, submits and releases its assessment.', true],
      ['ACTOR_IS_RISK_OWNER', 'Riley Chen', 'You’re a risk owner on this assessment, so another Security Analyst edits, reviews, submits and releases it. You can still read it, and decide your risks when asked.', false],
    ];
    for (const [reason, name, text, lock] of cases) {
      const view = render(<ReviewPanel {...props({ assignedAnalystName: name, actions: [refused('mark-reviewed', reason), refused('ask-peer', reason), refused('submit', reason)] })} />);
      const line = screen.getByText(text);
      expect(line.querySelector('svg') !== null, reason).toBe(lock);
      expect(screen.queryAllByRole('button'), reason).toEqual([]);
      expect(screen.queryByText('Mark it reviewed once the other requirements are met.'), reason).not.toBeInTheDocument();
      view.unmount();
    }
  });
});

/* 17.1-UI-SPEC §2.3, §3 and §12 V1 (D-11 to D-14): asking a named colleague, and the colleague's Approve. */
describe('peer approval (§2.3, §3)', () => {
  const riley = { documentId: 'riley-id', displayName: 'Riley Chen' };
  const required = (peer: Partial<AssessmentReviewState['peerApproval']>, base: AssessmentReviewState = current): AssessmentReviewState => ({
    ...base,
    peerApproval: { ...base.peerApproval, state: 'not-asked', required: true, reason: { threshold: 'critical', riskNumbers: ['RSK-1'] }, ...peer },
  });
  const askable = [refused('mark-reviewed', 'REVIEW_NOT_READY'), allowed('ask-peer'), refused('submit', 'PEER_APPROVAL_REQUIRED')];
  const asked = required({ state: 'asked', approver: riley, requestedAt: '2026-11-14T02:00:00.000Z' });

  it('shows Peer approval needed with the served reason and Ask a colleague', () => {
    render(<ReviewPanel {...props({ review: required({}), actions: askable })} />);
    const step = stepByTitle('Peer approval');
    expect(within(step).getByText('Peer approval needed')).toBeInTheDocument();
    expect(within(step).getByText('A second Security Analyst approves this review because 1 risk is Critical: RSK-1.')).toBeInTheDocument();
    expect(within(step).getByRole('button', { name: 'Ask a colleague' })).toHaveAttribute('data-emphasis', 'outline');
  });

  it('opens the picker over the eligible colleagues, searches it and names who can approve when nobody is listed', async () => {
    const user = userEvent.setup();
    actions.listPeerApproversAction.mockResolvedValue({ ok: true, data: [riley] });
    render(<ReviewPanel {...props({ review: required({}), actions: askable })} />);
    await user.click(screen.getByRole('button', { name: 'Ask a colleague' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ask a colleague to approve' });
    expect(await within(dialog).findByRole('radio', { name: 'Riley Chen' })).toBeInTheDocument();
    expect(actions.listPeerApproversAction).toHaveBeenCalledWith({ assessmentId: 'a1' });
    actions.listPeerApproversAction.mockResolvedValue({ ok: true, data: [] });
    await user.type(within(dialog).getByRole('searchbox', { name: 'Search Security Analysts' }), 'Zo');
    expect(await within(dialog).findByText('Only active Security Analysts who didn’t raise this request, aren’t assigned to it, didn’t review it and take no part in it can approve.')).toBeInTheDocument();
    expect(actions.listPeerApproversAction).toHaveBeenLastCalledWith({ assessmentId: 'a1', search: 'Zo' });
  });

  it('asks the chosen colleague at once with an Undo toast, and Undo withdraws the request', async () => {
    const user = userEvent.setup();
    actions.listPeerApproversAction.mockResolvedValue({ ok: true, data: [riley] });
    const sent = deferred<unknown>();
    actions.setPeerApproverAction.mockReturnValueOnce(sent.promise);
    render(<ReviewPanel {...props({ review: required({}), actions: askable })} />);
    await user.click(screen.getByRole('button', { name: 'Ask a colleague' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ask a colleague to approve' });
    await user.click(await within(dialog).findByRole('radio', { name: 'Riley Chen' }));
    await user.click(within(dialog).getByRole('button', { name: 'Ask Riley Chen to approve' }));
    expect(within(stepByTitle('Peer approval')).getByText('Awaiting peer approval')).toBeInTheDocument();
    /* WA-07: the closing picker returns focus to its opener, the step's button, which now reads Ask someone else. */
    await waitFor(() => expect(within(stepByTitle('Peer approval')).getByRole('button', { name: 'Ask someone else' })).toHaveFocus());
    expect(actions.setPeerApproverAction).toHaveBeenCalledWith({ assessmentId: 'a1', requestId: 'req1', approverId: 'riley-id', expectedApproverId: null, approverName: 'Riley Chen', assignedAnalystName: 'Bob Doe' });
    await act(async () => { sent.resolve({ ok: true, data: asked }); });
    expect(within(stepByTitle('Peer approval')).getByText((_, element) => element?.tagName === 'P' && /^Asked Riley Chen .+$/.test(element.textContent ?? ''))).toBeInTheDocument();
    expect(successToast).toHaveBeenCalledWith('Asked Riley Chen to approve.', { action: expect.objectContaining({ label: 'Undo' }) });
    actions.setPeerApproverAction.mockResolvedValueOnce({ ok: true, data: required({}) });
    const [, { action }] = successToast.mock.calls[0] as [string, { action: { onClick: () => void } }];
    await act(async () => { action.onClick(); });
    expect(actions.setPeerApproverAction).toHaveBeenLastCalledWith({ assessmentId: 'a1', requestId: 'req1', approverId: null, expectedApproverId: 'riley-id', approverName: 'Riley Chen', assignedAnalystName: 'Bob Doe' });
    await waitFor(() => expect(successToast).toHaveBeenLastCalledWith('Request to Riley Chen withdrawn.'));
  });

  it('rolls back an ask the server refuses as not eligible, with V1’s field sentence', async () => {
    const user = userEvent.setup();
    const error = vi.spyOn(toast, 'error');
    actions.listPeerApproversAction.mockResolvedValue({ ok: true, data: [riley] });
    actions.setPeerApproverAction.mockResolvedValue({ ok: false, kind: 'field', status: 409, reason: 'PEER_APPROVER_NOT_ELIGIBLE', message: 'Riley Chen can’t approve this assessment. Choose another Security Analyst.' });
    render(<ReviewPanel {...props({ review: required({}), actions: askable })} />);
    await user.click(screen.getByRole('button', { name: 'Ask a colleague' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ask a colleague to approve' });
    await user.click(await within(dialog).findByRole('radio', { name: 'Riley Chen' }));
    await user.click(within(dialog).getByRole('button', { name: 'Ask Riley Chen to approve' }));
    await waitFor(() => expect(error).toHaveBeenCalledWith('Riley Chen can’t approve this assessment. Choose another Security Analyst.', expect.anything()));
    expect(within(stepByTitle('Peer approval')).getByText('Peer approval needed')).toBeInTheDocument();
  });

  it('asks for a fresh approval once the review changed', () => {
    render(<ReviewPanel {...props({ review: required({}, { ...current, state: 'withdrawn' }), actions: [allowed('mark-reviewed'), refused('ask-peer', 'REVIEW_NOT_READY'), refused('submit', 'SUBMISSION_NOT_READY')] })} />);
    expect(within(stepByTitle('Peer approval')).getByText('The review changed, so it needs a fresh approval.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ask a colleague' })).not.toBeInTheDocument();
  });
});

describe('the peer approver’s section (§3)', () => {
  const riley = { documentId: 'riley-id', displayName: 'Riley Chen' };
  const asked: AssessmentReviewState = {
    ...current,
    peerApproval: { state: 'asked', required: true, reason: { threshold: 'critical', riskNumbers: ['RSK-1'] }, approver: riley, requestedAt: '2026-11-14T02:00:00.000Z', approvedAt: null, approvedBy: null },
  };
  const section = (overrides: Partial<PeerApprovalSectionProps> = {}): PeerApprovalSectionProps => ({
    assessmentId: 'a1',
    assessmentNumber: 'ASM-0042',
    requestId: 'req1',
    review: asked,
    actions: [allowed('approve-as-peer')],
    assignedAnalystName: 'Bob Doe',
    viewer: riley,
    criticalRisks: [{ documentId: 'r1', riskNumber: 'RSK-1', riskStatement: 'Payments may be diverted.', residualRating: 'Critical' }],
    notEligibleBecause: null,
    ...overrides,
  });

  it('asks the named colleague to approve, with the Critical risks and Approve', async () => {
    render(<PeerApprovalSection {...section()} />);
    const heading = screen.getByRole('heading', { level: 2, name: 'Peer approval requested' });
    const region = heading.closest('section') as HTMLElement;
    expect(region).toHaveAttribute('id', 'peer-approval');
    expect(within(region).getByText('Bob Doe asked you to approve this assessment as the second Security Analyst.')).toBeInTheDocument();
    expect(within(region).getByText('Critical risks')).toBeInTheDocument();
    expect(within(region).getByRole('link', { name: /^RSK-1 · Payments may be diverted\./ })).toHaveAttribute('href', '/app/review/assessments/a1/risks?risk=RSK-1');
    expect(within(region).getByText('Critical')).toBeInTheDocument();
    expect(within(region).getByRole('button', { name: 'Approve ASM-0042' })).toBeInTheDocument();
  });

  it('confirms what the approval attests, records it and says the assignee can now submit', async () => {
    const user = userEvent.setup();
    actions.approveAsPeerAction.mockResolvedValue({ ok: true, data: { ...asked, peerApproval: { ...asked.peerApproval, state: 'approved', approvedAt: '2026-11-14T04:00:00.000Z', approvedBy: riley } } });
    render(<PeerApprovalSection {...section()} />);
    await user.click(screen.getByRole('button', { name: 'Approve ASM-0042' }));
    const dialog = screen.getByRole('dialog', { name: 'Approve ASM-0042 as the second Security Analyst?' });
    expect(within(dialog).getByText((_, element) => element?.tagName === 'P' && /^You confirm you have read the assessment Bob Doe reviewed .+, including its Critical risk: RSK-1\. Your approval counts only for this review: any later edit withdraws it\.$/.test(element.textContent ?? ''))).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Keep reading' })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Approve' }));
    expect(actions.approveAsPeerAction).toHaveBeenCalledWith({ assessmentId: 'a1', requestId: 'req1', reviewedAt, assignedAnalystName: 'Bob Doe', approverName: 'Riley Chen' });
    await waitFor(() => expect(successToast).toHaveBeenCalledWith('You approved ASM-0042. Bob Doe can now submit it.'));
    expect(screen.getByText((_, element) => element?.tagName === 'P' && /^You approved this review .+\.$/.test(element.textContent ?? ''))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve ASM-0042' })).not.toBeInTheDocument();
  });

  /* 17.1-18: the section renders only for the named colleague, so a served approval reads as theirs even with no id. */
  it('reads a served approval as the named colleague’s own when the page holds no IdamBox id for them', () => {
    const approvedReview = { ...asked, peerApproval: { ...asked.peerApproval, state: 'approved' as const, approvedAt: '2026-11-14T04:00:00.000Z', approvedBy: riley } };
    render(<PeerApprovalSection {...section({ review: approvedReview, viewer: { documentId: null, displayName: 'Riley Chen' } })} />);
    expect(screen.getByText((_, element) => element?.tagName === 'P' && /^You approved this review .+\.$/.test(element.textContent ?? ''))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve ASM-0042' })).not.toBeInTheDocument();
  });

  it('says there is nothing to approve once the review changed, and shows no Approve', () => {
    render(<PeerApprovalSection {...section({ actions: [refused('approve-as-peer', 'REVIEW_NOT_CURRENT')] })} />);
    expect(screen.getByText('The review you were asked to approve has changed, so there’s nothing to approve yet. Bob Doe will ask again.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  /* Ruling 51: asking needs a current review by the assignee, so the reviewer of record is the one who asked. */
  it('names the reviewer of record as the one who asked once the named colleague takes the request', () => {
    render(<PeerApprovalSection {...section({ assignedAnalystName: 'Riley Chen', actions: [refused('approve-as-peer', 'PEER_APPROVER_NOT_ELIGIBLE')], notEligibleBecause: 'assigned' })} />);
    const region = screen.getByRole('heading', { level: 2, name: 'Peer approval requested' }).closest('section') as HTMLElement;
    expect(within(region).getByText('Bob Doe asked you to approve this assessment as the second Security Analyst.')).toBeInTheDocument();
    expect(within(region).queryByText('Riley Chen asked you to approve this assessment as the second Security Analyst.')).not.toBeInTheDocument();
    expect(within(region).getByText('You can’t approve this assessment because you are assigned to it.')).toBeInTheDocument();
  });

  it('names the assignee who asked while the assignee is still the reviewer of record', () => {
    render(<PeerApprovalSection {...section({ review: { ...asked, reviewedBy: bob }, assignedAnalystName: 'Bob Doe' })} />);
    expect(screen.getByText('Bob Doe asked you to approve this assessment as the second Security Analyst.')).toBeInTheDocument();
  });

  it('says why a colleague who may not approve cannot, with Lock, and shows no Approve', () => {
    render(<PeerApprovalSection {...section({ actions: [refused('approve-as-peer', 'PEER_APPROVER_NOT_ELIGIBLE')], notEligibleBecause: 'reviewed' })} />);
    const line = screen.getByText('You can’t approve this assessment because you reviewed it.');
    expect(line.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

/* 17.1-UI-SPEC §2.4 and §12 V3 (D-21; G-4): Submit final assessment through its governance confirmation. */
describe('the submit confirmation (§2.4)', () => {
  const submittable = { review: current, submissionReadiness: { ...readiness, ready: true }, actions: [refused('mark-reviewed', 'REVIEW_NOT_READY'), refused('ask-peer', 'REVIEW_NOT_READY'), allowed('submit')] };
  const owners = [
    { documentId: 'jane-id', displayName: 'Jane Doe', parts: ['risk-owner' as const], ownedRiskCount: 3 },
    { documentId: 'riley-id', displayName: 'Riley Chen', parts: ['risk-owner' as const], ownedRiskCount: 2 },
  ];
  const round = { number: 1, openedAt: '2026-11-14T05:00:00.000Z', openedBy: bob, message: null, closedAt: null, closedBy: null, outcome: null, outcomeReason: null, closedByParts: null };
  const messageLabel = 'Message to the people deciding (optional)';

  afterEach(() => { window.sessionStorage.clear(); });

  async function openConfirmation(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('button', { name: 'Submit final assessment' }));
    return screen.getByRole('dialog', { name: 'Submit the final assessment for ASM-0042?' });
  }

  it('names each person and what they decide, and that editing pauses', async () => {
    const user = userEvent.setup();
    render(<ReviewPanel {...props({ ...submittable, participants: owners })} />);
    const dialog = await openConfirmation(user);
    expect(within(dialog).getByText('In acceptance round 1, each person decides their risks:')).toBeInTheDocument();
    expect(within(dialog).getByText('Jane Doe · Risk owner of 3 risks')).toBeInTheDocument();
    expect(within(dialog).getByText('Riley Chen · Risk owner of 2 risks')).toBeInTheDocument();
    expect(within(dialog).getByText('Editing pauses until you recall the round, or release the assessment and close the request.')).toBeInTheDocument();
    expect(within(dialog).getByText('Shown with acceptance round 1. Plain text, up to 2,000 characters. It isn’t sent to the AI.')).toBeInTheDocument();
    const names = within(dialog).getAllByRole('button').map((button) => button.textContent);
    expect(names.indexOf('Keep editing')).toBeLessThan(names.indexOf('Submit final assessment'));
  });

  it('adds the voided and standing decisions from round 2', async () => {
    const user = userEvent.setup();
    const recalled = { ...round, closedAt: '2026-11-14T06:00:00.000Z', closedBy: bob, outcome: 'recalled' as const, outcomeReason: 'Scope' };
    render(<ReviewPanel {...props({
      ...submittable,
      participants: owners,
      acceptanceRound: { ...analystAcceptanceFacts.acceptanceRound, latest: recalled },
      risks: [
        { documentId: 'r1', riskNumber: 'RSK-1', withdrawn: false, executiveApprover: null, decisionOutlook: { stands: false, decidedBy: { documentId: 'jane-id', displayName: 'Jane Doe' }, roundNumber: 1 } },
        { documentId: 'r2', riskNumber: 'RSK-2', withdrawn: false, executiveApprover: null, decisionOutlook: { stands: false, decidedBy: { documentId: 'riley-id', displayName: 'Riley Chen' }, roundNumber: 1 } },
        { documentId: 'r3', riskNumber: 'RSK-3', withdrawn: false, executiveApprover: null, decisionOutlook: { stands: true, decidedBy: { documentId: 'jane-id', displayName: 'Jane Doe' }, roundNumber: 1 } },
      ],
    })} />);
    expect(screen.getByText((_, element) => element?.tagName === 'P' && /^Acceptance round 1 was recalled .+\. Submitting opens round 2\.$/.test(element.textContent ?? ''))).toBeInTheDocument();
    const dialog = await openConfirmation(user);
    expect(within(dialog).getByText('2 earlier decisions are voided because their risks changed: RSK-1, RSK-2. Jane Doe and Riley Chen will decide again.')).toBeInTheDocument();
    expect(within(dialog).getByText('1 decision stands.')).toBeInTheDocument();
  });

  it('keeps the message when Escape closes the confirmation and when the panel is read again, and checks its length', async () => {
    const user = userEvent.setup();
    const view = render(<ReviewPanel {...props(submittable)} />);
    let dialog = await openConfirmation(user);
    await user.type(within(dialog).getByRole('textbox', { name: messageLabel }), 'Please decide by Friday.');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    view.unmount();
    render(<ReviewPanel {...props(submittable)} />);
    dialog = await openConfirmation(user);
    const message = within(dialog).getByRole('textbox', { name: messageLabel });
    expect(message).toHaveValue('Please decide by Friday.');
    await user.clear(message);
    fireEvent.change(message, { target: { value: 'x'.repeat(2_001) } });
    await user.click(within(dialog).getByRole('button', { name: 'Submit final assessment' }));
    expect(within(dialog).getByText('Keep the message to 2,000 characters or fewer.')).toBeInTheDocument();
    expect(message).toHaveFocus();
    expect(actions.submitFinalAssessmentAction).not.toHaveBeenCalled();
  });

  it('submits the trimmed message, closes, confirms the round and clears the kept message', async () => {
    const user = userEvent.setup();
    actions.submitFinalAssessmentAction.mockResolvedValue({ ok: true, data: round });
    render(<ReviewPanel {...props(submittable)} />);
    const dialog = await openConfirmation(user);
    await user.type(within(dialog).getByRole('textbox', { name: messageLabel }), '  Please decide by Friday.  ');
    await user.click(within(dialog).getByRole('button', { name: 'Submit final assessment' }));
    expect(actions.submitFinalAssessmentAction).toHaveBeenCalledWith({ assessmentId: 'a1', requestId: 'req1', message: 'Please decide by Friday.', roundNumber: 1, assignedAnalystName: 'Bob Doe' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(successToast).toHaveBeenCalledWith('Final assessment submitted. Acceptance round 1 is open.');
    expect(routerRefresh).toHaveBeenCalled();
    expect(Object.keys(window.sessionStorage).filter((key) => key.includes('acceptance-round-message'))).toEqual([]);
  });

  it('shows V3’s refusal above the actions and keeps the message', async () => {
    const user = userEvent.setup();
    actions.submitFinalAssessmentAction.mockResolvedValueOnce({ ok: false, kind: 'blocked', status: 409, reason: 'SUBMISSION_NOT_READY', message: 'This assessment isn’t ready to submit: Marked reviewed. The checklist shows what’s outstanding.' });
    actions.submitFinalAssessmentAction.mockResolvedValueOnce({ ok: false, kind: 'blocked', status: 409, reason: 'PEER_APPROVAL_REQUIRED', message: 'A second Security Analyst must approve this review before you submit.' });
    render(<ReviewPanel {...props(submittable)} />);
    const dialog = await openConfirmation(user);
    await user.type(within(dialog).getByRole('textbox', { name: messageLabel }), 'Kept');
    await user.click(within(dialog).getByRole('button', { name: 'Submit final assessment' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('This assessment isn’t ready to submit: Marked reviewed. The checklist shows what’s outstanding.');
    expect(routerRefresh).toHaveBeenCalled();
    expect(within(dialog).getByRole('textbox', { name: messageLabel })).toHaveValue('Kept');
    await user.click(within(dialog).getByRole('button', { name: 'Submit final assessment' }));
    expect(await within(dialog).findByText('A second Security Analyst must approve this review before you submit.')).toBeInTheDocument();
  });

  it('is a full-screen sheet below 768px', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width'), media: query, addEventListener: () => {}, removeEventListener: () => {} }));
    render(<ReviewPanel {...props(submittable)} />);
    const dialog = await openConfirmation(user);
    expect(dialog).toHaveAttribute('data-response-dialog', 'phone-sheet');
    vi.unstubAllGlobals();
    vi.stubGlobal('ResizeObserver', TestResizeObserver);
  });
});

/*
 * Phase 17.2 (17.2-13 Task 2; D-13; X-51; 17.2-UI-SPEC §6.3 and pilot amendments 2 and 3; 17.2-PLAN-CHECK ruling 23):
 * after a return, Review and submit says who sent the round back, when and why, and what the analyst does next.
 */
describe('Review and submit after a returned round (17.2-13)', () => {
  const MESSAGE = 'Point 1 needs the plan owner changed before I can accept.';
  const riley = { documentId: 'riley-id', displayName: 'Riley Chen' };
  const returned = (closedBy: { documentId: string; displayName: string } | null) => ({
    number: 1, openedAt: '2026-11-12T01:00:00.000Z', openedBy: bob, message: null, closedAt: '2026-11-14T06:00:00.000Z', closedBy,
    outcome: 'returned' as const, outcomeReason: MESSAGE, closedByParts: ['risk-owner' as const],
  });

  it('shows Returned, who sent it back in which part and when, the quoted message, and the rework line with the open points link', () => {
    render(<ReviewPanel {...props({ acceptanceRound: { ...analystAcceptanceFacts.acceptanceRound, latest: returned(riley) } as ReviewPanelProps['acceptanceRound'], openContestPoints: 1 })} />);
    expect(screen.getByText('Returned')).toBeInTheDocument();
    expect(screen.getByText((_, element) => element?.tagName === 'P' && /^Acceptance round 1 was sent back .+ by Riley Chen · Risk owner\.$/.test(element.textContent ?? ''))).toBeInTheDocument();
    expect(screen.getByText('Message from Riley Chen')).toBeInTheDocument();
    expect(screen.getByText(`“${MESSAGE}”`)).toBeInTheDocument();
    expect(screen.getByText(/^Answer every contest point, mark the assessment reviewed again, then submit to open round 2\./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '1 open contest point' })).toHaveAttribute('href', '?points=open#contest-points');
    expect(screen.queryByText(/was recalled/)).not.toBeInTheDocument();
    /* U-02 (17.2-UI-SPEC Typography): the returned round's number and the next round's in tabular-nums. */
    expect(screen.getByText((_, element) => element?.tagName === 'P' && /^Acceptance round 1 was sent back .+ by Riley Chen · Risk owner\.$/.test(element.textContent ?? ''))).toHaveClass('tabular-nums');
    expect(screen.getByText(/^Answer every contest point, mark the assessment reviewed again, then submit to open round 2\./)).toHaveClass('tabular-nums');
  });

  /* The v2.0 milestone audit (W10): the return's notification opens #acceptance-round, which no panel holds once the round is closed. */
  it('lands the return notification’s #acceptance-round here', async () => {
    const original = Element.prototype.scrollIntoView;
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    window.history.replaceState(null, '', '#acceptance-round');
    try {
      render(<ReviewPanel {...props({ acceptanceRound: { ...analystAcceptanceFacts.acceptanceRound, latest: returned(riley) } as ReviewPanelProps['acceptanceRound'], openContestPoints: 1 })} />);
      await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Review and submit' })).toHaveFocus());
      expect(scrolled).toHaveBeenCalled();
    } finally {
      Element.prototype.scrollIntoView = original;
      window.history.replaceState(null, '', '/');
    }
  });

  /* WH-08: §6.3, Analyst Review and submit, "Above the readiness: the Returned badge and …". */
  it('renders the returned block above the readiness, its count line and its outstanding list', () => {
    render(<ReviewPanel {...props({ acceptanceRound: { ...analystAcceptanceFacts.acceptanceRound, latest: returned(riley) } as ReviewPanelProps['acceptanceRound'], openContestPoints: 1 })} />);
    const badge = screen.getByText('Returned');
    const rework = screen.getByText(/^Answer every contest point, mark the assessment reviewed again, then submit to open round 2\./);
    const count = screen.getByText(/^\d+ of \d+ requirements met$|^Ready to submit$/);
    expect(badge.compareDocumentPosition(count) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(rework.compareDocumentPosition(count) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const outstanding = screen.getByRole('list', { name: count.textContent ?? '' });
    expect(within(outstanding).getByText('Marked reviewed', { selector: 'a, span' })).toBeInTheDocument();
    expect(rework.compareDocumentPosition(outstanding) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('reads the return without a name when none is served, and never an empty name', () => {
    render(<ReviewPanel {...props({ acceptanceRound: { ...analystAcceptanceFacts.acceptanceRound, latest: returned(null) } as ReviewPanelProps['acceptanceRound'], openContestPoints: 2 })} />);
    expect(screen.getByText((_, element) => element?.tagName === 'P' && /^Acceptance round 1 was sent back .+ · Risk owner\.$/.test(element.textContent ?? ''))).toBeInTheDocument();
    expect(screen.getByText('Message')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '2 open contest points' })).toHaveAttribute('href', '?points=open#contest-points');
    expect(document.body).not.toHaveTextContent(/ by ·| by\./);
  });
});

/*
 * Phase 17.2 (17.2-13 Task 3; D-12, D-26; 17.2-UI-SPEC §7; F-W7): the served `Every contest point answered` item, before
 * `Marked reviewed`, lists each open point as a link to its sheet; an answered point is never listed.
 */
describe('contest points in Review and submit (17.2-13)', () => {
  const contestItem = (state: 'met' | 'outstanding') => ({
    scope: 'assessment' as const, key: 'contestPointsAnswered', label: 'Every contest point answered', state,
    ...(state === 'outstanding' ? { contestPoints: [{ number: 1, targetLabel: 'R-002 · Treatment plan' }, { number: 3, targetLabel: 'R-004 · Residual rating' }] } : {}),
  });
  const withContest = (state: 'met' | 'outstanding') => ({
    ready: false,
    requirements: [
      { scope: 'assessment' as const, key: 'summary', label: 'Summary', state: 'met' as const },
      contestItem(state),
      { scope: 'assessment' as const, key: 'reviewCurrent', label: 'Marked reviewed', state: 'outstanding' as const, destination: 'review-and-submit' },
    ],
  });

  it('lists Every contest point answered before Marked reviewed, each open point linked to its sheet, and says why it cannot be marked reviewed yet', () => {
    render(<ReviewPanel {...props({ submissionReadiness: withContest('outstanding') as ReviewPanelProps['submissionReadiness'], actions: [refused('mark-reviewed', 'REVIEW_NOT_READY'), refused('submit', 'SUBMISSION_NOT_READY')] })} />);
    const contest = screen.getByText('Every contest point answered');
    const marked = screen.getByText('Marked reviewed', { selector: 'a, span' });
    expect(contest.compareDocumentPosition(marked) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Point 1 · R-002 · Treatment plan' })).toHaveAttribute('href', '#point-1');
    expect(screen.getByRole('link', { name: 'Point 3 · R-004 · Residual rating' })).toHaveAttribute('href', '#point-3');
    /* U-02 (17.2-UI-SPEC Typography): each open point's number in tabular-nums. */
    for (const name of ['Point 1 · R-002 · Treatment plan', 'Point 3 · R-004 · Residual rating']) expect(screen.getByRole('link', { name })).toHaveClass('tabular-nums');
    expect(screen.getByText('Mark it reviewed once the other requirements are met, including an answer to every contest point.')).toBeInTheDocument();
  });

  it('lists no point once every point is answered, an unresolved one included', () => {
    render(<ReviewPanel {...props({ submissionReadiness: withContest('met') as ReviewPanelProps['submissionReadiness'], actions: [refused('mark-reviewed', 'REVIEW_NOT_READY'), refused('submit', 'SUBMISSION_NOT_READY')] })} />);
    expect(screen.queryByRole('link', { name: /^Point \d/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Every contest point answered')).not.toBeInTheDocument();
    expect(screen.getByText('Mark it reviewed once the other requirements are met.')).toBeInTheDocument();
  });
});

/*
 * Phase 22 (22-30; D-11, D-25; 22-UI-SPEC §6.7): readiness says which configuration an item follows, and an executive
 * approver the current risk appetite no longer needs can be cleared at once, with Undo naming the approver again.
 */
describe('the forward effect in readiness (22-30; §6.7)', () => {
  const ana = { documentId: 'ana-id', displayName: 'Ana Approver' };
  const forward = {
    ready: false,
    requirements: [
      { scope: 'assessment' as const, key: 'peerApproval', label: 'Peer approval', state: 'outstanding' as const, destination: 'review-and-submit', follows: 'peer-review' as const },
      { scope: 'assessment' as const, key: 'reviewCurrent', label: 'Marked reviewed', state: 'outstanding' as const, destination: 'review-and-submit', follows: null },
      { scope: 'risk' as const, key: 'ratingsFollowScale', label: 'Ratings follow the scale', state: 'outstanding' as const, riskNumber: 'R1', destination: 'risk-r1', follows: 'rating-bands' as const },
      { scope: 'risk' as const, key: 'executiveApproverNotNeeded', label: 'No executive approver needed', state: 'outstanding' as const, riskNumber: 'R2', destination: 'risk-r2', follows: 'risk-appetite' as const },
    ],
  };
  const forwardRisks: ReviewPanelProps['risks'] = [
    { documentId: 'r1', riskNumber: 'R1', withdrawn: false, executiveApprover: null, decisionOutlook: null },
    { documentId: 'r2', riskNumber: 'R2', withdrawn: false, executiveApprover: ana, decisionOutlook: null },
  ];
  const forwardProps = (overrides: Partial<ReviewPanelProps> = {}) => props({ submissionReadiness: forward, risks: forwardRisks, ...overrides });

  beforeEach(() => {
    acceptance.setExecutiveApproversAction.mockReset();
  });

  it('names the setting each item follows after its line, and none for an item that follows none', () => {
    render(<ReviewPanel {...forwardProps()} />);
    const peer = screen.getByText('Peer approval').closest('li') as HTMLElement;
    expect(within(peer).getByText('Follows the current peer review setting.')).toBeInTheDocument();
    const reviewed = screen.getByText('Marked reviewed').closest('li') as HTMLElement;
    expect(within(reviewed).queryByText(/^Follows the current/)).toBeNull();
    const r1 = screen.getByRole('link', { name: 'R1: 1 outstanding' }).closest('li') as HTMLElement;
    expect(within(r1).getByText('Follows the current rating bands.')).toBeInTheDocument();
    expect(screen.getAllByText(/^Follows the current/)).toHaveLength(3);
  });

  it('says R2 names an executive approver the appetite no longer needs, with Clear, under the risk appetite', () => {
    render(<ReviewPanel {...forwardProps()} />);
    const item = screen.getByText('R2 names an executive approver the current risk appetite no longer needs.').closest('li') as HTMLElement;
    expect(within(item).getByText('No executive approver needed')).toBeInTheDocument();
    expect(within(item).getByRole('button', { name: 'Clear the executive approver on R2' })).toBeInTheDocument();
    expect(within(item).getByText('Follows the current risk appetite.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'R2: 1 outstanding' })).toBeNull();
  });

  it('counts the risks when several name one, each with its own Clear', () => {
    const several = { ...forward, requirements: [...forward.requirements, { ...forward.requirements[3]!, riskNumber: 'R1', destination: 'risk-r1' }] };
    render(<ReviewPanel {...forwardProps({ submissionReadiness: several })} />);
    expect(screen.getByText('2 risks name an executive approver the current risk appetite no longer needs.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear the executive approver on R1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear the executive approver on R2' })).toBeInTheDocument();
  });

  it('clears at once with an Undo toast, and Undo sends the previous approver back', async () => {
    const user = userEvent.setup();
    const sent = deferred<unknown>();
    acceptance.setExecutiveApproversAction.mockReturnValueOnce(sent.promise);
    render(<ReviewPanel {...forwardProps()} />);
    await user.click(screen.getByRole('button', { name: 'Clear the executive approver on R2' }));
    expect(acceptance.setExecutiveApproversAction).toHaveBeenCalledWith(expect.objectContaining({ assessmentId: 'a1', requestId: 'req1', items: [{ riskId: 'r2', approverId: null }] }));
    expect(screen.queryByText('R2 names an executive approver the current risk appetite no longer needs.')).toBeNull();
    await act(async () => { sent.resolve({ ok: true, data: { applied: [{ riskId: 'r2', previousApproverId: 'ana-id', approverId: null }], unchanged: [] } }); });
    expect(successToast).toHaveBeenCalledWith('Cleared the executive approver on R2.', { action: expect.objectContaining({ label: 'Undo' }) });
    expect(routerRefresh).toHaveBeenCalled();

    acceptance.setExecutiveApproversAction.mockResolvedValueOnce({ ok: true, data: { applied: [{ riskId: 'r2', previousApproverId: null, approverId: 'ana-id' }], unchanged: [] } });
    const undo = successToast.mock.calls[0]![1].action as { onClick: () => void };
    await act(async () => { undo.onClick(); });
    expect(acceptance.setExecutiveApproversAction).toHaveBeenLastCalledWith(expect.objectContaining({ items: [{ riskId: 'r2', approverId: 'ana-id' }], approverName: 'Ana Approver' }));
    expect(screen.getByText('R2 names an executive approver the current risk appetite no longer needs.')).toBeInTheDocument();
  });

  it('rolls a refused Clear back with the refusal’s copy', async () => {
    const user = userEvent.setup();
    const error = vi.spyOn(toast, 'error');
    acceptance.setExecutiveApproversAction.mockResolvedValueOnce({ ok: false, kind: 'blocked', status: 409, message: 'The approver can’t be changed while the acceptance round is open.' });
    render(<ReviewPanel {...forwardProps()} />);
    await user.click(screen.getByRole('button', { name: 'Clear the executive approver on R2' }));
    expect(await screen.findByText('R2 names an executive approver the current risk appetite no longer needs.')).toBeInTheDocument();
    expect(error).toHaveBeenCalledWith('The approver can’t be changed while the acceptance round is open.', expect.anything());
    expect(successToast).not.toHaveBeenCalled();
  });

  it('rolls a refused Undo back with the refusal’s copy', async () => {
    const user = userEvent.setup();
    const error = vi.spyOn(toast, 'error');
    acceptance.setExecutiveApproversAction.mockResolvedValueOnce({ ok: true, data: { applied: [{ riskId: 'r2', previousApproverId: 'ana-id', approverId: null }], unchanged: [] } });
    render(<ReviewPanel {...forwardProps()} />);
    await user.click(screen.getByRole('button', { name: 'Clear the executive approver on R2' }));
    await waitFor(() => expect(successToast).toHaveBeenCalled());
    acceptance.setExecutiveApproversAction.mockResolvedValueOnce({ ok: false, kind: 'field', status: 400, message: 'Ana Approver can’t be the executive approver on R2: they no longer hold an eligible role.' });
    const undo = successToast.mock.calls[0]![1].action as { onClick: () => void };
    await act(async () => { undo.onClick(); });
    expect(error).toHaveBeenCalledWith('Ana Approver can’t be the executive approver on R2: they no longer hold an eligible role.', expect.anything());
    expect(screen.queryByText('R2 names an executive approver the current risk appetite no longer needs.')).toBeNull();
  });
});
