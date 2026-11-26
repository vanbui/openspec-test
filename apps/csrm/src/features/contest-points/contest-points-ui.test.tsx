import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ContestEntry, ContestPointDetail, ContestPointList, ContestPointSummary } from './contest-schema';

/*
 * Phase 17.2 (17.2-11; D-05, D-07, D-10, D-14, D-16, D-23 to D-26; F-W6, F-W8; 17.2-UI-SPEC §4, §5, §13): the points
 * panel, the point sheet and the participant page's server read, with the actions and the typed service mocked.
 */

const mocks = vi.hoisted(() => ({
  loadContestPointsAction: vi.fn(),
  loadContestPointAction: vi.fn(),
  replyToContestPointAction: vi.fn(),
  listContestPoints: vi.fn(),
  replace: vi.fn(),
  searchParams: new URLSearchParams(),
}));

vi.mock('./contest-actions', () => ({
  loadContestPointsAction: mocks.loadContestPointsAction,
  loadContestPointAction: mocks.loadContestPointAction,
  replyToContestPointAction: mocks.replyToContestPointAction,
}));
vi.mock('./contest-service', () => ({ listContestPoints: mocks.listContestPoints }));
vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/app/assessments/assessment-1',
  useRouter: () => ({ replace: mocks.replace, refresh: vi.fn(), push: vi.fn() }),
  useSearchParams: () => mocks.searchParams,
}));

const { ContestPointsPanel } = await import('./contest-points-panel');
const { ContestPointSheet } = await import('./contest-point-sheet');

const target = (label: string, kind: ContestPointSummary['target']['kind'] = 'risk-field') => ({
  kind, field: 'treatmentPlan', key: label, label, riskId: 'risk-2', riskNumber: 'R-002', controlImplementationId: null, controlName: null,
});

export function summary(overrides: Partial<ContestPointSummary> = {}): ContestPointSummary {
  return {
    number: 1,
    status: 'open',
    target: target('R-002 · Treatment plan'),
    leftAssessment: false,
    reason: 'The plan names a tool we retired.',
    raisedBy: { name: 'Jane Doe' },
    raiserParts: ['risk-owner'],
    roundNumber: 1,
    raisedAt: '2027-03-12T01:00:00.000Z',
    latestAnswer: null,
    replyCount: 1,
    followsUpNumber: null,
    ...overrides,
  };
}

export function entry(overrides: Partial<ContestEntry> = {}): ContestEntry {
  return {
    sequence: 1, kind: 'reply', authorName: 'Jane Doe', authorParts: ['risk-owner'], body: 'Which bank tool is meant?', answerOutcome: null,
    viaUndo: false, postedAt: '2027-03-12T02:00:00.000Z', replacedAt: null, ...overrides,
  };
}

const acts = {
  reply: { allowed: true }, answer: { allowed: false, outcomes: [] }, resolve: { allowed: false }, withdraw: { allowed: false }, undo: { allowed: false },
} as const;

export function detail(overrides: Partial<ContestPointDetail> = {}): ContestPointDetail {
  return {
    ...summary(),
    snapshot: null,
    comparison: null,
    thread: { entries: [entry()], earlierCount: 0 },
    viewerActs: { ...acts, reply: { ...acts.reply }, answer: { allowed: false, outcomes: [] }, resolve: { allowed: false }, withdraw: { allowed: false }, undo: { allowed: false } },
    ...overrides,
  };
}

/** WC-11: a line whose user-supplied run sits in a <bdi>, matched on the element that holds the whole line. */
const wholeText = (text: string) => (_content: string, element: Element | null): boolean => element?.textContent === text && !Array.from(element.children).some((child) => child.textContent === text);

const twoPoints: ContestPointList = {
  points: [
    summary({
      number: 2, status: 'answered', target: target('Assessment details · Overall rating', 'assessment-field'),
      latestAnswer: { outcome: 'kept', byName: 'Sam Analyst', at: '2027-03-13T01:00:00.000Z' }, reason: 'High is too strong.',
    }),
    summary(),
  ],
  pagination: { page: 1, pageSize: 25, pageCount: 1, total: 2 },
  counts: { open: 1, answered: 1, closed: 0 },
};

beforeEach(() => {
  for (const mock of [mocks.loadContestPointsAction, mocks.loadContestPointAction, mocks.replyToContestPointAction, mocks.listContestPoints, mocks.replace]) mock.mockReset();
  mocks.searchParams = new URLSearchParams();
  window.history.replaceState(null, '', '/app/assessments/assessment-1');
  sessionStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe('the Contest points panel (§4)', () => {
  it('renders the count line and open points first, each with its target, badge, reason and attribution', () => {
    render(<ContestPointsPanel actor="participant" assessmentId="assessment-1" canRaise={null} initial={twoPoints} roundNumbers={[1]} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Contest points' })).toHaveAttribute('id', 'contest-points');
    expect(screen.getByText('1 open · 1 answered · 0 closed')).toBeInTheDocument();
    const links = screen.getAllByRole('link', { name: /^Point \d/ });
    expect(links.map((link) => link.textContent)).toEqual(['Point 1 · R-002 · Treatment plan', 'Point 2 · Assessment details · Overall rating']);
    const first = links[0]!.closest('article')!;
    expect(within(first).getByText('Open')).toBeInTheDocument();
    expect(within(first).getByText('The plan names a tool we retired.')).toBeInTheDocument();
    expect(within(first).getByText(/^Raised by Jane Doe · Risk owner · Round 1 · /)).toBeInTheDocument();
    expect(within(first).getByText('Waiting for the Security Analyst’s answer')).toBeInTheDocument();
    /* U-02 (17.2-UI-SPEC Typography): every point number and round number in tabular-nums. */
    for (const link of links) expect(link).toHaveClass('tabular-nums');
    expect(within(first).getByText(/^Raised by Jane Doe · Risk owner · Round 1 · /)).toHaveClass('tabular-nums');
    expect(within(links[1]!.closest('article')!).getByText(/^Answered: Kept by Sam Analyst · /)).toBeInTheDocument();
  });

  it('reads the nameless form for a raiser with no name to show, never an empty name (pilot amendment 3)', () => {
    render(<ContestPointsPanel actor="participant" assessmentId="assessment-1" canRaise={null} initial={{ ...twoPoints, points: [summary({ raisedBy: { name: '  ' } })] }} roundNumbers={[1]} />);
    expect(screen.getByText(/^Raised · Risk owner · Round 1 · /)).toBeInTheDocument();
    expect(screen.queryByText(/Raised by\s+·/)).not.toBeInTheDocument();
  });

  it('renders a reason with markup as plain text (T-17.2-33)', () => {
    const { container } = render(<ContestPointsPanel actor="participant" assessmentId="assessment-1" canRaise={null} initial={{ ...twoPoints, points: [summary({ reason: '<b>bold</b> **strong** https://example.test' })] }} roundNumbers={[1]} />);
    expect(screen.getByText('<b>bold</b> **strong** https://example.test')).toBeInTheDocument();
    expect(container.querySelector('[data-contest-reason] b, [data-contest-reason] strong, [data-contest-reason] a')).toBeNull();
  });

  it('shows the raise line when the served act refuses raising, and nothing for an analyst who takes no part (D-19)', () => {
    const { rerender } = render(<ContestPointsPanel actor="participant" assessmentId="assessment-1" canRaise={false} initial={twoPoints} roundNumbers={[1]} />);
    expect(screen.getByText('You can raise contest points while an acceptance round is open.')).toBeInTheDocument();
    rerender(<ContestPointsPanel actor="analyst" assessmentId="assessment-1" canRaise={null} initial={twoPoints} roundNumbers={[1]} />);
    expect(screen.queryByText('You can raise contest points while an acceptance round is open.')).not.toBeInTheDocument();
  });

  it('opens Point 1 in a sheet titled Contest point 1 with focus on its title and the hash #point-1', async () => {
    const user = userEvent.setup();
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail({ thread: { entries: [entry(), entry({ sequence: 2, kind: 'answer', authorName: 'Sam Analyst', authorParts: ['security-analyst'], body: 'It stays.', answerOutcome: 'kept', replacedAt: '2027-03-14T01:00:00.000Z' }), entry({ sequence: 3, kind: 'answer', authorName: 'Sam Analyst', authorParts: ['security-analyst'], body: 'It still stays.', answerOutcome: 'kept' })], earlierCount: 0 } }) });
    render(<ContestPointsPanel actor="participant" assessmentId="assessment-1" canRaise={null} initial={twoPoints} roundNumbers={[1]} />);
    await user.click(screen.getByRole('link', { name: 'Point 1 · R-002 · Treatment plan' }));
    const title = await screen.findByRole('heading', { name: 'Contest point 1' });
    await waitFor(() => expect(title).toHaveFocus());
    /* U-02 (17.2-UI-SPEC Typography): the sheet title's point number in tabular-nums. */
    expect(title).toHaveClass('tabular-nums');
    expect(window.location.hash).toBe('#point-1');
    expect(mocks.loadContestPointAction).toHaveBeenCalledWith({ assessmentId: 'assessment-1', pointNumber: 1 });
    const thread = await screen.findByRole('list', { name: 'Thread on Point 1' });
    expect(within(thread).getByText('Which bank tool is meant?')).toBeInTheDocument();
    expect(within(thread).getByText('Jane Doe')).toBeInTheDocument();
    expect(within(thread).getAllByRole('group', { name: 'Answer: Kept' })).toHaveLength(2);
    expect(within(thread).getByText(/^Replaced by a later answer /)).toBeInTheDocument();
  });

  it('opens the sheet when the page opens with #point-1, and focuses the h2 with #contest-points (useHashLanding)', async () => {
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail() });
    window.history.replaceState(null, '', '/app/assessments/assessment-1#point-1');
    const { unmount } = render(<ContestPointsPanel actor="participant" assessmentId="assessment-1" canRaise={null} initial={twoPoints} roundNumbers={[1]} />);
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Contest point 1' })).toHaveFocus());
    unmount();
    window.history.replaceState(null, '', '/app/assessments/assessment-1#contest-points');
    render(<ContestPointsPanel actor="participant" assessmentId="assessment-1" canRaise={null} initial={twoPoints} roundNumbers={[1]} />);
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Contest points' })).toHaveFocus());
  });
});

describe('the point sheet (§5.1, §5.3)', () => {
  it('reads the reason in typographic quotes, a follows-up link, and the nameless answer well and reply (pilot amendment 3)', async () => {
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail({
      followsUpNumber: 3,
      thread: { entries: [entry({ authorName: '' }), entry({ sequence: 2, kind: 'answer', authorName: null, authorParts: ['security-analyst'], body: 'Kept.', answerOutcome: 'kept' })], earlierCount: 0 },
    }) });
    render(<ContestPointSheet actor="participant" assessmentId="assessment-1" onClose={() => undefined} pointNumber={1} />);
    expect(await screen.findByText(wholeText('“The plan names a tool we retired.”'))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Follows up Point 3' })).toHaveAttribute('href', '#point-3');
    /* U-02 (17.2-UI-SPEC Typography): the follows-up link and the raised-by line in tabular-nums. */
    expect(screen.getByRole('link', { name: 'Follows up Point 3' })).toHaveClass('tabular-nums');
    expect(screen.getByText(/^Raised by Jane Doe · Risk owner · Round 1 · /)).toHaveClass('tabular-nums');
    const thread = screen.getByRole('list', { name: 'Thread on Point 1' });
    expect(within(thread).getByText(/^Security Analyst · /)).toBeInTheDocument();
    expect(within(thread).getByText(/^Risk owner · /)).toBeInTheDocument();
    expect(within(thread).queryByText(/^\s*·/)).not.toBeInTheDocument();
  });

  it('leaves out an undo whose undone entry is not on the loaded page, and names a loaded one (17.2-10 decision 13)', async () => {
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail({ thread: { entries: [entry({ sequence: 7, kind: 'undo', authorName: 'Jane Doe' }), entry({ sequence: 8, kind: 'resolved' }), entry({ sequence: 9, kind: 'undo' })], earlierCount: 6 } }) });
    render(<ContestPointSheet actor="participant" assessmentId="assessment-1" onClose={() => undefined} pointNumber={1} />);
    const thread = await screen.findByRole('list', { name: 'Thread on Point 1' });
    expect(within(thread).getByText(/^Jane Doe resolved this point · /)).toBeInTheDocument();
    expect(within(thread).getAllByText(/^Jane Doe undid the resolution · /)).toHaveLength(1);
  });

  /* WC-13 (§5.1): the target is a RecordLink to it on the page while it is part of the assessment, plain text once it left. */
  it('links the sheet’s target to its place on the page, and leaves a target that left as plain text', async () => {
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail() });
    const first = render(<ContestPointSheet actor="participant" assessmentId="assessment-1" onClose={() => undefined} pointNumber={1} />);
    expect(await screen.findByRole('link', { name: 'R-002 · Treatment plan' })).toHaveAttribute('href', '#risk-risk-2');
    first.unmount();
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail({ target: target('Assessment details · Overall rating', 'assessment-field') }) });
    const second = render(<ContestPointSheet actor="participant" assessmentId="assessment-1" onClose={() => undefined} pointNumber={1} />);
    expect(await screen.findByRole('link', { name: 'Assessment details · Overall rating' })).toHaveAttribute('href', '#assessment-overview');
    second.unmount();
    const third = render(<ContestPointSheet actor="analyst" assessmentId="assessment-1" onClose={() => undefined} pointNumber={1} />);
    expect(await screen.findByRole('link', { name: 'Assessment details · Overall rating' })).toHaveAttribute('href', '#assessment-details');
    third.unmount();
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail({ leftAssessment: true }) });
    render(<ContestPointSheet actor="participant" assessmentId="assessment-1" onClose={() => undefined} pointNumber={1} />);
    expect(await screen.findAllByText('R-002 · Treatment plan')).not.toHaveLength(0);
    expect(screen.queryByRole('link', { name: 'R-002 · Treatment plan' })).not.toBeInTheDocument();
  });

  it('closes the sheet when its target link is followed, so the target shows', async () => {
    const user = userEvent.setup();
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail() });
    render(<ContestPointsPanel actor="participant" assessmentId="assessment-1" canRaise={null} initial={twoPoints} roundNumbers={[1]} />);
    await user.click(screen.getByRole('link', { name: /^Point 1 · / }));
    const dialog = await screen.findByRole('dialog', { name: 'Contest point 1' });
    await waitFor(() => expect(within(dialog).getByRole('heading', { name: 'Contest point 1' })).toHaveFocus());
    await user.click(await within(dialog).findByRole('link', { name: 'R-002 · Treatment plan' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Contest point 1' })).not.toBeInTheDocument());
  });

  /* WC-13 (§5.3): the resolved, withdrawn and undo lines carry their §1 icon at 12px, hidden from assistive technology. */
  it('gives the resolved, withdrawn and undo lines their 12px icons, aria-hidden', async () => {
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail({ thread: { entries: [entry({ sequence: 2, kind: 'resolved' }), entry({ sequence: 3, kind: 'undo' }), entry({ sequence: 4, kind: 'withdrawn' })], earlierCount: 0 } }) });
    render(<ContestPointSheet actor="participant" assessmentId="assessment-1" onClose={() => undefined} pointNumber={1} />);
    const thread = await screen.findByRole('list', { name: 'Thread on Point 1' });
    for (const [line, icon] of [[/^Jane Doe resolved this point · /, 'lucide-message-square-check'], [/^Jane Doe undid the resolution · /, 'lucide-undo-2'], [/^Jane Doe withdrew this point · /, 'lucide-message-square-off']] as const) {
      const item = within(thread).getByText(line).closest('li')!;
      const svg = item.querySelector('svg');
      expect(svg).toHaveAttribute('aria-hidden', 'true');
      expect(svg).toHaveClass('size-3');
      expect(svg!.getAttribute('class')).toContain(icon);
    }
  });

  /* WC-11: user-supplied runs inside surrounding copy are bidi-isolated, so an override in one never reorders the rest. */
  it('isolates the reason inside its quotes and the target label in the sheet', async () => {
    const rlo = 'Plan \u202Ereversed';
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail({ reason: rlo, target: target('R-002 · \u202Etool') }) });
    render(<ContestPointSheet actor="participant" assessmentId="assessment-1" onClose={() => undefined} pointNumber={1} />);
    const reason = await screen.findByText(rlo, { selector: 'bdi' });
    expect(reason.parentElement).toHaveTextContent(`“${rlo}”`);
    expect(screen.getByText('R-002 · \u202Etool', { selector: 'bdi' })).toBeInTheDocument();
  });

  /* U-04 (17.2-UI-SPEC Spacing): §5.1's blocks sit 16px apart; the scale has no 20px. */
  it('sets the sheet body’s blocks 16px apart, never 20px (U-04)', async () => {
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail() });
    render(<ContestPointSheet actor="participant" assessmentId="assessment-1" onClose={() => undefined} pointNumber={1} />);
    const dialog = await screen.findByRole('dialog', { name: 'Contest point 1' });
    const body = (await within(dialog).findByText('Contested')).closest('section')!.parentElement!;
    expect(body).toHaveClass('gap-4');
    expect(dialog.querySelector('.gap-5')).toBeNull();
  });

  it('shows No replies yet for an empty thread, and the load failure with Try again', async () => {
    const user = userEvent.setup();
    mocks.loadContestPointAction.mockResolvedValueOnce({ ok: false, refusal: { kind: 'retryable', message: 'x' } }).mockResolvedValueOnce({ ok: true, data: detail({ thread: { entries: [], earlierCount: 0 } }) });
    render(<ContestPointSheet actor="participant" assessmentId="assessment-1" onClose={() => undefined} pointNumber={4} />);
    expect(await screen.findByText('We couldn’t load Point 4')).toBeInTheDocument();
    /* U-02 (17.2-UI-SPEC Typography): the failure's point number in tabular-nums. */
    expect(screen.getByText('We couldn’t load Point 4')).toHaveClass('tabular-nums');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No replies yet')).toBeInTheDocument();
  });

  it('shows a sheet skeleton only after 300ms', async () => {
    vi.useFakeTimers();
    mocks.loadContestPointAction.mockReturnValue(new Promise(() => undefined));
    render(<ContestPointSheet actor="participant" assessmentId="assessment-1" onClose={() => undefined} pointNumber={1} />);
    expect(screen.queryByRole('status', { name: 'Loading Point 1' })).not.toBeInTheDocument();
    await act(async () => { vi.advanceTimersByTime(301); });
    expect(screen.getByRole('status', { name: 'Loading Point 1' })).toBeInTheDocument();
  });
});

describe('the participant page’s server read (§4; D-25)', () => {
  it('reads the first page of points only once the projection shows an acceptance round, with the address’s filter', async () => {
    const { participantContestPoints } = await import('./participant-contest-points');
    mocks.listContestPoints.mockResolvedValue({ data: twoPoints, error: null });
    expect(await participantContestPoints('assessment-1', { acceptanceRound: null, viewerContestActs: undefined }, {})).toBeNull();
    expect(mocks.listContestPoints).not.toHaveBeenCalled();
    const read = await participantContestPoints('assessment-1', { acceptanceRound: { number: 2 }, viewerContestActs: { raise: { allowed: true }, sendBack: { allowed: false, ownOpenPointCount: 0 } } }, { points: 'open' });
    expect(mocks.listContestPoints).toHaveBeenCalledWith('assessment-1', { points: 'open' });
    expect(read).toEqual({ initial: twoPoints, canRaise: true, roundNumbers: [1, 2] });
  });

  it('reads a risk’s points with the served riskId when the address names a risk the page shows (ruling 32)', async () => {
    const { participantContestPoints } = await import('./participant-contest-points');
    mocks.listContestPoints.mockResolvedValue({ data: twoPoints, error: null });
    const facts = { acceptanceRound: { number: 1 }, viewerContestActs: { raise: { allowed: true }, sendBack: { allowed: false, ownOpenPointCount: 0 } } };
    await participantContestPoints('assessment-1', facts, { targetRisk: 'risk-2' }, ['risk-1', 'risk-2']);
    expect(mocks.listContestPoints).toHaveBeenLastCalledWith('assessment-1', { points: 'all', riskId: 'risk-2' });
    await participantContestPoints('assessment-1', facts, { targetRisk: 'risk-9' }, ['risk-1', 'risk-2']);
    expect(mocks.listContestPoints).toHaveBeenLastCalledWith('assessment-1', { points: 'all' });
  });

  /* WC-04 (as ruling 37 decision 6 rules for targetRisk): a target the page does not show is no filter. */
  it('reads a target the page shows, and an unknown target as no filter', async () => {
    const { participantContestPoints } = await import('./participant-contest-points');
    mocks.listContestPoints.mockResolvedValue({ data: twoPoints, error: null });
    const facts = { acceptanceRound: { number: 1 }, viewerContestActs: { raise: { allowed: true }, sendBack: { allowed: false, ownOpenPointCount: 0 } } };
    await participantContestPoints('assessment-1', facts, { target: 'risk:risk-2:treatmentPlan' }, ['risk-2'], ['risk:risk-2:treatmentPlan']);
    expect(mocks.listContestPoints).toHaveBeenLastCalledWith('assessment-1', { points: 'all', target: 'risk:risk-2:treatmentPlan' });
    await participantContestPoints('assessment-1', facts, { target: 'risk:risk-9:treatmentPlan' }, ['risk-2'], ['risk:risk-2:treatmentPlan']);
    expect(mocks.listContestPoints).toHaveBeenLastCalledWith('assessment-1', { points: 'all' });
  });

  it('hands the panel a failed read as null, so it shows its error state', async () => {
    const { participantContestPoints } = await import('./participant-contest-points');
    mocks.listContestPoints.mockResolvedValue({ data: null, error: { status: 500 } });
    expect(await participantContestPoints('assessment-1', { acceptanceRound: { number: 1 } }, {})).toEqual({ initial: null, canRaise: false, roundNumbers: [1] });
  });
});

describe('replies in the point sheet (§5.3; 13 §9.1 to §9.4; D-07, D-24)', () => {
  const sheet = (overrides: Partial<Parameters<typeof ContestPointSheet>[0]> = {}) => (
    <ContestPointSheet actor="participant" assessmentId="assessment-1" draftOwnerKey="owner-1" onClose={() => undefined} pointNumber={1} {...overrides} />
  );

  it('shows a reply at once at the pending opacity, and on CONTEST_POINT_CLOSED removes it, shows W2’s copy and keeps the text', async () => {
    const user = userEvent.setup();
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail() });
    let refuse: (value: unknown) => void = () => undefined;
    mocks.replyToContestPointAction.mockReturnValue(new Promise((resolve) => { refuse = resolve; }));
    render(sheet());
    const field = await screen.findByRole('textbox', { name: 'Reply' });
    expect(screen.getByText('Everyone taking part and the Security Analysts can read replies. A reply can’t be changed once posted.')).toBeInTheDocument();
    await user.type(field, 'Which bank tool is meant?');
    await user.click(screen.getByRole('button', { name: 'Post reply' }));
    expect(mocks.replyToContestPointAction).toHaveBeenCalledWith({ assessmentId: 'assessment-1', pointNumber: 1, body: 'Which bank tool is meant?', expectedSequence: 1 });
    const thread = screen.getByRole('list', { name: 'Thread on Point 1' });
    const pending = within(thread).getAllByText('Which bank tool is meant?').at(-1)!.closest('li')!;
    expect(pending).toHaveAttribute('data-pending', 'true');
    await act(async () => { refuse({ ok: false, refusal: { kind: 'blocked', reason: 'CONTEST_POINT_CLOSED', message: 'Point 1 is resolved, so nothing was added. Your text is kept below.' } }); });
    expect(await screen.findByText('Point 1 is resolved, so nothing was added. Your text is kept below.')).toBeInTheDocument();
    await waitFor(() => expect(within(thread).getAllByText('Which bank tool is meant?')).toHaveLength(1));
    expect(screen.getByRole('textbox', { name: 'Reply' })).toHaveValue('Which bank tool is meant?');
  });

  it('keeps the text and shows the retryable copy on a network failure, and appends the posted reply on success', async () => {
    const user = userEvent.setup();
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail() });
    mocks.replyToContestPointAction.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ ok: true, data: entry({ sequence: 2, body: 'Second try.' }) });
    render(sheet());
    await user.type(await screen.findByRole('textbox', { name: 'Reply' }), 'Second try.');
    await user.click(screen.getByRole('button', { name: 'Post reply' }));
    expect(await screen.findByText('We couldn’t post your reply. Your text is kept. Try again.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Reply' })).toHaveValue('Second try.');
    await user.click(screen.getByRole('button', { name: 'Post reply' }));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Reply' })).toHaveValue(''));
    expect(within(screen.getByRole('list', { name: 'Thread on Point 1' })).getByText('Second try.')).toBeInTheDocument();
  });

  it('shows the action’s hidden-character sentence on Reply and keeps the pasted text (pilot amendment 9)', async () => {
    const user = userEvent.setup();
    const sentence = 'Remove the hidden formatting characters from the reply, then post it.';
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail() });
    mocks.replyToContestPointAction.mockResolvedValueOnce({ ok: false, refusal: { kind: 'field', message: sentence } });
    render(sheet());
    await user.click(await screen.findByRole('textbox', { name: 'Reply' }));
    await user.paste('Which\u0007 tool?');
    await user.click(screen.getByRole('button', { name: 'Post reply' }));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Reply' })).toHaveAccessibleDescription(expect.stringContaining(sentence)));
    const reply = screen.getByRole('textbox', { name: 'Reply' });
    expect(reply).toHaveValue('Which\u0007 tool?');
    expect(reply).toHaveAttribute('aria-invalid', 'true');
  });

  /* WC-08 (pilot amendment 8, R7): one always-mounted, visually hidden polite status says Reply posted.; focus stays put. */
  it('announces a posted reply in a polite status that was mounted before posting, and keeps focus in the composer', async () => {
    const user = userEvent.setup();
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail() });
    mocks.replyToContestPointAction.mockResolvedValueOnce({ ok: true, data: entry({ sequence: 2, body: 'Thanks.' }) });
    render(sheet());
    const field = await screen.findByRole('textbox', { name: 'Reply' });
    const live = within(screen.getByRole('dialog', { name: 'Contest point 1' })).getAllByRole('status').filter((node) => node.getAttribute('aria-live') === 'polite' && node.classList.contains('sr-only'));
    expect(live).toHaveLength(1);
    expect(live[0]).toHaveTextContent('');
    await user.type(field, 'Thanks.');
    await user.keyboard('{Control>}{Enter}{/Control}');
    await waitFor(() => expect(live[0]).toHaveTextContent('Reply posted.'));
    expect(live[0]).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Reply' })).toHaveFocus();
  });

  /* WC-10: below 768px the full-screen sheet has a title row with an outline Close at the touch-target height. */
  it('gives the phone sheet a title-row Close at min-h-11 in place of the corner icon, and Close closes it', async () => {
    const phoneMedia = ((query: string) => ({ matches: query.includes('max-width'), media: query, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
    const original = window.matchMedia;
    window.matchMedia = phoneMedia;
    try {
      const user = userEvent.setup();
      const onClose = vi.fn();
      mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail() });
      render(sheet({ onClose }));
      const dialog = await screen.findByRole('dialog', { name: 'Contest point 1' });
      const close = within(dialog).getAllByRole('button', { name: 'Close' });
      expect(close).toHaveLength(1);
      expect(close[0]).toHaveClass('min-h-11');
      expect(close[0]).toHaveTextContent('Close');
      await user.click(close[0]!);
      expect(onClose).toHaveBeenCalled();
    } finally {
      window.matchMedia = original;
    }
  });

  /* WC-05: closing the sheet returns focus once the sheet and its focus trap are gone. */
  it('returns focus to the point’s row link after Escape or Close, and to the panel’s h2 when the row isn’t listed', async () => {
    const user = userEvent.setup();
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail() });
    render(<ContestPointsPanel actor="participant" assessmentId="assessment-1" canRaise={null} initial={twoPoints} roundNumbers={[1]} />);
    await user.click(screen.getByRole('link', { name: /^Point 1 · / }));
    /* Once the sheet has loaded and its title holds focus, as a person meets it. */
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Contest point 1' })).toHaveFocus());
    await screen.findByRole('textbox', { name: 'Reply' });
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Contest point 1' })).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('link', { name: /^Point 1 · / })).toHaveFocus());
    await user.click(screen.getByRole('link', { name: /^Point 1 · / }));
    const sheetAgain = await screen.findByRole('dialog', { name: 'Contest point 1' });
    await within(sheetAgain).findByRole('textbox', { name: 'Reply' });
    await user.click(within(sheetAgain).getAllByRole('button', { name: 'Close' })[0]!);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Contest point 1' })).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('link', { name: /^Point 1 · / })).toHaveFocus());
  });

  it('returns focus to the panel’s h2 when the closed sheet’s point is not in the list', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/app/assessments/assessment-1#point-7');
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail({ number: 7 }) });
    render(<ContestPointsPanel actor="participant" assessmentId="assessment-1" canRaise={null} initial={twoPoints} roundNumbers={[1]} />);
    await screen.findByRole('dialog', { name: 'Contest point 7' });
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Contest point 7' })).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Contest points' })).toHaveFocus());
  });

  it('keeps the unsent reply per point in the session store, and restores it after Escape closes the sheet', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail() });
    const view = render(sheet({ onClose }));
    await user.type(await screen.findByRole('textbox', { name: 'Reply' }), 'Half a thought');
    expect(sessionStorage.getItem('csrm-draft:contest-reply:owner-1:assessment-1:1')).toBe('Half a thought');
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
    view.unmount();
    render(sheet());
    expect(await screen.findByRole('textbox', { name: 'Reply' })).toHaveValue('Half a thought');
    expect(screen.getByText('Restored from earlier in this session.')).toBeInTheDocument();
  });

  it('validates before posting: an empty reply and one over 5,000 characters', async () => {
    const user = userEvent.setup();
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail() });
    render(sheet());
    const field = await screen.findByRole('textbox', { name: 'Reply' });
    await user.click(screen.getByRole('button', { name: 'Post reply' }));
    expect(screen.getByText('Write a reply before posting it.')).toBeInTheDocument();
    fireEvent.change(field, { target: { value: 'x'.repeat(5_001) } });
    await user.click(screen.getByRole('button', { name: 'Post reply' }));
    expect(screen.getByText('Keep the reply to 5,000 characters or fewer. It has 5,001.')).toBeInTheDocument();
    expect(mocks.replyToContestPointAction).not.toHaveBeenCalled();
  });

  it('shows the closed line and no composer for a resolved point, and the released line once released', async () => {
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail({ status: 'resolved' }) });
    const view = render(sheet());
    expect(await screen.findByText('This point is resolved, so its thread is closed. It stays here as part of the record.')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Reply' })).not.toBeInTheDocument();
    view.unmount();
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail() });
    render(sheet({ released: true }));
    expect(await screen.findByText('The assessment is released, so contest points are closed. They stay here as part of the record.')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Reply' })).not.toBeInTheDocument();
  });

  it('gives the requesting analyst 13 §8.3’s requesting-analyst hint, with reply for note', async () => {
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail() });
    render(sheet({ actor: 'analyst', requestingAnalyst: true }));
    expect(await screen.findByText('You raised this request, so your reply is added as its Requestor. A reply can’t be changed or removed once added.')).toBeInTheDocument();
  });
});

describe('the comparison and targets that left (§5.2, §5.6; D-10, D-14)', () => {
  const comparison = {
    fields: [
      { key: 'treatmentPlan', state: 'changed' as const, before: 'Use the bank tool.', after: 'Use the vault.' },
      { key: 'riskStatement', state: 'unchanged' as const, before: 'A', after: 'A' },
      { key: 'riskCause', state: 'unchanged' as const, before: 'B', after: 'B' },
      { key: 'potentialImpact', state: 'unchanged' as const, before: 'C', after: 'C' },
    ],
    controlImplementations: [
      { id: 'c1', controlNumber: 'CTL-1', controlName: 'Backups', state: 'added' as const, fields: [] },
      { id: 'c2', controlNumber: 'CTL-2', controlName: 'MFA', state: 'removed' as const, fields: [] },
    ],
    nothingChanged: false,
  };

  it('renders the server’s comparison under When raised and Now, collapsing unchanged fields and captioning control rows', async () => {
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail({ comparison }) });
    render(<ContestPointSheet actor="participant" assessmentId="assessment-1" onClose={() => undefined} pointNumber={1} />);
    expect(await screen.findByRole('columnheader', { name: /^When raised \(/ })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Now' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show 3 unchanged fields' })).toBeInTheDocument();
    const table = screen.getByRole('table');
    expect(within(table).getByText('Added')).toBeInTheDocument();
    expect(within(table).getByText('Removed')).toBeInTheDocument();
  });

  it('reads one line when nothing has changed', async () => {
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail({ comparison: { ...comparison, nothingChanged: true } }) });
    render(<ContestPointSheet actor="participant" assessmentId="assessment-1" onClose={() => undefined} pointNumber={1} />);
    expect(await screen.findByText('Nothing has changed here since the point was raised.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('tags a target that left, shows only its snapshot and the line, as plain text, with no withdrawal facts', async () => {
    mocks.loadContestPointAction.mockResolvedValue({ ok: true, data: detail({
      leftAssessment: true,
      target: { ...summary().target, kind: 'control-implementation', label: 'R-002 · CTL-2 MFA', controlImplementationId: 'c2', controlName: 'MFA' },
      snapshot: { fields: [{ key: 'controlStatus', value: 'Implemented' }], controlImplementations: [] },
      comparison: null,
    }) });
    render(<ContestPointSheet actor="participant" assessmentId="assessment-1" onClose={() => undefined} pointNumber={1} />);
    expect(await screen.findByText('No longer part of this assessment')).toBeInTheDocument();
    expect(screen.getByText('This control is no longer part of the assessment. The Security Analyst’s answer says what happened.')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /^When raised \(/ })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Now' })).not.toBeInTheDocument();
    expect(screen.getAllByText('Implemented').length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: 'R-002 · CTL-2 MFA' })).not.toBeInTheDocument();
    expect(screen.queryByText(/withdrawn by|withdrawal reason/i)).not.toBeInTheDocument();
  });

  it('tags a panel row whose target left', () => {
    render(<ContestPointsPanel actor="participant" assessmentId="assessment-1" canRaise={null} initial={{ ...twoPoints, points: [summary({ leftAssessment: true })] }} roundNumbers={[1]} />);
    expect(screen.getByText('No longer part of this assessment')).toBeInTheDocument();
  });
});

describe('the panel’s filters, densities and states (§4, §13)', () => {
  it('writes the Status filter to the address and shows the target chip with Clear', async () => {
    const user = userEvent.setup();
    /* WC-04: the address holds the target's key; the chip names it from the page's labels. */
    mocks.searchParams = new URLSearchParams('target=risk%3Arisk-2%3AtreatmentPlan');
    render(<ContestPointsPanel actor="participant" assessmentId="assessment-1" canRaise={null} initial={twoPoints} roundNumbers={[1, 2]} targetLabels={{ 'risk:risk-2:treatmentPlan': 'R-002 · Treatment plan' }} />);
    const status = screen.getByRole('radiogroup', { name: 'Status' });
    expect(within(status).getAllByRole('radio').map((radio) => radio.textContent)).toEqual(['Open (1)', 'Answered (1)', 'Closed (0)', 'All']);
    expect(within(status).getAllByRole('radio')[0]!.className).toContain('min-h-11');
    /* U-02 (17.2-UI-SPEC Typography): the Status filter's counts and the Round choice's numbers in tabular-nums. */
    expect(status.closest('.tabular-nums')).not.toBeNull();
    expect(screen.getByRole('combobox', { name: 'Round' })).toHaveClass('tabular-nums');
    await user.click(within(status).getByRole('radio', { name: 'Open (1)' }));
    expect(mocks.replace).toHaveBeenLastCalledWith('/app/assessments/assessment-1?points=open&target=risk%3Arisk-2%3AtreatmentPlan#contest-points', { scroll: false });
    expect(screen.getByText(wholeText('Target: R-002 · Treatment plan'))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(mocks.replace).toHaveBeenLastCalledWith('/app/assessments/assessment-1?points=all#contest-points', { scroll: false });
  });

  it('isolates each row’s target label and reason, and the chip’s target, in the panel', () => {
    mocks.searchParams = new URLSearchParams('target=risk%3Arisk-2%3AtreatmentPlan');
    render(<ContestPointsPanel actor="participant" assessmentId="assessment-1" canRaise={null} initial={{ ...twoPoints, points: [summary()] }} localPoints={[{ id: 'p', number: null, targetLabel: 'R-002 · Risk owner', reason: 'Wrong owner.' }, { id: 'q', number: 3, targetLabel: 'R-002 · Treatment owner', reason: 'The owner left.' }]} roundNumbers={[1]} targetLabels={{ 'risk:risk-2:treatmentPlan': 'R-002 · Treatment plan' }} />);
    /* U-02 (17.2-UI-SPEC Typography): a pending row's point number in tabular-nums. */
    expect(screen.getByText(wholeText('Point 3 · R-002 · Treatment owner'))).toHaveClass('tabular-nums');
    const link = screen.getByRole('link', { name: 'Point 1 · R-002 · Treatment plan' });
    expect(within(link).getByText('R-002 · Treatment plan', { selector: 'bdi' })).toBeInTheDocument();
    expect(screen.getByText('The plan names a tool we retired.', { selector: 'bdi' })).toBeInTheDocument();
    expect(screen.getByText('R-002 · Risk owner', { selector: 'bdi' })).toBeInTheDocument();
    expect(screen.getByText('Wrong owner.', { selector: 'bdi' })).toBeInTheDocument();
    const chip = screen.getByText(/^Target:/);
    expect(chip).toHaveTextContent('Target: R-002 · Treatment plan');
    expect(within(chip).getByText('R-002 · Treatment plan', { selector: 'bdi' })).toBeInTheDocument();
  });

  it('hides the reason and the replies count in compact density', async () => {
    const user = userEvent.setup();
    render(<ContestPointsPanel actor="participant" assessmentId="assessment-1" canRaise={null} initial={twoPoints} roundNumbers={[1]} />);
    expect(screen.getAllByText('1 reply')).toHaveLength(2);
    const density = screen.getByRole('radiogroup', { name: 'Density' });
    expect(within(density).getAllByRole('radio')[0]!.className).toContain('min-h-11');
    await user.click(within(density).getByRole('radio', { name: 'Compact' }));
    expect(screen.queryByText('1 reply')).not.toBeInTheDocument();
    expect(screen.queryByText('The plan names a tool we retired.')).not.toBeInTheDocument();
  });

  it('reads the participant’s first use, the analyst’s cleared state and the filtered state', async () => {
    const empty: ContestPointList = { points: [], pagination: { page: 1, pageSize: 25, pageCount: 0, total: 0 }, counts: { open: 0, answered: 0, closed: 0 } };
    const view = render(<ContestPointsPanel actor="participant" assessmentId="assessment-1" canRaise={null} initial={empty} roundNumbers={[1]} />);
    expect(screen.getByText('No contest points yet')).toBeInTheDocument();
    expect(screen.getByText('If you disagree with anything here, raise a contest point and say why. The Security Analyst answers every one.')).toBeInTheDocument();
    view.unmount();
    /* The analyst's default, Open, with no other filter: the cleared state. */
    mocks.searchParams = new URLSearchParams();
    mocks.loadContestPointsAction.mockResolvedValue({ ok: true, data: empty });
    const analyst = render(<ContestPointsPanel actor="analyst" assessmentId="assessment-1" canRaise={null} roundNumbers={[1]} />);
    expect(await screen.findByText('No contest points')).toBeInTheDocument();
    expect(screen.getByText('No one has contested this assessment.')).toBeInTheDocument();
    analyst.unmount();
    mocks.searchParams = new URLSearchParams('points=open&round=1');
    render(<ContestPointsPanel actor="participant" assessmentId="assessment-1" canRaise={null} initial={empty} roundNumbers={[1]} />);
    expect(screen.getByText('No contest points match these filters')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(mocks.replace).toHaveBeenLastCalledWith('/app/assessments/assessment-1?points=all#contest-points', { scroll: false });
  });

  it('loads the analyst’s points on demand with a three-row skeleton after 300ms, and offers Try again on a failure', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let fail: (value: unknown) => void = () => undefined;
    mocks.loadContestPointsAction.mockReturnValueOnce(new Promise((resolve) => { fail = resolve; })).mockResolvedValueOnce({ ok: true, data: twoPoints });
    render(<ContestPointsPanel actor="analyst" assessmentId="assessment-1" canRaise={null} roundNumbers={[1]} />);
    expect(mocks.loadContestPointsAction).toHaveBeenCalledWith({ assessmentId: 'assessment-1', filter: { points: 'open' } });
    expect(screen.queryByRole('status', { name: 'Loading contest points' })).not.toBeInTheDocument();
    await act(async () => { vi.advanceTimersByTime(301); });
    expect(within(screen.getByRole('status', { name: 'Loading contest points' })).getAllByTestId('contest-point-skeleton-row')).toHaveLength(3);
    await act(async () => { fail({ ok: false, refusal: { kind: 'retryable', message: 'x' } }); });
    expect(await screen.findByText('We couldn’t load the contest points')).toBeInTheDocument();
    vi.useRealTimers();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('link', { name: 'Point 1 · R-002 · Treatment plan' })).toBeInTheDocument();
  });

  it('reads the analyst who takes part’s raise line from the served acts, and none for one who takes no part', () => {
    const { rerender } = render(<ContestPointsPanel actor="analyst" assessmentId="assessment-1" canRaise={false} initial={twoPoints} roundNumbers={[1]} />);
    expect(screen.getByText('You can raise contest points while an acceptance round is open.')).toBeInTheDocument();
    rerender(<ContestPointsPanel actor="analyst" assessmentId="assessment-1" canRaise={null} initial={twoPoints} roundNumbers={[1]} />);
    expect(screen.queryByText('You can raise contest points while an acceptance round is open.')).not.toBeInTheDocument();
  });
});
