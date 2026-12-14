import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

/*
 * 18-15 Task 1 (F-B19; ruling 21): the editor's per-risk card as one module with explicit props. Each heavy surface is a
 * stub here that names itself and hands back the props the card gives it, so every case proves one surface: that it
 * renders from its facts, that it is absent without them, and that what it fires reaches the card's `on` prop. The
 * editor's own test renders the real surfaces through the Overview (it passes unchanged by the extraction).
 */
vi.mock('next/navigation', () => ({
  usePathname: () => '/app/review/assessments/assessment-1',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/features/contest-points/contest-marker', () => ({
  ContestMarker: ({ counts, targetLabel, targetRisk }: { counts: { open: number } | null; targetLabel: string; targetRisk?: string | null }) =>
    (counts ? <span data-testid="contest-roll-up">{`${targetLabel} ${targetRisk ?? ''} ${counts.open} open`}</span> : null),
}));
vi.mock('@/features/risk-curation/risk-rewrite', () => ({
  RiskRewriteSection: ({ kind = 'rewrite', onJobChange, onJobFocused, onJobGone }: { kind?: string; onJobChange: (job: unknown) => void; onJobFocused: () => void; onJobGone: (job: unknown) => void }) => (
    <section data-testid={`section-${kind}`}>
      <button onClick={() => onJobChange({ jobId: `${kind}-job` })} type="button">{`${kind} job changed`}</button>
      <button onClick={onJobFocused} type="button">{`${kind} job focused`}</button>
      <button onClick={() => onJobGone({ jobId: `${kind}-job` })} type="button">{`${kind} job gone`}</button>
    </section>
  ),
}));
vi.mock('@/features/risk-curation/residual-reassessment-form', () => ({
  ResidualReassessmentForm: ({ eligible, onStarted }: { eligible: boolean; onStarted: (job: unknown) => void }) => (
    <button data-testid={eligible ? 'reassess-control' : 'reassess-ineligible'} onClick={() => onStarted({ jobId: 'residual-started' })} type="button">reassess</button>
  ),
}));
vi.mock('@/features/risk-curation/rewrite-form', () => ({
  RewriteForm: ({ onStarted }: { onStarted: (job: unknown) => void }) => <button onClick={() => onStarted({ jobId: 'rewrite-started' })} type="button">start rewrite</button>,
}));
vi.mock('@/features/risk-curation/risk-card-actions', () => ({
  RiskCardActions: ({ onHistory, onWithdraw, reassess, rewrite }: { onHistory: (opener: HTMLElement | null) => void; onWithdraw: (opener: HTMLElement | null) => void; reassess: ReactNode; rewrite: { trigger: ReactNode } | null }) => (
    <div data-testid="card-actions">
      <button onClick={(event) => onHistory(event.currentTarget)} type="button">card history</button>
      <button onClick={(event) => onWithdraw(event.currentTarget)} type="button">card withdraw</button>
      {reassess}
      {rewrite?.trigger}
    </div>
  ),
}));
vi.mock('./risk-editor', () => ({
  RiskReviewMarkerBadge: ({ reviewMarker }: { reviewMarker: string }) => <span>{reviewMarker}</span>,
  RiskEditor: ({ contestMarker, onUnsavedChange, onUpdated }: { contestMarker: (field: string) => ReactNode; onUnsavedChange: (unsaved: boolean) => void; onUpdated: (risk: unknown) => void }) => (
    <form data-testid="risk-editor">
      <span data-testid="editor-field-marker">{contestMarker('riskStatement')}</span>
      <button onClick={() => onUnsavedChange(true)} type="button">type in form</button>
      <button onClick={() => onUpdated({ documentId: 'risk-1' })} type="button">save form</button>
    </form>
  ),
  RiskDecisionGroup: () => <section data-testid="decision-group" />,
  RiskDecisionOutlook: () => <p data-testid="decision-outlook" />,
  RiskExemptionFacts: () => <p data-testid="exemption-facts" />,
}));
vi.mock('./released-risk-details', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./released-risk-details')>()),
  ReleasedRiskDetails: ({ fieldMarker, ownershipRows = [] }: { fieldMarker?: (field: string) => ReactNode; ownershipRows?: readonly { field: string; label: string; value: ReactNode }[] }) => (
    <div data-testid="released-details">
      <span data-testid="released-field-marker">{fieldMarker?.('residualRating')}</span>
      <dl data-testid="ownership-rows">
        {ownershipRows.map((row) => <div key={row.field}><dt>{row.label}{fieldMarker?.(row.field)}</dt><dd>{row.value}</dd></div>)}
      </dl>
    </div>
  ),
}));
vi.mock('./control-implementation-editor', () => ({
  ControlImplementationEditor: ({ mode, implementation, onCreated, onRemoved, onUpdated }: { mode: string; implementation?: { documentId: string }; onCreated?: (created: unknown) => void; onRemoved?: (id: string) => void; onUpdated?: (saved: unknown) => void }) => (
    <div data-testid={mode === 'create' ? 'control-create' : `control-${implementation?.documentId}`}>
      {mode === 'create'
        ? <button onClick={() => onCreated?.({ documentId: 'implementation-2' })} type="button">create control</button>
        : <><button onClick={() => onUpdated?.(implementation)} type="button">update control</button><button onClick={() => onRemoved?.(implementation!.documentId)} type="button">remove control</button></>}
    </div>
  ),
}));
vi.mock('@/features/ai-assistance/ai-control-suggestions', () => ({
  AiControlSuggestions: ({ onControlsChanged, onReviewed }: { onControlsChanged: () => void; onReviewed: (key: string, state: string) => void }) => (
    <div data-testid="ai-suggestions">
      <button onClick={onControlsChanged} type="button">suggestion added</button>
      <button onClick={() => onReviewed('suggestion-1', 'accepted')} type="button">suggestion reviewed</button>
    </div>
  ),
}));
vi.mock('@/features/responses/response-items', () => ({
  ResponseItems: ({ onChanged, headingLevel }: { onChanged: () => void; headingLevel: number }) => <button data-testid={`response-items-h${headingLevel}`} onClick={onChanged} type="button">responses changed</button>,
}));
vi.mock('@/features/responses/response-form', () => ({
  ResponseForm: ({ riskNumber }: { riskNumber: string }) => <form data-testid="response-form">{riskNumber}</form>,
}));
vi.mock('@/features/acceptance/decision-form', () => ({
  DecisionArea: ({ roundNumber }: { roundNumber: number }) => <section data-testid="decision-area">{`round ${roundNumber}`}</section>,
}));

import { TimeZoneProvider } from '@/components/csrm/local-time';
import type { AnalystRisk, AssessmentRiskListItem, ControlImplementation } from './assessment-schema';
import { RiskCard, WithdrawnRiskCard, type RiskCardCallbacks, type RiskCardRecord, type RiskCardRiskFacts } from './risk-card';

const analyst = { documentId: 'analyst-id', displayName: 'Ada Analyst' };

const risk = {
  documentId: 'risk-1',
  riskNumber: 'RSK-0042',
  issueStatement: 'Public endpoint',
  riskStatement: 'Attackers may compromise the portal.',
  riskCause: 'Insufficient hardening',
  potentialImpact: 'Loss of customer data',
  inherentLikelihood: 'Likely',
  highestInherentConsequence: 'Major',
  inherentRating: 'High',
  residualLikelihood: 'Possible',
  highestResidualConsequence: 'Moderate',
  residualRating: 'Moderate',
  riskOwner: 'bob-id',
  treatmentResolveDate: '2027-05-31',
  withdrawal: null,
} as unknown as AnalystRisk & { withdrawal: null };

const implementation = {
  documentId: 'implementation-1',
  control: 'control-1',
  controlSummary: { documentId: 'control-1', controlNumber: 'AC-1', name: 'Access control', framework: 'NIST SP 800-53' },
} as unknown as ControlImplementation;

const listItem = { documentId: 'risk-1', riskNumber: 'RSK-0042' } as unknown as AssessmentRiskListItem;

const proposals = {
  assessmentId: 'assessment-1',
  editable: true,
  openCount: 2,
  openByRisk: [{ riskId: 'risk-1', count: 2 }],
  lastAskedAt: null,
  actions: { suggest: { allowed: true, reason: null }, rewrite: { allowed: true, reason: null }, decide: { allowed: true, reason: null } },
  runs: [],
  items: [],
  jobs: [],
} as unknown as NonNullable<RiskCardRecord['proposalsView']>;

function record(overrides: Partial<RiskCardRecord> = {}): RiskCardRecord {
  return {
    assessmentId: 'assessment-1',
    requestId: 'request-1',
    ownerKey: 'owner-key',
    actor: analyst,
    editable: true,
    mutable: true,
    released: false,
    betweenRounds: false,
    acceptanceRoundOpen: false,
    acceptanceRound: null,
    participant: false,
    decideAllowed: true,
    decideResponses: true,
    rewriteAllowed: false,
    viewerRaisedRequest: false,
    proposalsView: null,
    contestFacts: null,
    contestRaise: false,
    contestTargetVocabulary: null,
    contestFieldMarker: (key) => <span data-testid={`marker-${key}`}>{key}</span>,
    options: {} as RiskCardRecord['options'],
    searchOwners: vi.fn() as unknown as RiskCardRecord['searchOwners'],
    ownerNames: { 'bob-id': 'Bob Doe' },
    ownerSuggestions: { label: 'On this request', people: [] },
    approverNotEligibleFor: () => () => null,
    executiveApproverRatings: ['High', 'Critical'],
    riskScale: null,
    ...overrides,
  };
}

function facts(overrides: Partial<RiskCardRiskFacts> = {}): RiskCardRiskFacts {
  return {
    risk,
    implementations: [],
    controlSources: {},
    controlOptions: {} as RiskCardRiskFacts['controlOptions'],
    addedAt: {},
    reviewMarker: null,
    acceptance: undefined,
    decider: null,
    releasedDecision: undefined,
    readOnlyRisk: listItem,
    responseEntries: undefined,
    jobs: { rewrite: { served: null, seen: null }, residual: { served: null, seen: null } },
    openChanges: 0,
    openResidual: 0,
    pending: false,
    unsaved: false,
    curationForm: null,
    withdrawOpen: false,
    reinstateOpen: false,
    rewriteOpen: false,
    startedRewrite: null,
    startedResidual: null,
    addingControl: false,
    hidden: false,
    ...overrides,
  };
}

function callbacks(): { [K in keyof RiskCardCallbacks]: ReturnType<typeof vi.fn> } {
  const names: (keyof RiskCardCallbacks)[] = [
    'history', 'withdraw', 'reinstate', 'contest', 'rewriteOpenChange', 'rewriteStarted', 'residualStarted', 'jobChange', 'jobFocused', 'jobGone',
    'decision', 'reviewed', 'riskWithdrawn', 'unsavedChange', 'relationChosen', 'updated', 'implementationUpdated', 'implementationRemoved',
    'implementationCreated', 'addControl', 'controlsChanged', 'suggestionReviewed', 'responsesChanged', 'refresh', 'addControlButton',
  ];
  return Object.fromEntries(names.map((name) => [name, vi.fn()])) as unknown as { [K in keyof RiskCardCallbacks]: ReturnType<typeof vi.fn> };
}

function show(recordFacts: Partial<RiskCardRecord> = {}, riskFacts: Partial<RiskCardRiskFacts> = {}, on = callbacks()) {
  render(<TimeZoneProvider zone="Australia/Sydney"><RiskCard on={on as unknown as RiskCardCallbacks} record={record(recordFacts)} riskFacts={facts(riskFacts)} /></TimeZoneProvider>);
  return { on, card: () => document.getElementById('risk-risk-1')! };
}

const contestFacts = { counts: { open: 2, answered: 0, closed: 0 }, byTarget: [{ key: 'risk:risk-1:residualRating', open: 1, answered: 0, closed: 0 }, { key: 'risk:risk-1:executiveApprover', open: 1, answered: 0, closed: 0 }], byRisk: [{ riskId: 'risk-1', open: 2, answered: 0, closed: 0 }] } as unknown as NonNullable<RiskCardRecord['contestFacts']>;
const approvingAuthority = { kind: 'risk-owner-with-executive-approval', reviewIntervalMonths: 12, exception: false, executiveApproverRequired: true, treatmentExpected: true };
const acceptance = { documentId: 'risk-1', executiveApprover: { documentId: 'alex-id', displayName: 'Alex Kim' }, acceptanceState: null, authority: approvingAuthority, decisions: [], decisionOutlook: null, viewerActs: [] } as unknown as RiskCardRiskFacts['acceptance'];

describe('RiskCard (18-15 Task 1; F-B19): every per-risk surface from its facts', () => {
  it('keeps the card’s root: its id, data-risk-card, tabIndex -1, title and statement, and shows no optional surface without its facts', () => {
    const { card } = show();
    expect(card()).toHaveAttribute('data-risk-card', '');
    expect(card()).toHaveAttribute('tabindex', '-1');
    expect(within(card()).getByText('RSK-0042')).toBeInTheDocument();
    expect(within(card()).getByText('Attackers may compromise the portal.')).toBeInTheDocument();
    for (const id of ['contest-roll-up', 'section-rewrite', 'section-residual', 'reassess-ineligible', 'reassess-control', 'decision-outlook', 'decision-group', 'decision-area', 'response-form', 'exemption-facts', 'released-details', 'ai-suggestions', 'control-create']) {
      expect(screen.queryByTestId(id), id).toBeNull();
    }
    expect(screen.queryByTestId(/^response-items/)).toBeNull();
    expect(within(card()).queryByRole('button', { name: 'Contest RSK-0042' })).toBeNull();
    expect(within(card()).queryByText(/AI changes? to review/)).toBeNull();
  });

  it('shows the review marker and the risk’s contest roll-up marker beside its number', () => {
    show({ contestFacts }, { reviewMarker: 'Changed since review' });
    expect(screen.getByText('Changed since review')).toBeInTheDocument();
    expect(screen.getByTestId('contest-roll-up')).toHaveTextContent('RSK-0042 risk-1 2 open');
  });

  it('shows the residual rating badge', () => {
    show();
    expect(screen.getByText('Moderate')).toBeInTheDocument();
  });

  it('offers Contest while the raise is served, and Contest reaches on.contest with the risk as its target', async () => {
    const { on } = show({ contestRaise: true });
    await userEvent.click(screen.getByRole('button', { name: 'Contest RSK-0042' }));
    expect(on.contest).toHaveBeenCalledWith({ where: { riskId: 'risk-1' }, what: { kind: 'risk' } });
  });

  it('shows the AI proposals badge while editable and a field awaits review', () => {
    show({}, { risk: { ...risk, aiProvenance: { fields: [{ field: 'riskStatement', state: 'proposed' }], suggestions: [] } } as unknown as RiskCardRiskFacts['risk'] });
    expect(screen.getByText(/1 field to review/)).toBeInTheDocument();
  });

  it('links its open AI changes to the rewrite section', () => {
    show({ proposalsView: proposals }, { openChanges: 2 });
    expect(screen.getByRole('link', { name: '2 AI changes to review' })).toHaveAttribute('href', '#risk-risk-1-rewrite');
  });

  it('renders the card actions while editable, whose History and Withdraw reach on.history and on.withdraw', async () => {
    const { on } = show();
    await userEvent.click(screen.getByRole('button', { name: 'card history' }));
    await userEvent.click(screen.getByRole('button', { name: 'card withdraw' }));
    expect(on.history).toHaveBeenCalledWith(screen.getByRole('button', { name: 'card history' }));
    expect(on.withdraw).toHaveBeenCalledWith(screen.getByRole('button', { name: 'card withdraw' }));
  });

  it('renders the read-only History when not editable, which reaches on.history', async () => {
    const { on } = show({ editable: false });
    expect(screen.queryByTestId('card-actions')).toBeNull();
    const history = screen.getByRole('button', { name: 'History of RSK-0042' });
    await userEvent.click(history);
    expect(on.history).toHaveBeenCalledWith(history);
  });

  it('shows the decision outlook between rounds', () => {
    show({ betweenRounds: true }, { acceptance });
    expect(screen.getByTestId('decision-outlook')).toBeInTheDocument();
  });

  it('renders the withdraw form the page gives it while editable', () => {
    show({}, { curationForm: <form aria-label="Withdraw RSK-0042" /> });
    expect(screen.getByRole('form', { name: 'Withdraw RSK-0042' })).toBeInTheDocument();
  });

  it('renders the rewrite and residual sections, whose job changes reach on.jobChange, on.jobFocused and on.jobGone', async () => {
    const { on } = show({ proposalsView: proposals }, { openChanges: 3, openResidual: 1 });
    expect(screen.getByTestId('section-rewrite')).toBeInTheDocument();
    expect(screen.getByTestId('section-residual')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'rewrite job changed' }));
    await userEvent.click(screen.getByRole('button', { name: 'residual job focused' }));
    await userEvent.click(screen.getByRole('button', { name: 'residual job gone' }));
    expect(on.jobChange).toHaveBeenCalledWith('rewrite', { jobId: 'rewrite-job' });
    expect(on.jobFocused).toHaveBeenCalledWith('residual');
    expect(on.jobGone).toHaveBeenCalledWith({ jobId: 'residual-job' });
  });

  it('starts a rewrite and a residual reassessment from the card actions, which reach on.rewriteStarted and on.residualStarted', async () => {
    const { on } = show({ proposalsView: proposals, rewriteAllowed: true }, { implementations: [implementation] });
    await userEvent.click(screen.getByRole('button', { name: 'start rewrite' }));
    await userEvent.click(await screen.findByTestId('reassess-control'));
    expect(on.rewriteStarted).toHaveBeenCalledWith({ jobId: 'rewrite-started' });
    expect(on.residualStarted).toHaveBeenCalledWith({ jobId: 'residual-started' });
  });

  it('reads the reassessment’s ineligible line in place of its control on a risk with no control', async () => {
    show({ proposalsView: proposals, rewriteAllowed: true });
    expect(await screen.findByTestId('reassess-ineligible')).toBeInTheDocument();
    expect(screen.queryByTestId('reassess-control')).toBeNull();
  });

  it('renders RiskEditor with its field markers, whose unsaved input and save reach on.unsavedChange and on.updated', async () => {
    const { on } = show();
    expect(within(screen.getByTestId('editor-field-marker')).getByTestId('marker-risk:risk-1:riskStatement')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'type in form' }));
    await userEvent.click(screen.getByRole('button', { name: 'save form' }));
    expect(on.unsavedChange).toHaveBeenCalledWith(true);
    expect(on.updated).toHaveBeenCalledWith({ documentId: 'risk-1' });
  });

  it('renders the mitigation controls with each control’s source and marker, whose edits reach their on props', async () => {
    const { on } = show({}, { implementations: [implementation], controlSources: { 'implementation-1': 'Added from Bob Doe’s response' } });
    const section = screen.getByRole('region', { name: 'Mitigation controls for RSK-0042' });
    expect(within(section).getByRole('heading', { name: 'Mitigation controls' })).toBeInTheDocument();
    expect(within(section).getByText('Added from Bob Doe’s response')).toBeInTheDocument();
    await userEvent.click(within(section).getByRole('button', { name: 'update control' }));
    await userEvent.click(within(section).getByRole('button', { name: 'remove control' }));
    expect(on.implementationUpdated).toHaveBeenCalledWith(implementation);
    expect(on.implementationRemoved).toHaveBeenCalledWith('implementation-1');
  });

  it('renders the create editor while adding a control, whose create reaches on.implementationCreated, and hides Add mitigation control', async () => {
    const { on } = show({}, { addingControl: true });
    await userEvent.click(screen.getByRole('button', { name: 'create control' }));
    expect(on.implementationCreated).toHaveBeenCalledWith({ documentId: 'implementation-2' });
    expect(screen.queryByRole('button', { name: 'Add mitigation control' })).toBeNull();
  });

  it('renders the AI control suggestions, whose changes reach on.controlsChanged and on.suggestionReviewed', async () => {
    const { on } = show({}, { risk: { ...risk, aiProvenance: { fields: [], suggestions: [] } } as unknown as RiskCardRiskFacts['risk'] });
    await userEvent.click(screen.getByRole('button', { name: 'suggestion added' }));
    await userEvent.click(screen.getByRole('button', { name: 'suggestion reviewed' }));
    expect(on.controlsChanged).toHaveBeenCalledTimes(1);
    expect(on.suggestionReviewed).toHaveBeenCalledWith('suggestion-1', 'accepted');
  });

  it('offers Add mitigation control, which reaches on.addControl and hands its button to on.addControlButton', async () => {
    const { on } = show();
    const add = screen.getByRole('button', { name: 'Add mitigation control' });
    expect(on.addControlButton).toHaveBeenCalledWith(add);
    await userEvent.click(add);
    expect(on.addControl).toHaveBeenCalledTimes(1);
  });

  it('renders the released details with their field markers in place of the form when read-only, and the exemption facts once released', () => {
    show({ editable: false, released: true }, { releasedDecision: null });
    expect(screen.queryByTestId('risk-editor')).toBeNull();
    expect(screen.getByTestId('released-details')).toBeInTheDocument();
    expect(within(screen.getByTestId('released-field-marker')).getByTestId('marker-risk:risk-1:residualRating')).toBeInTheDocument();
    expect(screen.getByTestId('exemption-facts')).toBeInTheDocument();
  });

  it('marks the read-only statement and shows the narrative rows while their gate is open (17.2 amendment 11)', () => {
    const vocabulary = [{ key: 'issueStatement', label: 'Issue statement' }, { key: 'riskCause', label: 'Risk cause' }, { key: 'potentialImpact', label: 'Potential impact' }] as unknown as NonNullable<RiskCardRecord['contestTargetVocabulary']>;
    const { card } = show({ editable: false, acceptanceRoundOpen: true, contestTargetVocabulary: vocabulary });
    expect(within(card()).getByTestId('marker-risk:risk-1:riskStatement')).toBeInTheDocument();
    const terms = Array.from(card().querySelectorAll('dl > div > dt'), (term) => term.childNodes[0]?.textContent);
    expect(terms.slice(0, 3)).toEqual(['Issue statement', 'Risk cause', 'Potential impact']);
    expect(within(card()).getByText('Public endpoint')).toHaveClass('whitespace-pre-wrap');
  });

  it('shows the released ownership rows, Executive approver and Treatment resolve date, while their gate is open', () => {
    show({ editable: false, released: true, contestFacts }, { releasedDecision: null, acceptance });
    const rows = screen.getByTestId('ownership-rows');
    expect(within(rows).getByText('Executive approver')).toBeInTheDocument();
    expect(within(rows).getByText('Alex Kim')).toBeInTheDocument();
    expect(within(rows).getByTestId('marker-risk:risk-1:executiveApprover')).toBeInTheDocument();
    expect(within(rows).queryByText('Suggested resolve date')).toBeNull();
  });

  /* 18-UI-SPEC pilot amendment 15 (the re-check's ruling 10): the ownership rows whenever the risk is read-only. */
  it('shows Executive approver and Treatment resolve date with their markers while a round is open and their gate is open', () => {
    const vocabulary = [{ key: 'treatmentResolveDate', label: 'Treatment resolve date' }] as unknown as NonNullable<RiskCardRecord['contestTargetVocabulary']>;
    show({ editable: false, acceptanceRoundOpen: true, acceptanceRound: { number: 1 }, contestFacts, contestTargetVocabulary: vocabulary }, { acceptance });
    const rows = screen.getByTestId('ownership-rows');
    expect(Array.from(rows.querySelectorAll('dt'), (term) => term.childNodes[0]?.textContent)).toEqual(['Executive approver', 'Treatment resolve date']);
    expect(within(rows).getByText('Alex Kim')).toBeInTheDocument();
    expect(within(rows).getByText('31 May 2027')).toBeInTheDocument();
    expect(within(rows).getByTestId('marker-risk:risk-1:executiveApprover')).toBeInTheDocument();
    expect(within(rows).getByTestId('marker-risk:risk-1:treatmentResolveDate')).toBeInTheDocument();
  });

  it('shows neither ownership row while a round is open and their gate is closed', () => {
    show({ editable: false, acceptanceRoundOpen: true, acceptanceRound: { number: 1 } }, { acceptance });
    expect(screen.getByTestId('ownership-rows').querySelectorAll('dt')).toHaveLength(0);
  });

  it('renders the decision group while a round is open on a mutable assessment', () => {
    show({ editable: false, acceptanceRoundOpen: true, acceptanceRound: { number: 1 } }, { acceptance });
    expect(screen.getByTestId('decision-group')).toBeInTheDocument();
  });

  it('read-only with a round open: a decider who takes part gets DecisionArea and ResponseForm, and no form field', async () => {
    show(
      { editable: false, acceptanceRoundOpen: true, acceptanceRound: { number: 2 }, participant: true },
      { acceptance, decider: { documentId: 'risk-1', riskNumber: 'RSK-0042' } as unknown as RiskCardRiskFacts['decider'] },
    );
    expect(await screen.findByTestId('decision-area')).toHaveTextContent('round 2');
    expect(await screen.findByTestId('response-form')).toHaveTextContent('RSK-0042');
    expect(screen.getByTestId('released-details')).toBeInTheDocument();
    expect(screen.queryByTestId('risk-editor')).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('combobox')).toBeNull();
  });

  it('renders the risk’s responses once one is submitted, whose change reaches on.responsesChanged', async () => {
    const { on } = show({}, { responseEntries: [{ response: {} }] as unknown as RiskCardRiskFacts['responseEntries'] });
    await userEvent.click(await screen.findByTestId('response-items-h3'));
    expect(on.responsesChanged).toHaveBeenCalledTimes(1);
  });

  it('is hidden and pending as its facts say', () => {
    const { card } = show({}, { hidden: true, pending: true });
    expect(card()).toHaveAttribute('hidden');
    expect(card()).toHaveAttribute('data-pending', 'true');
  });
});

describe('WithdrawnRiskCard (18-15 Task 1; X-27)', () => {
  const withdrawal = { withdrawnAt: '2026-11-01T01:00:00.000Z', withdrawnBy: analyst, reason: 'Duplicate', reinstatedAt: null, reinstatedBy: null } as unknown as Parameters<typeof WithdrawnRiskCard>[0]['withdrawal'];
  const showWithdrawn = (editable: boolean, riskFacts: Partial<RiskCardRiskFacts> = {}) => {
    const on = callbacks();
    render(<TimeZoneProvider zone="Australia/Sydney"><WithdrawnRiskCard on={on as unknown as RiskCardCallbacks} record={record({ editable })} riskFacts={facts({ responseEntries: [{}] as unknown as RiskCardRiskFacts['responseEntries'], ...riskFacts })} withdrawal={withdrawal} /></TimeZoneProvider>);
    return on;
  };

  it('renders 16-12’s withdrawn card with its released details and responses behind Show details', async () => {
    showWithdrawn(false);
    const card = document.getElementById('risk-risk-1')!;
    expect(card).toHaveAttribute('data-withdrawn', '');
    await userEvent.click(within(card).getByRole('button', { name: /Show details/ }));
    expect(screen.getByTestId('released-details')).toBeInTheDocument();
    expect(await screen.findByTestId('response-items-h4')).toBeInTheDocument();
  });

  it('offers Reinstate risk and the reinstate form while editable, and History always, each reaching its on prop', async () => {
    const on = showWithdrawn(true, { curationForm: <form aria-label="Reinstate RSK-0042" /> });
    expect(screen.getByRole('form', { name: 'Reinstate RSK-0042' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Reinstate/ }));
    await userEvent.click(screen.getByRole('button', { name: /History/ }));
    expect(on.reinstate).toHaveBeenCalledTimes(1);
    expect(on.history).toHaveBeenCalledTimes(1);
  });

  it('offers no reinstate while read-only', () => {
    showWithdrawn(false, { curationForm: <form aria-label="Reinstate RSK-0042" /> });
    expect(screen.queryByRole('form', { name: 'Reinstate RSK-0042' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Reinstate/ })).toBeNull();
  });
});
