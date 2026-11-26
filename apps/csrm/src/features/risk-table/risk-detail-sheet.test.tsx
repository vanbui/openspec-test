import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { toast } from 'sonner';
import { afterEach, describe, expect, it, vi } from 'vitest';

/*
 * 18-15 Task 2 (18-UI-SPEC §6; D-06, D-27; F-B19): the risk detail sheet renders the extracted RiskCard with every
 * per-risk surface, its facts from the page's analyst read and one on-open read narrowed to the risk. The heavy leaves
 * are stubs that name themselves (as in risk-card.test.tsx), so each case proves the card's surface reaches the sheet.
 */
const loadRiskSheetAction = vi.hoisted(() => vi.fn());
vi.mock('./risk-table-actions', () => ({ loadRiskSheetAction }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/app/review/assessments/assessment-1/risks',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/features/risk-curation/use-risk-withdrawal', () => ({
  useRiskWithdrawal: ({ risks }: { risks: readonly unknown[] }) => ({ risks, pending: new Set(), refusal: null, clearRefusal: vi.fn(), withdraw: vi.fn(), reinstate: vi.fn() }),
}));
vi.mock('@/features/responses/use-response-autosave', () => ({ ResponseDraftScope: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('@/features/risk-curation/risk-history-trigger', () => ({
  /* WR-15: the stub shows the link `proposalHref` gives two AI-made entries, one naming its proposal and one not. */
  RiskHistoryDialog: ({ open, riskNumber, proposalHref }: { open: boolean; riskNumber: string; proposalHref?: (event: { aiRunId: string | null; proposalItem: string | null }) => string | null }) => (open ? (
    <div role="dialog" aria-label={`History of ${riskNumber}`}>
      {[{ aiRunId: 'run-7', proposalItem: 'item-2' }, { aiRunId: 'run-7', proposalItem: null }].map((event, index) => {
        const href = proposalHref?.(event) ?? null;
        return href ? <a href={href} key={index}>Show in AI proposals</a> : null;
      })}
    </div>
  ) : null),
}));
/* WR-06: the stub's press asks the sheet's guard, when one is given, before it pushes the Overview's panel. */
const markerPush = vi.hoisted(() => vi.fn());
vi.mock('@/features/contest-points/contest-marker', () => ({
  ContestMarker: ({ counts, targetLabel, guard }: { counts: { open: number } | null; targetLabel: string; guard?: (go: () => void) => void }) => (counts ? (
    <button data-testid="contest-marker" onClick={() => (guard ? guard(() => markerPush()) : markerPush())} type="button">{`${targetLabel} ${counts.open} open`}</button>
  ) : null),
}));
vi.mock('@/features/contest-points/raise-contest-point', () => ({ RaiseContestPoint: () => <div data-testid="raise-contest" /> }));
vi.mock('@/features/risk-curation/risk-rewrite', () => ({ RiskRewriteSection: ({ kind = 'rewrite' }: { kind?: string }) => <section data-testid={`section-${kind}`} /> }));
vi.mock('@/features/risk-curation/residual-reassessment-form', () => ({ ResidualReassessmentForm: ({ eligible }: { eligible: boolean }) => <span data-testid={eligible ? 'reassess-control' : 'reassess-ineligible'} /> }));
vi.mock('@/features/risk-curation/rewrite-form', () => ({ RewriteForm: () => <button type="button">start rewrite</button> }));
vi.mock('@/features/risk-curation/risk-card-actions', () => ({
  RiskCardActions: ({ onHistory, reassess, rewrite }: { onHistory: (opener: HTMLElement | null) => void; reassess: ReactNode; rewrite: { trigger: ReactNode } | null }) => (
    <div data-testid="card-actions"><button onClick={(event) => onHistory(event.currentTarget)} type="button">card history</button>{reassess}{rewrite?.trigger}</div>
  ),
}));
vi.mock('@/features/risk-curation/withdraw-risk-form', () => ({ WithdrawRiskForm: () => <form aria-label="withdraw form" /> }));
vi.mock('@/features/assessments/risk-editor', () => ({
  RiskReviewMarkerBadge: ({ reviewMarker }: { reviewMarker: string }) => <span>{reviewMarker}</span>,
  RiskEditor: ({ contestMarker, heldBy, onUnsavedChange, riskScale }: { contestMarker: (field: string) => ReactNode; heldBy?: { count: number; save: () => void; discard: () => void } | null; onUnsavedChange?: (unsaved: boolean) => void; riskScale?: unknown }) => (
    <form data-testid="risk-editor" data-scale={riskScale ? 'served' : 'none'}>
      {contestMarker('riskStatement')}
      {heldBy ? <div data-testid="held"><span>{`held ${heldBy.count}`}</span><button onClick={heldBy.save} type="button">held save</button><button onClick={heldBy.discard} type="button">held discard</button></div> : null}
      <button onClick={() => onUnsavedChange?.(true)} type="button">type in form</button>
    </form>
  ),
  RiskDecisionGroup: () => <section data-testid="decision-group" />,
  RiskDecisionOutlook: () => <p data-testid="decision-outlook" />,
  RiskExemptionFacts: () => <p data-testid="exemption-facts" />,
}));
vi.mock('@/features/assessments/released-risk-details', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/assessments/released-risk-details')>()),
  ReleasedRiskDetails: () => <div data-testid="released-details" />,
}));
vi.mock('@/features/assessments/control-implementation-editor', () => ({
  ControlImplementationEditor: ({ mode, implementation }: { mode: string; implementation?: { documentId: string } }) => <div data-testid={mode === 'create' ? 'control-create' : `control-${implementation?.documentId}`} />,
}));
/* The suggestions stub shows each suggestion's state and decides one as the real list does (`onReviewed(key, state)`). */
vi.mock('@/features/ai-assistance/ai-control-suggestions', () => ({
  AiControlSuggestions: ({ suggestions, onReviewed }: { suggestions: readonly { key: string; state: string }[]; onReviewed: (key: string, state: string) => void }) => (
    <div data-testid="ai-suggestions">
      {suggestions.map((suggestion) => (
        <button key={suggestion.key} onClick={() => onReviewed(suggestion.key, 'proposed')} type="button">{`${suggestion.key} ${suggestion.state}`}</button>
      ))}
    </div>
  ),
}));
vi.mock('@/features/responses/response-items', () => ({ ResponseItems: () => <div data-testid="response-items" /> }));
vi.mock('@/features/responses/response-form', () => ({ ResponseForm: ({ riskNumber }: { riskNumber: string }) => <form data-testid="response-form">{riskNumber}</form> }));
vi.mock('@/features/acceptance/decision-form', () => ({ DecisionArea: () => <section data-testid="decision-area" /> }));

import type { AnalystAssessmentDetail } from '@/features/assessments/assessment-schema';
import { analystAcceptanceFacts, publishedRiskScaleFixture } from '@/test/analyst-acceptance-fixtures';
import { Toaster } from '@/components/ui/sonner';
import { RiskDetailSheet, type RiskSheetContext } from './risk-detail-sheet';

const analyst = { documentId: 'analyst-id', displayName: 'Ada Analyst' };
const bob = { documentId: 'bob-id', displayName: 'Bob Doe' };

const baseRisk = {
  documentId: 'risk-1',
  riskNumber: 'RSK-0042',
  issueStatement: 'Public endpoint',
  riskStatement: 'Attackers may compromise the portal.',
  riskType: null,
  riskOwner: 'bob-id',
  inherentLikelihood: 'Likely',
  highestInherentConsequence: 'Major',
  inherentRating: 'High',
  inherentRatingOverrideReason: null,
  residualLikelihood: 'Possible',
  highestResidualConsequence: 'Moderate',
  residualRating: 'Critical',
  residualRatingOverrideReason: 'Regulator focus',
  treatmentAction: 'Treat',
  treatmentPlan: 'Deploy stronger controls.',
  treatmentResolveDate: '2027-05-31',
  withdrawal: null,
  aiProvenance: { fields: [{ field: 'riskStatement', state: 'proposed' }], suggestions: [] },
  executiveApprover: null,
  acceptanceState: null,
  authority: null,
  decisions: [],
  decisionOutlook: null,
  viewerActs: [],
  controlImplementations: [],
};
const otherRisk = { ...baseRisk, documentId: 'risk-2', riskNumber: 'RSK-0043', riskStatement: 'Another risk.', aiProvenance: null };

function detail(overrides: Record<string, unknown> = {}): AnalystAssessmentDetail {
  return {
    actor: 'analyst',
    released: false,
    stage: 'not-shared',
    participants: [{ ...bob, parts: ['risk-owner'] }],
    responseRounds: { current: null, latest: null, earlier: [], undecidedCount: 0 },
    releaseForResponseReadiness: { ready: false, requirements: [], undecidedFromEarlierRounds: 0 },
    releaseForResponse: { viewerMayAct: false, assignedAnalyst: null },
    viewerParticipation: { parts: [], ownRiskIds: [], namedOwner: false },
    documentId: 'assessment-1',
    assessmentNumber: 'ASM-0042',
    assessmentStatus: 'in-review',
    assessmentDate: null,
    approvalDate: null,
    approvedBy: null,
    assessmentRequest: { documentId: 'request-42', requestNumber: 'RAR-2026-0042', title: 'Portal', requestStatus: 'under-review' },
    risks: [baseRisk, otherRisk],
    ownerLabels: [analyst, bob],
    ...analystAcceptanceFacts,
    riskScale: publishedRiskScaleFixture,
    ...overrides,
  } as unknown as AnalystAssessmentDetail;
}

function context(assessment: AnalystAssessmentDetail): RiskSheetContext {
  return {
    assessment,
    riskTypes: [],
    riskListItems: [],
    relationLabels: {},
    requestSystems: [],
    requestAssets: [],
    ownerKey: 'owner-key',
    viewer: analyst,
    searchOwners: vi.fn() as unknown as RiskSheetContext['searchOwners'],
  };
}

const implementation = { documentId: 'implementation-1', control: 'control-1', controlSummary: { documentId: 'control-1', controlNumber: 'AC-1', name: 'Access control' } };
const proposals = {
  assessmentId: 'assessment-1', editable: true, openCount: 2, openByRisk: [{ riskId: 'risk-1', count: 2 }], lastAskedAt: null,
  actions: { suggest: { allowed: true, reason: null }, rewrite: { allowed: true, reason: null }, decide: { allowed: true, reason: null } },
  runs: [], items: [], jobs: [],
};
const sheetData = (overrides: Record<string, unknown> = {}) => ({ ok: true, data: { implementations: [implementation], proposals, viewerRaisedRequest: false, rounds: null, myResponse: null, ...overrides } });

afterEach(() => {
  loadRiskSheetAction.mockReset();
});

function show(assessment: AnalystAssessmentDetail, props: Partial<Parameters<typeof RiskDetailSheet>[0]> = {}, before: ReactNode = null) {
  const onNavigate = vi.fn();
  const onClose = vi.fn();
  render(<>{before}<RiskDetailSheet context={context(assessment)} onChanged={vi.fn()} onClose={onClose} onNavigate={onNavigate} order={['risk-1', 'risk-2']} riskId="risk-1" {...props} /></>);
  return { onNavigate, onClose, sheet: () => screen.getByRole('dialog', { name: props.riskId === 'risk-2' ? 'RSK-0043' : 'RSK-0042' }) };
}

describe('RiskDetailSheet (18-15 Task 2; §6; F-B19)', () => {
  it('reads one risk on open, narrowed on the server, and names the risk with its statement and both ratings', async () => {
    loadRiskSheetAction.mockResolvedValue(sheetData());
    const { sheet } = show(detail());
    expect(loadRiskSheetAction).toHaveBeenCalledWith({ assessmentId: 'assessment-1', riskId: 'risk-1', rounds: false, ownResponse: false });
    expect(within(sheet()).getByRole('heading', { level: 2, name: 'RSK-0042' })).toHaveFocus();
    // 18-UI-REVIEW U-01 (Typography: tabular-nums on every risk number): the title sets tabular figures.
    expect(within(sheet()).getByRole('heading', { level: 2, name: 'RSK-0042' })).toHaveClass('tabular-nums');
    expect(within(sheet()).getAllByText('Attackers may compromise the portal.').length).toBeGreaterThan(0);
    // The residual rating departs from the matrix (Possible × Moderate is Moderate): its `Overridden` note shows.
    expect(within(sheet()).getAllByRole('img', { name: 'Overridden' })).toHaveLength(1);
    await screen.findByTestId('risk-editor');
  });

  it('renders RiskCard with every editable surface: markers, actions, the form, the controls, the AI sections and the changes link', async () => {
    loadRiskSheetAction.mockResolvedValue(sheetData());
    const assessment = detail({
      review: { ...analystAcceptanceFacts.review, state: 'withdrawn', changed: { assessmentChanged: false, changedRiskNumbers: ['RSK-0042'], addedRiskNumbers: [], withdrawnRiskNumbers: [] } },
      contestPoints: { counts: { open: 1, answered: 0, closed: 0 }, byTarget: [{ key: 'risk:risk-1:riskStatement', open: 1, answered: 0, closed: 0 }], byRisk: [{ riskId: 'risk-1', open: 1, answered: 0, closed: 0 }] },
    });
    const { sheet } = show(assessment);
    const card = await waitFor(() => within(sheet()).getByTestId('risk-editor').closest('[data-risk-card]') as HTMLElement);
    expect(card.id).toBe('risk-risk-1');
    expect(within(card).getByTestId('card-actions')).toBeInTheDocument();
    expect(within(card).getByText(/1 field to review/)).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: '2 AI changes to review' })).toHaveAttribute('href', '#risk-risk-1-rewrite');
    expect(within(card).getByTestId('section-rewrite')).toBeInTheDocument();
    expect(within(card).getAllByTestId('contest-marker').length).toBeGreaterThan(0);
    const controls = within(card).getByRole('region', { name: 'Mitigation controls for RSK-0042' });
    expect(within(controls).getByTestId('control-implementation-1')).toBeInTheDocument();
    expect(within(controls).getByTestId('ai-suggestions')).toBeInTheDocument();
    expect(within(controls).getByRole('button', { name: 'Add mitigation control' })).toBeInTheDocument();
    expect(await within(card).findByTestId('reassess-control')).toBeInTheDocument();
  });

  it('read-only with a round open: a decider who takes part gets the released details, DecisionArea, ResponseForm and the decision group, and no form', async () => {
    const round = { number: 1, openedAt: '2026-11-10T01:00:00.000Z', openedBy: analyst, message: null, closedAt: null, closedBy: null, outcome: null, outcomeReason: null, closedByParts: null };
    const responseRound = { number: 1, openedAt: '2026-11-01T01:00:00.000Z', openedBy: analyst, message: null, closedAt: '2026-11-05T01:00:00.000Z', closedBy: analyst, askedCount: 1, submittedCount: 1 };
    loadRiskSheetAction.mockResolvedValue(sheetData({ myResponse: { round: { number: 1, openedAt: responseRound.openedAt, closedAt: responseRound.closedAt }, status: 'submitted' } }));
    const assessment = detail({
      stage: 'awaiting-acceptance',
      acceptanceRound: { current: round, latest: round, progress: { decided: 0, total: 1 }, waitingOn: [], lastDecisionId: null },
      responseRounds: { current: null, latest: responseRound, earlier: [], undecidedCount: 0 },
      viewerParticipation: { parts: ['risk-owner'], ownRiskIds: ['risk-1'], namedOwner: true },
      risks: [{ ...baseRisk, viewerActs: ['accept'] }, otherRisk],
    });
    const { sheet } = show(assessment);
    expect(await within(sheet()).findByTestId('decision-area')).toBeInTheDocument();
    expect(await within(sheet()).findByTestId('response-form')).toHaveTextContent('RSK-0042');
    expect(within(sheet()).getByTestId('released-details')).toBeInTheDocument();
    expect(within(sheet()).getByTestId('decision-group')).toBeInTheDocument();
    expect(within(sheet()).queryByTestId('risk-editor')).toBeNull();
    expect(loadRiskSheetAction).toHaveBeenCalledWith({ assessmentId: 'assessment-1', riskId: 'risk-1', rounds: true, ownResponse: true });
  });

  it('renders the withdrawn card for a withdrawn risk', async () => {
    loadRiskSheetAction.mockResolvedValue(sheetData());
    const withdrawal = { withdrawnAt: '2026-11-01T01:00:00.000Z', withdrawnBy: analyst, reason: 'Duplicate', reinstatedAt: null, reinstatedBy: null };
    const { sheet } = show(detail({ risks: [{ ...baseRisk, withdrawal }, otherRisk] }));
    await waitFor(() => expect(sheet().querySelector('[data-withdrawn]')).not.toBeNull());
  });

  it('moves in the table’s order with Next risk, Previous risk and Alt+ArrowDown, opens History, and closes with Close', async () => {
    loadRiskSheetAction.mockResolvedValue(sheetData());
    const { onNavigate, onClose, sheet } = show(detail());
    await screen.findByTestId('risk-editor');
    expect(within(sheet()).getByRole('button', { name: 'Previous risk' })).toBeDisabled();
    await userEvent.click(within(sheet()).getByRole('button', { name: 'Next risk' }));
    expect(onNavigate).toHaveBeenLastCalledWith('risk-2');
    await userEvent.keyboard('{Alt>}{ArrowDown}{/Alt}');
    expect(onNavigate).toHaveBeenCalledTimes(2);
    await userEvent.click(within(sheet()).getByRole('button', { name: 'History' }));
    expect(screen.getByRole('dialog', { name: 'History of RSK-0042' })).toBeInTheDocument();
  });

  /* WR-15 (R9; 16 §8, FE3-07): the sheet's History links an AI-made entry to the Overview's AI proposals, as the card did. */
  it('History links an AI-made entry to its proposal in the Overview’s AI proposals, else to the section (WR-15)', async () => {
    loadRiskSheetAction.mockResolvedValue(sheetData());
    const { sheet } = show(detail());
    await screen.findByTestId('risk-editor');
    await userEvent.click(within(sheet()).getByRole('button', { name: 'History' }));
    const links = within(screen.getByRole('dialog', { name: 'History of RSK-0042' })).getAllByRole('link', { name: 'Show in AI proposals' });
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/app/review/assessments/assessment-1#ai-proposal-run-7-item-2', '/app/review/assessments/assessment-1#ai-proposals']);
  });

  it('History offers no Show in AI proposals to the analyst who raised the request (WR-15; 16 §12.3)', async () => {
    loadRiskSheetAction.mockResolvedValue(sheetData({ viewerRaisedRequest: true }));
    const { sheet } = show(detail());
    await screen.findByTestId('risk-editor');
    await userEvent.click(within(sheet()).getByRole('button', { name: 'History' }));
    expect(within(screen.getByRole('dialog', { name: 'History of RSK-0042' })).queryByRole('link')).toBeNull();
  });

  it('closes with Close, which tells the table', async () => {
    loadRiskSheetAction.mockResolvedValue(sheetData());
    const { onClose, sheet } = show(detail());
    await screen.findByTestId('risk-editor');
    await userEvent.click(within(sheet()).getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  /*
   * 18-16 (Rule 1): a part of the card that finishes work on the server (a residual reassessment or a rewrite completing,
   * 17 §10.2) refreshes the page, as it does on the Overview; the sheet's own facts come from its on-open read, so a
   * page refresh, which serves a new assessment read, reads the risk again, keeping what it shows until the read lands.
   */
  it('reads the risk again when the page is refreshed with a new assessment read', async () => {
    loadRiskSheetAction.mockResolvedValue(sheetData());
    const props = { onChanged: vi.fn(), onClose: vi.fn(), onNavigate: vi.fn(), order: ['risk-1', 'risk-2'], riskId: 'risk-1' };
    const { rerender } = render(<RiskDetailSheet context={context(detail())} {...props} />);
    await screen.findByTestId('risk-editor');
    expect(loadRiskSheetAction).toHaveBeenCalledTimes(1);
    rerender(<RiskDetailSheet context={context(detail())} {...props} />);
    await waitFor(() => expect(loadRiskSheetAction).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId('risk-editor')).toBeInTheDocument();
  });

  /*
   * 12-UI-SPEC §6.2 in the sheet (18-16): a suggestion decided there (an Undo of an Add, a Restore) takes its new state at
   * once, as on the Overview, so the row it returns to is there when focus moves onto it; the risk is read again behind it.
   */
  it('moves a decided suggestion at once, before the risk is read again', async () => {
    loadRiskSheetAction.mockResolvedValue(sheetData());
    const suggested = { ...baseRisk, aiProvenance: { fields: [], suggestions: [{ key: 'suggestion-1', state: 'accepted' }] } };
    const onChanged = vi.fn();
    const { sheet } = show(detail({ risks: [suggested, otherRisk] }), { onChanged });
    const decided = await within(sheet()).findByRole('button', { name: 'suggestion-1 accepted' });
    loadRiskSheetAction.mockReturnValue(new Promise(() => undefined));
    fireEvent.click(decided);
    expect(within(sheet()).getByRole('button', { name: 'suggestion-1 proposed' })).toBeInTheDocument();
    expect(onChanged).toHaveBeenCalled();
  });

  it('shows the error state with Try again when the on-open read fails', async () => {
    loadRiskSheetAction.mockResolvedValue({ ok: false, status: 500 });
    show(detail());
    expect(await screen.findByText('We couldn’t load the risks')).toBeInTheDocument();
    loadRiskSheetAction.mockResolvedValue(sheetData());
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('risk-editor')).toBeInTheDocument();
  });

  /*
   * W-5 (18-17; 12-UI-SPEC :423, WR-302, WR-303): a failed re-read keeps the card the last read showed, and with it the
   * person's unsaved form input, and says so in the one `Assessment not refreshed` warning, whose Try again reads the risk
   * again in place. Only the on-open read, with nothing to keep, shows the error state.
   */
  it('keeps the card and its unsaved input when a re-read fails, with the one warning whose Try again reads again in place (W-5)', async () => {
    const { Toaster } = await import('@/components/ui/sonner');
    toast.dismiss();
    loadRiskSheetAction.mockResolvedValue(sheetData());
    const props = { onChanged: vi.fn(), onClose: vi.fn(), onNavigate: vi.fn(), order: ['risk-1', 'risk-2'], riskId: 'risk-1' };
    const { rerender } = render(<><Toaster /><RiskDetailSheet context={context(detail())} {...props} /></>);
    const editor = await screen.findByTestId('risk-editor');
    await userEvent.click(screen.getByRole('button', { name: 'type in form' }));

    loadRiskSheetAction.mockResolvedValue({ ok: false, status: 500 });
    rerender(<><Toaster /><RiskDetailSheet context={context(detail())} {...props} /></>);
    expect(await screen.findByText('Assessment not refreshed')).toBeInTheDocument();
    expect(screen.getByText('We couldn’t load this assessment’s latest review state and release readiness, so the page may be out of date. Try again.')).toBeInTheDocument();
    expect(screen.queryByText('We couldn’t load the risks')).toBeNull();
    expect(screen.getByTestId('risk-editor')).toBe(editor);

    // A second failure replaces the warning in place; it never stacks.
    rerender(<><Toaster /><RiskDetailSheet context={context(detail())} {...props} /></>);
    await waitFor(() => expect(loadRiskSheetAction).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(screen.getAllByText('Assessment not refreshed')).toHaveLength(1));

    loadRiskSheetAction.mockResolvedValue(sheetData());
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(loadRiskSheetAction).toHaveBeenCalledTimes(4));
    await waitFor(() => expect(screen.queryByText('Assessment not refreshed')).toBeNull());
    expect(screen.getByTestId('risk-editor')).toBe(editor);
    // The unsaved input is still the sheet's: closing asks first.
    await userEvent.click(within(screen.getByRole('dialog', { name: 'RSK-0042' })).getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('alertdialog', { name: 'Leave RSK-0042 without saving?' })).toBeInTheDocument();
  });
});

/* 18-15 Task 3 (§6; D-16; UI-D14; orchestrator amendment 3; pilot amendment 12): the held form and the leave choice. */
describe('RiskDetailSheet: the table’s unsaved changes and the leave choice (18-15 Task 3)', () => {
  const editsOf = (fields: readonly string[]) => Object.fromEntries(fields.map((field) => [field, { value: `new ${field}`, label: null }]));
  const changeSet = (riskEdits: readonly string[], otherEdits: readonly string[] = []) => ({
    schemaVersion: 1 as const,
    assessmentId: 'assessment-1',
    edits: { 'risk-1': editsOf(riskEdits), ...(otherEdits.length ? { 'risk-2': editsOf(otherEdits) } : {}) },
    newRows: [],
  });

  it('holds the form read-only while the table has unsaved changes to the risk, and Save changes or Discard changes to it reach the table', async () => {
    loadRiskSheetAction.mockResolvedValue(sheetData());
    const save = vi.fn();
    const replace = vi.fn();
    const set = changeSet(['riskStatement', 'riskCause'], ['riskCause']);
    show(detail(), { changes: { set: set as never, save, replace } });
    const held = await screen.findByTestId('held');
    expect(held).toHaveTextContent('held 2');
    expect(screen.getByTestId('risk-editor')).toHaveAttribute('data-scale', 'served');
    await userEvent.click(within(held).getByRole('button', { name: 'held save' }));
    expect(save).toHaveBeenCalledTimes(1);
    await userEvent.click(within(held).getByRole('button', { name: 'held discard' }));
    // Only this risk's changes are discarded; another risk's stay.
    expect(replace).toHaveBeenCalledTimes(1);
    const next = replace.mock.calls[0]![0] as ReturnType<typeof changeSet>;
    expect(next.edits).toEqual({ 'risk-2': set.edits['risk-2'] });
  });

  it('is editable when the table holds no change to the risk', async () => {
    loadRiskSheetAction.mockResolvedValue(sheetData());
    show(detail(), { changes: { set: changeSet([], ['riskCause']) as never, save: vi.fn(), replace: vi.fn() } });
    await screen.findByTestId('risk-editor');
    expect(screen.queryByTestId('held')).toBeNull();
  });

  it('asks before closing with unsaved form input: Keep editing has initial focus and keeps the sheet; Discard changes closes it', async () => {
    loadRiskSheetAction.mockResolvedValue(sheetData());
    const { onClose, sheet } = show(detail());
    await screen.findByTestId('risk-editor');
    await userEvent.click(screen.getByRole('button', { name: 'type in form' }));
    await userEvent.click(within(sheet()).getByRole('button', { name: 'Close' }));
    const ask = screen.getByRole('alertdialog', { name: 'Leave RSK-0042 without saving?' });
    expect(within(ask).getByRole('button', { name: 'Keep editing' })).toHaveFocus();
    await userEvent.click(within(ask).getByRole('button', { name: 'Keep editing' }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await userEvent.click(within(sheet()).getByRole('button', { name: 'Close' }));
    await userEvent.click(within(screen.getByRole('alertdialog', { name: 'Leave RSK-0042 without saving?' })).getByRole('button', { name: 'Discard changes' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

/*
 * WR-05 (R15: 18-15 decision 7 reversed), WR-06 and WR-14 (pilot amendment 12; 10 §6.3): moving to another risk, or a
 * contest marker's move to the Overview, asks first while the form holds unsaved input, with the close's own choice; the
 * choice is inline and not modal, so it never says it is.
 */
describe('RiskDetailSheet: every move away asks while the form holds input (WR-05, WR-06, WR-14)', () => {
  const contested = () => detail({ contestPoints: { counts: { open: 1, answered: 0, closed: 0 }, byTarget: [{ key: 'risk:risk-1:riskStatement', open: 1, answered: 0, closed: 0 }], byRisk: [{ riskId: 'risk-1', open: 1, answered: 0, closed: 0 }] } });

  it('Next risk asks first: Keep editing stays on the risk; Discard changes moves (WR-05)', async () => {
    loadRiskSheetAction.mockResolvedValue(sheetData());
    const { onNavigate, sheet } = show(detail());
    await screen.findByTestId('risk-editor');
    await userEvent.click(screen.getByRole('button', { name: 'type in form' }));
    await userEvent.click(within(sheet()).getByRole('button', { name: 'Next risk' }));
    expect(onNavigate, 'Next risk dropped the unsaved input with no choice').not.toHaveBeenCalled();
    const ask = screen.getByRole('alertdialog', { name: 'Leave RSK-0042 without saving?' });
    expect(within(ask).getByRole('button', { name: 'Keep editing' })).toHaveFocus();
    await userEvent.click(within(ask).getByRole('button', { name: 'Discard changes' }));
    expect(onNavigate).toHaveBeenCalledWith('risk-2');
  });

  it('Alt+ArrowDown asks first too, and an open choice never carries over to the next risk (WR-05)', async () => {
    loadRiskSheetAction.mockResolvedValue(sheetData());
    const props = { onChanged: vi.fn(), onClose: vi.fn(), onNavigate: vi.fn(), order: ['risk-1', 'risk-2'] };
    const { rerender } = render(<RiskDetailSheet context={context(detail())} riskId="risk-1" {...props} />);
    await screen.findByTestId('risk-editor');
    await userEvent.click(screen.getByRole('button', { name: 'type in form' }));
    await userEvent.keyboard('{Alt>}{ArrowDown}{/Alt}');
    expect(props.onNavigate).not.toHaveBeenCalled();
    expect(screen.getByRole('alertdialog', { name: 'Leave RSK-0042 without saving?' })).toBeInTheDocument();
    rerender(<RiskDetailSheet context={context(detail())} riskId="risk-2" {...props} />);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('a contest marker’s move to the Overview asks first; Discard changes moves (WR-06)', async () => {
    loadRiskSheetAction.mockResolvedValue(sheetData());
    markerPush.mockReset();
    show(contested());
    await screen.findByTestId('risk-editor');
    await userEvent.click(screen.getByRole('button', { name: 'type in form' }));
    await userEvent.click(screen.getAllByTestId('contest-marker')[0]!);
    expect(markerPush, 'the marker dropped the unsaved input with no choice').not.toHaveBeenCalled();
    await userEvent.click(within(screen.getByRole('alertdialog', { name: 'Leave RSK-0042 without saving?' })).getByRole('button', { name: 'Discard changes' }));
    expect(markerPush).toHaveBeenCalledTimes(1);
  });

  it('a contest marker moves at once when the form holds nothing (WR-06)', async () => {
    loadRiskSheetAction.mockResolvedValue(sheetData());
    markerPush.mockReset();
    show(contested());
    await screen.findByTestId('risk-editor');
    await userEvent.click(screen.getAllByTestId('contest-marker')[0]!);
    expect(markerPush).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('the inline choice does not claim to be modal (WR-14)', async () => {
    loadRiskSheetAction.mockResolvedValue(sheetData());
    const { sheet } = show(detail());
    await screen.findByTestId('risk-editor');
    await userEvent.click(screen.getByRole('button', { name: 'type in form' }));
    await userEvent.click(within(sheet()).getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('alertdialog', { name: 'Leave RSK-0042 without saving?' })).not.toHaveAttribute('aria-modal');
  });
});

/*
 * 18-16 (W-2, defect 1; X-14, 16-UI-SPEC §6.1): an act's Undo toast shows while the modal sheet stays open. The toast
 * is announced, its Undo takes a press without closing the sheet, and Alt+T or Tab moves focus into the toast and back,
 * so a keyboard or screen-reader user can undo a per-risk act from the sheet (WCAG 2.1.1, 2.1.2, 2.2.1, 4.1.3).
 */
describe('RiskDetailSheet: a toast over the open sheet (X-14)', () => {
  /* Sonner captures the pointer on a press (its swipe); jsdom has no pointer capture. */
  Element.prototype.setPointerCapture ??= function setPointerCapture() {};
  afterEach(() => {
    toast.dismiss();
  });

  const inToasts = () => document.activeElement?.closest('[data-sonner-toaster]') != null;
  /* The sheet's own controls, outside the toast region (as the e2e walk reads the page's last control). */
  const tabbables = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])')]
    .filter((element) => !element.closest('[data-sonner-toaster]'));

  async function sheetWithToast() {
    loadRiskSheetAction.mockResolvedValue(sheetData());
    const undo = vi.fn();
    // Toasts the earlier cases raised stay in Sonner's state; none of them is this case's.
    toast.dismiss();
    // One tree, as the root layout renders the Toaster beside the page.
    const shown = show(detail(), {}, <Toaster />);
    await screen.findByTestId('risk-editor');
    toast('RSK-0042 withdrawn.', { action: { label: 'Undo', onClick: undo }, duration: Number.POSITIVE_INFINITY });
    const raised = (await screen.findByText('RSK-0042 withdrawn.')).closest('[data-sonner-toast]') as HTMLElement;
    const button = within(raised).getByRole('button', { name: 'Undo' });
    return { ...shown, undo, button };
  }

  it('announces the toast and takes a press on its Undo without closing the sheet', async () => {
    const user = userEvent.setup();
    const { button, onClose, sheet, undo } = await sheetWithToast();
    const region = button.closest('section');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region?.closest('[aria-hidden="true"]')).toBeNull();

    await user.click(button);

    expect(undo).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(sheet()).toBeInTheDocument();
  });

  it('lets Alt+T, then Tab, reach Undo, and Tab carry on back into the sheet', async () => {
    const user = userEvent.setup();
    const { button, sheet } = await sheetWithToast();
    expect(within(sheet()).getByRole('heading', { level: 2, name: 'RSK-0042' })).toHaveFocus();

    await user.keyboard('{Alt>}t{/Alt}');
    expect(inToasts()).toBe(true);
    for (let press = 0; press < 4 && document.activeElement !== button; press += 1) await user.tab();
    expect(button).toHaveFocus();

    for (let press = 0; press < 4 && inToasts(); press += 1) await user.tab();
    expect(inToasts()).toBe(false);
    expect(sheet()).toContainElement(document.activeElement as HTMLElement);
  });

  /*
   * Where Tab out of the toasts lands differs by engine (Chrome keeps Sonner's hand-back to the control focus came from;
   * jsdom keeps the sheet's wrap to its first control), so this case reads only that it stays in the sheet; the e2e walk
   * (D8, ai-context-provenance.spec.ts) reads the Shift+Tab path in Chrome.
   */
  it('lets Tab from the sheet’s last control reach Undo, and Tab carry on back into the sheet', async () => {
    const user = userEvent.setup();
    const { button, onClose, sheet } = await sheetWithToast();
    const last = tabbables(sheet()).at(-1);
    last?.focus();
    expect(last).toHaveFocus();

    for (let press = 0; press < 4 && document.activeElement !== button; press += 1) await user.tab();
    expect(button).toHaveFocus();

    for (let press = 0; press < 4 && inToasts(); press += 1) await user.tab();
    expect(inToasts()).toBe(false);
    expect(sheet()).toContainElement(document.activeElement as HTMLElement);
    expect(onClose).not.toHaveBeenCalled();
  });
});
