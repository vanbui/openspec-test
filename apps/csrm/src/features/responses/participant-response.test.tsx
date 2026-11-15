import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AnchorHTMLAttributes, MouseEvent } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const actions = vi.hoisted(() => ({
  saveMyResponseAction: vi.fn(),
  submitMyResponseAction: vi.fn(),
  closeResponseRoundAction: vi.fn(),
  readMyResponseAction: vi.fn(),
}));
const successToast = vi.hoisted(() => vi.fn());
const sonner = vi.hoisted(() => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() }) }));
vi.mock('sonner', () => sonner);
const routerRefresh = vi.hoisted(() => vi.fn());
vi.mock('./response-actions', () => actions);
vi.mock('@/features/responses/response-actions', () => actions);
vi.mock('@/components/ui/success-toast', () => ({ successToast }));
/* next/link as it calls onClick, then onNavigate with preventDefault only (navigation-guard.test.tsx). */
vi.mock('next/link', () => ({
  default: ({ children, href, onClick, onNavigate, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; onNavigate?: (event: { preventDefault: () => void }) => void }) => (
    <a {...props} href={href} onClick={(event: MouseEvent<HTMLAnchorElement>) => { onClick?.(event); event.preventDefault(); onNavigate?.({ preventDefault: () => undefined }); }}>{children}</a>
  ),
}));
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

import { TimeZoneProvider } from '@/components/csrm/local-time';
import { GuardedLink, NavigationGuardProvider } from '@/components/csrm/navigation-guard';
import type { AssessmentRiskListItem, ReleasedAssessmentDetailForActor } from '@/features/assessments/assessment-schema';
import { ReleasedAssessmentDetailView } from '@/features/assessments/released-assessment';

import type { MyResponse, ResponseDraft } from './response-domain';
import { forgetSavedResponses } from './use-response-autosave';

/*
 * 17-17 Task 1 (17-UI-SPEC §6.1, §6.3, §6.4, §7; D-31 to D-35, D-69, D-70): Riley Chen, a nominated risk owner, reads
 * the assessment in its stage and responds on her own risk, RSK-0042. Jane Doe, the Requestor, owns RSK-0043.
 */

const bob = { documentId: 'bob-id', displayName: 'Bob Doe' };
const jane = { documentId: 'jane-id', displayName: 'Jane Doe' };
const riley = { documentId: 'riley-id', displayName: 'Riley Chen' };

const emptyDraft: ResponseDraft = { schemaVersion: 1, nothingToAdd: false, risks: [] };

export const openRound = { number: 1, openedAt: '2026-11-07T01:00:00.000Z', openedByName: 'Bob Doe', message: 'Please respond by Friday.', closedAt: null, yourResponseStatus: 'requested' as const };

export function participantDetail(overrides: Partial<Record<string, unknown>> = {}, participation: Partial<Record<string, unknown>> = {}): ReleasedAssessmentDetailForActor {
  return {
    actor: 'participant',
    aiAssisted: true,
    stage: 'released-for-response',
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
      request: {
        requestNumber: 'RAR-2026-0042',
        title: 'Customer portal security assessment',
        description: 'Assess the customer portal before go-live.',
        assessmentType: 'Project',
        division: 'Digital',
        businessUnit: 'Payments',
        businessCriticality: 'High',
        informationSystems: ['Customer portal', 'Identity provider'],
        informationAssets: ['Customer records'],
      },
      responseRound: openRound,
      ...participation,
    },
    ...overrides,
  } as unknown as ReleasedAssessmentDetailForActor;
}

const riskBase: AssessmentRiskListItem = {
  documentId: 'risk-1',
  riskNumber: 'RSK-0042',
  riskStatement: 'An attacker could misuse privileged access.',
  informationSystemImpacted: null,
  informationAssetImpacted: null,
  inherentLikelihood: 'Likely',
  highestInherentConsequence: 'Major',
  inherentRating: 'Critical',
  residualLikelihood: 'Possible',
  highestResidualConsequence: 'Moderate',
  residualRating: 'Moderate',
  treatmentAction: 'Treat',
  treatmentPlan: 'Enforce MFA for administrators.',
  treatmentStatus: 'In Progress',
  riskOwner: riley,
  treatmentOwner: null,
  targetDate: '2027-03-31',
};
export const ownRisk: AssessmentRiskListItem = riskBase;
export const janesRisk: AssessmentRiskListItem = { ...riskBase, documentId: 'risk-2', riskNumber: 'RSK-0043', riskStatement: 'Customer records could leak through logs.', riskOwner: jane };

export function myResponse(overrides: Partial<MyResponse> = {}): MyResponse {
  return {
    round: { number: 1, openedAt: '2026-11-07T01:00:00.000Z', closedAt: null },
    status: 'requested',
    savedAt: null,
    submittedAt: null,
    nothingToAdd: false,
    carriedFromRound: null,
    draft: emptyDraft,
    permittedRiskIds: ['risk-1'],
    people: [],
    assignedAnalystId: null,
    ...overrides,
  };
}

export const searchOwners = vi.fn(async ({ search }: { search: string }) => ({
  ok: true as const,
  data: [jane, riley, bob].filter((person) => person.displayName.toLowerCase().includes(search.toLowerCase())),
}));

export function renderParticipantPage({
  detail = participantDetail(),
  mine = myResponse(),
  risks = [ownRisk, janesRisk],
}: { detail?: ReleasedAssessmentDetailForActor; mine?: MyResponse | null; risks?: readonly AssessmentRiskListItem[] } = {}) {
  return render(
    <TimeZoneProvider zone="Australia/Brisbane">
      <NavigationGuardProvider>
      <GuardedLink href="/app">Home</GuardedLink>
      <ReleasedAssessmentDetailView
        assessment={detail}
        controlsByRisk={{}}
        response={{ assessmentId: 'a1', myResponse: mine, roundsView: { rounds: [] }, searchOwners }}
        risks={risks}
        state="populated"
      />
      </NavigationGuardProvider>
    </TimeZoneProvider>,
  );
}

const savedAt = (at: string) => ({ ok: true, data: myResponse({ status: 'draft', savedAt: at }) });

export function riskCard(riskNumber: string): HTMLElement {
  return screen.getByRole('heading', { level: 3, name: riskNumber }).closest('[role="listitem"]') as HTMLElement;
}

beforeEach(() => {
  window.sessionStorage.clear();
  forgetSavedResponses();
  actions.saveMyResponseAction.mockImplementation(async () => savedAt('2026-11-07T02:00:00.000Z'));
});
afterEach(() => {
  for (const mock of [...Object.values(actions), successToast, routerRefresh, sonner.toast.success]) mock.mockReset();
  vi.unstubAllGlobals();
  vi.stubGlobal('ResizeObserver', TestResizeObserver);
  cleanup();
});

describe('a risk owner responds on their risk (17-17 Task 1; §6.1, §6.3, §6.4, §7)', () => {
  it('names the stage, the part and the stage notice, and opens the round panel’s participant form', async () => {
    renderParticipantPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Risk assessment' })).toBeInTheDocument();
    expect(screen.getAllByText('Released for response').length).toBeGreaterThan(0);
    expect(screen.getByText('Your part: Risk owner')).toBeInTheDocument();
    expect(screen.getByText('Round 1 is open. Read the whole assessment, then tell the Security Analyst which controls you have or plan on your 1 risk. Nothing here is final.')).toBeInTheDocument();
    const panel = screen.getByRole('heading', { level: 2, name: 'Round 1: your response' }).closest('section') as HTMLElement;
    expect(panel).toHaveAttribute('id', 'your-response');
    expect(within(panel).getByText('Message from Bob Doe')).toBeInTheDocument();
    expect(within(panel).getByText('Please respond by Friday.')).toBeInTheDocument();
    expect(within(panel).getByText('0 of 1 risk has a response')).toBeInTheDocument();
    expect(within(panel).getByRole('checkbox', { name: 'Nothing to add' })).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Submit response' })).toBeInTheDocument();
  });

  it('marks the viewer’s own risk and gives it Your response, and gives another owner’s risk neither', async () => {
    renderParticipantPage();
    const own = riskCard('RSK-0042');
    expect(within(own).getByText('Your risk')).toBeInTheDocument();
    expect(await within(own).findByRole('heading', { level: 4, name: 'Your response' })).toBeInTheDocument();
    expect(within(own).getByText('No response on RSK-0042 yet')).toBeInTheDocument();
    const janes = riskCard('RSK-0043');
    expect(within(janes).queryByText('Your risk')).not.toBeInTheDocument();
    expect(within(janes).queryByRole('heading', { name: 'Your response' })).not.toBeInTheDocument();
    expect(within(janes).queryByRole('button', { name: /Respond on/ })).not.toBeInTheDocument();
  });

  it('autosaves a Planned control with a title and an owner found by name, then checks completeness before submitting', async () => {
    const user = userEvent.setup();
    renderParticipantPage();
    const own = riskCard('RSK-0042');
    await user.click(await within(own).findByRole('button', { name: 'Add a mitigation control' }));
    const control = within(own).getByRole('group', { name: 'Proposed mitigation control 1' });
    expect(within(control).getByRole('textbox', { name: 'Control title' })).toHaveFocus();
    await user.type(within(control).getByRole('textbox', { name: 'Control title' }), 'MFA for administrators');
    await user.click(within(control).getByRole('radio', { name: 'Planned' }));
    await user.type(within(control).getByRole('combobox', { name: 'Control owner' }), 'Ja');
    await user.click(await screen.findByRole('option', { name: 'Jane Doe' }));
    expect(within(control).getByText('Selected control owner: Jane Doe')).toBeInTheDocument();

    const panel = screen.getByRole('heading', { level: 2, name: 'Round 1: your response' }).closest('section') as HTMLElement;
    expect(await within(panel).findByText('Saving…')).toBeInTheDocument();
    await waitFor(() => expect(actions.saveMyResponseAction).toHaveBeenCalled());
    /* The first save carries no savedAt; each later one the savedAt the last save answered (compare-and-set). */
    expect(actions.saveMyResponseAction.mock.calls[0]?.[0]).toMatchObject({ assessmentId: 'a1', expectedSavedAt: null, roundNumber: 1 });
    await waitFor(() => expect(actions.saveMyResponseAction.mock.calls.at(-1)?.[0].draft.risks[0]?.controls[0]?.ownerId).toBe('jane-id'));
    const sent = actions.saveMyResponseAction.mock.calls.at(-1)?.[0];
    if (actions.saveMyResponseAction.mock.calls.length > 1) expect(sent).toMatchObject({ expectedSavedAt: '2026-11-07T02:00:00.000Z' });
    expect(sent.draft.risks).toEqual([{ riskId: 'risk-1', controls: [expect.objectContaining({ title: 'MFA for administrators', status: 'Planned', ownerId: 'jane-id' })] }]);
    expect(await within(panel).findByText(/Saved at/)).toBeInTheDocument();
    expect(within(panel).getByText('1 of 1 risk has a response')).toBeInTheDocument();
    expect(within(panel).queryByRole('checkbox', { name: 'Nothing to add' })).not.toBeInTheDocument();

    /* §6.4: incomplete, so no dialog: the focused summary with one link per problem. */
    await user.click(within(panel).getByRole('button', { name: 'Submit response' }));
    const summary = await within(panel).findByRole('alert');
    expect(summary).toHaveTextContent('1 item needs attention before you submit');
    expect(summary).toHaveFocus();
    const link = within(summary).getByRole('link', { name: 'RSK-0042: Enter the date the control will be in place.' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(link);
    expect(within(control).getByLabelText('Due date')).toHaveFocus();
    expect(actions.submitMyResponseAction).not.toHaveBeenCalled();
  });

  it('confirms naming who will see it and what it holds, then shows the submitted state', async () => {
    const user = userEvent.setup();
    const later = '2026-11-07T02:05:00.000Z';
    const complete: ResponseDraft = {
      schemaVersion: 1,
      nothingToAdd: false,
      risks: [{ riskId: 'risk-1', controls: [{ key: 'k1', status: 'Planned', title: 'MFA for administrators', ownerId: 'jane-id', dueDate: '2027-02-01' }] }],
    };
    actions.submitMyResponseAction.mockResolvedValue({ ok: true, data: myResponse({ status: 'submitted', savedAt: later, submittedAt: '2026-11-07T02:10:00.000Z', draft: complete }) });
    renderParticipantPage({ mine: myResponse({ status: 'draft', savedAt: later, draft: complete }) });
    const panel = screen.getByRole('heading', { level: 2, name: 'Round 1: your response' }).closest('section') as HTMLElement;
    await user.click(within(panel).getByRole('button', { name: 'Submit response' }));
    const dialog = await screen.findByRole('dialog', { name: 'Submit your response to round 1?' });
    expect(dialog).toHaveTextContent('You can’t change it in this round once it’s submitted. The Security Analyst and the other participants (Jane Doe) will see it.');
    expect(dialog).toHaveTextContent('1 proposed control, 0 proposed owners and 0 comments on 1 risk');
    await user.click(within(dialog).getByRole('button', { name: 'Submit response' }));
    await waitFor(() => expect(actions.submitMyResponseAction).toHaveBeenCalledWith({ assessmentId: 'a1', roundNumber: 1, expectedSavedAt: later }));
    await waitFor(() => expect(successToast).toHaveBeenCalledWith('Response submitted for round 1.'));
    expect(await screen.findByText('You can’t change your response in this round. The Security Analyst decides each proposal after the round closes.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Submit response' })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Round 1: your response' })).toHaveFocus());
  });

  it('submits an empty response only with Nothing to add, which it names in the confirmation', async () => {
    const user = userEvent.setup();
    renderParticipantPage();
    const panel = screen.getByRole('heading', { level: 2, name: 'Round 1: your response' }).closest('section') as HTMLElement;
    await user.click(within(panel).getByRole('button', { name: 'Submit response' }));
    const summary = await within(panel).findByRole('alert');
    expect(within(summary).getByRole('link', { name: 'Add a response to at least one risk, or choose Nothing to add.' })).toBeInTheDocument();
    const nothing = within(panel).getByRole('checkbox', { name: 'Nothing to add' });
    expect(nothing).toHaveAccessibleDescription('I’ve read the assessment and have no controls, owner changes or comments to propose.');
    await user.click(nothing);
    await waitFor(() => expect(actions.saveMyResponseAction).toHaveBeenCalled());
    expect(actions.saveMyResponseAction.mock.calls.at(-1)?.[0].draft).toEqual({ schemaVersion: 1, nothingToAdd: true, risks: [] });
    await within(panel).findByText(/Saved at/);
    await user.click(within(panel).getByRole('button', { name: 'Submit response' }));
    const dialog = await screen.findByRole('dialog', { name: 'Submit your response to round 1?' });
    expect(dialog).toHaveTextContent('Nothing to add');
  });

  it('submits from any response field with Ctrl Enter', async () => {
    const user = userEvent.setup();
    const complete: ResponseDraft = { schemaVersion: 1, nothingToAdd: false, risks: [{ riskId: 'risk-1', controls: [], comment: 'We already run quarterly access reviews.' }] };
    renderParticipantPage({ mine: myResponse({ status: 'draft', savedAt: '2026-11-07T02:05:00.000Z', draft: complete }) });
    const own = riskCard('RSK-0042');
    const comment = await within(own).findByRole('textbox', { name: 'Comment for the Security Analyst (optional)' });
    expect(comment).toHaveValue('We already run quarterly access reviews.');
    comment.focus();
    await act(async () => { fireEvent.keyDown(comment, { key: 'Enter', ctrlKey: true }); });
    expect(await screen.findByRole('dialog', { name: 'Submit your response to round 1?' })).toHaveTextContent('0 proposed controls, 0 proposed owners and 1 comment on 1 risk');
  });
});

/* ---- 17-17 Task 2 (17-UI-SPEC §6.3, §7, §13 U3; D-31, D-33, D-34, D-70): the form's full rules ---- */

const control = (key: string, values: Record<string, string> = {}) => ({ key, status: 'Existing' as const, title: `Control ${key}`, ownerId: 'jane-id', evidence: 'Quarterly review.', ...values });
const draftWith = (risk: Record<string, unknown>): ResponseDraft => ({ schemaVersion: 1, nothingToAdd: false, risks: [{ riskId: 'risk-1', controls: [], ...risk } as ResponseDraft['risks'][number]] });
const yourResponsePanel = () => screen.getByRole('heading', { level: 2, name: 'Round 1: your response' }).closest('section') as HTMLElement;

describe('the response form’s full rules (17-17 Task 2; §7, §7.4, U3)', () => {
  it('asks for evidence on an Existing control, a due date in range on a Planned one, and a title on each', async () => {
    const user = userEvent.setup();
    renderParticipantPage();
    const own = riskCard('RSK-0042');
    await user.click(await within(own).findByRole('button', { name: 'Add a mitigation control' }));
    const fieldset = within(own).getByRole('group', { name: 'Proposed mitigation control 1' });
    expect(within(fieldset).getByRole('radio', { name: 'Existing' })).toBeChecked();
    expect(within(fieldset).getByText('In place now. Say what shows it works.')).toBeInTheDocument();
    const evidence = within(fieldset).getByRole('textbox', { name: 'Evidence' });
    expect(evidence).toHaveAccessibleDescription('What shows this control works, such as a report, a log or a review.');
    await user.click(within(yourResponsePanel()).getByRole('button', { name: 'Submit response' }));
    const summary = await within(yourResponsePanel()).findByRole('alert');
    expect(within(summary).getByRole('link', { name: 'RSK-0042: Give the control a title.' })).toBeInTheDocument();
    expect(within(summary).getByRole('link', { name: 'RSK-0042: Say what shows this control works.' })).toBeInTheDocument();
    expect(within(fieldset).getByText('Say what shows this control works.')).toBeInTheDocument();
    expect(evidence).toHaveAttribute('aria-invalid', 'true');

    await user.click(within(fieldset).getByRole('radio', { name: 'Planned' }));
    expect(within(fieldset).getByRole('textbox', { name: 'Evidence (optional)' })).toBeInTheDocument();
    expect(within(fieldset).getByText('Not in place yet. Give the date it will be.')).toBeInTheDocument();
    const due = within(fieldset).getByLabelText('Due date');
    fireEvent.change(due, { target: { value: '2020-01-01' } });
    fireEvent.blur(due);
    expect(await within(fieldset).findByText('Enter a date from today onwards.')).toBeInTheDocument();
    fireEvent.change(due, { target: { value: '2099-01-01' } });
    fireEvent.blur(due);
    expect(await within(fieldset).findByText('Enter a date within five years.')).toBeInTheDocument();
  });

  it('proposes a different risk owner with a required reason, removes the proposal, and takes a comment up to 2,000 characters', async () => {
    const user = userEvent.setup();
    renderParticipantPage();
    const own = riskCard('RSK-0042');
    await user.click(await within(own).findByRole('button', { name: 'Propose a different risk owner' }));
    expect(within(own).getByRole('combobox', { name: 'Proposed risk owner' })).toBeInTheDocument();
    const reason = within(own).getByRole('textbox', { name: 'Reason' });
    expect(reason).toHaveAccessibleDescription('Why they should own this risk. The Security Analyst decides.');
    await user.type(within(own).getByRole('combobox', { name: 'Proposed risk owner' }), 'Ja');
    await user.click(await screen.findByRole('option', { name: 'Jane Doe' }));
    expect(within(own).getByText('Selected proposed risk owner: Jane Doe')).toBeInTheDocument();
    await user.click(within(yourResponsePanel()).getByRole('button', { name: 'Submit response' }));
    const summary = await within(yourResponsePanel()).findByRole('alert');
    expect(within(summary).getByRole('link', { name: 'RSK-0042: Give a reason for proposing a different risk owner.' })).toBeInTheDocument();
    await user.click(within(own).getByRole('button', { name: 'Remove proposal' }));
    expect(within(own).queryByRole('combobox', { name: 'Proposed risk owner' })).not.toBeInTheDocument();
    expect(within(own).getByRole('button', { name: 'Propose a different risk owner' })).toBeInTheDocument();
    expect(within(own).getByRole('textbox', { name: 'Comment for the Security Analyst (optional)' })).toHaveAttribute('maxlength', '2000');
    expect(within(own).getByText('Plain text, up to 2,000 characters. Everyone taking part sees it once you submit.')).toBeInTheDocument();
  });

  it('holds at most ten controls, removes one at once with Undo, and moves focus to the next control (UR-16)', async () => {
    const user = userEvent.setup();
    const ten = Array.from({ length: 10 }, (_, index) => control(`k${index + 1}`));
    renderParticipantPage({ mine: myResponse({ status: 'draft', savedAt: '2026-11-07T02:05:00.000Z', draft: draftWith({ controls: ten }) }) });
    const own = riskCard('RSK-0042');
    expect(await within(own).findByText('You’ve added the most controls a response can hold on this risk.')).toBeInTheDocument();
    expect(within(own).queryByRole('button', { name: 'Add a mitigation control' })).not.toBeInTheDocument();
    await user.click(within(own).getByRole('button', { name: 'Remove proposed mitigation control 2 on RSK-0042' }));
    expect(within(own).getAllByRole('group', { name: /^Proposed mitigation control \d+$/ })).toHaveLength(9);
    await waitFor(() => expect(within(own).getByRole('group', { name: 'Proposed mitigation control 2' }).querySelector('input')).toHaveFocus());
    expect(within(own).getByRole('group', { name: 'Proposed mitigation control 2' }).querySelector('input')).toHaveValue('Control k3');
    expect(within(own).getByRole('button', { name: 'Add a mitigation control' })).toBeInTheDocument();
    // UR-16 (X-14; WCAG 2.2.1): both toasts are the paused success toast, never Sonner's own timed one.
    expect(successToast).toHaveBeenCalledWith('Control removed from your response.', expect.objectContaining({ action: expect.objectContaining({ label: 'Undo' }) }));
    const undo = successToast.mock.calls[0]?.[1]?.action as { onClick: () => void };
    act(() => undo.onClick());
    expect(within(own).getAllByRole('group', { name: /^Proposed mitigation control \d+$/ })).toHaveLength(10);
    expect(within(own).getByRole('group', { name: 'Proposed mitigation control 2' }).querySelector('input')).toHaveValue('Control k2');
    expect(successToast).toHaveBeenLastCalledWith('Control restored.');
    expect(sonner.toast.success).not.toHaveBeenCalled();
  });

  it('below 768px shows the response as a summary and opens it in a full-screen sheet that keeps every value', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width'), media: query, addEventListener: () => {}, removeEventListener: () => {} }));
    renderParticipantPage();
    const own = riskCard('RSK-0042');
    expect(await within(own).findByText('No response yet')).toBeInTheDocument();
    const opener = within(own).getByRole('button', { name: 'Respond on RSK-0042' });
    await user.click(opener);
    const sheet = await screen.findByRole('dialog', { name: 'Your response: RSK-0042' });
    expect(within(sheet).getByRole('button', { name: 'Close your response' })).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Done' })).toBeInTheDocument();
    await user.type(within(sheet).getByRole('textbox', { name: 'Comment for the Security Analyst (optional)' }), 'We review access monthly.');
    await user.click(within(sheet).getByRole('button', { name: 'Close your response' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(opener).toHaveFocus());
    expect(within(own).getByText('Comment')).toBeInTheDocument();
    await user.click(opener);
    expect(within(await screen.findByRole('dialog', { name: 'Your response: RSK-0042' })).getByRole('textbox', { name: 'Comment for the Security Analyst (optional)' })).toHaveValue('We review access monthly.');
  });

  it('keeps every value with Try again when a save fails, and stops with U3’s sentence when another tab saved', async () => {
    const user = userEvent.setup();
    actions.saveMyResponseAction.mockResolvedValue({ ok: false, kind: 'retryable', message: 'We couldn’t save your response. Your changes are kept here. Try again.' });
    renderParticipantPage();
    const own = riskCard('RSK-0042');
    const comment = await within(own).findByRole('textbox', { name: 'Comment for the Security Analyst (optional)' });
    await user.type(comment, 'Monthly reviews.');
    await user.tab();
    expect(await within(yourResponsePanel()).findByText('We couldn’t save your response. Your changes are kept here. Try again.')).toBeInTheDocument();
    expect(comment).toHaveValue('Monthly reviews.');
    actions.saveMyResponseAction.mockResolvedValue({ ok: false, kind: 'blocked', status: 409, reason: 'RESPONSE_CHANGED', message: 'Your response changed in another tab, so this change wasn’t saved. Refresh the page to continue from the latest version.' });
    await user.click(within(yourResponsePanel()).getByRole('button', { name: 'Try again' }));
    expect(await within(yourResponsePanel()).findByText('Your response changed in another tab, so this change wasn’t saved. Refresh the page to continue from the latest version.')).toBeInTheDocument();
    const calls = actions.saveMyResponseAction.mock.calls.length;
    await user.type(comment, ' More.');
    await user.tab();
    expect(actions.saveMyResponseAction).toHaveBeenCalledTimes(calls);
    expect(comment).toHaveValue('Monthly reviews. More.');
  });

  it('turns read-only with U3’s line when the round closes while the response is open, and keeps the draft', async () => {
    const user = userEvent.setup();
    actions.saveMyResponseAction.mockResolvedValue({ ok: false, kind: 'blocked', status: 409, reason: 'RESPONSE_ROUND_NOT_OPEN', message: 'Round 1 has closed, so your response can’t be saved. Your draft is kept and comes back if another round opens.' });
    renderParticipantPage();
    const own = riskCard('RSK-0042');
    const comment = await within(own).findByRole('textbox', { name: 'Comment for the Security Analyst (optional)' });
    await user.type(comment, 'Monthly reviews.');
    await user.tab();
    expect(await within(own).findByText('Round 1 has closed, so your response can’t be saved. Your draft is kept and comes back if another round opens.')).toBeInTheDocument();
    expect(within(own).queryByRole('textbox')).not.toBeInTheDocument();
    expect(within(own).getByText('Monthly reviews.')).toBeInTheDocument();
    expect(within(yourResponsePanel()).queryByRole('button', { name: 'Submit response' })).not.toBeInTheDocument();
  });

  it('says the assessment is no longer available, with a way to My risk assessments, when a save answers 404', async () => {
    const user = userEvent.setup();
    actions.saveMyResponseAction.mockResolvedValue({ ok: false, kind: 'blocked', status: 404, message: 'This risk assessment is no longer available to you.' });
    renderParticipantPage();
    const comment = await within(riskCard('RSK-0042')).findByRole('textbox', { name: 'Comment for the Security Analyst (optional)' });
    await user.type(comment, 'Monthly reviews.');
    await user.tab();
    expect(await within(yourResponsePanel()).findByText('This risk assessment is no longer available to you.')).toBeInTheDocument();
    expect(within(yourResponsePanel()).getByRole('link', { name: 'Go to My risk assessments' })).toHaveAttribute('href', '/app/assessments');
  });

  it('asks before leaving while a change is unsaved', async () => {
    const user = userEvent.setup();
    actions.saveMyResponseAction.mockImplementation(() => new Promise(() => {}));
    renderParticipantPage();
    const comment = await within(riskCard('RSK-0042')).findByRole('textbox', { name: 'Comment for the Security Analyst (optional)' });
    await user.type(comment, 'Monthly reviews.');
    await user.click(screen.getByRole('link', { name: 'Home' }));
    const guard = await screen.findByRole('alertdialog', { name: 'Leave without saving your response?' });
    expect(guard).toHaveTextContent('Your last changes haven’t saved yet.');
    expect(within(guard).getByRole('button', { name: 'Keep editing' })).toBeInTheDocument();
    expect(within(guard).getByRole('button', { name: 'Leave page' })).toBeInTheDocument();
  });

  it('says a draft from an earlier round is carried into this one', () => {
    renderParticipantPage({
      detail: participantDetail({}, { responseRound: { ...openRound, number: 2, yourResponseStatus: 'draft' } }),
      mine: myResponse({ round: { number: 2, openedAt: '2026-11-08T01:00:00.000Z', closedAt: null }, status: 'draft', savedAt: '2026-11-08T01:00:00.000Z', carriedFromRound: 1, draft: draftWith({ comment: 'Carried.' }) }),
    });
    expect(screen.getByText('Your unsubmitted response from round 1 is carried into this round.')).toBeInTheDocument();
  });

  it('after the round closes before submitting, says so in the panel and shows the kept draft read only', async () => {
    renderParticipantPage({
      detail: participantDetail({ stage: 'with-security-analyst' }, { responseRound: { ...openRound, closedAt: '2026-11-09T01:00:00.000Z', yourResponseStatus: 'not-submitted' } }),
      mine: myResponse({ round: { number: 1, openedAt: openRound.openedAt, closedAt: '2026-11-09T01:00:00.000Z' }, status: 'not-submitted', savedAt: '2026-11-08T01:00:00.000Z', draft: draftWith({ controls: [control('k1', { title: 'MFA for administrators' })] }) }),
    });
    expect(screen.getByText('The Security Analyst is deciding the responses and may still change this assessment. You’ll be told when there’s more to do.')).toBeInTheDocument();
    expect(screen.getByText('Round 1 closed before you submitted. Your draft is kept and comes back if the Security Analyst opens another round.')).toBeInTheDocument();
    expect(screen.getAllByText('Not submitted').length).toBeGreaterThan(0);
    const own = riskCard('RSK-0042');
    expect(await within(own).findByText('Round 1 has closed, so your response can’t be saved. Your draft is kept and comes back if another round opens.')).toBeInTheDocument();
    expect(within(own).getByText('MFA for administrators')).toBeInTheDocument();
    expect(within(own).queryByRole('textbox')).not.toBeInTheDocument();
  });
});

/* ---- Phase 17 post-execution, the code review's web UI fixes (group W2) ---- */

/* UR-03 (§6.4, contract 2.4.3): below 768px a summary link opens the Risk's sheet, then moves focus to its field. */
describe('the error summary below 768px (UR-03)', () => {
  it('opens Your response: {risk} and focuses the field a link names', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width'), media: query, addEventListener: () => {}, removeEventListener: () => {} }));
    renderParticipantPage({ mine: myResponse({ status: 'draft', savedAt: '2026-11-07T02:05:00.000Z', draft: draftWith({ controls: [control('k1', { title: '' })] }) }) });
    await within(riskCard('RSK-0042')).findByRole('button', { name: 'Respond on RSK-0042' });
    await user.click(within(yourResponsePanel()).getByRole('button', { name: 'Submit response' }));
    const summary = await within(yourResponsePanel()).findByRole('alert');
    await user.click(within(summary).getByRole('link', { name: 'RSK-0042: Give the control a title.' }));
    const sheet = await screen.findByRole('dialog', { name: 'Your response: RSK-0042' });
    await waitFor(() => expect(within(sheet).getByRole('textbox', { name: 'Control title' })).toHaveFocus());
  });
});

/* UR-05 (accessibility contract 2.4.3): Keep editing returns focus to Submit response. */
describe('the submit confirmation returns focus to its opener (UR-05)', () => {
  it('returns focus to Submit response when the participant keeps editing', async () => {
    const user = userEvent.setup();
    renderParticipantPage({ mine: myResponse({ status: 'draft', savedAt: '2026-11-07T02:05:00.000Z', draft: draftWith({ comment: 'We review access monthly.' }) }) });
    const opener = within(yourResponsePanel()).getByRole('button', { name: 'Submit response' });
    await user.click(opener);
    await user.click(within(await screen.findByRole('dialog', { name: 'Submit your response to round 1?' })).getByRole('button', { name: 'Keep editing' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(opener).toHaveFocus());
  });
});

/* UR-07 (R1: §2.2's `Choose a risk owner.` reused): a proposed owner's reason is never dropped for want of a person. */
describe('a proposed risk owner with a reason and no person (UR-07)', () => {
  it('links the picker from the error summary, marks it invalid with the error, and opens no confirmation', async () => {
    const user = userEvent.setup();
    renderParticipantPage({ mine: myResponse({ status: 'draft', savedAt: '2026-11-07T02:05:00.000Z', draft: draftWith({ proposedOwner: { ownerId: '', reason: 'She runs the portal.' } }) }) });
    const own = riskCard('RSK-0042');
    await within(own).findByRole('combobox', { name: 'Proposed risk owner' });
    await user.click(within(yourResponsePanel()).getByRole('button', { name: 'Submit response' }));
    const summary = await within(yourResponsePanel()).findByRole('alert');
    const link = within(summary).getByRole('link', { name: 'RSK-0042: Choose a risk owner.' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const picker = within(own).getByRole('combobox', { name: 'Proposed risk owner' });
    expect(picker).toHaveAttribute('aria-invalid', 'true');
    expect(picker).toHaveAccessibleDescription(expect.stringContaining('Choose a risk owner.'));
    await user.click(link);
    expect(picker).toHaveFocus();
  });
});

describe('the read-only response after the round closes (UR-15, UR-24)', () => {
  function closedOwnCard(controls: ReturnType<typeof control>[], extra: Record<string, unknown> = {}) {
    renderParticipantPage({
      detail: participantDetail({ stage: 'with-security-analyst' }, { responseRound: { ...openRound, closedAt: '2026-11-09T01:00:00.000Z', yourResponseStatus: 'not-submitted' } }),
      mine: myResponse({ round: { number: 1, openedAt: openRound.openedAt, closedAt: '2026-11-09T01:00:00.000Z' }, status: 'not-submitted', savedAt: '2026-11-08T01:00:00.000Z', draft: draftWith({ controls, ...extra }) }),
    });
    return riskCard('RSK-0042');
  }

  /* UR-15 (axe definition-list): a description list holds only its groups; each control's label sits before its list. */
  it('keeps each description list to dt and dd groups, with the control’s label outside it (UR-15)', async () => {
    const own = closedOwnCard([control('k1', { title: 'MFA for administrators' })], { proposedOwner: { ownerId: 'jane-id', reason: 'She runs the portal.' }, comment: 'Reviewed monthly.' });
    await within(own).findByText('MFA for administrators');
    const lists = [...own.querySelectorAll('dl')];
    expect(lists.length).toBeGreaterThan(0);
    for (const list of lists) {
      for (const child of [...list.children]) {
        expect(child.tagName, 'a dl child is a div group').toBe('DIV');
        expect([...child.children].map((node) => node.tagName)).toEqual(['DT', 'DD']);
      }
    }
    const label = within(own).getByText('Proposed mitigation control 1');
    expect(label.closest('dl')).toBeNull();
  });

  /* UR-24 (§8.1, voice rules): the kept draft's due date reads as a calendar date, never as its ISO string. */
  it('shows a kept Planned control’s due date as a calendar date (UR-24)', async () => {
    const own = closedOwnCard([control('k1', { title: 'MFA for administrators', status: 'Planned', dueDate: '2026-12-15' })]);
    const term = await within(own).findByText('Due date', { selector: 'dt' });
    expect(term.nextElementSibling).toHaveTextContent(/^15 December 2026$/);
    expect(within(own).queryByText('2026-12-15')).not.toBeInTheDocument();
  });
});

/* ---- Phase 17 post-execution, the approved amendment (2026-11-07): the web's uses ---- */

const sam = { documentId: 'sam-id', displayName: 'Sam Lee' };

describe('the people a response names (amendment item 1)', () => {
  it('names each person the draft names from MyResponse.people, and a person it leaves out as Name not available', async () => {
    renderParticipantPage({
      mine: myResponse({
        status: 'draft',
        savedAt: '2026-11-07T02:05:00.000Z',
        draft: draftWith({ controls: [control('k1', { ownerId: 'sam-id' }), control('k2', { ownerId: 'jane-id' })], proposedOwner: { ownerId: 'sam-id', reason: 'Sam runs it.' } }),
        people: [sam],
      }),
    });
    const own = riskCard('RSK-0042');
    expect(await within(own).findByText('Selected control owner: Sam Lee')).toBeInTheDocument();
    /* Jane owns RSK-0043 on this page, but the response leaves her out, so the draft does not name her. */
    expect(within(own).getByText('Selected control owner: Name not available')).toBeInTheDocument();
    expect(within(own).getByText('Selected proposed risk owner: Sam Lee')).toBeInTheDocument();
  });
});

describe('the assigned analyst in the proposed-owner picker (amendment item 2; §11)', () => {
  it('lists the assigned analyst as not eligible to own the risk, and choosing them does nothing; a control owner may still be them', async () => {
    const user = userEvent.setup();
    renderParticipantPage({ mine: myResponse({ assignedAnalystId: 'bob-id' }) });
    const own = riskCard('RSK-0042');
    await user.click(await within(own).findByRole('button', { name: 'Propose a different risk owner' }));
    await user.type(within(own).getByRole('combobox', { name: 'Proposed risk owner' }), 'Bo');
    const bobOption = await screen.findByRole('option', { name: /^Bob Doe/ });
    expect(bobOption).toHaveAttribute('aria-disabled', 'true');
    expect(bobOption).toHaveTextContent('Assigned Security Analyst - can’t own a risk');
    await user.click(bobOption);
    expect(within(own).queryByText('Selected proposed risk owner: Bob Doe')).not.toBeInTheDocument();

    await user.click(within(own).getByRole('button', { name: 'Add a mitigation control' }));
    const fieldset = within(own).getByRole('group', { name: 'Proposed mitigation control 1' });
    await user.type(within(fieldset).getByRole('combobox', { name: 'Control owner' }), 'Bo');
    const controlOwner = await screen.findByRole('option', { name: 'Bob Doe' });
    expect(controlOwner).not.toHaveAttribute('aria-disabled', 'true');
    await user.click(controlOwner);
    expect(within(fieldset).getByText('Selected control owner: Bob Doe')).toBeInTheDocument();
  });
});

/* ---- Phase 17 post-execution: the web data fixes (17-REVIEW lane WD) ---- */

describe('a refused owner does not stop autosave (WD-02)', () => {
  it('shows a field refusal without Refresh page, and saves the next change', async () => {
    const user = userEvent.setup();
    actions.saveMyResponseAction.mockResolvedValueOnce({ ok: false, kind: 'field', status: 409, reason: 'OWNER_IS_ASSIGNED_ANALYST', message: 'This person is the Security Analyst assigned to this request, so they can’t own its risks. Choose someone else.' });
    renderParticipantPage();
    const comment = await within(riskCard('RSK-0042')).findByRole('textbox', { name: 'Comment for the Security Analyst (optional)' });
    await user.type(comment, 'Monthly reviews.');
    await user.tab();
    expect(await within(yourResponsePanel()).findByText('This person is the Security Analyst assigned to this request, so they can’t own its risks. Choose someone else.')).toBeInTheDocument();
    expect(within(yourResponsePanel()).queryByRole('button', { name: 'Refresh page' })).not.toBeInTheDocument();
    /* Counted from here: an earlier test's unmount may still send its waiting save to the shared mock. */
    const refused = actions.saveMyResponseAction.mock.calls.length;
    await user.type(comment, ' More.');
    await user.tab();
    await waitFor(() => expect(actions.saveMyResponseAction).toHaveBeenCalledTimes(refused + 1));
    expect(actions.saveMyResponseAction.mock.calls.at(-1)?.[0].draft.risks[0]?.comment).toBe('Monthly reviews. More.');
    expect(await within(yourResponsePanel()).findByText(/Saved at/)).toBeInTheDocument();
  });
});

describe('today is read at each check (WD-03)', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('checks a due date against the UTC date when the submission is asked for, not when the page opened', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-07T23:30:00.000Z'));
    const user = userEvent.setup();
    const planned: ResponseDraft = { schemaVersion: 1, nothingToAdd: false, risks: [{ riskId: 'risk-1', controls: [{ key: 'k1', status: 'Planned', title: 'MFA for administrators', ownerId: 'jane-id', dueDate: '2026-11-07' }] }] };
    actions.submitMyResponseAction.mockResolvedValue({ ok: false, kind: 'field', status: 409, reason: 'RESPONSE_INCOMPLETE', message: '1 item needs attention before you submit', issues: [{ riskId: 'risk-1', key: 'k1', field: 'dueDate' }] });
    renderParticipantPage({ mine: myResponse({ status: 'draft', savedAt: '2026-11-07T23:00:00.000Z', draft: planned }) });
    /* UTC midnight passes (10 am in Brisbane) before the participant asks to submit. */
    vi.setSystemTime(new Date('2026-11-08T00:30:00.000Z'));
    await user.click(within(yourResponsePanel()).getByRole('button', { name: 'Submit response' }));
    const summary = await within(yourResponsePanel()).findByRole('alert');
    expect(within(summary).getByRole('link', { name: 'RSK-0042: Enter a date from today onwards.' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('a draft over the response’s bounds is not sent (WD-04; R1 item 1)', () => {
  const tooLong = 'Your response is too long to save. Shorten some text or remove a control. Your changes are kept here.';
  /* Each control about 12 KB of UTF-8 (three bytes a character): 22 of them pass 262,144 bytes, 21 do not. */
  const heavy = (key: string) => ({ key, status: 'Existing' as const, title: `Control ${key}`, ownerId: 'jane-id', description: '漢'.repeat(2_000), evidence: '漢'.repeat(2_000) });
  const controls = (prefix: string, count: number) => Array.from({ length: count }, (_, index) => heavy(`${prefix}${index + 1}`));

  it('shows R1’s sentence without sending, and saves once a change brings the draft within the bounds', async () => {
    const user = userEvent.setup();
    const over: ResponseDraft = {
      schemaVersion: 1,
      nothingToAdd: false,
      risks: [
        { riskId: 'risk-1', controls: controls('a', 10) },
        { riskId: 'risk-8', controls: controls('b', 10) },
        { riskId: 'risk-9', controls: controls('c', 2) },
      ],
    };
    renderParticipantPage({ mine: myResponse({ status: 'draft', savedAt: '2026-11-07T02:05:00.000Z', draft: over, permittedRiskIds: ['risk-1', 'risk-8', 'risk-9'] }) });
    const own = riskCard('RSK-0042');
    const before = actions.saveMyResponseAction.mock.calls.length;
    await user.type(await within(own).findByRole('textbox', { name: 'Comment for the Security Analyst (optional)' }), 'x');
    await user.tab();
    expect(await within(yourResponsePanel()).findByText(tooLong)).toBeInTheDocument();
    expect(within(yourResponsePanel()).queryByRole('button', { name: 'Refresh page' })).not.toBeInTheDocument();
    expect(actions.saveMyResponseAction).toHaveBeenCalledTimes(before);

    await user.click(within(own).getByRole('button', { name: 'Remove proposed mitigation control 2 on RSK-0042' }));
    await waitFor(() => expect(actions.saveMyResponseAction).toHaveBeenCalledTimes(before + 1), { timeout: 4_000 });
    expect(actions.saveMyResponseAction.mock.calls.at(-1)?.[0].draft.risks[0]?.controls).toHaveLength(9);
  });
});

describe('a save whose answer was lost is not mistaken for another tab (WD-05)', () => {
  const changedElsewhere = { ok: false, kind: 'blocked', status: 409, reason: 'RESPONSE_CHANGED', message: 'Your response changed in another tab, so this change wasn’t saved. Refresh the page to continue from the latest version.' };
  const committed = '2026-11-07T02:10:00.000Z';

  it('reads the response once, adopts its savedAt when it holds the draft this tab sent, and sends the newer edits', async () => {
    const user = userEvent.setup();
    const lost: ResponseDraft = { schemaVersion: 1, nothingToAdd: false, risks: [{ riskId: 'risk-1', controls: [], comment: 'Monthly reviews.' }] };
    actions.saveMyResponseAction
      .mockResolvedValueOnce({ ok: false, kind: 'retryable', message: 'We couldn’t save your response. Your changes are kept here. Try again.' })
      .mockResolvedValueOnce(changedElsewhere);
    actions.readMyResponseAction.mockResolvedValue({ ok: true, data: myResponse({ status: 'draft', savedAt: committed, draft: lost }) });
    renderParticipantPage();
    const comment = await within(riskCard('RSK-0042')).findByRole('textbox', { name: 'Comment for the Security Analyst (optional)' });
    const before = actions.saveMyResponseAction.mock.calls.length;
    await user.type(comment, 'Monthly reviews.');
    await user.tab();
    expect(await within(yourResponsePanel()).findByText('We couldn’t save your response. Your changes are kept here. Try again.')).toBeInTheDocument();
    await user.type(comment, ' More.');
    await user.tab();
    await waitFor(() => expect(actions.saveMyResponseAction).toHaveBeenCalledTimes(before + 3));
    expect(actions.readMyResponseAction).toHaveBeenCalledWith({ assessmentId: 'a1' });
    expect(actions.saveMyResponseAction.mock.calls.at(-1)?.[0]).toMatchObject({ expectedSavedAt: committed, draft: { risks: [{ riskId: 'risk-1', comment: 'Monthly reviews. More.' }] } });
    expect(await within(yourResponsePanel()).findByText(/Saved at/)).toBeInTheDocument();
    expect(within(yourResponsePanel()).queryByText(changedElsewhere.message)).not.toBeInTheDocument();
  });

  it('keeps U3’s sentence when the response read holds a draft this tab did not send', async () => {
    const user = userEvent.setup();
    actions.saveMyResponseAction
      .mockResolvedValueOnce({ ok: false, kind: 'retryable', message: 'We couldn’t save your response. Your changes are kept here. Try again.' })
      .mockResolvedValueOnce(changedElsewhere);
    actions.readMyResponseAction.mockResolvedValue({ ok: true, data: myResponse({ status: 'draft', savedAt: committed, draft: { schemaVersion: 1, nothingToAdd: false, risks: [{ riskId: 'risk-1', controls: [], comment: 'Written in another tab.' }] } }) });
    renderParticipantPage();
    const comment = await within(riskCard('RSK-0042')).findByRole('textbox', { name: 'Comment for the Security Analyst (optional)' });
    const before = actions.saveMyResponseAction.mock.calls.length;
    await user.type(comment, 'Monthly reviews.');
    await user.tab();
    await within(yourResponsePanel()).findByText('We couldn’t save your response. Your changes are kept here. Try again.');
    await user.type(comment, ' More.');
    await user.tab();
    expect(await within(yourResponsePanel()).findByText(changedElsewhere.message)).toBeInTheDocument();
    expect(actions.saveMyResponseAction).toHaveBeenCalledTimes(before + 2);
  });
});

describe('server-found issues end with the next change (WD-06)', () => {
  it('clears what the server found once the participant changes the response', async () => {
    const user = userEvent.setup();
    const complete: ResponseDraft = { schemaVersion: 1, nothingToAdd: false, risks: [{ riskId: 'risk-1', controls: [control('k1')] }] };
    actions.submitMyResponseAction.mockResolvedValue({ ok: false, kind: 'field', status: 409, reason: 'RESPONSE_INCOMPLETE', message: '1 item needs attention before you submit', issues: [{ riskId: 'risk-1', key: 'k1', field: 'evidence' }] });
    renderParticipantPage({ mine: myResponse({ status: 'draft', savedAt: '2026-11-07T02:05:00.000Z', draft: complete }) });
    await user.click(within(yourResponsePanel()).getByRole('button', { name: 'Submit response' }));
    const dialog = await screen.findByRole('dialog', { name: 'Submit your response to round 1?' });
    await user.click(within(dialog).getByRole('button', { name: 'Submit response' }));
    const summary = await within(yourResponsePanel()).findByRole('alert');
    expect(within(summary).getByRole('link', { name: 'RSK-0042: Say what shows this control works.' })).toBeInTheDocument();
    const evidence = within(riskCard('RSK-0042')).getByRole('textbox', { name: 'Evidence' });
    await user.type(evidence, ' Signed.');
    await waitFor(() => expect(within(yourResponsePanel()).queryByRole('link', { name: 'RSK-0042: Say what shows this control works.' })).not.toBeInTheDocument());
    expect(evidence).not.toHaveAttribute('aria-invalid', 'true');
  });
});

/* The pilot's open item 2 (web half): before release, an unconfirmed AI-proposed assessment value is served as null. */
describe('a masked assessment value reads its field’s empty fallback (open item 2)', () => {
  it('shows Not recorded for each of the four assessment values the participant detail serves as null', () => {
    renderParticipantPage({ detail: participantDetail({ summary: null, overallRating: null, overallRiskRationale: null, recommendationsSummary: null }) });
    const facts = screen.getByText('Summary').closest('dl') as HTMLElement;
    for (const label of ['Summary', 'Overall rating', 'Overall risk rationale', 'Recommendations']) {
      const term = within(facts).getByText(label, { selector: 'dt' });
      expect(term.nextElementSibling).toHaveTextContent(/^Not recorded$/);
    }
  });
});
