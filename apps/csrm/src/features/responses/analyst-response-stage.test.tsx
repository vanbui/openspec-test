import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const actions = vi.hoisted(() => ({
  releaseForResponseAction: vi.fn(),
  closeResponseRoundAction: vi.fn(),
  nominateRiskOwnersAction: vi.fn(),
}));
const successToast = vi.hoisted(() => vi.fn());
const routerRefresh = vi.hoisted(() => vi.fn());
vi.mock('./response-actions', () => actions);
/* Phase 17.1 (17.1-14): Participants names executive approvers through the acceptance actions. */
vi.mock('@/features/acceptance/acceptance-actions', () => ({ readAcceptanceRoundsAction: vi.fn(), recallAcceptanceRoundAction: vi.fn(), setExecutiveApproversAction: vi.fn() }));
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

import { NominationSheet, type NominationSheetProps } from './nomination-sheet';
import { PARTICIPANTS_HEADING_ID, ParticipantsSection, useRiskOwnerNomination, type ParticipantsSectionProps } from './participants-section';
import { ReleaseForResponseCard, type ReleaseForResponseCardProps } from './release-for-response-card';
import { RoundPanel, type RoundPanelProps } from './round-panel';
import type { ReleaseForResponseRequirement, ResponseRound } from './response-domain';

type RequirementKey = ReleaseForResponseRequirement['key'];

const bob = { documentId: 'bob-id', displayName: 'Bob Doe' };
const participants = [
  { documentId: 'jane-id', displayName: 'Jane Doe', parts: ['requestor' as const], ownedRiskCount: 0, responseStatus: null, submittedAt: null },
  { documentId: 'riley-id', displayName: 'Riley Chen', parts: ['risk-owner' as const], ownedRiskCount: 2, responseStatus: null, submittedAt: null },
];
const met = (key: RequirementKey, label: string, destination: string, riskId?: string) => ({ key, label, state: 'met' as const, destination, ...(riskId ? { riskId } : {}) });
const outstanding = (key: RequirementKey, label: string, destination: string, riskId?: string) => ({ key, label, state: 'outstanding' as const, destination, ...(riskId ? { riskId } : {}) });

const ready = {
  ready: true,
  undecidedFromEarlierRounds: 0,
  requirements: [met('activeRisk', 'At least one Risk', 'identified-risks'), met('eligibleOwner', 'Eligible risk owner', 'risk-r1', 'r1'), met('noRoundOpen', 'No response round open', 'response-round')],
};
const notReady = {
  ready: false,
  undecidedFromEarlierRounds: 0,
  requirements: [
    met('activeRisk', 'At least one Risk', 'identified-risks'),
    outstanding('eligibleOwner', 'Eligible risk owner', 'risk-r1', 'r1'),
    met('riskStatement', 'Risk statement', 'risk-r1', 'r1'),
    outstanding('noAiJobRunning', 'No AI request running', 'ai-proposals'),
    met('requestAssigned', 'Request assigned to a Security Analyst', 'assignment'),
  ],
};

const openRound: ResponseRound = {
  number: 1,
  openedAt: '2026-11-07T01:00:00.000Z',
  openedBy: bob,
  message: 'Please respond by Friday.',
  closedAt: null,
  closedBy: null,
  askedCount: 2,
  submittedCount: 1,
};

/* A paragraph whose whole text matches, an instant inside it rendered by LocalInstant included. */
const paragraph = (pattern: RegExp) => (_: string, element: Element | null) => element?.tagName === 'P' && pattern.test(element.textContent ?? '');

function card(props: Partial<ReleaseForResponseCardProps> = {}) {
  const onReleased = vi.fn();
  render(
    <ReleaseForResponseCard
      assessmentId="a1"
      assessmentNumber="ASM-0042"
      latestRound={null}
      onReleased={onReleased}
      ownerKey="owner-key"
      participants={participants}
      readiness={ready}
      release={{ viewerMayAct: true, assignedAnalyst: bob }}
      requestId="req1"
      riskNumbers={{ r1: 'RSK-0042' }}
      readinessLinks={{ assessmentId: 'a1', risks: [{ documentId: 'r1', riskNumber: 'RSK-0042', withdrawal: null }], scale: null }}
      {...props}
    />,
  );
  return { onReleased };
}

beforeEach(() => window.sessionStorage.clear());
afterEach(() => {
  for (const mock of [...Object.values(actions), successToast, routerRefresh]) mock.mockReset();
});

/* 17-UI-SPEC §3.1 (D-10): the readiness card. */
describe('the release for response readiness card (§3.1)', () => {
  it('counts what is met, links each outstanding item to where it is fixed, and offers no action until ready', () => {
    card({ readiness: notReady });
    expect(screen.getByRole('heading', { level: 2, name: 'Release for response' })).toBeInTheDocument();
    expect(screen.getByText('The Requestor and the risk owners read the whole assessment and respond on their risks. Nothing is final. We check every requirement again when you release.')).toBeInTheDocument();
    expect(screen.getByText('3 of 5 requirements met')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'No AI request running' })).toHaveAttribute('href', '#ai-proposals');
    // 18-17 (18-UI-SPEC §1.2): the risk's row opens Risks with its first outstanding field's cell active.
    expect(screen.getByRole('link', { name: /RSK-0042/ })).toHaveAttribute('href', '/app/review/assessments/a1/risks?cell=RSK-0042.riskOwner');
    expect(screen.getByText('Missing: Eligible risk owner')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Release for response' })).not.toBeInTheDocument();
  });

  it('tells another analyst who releases, and an unassigned request that it needs picking up', () => {
    card({ release: { viewerMayAct: false, assignedAnalyst: bob } });
    expect(screen.getByText('Bob Doe, the assigned Security Analyst, releases this assessment for response.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Release for response' })).not.toBeInTheDocument();
  });

  it('asks for the request to be picked up when nobody holds it', () => {
    card({ release: { viewerMayAct: false, assignedAnalyst: null } });
    expect(screen.getByText('Pick up this request to release it for response.')).toBeInTheDocument();
  });

  it('says when the last round closed and which round releasing again opens', () => {
    card({ latestRound: { ...openRound, closedAt: '2026-10-03T01:00:00.000Z', closedBy: bob } });
    expect(screen.getByText(paragraph(/^Round 1 closed 3 Oct 2026\. Releasing again opens round 2\.$/))).toBeInTheDocument();
  });
});

/* §3.2 (D-09, D-13): the governance confirmation. */
describe('the release for response confirmation (§3.2)', () => {
  it('names each participant and their part, says nothing is final, and offers the message and Keep editing', async () => {
    const user = userEvent.setup();
    card();
    await user.click(screen.getByRole('button', { name: 'Release for response' }));
    const dialog = await screen.findByRole('dialog', { name: 'Release ASM-0042 for response?' });
    expect(within(dialog).getByText('They will read the whole assessment and can respond on their risks:')).toBeInTheDocument();
    expect(within(dialog).getByText('Jane Doe · Requestor')).toBeInTheDocument();
    expect(within(dialog).getByText('Riley Chen · Risk owner of 2 risks')).toBeInTheDocument();
    expect(within(dialog).getByText('Nothing is final. Editing pauses until you close round 1, and you decide each response after that.')).toBeInTheDocument();
    const message = within(dialog).getByRole('textbox', { name: 'Message to participants (optional)' });
    expect(message).toHaveAccessibleDescription('Shown with round 1. Plain text, up to 2,000 characters. It isn’t sent to the AI.');
    expect(within(dialog).getByRole('button', { name: 'Keep editing' })).toBeInTheDocument();
  });

  it('says how many earlier proposals still await a decision', async () => {
    const user = userEvent.setup();
    card({ readiness: { ...ready, undecidedFromEarlierRounds: 2 }, latestRound: { ...openRound, closedAt: '2026-10-03T01:00:00.000Z' } });
    await user.click(screen.getByRole('button', { name: 'Release for response' }));
    const dialog = await screen.findByRole('dialog', { name: 'Release ASM-0042 for response?' });
    expect(within(dialog).getByText('2 proposals from earlier rounds are still awaiting your decision. You can decide them after this round closes.')).toBeInTheDocument();
    expect(within(dialog).getByText(/Editing pauses until you close round 2,/)).toBeInTheDocument();
  });

  it('refuses a message over 2,000 characters in the field and sends nothing', async () => {
    const user = userEvent.setup();
    card();
    await user.click(screen.getByRole('button', { name: 'Release for response' }));
    const dialog = await screen.findByRole('dialog', { name: 'Release ASM-0042 for response?' });
    const message = within(dialog).getByRole('textbox', { name: 'Message to participants (optional)' });
    await user.click(message);
    await user.paste('x'.repeat(2_001));
    await user.click(within(dialog).getByRole('button', { name: 'Release for response' }));
    expect(within(dialog).getByText('Keep the message to 2,000 characters or fewer.')).toBeInTheDocument();
    expect(message).toHaveAttribute('aria-invalid', 'true');
    expect(actions.releaseForResponseAction).not.toHaveBeenCalled();
  });

  /* UR-17 (accessibility contract 2.5.8): the card's primary action is a 44px touch target below 768px. */
  it('sizes Release for response as a touch target below 768px (UR-17)', () => {
    card();
    expect(screen.getByRole('button', { name: 'Release for response' })).toHaveClass('max-md:min-h-11');
  });

  /* UR-05 (accessibility contract 2.4.3): dismissing the confirmation returns focus to the control that opened it. */
  it('returns focus to Release for response when the analyst keeps editing or presses Escape (UR-05)', async () => {
    const user = userEvent.setup();
    card();
    const opener = screen.getByRole('button', { name: 'Release for response' });
    await user.click(opener);
    await user.click(within(await screen.findByRole('dialog', { name: 'Release ASM-0042 for response?' })).getByRole('button', { name: 'Keep editing' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(opener).toHaveFocus());
    await user.click(opener);
    await screen.findByRole('dialog', { name: 'Release ASM-0042 for response?' });
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(opener).toHaveFocus());
  });

  /* UR-14 (accessibility contract 3.3.1): an over-long message moves focus to the message, which its error describes. */
  it('moves focus to the message, described by its error, when it is too long (UR-14)', async () => {
    const user = userEvent.setup();
    card();
    await user.click(screen.getByRole('button', { name: 'Release for response' }));
    const dialog = await screen.findByRole('dialog', { name: 'Release ASM-0042 for response?' });
    const message = within(dialog).getByRole('textbox', { name: 'Message to participants (optional)' });
    fireEvent.change(message, { target: { value: 'x'.repeat(2_001) } });
    await user.click(within(dialog).getByRole('button', { name: 'Release for response' }));
    expect(actions.releaseForResponseAction).not.toHaveBeenCalled();
    await waitFor(() => expect(message).toHaveFocus());
    expect(message).toHaveAttribute('aria-invalid', 'true');
  });

  it('keeps the message in the session store when the analyst keeps editing, and restores it', async () => {
    const user = userEvent.setup();
    card();
    await user.click(screen.getByRole('button', { name: 'Release for response' }));
    let dialog = await screen.findByRole('dialog', { name: 'Release ASM-0042 for response?' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Message to participants (optional)' }), 'Please respond');
    await user.click(within(dialog).getByRole('button', { name: 'Keep editing' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Release for response' }));
    dialog = await screen.findByRole('dialog', { name: 'Release ASM-0042 for response?' });
    expect(within(dialog).getByRole('textbox', { name: 'Message to participants (optional)' })).toHaveValue('Please respond');
  });

  it('releases with the message, toasts the open round, refreshes the page and hands the round back', async () => {
    const user = userEvent.setup();
    actions.releaseForResponseAction.mockResolvedValue({ ok: true, data: openRound });
    const { onReleased } = card();
    await user.click(screen.getByRole('button', { name: 'Release for response' }));
    const dialog = await screen.findByRole('dialog', { name: 'Release ASM-0042 for response?' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Message to participants (optional)' }), 'Please respond by Friday.');
    await user.click(within(dialog).getByRole('button', { name: 'Release for response' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(actions.releaseForResponseAction).toHaveBeenCalledWith({ assessmentId: 'a1', requestId: 'req1', message: 'Please respond by Friday.', roundNumber: 1, assignedAnalystName: 'Bob Doe' });
    expect(successToast).toHaveBeenCalledWith('ASM-0042 released for response. Round 1 is open.');
    expect(routerRefresh).toHaveBeenCalled();
    expect(onReleased).toHaveBeenCalledWith(openRound);
    expect(window.sessionStorage.length).toBe(0);
  });

  it('shows a refusal inside the dialog above its actions and keeps the message', async () => {
    const user = userEvent.setup();
    actions.releaseForResponseAction.mockResolvedValue({ ok: false, kind: 'blocked', status: 409, reason: 'RESPONSE_ROUND_OPEN', message: 'Round 1 is already open. Refresh the page to see it.' });
    card();
    await user.click(screen.getByRole('button', { name: 'Release for response' }));
    const dialog = await screen.findByRole('dialog', { name: 'Release ASM-0042 for response?' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Message to participants (optional)' }), 'Please respond');
    await user.click(within(dialog).getByRole('button', { name: 'Release for response' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Round 1 is already open. Refresh the page to see it.');
    expect(within(dialog).getByRole('textbox', { name: 'Message to participants (optional)' })).toHaveValue('Please respond');
    expect(successToast).not.toHaveBeenCalled();
  });
});

/* §4.1 (D-09, D-12; X-36): the round panel's analyst form while a round is open. */
describe('the round panel while a round is open (§4.1)', () => {
  it('heads the open round, says editing is paused, quotes the message and links the submitted figure to the participants', () => {
    render(
      <RoundPanel
        assessmentId="a1"
        mode="analyst"
        participants={participants}
        release={{ viewerMayAct: true, assignedAnalyst: bob }}
        requestId="req1"
        rounds={{ current: openRound, latest: openRound, earlier: [], undecidedCount: 0 }}
      />,
    );
    const section = document.getElementById('response-round');
    expect(section).toHaveAttribute('tabindex', '-1');
    expect(screen.getByRole('heading', { level: 2, name: 'Round 1 is open for responses' })).toBeInTheDocument();
    expect(screen.getByText('Editing is paused until you close round 1.')).toBeInTheDocument();
    expect(screen.getByText(paragraph(/^Released .+ by Bob Doe$/))).toBeInTheDocument();
    expect(screen.getByText('Message to participants')).toBeInTheDocument();
    expect(screen.getByText('Please respond by Friday.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '1 of 2 responses submitted' })).toHaveAttribute('href', '#participants');
  });

  it('renders nothing before any round has opened', () => {
    const { container } = render(
      <RoundPanel assessmentId="a1" mode="analyst" participants={participants} release={{ viewerMayAct: true, assignedAnalyst: bob }} requestId="req1" rounds={{ current: null, latest: null, earlier: [], undecidedCount: 0 }} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

/* §2.1 (D-17, D-69): the Participants section. */
describe('the Participants section (§2.1)', () => {
  const risks = [
    { documentId: 'r1', riskNumber: 'RSK-0001', riskStatement: 'Attackers may compromise the portal.', riskOwner: 'riley-id' },
    { documentId: 'r2', riskNumber: 'RSK-0002', riskStatement: 'Data may leak.', riskOwner: null },
  ];
  const ownerNames = { 'riley-id': 'Riley Chen', 'jane-id': 'Jane Doe' };
  const section = (props: Partial<ParticipantsSectionProps> = {}) => {
    const onOpenNomination = vi.fn();
    render(
      <ParticipantsSection
        densityUserId="owner-key"
        nomination={{ allowed: true, line: null }}
        onOpenNomination={onOpenNomination}
        overlay={null}
        ownerNames={ownerNames}
        participants={[participants[0]!, { ...participants[1]!, ownedRiskCount: 1 }]}
        pending={false}
        risks={risks}
        roundNumber={null}
        stage="not-shared"
        {...props}
      />,
    );
    return { onOpenNomination };
  };

  it('before the first release lists the Requestor, says nothing is shared yet, and counts the owner coverage', () => {
    section();
    expect(screen.getByRole('heading', { level: 2, name: 'Participants' })).toHaveAttribute('tabindex', '-1');
    expect(document.getElementById('participants')).toBeInTheDocument();
    expect(screen.getByText('The Requestor and the risk owners read this assessment from its first release for response, and respond on their risks.')).toBeInTheDocument();
    expect(screen.getByText('Not shared yet. They can read it once you release it for response.')).toBeInTheDocument();
    expect(screen.getByText('1 of 2 risks have a risk owner')).toBeInTheDocument();
    expect(screen.getAllByText('Jane Doe').length).toBeGreaterThan(0);
    expect(screen.queryByRole('columnheader', { name: /response$/ })).not.toBeInTheDocument();
  });

  it('opens the sheet in one step, by risk, and from the figure with the risks that have no owner chosen', async () => {
    const user = userEvent.setup();
    const { onOpenNomination } = section();
    await user.click(screen.getByRole('button', { name: 'Set one owner for every risk' }));
    await user.click(screen.getByRole('button', { name: 'Set owners by risk' }));
    await user.click(screen.getByRole('button', { name: '1 without an owner' }));
    expect(onOpenNomination.mock.calls).toEqual([['every', []], ['selected', []], ['selected', ['r2']]]);
  });

  it('offers no action while a round is open and says why', () => {
    section({ nomination: { allowed: false, line: 'Risk owners can change once round 1 is closed.' } });
    expect(screen.getByText('Risk owners can change once round 1 is closed.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Set one owner for every risk' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '1 without an owner' })).not.toBeInTheDocument();
  });

  /* UR-13 (accessibility contract 1.3.1): the participants table has row headers on names. */
  it('heads each participant’s row with their name (UR-13)', () => {
    section();
    expect(screen.getByRole('rowheader', { name: 'Jane Doe' })).toBeInTheDocument();
    expect(screen.getByRole('rowheader', { name: 'Riley Chen' })).toBeInTheDocument();
  });

  it('once shared adds the round’s response and submitted columns', () => {
    section({ stage: 'released-for-response', roundNumber: 1, participants: [{ ...participants[0]!, responseStatus: 'submitted', submittedAt: '2026-11-07T02:00:00.000Z' }, { ...participants[1]!, responseStatus: 'requested' }] });
    expect(screen.getByRole('columnheader', { name: 'Round 1 response' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Submitted' })).toBeInTheDocument();
    expect(screen.queryByText('Not shared yet. They can read it once you release it for response.')).not.toBeInTheDocument();
    expect(screen.getAllByText('Not submitted').length).toBeGreaterThan(0);
  });

  it('applies the owners the page is changing at the pending opacity, with their counts', () => {
    section({ overlay: { r2: 'riley-id' }, pending: true });
    expect(screen.getByText('2 of 2 risks have a risk owner')).toBeInTheDocument();
    expect(document.querySelector('[data-pending="true"]')).not.toBeNull();
  });
});

/* §2.2 (X-13, X-40; D-17, D-55, D-70): the nomination sheet. */
describe('the nomination sheet (§2.2)', () => {
  const risks = [
    { documentId: 'r1', riskNumber: 'RSK-0001', riskStatement: 'Attackers may compromise the portal.', riskOwner: 'riley-id' },
    { documentId: 'r2', riskNumber: 'RSK-0002', riskStatement: 'Data may leak.', riskOwner: null },
  ];
  const jane = { documentId: 'jane-id', displayName: 'Jane Doe' };
  const sheet = (props: Partial<NominationSheetProps> = {}) => {
    const onApply = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <NominationSheet
        assessmentId="a1"
        initialMode="every"
        initialRiskIds={[]}
        notEligible={(person) => (person.documentId === 'bob-id' ? 'Assigned Security Analyst - can’t own a risk' : null)}
        onApply={onApply}
        onOpenChange={onOpenChange}
        open
        ownerKey="owner-key"
        ownerNames={{ 'riley-id': 'Riley Chen' }}
        risks={risks}
        searchOwners={vi.fn().mockResolvedValue({ ok: true, data: [jane] })}
        suggested={{ label: 'On this request', people: [{ ...jane, part: 'Requestor' }] }}
        {...props}
      />,
    );
    return { onApply, onOpenChange };
  };

  async function choosePerson(user: ReturnType<typeof userEvent.setup>) {
    const picker = screen.getByRole('combobox', { name: 'Risk owner' });
    await user.click(picker);
    await user.click(screen.getByRole('option', { name: /^Jane Doe/ }));
  }

  it('applies one owner to every risk, naming the person and the count on the action', async () => {
    const user = userEvent.setup();
    const { onApply } = sheet();
    const dialog = screen.getByRole('dialog', { name: 'Set risk owners' });
    expect(within(dialog).getByRole('radio', { name: 'Every risk (2)' })).toBeChecked();
    expect(within(dialog).getByRole('combobox', { name: 'Risk owner' })).toHaveAccessibleDescription(/Type at least 2 letters of a name\. People on this request are listed first\./);
    await choosePerson(user);
    await user.click(within(dialog).getByRole('button', { name: 'Set Jane Doe as risk owner of 2 risks' }));
    expect(onApply).toHaveBeenCalledWith(jane, ['r1', 'r2']);
  });

  /* F5 (§2.2; 17-UI-SPEC Spacing, X-13): the sheet's groups (Apply to, Risks, Risk owner) are 24px apart, on the scale. */
  it('sets the sheet’s groups 24px apart (F5)', () => {
    sheet({ initialMode: 'selected' });
    const dialog = screen.getByRole('dialog', { name: 'Set risk owners' });
    const groups = within(dialog).getByRole('group', { name: 'Risks' }).parentElement as HTMLElement;
    expect(groups).toContainElement(within(dialog).getByRole('combobox', { name: 'Risk owner' }));
    expect(groups).toHaveClass('grid', 'gap-6');
    expect(groups).not.toHaveClass('gap-5');
  });

  it('asks for a person, and for a risk when applying to selected risks', async () => {
    const user = userEvent.setup();
    const { onApply } = sheet({ initialMode: 'selected' });
    const dialog = screen.getByRole('dialog', { name: 'Set risk owners' });
    await user.click(within(dialog).getByRole('button', { name: 'Set risk owner' }));
    expect(within(dialog).getByText('Choose a risk owner.')).toBeInTheDocument();
    expect(within(dialog).getByText('Choose at least one risk.')).toBeInTheDocument();
    expect(onApply).not.toHaveBeenCalled();
    const fieldset = within(dialog).getByRole('group', { name: 'Risks' });
    expect(within(fieldset).getByText('Owner: Riley Chen')).toBeInTheDocument();
    expect(within(fieldset).getByText('No owner')).toBeInTheDocument();
    await user.click(within(fieldset).getByRole('checkbox', { name: /RSK-0002/ }));
    await choosePerson(user);
    await user.click(within(dialog).getByRole('button', { name: 'Set Jane Doe as risk owner of 1 risk' }));
    expect(onApply).toHaveBeenCalledWith(jane, ['r2']);
  });

  it('starts with the risks the figure chose, and Select all checks the rest', async () => {
    const user = userEvent.setup();
    sheet({ initialMode: 'selected', initialRiskIds: ['r2'] });
    const fieldset = screen.getByRole('group', { name: 'Risks' });
    expect(within(fieldset).getByRole('checkbox', { name: /RSK-0002/ })).toBeChecked();
    expect(within(fieldset).getByRole('checkbox', { name: /RSK-0001/ })).not.toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Select all' }));
    expect(within(fieldset).getByRole('checkbox', { name: /RSK-0001/ })).toBeChecked();
    expect(screen.queryByRole('button', { name: 'Select all' })).not.toBeInTheDocument();
  });

  it('keeps the chosen person in the session store until the change applies', async () => {
    const user = userEvent.setup();
    sheet();
    await choosePerson(user);
    expect(window.sessionStorage.length).toBe(1);
    cleanup();
    sheet();
    expect(screen.getByText('Selected risk owner: Jane Doe')).toBeInTheDocument();
  });

  /* UR-04 (§2.2; X-13; contract 2.4.3): focus goes to the Participants heading after Apply, to the opener after Close or Escape. */
  it('returns focus to the Participants heading after Apply, and to its opener after Close or Escape (UR-04)', async () => {
    const user = userEvent.setup();
    function Host() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <h2 id={PARTICIPANTS_HEADING_ID} tabIndex={-1}>Participants</h2>
          <button onClick={() => setOpen(true)} type="button">Set one owner for every risk</button>
          {open ? (
            <NominationSheet
              assessmentId="a1"
              initialMode="every"
              initialRiskIds={[]}
              notEligible={() => null}
              onApply={vi.fn()}
              onOpenChange={(next) => { if (!next) setOpen(false); }}
              open
              ownerKey="owner-key"
              ownerNames={{ 'riley-id': 'Riley Chen' }}
              risks={risks}
              searchOwners={vi.fn().mockResolvedValue({ ok: true, data: [jane] })}
              suggested={{ label: 'On this request', people: [{ ...jane, part: 'Requestor' }] }}
            />
          ) : null}
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'Set one owner for every risk' });
    await user.click(opener);
    await screen.findByRole('dialog', { name: 'Set risk owners' });
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(opener).toHaveFocus());
    await user.click(opener);
    await user.click(within(await screen.findByRole('dialog', { name: 'Set risk owners' })).getByRole('button', { name: 'Close risk owners' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(opener).toHaveFocus());
    await user.click(opener);
    const dialog = await screen.findByRole('dialog', { name: 'Set risk owners' });
    await choosePerson(user);
    await user.click(within(dialog).getByRole('button', { name: 'Set Jane Doe as risk owner of 2 risks' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Participants' })).toHaveFocus());
  });

  /* UR-14 (accessibility contract 3.3.1): Set risk owner moves focus to the first invalid field, which its error describes. */
  it('moves focus to the Risk owner picker, described by its error, when no one is chosen (UR-14)', async () => {
    const user = userEvent.setup();
    sheet();
    const dialog = screen.getByRole('dialog', { name: 'Set risk owners' });
    await user.click(within(dialog).getByRole('button', { name: 'Set risk owner' }));
    const picker = within(dialog).getByRole('combobox', { name: 'Risk owner' });
    expect(picker).toHaveFocus();
    expect(picker).toHaveAccessibleDescription(expect.stringContaining('Choose a risk owner.'));
  });

  it('moves focus to the first risk, its group described by the error, when selected risks has none (UR-14)', async () => {
    const user = userEvent.setup();
    sheet({ initialMode: 'selected' });
    const dialog = screen.getByRole('dialog', { name: 'Set risk owners' });
    await user.click(within(dialog).getByRole('button', { name: 'Set risk owner' }));
    expect(within(dialog).getByRole('checkbox', { name: /RSK-0001/ })).toHaveFocus();
    expect(within(dialog).getByRole('group', { name: 'Risks' })).toHaveAccessibleDescription('Choose at least one risk.');
  });

  /* UR-11 (§2.2): the opener's mode wins over a kept choice's; the kept person and risks stay. */
  it('opens on the opener’s mode over a kept choice, keeping its person and risks (UR-11)', async () => {
    const user = userEvent.setup();
    sheet({ initialMode: 'selected' });
    await user.click(within(screen.getByRole('group', { name: 'Risks' })).getByRole('checkbox', { name: /RSK-0002/ }));
    await choosePerson(user);
    cleanup();
    sheet({ initialMode: 'every' });
    expect(screen.getByRole('radio', { name: 'Every risk (2)' })).toBeChecked();
    expect(screen.getByText('Selected risk owner: Jane Doe')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Selected risks' }));
    expect(within(screen.getByRole('group', { name: 'Risks' })).getByRole('checkbox', { name: /RSK-0002/ })).toBeChecked();
  });
});

/* §2.2 (X-14; D-70): the nomination applies at once, offers Undo, and rolls back with U1. */
describe('nominating risk owners (§2.2)', () => {
  const risks = [
    { documentId: 'r1', riskNumber: 'RSK-0001', riskStatement: 'A', riskOwner: 'riley-id' },
    { documentId: 'r2', riskNumber: 'RSK-0002', riskStatement: 'B', riskOwner: null },
  ];
  const jane = { documentId: 'jane-id', displayName: 'Jane Doe' };
  let api: ReturnType<typeof useRiskOwnerNomination> | null = null;
  function Harness() {
    api = useRiskOwnerNomination({ assessmentId: 'a1', requestId: 'req1', risks, roundNumber: null });
    return <p data-testid="overlay">{JSON.stringify(api.overlay)}</p>;
  }
  const toastError = vi.spyOn(toast, 'error').mockImplementation(() => 'id');
  const toastInfo = vi.spyOn(toast, 'info').mockImplementation(() => 'id');
  afterEach(() => { toastError.mockClear(); toastInfo.mockClear(); });

  it('sends the pairs, shows them pending, toasts the change with Undo, and Undo sends the previous owners back', async () => {
    actions.nominateRiskOwnersAction
      .mockResolvedValueOnce({ ok: true, data: { applied: [{ riskId: 'r1', previousOwnerId: 'riley-id', ownerId: 'jane-id' }, { riskId: 'r2', previousOwnerId: null, ownerId: 'jane-id' }], unchanged: [] } })
      .mockResolvedValueOnce({ ok: true, data: { applied: [], unchanged: [] } });
    render(<Harness />);
    await act(async () => { await api!.apply(jane, ['r1', 'r2']); });
    expect(actions.nominateRiskOwnersAction).toHaveBeenCalledWith({ assessmentId: 'a1', requestId: 'req1', owners: [{ riskId: 'r1', ownerId: 'jane-id' }, { riskId: 'r2', ownerId: 'jane-id' }], ownerName: 'Jane Doe' });
    expect(successToast).toHaveBeenCalledWith('Jane Doe is now the risk owner of 2 risks.', expect.objectContaining({ action: expect.objectContaining({ label: 'Undo' }) }));
    expect(routerRefresh).toHaveBeenCalled();
    const undo = successToast.mock.calls[0]![1].action;
    await act(async () => { undo.onClick(); });
    await waitFor(() => expect(actions.nominateRiskOwnersAction).toHaveBeenLastCalledWith({ assessmentId: 'a1', requestId: 'req1', owners: [{ riskId: 'r1', ownerId: 'riley-id' }, { riskId: 'r2', ownerId: null }], ownerName: null }));
    await waitFor(() => expect(successToast).toHaveBeenLastCalledWith('Risk owners restored.'));
  });

  it('says the person already owns the risks when nothing changed, with no Undo', async () => {
    actions.nominateRiskOwnersAction.mockResolvedValue({ ok: true, data: { applied: [], unchanged: [{ riskId: 'r1' }] } });
    render(<Harness />);
    await act(async () => { await api!.apply(jane, ['r1']); });
    expect(toastInfo).toHaveBeenCalledWith('Jane Doe already owns that risk.');
    expect(successToast).not.toHaveBeenCalled();
  });

  it('rolls back and toasts U1’s sentence when refused', async () => {
    actions.nominateRiskOwnersAction.mockResolvedValue({ ok: false, kind: 'field', status: 409, reason: 'OWNER_IS_ASSIGNED_ANALYST', message: 'Jane Doe is the Security Analyst assigned to this request, so they can’t own its risks. Choose someone else.' });
    render(<Harness />);
    await act(async () => { await api!.apply(jane, ['r1', 'r2']); });
    expect(screen.getByTestId('overlay')).toHaveTextContent('null');
    expect(toastError).toHaveBeenCalledWith('Risk owners not set', expect.objectContaining({ description: 'Jane Doe is the Security Analyst assigned to this request, so they can’t own its risks. Choose someone else.' }));
  });
});

/* §4.1 and §4.2 (D-12; X-36; orchestrator amendment 2): closing the round, the closed states and the earlier rounds. */
describe('closing the round (§4.2) and the closed round panel (§4.1)', () => {
  const submitted = (person: (typeof participants)[number]) => ({ ...person, responseStatus: 'submitted' as const, submittedAt: '2026-11-07T02:00:00.000Z' });
  const panel = (props: Partial<RoundPanelProps> = {}) => render(
    <RoundPanel
      assessmentId="a1"
      mode="analyst"
      participants={participants.map(submitted)}
      release={{ viewerMayAct: true, assignedAnalyst: bob }}
      requestId="req1"
      rounds={{ current: { ...openRound, submittedCount: 2 }, latest: { ...openRound, submittedCount: 2 }, earlier: [], undecidedCount: 0 }}
      undecidedHref="#risk-r1-responses"
      {...props}
    />,
  );
  const closedRound: ResponseRound = { ...openRound, submittedCount: 2, closedAt: '2026-11-08T03:00:00.000Z', closedBy: bob };

  it('closes at once when everyone has submitted, toasts the proposals awaiting a decision and refreshes the page', async () => {
    const user = userEvent.setup();
    actions.closeResponseRoundAction.mockResolvedValue({ ok: true, data: { round: closedRound, undecidedCount: 2 } });
    panel();
    await user.click(screen.getByRole('button', { name: 'Close round 1' }));
    expect(actions.closeResponseRoundAction).toHaveBeenCalledWith({ assessmentId: 'a1', requestId: 'req1', roundNumber: 1, assignedAnalystName: 'Bob Doe' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(successToast).toHaveBeenCalledWith('Round 1 closed. 2 proposals await your decision.'));
    expect(routerRefresh).toHaveBeenCalled();
  });

  it('words the toast for one proposal, and for none', async () => {
    const user = userEvent.setup();
    actions.closeResponseRoundAction.mockResolvedValueOnce({ ok: true, data: { round: closedRound, undecidedCount: 1 } }).mockResolvedValueOnce({ ok: true, data: { round: closedRound, undecidedCount: 0 } });
    panel();
    await user.click(screen.getByRole('button', { name: 'Close round 1' }));
    await waitFor(() => expect(successToast).toHaveBeenLastCalledWith('Round 1 closed. 1 proposal awaits your decision.'));
    cleanup();
    panel();
    await user.click(screen.getByRole('button', { name: 'Close round 1' }));
    await waitFor(() => expect(successToast).toHaveBeenLastCalledWith('Round 1 closed.'));
  });

  /* UR-05 (accessibility contract 2.4.3): Keep round open returns focus to Close round. */
  it('returns focus to Close round when the analyst keeps the round open (UR-05)', async () => {
    const user = userEvent.setup();
    panel({ participants: [submitted(participants[0]!), { ...participants[1]!, responseStatus: 'draft' }], rounds: { current: openRound, latest: openRound, earlier: [], undecidedCount: 0 } });
    const opener = screen.getByRole('button', { name: 'Close round 1' });
    await user.click(opener);
    await user.click(within(await screen.findByRole('dialog', { name: 'Close round 1?' })).getByRole('button', { name: 'Keep round open' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it('confirms only when someone is outstanding, naming them, with Keep round open', async () => {
    const user = userEvent.setup();
    actions.closeResponseRoundAction.mockResolvedValue({ ok: false, kind: 'blocked', status: 409, reason: 'RESPONSE_ROUND_NOT_OPEN', message: 'Round 1 is already closed. Refresh the page to see where it stands.' });
    panel({ participants: [submitted(participants[0]!), { ...participants[1]!, responseStatus: 'draft' }], rounds: { current: openRound, latest: openRound, earlier: [], undecidedCount: 0 } });
    await user.click(screen.getByRole('button', { name: 'Close round 1' }));
    const dialog = await screen.findByRole('dialog', { name: 'Close round 1?' });
    expect(within(dialog).getByText('Riley Chen hasn’t submitted a response. Closing ends their turn in this round. Their drafts are kept and come back if you open another round.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Keep round open' })).toBeInTheDocument();
    expect(actions.closeResponseRoundAction).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Close round 1' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Round 1 is already closed. Refresh the page to see where it stands.');
  });

  it('tells another analyst who closes the round', () => {
    panel({ release: { viewerMayAct: false, assignedAnalyst: bob } });
    expect(screen.getByText('Bob Doe, the assigned Security Analyst, closes this round.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Close round 1' })).not.toBeInTheDocument();
  });

  it('heads a closed round, links the proposals awaiting a decision, or says every one is decided', () => {
    panel({ rounds: { current: null, latest: closedRound, earlier: [], undecidedCount: 2 } });
    expect(screen.getByRole('heading', { level: 2, name: 'Round 1 closed' })).toBeInTheDocument();
    expect(screen.getByText(paragraph(/^Closed .+ by Bob Doe$/))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '2 proposals awaiting your decision' })).toHaveAttribute('href', '#risk-r1-responses');
    cleanup();
    panel({ rounds: { current: null, latest: closedRound, earlier: [], undecidedCount: 0 } });
    expect(screen.getByText('Every proposal from round 1 is decided.')).toBeInTheDocument();
  });

  it('lists the earlier rounds on demand', async () => {
    const user = userEvent.setup();
    const first: ResponseRound = { ...openRound, number: 1, openedAt: '2026-10-01T01:00:00.000Z', closedAt: '2026-10-03T01:00:00.000Z', submittedCount: 1, askedCount: 2 };
    const second: ResponseRound = { ...closedRound, number: 2 };
    panel({ rounds: { current: null, latest: second, earlier: [first], undecidedCount: 0 } });
    const toggle = screen.getByRole('button', { name: 'Earlier rounds (1)' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(paragraph(/^Round 1 · 1 Oct 2026 to 3 Oct 2026 · 1 of 2 responses submitted$/))).toBeInTheDocument();
  });
});
