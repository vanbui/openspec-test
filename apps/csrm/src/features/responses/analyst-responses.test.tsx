import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const actions = vi.hoisted(() => ({
  decideResponseItemsAction: vi.fn(),
  readResponseRoundsAction: vi.fn(),
  releaseForResponseAction: vi.fn(),
  closeResponseRoundAction: vi.fn(),
  nominateRiskOwnersAction: vi.fn(),
}));
const successToast = vi.hoisted(() => vi.fn());
const routerRefresh = vi.hoisted(() => vi.fn());
vi.mock('./response-actions', () => actions);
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

import { ResponseItems, type ResponseItemsProps } from './response-items';
import { responseEntriesByRisk, type ResponseRoundsView } from './response-domain';

/*
 * 17-UI-SPEC §8 and §9 (D-36, D-38, D-39, D-70, D-72): the analyst reads what the first line proposed under each risk and
 * decides each proposal from the risk card. The decisions go through one batch Server Action; Strapi decides again.
 */

const jane = { documentId: 'jane-id', displayName: 'Jane Doe' };
const riley = { documentId: 'riley-id', displayName: 'Riley Chen' };
const bob = { documentId: 'bob-id', displayName: 'Bob Doe' };
const closedRound = {
  number: 1,
  openedAt: '2026-11-07T01:00:00.000Z',
  openedBy: bob,
  message: null,
  closedAt: '2026-11-08T01:00:00.000Z',
  closedBy: bob,
  askedCount: 2,
  submittedCount: 1,
};

type Item = ResponseRoundsView['rounds'][number]['responses'][number]['items'][number];
const item = (overrides: Partial<Item>): Item => ({
  documentId: 'item-x',
  riskId: 'r1',
  position: 1,
  kind: 'proposed-control',
  controlKey: 'key-x',
  title: null,
  description: null,
  controlStatus: null,
  owner: null,
  dueDate: null,
  evidence: null,
  reason: null,
  text: null,
  decision: null,
  ...overrides,
});

const firewall = item({
  documentId: 'item-1',
  position: 1,
  title: 'Web application firewall',
  description: 'A managed firewall in front of the payroll portal.',
  controlStatus: 'Existing',
  owner: riley,
  evidence: 'The firewall rule set export, dated 1 November.',
});
const mfa = item({
  documentId: 'item-2',
  position: 2,
  title: 'Multi-factor sign-in',
  description: 'Every payroll user signs in with a second factor.',
  controlStatus: 'Planned',
  owner: jane,
  dueDate: '2026-12-15',
  evidence: null,
});

function view(items: readonly Item[] = [firewall, mfa]): ResponseRoundsView {
  return {
    rounds: [{
      round: closedRound,
      responses: [{ documentId: 'response-1', responder: jane, parts: ['requestor'], former: false, submittedAt: '2026-11-07T05:00:00.000Z', nothingToAdd: false, items: [...items] }],
    }],
  };
}

const waf = { documentId: 'control-waf', name: 'APP-11 · Web application firewall' };
const mfaControl = { documentId: 'control-mfa', name: 'AC-1 · Multi-factor authentication' };
const searchControls = vi.fn(async () => ({ ok: true as const, data: [waf, mfaControl] }));
const searchOwners = vi.fn(async () => ({ ok: true as const, data: [jane, riley] }));

function show(props: Partial<ResponseItemsProps> = {}, rounds: ResponseRoundsView = view()) {
  const onChanged = vi.fn();
  const entries = responseEntriesByRisk(rounds).get('r1') ?? [];
  const result = render(
    <ResponseItems
      assessmentId="a1"
      controlOptions={{ searchControls, searchOwners, suggestedControls: { label: 'Applicable to Internet exposure', items: [waf, mfaControl] } }}
      controlsOnRisk={[]}
      currentOwner={riley}
      decide
      entries={entries}
      onChanged={onChanged}
      ownerKey="owner-key"
      requestId="req1"
      riskId="r1"
      riskNumber="RSK-0042"
      viewer={bob}
      {...props}
    />,
  );
  return { ...result, onChanged };
}

const itemCard = (title: string) => screen.getByRole('article', { name: title });

beforeEach(() => window.sessionStorage.clear());
afterEach(() => {
  for (const mock of [...Object.values(actions), successToast, routerRefresh]) mock.mockReset();
  toast.dismiss();
});

/* §8.1 and §8.2 (D-36; X-38): the submitted responses on a risk card. */
describe('Responses on the risk card (§8.1; D-36)', () => {
  it('lists each submitted proposal with its eyebrow, subject, content, attribution and Awaiting decision', async () => {
    show();
    const heading = screen.getByRole('heading', { level: 3, name: 'Responses' });
    expect(heading).toHaveAttribute('id', 'risk-r1-responses');
    expect(heading).toHaveAttribute('tabindex', '-1');
    const first = itemCard('Web application firewall');
    expect(within(first).getByText('Proposed mitigation control')).toBeInTheDocument();
    expect(within(first).getByText('Existing · Owner: Riley Chen')).toBeInTheDocument();
    expect(within(first).getByText('A managed firewall in front of the payroll portal.')).toBeInTheDocument();
    expect(within(first).getByText('Evidence')).toBeInTheDocument();
    expect(within(first).getByText('The firewall rule set export, dated 1 November.')).toBeInTheDocument();
    expect(within(first).getByText((_, element) => element?.tagName === 'P' && /^Jane Doe · Requestor · Round 1 · /.test(element.textContent ?? ''))).toBeInTheDocument();
    expect(within(first).getByText('Awaiting decision')).toBeInTheDocument();
    const second = itemCard('Multi-factor sign-in');
    expect(within(second).getByText('Planned · Owner: Jane Doe · Due 15 December 2026')).toBeInTheDocument();
    expect(within(second).queryByText('Evidence')).not.toBeInTheDocument();
  });

  /*
   * F4 (§8.1; 17-UI-SPEC Typography): the eyebrow is `--text-micro` and `Evidence` sits under a micro-label, the page's one
   * label style (400), never a sentence-case 500 `text-xs` line.
   */
  it('sets the eyebrow and the Evidence label as micro-labels (F4)', () => {
    show();
    const first = itemCard('Web application firewall');
    for (const label of [within(first).getByText('Evidence'), within(first).getByText('Proposed mitigation control')]) {
      expect(label, label.textContent ?? '').toHaveClass('micro-label');
      for (const other of ['text-xs', 'font-medium']) expect(label, `${label.textContent} has ${other}`).not.toHaveClass(other);
    }
    expect(within(first).getByText('Evidence')).toHaveClass('text-muted-foreground');
  });

  it('renders what participants wrote as plain text, never as HTML', () => {
    show({}, view([item({ documentId: 'item-9', title: '<img src=x onerror=alert(1)>', description: '**bold** <b>tag</b>' })]));
    expect(screen.getByText('**bold** <b>tag</b>')).toBeInTheDocument();
    expect(document.querySelector('img')).toBeNull();
    for (const module of ['response-items.tsx', 'decision-form.tsx']) {
      expect(readFileSync(resolve(__dirname, module), 'utf8')).not.toContain('dangerouslySetInnerHTML');
    }
  });

  /*
   * UR-12: the decision form loads through next/dynamic, so the test lets its module resolve before asserting absence, and
   * checks that no loading skeleton stands in for it either.
   */
  it('offers no decision control during a round, to a named owner or anyone the page does not let decide', async () => {
    show({ decide: false });
    expect(screen.queryByRole('status', { name: 'Loading the decision actions' })).not.toBeInTheDocument();
    await act(async () => { await import('./decision-form'); });
    expect(screen.queryByRole('status', { name: 'Loading the decision actions' })).not.toBeInTheDocument();
    expect(screen.getAllByText('Awaiting decision')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /Add to/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Reject/ })).not.toBeInTheDocument();
  });

  /* The retired word is assembled here, so this folder's source never holds it (the plan's `git grep -w` check). */
  const retiredWord = ['Acc', 'ept'].join('');

  it('never names the analyst’s act with the word 12 UI-D1 retired (D-73)', async () => {
    show();
    await screen.findAllByRole('button', { name: 'Add to RSK-0042' });
    expect(document.body.textContent).not.toMatch(new RegExp(`\\b${retiredWord}\\b`));
    for (const module of ['response-items.tsx', 'decision-form.tsx']) {
      expect(readFileSync(resolve(__dirname, module), 'utf8')).not.toMatch(new RegExp(`\\b${retiredWord}\\b`));
    }
  });
});

/* §9 and §9.1 (D-38, D-70): Add to {risk number}. */
describe('Add to {risk number} (§9.1)', () => {
  async function openAdd(title = 'Web application firewall') {
    const user = userEvent.setup();
    show();
    await user.click(await within(itemCard(title)).findByRole('button', { name: 'Add to RSK-0042' }));
    const form = await screen.findByRole('form', { name: 'Add to RSK-0042' });
    return { user, form };
  }

  it('opens an in-place form prefilled from the proposal, focus on Control', async () => {
    const { form } = await openAdd();
    const control = within(form).getByRole('combobox', { name: 'Control' });
    await waitFor(() => expect(control).toHaveFocus());
    expect(within(form).getByRole('radio', { name: 'Existing' })).toBeChecked();
    expect(within(form).getByLabelText('Evidence')).toHaveValue('The firewall rule set export, dated 1 November.');
    expect(within(form).getByText('Selected owner: Riley Chen')).toBeInTheDocument();
    expect(within(form).getByLabelText('Effectiveness')).toHaveValue('Not Assessed');
    expect(within(form).queryByLabelText('Reason for changes')).not.toBeInTheDocument();
    expect(within(form).getByRole('button', { name: 'Keep undecided' })).toBeInTheDocument();
  });

  it('asks for a control before it sends anything', async () => {
    const { form, user } = await openAdd();
    await user.click(within(form).getByRole('button', { name: 'Add to RSK-0042' }));
    expect(await within(form).findByText('Choose a control.')).toBeInTheDocument();
    expect(actions.decideResponseItemsAction).not.toHaveBeenCalled();
  });

  it('requires a reason for changes once a proposed value differs', async () => {
    const { form, user } = await openAdd();
    await user.click(within(form).getByRole('combobox', { name: 'Control' }));
    await user.click(await screen.findByRole('option', { name: waf.name }));
    await user.click(within(form).getByRole('radio', { name: 'Planned' }));
    const reason = within(form).getByLabelText('Reason for changes');
    expect(within(form).getByText('Shown to the participants with the decision.')).toBeInTheDocument();
    await user.click(within(form).getByRole('button', { name: 'Add to RSK-0042' }));
    expect(await within(form).findByText('Say why you changed the proposal.')).toBeInTheDocument();
    expect(actions.decideResponseItemsAction).not.toHaveBeenCalled();
    await user.type(reason, 'It is not live yet.');
    actions.decideResponseItemsAction.mockResolvedValue({ ok: true, data: { applied: [{ itemId: 'item-1', action: 'accept', controlImplementationId: 'ci-1' }], unchanged: [] } });
    await user.click(within(form).getByRole('button', { name: 'Add to RSK-0042' }));
    await waitFor(() => expect(actions.decideResponseItemsAction).toHaveBeenCalledTimes(1));
    expect(actions.decideResponseItemsAction.mock.calls[0]![0]).toMatchObject({
      assessmentId: 'a1',
      requestId: 'req1',
      decisions: [{ itemId: 'item-1', action: 'accept', accept: { controlId: 'control-waf', controlStatus: 'Planned', effectivenessRating: 'Not Assessed' }, reason: 'It is not live yet.' }],
    });
  });

  it('waits for the server, then confirms with Undo and notes the control it was added as', async () => {
    const { form, user } = await openAdd();
    await user.click(within(form).getByRole('combobox', { name: 'Control' }));
    await user.click(await screen.findByRole('option', { name: waf.name }));
    let answer: (value: unknown) => void = () => {};
    actions.decideResponseItemsAction.mockReturnValue(new Promise((resolveAnswer) => { answer = resolveAnswer; }));
    await user.click(within(form).getByRole('button', { name: 'Add to RSK-0042' }));
    expect(await within(form).findByRole('button', { name: 'Adding…' })).toBeDisabled();
    expect(itemCard('Web application firewall')).not.toHaveTextContent('Added as');
    await act(async () => { answer({ ok: true, data: { applied: [{ itemId: 'item-1', action: 'accept', controlImplementationId: 'ci-1' }], unchanged: [] } }); });
    const card = itemCard('Web application firewall');
    expect(await within(card).findByText(/^Added as APP-11 · Web application firewall/)).toBeInTheDocument();
    expect(within(card).queryByText('Awaiting decision')).not.toBeInTheDocument();
    expect(successToast).toHaveBeenCalledWith('APP-11 · Web application firewall added to RSK-0042.', expect.objectContaining({ action: expect.objectContaining({ label: 'Undo' }) }));
  });
});

/* §9.2 (D-38, D-70): Reject. */
describe('Reject (§9.2)', () => {
  it('opens the reason row, rejects with Enter and notes the quoted reason', async () => {
    const user = userEvent.setup();
    show();
    await user.click(await within(itemCard('Multi-factor sign-in')).findByRole('button', { name: 'Reject' }));
    const reason = await screen.findByLabelText('Reason');
    await waitFor(() => expect(reason).toHaveFocus());
    expect(screen.getByText('Shown to the participants with the decision.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reject proposal' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Keep proposal' })).toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(await screen.findByText('Give a reason for rejecting this proposal.')).toBeInTheDocument();
    expect(actions.decideResponseItemsAction).not.toHaveBeenCalled();
    actions.decideResponseItemsAction.mockResolvedValue({ ok: true, data: { applied: [{ itemId: 'item-2', action: 'reject' }], unchanged: [] } });
    await user.type(reason, 'Already covered by the single sign-on rollout.{Enter}');
    await waitFor(() => expect(actions.decideResponseItemsAction).toHaveBeenCalledTimes(1));
    expect(actions.decideResponseItemsAction.mock.calls[0]![0]).toMatchObject({ decisions: [{ itemId: 'item-2', action: 'reject', reason: 'Already covered by the single sign-on rollout.' }] });
    const card = itemCard('Multi-factor sign-in');
    expect(await within(card).findByText(/^Rejected/)).toBeInTheDocument();
    expect(within(card).getByText('Reason: “Already covered by the single sign-on rollout.”')).toBeInTheDocument();
    expect(successToast).toHaveBeenCalledWith('Proposal rejected.', expect.objectContaining({ action: expect.objectContaining({ label: 'Undo' }) }));
  });

  it('closes the row on Escape without sending', async () => {
    const user = userEvent.setup();
    show();
    await user.click(await within(itemCard('Multi-factor sign-in')).findByRole('button', { name: 'Reject' }));
    await screen.findByLabelText('Reason');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByLabelText('Reason')).not.toBeInTheDocument());
    expect(actions.decideResponseItemsAction).not.toHaveBeenCalled();
  });
});

/* The editor's placement (D-72): the items, then the decision form, load on demand. */
describe('the lazily loaded bodies (D-72)', () => {
  it('loads the response items from the editor and the decision form from the items, each through next/dynamic with a loading option', () => {
    // 18-15 (F-B19): the editor's risk card, extracted from the editor, loads them.
    const editor = readFileSync(resolve(__dirname, '../assessments/risk-card.tsx'), 'utf8');
    expect(editor).toContain("import('@/features/responses/response-items')");
    const items = readFileSync(resolve(__dirname, 'response-items.tsx'), 'utf8');
    expect(items).toContain("import('./decision-form')");
  });
});

/* ---- Task 2: owner proposals, Reject remaining, Undo and rollback, and no lost text on Escape ---- */

const ownerProposal = item({ documentId: 'item-3', position: 3, kind: 'proposed-owner', controlKey: null, owner: riley, reason: 'Riley runs the payroll platform.' });

/* §9 and §9.3 (D-38, D-39, D-70): Make {name} risk owner applies at once. */
describe('Make {name} risk owner (§9, §9.3)', () => {
  it('applies at once at the pending opacity, then confirms with Undo naming the previous owner', async () => {
    const user = userEvent.setup();
    show({ currentOwner: { documentId: 'sam-id', displayName: 'Sam Lee' } }, view([ownerProposal]));
    let answer: (value: unknown) => void = () => {};
    actions.decideResponseItemsAction.mockReturnValueOnce(new Promise((resolveAnswer) => { answer = resolveAnswer; }));
    await user.click(await screen.findByRole('button', { name: 'Make Riley Chen risk owner' }));
    const card = itemCard('Riley Chen');
    expect(card).toHaveAttribute('data-pending', 'true');
    expect(within(card).getByText(/^Riley Chen made risk owner/)).toBeInTheDocument();
    expect(actions.decideResponseItemsAction.mock.calls[0]![0]).toMatchObject({ decisions: [{ itemId: 'item-3', action: 'accept' }] });
    await act(async () => { answer({ ok: true, data: { applied: [{ itemId: 'item-3', action: 'accept' }], unchanged: [] } }); });
    expect(itemCard('Riley Chen')).toHaveAttribute('data-pending', 'false');
    expect(successToast).toHaveBeenCalledWith('Riley Chen is now the risk owner of RSK-0042.', expect.objectContaining({ action: expect.objectContaining({ label: 'Undo' }) }));
    actions.decideResponseItemsAction.mockResolvedValueOnce({ ok: true, data: { applied: [{ itemId: 'item-3', action: 'restore' }], unchanged: [] } });
    const undo = successToast.mock.calls[0]![1].action as { onClick: () => void };
    await act(async () => { undo.onClick(); });
    await waitFor(() => expect(successToast).toHaveBeenCalledWith('Undone. Sam Lee owns RSK-0042 again.'));
    expect(within(itemCard('Riley Chen')).getByText('Awaiting decision')).toBeInTheDocument();
  });

  it('rolls back and says U4’s sentence when the server refuses', async () => {
    const user = userEvent.setup();
    const error = vi.spyOn(toast, 'error');
    show({}, view([ownerProposal]));
    actions.decideResponseItemsAction.mockResolvedValue({ ok: false, kind: 'field', status: 409, reason: 'OWNER_NOT_ELIGIBLE', message: 'Riley Chen can’t be named here. Choose someone else.' });
    await user.click(await screen.findByRole('button', { name: 'Make Riley Chen risk owner' }));
    await waitFor(() => expect(error).toHaveBeenCalledWith('Risk owner not changed', expect.objectContaining({ description: 'Riley Chen can’t be named here. Choose someone else.' })));
    expect(within(itemCard('Riley Chen')).getByText('Awaiting decision')).toBeInTheDocument();
    expect(actions.decideResponseItemsAction.mock.calls[0]![0]).toMatchObject({ act: 'owner', ownerName: 'Riley Chen' });
    error.mockRestore();
  });
});

/* §9 (16 §5.4): Reject remaining ({k}), with one required reason; never an add-all. */
describe('Reject remaining (§9)', () => {
  it('rejects every undecided proposal on the risk in one batch with one reason, and offers Undo', async () => {
    const user = userEvent.setup();
    show();
    await user.click(await screen.findByRole('button', { name: 'Reject remaining (2)' }));
    expect(screen.queryByRole('button', { name: /add all/i })).not.toBeInTheDocument();
    const reason = await screen.findByLabelText('Reason');
    expect(screen.getByRole('button', { name: 'Keep proposals' })).toBeInTheDocument();
    actions.decideResponseItemsAction.mockResolvedValue({ ok: true, data: { applied: [{ itemId: 'item-1', action: 'reject' }, { itemId: 'item-2', action: 'reject' }], unchanged: [] } });
    await user.type(reason, 'Outside this assessment’s scope.');
    await user.click(screen.getByRole('button', { name: 'Reject 2 proposals' }));
    await waitFor(() => expect(actions.decideResponseItemsAction).toHaveBeenCalledTimes(1));
    expect(actions.decideResponseItemsAction.mock.calls[0]![0]).toMatchObject({
      decisions: [{ itemId: 'item-1', action: 'reject', reason: 'Outside this assessment’s scope.' }, { itemId: 'item-2', action: 'reject', reason: 'Outside this assessment’s scope.' }],
    });
    await waitFor(() => expect(successToast).toHaveBeenCalledWith('2 proposals rejected.', expect.objectContaining({ action: expect.objectContaining({ label: 'Undo' }) })));
    expect(screen.getAllByText('Reason: “Outside this assessment’s scope.”')).toHaveLength(2);
    actions.decideResponseItemsAction.mockResolvedValueOnce({ ok: true, data: { applied: [{ itemId: 'item-1', action: 'restore' }, { itemId: 'item-2', action: 'restore' }], unchanged: [] } });
    const undo = successToast.mock.calls[0]![1].action as { onClick: () => void };
    await act(async () => { undo.onClick(); });
    await waitFor(() => expect(successToast).toHaveBeenCalledWith('Rejections undone.'));
    expect(screen.getAllByText('Awaiting decision')).toHaveLength(2);
  });

  it('is not offered for a single undecided proposal', async () => {
    show({}, view([firewall]));
    await screen.findByRole('button', { name: 'Add to RSK-0042' });
    expect(screen.queryByRole('button', { name: /Reject remaining/ })).not.toBeInTheDocument();
  });
});

/* §9.1 (UI Considerations: control already on the risk). */
describe('A control already on the risk (§9.1)', () => {
  it('says so under Control and offers Reject as already recorded, which rejects at once with its reason', async () => {
    const user = userEvent.setup();
    show({ controlsOnRisk: [{ controlId: 'control-waf', label: 'APP-11 · Web application firewall' }] });
    await user.click(await within(itemCard('Web application firewall')).findByRole('button', { name: 'Add to RSK-0042' }));
    const form = await screen.findByRole('form', { name: 'Add to RSK-0042' });
    await user.click(within(form).getByRole('combobox', { name: 'Control' }));
    await user.click(await screen.findByRole('option', { name: waf.name }));
    expect(await within(form).findByText('APP-11 · Web application firewall is already on RSK-0042.')).toBeInTheDocument();
    actions.decideResponseItemsAction.mockResolvedValue({ ok: true, data: { applied: [{ itemId: 'item-1', action: 'reject' }], unchanged: [] } });
    await user.click(within(form).getByRole('button', { name: 'Reject as already recorded' }));
    await waitFor(() => expect(actions.decideResponseItemsAction).toHaveBeenCalledTimes(1));
    expect(actions.decideResponseItemsAction.mock.calls[0]![0]).toMatchObject({ decisions: [{ itemId: 'item-1', action: 'reject', reason: 'Already recorded as APP-11 · Web application firewall.' }] });
    expect(await within(itemCard('Web application firewall')).findByText('Reason: “Already recorded as APP-11 · Web application firewall.”')).toBeInTheDocument();
  });

  it('reads the server’s CONTROL_ALREADY_ON_RISK the same way', async () => {
    const user = userEvent.setup();
    show();
    await user.click(await within(itemCard('Web application firewall')).findByRole('button', { name: 'Add to RSK-0042' }));
    const form = await screen.findByRole('form', { name: 'Add to RSK-0042' });
    await user.click(within(form).getByRole('combobox', { name: 'Control' }));
    await user.click(await screen.findByRole('option', { name: waf.name }));
    actions.decideResponseItemsAction.mockResolvedValue({ ok: false, kind: 'field', status: 409, reason: 'CONTROL_ALREADY_ON_RISK', message: 'APP-11 · Web application firewall is already on RSK-0042.' });
    await user.click(within(form).getByRole('button', { name: 'Add to RSK-0042' }));
    expect(await within(form).findByText('APP-11 · Web application firewall is already on RSK-0042.')).toBeInTheDocument();
    expect(within(form).getByRole('button', { name: 'Reject as already recorded' })).toBeInTheDocument();
  });
});

/* §9.3 (D-39): Undo on the decision note, while the server allows it. */
describe('Undo on the decision note (§9.3; D-39)', () => {
  const added = item({
    ...firewall,
    decision: { decision: 'accepted', reason: null, decidedBy: bob, decidedAt: '2026-11-08T02:00:00.000Z', changed: [], controlImplementationId: 'ci-1', controlLabel: 'APP-11 · Web application firewall', previousOwner: null },
  });

  it('shows U4’s sentence on the note and withdraws Undo once the server refuses it', async () => {
    const user = userEvent.setup();
    show({}, view([added]));
    const card = itemCard('Web application firewall');
    expect(within(card).getByText(/^Added as APP-11 · Web application firewall/)).toBeInTheDocument();
    actions.decideResponseItemsAction.mockResolvedValue({ ok: false, kind: 'blocked', status: 409, reason: 'RESPONSE_DECISION_UNDO_UNAVAILABLE', message: 'APP-11 · Web application firewall has changed since it was added, so this can’t be undone here. Change it on the risk instead.' });
    await user.click(await within(card).findByRole('button', { name: 'Undo' }));
    expect(await within(card).findByText('APP-11 · Web application firewall has changed since it was added, so this can’t be undone here. Change it on the risk instead.')).toBeInTheDocument();
    expect(actions.decideResponseItemsAction.mock.calls[0]![0]).toMatchObject({ act: 'undo', undo: 'control', controlLabel: 'APP-11 · Web application firewall', decisions: [{ itemId: 'item-1', action: 'restore' }] });
    expect(within(card).queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
    expect(within(card).getByText(/^Added as/)).toBeInTheDocument();
  });

  it('notes a lapsed proposal to analysts with no action', () => {
    show({}, view([item({ ...mfa, decision: { decision: 'lapsed', reason: 'Out of scope.', decidedBy: bob, decidedAt: '2026-11-08T02:00:00.000Z', changed: [], controlImplementationId: null, controlLabel: null, previousOwner: null } })]));
    const card = itemCard('Multi-factor sign-in');
    expect(within(card).getByText('Closed without a decision')).toBeInTheDocument();
    expect(within(card).getByText('RSK-0042 was withdrawn.')).toBeInTheDocument();
    expect(within(card).queryByRole('button')).not.toBeInTheDocument();
  });

  /*
   * F2 (§8.2's X-11 note; §8.3 at 375): the note's icon stays on the first line of the text it marks. The line never
   * wraps its text under the icon; the text wraps inside its own box, and the 16px icon sits on its first 20px line.
   */
  it('keeps the note’s icon on the first line of its text at any width (F2)', () => {
    show({}, view([added]));
    const note = itemCard('Web application firewall').querySelector('[data-decision-note="accepted"]');
    const line = note?.firstElementChild as HTMLElement;
    expect(line.tagName).toBe('P');
    expect(line).toHaveClass('flex', 'items-start');
    expect(line).not.toHaveClass('flex-wrap');
    expect(line).not.toHaveClass('items-center');
    const [icon, text] = [...line.children];
    expect(icon?.tagName.toLowerCase()).toBe('svg');
    expect(icon).toHaveClass('size-4', 'shrink-0', 'mt-0.5');
    expect(text).toHaveClass('min-w-0', 'break-words');
    expect(text).toHaveTextContent(/^Added as APP-11 · Web application firewall · Bob Doe · /);
  });
});

/* Orchestrator amendment 1 (D-70): Escape never discards typed text. */
describe('No lost text on Escape (amendment 1)', () => {
  it('keeps a reason typed in the reject row for the session, and discards it only on Discard text, with Undo', async () => {
    const user = userEvent.setup();
    show();
    const card = () => itemCard('Multi-factor sign-in');
    await user.click(await within(card()).findByRole('button', { name: 'Reject' }));
    await user.type(await screen.findByLabelText('Reason'), 'Covered by single sign-on.');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByLabelText('Reason')).not.toBeInTheDocument());
    await user.click(within(card()).getByRole('button', { name: 'Reject' }));
    expect(await screen.findByLabelText('Reason')).toHaveValue('Covered by single sign-on.');
    await user.click(screen.getByRole('button', { name: 'Discard text' }));
    expect(screen.getByLabelText('Reason')).toHaveValue('');
    expect(successToast).toHaveBeenCalledWith('Text discarded.', expect.objectContaining({ action: expect.objectContaining({ label: 'Undo' }) }));
    const undo = successToast.mock.calls[0]![1].action as { onClick: () => void };
    act(() => { undo.onClick(); });
    expect(screen.getByLabelText('Reason')).toHaveValue('Covered by single sign-on.');
  });

  it('keeps what was typed in the add form when Escape closes it', async () => {
    const user = userEvent.setup();
    show();
    const card = () => itemCard('Web application firewall');
    await user.click(await within(card()).findByRole('button', { name: 'Add to RSK-0042' }));
    const form = await screen.findByRole('form', { name: 'Add to RSK-0042' });
    const evidence = within(form).getByLabelText('Evidence');
    await user.clear(evidence);
    await user.type(evidence, 'The rule set export and the change ticket.');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Add to RSK-0042' })).not.toBeInTheDocument());
    await user.click(within(card()).getByRole('button', { name: 'Add to RSK-0042' }));
    expect(within(await screen.findByRole('form', { name: 'Add to RSK-0042' })).getByLabelText('Evidence')).toHaveValue('The rule set export and the change ticket.');
  });
});

/* §8.3 (D-36): Density, and §9.1's phone sheet. */
describe('Density and phones (§8.3, §9.1)', () => {
  afterEach(() => {
    window.localStorage.clear();
    vi.unstubAllGlobals();
    vi.stubGlobal('ResizeObserver', TestResizeObserver);
  });

  it('collapses the description and evidence behind Show details in compact density', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem('csrm:risk-ai-proposals-density:owner-key', 'compact');
    show();
    const card = itemCard('Web application firewall');
    expect(within(card).queryByText('A managed firewall in front of the payroll portal.')).not.toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'Show details' }));
    expect(within(card).getByText('A managed firewall in front of the payroll portal.')).toBeInTheDocument();
    expect(within(card).getByText('The firewall rule set export, dated 1 November.')).toBeInTheDocument();
  });

  it('opens the add form as a bottom sheet titled Add to {risk number} below 768px', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width'), media: query, addEventListener: () => {}, removeEventListener: () => {} }));
    const user = userEvent.setup();
    show();
    await user.click(await within(itemCard('Web application firewall')).findByRole('button', { name: 'Add to RSK-0042' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add to RSK-0042' });
    expect(within(sheet).getByRole('combobox', { name: 'Control' })).toBeInTheDocument();
  });
});

/* Phase 17 post-execution, the approved amendment (2026-11-07), item 3: the owner an accepted proposal replaced. */
describe('Undo of Make {name} risk owner names the owner it replaced (amendment item 3; §9.3)', () => {
  const sam = { documentId: 'sam-id', displayName: 'Sam Lee' };
  const madeOwner = (previousOwner: { documentId: string; displayName: string } | null) => item({
    ...ownerProposal,
    decision: { decision: 'accepted', reason: null, decidedBy: bob, decidedAt: '2026-11-08T02:00:00.000Z', changed: [], controlImplementationId: null, controlLabel: null, previousOwner },
  });

  it('the note’s Undo names the decision’s previous owner, not the risk’s owner now', async () => {
    const user = userEvent.setup();
    /* The page refreshed after the decision, so the Risk's owner now is the person just made owner. */
    show({ currentOwner: riley }, view([madeOwner(sam)]));
    actions.decideResponseItemsAction.mockResolvedValue({ ok: true, data: { applied: [{ itemId: 'item-3', action: 'restore' }], unchanged: [] } });
    await user.click(await within(itemCard('Riley Chen')).findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(successToast).toHaveBeenCalledWith('Undone. Sam Lee owns RSK-0042 again.'));
  });

  it('the note’s Undo says the proposal awaits a decision again when the decision names no previous owner', async () => {
    const user = userEvent.setup();
    show({ currentOwner: riley }, view([madeOwner(null)]));
    actions.decideResponseItemsAction.mockResolvedValue({ ok: true, data: { applied: [{ itemId: 'item-3', action: 'restore' }], unchanged: [] } });
    await user.click(await within(itemCard('Riley Chen')).findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(successToast).toHaveBeenCalledWith('Undone. The proposal is awaiting your decision again.'));
  });
});

/* BR-05's web half: the note's Undo of an accepted owner sends what U4's owner sentence needs, and shows it when refused. */
describe('a refused owner Undo on the note (BR-05; U4)', () => {
  it('sends the owner Undo with its risk, and shows U4’s owner sentence on the note', async () => {
    const user = userEvent.setup();
    const made = item({ ...ownerProposal, decision: { decision: 'accepted', reason: null, decidedBy: bob, decidedAt: '2026-11-08T02:00:00.000Z', changed: [], controlImplementationId: null, controlLabel: null, previousOwner: { documentId: 'sam-id', displayName: 'Sam Lee' } } });
    show({ currentOwner: riley }, view([made]));
    actions.decideResponseItemsAction.mockResolvedValue({ ok: false, kind: 'blocked', status: 409, reason: 'RESPONSE_DECISION_UNDO_UNAVAILABLE', message: 'RSK-0042’s risk owner has changed since, so this can’t be undone here.' });
    await user.click(await within(itemCard('Riley Chen')).findByRole('button', { name: 'Undo' }));
    expect(actions.decideResponseItemsAction.mock.calls[0]![0]).toMatchObject({ act: 'undo', undo: 'owner', riskNumber: 'RSK-0042', decisions: [{ itemId: 'item-3', action: 'restore' }] });
    expect(await within(itemCard('Riley Chen')).findByText('RSK-0042’s risk owner has changed since, so this can’t be undone here.')).toBeInTheDocument();
    expect(within(itemCard('Riley Chen')).queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
  });
});

/* ---- Phase 17 post-execution, the code review's web UI fixes (group W2) ---- */

/* UR-10: a refused decision rolls back to what the card showed before it, never to the last read. */
describe('a refused decision restores the state it was applied over (UR-10)', () => {
  const rejectedMfa = item({ ...mfa, decision: { decision: 'rejected', reason: 'Covered elsewhere.', decidedBy: bob, decidedAt: '2026-11-08T02:00:00.000Z', changed: [], controlImplementationId: null, controlLabel: null, previousOwner: null } });

  it('after an Undo, a refused new rejection leaves the proposal awaiting a decision', async () => {
    const user = userEvent.setup();
    show({}, view([rejectedMfa]));
    const card = itemCard('Multi-factor sign-in');
    actions.decideResponseItemsAction
      .mockResolvedValueOnce({ ok: true, data: { applied: [{ itemId: 'item-2', action: 'restore' }], unchanged: [] } })
      .mockResolvedValueOnce({ ok: false, kind: 'retryable', status: 503, message: 'We couldn’t record your decision. Try again.' });
    await user.click(await within(card).findByRole('button', { name: 'Undo' }));
    expect(await within(card).findByText('Awaiting decision')).toBeInTheDocument();
    await user.click(await within(card).findByRole('button', { name: 'Reject' }));
    await user.type(await screen.findByLabelText('Reason'), 'Not needed.{Enter}');
    await waitFor(() => expect(actions.decideResponseItemsAction).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(within(card).getByText('Awaiting decision')).toBeInTheDocument());
    expect(within(card).queryByText(/^Rejected/)).not.toBeInTheDocument();
  });
});

/* UR-08 (§9.3; U4): a refused Undo of Reject remaining says why on each note, never that the proposals were not rejected. */
describe('a refused Undo of Reject remaining (UR-08)', () => {
  it('shows U4’s sentence on each note and no Proposals not rejected title', async () => {
    const user = userEvent.setup();
    const errorToast = vi.spyOn(toast, 'error');
    show();
    await user.click(await screen.findByRole('button', { name: 'Reject remaining (2)' }));
    actions.decideResponseItemsAction.mockResolvedValueOnce({ ok: true, data: { applied: [{ itemId: 'item-1', action: 'reject' }, { itemId: 'item-2', action: 'reject' }], unchanged: [] } });
    await user.type(await screen.findByLabelText('Reason'), 'Outside this assessment’s scope.');
    await user.click(screen.getByRole('button', { name: 'Reject 2 proposals' }));
    await waitFor(() => expect(successToast).toHaveBeenCalledWith('2 proposals rejected.', expect.anything()));
    const sentence = 'This decision can no longer be undone, because the assessment has moved on.';
    actions.decideResponseItemsAction.mockResolvedValueOnce({ ok: false, kind: 'blocked', status: 409, reason: 'RESPONSE_DECISION_UNDO_UNAVAILABLE', message: sentence });
    const undo = successToast.mock.calls[0]![1].action as { onClick: () => void };
    await act(async () => { undo.onClick(); });
    for (const title of ['Web application firewall', 'Multi-factor sign-in']) {
      expect(await within(itemCard(title)).findByText(sentence)).toBeInTheDocument();
      expect(within(itemCard(title)).queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
      expect(within(itemCard(title)).getByText(/^Rejected/)).toBeInTheDocument();
    }
    expect(errorToast).not.toHaveBeenCalledWith('Proposals not rejected', expect.anything());
    errorToast.mockRestore();
  });
});

/* UR-09 (§9.3; D-39): an Undo that retrying may fix keeps Undo; a toast's Undo acts only for the decision it offered. */
describe('Undo after a failure, and the toast’s Undo after the note’s (UR-09)', () => {
  const rejectedMfa = item({ ...mfa, decision: { decision: 'rejected', reason: 'Covered elsewhere.', decidedBy: bob, decidedAt: '2026-11-08T02:00:00.000Z', changed: [], controlImplementationId: null, controlLabel: null, previousOwner: null } });

  it('keeps Undo on the note and offers Try again when the Undo could not be sent', async () => {
    const user = userEvent.setup();
    const errorToast = vi.spyOn(toast, 'error');
    show({}, view([rejectedMfa]));
    const card = itemCard('Multi-factor sign-in');
    actions.decideResponseItemsAction.mockRejectedValueOnce(new Error('network'));
    await user.click(await within(card).findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(errorToast).toHaveBeenCalledWith('We couldn’t record your decision. Try again.', expect.objectContaining({ action: expect.objectContaining({ label: 'Try again' }) })));
    expect(within(card).getByRole('button', { name: 'Undo' })).toBeInTheDocument();
    expect(within(card).getByText(/^Rejected/)).toBeInTheDocument();
    errorToast.mockRestore();
  });

  it('dismisses the decision’s toast when the note’s Undo runs, and its Undo then does nothing', async () => {
    const user = userEvent.setup();
    const dismiss = vi.spyOn(toast, 'dismiss');
    successToast.mockReturnValue('toast-rejected');
    show();
    const card = itemCard('Multi-factor sign-in');
    await user.click(await within(card).findByRole('button', { name: 'Reject' }));
    actions.decideResponseItemsAction.mockResolvedValueOnce({ ok: true, data: { applied: [{ itemId: 'item-2', action: 'reject' }], unchanged: [] } });
    await user.type(await screen.findByLabelText('Reason'), 'Not needed.{Enter}');
    await waitFor(() => expect(successToast).toHaveBeenCalledWith('Proposal rejected.', expect.anything()));
    const toastUndo = successToast.mock.calls[0]![1].action as { onClick: () => void };
    actions.decideResponseItemsAction.mockResolvedValueOnce({ ok: true, data: { applied: [{ itemId: 'item-2', action: 'restore' }], unchanged: [] } });
    await user.click(await within(card).findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(within(card).getByText('Awaiting decision')).toBeInTheDocument());
    expect(dismiss).toHaveBeenCalledWith('toast-rejected');
    await act(async () => { toastUndo.onClick(); });
    expect(actions.decideResponseItemsAction).toHaveBeenCalledTimes(2);
    dismiss.mockRestore();
  });
});

/*
 * UR-25 (§9): `Reject remaining` is for two or more; its open row closes once fewer remain, so it never names one proposal
 * or sends none. The form keeps this rule itself, whatever its host renders.
 */
describe('an open Reject remaining row once fewer than two remain (UR-25)', () => {
  it('closes the row when another decision leaves one undecided proposal', async () => {
    const user = userEvent.setup();
    const { DecisionForm } = await import('./decision-form');
    const store = { apply: vi.fn(), settle: vi.fn(), rollback: vi.fn(), focusAfter: vi.fn(), changed: vi.fn(), refuseUndo: vi.fn() };
    const group = (items: readonly Item[]) => (
      <DecisionForm assessmentId="a1" entries={responseEntriesByRisk(view(items)).get('r1') ?? []} ownerKey="owner-key" requestId="req1" riskId="r1" riskNumber="RSK-0042" store={store} target="group" viewer={bob} />
    );
    const { rerender } = render(group([firewall, mfa]));
    await user.click(screen.getByRole('button', { name: 'Reject remaining (2)' }));
    await screen.findByLabelText('Reason');
    const decidedFirewall = item({ ...firewall, decision: { decision: 'rejected', reason: 'Covered elsewhere.', decidedBy: bob, decidedAt: '2026-11-08T02:00:00.000Z', changed: [], controlImplementationId: null, controlLabel: null, previousOwner: null } });
    rerender(group([decidedFirewall, mfa]));
    expect(screen.queryByRole('button', { name: /^Reject \d+ proposals?$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Keep proposals' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Reason')).not.toBeInTheDocument();
  });
});
