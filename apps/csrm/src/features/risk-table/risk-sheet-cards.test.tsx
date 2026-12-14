import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ReactElement, type ReactNode } from 'react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { toast } from 'sonner';
import { afterEach, beforeAll, beforeEach, describe, expect, it, onTestFinished, vi, type MockInstance } from 'vitest';
import { searchAfterPause } from '@/test/debounced-search';

/*
 * 18-17 Task 2 (W-4, pending the pilot's confirmation; 18-UI-SPEC §6; D-06): the Overview no longer renders a risk card,
 * so each `assessment-editor.test.tsx` case that drove a card surface through the Overview moved here, to the one render
 * that still holds the card with the page's wiring: the record's Risks route's detail sheet, with every surface real. It
 * keeps what each case asserts. Only the Server Actions and the router are mocked, as the editor's own test mocked them;
 * `risk-detail-sheet.test.tsx` stubs the surfaces instead, to prove the sheet's own frame.
 */
const loadRiskSheetAction = vi.hoisted(() => vi.fn());
vi.mock('./risk-table-actions', () => ({ loadRiskSheetAction }));
const actionMocks = vi.hoisted(() => ({
  createControlImplementationAction: vi.fn(),
  createRiskAction: vi.fn(),
  deleteControlImplementationAction: vi.fn(),
  listControlImplementationsAction: vi.fn(),
  refreshAnalystAssessmentAction: vi.fn(),
  releaseAssessmentAction: vi.fn(),
  saveAssessmentAction: vi.fn(),
  updateControlImplementationAction: vi.fn(),
  updateRiskAction: vi.fn(),
}));
const decisionMock = vi.hoisted(() => vi.fn());
vi.mock('@/features/assessments/assessment-actions', () => actionMocks);
vi.mock('@/features/ai-assistance/ai-assistance-actions', () => ({ decideAiProposalsAction: decisionMock }));
const curationActions = vi.hoisted(() => ({
  withdrawRisksAction: vi.fn(),
  reinstateRisksAction: vi.fn(),
  undoWithdrawalAction: vi.fn(),
  undoReinstatementAction: vi.fn(),
  readRiskHistoryAction: vi.fn(),
  startRiskSuggestionsAction: vi.fn(),
  startRiskRewriteAction: vi.fn(),
  readRiskProposalJobAction: vi.fn(),
  retryRiskProposalJobAction: vi.fn(),
  readRiskAiProposalsAction: vi.fn(),
  decideRiskProposalsAction: vi.fn(),
}));
vi.mock('@/features/risk-curation/risk-curation-actions', () => curationActions);
const responseActions = vi.hoisted(() => ({
  releaseForResponseAction: vi.fn(),
  closeResponseRoundAction: vi.fn(),
  nominateRiskOwnersAction: vi.fn(),
  readResponseRoundsAction: vi.fn(async () => ({ ok: true, data: { rounds: [] } })),
  decideResponseItemsAction: vi.fn(),
  saveMyResponseAction: vi.fn(),
  submitMyResponseAction: vi.fn(),
}));
vi.mock('@/features/responses/response-actions', () => responseActions);
const acceptanceActions = vi.hoisted(() => ({
  readAcceptanceRoundsAction: vi.fn(),
  recallAcceptanceRoundAction: vi.fn(),
  setExecutiveApproversAction: vi.fn(),
  recordRiskDecisionsAction: vi.fn(),
}));
vi.mock('@/features/acceptance/acceptance-actions', () => acceptanceActions);
vi.mock('@/features/contest-points/contest-actions', () => ({
  raiseContestPointAction: vi.fn(),
  withdrawContestPointAction: vi.fn(),
  resolveContestPointAction: vi.fn(),
  undoContestPointAction: vi.fn(),
  answerContestPointAction: vi.fn(),
  replyToContestPointAction: vi.fn(),
  loadContestPointsAction: vi.fn(() => new Promise(() => {})),
  loadContestPointAction: vi.fn(),
  sendBackAction: vi.fn(),
}));
const routerRefresh = vi.hoisted(() => vi.fn());
const routerReplace = vi.hoisted(() => vi.fn());
const routerPush = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({
  usePathname: () => '/app/review/assessments/assessment%2Fid/risks',
  useRouter: () => ({ push: routerPush, refresh: routerRefresh, replace: routerReplace }),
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
import type {
  AnalystAssessmentDetail,
  AnalystRisk,
  AssessmentRiskListItem,
  ControlImplementation,
  RiskType,
  RiskUpdateInput,
} from '@/features/assessments/assessment-schema';
import type { MyResponse, ResponseRoundsView } from '@/features/responses/response-domain';
import type { RiskAiProposals, RiskAiRunFacts, RiskProposalJob } from '@/features/risk-curation/risk-curation-domain';
import { installTestResizeObserver } from '@/test/layout-stubs';
import { analystAcceptanceFacts } from '@/test/analyst-acceptance-fixtures';
import { RiskDetailSheet, type RiskSheetContext } from './risk-detail-sheet';

/* The editor test's fixtures, as it served them to the Overview. */
const analyst = { documentId: 'bob-id', displayName: 'Bob Doe' };
const zoe = { documentId: 'zoe-id', displayName: 'Zoe Owner' };
const assessment: AnalystAssessmentDetail = {
  actor: 'analyst',
  released: false,
  stage: 'not-shared' as const, participants: [], responseRounds: { current: null, latest: null, earlier: [], undecidedCount: 0 }, releaseForResponseReadiness: { ready: false, requirements: [], undecidedFromEarlierRounds: 0 }, releaseForResponse: { viewerMayAct: false, assignedAnalyst: null }, viewerParticipation: { parts: [], ownRiskIds: [], namedOwner: false },
  documentId: 'assessment/id',
  assessmentNumber: 'ASM-0042',
  assessmentStatus: 'in-review',
  assessmentDate: null,
  generatedDate: '2026-08-30T01:00:00.000Z',
  nextReviewDate: '2026-12-01',
  approvalDate: null,
  summary: 'Customer portal assessment.',
  overallRating: 'High',
  overallControlEffectiveness: 'Partially Effective',
  recommendationsSummary: 'Complete the treatment plan.',
  overallRiskRationale: 'Internet exposure increases likelihood.',
  assessmentRequest: { documentId: 'request-42', requestNumber: 'RAR-2026-0042', title: 'Customer portal security assessment', requestStatus: 'under-review' },
  generatedBy: analyst,
  reviewedBy: analyst,
  approvedBy: null,
  risks: [],
  ownerLabels: [analyst],
  generation: null,
  aiProvenance: null,
  ...analystAcceptanceFacts,
  releaseReadiness: { ready: true, requirements: [] },
};
const releasedAssessment: AnalystAssessmentDetail = {
  ...assessment,
  released: true,
  assessmentStatus: 'approved',
  assessmentDate: '2026-08-30T02:00:00.000Z',
  approvalDate: '2026-08-30T02:00:00.000Z',
  approvedBy: analyst,
};

const riskValues: RiskUpdateInput = {
  issueStatement: 'Public endpoint',
  riskStatement: 'Attackers may compromise the portal.',
  riskCategory: 'Cyber security',
  riskSubCategory: 'Application security',
  riskCause: 'Insufficient hardening',
  potentialImpact: 'Loss of customer data',
  riskType: 'risk-type-1',
  riskOwner: 'bob-id',
  informationSystemImpacted: 'system-1',
  informationAssetImpacted: 'asset-1',
  dataClassification: 'Restricted',
  inherentLikelihood: 'Likely',
  highestInherentConsequence: 'Major',
  inherentRating: 'High',
  inherentRatingRationale: 'Internet-facing service',
  residualLikelihood: 'Possible',
  highestResidualConsequence: 'Moderate',
  residualRating: 'Moderate',
  residualRatingRationale: 'Controls reduce likelihood',
  controlEffectiveness: 'Partially Effective',
  riskVelocity: 'High',
  identifiedDate: '2026-08-30',
  targetDate: '2026-10-30',
  closureDate: null,
  isExempted: false,
  exemptionReviewDate: null,
  escalationDetails: 'Escalate overdue treatment.',
  comments: 'Reviewed with the owner.',
  riskCommunicationDate: '2026-08-31',
  treatmentAction: 'Treat',
  treatmentPlan: 'Deploy stronger controls.',
  treatmentOwner: 'bob-id',
  treatmentResolveDate: '2026-10-30',
  treatmentStatus: 'In Progress',
};
const risk = {
  ...riskValues,
  documentId: 'risk-1',
  riskNumber: 'RSK-0042',
  riskStatement: riskValues.riskStatement ?? null,
  inherentRating: riskValues.inherentRating ?? null,
  residualRating: riskValues.residualRating ?? null,
} as AnalystRisk;

const implementation: ControlImplementation = {
  documentId: 'implementation-1',
  control: 'control-1',
  controlSummary: { documentId: 'control-1', controlNumber: 'AC-1', name: 'Access control', framework: 'NIST SP 800-53' },
  controlOwner: analyst,
  controlStatus: 'Implemented',
  effectivenessRating: 'Effective',
  evidence: 'Configuration report',
  implementationDueDate: '2026-09-30',
  implementedDate: '2026-09-01',
  reviewDate: '2026-12-01',
};

const riskListItem: AssessmentRiskListItem = {
  documentId: 'risk-1',
  riskNumber: 'RSK-0042',
  riskStatement: 'Attackers may compromise the portal.',
  informationSystemImpacted: { documentId: 'system-1', name: 'Customer portal' },
  informationAssetImpacted: { documentId: 'asset-1', name: 'Customer data' },
  inherentLikelihood: 'Likely',
  highestInherentConsequence: 'Major',
  inherentRating: 'High',
  residualLikelihood: 'Possible',
  highestResidualConsequence: 'Moderate',
  residualRating: 'Moderate',
  treatmentAction: 'Treat',
  treatmentPlan: 'Deploy stronger controls.',
  treatmentStatus: 'In Progress',
  riskOwner: { documentId: 'bob-id', displayName: 'Bob Doe' },
  treatmentOwner: { documentId: 'bob-id', displayName: 'Bob Doe' },
  targetDate: '2026-10-30',
};

const applicableAc1 = { documentId: 'control-1', controlNumber: 'AC-1', name: 'Access control', framework: 'NIST SP 800-53' };
const applicableApp11 = {
  documentId: 'control-2',
  controlNumber: 'APP-11',
  name: 'APP-11 — Security of personal information',
  framework: 'Privacy Act 1988 — Australian Privacy Principles and Notifiable Data Breaches scheme',
};
const internetExposure: RiskType = { documentId: 'risk-type-1', name: 'Internet Exposure', description: null, applicableControls: [applicableAc1, applicableApp11] };

type PickerSearchResult = { ok: true; data: readonly { documentId: string; name: string }[] } | { ok: false; formError: string };
const searchOwners = vi.fn(async () => ({ ok: true as const, data: [analyst] }));
const searchControls = vi.fn(async () => ({ ok: true as const, data: [] }));
const requestSystems = [{ documentId: 'system-1', name: 'Customer portal' }, { documentId: 'system-2', name: 'Payments gateway' }];
const requestAssets = [{ documentId: 'asset-1', name: 'Customer data' }, { documentId: 'asset-2', name: 'Card records' }];
const searchSystems = vi.fn(async (_input: { search: string }): Promise<PickerSearchResult> => ({ ok: true, data: [] }));
const searchAssets = vi.fn(async (_input: { search: string }): Promise<PickerSearchResult> => ({ ok: true, data: [] }));

function definitionValue(term: string): HTMLElement {
  const terms = screen.getAllByText(term, { selector: 'dt' });
  expect(terms, `exactly one ${term} row`).toHaveLength(1);
  return terms[0]!.nextElementSibling as HTMLElement;
}

/** What the Overview's editor was handed, which the Risks route hands its sheet: the read, the on-open reads and the pickers. */
type SheetProps = {
  assessment?: AnalystAssessmentDetail;
  risks?: readonly (AnalystRisk | (Omit<AnalystRisk, 'withdrawal'> & { withdrawal?: unknown }))[];
  controlImplementations?: Readonly<Record<string, readonly ControlImplementation[]>>;
  proposals?: RiskAiProposals | null;
  viewerRaisedRequest?: boolean;
  rounds?: ResponseRoundsView | null;
  myResponse?: MyResponse | null;
  riskTypes?: readonly RiskType[];
  riskListItems?: readonly AssessmentRiskListItem[];
  relationLabels?: Readonly<Record<string, string>>;
  requestSystems?: RiskSheetContext['requestSystems'];
  requestAssets?: RiskSheetContext['requestAssets'];
  searchOwners?: RiskSheetContext['searchOwners'];
  searchControls?: RiskSheetContext['searchControls'];
  searchSystems?: RiskSheetContext['searchSystems'];
  searchAssets?: RiskSheetContext['searchAssets'];
  ownerKey?: string | null;
  viewer?: RiskSheetContext['viewer'];
  /** The risk whose sheet opens; the first by default. */
  riskId?: string;
  /** The table's answer to a change on the sheet: it reads its rows again. */
  onChanged?: () => void;
  /** Props the Overview took that the sheet has no use for (the editor's own list and its address). */
  users?: unknown;
  riskFilter?: unknown;
  provenance?: unknown;
};

const editorProps = {
  assessment,
  risks: [risk],
  controlImplementations: { 'risk-1': [implementation] },
  riskTypes: [internetExposure],
  requestSystems,
  requestAssets,
  relationLabels: { 'system-1': 'Customer portal', 'asset-1': 'Customer data' },
  searchOwners,
  searchSystems,
  searchAssets,
} as const;

/* The analyst read serves every risk with these facts (17.1-09; 18-06); a fixture sets those it is about. */
const servedRiskDefaults = { withdrawal: null, controlImplementations: [], executiveApprover: null, acceptanceState: null, authority: null, decisions: [], decisionOutlook: null, viewerActs: [] };

type SheetData = { implementations?: readonly ControlImplementation[]; proposals?: RiskAiProposals | null; viewerRaisedRequest?: boolean; rounds?: ResponseRoundsView | null; myResponse?: MyResponse | null };

/* The sheet's on-open read narrows the proposals and rounds to its risk on the server (risk-table-actions.ts). */
function proposalsForRisk(view: RiskAiProposals, riskId: string): RiskAiProposals {
  const items = view.items.filter((item) => item.riskId === riskId);
  const itemRuns = new Set(items.map((item) => item.runId));
  const openByRisk = view.openByRisk.filter((entry) => entry.riskId === riskId);
  return {
    ...view,
    openCount: openByRisk.reduce((sum, entry) => sum + entry.count, 0),
    openByRisk,
    runs: view.runs.filter((run) => run.riskId === riskId || itemRuns.has(run.runId)),
    items,
    jobs: view.jobs.filter((job) => job.riskId === riskId),
  };
}

/** The sheet's on-open read as the server answers it from now on (a later read follows what was saved). */
function serveSheet(data: SheetData, riskId?: string) {
  loadRiskSheetAction.mockImplementation(async (input: { riskId: string }) => ({
    ok: true,
    data: {
      implementations: data.implementations ?? [],
      proposals: data.proposals ? proposalsForRisk(data.proposals, riskId ?? input.riskId) : null,
      viewerRaisedRequest: data.viewerRaisedRequest ?? false,
      rounds: data.rounds ?? null,
      myResponse: data.myResponse ?? null,
    },
  }));
}

/*
 * The Risks route's sheet for one risk, from what the Overview's editor was handed: each risk with its served decision
 * facts from the read's own list (the editor read both), and the sheet's on-open read of that risk's controls, proposals
 * and rounds. A new set of props is a new served read, which the sheet reads its risk again for, as after a page refresh.
 */
/** The table's answer to a change the sheet reports (`onChanged`): it reads its rows again, as the Overview read its page. */
const tableChanged = vi.fn();

function SheetOf(props: SheetProps) {
  const base = props.assessment ?? assessment;
  const handed = props.risks ?? (base.risks as unknown as readonly AnalystRisk[]);
  const merged = handed.map((entry) => ({ ...servedRiskDefaults, ...(base.risks.find((served) => served.documentId === entry.documentId) ?? {}), ...entry }));
  const riskId = props.riskId ?? merged[0]!.documentId;
  const [seen, setSeen] = useState<{ props: SheetProps; context: RiskSheetContext } | null>(null);
  if (seen?.props !== props) {
    serveSheet({ implementations: props.controlImplementations?.[riskId] ?? [], proposals: props.proposals ?? null, viewerRaisedRequest: props.viewerRaisedRequest ?? false, rounds: props.rounds ?? null, myResponse: props.myResponse ?? null }, riskId);
    setSeen({
      props,
      context: {
        assessment: { ...base, risks: merged } as unknown as AnalystAssessmentDetail,
        riskTypes: props.riskTypes ?? [],
        riskListItems: props.riskListItems ?? [],
        relationLabels: props.relationLabels ?? {},
        requestSystems: props.requestSystems ?? [],
        requestAssets: props.requestAssets ?? [],
        ownerKey: props.ownerKey ?? null,
        viewer: props.viewer ?? null,
        searchOwners: props.searchOwners ?? searchOwners,
        searchControls: props.searchControls ?? searchControls,
        searchSystems: props.searchSystems,
        searchAssets: props.searchAssets,
      },
    });
  }
  if (!seen) return null;
  return <RiskDetailSheet context={seen.context} onChanged={props.onChanged ?? tableChanged} onClose={() => {}} onNavigate={() => {}} order={merged.map((entry) => entry.documentId)} riskId={riskId} />;
}

/** Renders a sheet and waits for its card, which the on-open read fills. */
async function openSheetOf(ui: ReactElement) {
  const view = render(ui);
  const card = await waitFor(() => {
    const element = document.querySelector<HTMLElement>('[data-risk-sheet] [data-risk-card]');
    expect(element).not.toBeNull();
    return element!;
  });
  const sheet = card.closest<HTMLElement>('[role="dialog"]')!;
  return { ...view, card, sheet };
}

/** A new served read for the open sheet, as a page refresh hands it; the sheet reads its risk again. */
async function rerenderSheet(rerender: (ui: ReactElement) => void, ui: ReactElement) {
  rerender(ui);
  await act(async () => {});
}

async function openSheet(props: SheetProps & { wrap?: (node: ReactNode) => ReactNode } = {}) {
  const { wrap, ...rest } = props;
  const sheet = <SheetOf {...rest} />;
  return openSheetOf(<>{wrap ? wrap(sheet) : sheet}</>);
}

beforeEach(() => {
  vi.clearAllMocks();
  searchOwners.mockResolvedValue({ ok: true, data: [analyst] });
});
afterEach(() => {
  vi.useRealTimers();
  window.sessionStorage.clear();
});

describe('the Risk form and mitigation controls on the sheet (moved from the Overview, 18-17 W-4)', () => {
  it('offers the Risk Type’s applicable controls first in a searchable Control picker, never a native select (D-28, D-31)', async () => {
    await openSheet(editorProps);
    const region = screen.getByRole('region', { name: 'Mitigation controls for RSK-0042' });
    expect(within(region).queryByText('Reusable control')).not.toBeInTheDocument();
    expect(region.querySelector('select[name="control"]')).toBeNull();

    await userEvent.click(within(region).getByRole('button', { name: 'Add mitigation control' }));
    const pickers = within(region).getAllByRole('combobox', { name: 'Control' });
    const created = pickers.at(-1)!;
    // UI-SPEC §13.1: the new form opens with focus in its Control input.
    await waitFor(() => expect(created).toHaveFocus());
    expect(created).toHaveAccessibleDescription('Search by control number, name or framework. Controls that apply to the Risk Type come first.');

    fireEvent.click(created);
    const group = screen.getByRole('group', { name: 'Applicable to Internet Exposure' });
    expect(within(group).getAllByRole('option').map((option) => option.getAttribute('aria-label'))).toEqual([
      'AC-1 · Access control',
      'APP-11 · Security of personal information',
    ]);
  });

  it('hands the page’s control search to each Control picker', async () => {
    const search = vi.fn(async () => ({ ok: true as const, data: [{ documentId: 'control-9', name: '5.1 · ISO/IEC 27001' }] }));
    await openSheet({ ...editorProps, searchControls: search });
    vi.useFakeTimers();
    const region = screen.getByRole('region', { name: 'Mitigation controls for RSK-0042' });
    fireEvent.change(within(region).getByRole('combobox', { name: 'Control' }), { target: { value: '5.1' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    expect(search).toHaveBeenCalledWith({ search: '5.1' });
    expect(screen.getByRole('option', { name: '5.1 · ISO/IEC 27001' })).toBeInTheDocument();
  });

  it('hands the page’s owner search to every Control owner picker, never a list of names already on the Risk', async () => {
    searchOwners.mockResolvedValue({ ok: true, data: [zoe] });
    await openSheet(editorProps);
    const region = screen.getByRole('region', { name: 'Mitigation controls for RSK-0042' });
    const owner = within(region).getByRole('combobox', { name: 'Control owner' });
    expect(owner.tagName).toBe('INPUT');
    await searchAfterPause(owner, 'Zo');
    expect(screen.getByRole('option', { name: 'Zoe Owner' })).toBeInTheDocument();
    expect(searchOwners).toHaveBeenCalledWith({ search: 'Zo' });
  });

  it('returns focus to Add mitigation control even when the next frame runs before the form closes', async () => {
    // A frame-timed focus found no button when the closing render committed after the frame, and focus fell to the dialog.
    const frame = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => { callback(0); return 0; });
    onTestFinished(() => frame.mockRestore());
    const created: ControlImplementation = { ...implementation, documentId: 'implementation-2', control: 'control-2', controlSummary: applicableApp11 };
    actionMocks.createControlImplementationAction.mockResolvedValue({ ok: true, data: created });
    await openSheet(editorProps);
    serveSheet({ implementations: [implementation, created] });
    const region = screen.getByRole('region', { name: 'Mitigation controls for RSK-0042' });

    await userEvent.click(within(region).getByRole('button', { name: 'Add mitigation control' }));
    fireEvent.click(within(region).getAllByRole('combobox', { name: 'Control' }).at(-1)!);
    fireEvent.click(screen.getByRole('option', { name: 'APP-11 · Security of personal information' }));
    await userEvent.click(within(region).getByRole('button', { name: 'Add mitigation control' }));

    await waitFor(() => expect(within(region).getAllByRole('button', { name: 'Save mitigation control' })).toHaveLength(2));
    await waitFor(() => expect(within(region).getByRole('button', { name: 'Add mitigation control' })).toHaveFocus());
  });

  it('confirms an added mitigation control on its form and returns focus to that Risk’s Add mitigation control', async () => {
    const savedAt = new Date('2026-09-28T01:00:05.000Z');
    const created: ControlImplementation = { ...implementation, documentId: 'implementation-2', control: 'control-2', controlSummary: applicableApp11 };
    actionMocks.createControlImplementationAction.mockResolvedValue({ ok: true, data: created });
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(savedAt);
    await openSheet({ ...editorProps, wrap: (node) => <TimeZoneProvider zone="Australia/Sydney">{node}</TimeZoneProvider> });
    // The sheet reads its risk again after the create, which then serves the new control too.
    serveSheet({ implementations: [implementation, created] });
    const region = screen.getByRole('region', { name: 'Mitigation controls for RSK-0042' });

    await userEvent.click(within(region).getByRole('button', { name: 'Add mitigation control' }));
    fireEvent.click(within(region).getAllByRole('combobox', { name: 'Control' }).at(-1)!);
    fireEvent.click(screen.getByRole('option', { name: 'APP-11 · Security of personal information' }));
    await userEvent.click(within(region).getByRole('button', { name: 'Add mitigation control' }));

    // The create form gives way to the new control's own edit form before focus is checked: the create form's
    // submit button shares the add control's name.
    await waitFor(() => expect(within(region).getAllByRole('button', { name: 'Save mitigation control' })).toHaveLength(2));
    await waitFor(() => expect(within(region).getByRole('button', { name: 'Add mitigation control' })).toHaveFocus());
    const createdForm = within(region).getByText('Selected control: APP-11 · Security of personal information').closest('form')!;
    expect(within(createdForm).getByRole('button', { name: 'Save mitigation control' })).toBeInTheDocument();
    await waitFor(() => expect(within(createdForm).getByRole('status')).toHaveTextContent(/^Mitigation control added at 11:00 am$/));
    const existingForm = within(region).getByText('Selected control: AC-1 · Access control').closest('form')!;
    expect(within(existingForm).getByRole('status')).toBeEmptyDOMElement();
  });

  /* The risk form's halves of analyst-assessment-route.test.tsx's optional reads (WR-206; D-30), as the Risks route feeds its sheet. */
  it('names the saved system from the served Risk list’s labels when the request serves no selections', async () => {
    await openSheet({ ...editorProps, requestSystems: [], requestAssets: [], relationLabels: { 'system-1': 'Customer portal' } });
    expect(screen.getByText('Selected system: Customer portal')).toBeInTheDocument();
  });

  it('names a saved system it holds no label for Name not available, never by id', async () => {
    await openSheet({ ...editorProps, requestSystems: [], requestAssets: [], relationLabels: {} });
    expect(screen.getByText('Selected system: Name not available')).toBeInTheDocument();
    expect(screen.queryByText(/system-1/)).not.toBeInTheDocument();
  });
});

describe('a released Risk on the sheet (moved from the Overview, 18-17 W-4)', () => {
  it('shows a released Risk through the shared read-only component with h3 groups (D-34, UI-SPEC §15.2)', async () => {
    // No control library is loaded: the label comes from the served control summary (D-36).
    await openSheet({ ...editorProps, assessment: releasedAssessment, riskListItems: [riskListItem] });

    for (const group of ['Ratings', 'Ownership and treatment', 'Mitigation control implementations']) {
      expect(screen.getByRole('heading', { level: 3, name: group })).toBeInTheDocument();
    }
    expect(screen.queryByRole('heading', { level: 4 })).not.toBeInTheDocument();
    expect(definitionValue('Information system impacted')).toHaveTextContent(/^Customer portal$/);
    expect(definitionValue('Risk owner')).toHaveTextContent(/^Bob Doe$/);
    expect(definitionValue('Treatment status').querySelector('[data-slot="badge"]')).toHaveTextContent('In progress');
    expect(definitionValue('Target date')).toHaveTextContent(/^30 October 2026$/);
    expect(definitionValue('Control')).toHaveTextContent(/^AC-1 · Access control$/);
    expect(screen.queryByText('Reusable control')).not.toBeInTheDocument();
    for (const internalId of ['control-1', 'system-1', 'asset-1', 'bob-id']) {
      expect(document.body.textContent).not.toContain(internalId);
    }
  });

  it('names a released Risk’s owners, system and asset from the loaded labels when no list item is served', async () => {
    await openSheet({ ...editorProps, assessment: releasedAssessment });

    expect(definitionValue('Information system impacted')).toHaveTextContent(/^Customer portal$/);
    expect(definitionValue('Information asset impacted')).toHaveTextContent(/^Customer data$/);
    expect(definitionValue('Risk owner')).toHaveTextContent(/^Bob Doe$/);
    expect(definitionValue('Treatment owner')).toHaveTextContent(/^Bob Doe$/);
    expect(definitionValue('Control')).toHaveTextContent(/^AC-1 · Access control$/);
    expect(document.body.textContent).not.toContain('bob-id');
  });
});

describe('each save on the sheet compares with the latest saved values (CR-201; moved from the Overview, 18-17 W-4)', () => {
  /** The Risk update as Strapi serves it: the Risk summary, not the whole Risk (riskSchema). */
  const servedRiskSummary = { documentId: 'risk-1', riskNumber: 'RSK-0042', riskStatement: risk.riskStatement, inherentRating: risk.inherentRating, residualRating: risk.residualRating };
  const refreshFailed = { ok: false, formError: 'The assessment service is unavailable. Please try again later.' };

  beforeEach(() => {
    vi.clearAllMocks();
    searchOwners.mockResolvedValue({ ok: true, data: [analyst] });
    actionMocks.refreshAnalystAssessmentAction.mockResolvedValue({ ok: true, data: { ...assessment, risks: [risk] } });
  });

  it('sends a mitigation control status set back to its page-load value (Planned, Implemented, Planned)', async () => {
    let stored: ControlImplementation = { ...implementation, controlStatus: 'Planned' };
    actionMocks.updateControlImplementationAction.mockImplementation(async ({ values }: { values: Partial<ControlImplementation> }) => {
      stored = { ...stored, ...values };
      return { ok: true, data: stored };
    });
    await openSheetOf(<SheetOf {...editorProps} controlImplementations={{ 'risk-1': [stored] }} />);
    const region = screen.getByRole('region', { name: 'Mitigation controls for RSK-0042' });
    const save = within(region).getByRole('button', { name: 'Save mitigation control' });
    const form = save.closest('form')!;

    await userEvent.selectOptions(within(form).getByLabelText('Control status'), 'Implemented');
    await userEvent.click(save);
    await waitFor(() => expect(within(form).getByRole('status')).toHaveTextContent(/^Mitigation control saved at/));
    expect(actionMocks.updateControlImplementationAction).toHaveBeenLastCalledWith({ assessmentId: 'assessment/id', implementationId: 'implementation-1', values: { controlStatus: 'Implemented' } });

    await userEvent.selectOptions(within(form).getByLabelText('Control status'), 'Planned');
    await userEvent.click(save);
    await waitFor(() => expect(actionMocks.updateControlImplementationAction).toHaveBeenCalledTimes(2));
    expect(actionMocks.updateControlImplementationAction).toHaveBeenLastCalledWith({ assessmentId: 'assessment/id', implementationId: 'implementation-1', values: { controlStatus: 'Planned' } });
    await waitFor(() => expect(within(form).getByRole('status')).toHaveTextContent(/^Mitigation control saved at/));
    expect(stored.controlStatus).toBe('Planned');

    // The unchanged-save rule still holds, against the value just saved.
    await userEvent.click(save);
    await waitFor(() => expect(within(form).getByRole('status')).toHaveTextContent(/^No changes to save\.$/));
    expect(actionMocks.updateControlImplementationAction).toHaveBeenCalledTimes(2);
  });

  it('sends a Risk field set back to its page-load value when the refresh after the first save fails', async () => {
    actionMocks.updateRiskAction.mockResolvedValue({ ok: true, data: servedRiskSummary });
    actionMocks.refreshAnalystAssessmentAction.mockResolvedValue(refreshFailed);
    await openSheetOf(<SheetOf {...editorProps} />);
    const card = document.getElementById('risk-risk-1')!;
    const comments = within(card).getByLabelText('Comments');
    const save = within(card).getByRole('button', { name: 'Save risk' });

    await userEvent.type(comments, ' Again.');
    await userEvent.click(save);
    await waitFor(() => expect(actionMocks.updateRiskAction).toHaveBeenCalledTimes(1));
    expect(actionMocks.updateRiskAction).toHaveBeenLastCalledWith({ assessmentId: 'assessment/id', riskId: 'risk-1', values: { comments: 'Reviewed with the owner. Again.' }, bases: { comments: 'Reviewed with the owner.' } });
    await waitFor(() => expect(tableChanged).toHaveBeenCalled());

    await userEvent.clear(comments);
    await userEvent.type(comments, 'Reviewed with the owner.');
    await userEvent.click(save);
    await waitFor(() => expect(actionMocks.updateRiskAction).toHaveBeenCalledTimes(2));
    expect(actionMocks.updateRiskAction).toHaveBeenLastCalledWith({ assessmentId: 'assessment/id', riskId: 'risk-1', values: { comments: 'Reviewed with the owner.' }, bases: { comments: 'Reviewed with the owner. Again.' } });
  });

});

describe('the review state on the sheet after a save or a decision (WR-302; moved from the Overview, 18-17 W-4)', () => {
  const refreshFailed = { ok: false, formError: 'The assessment service is unavailable. Please try again later.' };
  const facts = (...fields: string[]) => fields.map((field) => ({ field, state: 'proposed' as const, by: null, at: null, sources: [] }));
  const suggested = {
    key: 'UATA-001', control: { documentId: 'control-9', controlNumber: 'UATA-001', name: 'File integrity verification', description: null },
    rationale: 'Applicable to Internet Exposure risks.', state: 'proposed' as const, by: null, at: null, implementation: null,
  };
  const proposedRisk = {
    ...risk,
    aiProvenance: { runId: 'run-1', proposalKey: 'proposal-risk-1', uncitedClaims: [], suggestions: [suggested], adjustments: [], outstanding: 2, fields: facts('issueStatement', 'treatmentPlan') },
  };
  // Save assessment answers with the assessment details only (assessmentDetailSchema), never the analyst's AI facts.
  const { actor: _actor, risks: _risks, ownerLabels: _owners, releaseReadiness: _readiness, generation: _generation, aiProvenance: _facts, ...servedDetails } = assessment;
  const notRefreshed = ['Assessment not refreshed', expect.objectContaining({
    description: 'We couldn’t load this assessment’s latest review state and release readiness, so the page may be out of date. Try again.',
    duration: Infinity,
    action: expect.objectContaining({ label: 'Try again' }),
  })] as const;
  let warning: MockInstance<typeof toast.warning>;
  let success: MockInstance<typeof toast.success>;

  beforeEach(() => {
    vi.clearAllMocks();
    decisionMock.mockReset();
    actionMocks.refreshAnalystAssessmentAction.mockResolvedValue(refreshFailed);
    warning = vi.spyOn(toast, 'warning').mockImplementation(() => 'refresh-failed');
    success = vi.spyOn(toast, 'success').mockImplementation(() => 'decided');
  });
  afterEach(() => {
    warning.mockRestore();
    success.mockRestore();
  });

  it('marks a saved AI-proposed Risk field Edited, with no Confirm, and the table reads its rows again', async () => {
    actionMocks.updateRiskAction.mockResolvedValueOnce({ ok: true, data: { documentId: 'risk-1', riskNumber: 'RSK-0042', riskStatement: risk.riskStatement, inherentRating: risk.inherentRating, residualRating: risk.residualRating } });
    await openSheetOf(<SheetOf {...editorProps} controlImplementations={{}} risks={[proposedRisk]} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Advice to the risk owner' }), { target: { value: 'Rotate the signing keys every quarter.' } });
    expect(screen.getByRole('textbox', { name: 'Advice to the risk owner' })).toHaveAccessibleDescription('Edited, not saved For treating, what to do. For accepting, why the risk can be retained. The risk owner sees this with your recommendation.');
    await userEvent.click(screen.getByRole('button', { name: 'Save risk' }));
    await waitFor(() => expect(tableChanged).toHaveBeenCalled());
    await act(async () => {});

    expect(screen.getByRole('textbox', { name: 'Advice to the risk owner' })).toHaveAccessibleDescription('Edited For treating, what to do. For accepting, why the risk can be retained. The risk owner sees this with your recommendation.');
    expect(screen.queryByRole('button', { name: 'Confirm Advice to the risk owner' })).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'AI review for RSK-0042' })).toHaveTextContent('1 AI-proposed field to review');
    expect(screen.getByRole('button', { name: 'Confirm remaining (1) on RSK-0042' })).toBeInTheDocument();
    // 18-17 (W-4; TE-11): the sheet answers by having the table read its rows again; the Overview’s `Assessment not refreshed` is the editor’s, still proved there for the details.
    expect(tableChanged).toHaveBeenCalledWith(expect.objectContaining({ documentId: 'risk-1' }));
  });

  it('keeps a confirmed field Confirmed, with no Confirm, once the decision is recorded and the read after it fails', async () => {
    decisionMock.mockResolvedValueOnce({ ok: true, data: { applied: 1, unchanged: 0 } });
    await openSheetOf(<SheetOf {...editorProps} controlImplementations={{}} risks={[proposedRisk]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Issue statement' }));
    await waitFor(() => expect(success).toHaveBeenCalledWith('Issue statement confirmed on RSK-0042.', expect.anything()));
    await act(async () => {});

    expect(tableChanged).toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: 'Issue statement' })).toHaveAccessibleDescription('Confirmed');
    expect(screen.queryByRole('button', { name: 'Confirm Issue statement' })).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'AI review for RSK-0042' })).toHaveTextContent('1 AI-proposed field to review');
    // 18-17 (W-4): the sheet answers by having the table read its rows again; the Overview’s `Assessment not refreshed` is the editor’s, still proved there for the details.
  });

  it('keeps a dismissed suggestion dismissed once the dismissal is recorded and the read after it fails', async () => {
    decisionMock.mockResolvedValueOnce({ ok: true, data: { applied: 1, unchanged: 0 } });
    await openSheetOf(<SheetOf {...editorProps} controlImplementations={{}} risks={[proposedRisk]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss suggestion: UATA-001 · File integrity verification' }));
    await waitFor(() => expect(success).toHaveBeenCalledWith('Suggestion dismissed: UATA-001 · File integrity verification.', expect.anything()));
    await act(async () => {});

    expect(screen.queryByRole('button', { name: 'Add as planned control: UATA-001 · File integrity verification' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show dismissed suggestions (1)' })).toBeInTheDocument();
    // 18-17 (W-4): the sheet answers by having the table read its rows again; the Overview’s `Assessment not refreshed` is the editor’s, still proved there for the details.
  });

});

describe('the AI review UI on the sheet (WR-404; moved from the Overview, 18-17 W-4)', () => {
  const fact = (field: string, state: 'proposed' | 'accepted' | 'edited' = 'proposed', sources: { key: string; kind: 'answer' | 'system'; label: string; section: string | null; classification: string | null }[] = []) => ({ field, state, by: null, at: null, sources });
  const answerSource = { key: 'answer.payment-files', kind: 'answer' as const, label: 'Are payment files signed before upload?', section: 'Payment processing', classification: null };
  const suggestedControl = {
    key: 'UATA-001', control: { documentId: 'control-9', controlNumber: 'UATA-001', name: 'File integrity verification', description: null },
    rationale: 'Applicable to Internet Exposure risks.', state: 'proposed' as const, by: null, at: null, implementation: null,
  };
  const reviewedRisk = {
    ...risk,
    aiProvenance: {
      runId: 'run-1', proposalKey: 'proposal-risk-1', uncitedClaims: ['Recovery time objectives are not documented.'], suggestions: [suggestedControl], adjustments: [], outstanding: 2,
      fields: [fact('issueStatement'), fact('riskStatement', 'proposed', [answerSource]), fact('riskCause', 'accepted')],
    },
  };
  const detailFacts = { runId: 'run-1', adjustments: [], outstanding: 2, fields: [fact('summary', 'proposed', [answerSource]), fact('overallRating'), fact('recommendationsSummary', 'accepted')] };

  beforeEach(() => {
    vi.clearAllMocks();
    decisionMock.mockReset();
  });

  /*
   * WR-305, walk D5 (12-UI-SPEC §3.3): the badge's name is extended by visually hidden text after its label, not by an
   * `aria-label` on a generic span, which assistive technology ignores; and one field is one field.
   */
  it('extends the Risk card’s AI proposed badge with its count in visually hidden text, in the singular for one field', async () => {
    const oneProposed = { ...risk, documentId: 'risk-2', riskNumber: 'RSK-0043', aiProvenance: { ...reviewedRisk.aiProvenance, proposalKey: 'proposal-risk-2', suggestions: [], outstanding: 1, fields: [fact('issueStatement'), fact('riskCause', 'edited')] } };
    actionMocks.refreshAnalystAssessmentAction.mockResolvedValue({ ok: false, formError: 'The assessment service is unavailable. Please try again later.' });
    decisionMock.mockResolvedValueOnce({ ok: true, data: { applied: 1, unchanged: 0 } });
    const warning = vi.spyOn(toast, 'warning').mockImplementation(() => 'refresh-failed');
    const success = vi.spyOn(toast, 'success').mockImplementation(() => 'decided');
    try {
      const badgeCount = (riskId: string) => {
        const header = document.getElementById(`risk-${riskId}`)!.querySelector<HTMLElement>('[data-slot="card-header"]')!;
        const badge = within(header).getByText('AI proposed');
        expect(badge).toHaveAttribute('data-slot', 'badge');
        const group = badge.parentElement!;
        expect(group).not.toHaveAttribute('aria-label');
        expect(within(group).getByText(/^: \d+ fields? to review$/)).toHaveClass('sr-only');
        return group.textContent;
      };
      // One risk per sheet: RSK-0043's, then RSK-0042's.
      const other = await openSheetOf(<SheetOf {...editorProps} controlImplementations={{}} riskId="risk-2" risks={[reviewedRisk, oneProposed]} />);
      expect(badgeCount('risk-2')).toBe('AI proposed: 1 field to review');
      other.unmount();
      await openSheetOf(<SheetOf {...editorProps} controlImplementations={{}} risks={[reviewedRisk, oneProposed]} />);
      expect(badgeCount('risk-1')).toBe('AI proposed: 2 fields to review');

      // A recorded Confirm counts at once, and stays counted while the table reads its rows again (WR-302).
      fireEvent.click(within(document.getElementById('risk-risk-1')!).getByRole('button', { name: 'Confirm Issue statement' }));
      await waitFor(() => expect(success).toHaveBeenCalled());
      await act(async () => {});
      expect(badgeCount('risk-1')).toBe('AI proposed: 1 field to review');
    } finally {
      warning.mockRestore();
      success.mockRestore();
    }
  });

});

describe('risk curation and AI proposals on the sheet (16-14; moved from the Overview, 18-17 W-4)', () => {
  const allowed = { allowed: true, reason: null } as const;
  const withdrawalFacts = { at: '2026-10-14T01:00:00.000Z', by: analyst, reason: 'Duplicate of RSK-0042' };
  const secondRisk = { ...risk, documentId: 'risk-2', riskNumber: 'RSK-0043', riskStatement: 'Payment files may be altered.' };
  const withdrawnRisk = { ...risk, documentId: 'risk-3', riskNumber: 'RSK-0044', riskStatement: 'An old duplicate of the portal risk.', withdrawal: withdrawalFacts };
  const proposalsRead = (overrides: Partial<RiskAiProposals> = {}): RiskAiProposals => ({
    assessmentId: 'assessment/id',
    editable: true,
    openCount: 0,
    openByRisk: [],
    lastAskedAt: null,
    actions: { suggest: allowed, rewrite: allowed, decide: allowed },
    runs: [],
    items: [],
    jobs: [],
    ...overrides,
  });
  const curatedEditor = (extra: Partial<SheetProps> = {}) => (
    <SheetOf {...editorProps} controlImplementations={{}} ownerKey="owner-a" proposals={proposalsRead()} risks={[risk, secondRisk, withdrawnRisk]} {...extra} />
  );
  const rewriteJob = (riskId: string, status: RiskProposalJob['status'], jobId = 'job-1'): RiskProposalJob => ({
    jobId, operation: 'risk-rewrite', assessmentId: 'assessment/id', riskId, status, attempt: 1, queuedAt: '2026-10-15T01:00:00.000Z',
    startedAt: null, completedAt: null, runId: null, failureCode: null, failureMessage: null, initiatedBy: analyst, initiatedByViewer: true, canRetry: false,
  });
  const noChangeRun: RiskAiRunFacts = {
    runId: 'run-w', operation: 'risk-rewrite', initiatedBy: analyst, startedAt: '2026-10-15T01:00:00.000Z', completedAt: '2026-10-15T01:01:00.000Z',
    providerName: null, providerVersion: null, instruction: null, focus: null, riskId: 'risk-1', outcome: 'no-change', counts: { items: 0, open: 0 }, adjustments: [],
  };
  const card = (riskId: string) => document.getElementById(`risk-${riskId}`)!;

  /*
   * A card's AI rewrite section and the Risk history sheet are code-split (D-48), and a first load transforms the module:
   * under a full parallel suite that alone can outlast a find query's timeout. Loading them once here leaves each test
   * waiting only on the editor.
   */
  beforeAll(async () => {
    await Promise.all([import('@/features/risk-curation/risk-rewrite'), import('@/features/risk-curation/risk-history-sheet')]);
  });

  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState(null, '', '/app/review/assessments/assessment%2Fid');
    actionMocks.refreshAnalystAssessmentAction.mockResolvedValue({ ok: true, data: { ...assessment, risks: [risk, secondRisk, withdrawnRisk] } });
  });
  afterEach(() => {
    window.history.replaceState(null, '', '/');
    window.sessionStorage.clear();
  });

  it('offers no Confirm for a residual change that would leave a High rating under an AI-confirmed Accept (FE4-07)', async () => {
    const accepted = {
      ...risk,
      treatmentAction: 'Accept',
      aiProvenance: { runId: 'run-1', proposalKey: 'proposal-1', uncitedClaims: [], suggestions: [], adjustments: [], outstanding: 0, fields: [{ field: 'treatmentAction', state: 'accepted' as const, by: analyst, at: '2026-10-14T01:00:00.000Z', sources: null }] },
    } as AnalystRisk;
    const raised = {
      runId: 'run-w', itemKey: 'u-residual-rating', kind: 'change' as const, state: 'open' as const, stale: false, riskId: 'risk-1', unitKey: 'u-residual-rating',
      fields: ['residualLikelihood', 'highestResidualConsequence', 'residualRating'],
      current: { residualLikelihood: 'Possible', highestResidualConsequence: 'Moderate', residualRating: 'Moderate' },
      proposed: { residualLikelihood: 'Likely', highestResidualConsequence: 'Major', residualRating: 'High' },
      similarTo: null, aiAccept: false, acceptBlocked: null, sources: [], uncited: [], suggestedControls: [], decision: null, addedRisk: null, canUndo: false,
    };
    await openSheetOf(curatedEditor({ risks: [accepted, secondRisk], proposals: proposalsRead({ openCount: 1, openByRisk: [{ riskId: 'risk-1', count: 1 }], runs: [{ ...noChangeRun, outcome: 'items' as const, counts: { items: 1, open: 1 } }], items: [raised] }) }));
    expect(await within(card('risk-1')).findAllByRole('button', { name: 'Reject: Residual rating on RSK-0042' })).not.toHaveLength(0);
    expect(within(card('risk-1')).queryAllByRole('button', { name: 'Confirm: Residual rating on RSK-0042' })).toHaveLength(0);
  });

  it('ids each Risk card by its documentId and links to it encoded, as the hash landing decodes it (FE3-12)', async () => {
    const slashed = { ...risk, documentId: 'risk/1' } as AnalystRisk;
    const first = await openSheetOf(curatedEditor({ risks: [slashed, secondRisk, withdrawnRisk], proposals: proposalsRead({ openCount: 1, openByRisk: [{ riskId: 'risk/1', count: 1 }] }) }));
    const slashedCard = document.getElementById('risk-risk/1');
    expect(slashedCard).toHaveAttribute('data-risk-card');
    expect(within(slashedCard!).getByRole('link', { name: '1 AI change to review' })).toHaveAttribute('href', '#risk-risk%2F1-rewrite');
    first.unmount();
    await openSheetOf(curatedEditor({ riskId: 'risk-3', risks: [slashed, secondRisk, withdrawnRisk] }));
    expect(document.getElementById('risk-risk-3')).toHaveAttribute('data-withdrawn');
  });

  it('offers no Rewrite this risk while that Risk’s rewrite is queued or running (FE4-04)', async () => {
    curationActions.readRiskProposalJobAction.mockReturnValue(new Promise(() => undefined));
    const jobs = proposalsRead({ jobs: [rewriteJob('risk-1', 'queued'), rewriteJob('risk-2', 'running', 'job-2')] });
    const first = await openSheetOf(curatedEditor({ proposals: jobs }));
    expect(await within(card('risk-1')).findByText('The AI is rewriting RSK-0042')).toBeInTheDocument();
    expect(within(card('risk-1')).queryByRole('button', { name: 'Rewrite this risk: RSK-0042' })).not.toBeInTheDocument();
    first.unmount();
    await openSheetOf(curatedEditor({ proposals: jobs, riskId: 'risk-2' }));
    expect(await within(card('risk-2')).findByText('The AI is rewriting RSK-0043')).toBeInTheDocument();
    expect(within(card('risk-2')).queryByRole('button', { name: 'Rewrite this risk: RSK-0043' })).not.toBeInTheDocument();
  });

  it('offers Rewrite this risk again once that Risk’s rewrite failed (FE4-04)', async () => {
    const failed = proposalsRead({ jobs: [{ ...rewriteJob('risk-1', 'failed'), failureCode: 'PROVIDER_ERROR' }] });
    const first = await openSheetOf(curatedEditor({ proposals: failed }));
    expect(await within(card('risk-1')).findByRole('button', { name: 'Rewrite this risk: RSK-0042' })).toBeInTheDocument();
    first.unmount();
    await openSheetOf(curatedEditor({ proposals: failed, riskId: 'risk-2' }));
    expect(await within(card('risk-2')).findByRole('button', { name: 'Rewrite this risk: RSK-0043' })).toBeInTheDocument();
  });

  it('stops following a started rewrite once it completes, and offers Rewrite this risk again (FE4-05)', async () => {
    const started = rewriteJob('risk-1', 'queued', 'job-w');
    curationActions.startRiskRewriteAction.mockResolvedValue({ ok: true, data: started });
    curationActions.readRiskProposalJobAction.mockResolvedValue({ ok: true, data: { ...started, status: 'completed', runId: 'run-w' } });
    const { rerender } = await openSheetOf(curatedEditor());
    fireEvent.click(within(card('risk-1')).getByRole('button', { name: 'Rewrite this risk: RSK-0042' }));
    const dialog = await screen.findByRole('dialog', { name: 'Rewrite RSK-0042' });
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Rewrite risk' }));
    expect(await within(card('risk-1')).findByText('The AI is rewriting RSK-0042')).toBeInTheDocument();
    await waitFor(() => expect(curationActions.readRiskProposalJobAction).toHaveBeenCalledTimes(1), { timeout: 5_000 });

    // The page's next read: the job is done and serves no job for the Risk.
    await rerenderSheet(rerender, curatedEditor({ proposals: proposalsRead({ runs: [{ ...noChangeRun, outcome: 'items' as const }] }) }));
    expect(await within(card('risk-1')).findByRole('button', { name: 'Rewrite this risk: RSK-0042' })).toBeInTheDocument();
    expect(within(card('risk-1')).queryByText('The AI is rewriting RSK-0042')).not.toBeInTheDocument();
    expect(curationActions.readRiskProposalJobAction).toHaveBeenCalledTimes(1);
  });

  for (const width of ['wide', 'phone'] as const) {
    it(`moves focus to the started rewrite’s status line once the AI is asked, ${width} (FE4-03)`, async () => {
      if (width === 'phone') {
        vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(max-width: 767px)', media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
        installTestResizeObserver();
      }
      try {
        const started = rewriteJob('risk-1', 'queued', 'job-w');
        curationActions.startRiskRewriteAction.mockResolvedValue({ ok: true, data: started });
        curationActions.readRiskProposalJobAction.mockReturnValue(new Promise(() => undefined));
        await openSheetOf(curatedEditor());
        fireEvent.click(within(card('risk-1')).getByRole('button', { name: 'Rewrite this risk: RSK-0042' }));
        const dialog = await screen.findByRole('dialog', { name: 'Rewrite RSK-0042' });
        fireEvent.click(await within(dialog).findByRole('button', { name: 'Rewrite risk' }));
        const status = await within(card('risk-1')).findByText('The AI is rewriting RSK-0042');
        await waitFor(() => expect(status).toHaveFocus());
      } finally {
        vi.unstubAllGlobals();
        /* 17.1-14: the file-level stub stays, since every Risk form now renders a Radix radio group (the recommendation). */
        vi.stubGlobal('ResizeObserver', TestResizeObserver);
      }
    });
  }

  it('keeps a served rewrite’s no-change outcome after the page reads it again (FE4-05)', async () => {
    const running = { ...rewriteJob('risk-1', 'running', 'job-w'), initiatedBy: { documentId: 'ada-id', displayName: 'Ada Analyst' }, initiatedByViewer: false };
    curationActions.readRiskProposalJobAction.mockResolvedValue({ ok: true, data: { ...running, status: 'completed', runId: 'run-w' } });
    const { rerender } = await openSheetOf(curatedEditor({ proposals: proposalsRead({ jobs: [running] }) }));
    expect(await within(card('risk-1')).findByText('The AI is rewriting RSK-0042')).toBeInTheDocument();
    await waitFor(() => expect(curationActions.readRiskProposalJobAction).toHaveBeenCalledTimes(1), { timeout: 5_000 });

    await rerenderSheet(rerender, curatedEditor({ proposals: proposalsRead({ runs: [noChangeRun] }) }));
    expect(await within(card('risk-1')).findByText('The AI proposed no changes to RSK-0042.')).toBeInTheDocument();
  });

  /* The table's Show counts and lists after a withdrawal are the table's (risk-table-views.test.tsx, Show, withdrawn rows). */
  it('withdraws a Risk from its card: it moves to Withdrawn, the counts follow and the toast offers Undo', async () => {
    curationActions.withdrawRisksAction.mockResolvedValue({ ok: true, data: { applied: ['risk-2'], unchanged: [] } });
    const nowWithdrawn = { ...secondRisk, withdrawal: { at: '2026-10-15T01:00:00.000Z', by: analyst, reason: 'Out of scope' } };
    actionMocks.refreshAnalystAssessmentAction.mockResolvedValue({ ok: true, data: { ...assessment, risks: [risk, nowWithdrawn, withdrawnRisk] } });
    const success = vi.spyOn(toast, 'success').mockImplementation(() => 'withdrawn');
    try {
      const { rerender } = await openSheetOf(curatedEditor({ riskId: 'risk-2' }));
      await userEvent.click(within(card('risk-2')).getByRole('button', { name: 'Withdraw risk RSK-0043' }));
      await userEvent.type(within(card('risk-2')).getByRole('textbox', { name: 'Reason for withdrawing' }), 'Out of scope');
      await userEvent.click(within(card('risk-2')).getByRole('button', { name: 'Withdraw risk' }));

      await waitFor(() => expect(curationActions.withdrawRisksAction).toHaveBeenCalledWith({ assessmentId: 'assessment/id', riskIds: ['risk-2'], reason: 'Out of scope' }));
      // The table reads its rows again for the counts, and hands the sheet the risk as now withdrawn.
      await waitFor(() => expect(tableChanged).toHaveBeenCalled());
      await rerenderSheet(rerender, curatedEditor({ riskId: 'risk-2', risks: [risk, nowWithdrawn, withdrawnRisk] }));
      await waitFor(() => expect(card('risk-2')).toHaveAttribute('data-withdrawn'));
      await waitFor(() => expect(success).toHaveBeenCalledWith('RSK-0043 withdrawn.', expect.objectContaining({ action: expect.objectContaining({ label: 'Undo' }) })));
    } finally {
      success.mockRestore();
    }
  });

  it('returns focus to Withdraw risk when the form a refusal reopened is kept (FE3-03)', async () => {
    curationActions.withdrawRisksAction.mockResolvedValue({ ok: false, kind: 'blocked', status: 409, reason: 'ASSESSMENT_NOT_MUTABLE', message: 'This assessment can no longer be changed, so the risk wasn’t withdrawn. Refresh the page to see its current state.' });
    await openSheetOf(curatedEditor({ riskId: 'risk-2' }));
    await userEvent.click(within(card('risk-2')).getByRole('button', { name: 'Withdraw risk RSK-0043' }));
    await userEvent.type(within(card('risk-2')).getByRole('textbox', { name: 'Reason for withdrawing' }), 'Out of scope{Enter}');

    const reopened = await waitFor(() => within(card('risk-2')).getByRole('textbox', { name: 'Reason for withdrawing' }));
    await waitFor(() => expect(reopened).toHaveFocus());
    expect(within(card('risk-2')).getByRole('alert')).toHaveTextContent('This assessment can no longer be changed');
    await userEvent.keyboard('{Escape}');

    expect(within(card('risk-2')).queryByRole('textbox', { name: 'Reason for withdrawing' })).not.toBeInTheDocument();
    await waitFor(() => expect(within(card('risk-2')).getByRole('button', { name: 'Withdraw risk RSK-0043' })).toHaveFocus());
  });

  it('reads the Risks again when a mitigation control change is refused because the Risk was withdrawn meanwhile (FE3-05)', async () => {
    const formError = 'This risk has been withdrawn, so it can’t be changed. Reinstate it to change it.';
    actionMocks.updateRiskAction.mockResolvedValue({ ok: false, formError, reason: 'RISK_WITHDRAWN' });
    actionMocks.updateControlImplementationAction.mockResolvedValue({ ok: false, formError, reason: 'RISK_WITHDRAWN' });
    const elsewhere = { at: '2026-10-15T01:00:00.000Z', by: analyst, reason: 'Withdrawn in another tab' };
    actionMocks.refreshAnalystAssessmentAction.mockResolvedValue({ ok: true, data: { ...assessment, risks: [{ ...risk, withdrawal: elsewhere }, secondRisk, withdrawnRisk] } });
    await openSheetOf(curatedEditor({ controlImplementations: { 'risk-1': [implementation] } }));

    const evidence = within(card('risk-1')).getByRole('textbox', { name: 'Evidence' });
    fireEvent.change(evidence, { target: { value: 'Newer report' } });
    await userEvent.click(within(card('risk-1')).getByRole('button', { name: 'Save mitigation control' }));
    // The sheet reads its risk again and the table its rows (the Show counts are the table's: risk-table-views.test.tsx).
    await waitFor(() => expect(tableChanged).toHaveBeenCalled());
    await waitFor(() => expect(loadRiskSheetAction).toHaveBeenCalledTimes(2));
  });

  it('reads the Risks again when a Risk edit is refused because the Risk was withdrawn meanwhile (FE3-05)', async () => {
    const formError = 'This risk has been withdrawn, so it can’t be changed. Reinstate it to change it.';
    actionMocks.updateRiskAction.mockResolvedValue({ ok: false, formError, reason: 'RISK_WITHDRAWN' });
    const elsewhere = { at: '2026-10-15T01:00:00.000Z', by: analyst, reason: 'Withdrawn in another tab' };
    actionMocks.refreshAnalystAssessmentAction.mockResolvedValue({ ok: true, data: { ...assessment, risks: [risk, { ...secondRisk, withdrawal: elsewhere }, withdrawnRisk] } });
    await openSheetOf(curatedEditor({ riskId: 'risk-2' }));

    fireEvent.change(within(card('risk-2')).getByRole('textbox', { name: 'Risk statement' }), { target: { value: 'A stale edit' } });
    await userEvent.click(within(card('risk-2')).getByRole('button', { name: 'Save risk' }));
    // The sheet reads its risk again and the table its rows (the Show counts are the table's: risk-table-views.test.tsx).
    await waitFor(() => expect(tableChanged).toHaveBeenCalled());
    await waitFor(() => expect(loadRiskSheetAction).toHaveBeenCalledTimes(2));
  });

  /* The header's open AI proposals link stays on the Overview (assessment-editor.test.tsx, the same title's Overview half). */
  it('adds no form to the Risk card at rest (split from: links the header’s open AI proposals to the section and adds no form to Identified Risks at rest)', async () => {
    await openSheetOf(curatedEditor({ controlImplementations: { 'risk-1': [implementation] }, proposals: proposalsRead({ openCount: 2 }) }));

    // One form for the Risk and one per mitigation control, as before Phase 16: no withdraw, reinstate, reject or rewrite form.
    expect(card('risk-1').querySelectorAll('form')).toHaveLength(2);
  });

});

describe('the locked states on the sheet (16-14; moved from the Overview, 18-17 W-4)', () => {
  const allowed = { allowed: true, reason: null } as const;
  const proposalsRead: RiskAiProposals = {
    assessmentId: 'assessment/id', editable: true, openCount: 0, openByRisk: [], lastAskedAt: null,
    actions: { suggest: allowed, rewrite: allowed, decide: allowed }, runs: [], items: [], jobs: [],
  };
  const highRisk = { ...risk, residualRating: 'High' as const };
  const withdrawnCritical = { ...risk, documentId: 'risk-3', riskNumber: 'RSK-0044', residualRating: 'Critical' as const, withdrawal: { at: '2026-10-14T01:00:00.000Z', by: analyst, reason: 'Duplicate' } };
  const hintLine = 'The highest residual rating among the active risks is High. The overall rating is Moderate.';

  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState(null, '', '/app/review/assessments/assessment%2Fid');
    actionMocks.refreshAnalystAssessmentAction.mockResolvedValue({ ok: true, data: assessment });
  });
  afterEach(() => window.history.replaceState(null, '', '/'));

  /* Split (W-4): the AI section's released line stays on the Overview; Show and the withdrawn rows are the table's (risk-table-views.test.tsx). */
  it('offers no curation, AI or discard control once released, and keeps History and the withdrawn card', async () => {
    const released = { ...editorProps, assessment: releasedAssessment, controlImplementations: { 'risk-1': [implementation] }, proposals: { ...proposalsRead, editable: false }, riskListItems: [riskListItem], risks: [risk, withdrawnCritical] };
    const active = await openSheetOf(<SheetOf {...released} />);
    for (const name of [/^Withdraw risk/, /^Reinstate risk/, /^Rewrite this risk/, /^Confirm/, /^Reject/, /^Discard new risk/, /^Actions for/]) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
    expect(within(active.card).getByRole('button', { name: 'History of RSK-0042' })).toBeInTheDocument();
    active.unmount();

    await openSheetOf(<SheetOf {...released} riskId="risk-3" />);
    const withdrawnCard = document.getElementById('risk-risk-3')!;
    expect(within(withdrawnCard).getByText('Reason: “Duplicate”')).toBeInTheDocument();
    expect(within(withdrawnCard).getByRole('button', { name: 'History of RSK-0044' })).toBeInTheDocument();
    expect(within(withdrawnCard).queryByRole('button', { name: /^Reinstate risk/ })).not.toBeInTheDocument();
  });

});

describe('the analyst who takes part, on the sheet (17-17; §5.3; moved from the Overview, 18-17 W-4)', () => {
  const round = { number: 1, openedAt: '2026-11-07T01:00:00.000Z', openedBy: { documentId: 'alex-id', displayName: 'Alex Analyst' }, message: null, closedAt: null, closedBy: null, askedCount: 2, submittedCount: 0 };
  const open: AnalystAssessmentDetail = { ...assessment, stage: 'released-for-response', responseRounds: { current: round, latest: round, earlier: [], undecidedCount: 0 } };
  const mine = {
    round: { number: 1, openedAt: round.openedAt, closedAt: null },
    status: 'requested' as const,
    savedAt: null,
    submittedAt: null,
    nothingToAdd: false,
    carriedFromRound: null,
    draft: { schemaVersion: 1 as const, nothingToAdd: false, risks: [] },
    permittedRiskIds: ['risk-1'],
    people: [],
    assignedAnalystId: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    actionMocks.refreshAnalystAssessmentAction.mockResolvedValue({ ok: true, data: assessment });
  });

  /* Split (W-4): the analyst's own response panel after the round panel stays on the Overview (assessment-editor.test.tsx). */
  it('gives an analyst who takes part Your response on their risk', async () => {
    const taking: AnalystAssessmentDetail = { ...open, viewerParticipation: { parts: ['risk-owner'], ownRiskIds: ['risk-1'], namedOwner: true } };
    await openSheetOf(<SheetOf {...editorProps} assessment={taking} controlImplementations={{}} myResponse={mine} riskListItems={[riskListItem]} risks={[risk]} />);
    expect(await screen.findByRole('heading', { level: 4, name: 'Your response' })).toBeInTheDocument();
  });

  /* The card half of the Overview's 'gives an analyst who does not take part no response panel or area' (assessment-editor.test.tsx). */
  it('gives an analyst who does not take part no response area on the risk', async () => {
    await openSheetOf(<SheetOf {...editorProps} assessment={open} controlImplementations={{}} riskListItems={[riskListItem]} risks={[risk]} />);
    expect(screen.queryByRole('heading', { name: 'Your response' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Submit response' })).not.toBeInTheDocument();
  });

  it('names the people the analyst-participant’s draft names from MyResponse.people (amendment item 1)', async () => {
    const taking: AnalystAssessmentDetail = { ...open, viewerParticipation: { parts: ['risk-owner'], ownRiskIds: ['risk-1'], namedOwner: true } };
    const draft = { schemaVersion: 1 as const, nothingToAdd: false, risks: [{ riskId: 'risk-1', controls: [{ key: 'k1', status: 'Existing' as const, title: 'Quarterly access review', ownerId: 'sam-id', evidence: 'The review log.' }] }] };
    const named = { ...mine, status: 'draft' as const, savedAt: '2026-11-07T02:00:00.000Z', draft, people: [{ documentId: 'sam-id', displayName: 'Sam Lee' }] };
    await openSheetOf(<SheetOf {...editorProps} assessment={taking} controlImplementations={{}} myResponse={named} riskListItems={[riskListItem]} risks={[risk]} />);
    expect(await screen.findByText('Selected control owner: Sam Lee')).toBeInTheDocument();
  });

});

describe('the X-47 change markers on the sheet (17.1-13; §2.2; moved from the Overview, 18-17 W-4)', () => {
  const addedRisk = { ...risk, documentId: 'risk-2', riskNumber: 'RSK-0043' } as AnalystRisk;
  const withdrawnRisk = { ...risk, documentId: 'risk-3', riskNumber: 'RSK-0044', withdrawal: { at: '2026-10-14T01:00:00.000Z', by: analyst, reason: 'Duplicate' } } as AnalystRisk;
  const changedSince = (changed: AnalystAssessmentDetail['review']['changed']): AnalystAssessmentDetail => ({
    ...assessment,
    acceptanceRound: analystAcceptanceFacts.acceptanceRound,
    review: {
      ...analystAcceptanceFacts.review,
      state: 'withdrawn',
      reviewedAt: '2026-10-13T01:00:00.000Z',
      reviewedBy: analyst,
      withdrawal: { at: '2026-10-14T01:00:00.000Z', by: analyst, edit: { target: 'assessment', kind: 'fields' } },
      changed,
    },
  });
  const cardOf = (riskId: string) => document.getElementById(`risk-${riskId}`) as HTMLElement;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  /* Split (W-4): the Assessment details heading's marker stays on the Overview (assessment-editor.test.tsx). */
  it('marks the changed and added Risk cards and the withdrawn Risk’s card', async () => {
    const changed = changedSince({ assessmentChanged: true, changedRiskNumbers: ['RSK-0042'], addedRiskNumbers: ['RSK-0043'], withdrawnRiskNumbers: ['RSK-0044'] });
    const expected = [['risk-1', 'Changed since review'], ['risk-2', 'Added since review'], ['risk-3', 'Withdrawn since review']] as const;
    for (const [riskId, line] of expected) {
      const { unmount } = await openSheetOf(<SheetOf {...editorProps} assessment={changed} controlImplementations={{}} riskId={riskId} risks={[risk, addedRisk, withdrawnRisk]} />);
      expect(within(cardOf(riskId)).getByText(line)).toBeInTheDocument();
      // Same tone and icon as the review's Changed since review (§1): words and an icon, never colour alone.
      if (riskId === 'risk-2') expect(within(cardOf('risk-2')).getByText('Added since review').querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
      unmount();
    }
  });

  /* Split (W-4): the Assessment details heading's half stays on the Overview (assessment-editor.test.tsx). */
  it('shows no marker for an edit since reverted, nor once the review is current', async () => {
    const view = await openSheetOf(<SheetOf {...editorProps} assessment={changedSince({ assessmentChanged: false, changedRiskNumbers: [], addedRiskNumbers: [], withdrawnRiskNumbers: [] })} controlImplementations={{}} risks={[risk]} />);
    expect(within(cardOf('risk-1')).queryByText('Changed since review')).not.toBeInTheDocument();
    view.unmount();
    const reviewed = changedSince({ assessmentChanged: true, changedRiskNumbers: ['RSK-0042'], addedRiskNumbers: [], withdrawnRiskNumbers: [] });
    await openSheetOf(<SheetOf {...editorProps} assessment={{ ...reviewed, review: { ...reviewed.review, state: 'current', withdrawal: null } }} controlImplementations={{}} risks={[risk]} />);
    expect(within(cardOf('risk-1')).queryByText('Changed since review')).not.toBeInTheDocument();
  });

});

describe('the sheet while an acceptance round is open (17.1-14; §5.1, §5.2; moved from the Overview, 18-17 W-4)', () => {
  const riley = { documentId: 'riley-id', displayName: 'Riley Chen' };
  const round1 = { number: 1, openedAt: '2026-11-10T01:00:00.000Z', openedBy: analyst, message: null, closedAt: null, closedBy: null, outcome: null, outcomeReason: null, closedByParts: null };
  const awaitingRisk = {
    ...risk,
    riskOwner: 'riley-id',
    executiveApprover: null,
    acceptanceState: 'awaiting-owner' as const,
    authority: { kind: 'risk-owner' as const, reviewIntervalMonths: 12, exception: false, executiveApproverRequired: false, treatmentExpected: false },
    decisions: [],
    decisionOutlook: null,
    viewerActs: [],
  };
  const roundOpen = {
    ...assessment,
    ownerLabels: [analyst, riley],
    releaseForResponse: { viewerMayAct: false, assignedAnalyst: analyst },
    actions: [{ action: 'recall' as const, allowed: true, reason: null }, { action: 'release-and-close' as const, allowed: false, reason: 'RELEASE_NOT_READY' as const }],
    acceptanceRound: { current: round1, latest: round1, progress: { decided: 0, total: 1 }, waitingOn: [{ person: riley, toDecide: 1, toApprove: 0 }], lastDecisionId: null },
    releaseReadiness: { ready: false, requirements: [] },
    risks: [awaitingRisk],
  } as unknown as AnalystAssessmentDetail;
  const renderPaused = (overrides: Partial<AnalystAssessmentDetail> = {}) => openSheetOf(
    <SheetOf {...editorProps} assessment={{ ...roundOpen, ...overrides }} controlImplementations={{}} riskListItems={[riskListItem]} risks={[{ ...risk, riskOwner: 'riley-id' }]} viewer={analyst} />,
  );

  beforeEach(() => {
    vi.clearAllMocks();
    actionMocks.refreshAnalystAssessmentAction.mockResolvedValue({ ok: true, data: roundOpen });
  });

  it('shows each Risk’s read-only Decision group, who it waits on, and no decision control for the analyst', async () => {
    await renderPaused();
    const card = document.getElementById('risk-risk-1')!;
    const group = await within(card).findByRole('region', { name: 'Decision' });
    expect(within(group).getByRole('heading', { level: 4, name: 'Decision' })).toBeInTheDocument();
    expect(within(group).getByText('Awaiting risk owner')).toBeInTheDocument();
    expect(within(group).getByText('Waits on Riley Chen')).toBeInTheDocument();
    /* The Prepare action's name carries the risk number (Accessibility contract 2.4.6), so its absence is checked with or without it. */
    for (const name of [/^Accept$/, /^Treat$/, /^Prepare (decision|proposal|exception decision)( on .+)?$/, /^Record decisions/]) {
      expect(screen.queryByRole('button', { name }), String(name)).not.toBeInTheDocument();
      expect(screen.queryByRole('radio', { name }), String(name)).not.toBeInTheDocument();
    }
  });

  /*
   * 17.1-15 Task 4 (17.1-UI-SPEC §5.4; D-31; 17.1-PLAN-CHECK iteration 2, decision 11): an analyst named as a risk owner
   * gets the participant round panel, with the id your-decisions, and the decision area on their risk only.
   */
  /* Split (W-4): the your-decisions panel and the named-owner line stay on the Overview (assessment-editor.test.tsx). */
  it('gives an analyst named as a risk owner the decision area on their risk', async () => {
    const theirs = { ...awaitingRisk, viewerActs: [{ act: 'decide' as const, part: 'risk-owner' as const, allowed: true, pending: true, because: null, previewReviewDate: '2027-11-14', acceptAvailable: true, plannedControlLabel: null, revisesDecisionId: null, approvesDecisionId: null }] };
    await renderPaused({ risks: [theirs], viewerParticipation: { parts: ['risk-owner'], ownRiskIds: ['risk-1'], namedOwner: true } } as unknown as Partial<AnalystAssessmentDetail>);
    const card = document.getElementById('risk-risk-1')!;
    expect(await within(card).findByRole('region', { name: 'Your decision' })).toBeInTheDocument();
  });

  /*
   * 17.1-UI-SPEC §7.1 (D-34; code review WA-05): the analyst's decision area quotes the Security Analyst's recommendation
   * and is pre-filled from it, as the participant page's is: the advice, the suggested treatment owner and date are the
   * risk's own treatment plan, owner and resolve date.
   */
  it('pre-fills an analyst decider’s area from the recommendation’s advice, treatment owner and resolve date', async () => {
    const theirs = { ...awaitingRisk, viewerActs: [{ act: 'decide' as const, part: 'risk-owner' as const, allowed: true, pending: true, because: null, previewReviewDate: '2027-11-14', acceptAvailable: true, plannedControlLabel: null, revisesDecisionId: null, approvesDecisionId: null }] };
    await renderPaused({ risks: [theirs], viewerParticipation: { parts: ['risk-owner'], ownRiskIds: ['risk-1'], namedOwner: true } } as unknown as Partial<AnalystAssessmentDetail>);
    const area = await within(document.getElementById('risk-risk-1')!).findByRole('region', { name: 'Your decision' });
    expect(within(area).getByText('The Security Analyst recommends treating this risk.')).toBeInTheDocument();
    expect(within(area).getByText('“Deploy stronger controls.”')).toBeInTheDocument();
    expect(within(area).getByText('Selected treatment owner: Bob Doe')).toBeInTheDocument();
    expect(within(area).getByLabelText(/^Resolve by/)).toHaveValue('2026-10-30');
  });

  /* The card half of the Overview's 'gives an analyst named on no risk no your-decisions panel and no decision area'. */
  it('gives an analyst named on no risk no decision area on the risk', async () => {
    await renderPaused();
    await within(document.getElementById('risk-risk-1')!).findByRole('region', { name: 'Decision' });
    expect(screen.queryByRole('region', { name: 'Your decision' })).not.toBeInTheDocument();
  });

  /* Code review WA-09: a risk owner the page cannot name reads as `The risk owner`, never as a raw documentId. */
  it('words a risk owner the page cannot name as the risk owner, never by documentId', async () => {
    const approving = {
      ...awaitingRisk,
      riskOwner: 'ghost-id',
      residualRating: 'High',
      acceptanceState: 'awaiting-executive' as const,
      authority: { kind: 'risk-owner-with-executive-approval' as const, reviewIntervalMonths: 12, exception: false, executiveApproverRequired: true, treatmentExpected: true },
      viewerActs: [{ act: 'approve' as const, part: 'executive-approver' as const, allowed: true, pending: true, because: null, previewReviewDate: '2027-11-14', acceptAvailable: true, plannedControlLabel: null, revisesDecisionId: null, approvesDecisionId: null }],
    };
    // The analyst read serves one record per risk: the risk the sheet shows is the one its decision facts name.
    await openSheetOf(<SheetOf {...editorProps} assessment={{ ...roundOpen, risks: [approving], viewerParticipation: { parts: ['executive-approver'], ownRiskIds: [], namedOwner: false } } as unknown as AnalystAssessmentDetail} controlImplementations={{}} riskListItems={[riskListItem]} risks={[{ ...risk, riskOwner: 'ghost-id' }]} viewer={analyst} />);
    const area = await within(document.getElementById('risk-risk-1')!).findByRole('region', { name: 'Your decision' });
    expect(within(area).getByText('The risk owner decided this High risk. As executive approver, you approve their decision.')).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('ghost-id');
  });

  /*
   * Split (W-4): release and close, and the released page at once, stay on the Overview (assessment-editor.test.tsx). Here
   * the released read's risk shows its decision group from the decision block (WA-12).
   */
  it('shows a released risk’s decision group from the read’s decision block (split from: shows each risk’s decision group at once after release and close, before the page’s next read)', async () => {
    const row = {
      id: 'decision-42', riskId: 'risk-1', riskNumber: 'RSK-0042', roundNumber: 1, act: 'decide', part: 'risk-owner', actor: riley, choice: 'Accept',
      rationale: 'Within appetite.', comment: null, treatmentPlan: null, treatmentOwner: null, treatmentResolveDate: null, reviewDate: '2027-11-11',
      authority: 'risk-owner', residualRating: 'Moderate', revision: 1, supersedesId: null, approvesId: null, voidsIds: [], voidCause: null,
      voidRoundNumber: null, recordedAt: '2026-11-11T01:00:00.000Z',
    };
    const decided = {
      ...roundOpen,
      risks: [{ ...awaitingRisk, acceptanceState: 'decided', decisions: [row] }],
      actions: [{ action: 'recall' as const, allowed: true, reason: null }, { action: 'release-and-close' as const, allowed: true, reason: null }],
      acceptanceRound: { current: round1, latest: round1, progress: { decided: 1, total: 1 }, waitingOn: [], lastDecisionId: 'decision-42' },
      releaseReadiness: { ready: true, requirements: [] },
    } as unknown as AnalystAssessmentDetail;
    const released = { ...decided, released: true, assessmentStatus: 'approved', acceptanceRound: { ...decided.acceptanceRound, current: null }, assessmentDate: '2026-11-12T02:00:00.000Z', approvalDate: '2026-11-12T02:00:00.000Z', approvedBy: analyst } as unknown as AnalystAssessmentDetail;
    await openSheetOf(<SheetOf {...editorProps} assessment={released} controlImplementations={{}} riskListItems={[riskListItem]} risks={[risk]} viewer={analyst} />);
    const card = document.getElementById('risk-risk-1')!;
    expect(await within(card).findByRole('region', { name: 'Decision' })).toBeInTheDocument();
  });

});

describe('between rounds on the sheet (17.1-14; §2.2, §5.3; moved from the Overview, 18-17 W-4)', () => {
  const riley = { documentId: 'riley-id', displayName: 'Riley Chen' };
  const round1 = { number: 1, openedAt: '2026-11-10T01:00:00.000Z', openedBy: analyst, message: null, closedAt: null, closedBy: null, outcome: null, outcomeReason: null, closedByParts: null };
  const recalled = { ...round1, closedAt: '2026-11-12T01:00:00.000Z', closedBy: analyst, outcome: 'recalled' as const, outcomeReason: 'R-2 needs a new control.' };
  const acceptanceRisk = (outlook: { stands: boolean; decidedBy: typeof riley; roundNumber: number } | null) => ({
    ...risk, executiveApprover: null, acceptanceState: null, authority: null, decisions: [], decisionOutlook: outlook, viewerActs: [],
  });
  const between = (outlook: { stands: boolean; decidedBy: typeof riley; roundNumber: number } | null) => ({
    ...assessment,
    releaseForResponse: { viewerMayAct: false, assignedAnalyst: analyst },
    acceptanceRound: { current: null, latest: recalled, progress: { decided: 0, total: 0 }, waitingOn: [], lastDecisionId: null },
    risks: [acceptanceRisk(outlook)],
  } as unknown as AnalystAssessmentDetail);

  beforeEach(() => {
    vi.clearAllMocks();
    actionMocks.refreshAnalystAssessmentAction.mockResolvedValue({ ok: true, data: between(null) });
  });

  it('says on the Risk card that a standing decision stands if the analyst submits again', async () => {
    await openSheetOf(<SheetOf {...editorProps} assessment={between({ stands: true, decidedBy: riley, roundNumber: 1 })} controlImplementations={{}} risks={[risk]} viewer={analyst} />);
    expect(await within(document.getElementById('risk-risk-1')!).findByText('Riley Chen’s decision from round 1 stands if you submit again.')).toBeInTheDocument();
  });

  it('marks a changed Risk Will be decided again', async () => {
    await openSheetOf(<SheetOf {...editorProps} assessment={between({ stands: false, decidedBy: riley, roundNumber: 1 })} controlImplementations={{}} risks={[risk]} viewer={analyst} />);
    const card = document.getElementById('risk-risk-1')!;
    expect(await within(card).findByText('Will be decided again')).toBeInTheDocument();
    expect(within(card).getByText('Changed since Riley Chen decided in round 1: they will decide again.')).toBeInTheDocument();
  });

});

describe('the analyst recommends, on the sheet (17.1-14; §2.6, §9; moved from the Overview, 18-17 W-4)', () => {
  const round1 = { number: 1, openedAt: '2026-11-10T01:00:00.000Z', openedBy: analyst, message: null, closedAt: null, closedBy: null, outcome: null, outcomeReason: null, closedByParts: null };
  const sam = { documentId: 'sam-id', displayName: 'Sam Reyes' };
  const reviewedAt = '2026-08-29T03:00:00.000Z';
  const releasedReview = {
    ...releasedAssessment,
    review: { ...releasedAssessment.review, state: 'current' as const, reviewedAt, reviewedBy: analyst },
  } as AnalystAssessmentDetail;

  /* The copy guard (§14; Pitfall 17): `Accept` is the decider's word, never a control on the analyst's editor. */
  function expectNoVisibleAccept(state: string) {
    for (const role of ['button', 'radio', 'option', 'checkbox', 'link', 'menuitem', 'tab', 'switch'] as const) {
      expect(screen.queryAllByRole(role, { name: /^Accept$/ }), `${state}: ${role}`).toHaveLength(0);
    }
    expect([...document.querySelectorAll('option')].filter((option) => option.textContent === 'Accept'), `${state}: select option`).toHaveLength(0);
  }

  beforeEach(() => {
    vi.clearAllMocks();
    actionMocks.refreshAnalystAssessmentAction.mockResolvedValue({ ok: true, data: assessment });
  });

  /* The Overview keeps its own copy of this check (assessment-editor.test.tsx); this one holds the card in each state. */
  it('renders no visible Accept on the analyst’s risk card in any state', async () => {
    const editable = await openSheetOf(<SheetOf {...editorProps} />);
    expectNoVisibleAccept('editable');
    editable.unmount();
    const paused = await openSheetOf(<SheetOf {...editorProps} assessment={{ ...assessment, actions: [{ action: 'recall', allowed: true, reason: null }], acceptanceRound: { current: round1, latest: round1, progress: { decided: 0, total: 1 }, waitingOn: [], lastDecisionId: null } }} riskListItems={[riskListItem]} viewer={analyst} />);
    expectNoVisibleAccept('paused');
    paused.unmount();
    await openSheetOf(<SheetOf {...editorProps} assessment={releasedReview} riskListItems={[riskListItem]} />);
    expectNoVisibleAccept('released');
  });

  it('shows the exemption read-only once the assessment is released', async () => {
    await openSheetOf(<SheetOf {...editorProps} assessment={releasedReview} riskListItems={[riskListItem]} risks={[{ ...risk, isExempted: true, exemptionReviewDate: '2027-02-28T00:00:00.000Z' }]} />);
    const card = document.getElementById('risk-risk-1')!;
    expect(within(card).queryByRole('combobox', { name: 'Exempted' })).not.toBeInTheDocument();
    expect((await within(card).findByText('Exempted')).nextElementSibling).toHaveTextContent(/^Yes$/);
    expect(within(card).getByText('Exemption review date').nextElementSibling).toHaveTextContent(/^28 February 2027$/);
  });

});

describe('contest markers on the sheet (17.2-12; moved from the Overview, 18-17 W-4)', () => {
  const counted: AnalystAssessmentDetail = {
    ...assessment,
    contestPoints: { counts: { open: 2, answered: 1, closed: 0 }, byTarget: [], byRisk: [{ riskId: 'risk-1', open: 2, answered: 1, closed: 0 }] },
  } as AnalystAssessmentDetail;

  /*
   * 17.2-13 (17.2-PLAN-CHECK ruling 31; the record's amendment of 2026-11-17): the analyst detail serves the raise
   * vocabulary to an analyst who takes part, so the Assessment details heading offers Contest and the raise form offers
   * the served fields, never a second derivation; an analyst who takes no part (both null) sees neither.
   */
  const servedVocabulary = {
    assessmentFields: [{ key: 'summary', label: 'Summary', covers: ['summary'] }, { key: 'overallRating', label: 'Overall rating', covers: ['overallRating', 'overallRiskRationale'] }],
    riskFields: [{ key: 'treatmentPlan', label: 'Treatment plan', covers: ['treatmentPlan'] }],
    controlImplementationCovers: ['control', 'controlStatus'],
  };
  const takingWith = (vocabulary: typeof servedVocabulary | null) => {
    const openRound = { number: 1, openedAt: '2026-11-10T01:00:00.000Z', openedBy: analyst, message: null, closedAt: null, closedBy: null, outcome: null, outcomeReason: null, closedByParts: null };
    return {
      ...counted,
      stage: 'awaiting-acceptance',
      acceptanceRound: { current: openRound, latest: openRound, progress: { decided: 0, total: 1 }, waitingOn: [], lastDecisionId: null },
      viewerParticipation: { parts: ['risk-owner'], ownRiskIds: ['risk-1'], namedOwner: true },
      viewerContestActs: { raise: { allowed: true }, sendBack: { allowed: false, reason: 'SEND_BACK_NEEDS_OPEN_POINT', ownOpenPointCount: 0 } },
      contestTargetVocabulary: vocabulary,
    } as unknown as AnalystAssessmentDetail;
  };
  /* WC-07: a marker beside every field label that maps to a served target, named from the served vocabulary. */
  const fieldVocabulary = {
    assessmentFields: [{ key: 'summary', label: 'Summary', covers: ['summary'] }, { key: 'nextReviewDate', label: 'Next review date', covers: ['nextReviewDate'] }],
    riskFields: [
      { key: 'informationSystemImpacted', label: 'Information system', covers: ['informationSystemImpacted'] },
      { key: 'riskOwner', label: 'Risk owner', covers: ['riskOwner'] },
      { key: 'treatmentPlan', label: 'Treatment plan', covers: ['treatmentPlan'] },
      { key: 'treatmentOwner', label: 'Treatment owner', covers: ['treatmentOwner'] },
      { key: 'treatmentResolveDate', label: 'Treatment resolve date', covers: ['treatmentResolveDate'] },
      { key: 'targetDate', label: 'Target date', covers: ['targetDate'] },
    ],
    controlImplementationCovers: ['control', 'controlStatus'],
  };
  const one = (key: string) => ({ key, open: 1, answered: 0, closed: 0 });
  const fieldCounts = {
    counts: { open: 9, answered: 0, closed: 0 },
    byTarget: ['risk:risk-1:informationSystemImpacted', 'risk:risk-1:riskOwner', 'risk:risk-1:treatmentPlan', 'risk:risk-1:treatmentOwner', 'risk:risk-1:treatmentResolveDate', 'risk:risk-1:targetDate', 'assessment:summary', 'assessment:nextReviewDate', 'control:implementation-1'].map(one),
    byRisk: [{ riskId: 'risk-1', open: 7, answered: 0, closed: 0 }],
  };
  /* WC-07 (the validation audit of 2026-11-18): the executive approver's field, shown only where the rating needs one, carries its marker too. */
  /* WH-02 with R11: per-field markers on the Assessment details and the control rows; the heading's roll-up is withdrawn. */
  /* WH-07 (§3.2 Apply): the editor re-reads the assessment after its raise, and after the raise's Undo. */

  it('shows the risk’s roll-up marker on its card header and no Contest for an analyst who takes no part', async () => {
    await openSheetOf(<SheetOf {...editorProps} assessment={counted} controlImplementations={{}} risks={[risk]} />);
    expect(screen.getByRole('button', { name: '3 contest points on RSK-0042: 2 open, 1 answered' })).toHaveTextContent('2 open · 1 answered');
    expect(screen.queryByRole('button', { name: 'Contest RSK-0042' })).not.toBeInTheDocument();
  });

  /* TE-04 (c): the sheet's roll-up marker opens the Overview's points panel filtered to the risk; the Risks route has none. */
  it('opens the Overview’s points panel filtered to the risk from the card’s roll-up marker in the sheet (TE-04)', async () => {
    routerPush.mockClear();
    await openSheetOf(<SheetOf {...editorProps} assessment={counted} controlImplementations={{}} risks={[risk]} />);
    await userEvent.click(screen.getByRole('button', { name: '3 contest points on RSK-0042: 2 open, 1 answered' }));
    expect(routerPush).toHaveBeenCalledWith('/app/review/assessments/assessment%2Fid?points=all&targetRisk=risk-1#contest-points');
  });

  it('gives an analyst named risk owner Contest on the risk from the served viewerContestActs', async () => {
    /* The served raise act is allowed only while an acceptance round is open, so the fixture opens one. */
    const openRound = { number: 1, openedAt: '2026-11-10T01:00:00.000Z', openedBy: analyst, message: null, closedAt: null, closedBy: null, outcome: null, outcomeReason: null, closedByParts: null };
    const taking = {
      ...counted,
      stage: 'awaiting-acceptance',
      acceptanceRound: { current: openRound, latest: openRound, progress: { decided: 0, total: 1 }, waitingOn: [], lastDecisionId: null },
      viewerParticipation: { parts: ['risk-owner'], ownRiskIds: ['risk-1'], namedOwner: true },
      viewerContestActs: { raise: { allowed: true }, sendBack: { allowed: false, reason: 'SEND_BACK_NEEDS_OPEN_POINT', ownOpenPointCount: 0 } },
      /* 17.2-13 (ruling 31): the vocabulary is served exactly beside the acts. */
      contestTargetVocabulary: { assessmentFields: [], riskFields: [], controlImplementationCovers: [] },
    } as unknown as AnalystAssessmentDetail;
    await openSheetOf(<SheetOf {...editorProps} assessment={taking} controlImplementations={{}} risks={[risk]} />);
    expect(screen.getByRole('button', { name: 'Contest RSK-0042' })).toBeInTheDocument();
  });

  it('offers the served risk fields when an analyst who takes part contests a risk', async () => {
    const user = userEvent.setup();
    await openSheetOf(<SheetOf {...editorProps} assessment={takingWith(servedVocabulary)} controlImplementations={{}} risks={[risk]} />);
    await user.click(screen.getByRole('button', { name: 'Contest RSK-0042' }));
    const form = await screen.findByRole('dialog', { name: 'Raise a contest point' });
    expect(within(form).getByRole('radio', { name: 'The whole risk' })).toBeInTheDocument();
    expect(within(form).getByRole('radio', { name: 'Treatment plan' })).toBeInTheDocument();
  });

  it('marks every served risk field in the Risk form, the owners and dates included, named from the served vocabulary', async () => {
    const marked = { ...counted, contestPoints: fieldCounts, viewerContestActs: { raise: { allowed: false, reason: 'ACCEPTANCE_ROUND_NOT_OPEN' }, sendBack: { allowed: false, reason: 'ACCEPTANCE_ROUND_NOT_OPEN', ownOpenPointCount: 0 } }, contestTargetVocabulary: fieldVocabulary } as unknown as AnalystAssessmentDetail;
    await openSheetOf(<SheetOf {...editorProps} assessment={marked} controlImplementations={{ 'risk-1': [implementation] }} risks={[risk]} />);
    for (const label of ['Information system', 'Risk owner', 'Treatment plan', 'Treatment owner', 'Treatment resolve date', 'Target date']) {
      expect(screen.getByRole('button', { name: `1 contest point on RSK-0042 · ${label}: 1 open, 0 answered` })).toHaveTextContent('1 open');
    }
    expect(screen.queryByRole('button', { name: /on RSK-0042 · Advice to the risk owner/ })).not.toBeInTheDocument();
  });

  it('names the markers by the editor’s labels for an analyst who takes no part, who is served no vocabulary', async () => {
    const marked = { ...counted, contestPoints: fieldCounts, viewerContestActs: null, contestTargetVocabulary: null } as unknown as AnalystAssessmentDetail;
    await openSheetOf(<SheetOf {...editorProps} assessment={marked} controlImplementations={{ 'risk-1': [implementation] }} risks={[risk]} />);
    expect(screen.getByRole('button', { name: '1 contest point on RSK-0042 · Risk owner: 1 open, 0 answered' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '1 contest point on RSK-0042 · Suggested treatment owner: 1 open, 0 answered' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '1 contest point on RSK-0042 · Suggested resolve date: 1 open, 0 answered' })).toBeInTheDocument();
  });

  /* WC-07 (the validation audit of 2026-11-18): the executive approver's field, shown only where the rating needs one, carries its marker too. */
  it('marks the executive approver on a risk whose served rating needs one, named from the served vocabulary', async () => {
    const approving = {
      ...risk,
      residualRating: 'High' as const,
      executiveApprover: null,
      acceptanceState: 'awaiting-owner' as const,
      authority: { kind: 'risk-owner-with-executive-approval' as const, reviewIntervalMonths: 12, exception: false, executiveApproverRequired: true, treatmentExpected: true },
      decisions: [],
      decisionOutlook: null,
      viewerActs: [],
    };
    const vocabulary = { ...fieldVocabulary, riskFields: [...fieldVocabulary.riskFields, { key: 'executiveApprover', label: 'Executive approver', covers: ['executiveApprover'] }] };
    const counts = { counts: { open: 1, answered: 0, closed: 0 }, byTarget: [one('risk:risk-1:executiveApprover')], byRisk: [{ riskId: 'risk-1', open: 1, answered: 0, closed: 0 }] };
    const marked = { ...counted, risks: [approving], contestPoints: counts, viewerContestActs: { raise: { allowed: false, reason: 'ACCEPTANCE_ROUND_NOT_OPEN' }, sendBack: { allowed: false, reason: 'ACCEPTANCE_ROUND_NOT_OPEN', ownOpenPointCount: 0 } }, contestTargetVocabulary: vocabulary } as unknown as AnalystAssessmentDetail;
    await openSheetOf(<SheetOf {...editorProps} assessment={marked} controlImplementations={{}} risks={[{ ...risk, residualRating: 'High' }]} />);
    expect(await screen.findByRole('button', { name: '1 contest point on RSK-0042 · Executive approver: 1 open, 0 answered' })).toHaveTextContent('1 open');
  });

  /* Split (W-4): the Assessment details fields' markers and the heading's missing roll-up stay on the Overview (assessment-editor.test.tsx). */
  it('marks the control implementation’s row', async () => {
    const marked = { ...counted, contestPoints: fieldCounts, viewerContestActs: { raise: { allowed: false, reason: 'ACCEPTANCE_ROUND_NOT_OPEN' }, sendBack: { allowed: false, reason: 'ACCEPTANCE_ROUND_NOT_OPEN', ownOpenPointCount: 0 } }, contestTargetVocabulary: fieldVocabulary } as unknown as AnalystAssessmentDetail;
    await openSheetOf(<SheetOf {...editorProps} assessment={marked} controlImplementations={{ 'risk-1': [implementation] }} risks={[risk]} />);
    expect(screen.getByRole('button', { name: '1 contest point on RSK-0042 · Access control: 1 open, 0 answered' })).toBeInTheDocument();
  });

  it('marks a control implementation’s row in the read-only editor while a round is open', async () => {
    const marked = { ...takingWith(servedVocabulary), contestPoints: fieldCounts } as unknown as AnalystAssessmentDetail;
    await openSheetOf(<SheetOf {...editorProps} assessment={marked} controlImplementations={{ 'risk-1': [implementation] }} risks={[risk]} />);
    expect(screen.getByRole('button', { name: '1 contest point on RSK-0042 · Access control: 1 open, 0 answered' })).toBeInTheDocument();
  });

  it('offers no Contest on the risk to an analyst who takes no part', async () => {
    const none = { ...counted, viewerContestActs: null, contestTargetVocabulary: null } as unknown as AnalystAssessmentDetail;
    await openSheetOf(<SheetOf {...editorProps} assessment={none} controlImplementations={{}} risks={[risk]} />);
    // The Assessment details half stays on the Overview (assessment-editor.test.tsx).
    expect(screen.queryByRole('button', { name: 'Contest RSK-0042' })).not.toBeInTheDocument();
  });

});

describe('the analyst’s read-only risk on the sheet shows the served contest targets (pilot amendment 11; ruling 44; V-01; moved from the Overview, 18-17 W-4)', () => {
  const openRound = { number: 1, openedAt: '2026-11-10T01:00:00.000Z', openedBy: analyst, message: null, closedAt: null, closedBy: null, outcome: null, outcomeReason: null, closedByParts: null };
  /* The served vocabulary's risk fields with their served labels (contest-targets.ts's RISK_TARGET_FIELDS). */
  const vocabulary = {
    assessmentFields: [],
    riskFields: ([
      ['issueStatement', 'Issue statement'], ['riskStatement', 'Risk statement'], ['riskCause', 'Risk cause'], ['potentialImpact', 'Potential impact'],
      ['informationSystemImpacted', 'Information system'], ['informationAssetImpacted', 'Information asset'], ['inherentRating', 'Inherent rating'],
      ['residualRating', 'Residual rating'], ['riskOwner', 'Risk owner'], ['executiveApprover', 'Executive approver'], ['treatmentAction', 'Treatment action'],
      ['treatmentPlan', 'Treatment plan'], ['treatmentOwner', 'Treatment owner'], ['treatmentResolveDate', 'Treatment resolve date'], ['targetDate', 'Target date'],
    ] as const).map(([key, label]) => ({ key, label, covers: [key] })),
    controlImplementationCovers: ['control'],
  };
  type Vocabulary = typeof vocabulary;
  const on = (field: string, open = 1, answered = 0) => ({ key: `risk:risk-1:${field}`, open, answered, closed: 0 });
  const pointsOn = (...rows: ReturnType<typeof on>[]) => {
    const open = rows.reduce((sum, row) => sum + row.open, 0);
    const answered = rows.reduce((sum, row) => sum + row.answered, 0);
    return { counts: { open, answered, closed: 0 }, byTarget: rows, byRisk: rows.length > 0 ? [{ riskId: 'risk-1', open, answered, closed: 0 }] : [] };
  };
  const approvingAuthority = { kind: 'risk-owner-with-executive-approval' as const, reviewIntervalMonths: 12, exception: false, executiveApproverRequired: true, treatmentExpected: true };
  /* The analyst detail's acceptance facts for risk-1, which name its executive approver. */
  const acceptanceRisk = (facts: Record<string, unknown> = {}) => ({
    ...risk,
    executiveApprover: { documentId: 'alex-id', displayName: 'Alex Kim' },
    acceptanceState: null,
    authority: approvingAuthority,
    decisions: [],
    decisionOutlook: null,
    viewerActs: [],
    ...facts,
  });
  const taking = (vocabularyServed: Vocabulary | null) => (vocabularyServed
    ? {
      viewerParticipation: { parts: ['risk-owner'], ownRiskIds: ['risk-1'], namedOwner: true },
      viewerContestActs: { raise: { allowed: false, reason: 'ACCEPTANCE_ROUND_NOT_OPEN' }, sendBack: { allowed: false, reason: 'ACCEPTANCE_ROUND_NOT_OPEN', ownOpenPointCount: 0 } },
      contestTargetVocabulary: vocabularyServed,
    }
    : { viewerContestActs: null, contestTargetVocabulary: null });
  /* An acceptance round open: the editor is read-only. */
  const inRound = (vocabularyServed: Vocabulary | null, points: ReturnType<typeof pointsOn>) => ({
    ...assessment,
    stage: 'awaiting-acceptance',
    acceptanceRound: { current: openRound, latest: openRound, progress: { decided: 0, total: 1 }, waitingOn: [], lastDecisionId: null },
    ...taking(vocabularyServed),
    contestPoints: points,
  }) as unknown as AnalystAssessmentDetail;
  const releasedWith = (vocabularyServed: Vocabulary | null, points: ReturnType<typeof pointsOn>, facts: Record<string, unknown> = {}) => ({
    ...releasedAssessment,
    risks: [acceptanceRisk(facts)],
    ...taking(vocabularyServed),
    contestPoints: points,
  }) as unknown as AnalystAssessmentDetail;
  const releasedRisk = { ...risk, treatmentResolveDate: '2027-05-31' } as AnalystRisk;

  const show = (detail: AnalystAssessmentDetail, risks: readonly AnalystRisk[] = [releasedRisk]) =>
    openSheetOf(<SheetOf {...editorProps} assessment={detail} controlImplementations={{}} riskListItems={[riskListItem]} risks={risks} />);
  const card = () => document.getElementById('risk-risk-1')!;
  /* A term's label, without the marker it carries. */
  const termLabel = (term: Element) => term.childNodes[0]?.textContent ?? '';
  const terms = (scope: HTMLElement) => Array.from(scope.querySelectorAll('dt'), termLabel);
  const termOf = (scope: HTMLElement, label: string) => {
    const found = Array.from(scope.querySelectorAll('dt')).filter((term) => termLabel(term) === label);
    expect(found, `exactly one ${label} row`).toHaveLength(1);
    return found[0] as HTMLElement;
  };
  const valueOf = (scope: HTMLElement, label: string) => termOf(scope, label).nextElementSibling as HTMLElement;
  const ownership = () => screen.getByRole('region', { name: 'Ownership and treatment' });
  const marker = (label: string, open = 1, answered = 0) => `${open + answered} contest point${open + answered === 1 ? '' : 's'} on RSK-0042 · ${label}: ${open} open, ${answered} answered`;
  const NARRATIVE = ['Issue statement', 'Risk cause', 'Potential impact'];
  const ORIGINAL_OWNERSHIP = ['Risk owner', 'Treatment owner', 'Treatment action', 'Treatment status', 'Target date', 'Treatment plan'];

  it('marks the read-only risk statement after it while a round is open, for an analyst who takes part and one who takes none', async () => {
    for (const served of [vocabulary, null]) {
      const { unmount } = await show(inRound(served, pointsOn(on('riskStatement'))));
      const statement = within(card()).getByText('Attackers may compromise the portal.');
      const statementMarker = within(card()).getByRole('button', { name: marker('Risk statement') });
      expect(statementMarker, `${served ? 'takes part' : 'takes no part'}: the marker sits beside the statement`).toHaveTextContent('1 open');
      expect(statement.parentElement).toContainElement(statementMarker);
      expect(statement.compareDocumentPosition(statementMarker) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      unmount();
    }
    // After release too.
    await show(releasedWith(null, pointsOn(on('riskStatement', 0, 1))));
    expect(within(card()).getByRole('button', { name: marker('Risk statement', 0, 1) })).toHaveTextContent('1 answered');
  });

  it('shows Issue statement, Risk cause and Potential impact after the statement, in the Risk form’s order, with their markers and long-text form, for an analyst who takes part', async () => {
    for (const detail of [inRound(vocabulary, pointsOn(on('issueStatement'), on('potentialImpact', 0, 1))), releasedWith(vocabulary, pointsOn(on('issueStatement'), on('potentialImpact', 0, 1)))]) {
      const { unmount } = await show(detail);
      expect(terms(card()).slice(0, 4)).toEqual([...NARRATIVE, 'Information system impacted']);
      expect(valueOf(card(), 'Issue statement')).toHaveTextContent(/^Public endpoint$/);
      expect(valueOf(card(), 'Risk cause')).toHaveTextContent(/^Insufficient hardening$/);
      expect(valueOf(card(), 'Potential impact')).toHaveTextContent(/^Loss of customer data$/);
      for (const label of NARRATIVE) expect(valueOf(card(), label)).toHaveClass('whitespace-pre-wrap', '[overflow-wrap:anywhere]');
      // The statement comes first, then the narrative rows.
      const statement = within(card()).getByText('Attackers may compromise the portal.');
      expect(statement.compareDocumentPosition(termOf(card(), 'Issue statement')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(within(termOf(card(), 'Issue statement')).getByRole('button', { name: marker('Issue statement') })).toHaveTextContent('1 open');
      expect(within(termOf(card(), 'Potential impact')).getByRole('button', { name: marker('Potential impact', 0, 1) })).toHaveTextContent('1 answered');
      expect(termOf(card(), 'Issue statement')).toHaveClass('max-md:flex-col');
      expect(within(termOf(card(), 'Risk cause')).queryByRole('button')).toBeNull();
      unmount();
    }
  });

  /* 18-UI-SPEC pilot amendment 15 (the re-check's ruling 10): the rows show whenever the risk is read-only, a round open included. */
  it('shows Executive approver and Treatment resolve date in the Ownership group while a round is open, under amendment 11’s gate and labels, and keeps Target date with its marker', async () => {
    const { unmount } = await show({ ...inRound(vocabulary, pointsOn(on('targetDate'), on('executiveApprover'))), risks: [acceptanceRisk()] } as unknown as AnalystAssessmentDetail);
    expect(terms(ownership())).toEqual(['Risk owner', 'Executive approver', 'Treatment owner', 'Treatment action', 'Treatment status', 'Target date', 'Treatment resolve date', 'Treatment plan']);
    expect(terms(card()).filter((label) => label === 'Target date')).toHaveLength(1);
    expect(valueOf(ownership(), 'Target date')).toHaveTextContent(/^30 October 2026$/);
    expect(within(termOf(ownership(), 'Target date')).getByRole('button', { name: marker('Target date') })).toHaveTextContent('1 open');
    expect(valueOf(ownership(), 'Executive approver')).toHaveTextContent(/^Alex Kim$/);
    expect(within(termOf(ownership(), 'Executive approver')).getByRole('button', { name: marker('Executive approver') })).toHaveTextContent('1 open');
    expect(valueOf(ownership(), 'Treatment resolve date')).toHaveTextContent(/^31 May 2027$/);
    unmount();
    // The gate closed: an analyst who takes no part, served no vocabulary and no point on either, reads neither row.
    await show(inRound(null, pointsOn(on('targetDate'))));
    expect(terms(ownership())).toEqual(ORIGINAL_OWNERSHIP);
  });

  it('shows Executive approver after Risk owner and Treatment resolve date after Target date once released, with their served labels, values and markers', async () => {
    await show(releasedWith(vocabulary, pointsOn(on('executiveApprover'), on('treatmentResolveDate', 0, 1))));
    expect(terms(ownership())).toEqual(['Risk owner', 'Executive approver', 'Treatment owner', 'Treatment action', 'Treatment status', 'Target date', 'Treatment resolve date', 'Treatment plan']);
    expect(valueOf(ownership(), 'Executive approver')).toHaveTextContent(/^Alex Kim$/);
    expect(valueOf(ownership(), 'Treatment resolve date')).toHaveTextContent(/^31 May 2027$/);
    expect(within(termOf(ownership(), 'Executive approver')).getByRole('button', { name: marker('Executive approver') })).toHaveTextContent('1 open');
    expect(within(termOf(ownership(), 'Treatment resolve date')).getByRole('button', { name: marker('Treatment resolve date', 0, 1) })).toHaveTextContent('1 answered');
  });

  it('opens a row on a served point alone for an analyst who takes no part, named by the editor’s own label', async () => {
    const { unmount } = await show(inRound(null, pointsOn(on('riskCause'))));
    expect(terms(card()).slice(0, 2)).toEqual(['Risk cause', 'Information system impacted']);
    expect(within(termOf(card(), 'Risk cause')).getByRole('button', { name: marker('Risk cause') })).toHaveTextContent('1 open');
    for (const label of ['Issue statement', 'Potential impact']) expect(terms(card()), label).not.toContain(label);
    expect(terms(ownership())).toEqual(ORIGINAL_OWNERSHIP);
    unmount();
    await show(releasedWith(null, pointsOn(on('executiveApprover'), on('treatmentResolveDate'))));
    expect(terms(ownership())).toEqual(['Risk owner', 'Executive approver', 'Treatment owner', 'Treatment action', 'Treatment status', 'Target date', 'Suggested resolve date', 'Treatment plan']);
    expect(valueOf(ownership(), 'Suggested resolve date')).toHaveTextContent(/^31 May 2027$/);
    expect(within(termOf(ownership(), 'Suggested resolve date')).getByRole('button', { name: marker('Suggested resolve date') })).toHaveTextContent('1 open');
    expect(within(termOf(ownership(), 'Executive approver')).getByRole('button', { name: marker('Executive approver') })).toHaveTextContent('1 open');
  });

  it('renders none of the rows while the gate is closed: no vocabulary and no point on them', async () => {
    for (const detail of [inRound(null, pointsOn()), inRound(null, pointsOn(on('treatmentPlan'))), releasedWith(null, pointsOn()), releasedWith(null, pointsOn(on('treatmentPlan')))]) {
      const { unmount } = await show(detail);
      for (const label of [...NARRATIVE, 'Executive approver', 'Treatment resolve date', 'Suggested resolve date']) expect(terms(card()), label).not.toContain(label);
      expect(terms(ownership())).toEqual(ORIGINAL_OWNERSHIP);
      expect(within(card()).queryByRole('button', { name: /on RSK-0042 · Risk statement/ })).toBeNull();
      unmount();
    }
  });

  it('reads an empty value in the card’s existing empty forms', async () => {
    const blank = { ...releasedRisk, issueStatement: null, riskCause: '   ', potentialImpact: '', treatmentResolveDate: null } as AnalystRisk;
    const { unmount } = await show(releasedWith(vocabulary, pointsOn(), { executiveApprover: null }), [blank]);
    for (const label of [...NARRATIVE, 'Executive approver', 'Treatment resolve date']) expect(valueOf(card(), label), label).toHaveTextContent(/^Not recorded$/);
    unmount();
    // 17.1-UI-SPEC §6.4: no executive approver where the risk's rating needs none.
    await show(releasedWith(vocabulary, pointsOn(), { executiveApprover: null, authority: { ...approvingAuthority, kind: 'risk-owner', executiveApproverRequired: false } }), [blank]);
    expect(valueOf(ownership(), 'Executive approver')).toHaveTextContent(/^Not needed$/);
  });

  it('leaves the editable form, the withdrawn card’s details and the report unchanged', async () => {
    // The editable form (no round open, no named part): no read-only rows, and the statement's marker only beside the form's own field.
    const editableDetail = { ...assessment, contestPoints: pointsOn(on('riskStatement'), on('issueStatement')) } as unknown as AnalystAssessmentDetail;
    await show(editableDetail, [risk]);
    expect(screen.queryByRole('region', { name: 'Ownership and treatment' })).toBeNull();
    expect(screen.getAllByRole('button', { name: marker('Risk statement') })).toHaveLength(1);
    expect(card().querySelectorAll('dt')).toHaveLength(0);
    // Only the active read-only risk passes the rows; the withdrawn card's details and the report pass none.
    // 18-15 (F-B19): the card moved out of the editor into risk-card.tsx, which the editor renders.
    const editor = readFileSync(resolve(process.cwd(), 'src/features/assessments/risk-card.tsx'), 'utf8');
    expect(editor.match(/ownershipRows=/g) ?? []).toHaveLength(1);
    expect(editor).toMatch(/<ReleasedRiskDetails groupHeadingLevel=\{4\} implementations=\{riskFacts\.implementations\} risk=\{riskFacts\.readOnlyRisk\} \/>/);
    expect(readFileSync(resolve(process.cwd(), 'src/features/assessments/assessment-report.tsx'), 'utf8')).not.toMatch(/ownershipRows/);
  });

});

/*
 * The card halves of the Overview's named-owner cases (17-15 §5.2; 17.1-UI-SPEC §5.4; 17.1-PLAN-CHECK ruling 35): an analyst
 * named as a risk owner or executive approver reads the risk with no edit control, and none is shown disabled. The page-wide
 * line and the Overview's own controls stay in assessment-editor.test.tsx (the named-owner describe).
 */
describe('the named analyst’s risk on the sheet (17-15; §5.2; moved from the Overview, 18-17 W-4)', () => {
  const alex = { documentId: 'alex-id', displayName: 'Alex Analyst' };
  for (const [part, ownRiskIds] of [['risk-owner', ['risk-1']], ['executive-approver', []]] as const) {
    it(`gives an analyst named as ${part === 'risk-owner' ? 'risk owner' : 'executive approver'} no edit control on the risk, none disabled`, async () => {
      const named: AnalystAssessmentDetail = {
        ...assessment,
        viewerParticipation: { parts: [part], ownRiskIds: [...ownRiskIds], namedOwner: part === 'risk-owner' },
        releaseForResponse: { viewerMayAct: false, assignedAnalyst: alex },
      };
      const { card } = await openSheetOf(<SheetOf {...editorProps} assessment={named} controlImplementations={{}} riskListItems={[riskListItem]} risks={[risk]} />);
      for (const name of [/^Withdraw risk/, /^Save/, /^Rewrite this risk/, /^Add mitigation control$/]) {
        expect(within(card).queryByRole('button', { name }), String(name)).not.toBeInTheDocument();
      }
      expect(within(card).queryByRole('textbox', { name: 'Risk statement' })).not.toBeInTheDocument();
      expect(card.querySelectorAll('button:disabled, [aria-disabled="true"]')).toHaveLength(0);
    });
  }
});
