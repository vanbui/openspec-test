import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Suspense, use, type ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { searchAfterPause } from '@/test/debounced-search';

import type {
  AiFieldReview,
  AnalystAssessmentDetail,
  AssessmentRiskListItem,
  ControlImplementation,
  AnalystRisk,
  RiskType,
  RiskUpdateInput,
} from './assessment-schema';
import { controlImplementationWritableFields, riskWritableFields } from './assessment-schema';
import { canMutateAssessment } from './assessment-domain';
import type { AiProvenanceHeaderProps } from '@/features/ai-assistance/ai-provenance-domain';
import type { RiskAiProposals, RiskAiRunFacts } from '@/features/risk-curation/risk-curation-domain';
import { similarRiskFixture, suggestionsRunFixture } from '@/features/risk-curation/test-fixtures';

const actionMocks = vi.hoisted(() => ({
  createControlImplementationAction: vi.fn(),
  createRiskAction: vi.fn(),
  deleteControlImplementationAction: vi.fn(),
  refreshAnalystAssessmentAction: vi.fn(),
  releaseAssessmentAction: vi.fn(),
  saveAssessmentAction: vi.fn(),
  updateControlImplementationAction: vi.fn(),
  updateRiskAction: vi.fn(),
}));
const decisionMock = vi.hoisted(() => vi.fn());
vi.mock('./assessment-actions', () => actionMocks);
vi.mock('@/features/ai-assistance/ai-assistance-actions', () => ({ decideAiProposalsAction: decisionMock }));
/* Phase 16 (16-14): the risk curation and AI proposal actions the editor's cards and section send, and the router they refresh. */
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
const routerRefresh = vi.hoisted(() => vi.fn());
const routerPush = vi.hoisted(() => vi.fn());
const routerReplace = vi.hoisted(() => vi.fn((href: string) => { window.history.replaceState(window.history.state, '', href); }));
vi.mock('@/features/risk-curation/risk-curation-actions', () => curationActions);
/* Phase 17 (17-15): the response stage's actions, which the round panel and the on-demand card send. */
const responseActions = vi.hoisted(() => ({
  releaseForResponseAction: vi.fn(),
  closeResponseRoundAction: vi.fn(),
  nominateRiskOwnersAction: vi.fn(),
  /* 17-16: the rounds read once any round has opened, and the decisions on the responses. */
  readResponseRoundsAction: vi.fn(async () => ({ ok: true, data: { rounds: [] } })),
  decideResponseItemsAction: vi.fn(),
  /* 17-17: an analyst who takes part saves and submits their own response. */
  saveMyResponseAction: vi.fn(),
  submitMyResponseAction: vi.fn(),
}));
vi.mock('@/features/responses/response-actions', () => responseActions);
/* Phase 17.1 (17.1-13): the review and submission actions the Review and submit panel sends. */
const reviewActions = vi.hoisted(() => ({
  markReviewedAction: vi.fn(),
  undoReviewAction: vi.fn(),
  listPeerApproversAction: vi.fn(),
  setPeerApproverAction: vi.fn(),
  approveAsPeerAction: vi.fn(),
  submitFinalAssessmentAction: vi.fn(),
}));
vi.mock('@/features/review/review-actions', () => reviewActions);
/* Phase 17.1 (17.1-14): the analyst's acceptance actions the round panel, the approver sheet and the Risk form send. */
const acceptanceActions = vi.hoisted(() => ({
  readAcceptanceRoundsAction: vi.fn(),
  recallAcceptanceRoundAction: vi.fn(),
  setExecutiveApproversAction: vi.fn(),
  recordRiskDecisionsAction: vi.fn(),
}));
vi.mock('@/features/acceptance/acceptance-actions', () => acceptanceActions);
/* 17.2-13: the contest Server Actions, mocked so the raise form and the points panel load on demand in jsdom. */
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
vi.mock('next/navigation', () => ({
  usePathname: () => '/app/review/assessments/assessment%2Fid',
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
import { analystAcceptanceFacts } from '@/test/analyst-acceptance-fixtures';
import { RiskRatingBadge } from '@/components/csrm/risk-rating-badge';
import { RecordHeaderActionsProvider, RegisterRecordHeaderActions } from '@/components/csrm/record-header-actions';
import { AssessmentRecordHeader } from './assessment-record-header';
import {
  AssessmentEditor,
  AssessmentEditorSkeleton,
} from './assessment-editor';
import { ControlImplementationEditor } from './control-implementation-editor';
import { RiskEditor } from './risk-editor';
import { risksForwardHref } from '@/features/risk-table/risk-table-arrival';

const analyst = { documentId: 'bob-id', displayName: 'Bob Doe' };
const assessment: AnalystAssessmentDetail = {
  actor: 'analyst',
  released: false,
  // Plan 17-09 (D-06, D-10, D-13, D-37): the response stage, before any round.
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
  /*
   * Phase 17.1 (17.1-14): no acceptance round is open, so the editor is editable and Review and submit takes the place
   * release readiness held; the paused editor's cases build their own round.
   */
  ...analystAcceptanceFacts,
  releaseReadiness: {
    ready: true,
    requirements: [
      { scope: 'assessment', key: 'summary', label: 'Summary', state: 'met' },
      { scope: 'risk', key: 'riskStatement', label: 'Risk statement', state: 'met', riskNumber: 'RSK-0042', destination: 'risk-risk-1' },
    ],
  },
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

const searchOwners = vi.fn(async () => ({ ok: true as const, data: [analyst] }));

const releasedAssessment: AnalystAssessmentDetail = {
  ...assessment,
  released: true,
  assessmentStatus: 'approved',
  assessmentDate: '2026-08-30T02:00:00.000Z',
  approvalDate: '2026-08-30T02:00:00.000Z',
  approvedBy: analyst,
};

/** The served list item for risk-1 (D-34): names, not ids, for the system, asset and both owners. */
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

function definitionValue(term: string): HTMLElement {
  const terms = screen.getAllByText(term, { selector: 'dt' });
  expect(terms, `exactly one ${term} row`).toHaveLength(1);
  return terms[0]!.nextElementSibling as HTMLElement;
}

const applicableAc1 = { documentId: 'control-1', controlNumber: 'AC-1', name: 'Access control', framework: 'NIST SP 800-53' };
const applicableApp11 = {
  documentId: 'control-2',
  controlNumber: 'APP-11',
  name: 'APP-11 — Security of personal information',
  framework: 'Privacy Act 1988 — Australian Privacy Principles and Notifiable Data Breaches scheme',
};

const internetExposure: RiskType = { documentId: 'risk-type-1', name: 'Internet Exposure', description: null, applicableControls: [applicableAc1, applicableApp11] };

const searchControls = vi.fn(async () => ({ ok: true as const, data: [] }));

/** An active user who is on no Risk yet: the control owner search finds her (D-28, UAT-034). */
const zoe = { documentId: 'zoe-id', displayName: 'Zoe Owner' };

/** The control editor's options: the owner search, the Risk Type's applicable controls first, and the control search. */
const controlEditorOptions = {
  searchOwners,
  suggestedControls: {
    label: 'Applicable to Internet Exposure',
    items: [
      { documentId: 'control-1', name: 'AC-1 · Access control', detail: 'NIST SP 800-53' },
      { documentId: 'control-2', name: 'APP-11 · Security of personal information', detail: applicableApp11.framework },
    ],
  },
  searchControls,
};

type PickerRecord = { documentId: string; name: string };
type PickerSearchResult = { ok: true; data: readonly PickerRecord[] } | { ok: false; formError: string };

/** The originating request's selections, offered first in the system and asset pickers (D-30). */
const requestSystems = [{ documentId: 'system-1', name: 'Customer portal' }, { documentId: 'system-2', name: 'Payments gateway' }];
const requestAssets = [{ documentId: 'asset-1', name: 'Customer data' }, { documentId: 'asset-2', name: 'Card records' }];
const searchSystems = vi.fn(async (_input: { search: string }): Promise<PickerSearchResult> => ({ ok: true, data: [] }));
const searchAssets = vi.fn(async (_input: { search: string }): Promise<PickerSearchResult> => ({ ok: true, data: [] }));

/*
 * 18-17 (18-UI-SPEC §1.1): the record's layout renders the page header above the editor; the editor keeps its status
 * badge live there and the Overview places its header actions in it. These cases render that frame.
 */
const inRecordFrame = (editor: ReactNode, record: AnalystAssessmentDetail, actions?: ReactNode) => (
  <RecordHeaderActionsProvider>
    <AssessmentRecordHeader assessment={record} />
    {actions ? <RegisterRecordHeaderActions>{actions}</RegisterRecordHeaderActions> : null}
    {editor}
  </RecordHeaderActionsProvider>
);

const editorProps = {
  assessment,
  risks: [risk],
  riskTypes: [internetExposure],
  users: [analyst],
  requestSystems,
  requestAssets,
  // The served Risk list names each Risk's system and asset (D-30).
  relationLabels: { 'system-1': 'Customer portal', 'asset-1': 'Customer data' },
  searchOwners,
  searchSystems,
  searchAssets,
} as const;

/** The record each system or asset picker chooses when a test edits every field. */
const pickerChoices: Readonly<Record<string, string>> = {
  'Information system impacted': 'Payments gateway',
  'Information asset impacted': 'Card records',
};

const persistedOwner = { documentId: 'persisted-owner-id', displayName: 'Persisted inactive owner' };

const riskLabels = [
  'Issue statement', 'Risk statement', 'Risk category', 'Risk sub-category', 'Risk cause',
  'Potential impact', 'Risk type', 'Risk owner', 'Information system impacted',
  'Information asset impacted', 'Data classification', 'Inherent likelihood',
  'Highest inherent consequence', 'Inherent rating', 'Inherent rating rationale',
  'Residual likelihood', 'Highest residual consequence', 'Residual rating',
  'Residual rating rationale', 'Control effectiveness', 'Risk velocity', 'Identified date',
  'Target date', 'Closure date', 'Escalation details',
  'Comments', 'Risk communication date', 'Recommended treatment', 'Advice to the risk owner',
  'Suggested treatment owner (optional)', 'Suggested resolve date (optional)', 'Treatment status',
];
/* 17.1-14 (17.1-UI-SPEC §2.6; D-44): the exemption fields are no longer offered before release. */
const riskLabelFields = riskWritableFields.filter((field) => field !== 'isExempted' && field !== 'exemptionReviewDate');
const selectRiskLabels = riskLabels.filter((label) => label !== 'Risk owner' && label !== 'Suggested treatment owner (optional)');

const controlLabels = [
  'Control', 'Control owner', 'Control status', 'Effectiveness rating', 'Evidence',
  'Implementation due date', 'Implemented date', 'Review date',
];

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolver) => { resolve = resolver; });
  return { promise, resolve };
}

function DeferredView<T>({ promise, children }: { promise: Promise<T>; children: (value: T) => ReactNode }) {
  return children(use(promise));
}

describe('analyst assessment editor contract', () => {
  afterEach(() => vi.useRealTimers());
  beforeEach(() => {
    vi.clearAllMocks();
    searchOwners.mockResolvedValue({ ok: true, data: [analyst] });
    searchSystems.mockResolvedValue({ ok: true, data: [] });
    searchAssets.mockResolvedValue({ ok: true, data: [] });
    actionMocks.updateRiskAction.mockResolvedValue({ ok: true, data: risk });
    actionMocks.createRiskAction.mockResolvedValue({ ok: true, data: risk });
    actionMocks.updateControlImplementationAction.mockResolvedValue({ ok: true, data: implementation });
    actionMocks.createControlImplementationAction.mockResolvedValue({ ok: true, data: implementation });
    actionMocks.deleteControlImplementationAction.mockResolvedValue({ ok: true, data: undefined });
    actionMocks.saveAssessmentAction.mockResolvedValue({ ok: true, data: assessment });
    actionMocks.refreshAnalystAssessmentAction.mockResolvedValue({ ok: true, data: assessment });
  });

  it('renders icon-and-label semantics for every risk rating', () => {
    render(<div>{(['Low', 'Moderate', 'High', 'Critical'] as const).map((rating) => <RiskRatingBadge key={rating} rating={rating} />)}</div>);
    for (const rating of ['Low', 'Moderate', 'High', 'Critical']) {
      const badge = screen.getByText(rating).closest('[data-slot="badge"]');
      expect(badge?.querySelector('svg')).not.toBeNull();
    }
  });

  it('renders no page header of its own: the record frame holds it (18-17)', () => {
    const { container } = render(<AssessmentEditor {...editorProps} />);
    expect(container.querySelector('.page-header')).toBeNull();
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
  });

  it('shows no second page header in a state after the record frame read the assessment (framed)', () => {
    const framed = render(<AssessmentEditor framed state="error" />);
    expect(framed.container.querySelector('.page-header')).toBeNull();
    expect(screen.getByText('We couldn’t load this assessment')).toBeInTheDocument();
    framed.unmount();
    const unframed = render(<AssessmentEditor state="error" />);
    expect(unframed.container.querySelector('.page-header')).not.toBeNull();
  });

  it('shows the header status through the shared tinted badge and announces it politely', () => {
    const headerBadge = (root: HTMLElement) => root.querySelector<HTMLElement>('.page-header > [data-slot="badge"]');
    const inReview = render(inRecordFrame(<AssessmentEditor {...editorProps} />, assessment));
    const reviewBadge = headerBadge(inReview.container);
    expect(reviewBadge).toHaveTextContent('In review');
    expect(reviewBadge).toHaveAttribute('data-tone', 'warning');
    expect(reviewBadge).toHaveAttribute('data-variant', 'warning');
    expect(reviewBadge).toHaveAttribute('aria-live', 'polite');
    expect(reviewBadge?.querySelectorAll('svg')).toHaveLength(1);
    inReview.unmount();

    const releasedRecord = { ...assessment, assessmentStatus: 'approved', assessmentDate: '2026-08-30T02:00:00.000Z', approvalDate: '2026-08-30T02:00:00.000Z', approvedBy: analyst } as AnalystAssessmentDetail;
    const released = render(inRecordFrame(<AssessmentEditor {...editorProps} assessment={releasedRecord} />, releasedRecord));
    const releasedBadge = headerBadge(released.container);
    expect(releasedBadge).toHaveTextContent(/^Released$/);
    expect(releasedBadge).toHaveAttribute('data-tone', 'success');
    expect(releasedBadge).toHaveAttribute('aria-live', 'polite');
  });

  it('places a passed header action last in the header, after the status, and renders none by default', () => {
    const plain = render(inRecordFrame(<AssessmentEditor {...editorProps} />, assessment));
    // The record frame keeps its actions' outlet (display: contents), empty until a route places one.
    expect(plain.container.querySelector('.page-header-actions')).toBeEmptyDOMElement();
    plain.unmount();

    const { container } = render(inRecordFrame(<AssessmentEditor {...editorProps} />, assessment, <a href="/app/review/assessments/assessment-1/report">Print report</a>));
    const header = container.querySelector<HTMLElement>('.page-header')!;
    const actions = header.lastElementChild as HTMLElement;
    expect(actions).toHaveClass('page-header-actions');
    expect(within(actions).getByRole('link', { name: 'Print report' })).toBeInTheDocument();
    const badge = header.querySelector('[data-slot="badge"]')!;
    expect(badge.compareDocumentPosition(actions) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(actions).not.toContainElement(badge as HTMLElement);
  });

  /* Phase 17.2 (17.2-14; D-23; 17.2-UI-SPEC §9): `History` in the header from the gate on, never before it. */
  it('links History to the analyst history route from the gate on', () => {
    const before = render(inRecordFrame(<AssessmentEditor {...editorProps} />, assessment));
    expect(screen.queryByRole('link', { name: 'History' })).toBeNull();
    before.unmount();
    const shared = { ...assessment, stage: 'released-for-response' } as AnalystAssessmentDetail;
    render(inRecordFrame(<AssessmentEditor {...editorProps} assessment={shared} />, shared));
    const header = document.querySelector<HTMLElement>('.page-header')!;
    expect(within(header).getByRole('link', { name: 'History' })).toHaveAttribute('href', '/app/review/assessments/assessment%2Fid/history');
  });

  it('renders the analyst request link and shared read-only lifecycle context', () => {
    const { container } = render(<AssessmentEditor {...editorProps} />);

    expect(screen.getByRole('link', { name: 'RAR-2026-0042 · Customer portal security assessment' })).toHaveAttribute('href', '/app/review/requests/request-42');
    expect(screen.getByRole('heading', { name: 'Current lifecycle state: In review' })).toBeInTheDocument();
    expect(container.querySelectorAll('[aria-label="Risk assessment lifecycle"]')).toHaveLength(1);
  });

  it('exposes and edits every frozen Risk field with only add/update affordances', async () => {
    const view = render(<RiskEditor assessmentId="assessment/id" mode="edit" options={editorProps} risk={risk} searchOwners={searchOwners} />);
    for (const label of riskLabels) expect(screen.getByLabelText(label)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /remove risk/i })).not.toBeInTheDocument();

    for (const label of selectRiskLabels) {
      const field = screen.getByLabelText(label) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
      if (field instanceof HTMLInputElement && field.type === 'checkbox') fireEvent.click(field);
      else if (label === 'Recommended treatment') fireEvent.click(screen.getByRole('radio', { name: 'Recommend accepting' }));
      else if (pickerChoices[label]) {
        // The system and asset fields are record pickers (D-28): choose another record on the request.
        expect(field).toHaveAttribute('role', 'combobox');
        fireEvent.click(field);
        fireEvent.click(screen.getByRole('option', { name: pickerChoices[label] }));
      } else if (field instanceof HTMLSelectElement) {
        const next = [...field.options].map((option) => option.value).find((value) => value !== field.value) ?? '';
        fireEvent.change(field, { target: { value: next } });
      } else if (field instanceof HTMLInputElement && field.type === 'date') fireEvent.change(field, { target: { value: '2026-11-11' } });
      else fireEvent.change(field, { target: { value: `Updated ${label}` } });
    }
    await userEvent.click(screen.getByRole('button', { name: 'Save risk' }));
    await waitFor(() => expect(actionMocks.updateRiskAction).toHaveBeenCalledTimes(1));
    const update = actionMocks.updateRiskAction.mock.calls[0]?.[0];
    expect(update).toMatchObject({ assessmentId: 'assessment/id', riskId: 'risk-1' });
    expect(Object.keys(update.values).sort()).toEqual([...riskLabelFields].filter((field) => field !== 'riskOwner' && field !== 'treatmentOwner').sort());
    expect(update.values.treatmentAction).toBe('Accept');

    view.unmount();
    render(<RiskEditor assessmentId="assessment/id" mode="create" options={editorProps} searchOwners={searchOwners} />);
    fireEvent.change(screen.getByLabelText('Risk statement'), { target: { value: 'New contextual Risk' } });
    await userEvent.click(screen.getByRole('button', { name: 'Add risk' }));
    await waitFor(() => expect(actionMocks.createRiskAction).toHaveBeenCalledTimes(1));
  });

  it('hydrates every persisted Risk field after an editor remount', () => {
    // A legacy exemption review date with a time of day shows its UTC date (D-32).
    const persisted = { ...risk, exemptionReviewDate: '2026-10-15T13:45:00Z' };
    const view = render(<RiskEditor assessmentId="assessment/id" mode="edit" options={editorProps} risk={persisted} searchOwners={searchOwners} />);
    view.unmount();
    render(<RiskEditor assessmentId="assessment/id" mode="edit" options={editorProps} risk={persisted} searchOwners={searchOwners} />);
    for (const label of selectRiskLabels) {
      if (pickerChoices[label]) continue;
      const field = screen.getByLabelText(label) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
      if (field instanceof HTMLInputElement && field.type === 'checkbox') expect(field.checked).toBe(Boolean(persisted.isExempted));
      else if (label === 'Recommended treatment') expect(screen.getByRole('radio', { name: 'Recommend treating' })).toBeChecked();
      else expect(field).toHaveValue(String(persisted[riskLabelFields[riskLabels.indexOf(label)]!] ?? ''));
    }
    expect(screen.getAllByText(`Selected owner: ${analyst.displayName}`)).toHaveLength(2);
    expect(screen.getByText('Selected system: Customer portal')).toBeInTheDocument();
    expect(screen.getByText('Selected asset: Customer data')).toBeInTheDocument();
  });

  it('offers the request’s systems first and searches the whole inventory for the rest (D-28, D-30, UI-SPEC §13.1)', async () => {
    vi.useFakeTimers();
    searchSystems.mockResolvedValue({ ok: true, data: [{ documentId: 'system-2', name: 'Payments gateway' }, { documentId: 'system-26', name: 'Payroll ledger' }] });
    render(<RiskEditor assessmentId="assessment/id" mode="edit" options={editorProps} risk={risk} searchOwners={searchOwners} />);
    const optionNames = (group: HTMLElement) => within(group).getAllByRole('option').map((option) => option.getAttribute('aria-label'));

    const systemPicker = screen.getByRole('combobox', { name: 'Information system impacted' });
    // WR-303: the record already chosen is part of each picker's description.
    expect(systemPicker).toHaveAccessibleDescription('Search by name. Systems selected on the request come first. Selected system: Customer portal');
    expect(screen.getByRole('combobox', { name: 'Information asset impacted' })).toHaveAccessibleDescription('Search by name. Assets selected on the request come first. Selected asset: Customer data');
    expect(document.querySelector('select[name="informationSystemImpacted"], select[name="informationAssetImpacted"]')).toBeNull();

    fireEvent.click(systemPicker);
    expect(optionNames(screen.getByRole('group', { name: 'On this request' }))).toEqual(['Customer portal', 'Payments gateway']);
    expect(searchSystems).not.toHaveBeenCalled();

    fireEvent.change(systemPicker, { target: { value: 'pay' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    expect(searchSystems).toHaveBeenCalledWith({ search: 'pay' });
    // The request's own match stays in its group; the server's copy of it is not listed twice.
    expect(optionNames(screen.getByRole('group', { name: 'On this request' }))).toEqual(['Payments gateway']);
    expect(optionNames(screen.getByRole('group', { name: 'Other information systems' }))).toEqual(['Payroll ledger']);
  });

  it('says when a system or asset search fills its page or finds nothing (UI-SPEC §13.1)', async () => {
    vi.useFakeTimers();
    searchSystems.mockResolvedValue({ ok: true, data: Array.from({ length: 25 }, (_, index) => ({ documentId: `system-page-${index + 1}`, name: `Server ${index + 1}` })) });
    render(<RiskEditor assessmentId="assessment/id" mode="edit" options={editorProps} risk={risk} searchOwners={searchOwners} />);
    const systemPicker = screen.getByRole('combobox', { name: 'Information system impacted' });

    fireEvent.change(systemPicker, { target: { value: 'Server' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    expect(screen.getByText('Showing the first 25 matches. Keep typing to narrow the list.')).toBeInTheDocument();

    searchSystems.mockResolvedValue({ ok: true, data: [] });
    fireEvent.change(systemPicker, { target: { value: 'Zebra' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    expect(screen.getByText('No matching information systems. Try another name.')).toBeInTheDocument();

    fireEvent.keyDown(systemPicker, { key: 'Escape' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Information asset impacted' }), { target: { value: 'Zebra' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    expect(searchAssets).toHaveBeenCalledWith({ search: 'Zebra' });
    expect(screen.getByText('No matching information assets. Try another name.')).toBeInTheDocument();
  });

  it('names the chosen system and asset from the request, then the served Risk list, never an id (D-30)', () => {
    const view = render(<RiskEditor assessmentId="assessment/id" mode="edit" options={editorProps} risk={risk} searchOwners={searchOwners} />);
    expect(screen.getByText('Selected system: Customer portal')).toBeInTheDocument();
    expect(screen.getByText('Selected asset: Customer data')).toBeInTheDocument();
    view.unmount();

    const farRisk = { ...risk, informationSystemImpacted: 'system-far', informationAssetImpacted: 'asset-gone' };
    render(<RiskEditor assessmentId="assessment/id" mode="edit" options={{ ...editorProps, relationLabels: { 'system-far': 'Archive server' } }} risk={farRisk} searchOwners={searchOwners} />);
    expect(screen.getByText('Selected system: Archive server')).toBeInTheDocument();
    expect(screen.getByText('Selected asset: Name not available')).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('system-far');
    expect(document.body.textContent).not.toContain('asset-gone');
  });

  it('chooses a system found by typing and saves only that change (D-28)', async () => {
    vi.useFakeTimers();
    searchSystems.mockResolvedValue({ ok: true, data: [{ documentId: 'system-26', name: 'Picker proof 26' }] });
    render(<RiskEditor assessmentId="assessment/id" mode="edit" options={editorProps} risk={risk} searchOwners={searchOwners} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Information system impacted' }), { target: { value: 'Picker proof 26' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    fireEvent.click(screen.getByRole('option', { name: 'Picker proof 26' }));
    expect(screen.getByText('Selected system: Picker proof 26')).toBeInTheDocument();

    vi.useRealTimers();
    await userEvent.click(screen.getByRole('button', { name: 'Save risk' }));
    await waitFor(() => expect(actionMocks.updateRiskAction).toHaveBeenCalledWith({ assessmentId: 'assessment/id', riskId: 'risk-1', values: { informationSystemImpacted: 'system-26' }, bases: { informationSystemImpacted: 'system-1' } }));
  });

  /* 18-17 (W-4): 'keeps a searched system’s name after adding a Risk refreshes the editor (D-30)' retired: the Overview's Add Risk left with the cards; a new risk is a new row of Risks. Covered by this file › 'analyst assessment editor contract' › 'chooses a system found by typing and saves only that change (D-28)', and cell-editors.test.tsx › 'Risk Type, the impacted system and the impacted asset open the record picker, committing the name and the id'. */

  it('wires both owner pickers to the injected action and retains persisted labels outside search results', async () => {
    vi.useFakeTimers();
    const persistedRisk = { ...risk, riskOwner: persistedOwner.documentId, treatmentOwner: persistedOwner.documentId };
    const view = render(<RiskEditor assessmentId="assessment/id" mode="edit" options={{ ...editorProps, users: [persistedOwner] }} risk={persistedRisk} searchOwners={searchOwners} />);

    expect(screen.getAllByText(`Selected owner: ${persistedOwner.displayName}`)).toHaveLength(2);
    fireEvent.change(screen.getByRole('combobox', { name: 'Risk owner' }), { target: { value: 'Bob' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    expect(searchOwners).toHaveBeenCalledWith({ search: 'Bob' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Suggested treatment owner (optional)' }), { target: { value: 'Bob' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    expect(searchOwners).toHaveBeenCalledTimes(2);

    view.unmount();
    render(<RiskEditor assessmentId="assessment/id" mode="edit" options={{ ...editorProps, users: [persistedOwner] }} risk={persistedRisk} searchOwners={async () => ({ ok: true, data: [] })} />);
    expect(screen.getAllByText(`Selected owner: ${persistedOwner.displayName}`)).toHaveLength(2);
  });

  it('retains a searched owner outside initial options and submits its documentId', async () => {
    vi.useFakeTimers();
    const searchedOwner = { documentId: 'searched-owner-id', displayName: 'Zoe Owner' };
    searchOwners.mockResolvedValue({ ok: true, data: [searchedOwner] });
    render(<RiskEditor assessmentId="assessment/id" mode="edit" options={editorProps} risk={risk} searchOwners={searchOwners} />);
    const picker = screen.getByRole('combobox', { name: 'Risk owner' });
    fireEvent.change(picker, { target: { value: 'Zoe' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    await act(async () => {});
    fireEvent.click(screen.getByRole('option', { name: 'Zoe Owner' }));
    expect(screen.getByText('Selected owner: Zoe Owner')).toBeInTheDocument();
    vi.useRealTimers();
    await userEvent.click(screen.getByRole('button', { name: 'Save risk' }));
    await waitFor(() => expect(actionMocks.updateRiskAction).toHaveBeenCalledWith({ assessmentId: 'assessment/id', riskId: 'risk-1', values: { riskOwner: searchedOwner.documentId }, bases: { riskOwner: 'bob-id' } }));
  });

  /* 18-17 (W-4): 'retains a searched owner label after creating a Risk refreshes and remounts its editor' retired: the Overview's Add Risk left with the cards. Covered by this file › 'analyst assessment editor contract' › 'retains a searched owner outside initial options and submits its documentId', and cell-editors.test.tsx › 'a person comes from the hardened search and shows by name'. */






  /* 17.1-14 (17.1-UI-SPEC §2.6; D-44; UI-D17): the exemption is the executive's, written only at release. */
  it('offers no exemption field on an unreleased assessment and sends none with a save', async () => {
    render(<RiskEditor assessmentId="assessment/id" mode="edit" options={editorProps} risk={{ ...risk, isExempted: null, exemptionReviewDate: '2026-10-15T13:45:00Z' }} searchOwners={searchOwners} />);
    expect(screen.queryByLabelText('Exempted')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Exemption review date')).not.toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText('Risk statement'));
    await userEvent.type(screen.getByLabelText('Risk statement'), 'Updated risk statement');
    await userEvent.click(screen.getByRole('button', { name: 'Save risk' }));
    await waitFor(() => expect(actionMocks.updateRiskAction).toHaveBeenCalledWith({ assessmentId: 'assessment/id', riskId: 'risk-1', values: { riskStatement: 'Updated risk statement' }, bases: { riskStatement: 'Attackers may compromise the portal.' } }));
  });

  /* 17.1-14 (17.1-UI-SPEC §2.6, "Voice"; D-20, D-66; Pitfall 17): the analyst recommends a treatment and never decides. */
  it('words the treatment as the analyst’s recommendation', async () => {
    render(<RiskEditor assessmentId="assessment/id" mode="edit" options={editorProps} risk={risk} searchOwners={searchOwners} />);
    const group = screen.getByRole('radiogroup', { name: 'Recommended treatment' });
    expect(within(group).getByRole('radio', { name: 'Recommend treating' })).toBeChecked();
    expect(within(group).getByRole('radio', { name: 'Recommend accepting' })).not.toBeChecked();
    expect(screen.getByRole('textbox', { name: 'Advice to the risk owner' })).toHaveAccessibleDescription('For treating, what to do. For accepting, why the risk can be retained. The risk owner sees this with your recommendation.');
    expect(screen.getByRole('combobox', { name: 'Suggested treatment owner (optional)' })).toBeInTheDocument();
    expect(screen.getByLabelText('Suggested resolve date (optional)')).toHaveAttribute('type', 'date');
    expect(screen.getByText('Target date', { selector: 'span' })).toHaveTextContent(/^Target date$/);
    for (const old of ['Treatment action', 'Treatment plan', 'Treatment owner', 'Treatment resolve date']) expect(screen.queryByLabelText(old)).not.toBeInTheDocument();
    await userEvent.click(within(group).getByRole('radio', { name: 'Recommend accepting' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save risk' }));
    await waitFor(() => expect(actionMocks.updateRiskAction).toHaveBeenCalledWith({ assessmentId: 'assessment/id', riskId: 'risk-1', values: { treatmentAction: 'Accept' }, bases: { treatmentAction: 'Treat' } }));
  });

  it('exposes exactly the contextual ControlImplementation fields and add/update/remove actions', async () => {
    const view = render(<ControlImplementationEditor assessmentId="assessment/id" implementation={implementation} mode="edit" options={controlEditorOptions} riskId="risk-1" />);
    for (const label of controlLabels) expect(screen.getByLabelText(label)).toBeInTheDocument();
    expect(screen.queryByLabelText('Control number')).not.toBeInTheDocument();

    for (const label of controlLabels) {
      const field = screen.getByLabelText(label) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
      if (label === 'Control') {
        // The Control field is the record picker (D-28): choose another applicable control from it.
        expect(field).toHaveAttribute('role', 'combobox');
        fireEvent.click(field);
        fireEvent.click(screen.getByRole('option', { name: 'APP-11 · Security of personal information' }));
      } else if (label === 'Control owner') {
        // The control owner is chosen with the owner search over every active user (D-28).
        expect(field).toHaveAttribute('role', 'combobox');
        searchOwners.mockResolvedValueOnce({ ok: true, data: [zoe] });
        await searchAfterPause(field, 'Zoe');
        fireEvent.click(screen.getByRole('option', { name: 'Zoe Owner' }));
      } else if (field instanceof HTMLSelectElement) {
        const next = [...field.options].map((option) => option.value).find((value) => value !== field.value) ?? '';
        fireEvent.change(field, { target: { value: next } });
      } else if (field instanceof HTMLInputElement && field.type === 'date') fireEvent.change(field, { target: { value: '2026-11-11' } });
      else fireEvent.change(field, { target: { value: `Updated ${label}` } });
    }
    await userEvent.click(screen.getByRole('button', { name: 'Save mitigation control' }));
    await waitFor(() => expect(actionMocks.updateControlImplementationAction).toHaveBeenCalledTimes(1));
    expect(Object.keys(actionMocks.updateControlImplementationAction.mock.calls[0]?.[0].values).sort()).toEqual([...controlImplementationWritableFields].sort());

    await userEvent.click(screen.getByRole('button', { name: 'Remove mitigation control' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remove mitigation control' }));
    await waitFor(() => expect(actionMocks.deleteControlImplementationAction).toHaveBeenCalledWith({
      assessmentId: 'assessment/id', implementationId: 'implementation-1',
    }));

    view.unmount();
    render(<ControlImplementationEditor assessmentId="assessment/id" mode="create" options={controlEditorOptions} riskId="risk-1" />);
    fireEvent.click(screen.getByRole('combobox', { name: 'Control' }));
    fireEvent.click(screen.getByRole('option', { name: 'AC-1 · Access control' }));
    await userEvent.click(screen.getByRole('button', { name: 'Add mitigation control' }));
    await waitFor(() => expect(actionMocks.createControlImplementationAction).toHaveBeenCalledTimes(1));
    expect(actionMocks.createControlImplementationAction.mock.calls[0]?.[0].values.control).toBe('control-1');
  });

  it('keeps unchanged Risk and ControlImplementation edits local while submitting changed fields only', async () => {
    const riskView = render(<RiskEditor assessmentId="assessment/id" mode="edit" options={editorProps} risk={risk} searchOwners={searchOwners} />);
    const saveRisk = screen.getByRole('button', { name: 'Save risk' });
    await userEvent.click(saveRisk);
    expect(actionMocks.updateRiskAction).not.toHaveBeenCalled();
    expect(await screen.findByRole('status')).toHaveTextContent('No changes to save.');
    expect(saveRisk).toHaveFocus();

    await userEvent.clear(screen.getByLabelText('Risk statement'));
    await userEvent.type(screen.getByLabelText('Risk statement'), 'Updated risk statement');
    await userEvent.click(saveRisk);
    await waitFor(() => expect(actionMocks.updateRiskAction).toHaveBeenCalledTimes(1));
    expect(actionMocks.updateRiskAction).toHaveBeenLastCalledWith({
      assessmentId: 'assessment/id',
      riskId: 'risk-1',
      values: { riskStatement: 'Updated risk statement' },
      // 18-15 (D-14): every save sends the value each changed field was edited from.
      bases: { riskStatement: 'Attackers may compromise the portal.' },
    });

    riskView.unmount();
    render(<ControlImplementationEditor assessmentId="assessment/id" implementation={implementation} mode="edit" options={controlEditorOptions} riskId="risk-1" />);
    const saveControl = screen.getByRole('button', { name: 'Save mitigation control' });
    await userEvent.click(saveControl);
    expect(actionMocks.updateControlImplementationAction).not.toHaveBeenCalled();
    expect(await screen.findByRole('status')).toHaveTextContent('No changes to save.');
    expect(saveControl).toHaveFocus();

    await userEvent.clear(screen.getByLabelText('Evidence'));
    await userEvent.type(screen.getByLabelText('Evidence'), 'Updated control evidence');
    await userEvent.click(saveControl);
    await waitFor(() => expect(actionMocks.updateControlImplementationAction).toHaveBeenCalledTimes(1));
    expect(actionMocks.updateControlImplementationAction).toHaveBeenLastCalledWith({
      assessmentId: 'assessment/id',
      implementationId: 'implementation-1',
      values: { evidence: 'Updated control evidence' },
    });
  });

  /* 18-17 (W-4): 'offers the Risk Type’s applicable controls first in a searchable Control picker, never a native select (D-28, D-31)' moved to risk-sheet-cards.test.tsx › 'the Risk form and mitigation controls on the sheet (moved from the Overview, 18-17 W-4)' › 'offers the Risk Type’s applicable controls first in a searchable Control picker, never a native select (D-28, D-31)'. */

  it('shows the required control message under the picker, named by the input (UI-SPEC §13.1)', async () => {
    actionMocks.createControlImplementationAction.mockResolvedValueOnce({
      ok: false,
      fieldErrors: { control: ['Choose a control.'] },
      formError: 'Check the assessment details and try again.',
    });
    render(<ControlImplementationEditor assessmentId="assessment/id" mode="create" options={controlEditorOptions} riskId="risk-1" />);
    await userEvent.click(screen.getByRole('button', { name: 'Add mitigation control' }));

    const message = await screen.findByText('Choose a control.');
    const input = screen.getByRole('combobox', { name: 'Control' });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input.getAttribute('aria-describedby')?.split(' ')).toContain(message.closest('[id]')!.id);
    expect(input).toHaveAccessibleDescription(expect.stringContaining('Choose a control.'));
  });

  it('says removing a mitigation control keeps the control in the library (UI-SPEC §13.5)', async () => {
    render(<ControlImplementationEditor assessmentId="assessment/id" implementation={implementation} mode="edit" options={controlEditorOptions} riskId="risk-1" />);
    await userEvent.click(screen.getByRole('button', { name: 'Remove mitigation control' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('This removes the control from this Risk. The control stays in the library.');
  });

  /* 18-17 (W-4): 'hands the page’s control search to each Control picker' moved to risk-sheet-cards.test.tsx › 'the Risk form and mitigation controls on the sheet (moved from the Overview, 18-17 W-4)' › 'hands the page’s control search to each Control picker'. */

  it('reads an existing mitigation control’s choice from its served summary, or Control not found, never an id (D-30, D-36)', () => {
    const view = render(<ControlImplementationEditor assessmentId="assessment/id" implementation={implementation} mode="edit" options={controlEditorOptions} riskId="risk-1" />);
    expect(screen.getByText('Selected control: AC-1 · Access control')).toBeInTheDocument();
    view.unmount();

    render(<ControlImplementationEditor assessmentId="assessment/id" implementation={{ ...implementation, control: 'control-gone', controlSummary: null }} mode="edit" options={controlEditorOptions} riskId="risk-1" />);
    expect(screen.getByText('Selected control: Control not found')).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('control-gone');
  });

  /* 18-17 (W-4): 'shows a released Risk through the shared read-only component with h3 groups (D-34, UI-SPEC §15.2)' moved to risk-sheet-cards.test.tsx › 'a released Risk on the sheet (moved from the Overview, 18-17 W-4)' › 'shows a released Risk through the shared read-only component with h3 groups (D-34, UI-SPEC §15.2)'. */

  /* 18-17 (W-4): 'names a released Risk’s owners, system and asset from the loaded labels when no list item is served' moved to risk-sheet-cards.test.tsx › 'a released Risk on the sheet (moved from the Overview, 18-17 W-4)' › 'names a released Risk’s owners, system and asset from the loaded labels when no list item is served'. */

  it('offers mutation only to an unreleased draft or in-review assessment, from the shared zod-free predicate', () => {
    expect(canMutateAssessment(assessment)).toBe(true);
    expect(canMutateAssessment({ ...assessment, assessmentStatus: 'draft' })).toBe(true);
    expect(canMutateAssessment(releasedAssessment)).toBe(false);
    expect(canMutateAssessment({ ...assessment, assessmentStatus: 'closed' })).toBe(false);
    expect(canMutateAssessment({ ...assessment, approvalDate: '2026-08-30T02:00:00.000Z' })).toBe(false);

    const route = readFileSync(resolve(process.cwd(), 'app/(app)/app/review/assessments/[documentId]/(record)/page.tsx'), 'utf8');
    expect(route).toContain('canMutateAssessment');
    expect(route).toContain('listAssessmentRisks');
    expect(route).toContain('riskListItems=');
    // D-28: the page no longer loads the whole control library.
    expect(route).not.toContain('listControls');
    expect(route).not.toContain('controls=');
  });

  it('renders deliberate safe states and never mutates released or partial release facts', () => {
    const { rerender } = render(<AssessmentEditor state="permission" />);
    expect(screen.getByRole('alert')).toHaveTextContent('permission');
    rerender(<AssessmentEditor state="error" />);
    expect(screen.getByRole('alert')).toHaveTextContent('couldn’t load');
    rerender(<AssessmentEditor state="empty" />);
    expect(screen.getByText('No assessment details are available')).toBeInTheDocument();

    rerender(<AssessmentEditor {...editorProps} assessment={{ ...assessment, assessmentStatus: 'approved', assessmentDate: '2026-08-30T02:00:00.000Z', approvalDate: '2026-08-30T02:00:00.000Z', approvedBy: analyst }} />);
    expect(screen.queryByRole('button', { name: /save|add|remove|release/i })).not.toBeInTheDocument();

    rerender(<AssessmentEditor {...editorProps} assessment={{ ...assessment, approvalDate: '2026-08-30T02:00:00.000Z' }} />);
    expect(screen.queryByRole('button', { name: /save|add|remove|release/i })).not.toBeInTheDocument();
  });

  it('shows a concrete skeleton before the deferred detail read resolves and a synchronous route shell', async () => {
    const result = deferred<typeof editorProps>();
    await act(async () => { render(<Suspense fallback={<AssessmentEditorSkeleton />}><DeferredView promise={result.promise}>{(props) => <AssessmentEditor {...props} />}</DeferredView></Suspense>); });
    expect(screen.getByRole('status', { name: 'Loading risk assessment editor' })).toBeInTheDocument();

    const route = readFileSync(resolve(process.cwd(), 'app/(app)/app/review/assessments/[documentId]/(record)/page.tsx'), 'utf8');
    expect(route).toContain('<Suspense fallback={<AssessmentEditorSkeleton />}>');
    // 18-17: the record's one cached analyst read (readAnalystAssessmentRecord = cache(getAnalystAssessment)).
    expect(route).toContain('readAnalystAssessmentRecord');
    expect(route).toContain('searchActiveUsersAction');
    expect(route).toContain('searchOwners={searchActiveUsersAction}');
    expect(route).toContain('searchControls={searchControlsAction}');
    expect(route).toContain('notFound()');
    expect(route).toMatch(/export default function/);
    expect(route).not.toMatch(/export default async function/);
  });

  it('reads the request and the served Risk list for the system and asset pickers, never an inventory page (D-28, D-30)', () => {
    const route = readFileSync(resolve(process.cwd(), 'app/(app)/app/review/assessments/[documentId]/(record)/page.tsx'), 'utf8');
    expect(route).not.toMatch(/listInformationSystems|listInformationAssets/);
    expect(route).toContain('getRequest(');
    expect(route).toContain('listAssessmentRisks(');
    expect(route).toContain('requestSystems=');
    expect(route).toContain('requestAssets=');
    expect(route).toContain('relationLabels=');
    expect(route).toContain('searchSystems={searchInformationSystemsAction}');
    expect(route).toContain('searchAssets={searchInformationAssetsAction}');
  });
});

describe('the control owner and save confirmations (D-28, D-33, UI-SPEC §13.2 and §13.4)', () => {
  // 01:00:05 UTC is 11:00 am in Sydney, so each confirmation reads a known local time (D-19).
  const savedAt = new Date('2026-09-28T01:00:05.000Z');
  const inSydney = (node: ReactNode) => <TimeZoneProvider zone="Australia/Sydney">{node}</TimeZoneProvider>;
  /** The action row a Save button sits in, where its confirmation shows (X-1). */
  const actionRow = (button: HTMLElement) => {
    const row = button.closest<HTMLElement>('[data-slot="form-actions"]');
    expect(row, 'the Save button sits in a form action row').not.toBeNull();
    return row!;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(savedAt);
    searchOwners.mockResolvedValue({ ok: true, data: [zoe] });
    actionMocks.updateRiskAction.mockResolvedValue({ ok: true, data: risk });
    actionMocks.createRiskAction.mockResolvedValue({ ok: true, data: risk });
    actionMocks.updateControlImplementationAction.mockResolvedValue({ ok: true, data: implementation });
    actionMocks.createControlImplementationAction.mockResolvedValue({ ok: true, data: implementation });
    actionMocks.saveAssessmentAction.mockResolvedValue({ ok: true, data: assessment });
    // The refreshed assessment still holds its Risk, so a save's refresh keeps the Risk card on the page.
    actionMocks.refreshAnalystAssessmentAction.mockResolvedValue({ ok: true, data: { ...assessment, risks: [risk] } });
  });
  afterEach(() => vi.useRealTimers());

  it('seeds the control owner from the served owner and chooses any active user by search (D-28, UAT-034)', async () => {
    render(<ControlImplementationEditor assessmentId="assessment/id" implementation={implementation} mode="edit" options={controlEditorOptions} riskId="risk-1" />);
    const owner = screen.getByRole('combobox', { name: 'Control owner' });
    expect(owner.tagName).toBe('INPUT');
    expect(screen.getByText('Selected owner: Bob Doe')).toBeInTheDocument();
    expect(document.querySelector('select[name="controlOwner"]')).toBeNull();

    await searchAfterPause(owner, 'Zo');
    await userEvent.click(screen.getByRole('option', { name: 'Zoe Owner' }));
    expect(searchOwners).toHaveBeenLastCalledWith({ search: 'Zo' });
    expect(screen.getByText('Selected owner: Zoe Owner')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save mitigation control' }));
    await waitFor(() => expect(actionMocks.updateControlImplementationAction).toHaveBeenCalledWith({
      assessmentId: 'assessment/id', implementationId: 'implementation-1', values: { controlOwner: 'zoe-id' },
    }));
  });

  /* 18-17 (W-4): 'hands the page’s owner search to every Control owner picker, never a list of names already on the Risk' moved to risk-sheet-cards.test.tsx › 'the Risk form and mitigation controls on the sheet (moved from the Overview, 18-17 W-4)' › 'hands the page’s owner search to every Control owner picker, never a list of names already on the Risk'. */

  it('confirms a saved Risk beside Save risk with the local time, and clears it on the next change', async () => {
    render(inSydney(<RiskEditor assessmentId="assessment/id" mode="edit" options={editorProps} risk={risk} searchOwners={searchOwners} />));
    const save = screen.getByRole('button', { name: 'Save risk' });
    expect(within(actionRow(save)).getByRole('status')).toBeEmptyDOMElement();

    await userEvent.type(screen.getByLabelText('Comments'), ' Reviewed.');
    await userEvent.click(save);
    const status = within(actionRow(save)).getByRole('status');
    await waitFor(() => expect(status).toHaveTextContent(/^Risk saved at 11:00 am$/));
    expect(status.querySelector('svg')).toHaveClass('text-success');
    expect(status.querySelector('time')).toHaveAttribute('dateTime', savedAt.toISOString());

    await userEvent.type(screen.getByLabelText('Comments'), ' Again.');
    expect(within(actionRow(save)).getByRole('status')).toBeEmptyDOMElement();
  });

  it('says No changes to save. in the same region, with no icon', async () => {
    render(inSydney(<RiskEditor assessmentId="assessment/id" mode="edit" options={editorProps} risk={risk} searchOwners={searchOwners} />));
    const save = screen.getByRole('button', { name: 'Save risk' });
    await userEvent.click(save);
    const status = within(actionRow(save)).getByRole('status');
    expect(status).toHaveTextContent(/^No changes to save\.$/);
    expect(status.querySelector('svg')).toBeNull();
    expect(actionMocks.updateRiskAction).not.toHaveBeenCalled();
  });

  it('keeps the Risk not saved alert and shows no confirmation when a save fails', async () => {
    render(inSydney(<RiskEditor assessmentId="assessment/id" mode="edit" options={editorProps} risk={risk} searchOwners={searchOwners} />));
    const save = screen.getByRole('button', { name: 'Save risk' });
    await userEvent.type(screen.getByLabelText('Comments'), ' Reviewed.');
    await userEvent.click(save);
    await waitFor(() => expect(within(actionRow(save)).getByRole('status')).toHaveTextContent('Risk saved at'));

    // A real change: the saved comment is now the baseline, so an unchanged save would send nothing (CR-201).
    actionMocks.updateRiskAction.mockResolvedValueOnce({ ok: false, formError: 'The assessment service is unavailable. Please try again later.' });
    await userEvent.type(screen.getByLabelText('Comments'), ' Again.');
    await userEvent.click(save);
    expect(await screen.findByText('Risk not saved')).toBeInTheDocument();
    expect(within(actionRow(save)).getByRole('status')).toBeEmptyDOMElement();
  });

  it('confirms a saved mitigation control beside its Save button, clears it on the next change, and clears it on failure', async () => {
    render(inSydney(<ControlImplementationEditor assessmentId="assessment/id" implementation={implementation} mode="edit" options={controlEditorOptions} riskId="risk-1" />));
    const save = screen.getByRole('button', { name: 'Save mitigation control' });
    await userEvent.type(screen.getByLabelText('Evidence'), ' Verified.');
    await userEvent.click(save);
    await waitFor(() => expect(within(actionRow(save)).getByRole('status')).toHaveTextContent(/^Mitigation control saved at 11:00 am$/));

    await userEvent.type(screen.getByLabelText('Evidence'), ' Again.');
    expect(within(actionRow(save)).getByRole('status')).toBeEmptyDOMElement();

    actionMocks.updateControlImplementationAction.mockResolvedValueOnce({ ok: false, formError: 'The assessment service is unavailable. Please try again later.' });
    await userEvent.click(save);
    expect(await screen.findByText('Mitigation control not changed')).toBeInTheDocument();
    expect(within(actionRow(save)).getByRole('status')).toBeEmptyDOMElement();
  });

  it('confirms saved assessment details beside Save assessment, and keeps Assessment not saved on failure', async () => {
    render(inSydney(<AssessmentEditor {...editorProps} />));
    const save = screen.getByRole('button', { name: 'Save assessment' });
    await userEvent.type(screen.getByLabelText('Summary'), ' Reviewed.');
    await userEvent.click(save);
    await waitFor(() => expect(within(actionRow(save)).getByRole('status')).toHaveTextContent(/^Assessment details saved at 11:00 am$/));

    await userEvent.type(screen.getByLabelText('Summary'), ' Again.');
    expect(within(actionRow(save)).getByRole('status')).toBeEmptyDOMElement();

    actionMocks.saveAssessmentAction.mockResolvedValueOnce({ ok: false, formError: 'Check the assessment details and try again.' });
    await userEvent.click(save);
    expect(await screen.findByText('Assessment not saved')).toBeInTheDocument();
    expect(within(actionRow(save)).getByRole('status')).toBeEmptyDOMElement();
  });

  it('sends nothing for unchanged assessment details and says No changes to save. in the same region (UI-SPEC §13.4)', async () => {
    render(inSydney(<AssessmentEditor {...editorProps} />));
    const save = screen.getByRole('button', { name: 'Save assessment' });
    await userEvent.click(save);
    const status = within(actionRow(save)).getByRole('status');
    await waitFor(() => expect(status).toHaveTextContent(/^No changes to save\.$/));
    expect(status.querySelector('svg')).toBeNull();
    expect(actionMocks.saveAssessmentAction).not.toHaveBeenCalled();
    expect(actionMocks.refreshAnalystAssessmentAction).not.toHaveBeenCalled();
    expect(save).toHaveFocus();

    // A change undone before saving is still no change; the next real change saves and confirms.
    await userEvent.type(screen.getByLabelText('Summary'), ' X');
    await userEvent.type(screen.getByLabelText('Summary'), '{Backspace}{Backspace}');
    await userEvent.click(save);
    await waitFor(() => expect(within(actionRow(save)).getByRole('status')).toHaveTextContent(/^No changes to save\.$/));
    expect(actionMocks.saveAssessmentAction).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText('Summary'), ' Reviewed.');
    await userEvent.click(save);
    await waitFor(() => expect(within(actionRow(save)).getByRole('status')).toHaveTextContent(/^Assessment details saved at 11:00 am$/));
    expect(actionMocks.saveAssessmentAction).toHaveBeenCalledTimes(1);
  });

  it('reads empty stored details as unchanged, so an untouched form with blank choices and no date sends nothing', async () => {
    const blank = { ...assessment, summary: null, overallRating: null, overallControlEffectiveness: null, recommendationsSummary: null, overallRiskRationale: null, nextReviewDate: null };
    render(inSydney(<AssessmentEditor {...editorProps} assessment={blank} />));
    const save = screen.getByRole('button', { name: 'Save assessment' });
    await userEvent.click(save);
    await waitFor(() => expect(within(actionRow(save)).getByRole('status')).toHaveTextContent(/^No changes to save\.$/));
    expect(actionMocks.saveAssessmentAction).not.toHaveBeenCalled();
  });

  it('still saves an unchanged drafted assessment, because that save records the analyst’s review (D-13)', async () => {
    render(inSydney(<AssessmentEditor {...editorProps} assessment={{ ...assessment, assessmentStatus: 'draft' }} />));
    const save = screen.getByRole('button', { name: 'Save assessment' });
    await userEvent.click(save);
    await waitFor(() => expect(actionMocks.saveAssessmentAction).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(within(actionRow(save)).getByRole('status')).toHaveTextContent(/^Assessment details saved at 11:00 am$/));
  });

  /* 18-17 (W-4): 'confirms an added Risk on its new card and returns focus to Add Risk (UI-SPEC §13.4)' retired: the Overview's Add Risk left with the cards. Covered by risk-table-domain.test.ts › 'rows: Add row, Duplicate and Remove new row (§3.7; D-16)' › 'saves a new row’s typed cells as its create, never as an update', and risk-table-saving.test.tsx › 'the save’s Undo saves the inverse, and newer saves conflict rather than being overwritten (§3.4; D-15)' › 'a save that created two risks says they stay if the save is undone'. */

  /* 18-17 (W-4): 'confirms an added mitigation control on its form and returns focus to that Risk’s Add mitigation control' moved to risk-sheet-cards.test.tsx › 'the Risk form and mitigation controls on the sheet (moved from the Overview, 18-17 W-4)' › 'confirms an added mitigation control on its form and returns focus to that Risk’s Add mitigation control'. */

});

describe('readiness-gated release', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  /* 17.1-14: the release readiness card and its interim release control are retired; the round panel replaces them (§5.1). */
  /*
   * Walk D13(a) (12-UI-SPEC §10.2): Strapi still projects release readiness for a record that can no longer change, with
   * its assessment status outstanding because it is no longer in review. A released or closed record presents no
   * release requirement at all: release is behind it, and the alert above says why the record is read-only.
   */
  it('presents no release requirement once the assessment can no longer change', () => {
    const servedAfterRelease = {
      ready: false,
      requirements: [
        { scope: 'assessment' as const, key: 'assessmentStatus', label: 'Assessment status', state: 'outstanding' as const },
        { scope: 'assessment' as const, key: 'summary', label: 'Assessment summary', state: 'met' as const },
        { scope: 'risk' as const, key: 'riskStatement', label: 'Risk statement', state: 'met' as const, riskNumber: 'RSK-0042', destination: 'risk-risk-1' },
      ],
    };
    for (const [status, notice] of [['approved', 'Assessment released'], ['closed', 'Assessment is read-only']] as const) {
      const view = render(<AssessmentEditor {...editorProps} assessment={{ ...releasedAssessment, assessmentStatus: status, releaseReadiness: servedAfterRelease }} riskListItems={[riskListItem]} />);
      expect(screen.getByText(notice), status).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Release readiness' }), status).not.toBeInTheDocument();
      expect(screen.queryByText(/release requirements (are )?met/), status).not.toBeInTheDocument();
      expect(screen.queryByRole('list', { name: /release requirements/i }), status).not.toBeInTheDocument();
      expect(screen.queryByText('Outstanding'), status).not.toBeInTheDocument();
      expect(screen.queryByText('Assessment status'), status).not.toBeInTheDocument();
      view.unmount();
    }
  });

  /* Phase 17.1 (17.1-UI-SPEC §2.1; D-05, D-62, D-65): the Review and submit panel replaces release readiness while no round is open. */
  it('shows the Review and submit panel, loaded on demand, in place of release readiness while no acceptance round is open', async () => {
    const noRound: AnalystAssessmentDetail = {
      ...assessment,
      acceptanceRound: analystAcceptanceFacts.acceptanceRound,
      releaseForResponse: { viewerMayAct: true, assignedAnalyst: analyst },
      releaseForResponseReadiness: { ready: true, undecidedFromEarlierRounds: 0, requirements: [{ key: 'activeRisk', label: 'At least one Risk', state: 'met', destination: 'identified-risks' }] },
      actions: [{ action: 'mark-reviewed', allowed: true, reason: null }],
    };
    render(<AssessmentEditor {...editorProps} assessment={noRound} />);
    const panel = await screen.findByRole('heading', { level: 2, name: 'Review and submit' });
    const card = await screen.findByRole('heading', { level: 2, name: 'Release for response' });
    expect(card.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mark reviewed' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: 'Release readiness' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Release assessment' })).not.toBeInTheDocument();
  });

  it('retires the superseded-review notice: the panel says where the review stands (D-05)', () => {
    render(<AssessmentEditor {...editorProps} assessment={{ ...assessment, assessmentStatus: 'draft', reviewedBy: analyst, acceptanceRound: analystAcceptanceFacts.acceptanceRound }} />);
    expect(screen.queryByText('Completed review withdrawn')).not.toBeInTheDocument();
    expect(screen.queryByText(/superseded/i)).not.toBeInTheDocument();
  });

  it('preserves metadata values and field errors after a rejected save', async () => {
    actionMocks.saveAssessmentAction.mockResolvedValue({
      ok: false,
      fieldErrors: { summary: ['Summary needs more detail.'] },
      formError: 'Check the assessment details and try again.',
    });
    render(<AssessmentEditor {...editorProps} />);
    await userEvent.clear(screen.getByLabelText('Summary'));
    await userEvent.type(screen.getByLabelText('Summary'), 'Retained analyst draft');
    await userEvent.click(screen.getByRole('button', { name: 'Save assessment' }));

    expect(await screen.findByText('Summary needs more detail.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /Summary/ })).toHaveValue('Retained analyst draft');
  });

  it('describes the released, closed and otherwise read-only assessment without internal terms (D-38)', () => {
    const view = render(<AssessmentEditor {...editorProps} assessment={releasedAssessment} />);
    let notice = screen.getByText('Assessment released').closest<HTMLElement>('[data-slot="alert"]')!;
    expect(notice).toHaveTextContent('The Requestor can now read this assessment. It can no longer be changed.');
    view.unmount();

    const closed = render(<AssessmentEditor {...editorProps} assessment={{ ...releasedAssessment, assessmentStatus: 'closed' }} />);
    notice = screen.getByText('Assessment is read-only').closest<HTMLElement>('[data-slot="alert"]')!;
    expect(notice).toHaveTextContent('This assessment is closed, so it can no longer be changed.');
    closed.unmount();

    render(<AssessmentEditor {...editorProps} assessment={{ ...assessment, approvalDate: '2026-08-30T02:00:00.000Z' }} />);
    notice = screen.getByText('Assessment is read-only').closest<HTMLElement>('[data-slot="alert"]')!;
    expect(notice).toHaveTextContent('This assessment can no longer be changed in its current state.');
    expect(document.body).not.toHaveTextContent(/release fact|mutation control|Strapi/i);
  });

  /* 18-17 (W-4): Identified Risks left the Overview (D-06); the Risks section's own words are risks-summary.test.tsx's. */
  it('describes the assessment details section in plain words (D-38, UI-SPEC §17.1)', () => {
    render(<AssessmentEditor {...editorProps} />);

    expect(screen.getByRole('region', { name: 'Assessment details' })).toHaveAccessibleDescription('Record the assessment’s summary, overall rating and recommendations.');
    expect(document.body).not.toHaveTextContent(/contextual|non-editable|server-owned|release facts/i);
  });

});

/*
 * CR-201: each form compares a save with the values last saved, not the values the page loaded. The server's
 * answer to a save (or the refreshed assessment) becomes the next baseline, so a field set back to its page-load
 * value is a change and is sent. A failed refresh after a save leaves no stale baseline and hides no new Risk.
 */
describe('each save compares with the latest saved values (CR-201)', () => {
  const refreshFailed = { ok: false, formError: 'The assessment service is unavailable. Please try again later.' };

  beforeEach(() => {
    vi.clearAllMocks();
    searchOwners.mockResolvedValue({ ok: true, data: [analyst] });
    actionMocks.refreshAnalystAssessmentAction.mockResolvedValue({ ok: true, data: { ...assessment, risks: [risk] } });
  });

  /* 18-17 (W-4): 'sends a mitigation control status set back to its page-load value (Planned, Implemented, Planned)' moved to risk-sheet-cards.test.tsx › 'each save on the sheet compares with the latest saved values (CR-201; moved from the Overview, 18-17 W-4)' › 'sends a mitigation control status set back to its page-load value (Planned, Implemented, Planned)'. */

  /* 18-17 (W-4): 'sends a Risk field set back to its page-load value when the refresh after the first save fails' moved to risk-sheet-cards.test.tsx › 'each save on the sheet compares with the latest saved values (CR-201; moved from the Overview, 18-17 W-4)' › 'sends a Risk field set back to its page-load value when the refresh after the first save fails'. */

  it('sends assessment details set back to their page-load value when the refresh after the first save fails', async () => {
    actionMocks.saveAssessmentAction.mockImplementation(async ({ values }: { values: { summary?: string } }) => ({ ok: true, data: { ...assessment, summary: values.summary ?? assessment.summary } }));
    actionMocks.refreshAnalystAssessmentAction.mockResolvedValue(refreshFailed);
    render(<AssessmentEditor {...editorProps} />);
    const summary = screen.getByLabelText('Summary');
    const save = screen.getByRole('button', { name: 'Save assessment' });

    await userEvent.type(summary, ' Updated.');
    await userEvent.click(save);
    await waitFor(() => expect(actionMocks.saveAssessmentAction).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(actionMocks.refreshAnalystAssessmentAction).toHaveBeenCalled());

    await userEvent.clear(summary);
    await userEvent.type(summary, 'Customer portal assessment.');
    await userEvent.click(save);
    await waitFor(() => expect(actionMocks.saveAssessmentAction).toHaveBeenCalledTimes(2));
    expect(actionMocks.saveAssessmentAction.mock.lastCall?.[0]).toMatchObject({ values: { summary: 'Customer portal assessment.' } });
  });

  /* 18-17 (W-4): 'shows a newly added Risk when the refresh after the create fails' retired: the Overview's Add Risk left with the cards. Covered by risk-table-domain.test.ts › 'rows: Add row, Duplicate and Remove new row (§3.7; D-16)' › 'saves a new row’s typed cells as its create, never as an update', and risk-table-saving.test.tsx › 'a save that created two risks says they stay if the save is undone'. */

});

/* IN-206: the analyst's read-only details format the next review date as the Requestor's released view does (D-34). */
describe('the read-only assessment details', () => {
  it('shows the next review date as a calendar date, never the raw ISO value', () => {
    render(<AssessmentEditor {...editorProps} assessment={releasedAssessment} />);

    expect(definitionValue('Next review date')).toHaveTextContent(/^1 December 2026$/);
  });

  it('says Not provided when no next review date is stored', () => {
    render(<AssessmentEditor {...editorProps} assessment={{ ...releasedAssessment, nextReviewDate: null }} />);

    expect(definitionValue('Next review date')).toHaveTextContent(/^Not provided$/);
  });
});

describe('proposal review in the Risk form', () => {
  // Each test queues its own decision answers; one a failed test left unused never reaches the next.
  beforeEach(() => { decisionMock.mockReset(); });

  /*
   * WR-404 (D-36, no lost input): in the editor a decision's re-read hands the form a new Risk, so the test delivers
   * one. A form that reset, remounted or rebased its values on that Risk would lose the unsaved revision.
   */
  it('keeps an unsaved value while another field is confirmed and the refreshed Risk arrives', async () => {
    const fields: AiFieldReview[] = [
      { field: 'issueStatement', state: 'proposed', by: null, at: null, sources: [] },
      { field: 'riskCause', state: 'proposed', by: null, at: null, sources: [] },
    ];
    const proposedRisk = {
      ...risk,
      aiProvenance: { runId: 'run-1', proposalKey: 'proposal-1', uncitedClaims: [], suggestions: [], adjustments: [], outstanding: 2, fields },
    };
    decisionMock.mockResolvedValueOnce({ ok: true, data: { applied: 1, unchanged: 0 } });
    const editor = (current: typeof proposedRisk) => <RiskEditor assessmentId="assessment/id" mode="edit" onDecision={async () => {}} options={editorProps} risk={current} searchOwners={searchOwners} />;
    const { rerender } = render(editor(proposedRisk));
    const cause = screen.getByRole('textbox', { name: 'Risk cause' });
    fireEvent.change(cause, { target: { value: 'Unsaved analyst revision' } });
    expect(screen.getByText('Edited, not saved')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Risk cause' })).toHaveAccessibleDescription('Edited, not saved');
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Issue statement' }));
    await waitFor(() => expect(decisionMock).toHaveBeenCalledWith({ assessmentId: 'assessment/id', decisions: [{ target: { kind: 'risk', riskId: 'risk-1' }, action: 'accept', fields: ['issueStatement'] }] }));
    await act(async () => {});

    // The re-read's Risk: a new object, with the confirmed field accepted and the other still proposed.
    rerender(editor({ ...proposedRisk, aiProvenance: { ...proposedRisk.aiProvenance, outstanding: 1, fields: [{ ...fields[0], state: 'accepted' }, fields[1]] } }));
    expect(screen.getByRole('textbox', { name: 'Risk cause' })).toHaveValue('Unsaved analyst revision');
    expect(screen.getByRole('textbox', { name: 'Risk cause' })).toHaveAccessibleDescription('Edited, not saved');
    expect(screen.getByRole('textbox', { name: 'Issue statement' })).toHaveAccessibleDescription('Confirmed');
  });

  /* 12-UI-SPEC §4 (12-17): where each statement came from, and the claims the AI could not support. */
  it('cites each statement’s sources under its field and flags uncited ones and unsupported claims', () => {
    const citedRisk = {
      ...risk,
      aiProvenance: {
        runId: 'run-1', proposalKey: 'proposal-1', suggestions: [], adjustments: [], outstanding: 2,
        uncitedClaims: ['Recovery time objectives are not documented.'],
        fields: [
          { field: 'issueStatement', state: 'proposed' as const, by: null, at: null, sources: [] },
          { field: 'riskStatement', state: 'proposed' as const, by: null, at: null, sources: [
            { key: 'answer.payment-files', kind: 'answer' as const, label: 'Are payment files signed before upload?', section: 'Payment processing', classification: null },
            { key: 'system-1', kind: 'system' as const, label: 'HR and payroll platform', section: null, classification: null },
          ] },
          { field: 'riskType', state: 'proposed' as const, by: null, at: null, sources: null },
        ],
      },
    };
    render(<RiskEditor assessmentId="assessment/id" mode="edit" onDecision={async () => {}} options={editorProps} requestId="request-1" risk={citedRisk} searchOwners={searchOwners} />);
    const sources = screen.getByRole('list', { name: 'Sources for Risk statement' });
    expect(screen.getByRole('textbox', { name: 'Risk statement' }).compareDocumentPosition(sources) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(sources).getByRole('button', { name: 'Answer: Are payment files signed before upload?' })).toHaveAttribute('aria-haspopup', 'dialog');
    expect(within(sources).getByText('System: HR and payroll platform')).toBeInTheDocument();
    expect(screen.getAllByText('No source cited')).toHaveLength(1);
    expect(screen.queryByRole('list', { name: 'Sources for Risk type' })).not.toBeInTheDocument();
    // Named by its Risk, so each Risk's claims are their own landmark (axe landmark-unique).
    expect(screen.getByRole('region', { name: 'Claims to check for RSK-0042' })).toHaveTextContent('“Recovery time objectives are not documented.”');
  });

  const proposed = (...fields: string[]) => fields.map((field) => ({ field, state: 'proposed' as const, by: null, at: null, sources: [] }));
  const reviewRisk = (documentId: string, riskNumber: string, ...fields: string[]) => ({
    ...risk, documentId, riskNumber,
    aiProvenance: { runId: 'run-1', proposalKey: `proposal-${documentId}`, uncitedClaims: [], suggestions: [], adjustments: [], outstanding: fields.length, fields: proposed(...fields) },
  });

  /*
   * Walk D13(c) (12-UI-SPEC §3.4, §3.5, UI-D3): a pre-filled value's note and the treatment action's note are part of
   * their field's description, after the marker, while the field is proposed; once it is reviewed, both go.
   */
  it('names the pre-fill and treatment action notes in their fields’ descriptions while the field is proposed', async () => {
    const noted = {
      ...risk,
      riskType: null,
      treatmentAction: 'Accept' as const,
      residualRating: 'Moderate' as const,
      aiProvenance: { runId: 'run-1', proposalKey: 'proposal-1', uncitedClaims: [], suggestions: [], adjustments: [], outstanding: 3, fields: proposed('riskType', 'dataClassification', 'treatmentAction') },
    };
    decisionMock.mockResolvedValueOnce({ ok: true, data: { applied: 1, unchanged: 0 } });
    render(<RiskEditor assessmentId="assessment/id" mode="edit" onDecision={async () => {}} options={editorProps} risk={noted} searchOwners={searchOwners} />);
    expect(screen.getByRole('combobox', { name: 'Risk type' })).toHaveAccessibleDescription('AI proposed The AI found no Risk Type that fits this Risk. Choose one, or confirm to leave it unset.');
    expect(screen.getByRole('combobox', { name: 'Data classification' })).toHaveAccessibleDescription('AI proposed Taken from Customer data.');
    expect(screen.getByRole('radiogroup', { name: 'Recommended treatment' })).toHaveAccessibleDescription('AI proposed Proposed because the residual rating is Moderate. The treatment plan holds the AI’s reason.');

    fireEvent.click(screen.getByRole('button', { name: 'Confirm Recommended treatment' }));
    await waitFor(() => expect(screen.getByRole('radiogroup', { name: 'Recommended treatment' })).toHaveAccessibleDescription('Confirmed'));
    expect(screen.queryByText(/^Proposed because the residual rating/)).not.toBeInTheDocument();
  });

  /*
   * D-11 (stage B WR-203): an AI-proposed Accept with no rationale reaches the editor as Treat with the adjustment
   * `accept-without-rationale`, and its Treatment action says why, in its description, while proposed (12-UI-SPEC §3.5).
   */
  it('names why Treat is proposed when the AI gave its Accept no reason', () => {
    const noReason = 'The AI proposed Accept without giving a reason, so Treat is proposed instead. Accept needs its reason in the treatment plan.';
    const treated = {
      ...risk,
      treatmentAction: 'Treat' as const,
      residualRating: 'Moderate' as const,
      treatmentPlan: 'The AI proposed Accept without giving a reason, so Treat is proposed instead. Replace this with the plan to treat this risk.',
      aiProvenance: { runId: 'run-1', proposalKey: 'proposal-1', uncitedClaims: [], suggestions: [], adjustments: ['accept-without-rationale'], outstanding: 2, fields: proposed('treatmentAction', 'treatmentPlan') },
    };
    render(<RiskEditor assessmentId="assessment/id" mode="edit" onDecision={async () => {}} options={editorProps} risk={treated} searchOwners={searchOwners} />);
    expect(screen.getByRole('radiogroup', { name: 'Recommended treatment' })).toHaveAccessibleDescription(`AI proposed ${noReason}`);
    expect(screen.getByText(noReason)).toBeVisible();
  });

  /* IN-304: a decision Strapi has not answered yet dims only the markers it decides (12-UI-SPEC §6.1). */
  it('dims only the marker being decided while the decision is pending', async () => {
    const answer = deferred<unknown>();
    decisionMock.mockReturnValueOnce(answer.promise);
    const { container } = render(<RiskEditor assessmentId="assessment/id" mode="edit" onDecision={async () => {}} options={editorProps} risk={reviewRisk('risk-1', 'RSK-0042', 'issueStatement', 'riskStatement', 'riskCause')} searchOwners={searchOwners} />);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Issue statement' }));
    const marker = (field: string) => container.querySelector(`#risk-risk-1-${field}-ai-marker`)?.parentElement;
    expect(marker('issueStatement')).toHaveAttribute('data-pending', 'true');
    expect(marker('riskStatement')).toHaveAttribute('data-pending', 'false');
    expect(marker('riskCause')).toHaveAttribute('data-pending', 'false');
    await act(async () => answer.resolve({ ok: true, data: { applied: 1, unchanged: 0 } }));
    expect(marker('issueStatement')).toHaveAttribute('data-pending', 'false');
  });

  it('dims only the assessment details marker being decided while the decision is pending', async () => {
    const answer = deferred<unknown>();
    decisionMock.mockReturnValueOnce(answer.promise);
    const details = { ...assessment, aiProvenance: { runId: 'run-1', adjustments: [], outstanding: 2, fields: proposed('summary', 'overallRiskRationale') } };
    const { container } = render(<AssessmentEditor {...editorProps} assessment={details} risks={[]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Summary' }));
    expect(container.querySelector('#assessment-summary-ai-marker')?.parentElement).toHaveAttribute('data-pending', 'true');
    expect(container.querySelector('#assessment-overallRiskRationale-ai-marker')?.parentElement).toHaveAttribute('data-pending', 'false');
    await act(async () => answer.resolve({ ok: true, data: { applied: 1, unchanged: 0 } }));
  });

  /* 18-17 (W-4): 'keeps an unsaved edit in another Risk when Refresh page answers a refused decision' retired: one risk's form is on the Overview no longer; another risk's unsaved edits are the table's change set. Covered by risk-table-views.test.tsx › 'keeps an unsaved edit and the bar when the page is read again with new rows (TE-04)' (18-REVIEW TE-04), with risk-table-domain.test.ts › 'kept changes: session storage and the leave warning (§1.1, §3.1; D-12)' › 'keeps the change set for this person and assessment, and restores it with the rows that still exist' for a full reload, and risk-detail-sheet.test.tsx › 'reads the risk again when the page is refreshed with a new assessment read'. */

});

/*
 * WR-302 (D-21, D-24): Strapi marks an AI field `edited` in the same transaction as an accepted save that changes it, and
 * records a decision before it answers. The editor shows both as soon as Strapi answers, keeps them when the read that
 * follows fails, and says that read failed instead of passing over it.
 */
describe('the review state after a save or a decision, when the read that follows fails (WR-302)', () => {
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

  /* 18-17 (W-4): 'marks a saved AI-proposed Risk field Edited, with no Confirm, and says the assessment was not refreshed' moved to risk-sheet-cards.test.tsx › 'the review state on the sheet after a save or a decision (WR-302; moved from the Overview, 18-17 W-4)' › 'marks a saved AI-proposed Risk field Edited, with no Confirm, and says the assessment was not refreshed'. */

  it('marks a saved AI-proposed assessment detail Edited, with no Confirm, when the read after the save fails', async () => {
    const details = { ...assessment, aiProvenance: { runId: 'run-1', adjustments: [], outstanding: 2, fields: facts('summary', 'overallRiskRationale') } };
    actionMocks.saveAssessmentAction.mockImplementationOnce(async ({ values }: { values: { summary?: string } }) => ({ ok: true, data: { ...servedDetails, summary: values.summary ?? null } }));
    render(<AssessmentEditor {...editorProps} assessment={details} risks={[]} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Summary' }), { target: { value: 'An analyst’s own summary.' } });
    await userEvent.click(screen.getByRole('button', { name: 'Save assessment' }));
    await waitFor(() => expect(actionMocks.refreshAnalystAssessmentAction).toHaveBeenCalledWith({ assessmentId: 'assessment/id' }));
    await act(async () => {});

    expect(screen.getByRole('textbox', { name: 'Summary' })).toHaveAccessibleDescription('Edited');
    expect(screen.queryByRole('button', { name: 'Confirm Summary' })).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'AI review for the assessment details' })).toHaveTextContent('1 AI-proposed field to review');
    expect(screen.getByRole('textbox', { name: 'Overall risk rationale' })).toHaveAccessibleDescription('AI proposed');
    expect(warning).toHaveBeenCalledWith(...notRefreshed);
  });

  /* 18-17 (W-4): 'keeps a confirmed field Confirmed, with no Confirm, once the decision is recorded and the read after it fails' moved to risk-sheet-cards.test.tsx › 'the review state on the sheet after a save or a decision (WR-302; moved from the Overview, 18-17 W-4)' › 'keeps a confirmed field Confirmed, with no Confirm, once the decision is recorded and the read after it fails'. */

  /* 18-17 (W-4): 'keeps a dismissed suggestion dismissed once the dismissal is recorded and the read after it fails' moved to risk-sheet-cards.test.tsx › 'the review state on the sheet after a save or a decision (WR-302; moved from the Overview, 18-17 W-4)' › 'keeps a dismissed suggestion dismissed once the dismissal is recorded and the read after it fails'. */

  /* 18-17 (W-4): driven by an Assessment details decision, the Overview's own AI review, since its risks' forms left it. */
  it('reads the assessment again from Try again, and shows what that read returns', async () => {
    decisionMock.mockResolvedValueOnce({ ok: true, data: { applied: 1, unchanged: 0 } });
    const details = { ...assessment, aiProvenance: { runId: 'run-1', adjustments: [], outstanding: 1, fields: facts('summary') } };
    render(<AssessmentEditor {...editorProps} assessment={details} risks={[]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Summary' }));
    await waitFor(() => expect(warning).toHaveBeenCalledTimes(1));
    const served = { ...details, aiProvenance: { ...details.aiProvenance, outstanding: 0, fields: details.aiProvenance.fields.map((fact) => ({ ...fact, state: 'accepted' as const })) } };
    actionMocks.refreshAnalystAssessmentAction.mockResolvedValueOnce({ ok: true, data: served });
    const tryAgain = (warning.mock.calls[0][1] as { action?: { label: string; onClick: (event: never) => void } } | undefined)?.action;
    await act(async () => { tryAgain?.onClick({} as never); });

    expect(actionMocks.refreshAnalystAssessmentAction).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(screen.getByRole('group', { name: 'AI review for the assessment details' })).toHaveTextContent('All AI proposals reviewed'));
    expect(warning).toHaveBeenCalledTimes(1);
  });
});

/* WR-404: the AI review UI as the editor renders it, from the served facts, while unreleased and after release. */
describe('the AI review UI in the assessment editor (WR-404)', () => {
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

  /* 18-17 (W-4): 'extends the Risk card’s AI proposed badge with its count in visually hidden text, in the singular for one field' moved to risk-sheet-cards.test.tsx › 'the AI review UI on the sheet (WR-404; moved from the Overview, 18-17 W-4)' › 'extends the Risk card’s AI proposed badge with its count in visually hidden text, in the singular for one field'. */

  it('marks the AI-written assessment details, names each marker in its field’s description, and shows their review bar', () => {
    render(<AssessmentEditor {...editorProps} assessment={{ ...assessment, aiProvenance: detailFacts }} risks={[]} />);
    const details = screen.getByRole('region', { name: 'Assessment details' });
    expect(within(details).getByRole('textbox', { name: 'Summary' })).toHaveAccessibleDescription('AI proposed');
    expect(within(details).getByRole('combobox', { name: 'Overall rating' })).toHaveAccessibleDescription('AI proposed');
    expect(within(details).getByRole('textbox', { name: 'Recommendations' })).toHaveAccessibleDescription('Confirmed');
    expect(within(details).getByRole('combobox', { name: 'Overall control effectiveness' })).not.toHaveAccessibleDescription();
    expect(within(details).getByRole('button', { name: 'Confirm Summary' })).toBeInTheDocument();
    expect(within(details).getByRole('button', { name: 'Confirm Overall rating' })).toBeInTheDocument();
    expect(within(details).queryByRole('button', { name: 'Confirm Recommendations' })).not.toBeInTheDocument();
    const bar = within(details).getByRole('group', { name: 'AI review for the assessment details' });
    expect(bar).toHaveTextContent('2 AI-proposed fields to review');
    expect(within(bar).getByRole('button', { name: 'Confirm remaining (2) in the assessment details' })).toBeInTheDocument();
    expect(within(details).getByRole('list', { name: 'Sources for Summary' })).toBeInTheDocument();
  });

  it('shows no marker, review bar, source, claim or suggestion once the assessment is released (12-UI-SPEC §10.2)', () => {
    render(<AssessmentEditor {...editorProps} assessment={{ ...releasedAssessment, aiProvenance: detailFacts }} riskListItems={[riskListItem]} risks={[reviewedRisk]} />);
    expect(screen.getByText('Assessment released')).toBeInTheDocument();
    expect(screen.queryByText('AI proposed')).not.toBeInTheDocument();
    expect(screen.queryByText(/Confirm remaining/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Confirm/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /^AI review for/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('list', { name: /^Sources for / })).not.toBeInTheDocument();
    expect(screen.queryByText('No source cited')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /^Claims (to check|the AI couldn’t support)/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Suggested by AI')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /^Suggested by AI/ })).not.toBeInTheDocument();
  });
});

/*
 * Phase 16 (16-UI-SPEC §1, §6.3, §6.4, §9.1, §10.1, §16 U1 and E2; D-08, D-12, D-42, D-45, UI-D2, UI-D9): the editor places
 * the AI proposals section before Identified Risks, splits the Risks with the Show filter, and lists the new readiness item.
 */
describe('risk curation and AI proposals in the assessment editor (16-14)', () => {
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
  const curatedEditor = (extra: Partial<Parameters<typeof AssessmentEditor>[0]> = {}) => (
    <AssessmentEditor {...editorProps} ownerKey="owner-a" proposals={proposalsRead()} risks={[risk, secondRisk, withdrawnRisk]} {...extra} />
  );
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

  /* 18-17 Task 2 (18-UI-SPEC §1.2; D-06): the Overview's Risks section is the page's; the risk cards and Show leave the Overview. */
  it('renders the Risks section the page gives it in item 5’s place, after AI proposals, with no Identified Risks, card or Show (18-17)', () => {
    render(curatedEditor({ risksSummary: <section aria-label="Risks" data-testid="risks-summary-slot" /> }));

    expect(screen.queryByRole('heading', { name: 'Identified Risks' })).not.toBeInTheDocument();
    expect(document.querySelector('[data-risk-card]')).toBeNull();
    expect(document.querySelector('[data-risk-list]')).toBeNull();
    expect(screen.queryByRole('radiogroup', { name: 'Show' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add Risk' })).not.toBeInTheDocument();
    const proposalsHeading = screen.getByRole('heading', { level: 2, name: 'AI proposals' });
    const slot = screen.getByTestId('risks-summary-slot');
    expect(proposalsHeading.compareDocumentPosition(slot) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.getElementById('ai-proposals')).toHaveAttribute('tabindex', '-1');
  });

  /* 18-17 (W-4): 'places AI proposals before Identified Risks and splits the Risks with the Show filter, kept in the address' retired: the order is now the Risks section's: this file › 'risk curation and AI proposals in the assessment editor (16-14)' › 'renders the Risks section the page gives it in item 5’s place, after AI proposals, with no Identified Risks, card or Show (18-17)'. Show and its address are the table's: risk-table-views.test.tsx › 'Show, withdrawn rows and the grid’s empty states (§7.3, §13; X-27)' › 'Show reads Active ({n}) and Withdrawn ({w}), and withdrawn rows never appear under Active', and risk-table-view.test.ts › 'round-trips the search, show, view and a two-key sort with every filter at once'. */

  /* 18-17 (W-4): 'keeps unsaved Risk and new-Risk input across a Show change (FE3-01)' retired: Show is the table's. Covered by risk-table-views.test.tsx › 'keeps an unsaved edit, its mark and the bar across Withdrawn and back to Active (TE-04)' (18-REVIEW TE-04), risk-table-views.test.tsx › 'Show reads Active ({n}) and Withdrawn ({w}), and withdrawn rows never appear under Active', and risk-table-domain.test.ts › 'kept changes: session storage and the leave warning (§1.1, §3.1; D-12)' › 'keeps the change set for this person and assessment, and restores it with the rows that still exist'. */

  it('keeps the editor and its unsaved input when a later read of the page fails, offering Try again (Note 1)', async () => {
    const warning = vi.spyOn(toast, 'warning').mockImplementation(() => 'not-refreshed');
    try {
      // 18-17 (W-4): the Overview's own form holds the unsaved input; the risks and Show are the Risks route's.
      const { rerender } = render(curatedEditor());
      fireEvent.change(screen.getByRole('textbox', { name: 'Summary' }), { target: { value: 'An unsaved summary' } });

      // The page's next read fails.
      rerender(<AssessmentEditor state="error" />);

      expect(screen.queryByText('We couldn’t load this assessment')).not.toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: 'Summary' })).toHaveValue('An unsaved summary');
      await waitFor(() => expect(warning).toHaveBeenCalledWith('Assessment not refreshed', expect.objectContaining({
        description: 'We couldn’t load this assessment’s latest review state and release readiness, so the page may be out of date. Try again.',
        action: expect.objectContaining({ label: 'Try again' }),
      })));
      const retry = (warning.mock.calls.at(-1)![1] as { action: { onClick: (event: unknown) => void } }).action;
      act(() => retry.onClick({}));
      expect(routerRefresh).toHaveBeenCalled();

      // A refusal still replaces the editor: navigation visibility is not authorisation.
      rerender(<AssessmentEditor state="permission" />);
      expect(screen.getByText('You don’t have permission to review this assessment')).toBeInTheDocument();
    } finally {
      warning.mockRestore();
    }
  });

  /* 18-17 (W-4): 'chooses the list a Risk card link names, then lands on the card (FE3-06)' retired: a readiness row now opens Risks with its cell (release-readiness-summary.test.ts, readinessHref). */

  /* 18-17 (W-4): 'closes the history sheet and lands on AI proposals when Show in AI proposals is followed (FE3-07)' retired: a risk's History opens from its sheet in Risks, which passes no AI proposals link (recorded for the pilot). The history sheet's own link: risk-history-sheet.test.tsx › 'offers Close history, and Show in AI proposals for an added proposal while it is listed'. */

  /* 18-17 (W-4): 'closes the history sheet of a released Risk the same way (FE3-07)' retired: as the case above: risk-history-sheet.test.tsx › 'offers Close history, and Show in AI proposals for an added proposal while it is listed'. */

  /* 18-17 (W-4): 'offers no Confirm for a residual change that would leave a High rating under an AI-confirmed Accept (FE4-07)' moved to risk-sheet-cards.test.tsx › 'risk curation and AI proposals on the sheet (16-14; moved from the Overview, 18-17 W-4)' › 'offers no Confirm for a residual change that would leave a High rating under an AI-confirmed Accept (FE4-07)'. */

  /* 18-17 (W-4): 'ids each Risk card by its documentId and links to it encoded, as the hash landing decodes it (FE3-12)' moved to risk-sheet-cards.test.tsx › 'risk curation and AI proposals on the sheet (16-14; moved from the Overview, 18-17 W-4)' › 'ids each Risk card by its documentId and links to it encoded, as the hash landing decodes it (FE3-12)'. */

  /* 18-17 (W-4): 'offers no Rewrite this risk while that Risk’s rewrite is queued or running (FE4-04)' moved to risk-sheet-cards.test.tsx › 'risk curation and AI proposals on the sheet (16-14; moved from the Overview, 18-17 W-4)' › 'offers no Rewrite this risk while that Risk’s rewrite is queued or running (FE4-04)'. */

  /* 18-17 (W-4): 'offers Rewrite this risk again once that Risk’s rewrite failed (FE4-04)' moved to risk-sheet-cards.test.tsx › 'risk curation and AI proposals on the sheet (16-14; moved from the Overview, 18-17 W-4)' › 'offers Rewrite this risk again once that Risk’s rewrite failed (FE4-04)'. */

  /* 18-17 (W-4): 'stops following a started rewrite once it completes, and offers Rewrite this risk again (FE4-05)' moved to risk-sheet-cards.test.tsx › 'risk curation and AI proposals on the sheet (16-14; moved from the Overview, 18-17 W-4)' › 'stops following a started rewrite once it completes, and offers Rewrite this risk again (FE4-05)'. */

  /* 18-17 (W-4): 'moves focus to the started rewrite’s status line once the AI is asked (FE4-03)' moved to risk-sheet-cards.test.tsx › 'risk curation and AI proposals on the sheet (16-14; moved from the Overview, 18-17 W-4)' › 'moves focus to the started rewrite’s status line once the AI is asked, wide|phone (FE4-03)'. */

  /* 18-17 (W-4): 'keeps a served rewrite’s no-change outcome after the page reads it again (FE4-05)' moved to risk-sheet-cards.test.tsx › 'risk curation and AI proposals on the sheet (16-14; moved from the Overview, 18-17 W-4)' › 'keeps a served rewrite’s no-change outcome after the page reads it again (FE4-05)'. */

  /* 18-17 (W-4): 'opens the list the address names' retired: the Overview lists no risks. Covered by risk-table-views.test.tsx › '?show=withdrawn opens a read-only grid with the Status column, and Reinstate is the only act'; 18-17 Task 3 forwards ?risks=withdrawn there. */

  /* 18-17 (W-4): 'withdraws a Risk from its card: it moves to Withdrawn, the counts follow and the toast offers Undo' moved to risk-sheet-cards.test.tsx › 'risk curation and AI proposals on the sheet (16-14; moved from the Overview, 18-17 W-4)' › 'withdraws a Risk from its card: it moves to Withdrawn, the counts follow and the toast offers Undo'. */

  /* 18-17 (W-4): 'returns focus to Withdraw risk when the form a refusal reopened is kept (FE3-03)' moved to risk-sheet-cards.test.tsx › 'risk curation and AI proposals on the sheet (16-14; moved from the Overview, 18-17 W-4)' › 'returns focus to Withdraw risk when the form a refusal reopened is kept (FE3-03)'. */

  /* 18-17 (W-4): 'reads the Risks again when a mitigation control change is refused because the Risk was withdrawn meanwhile (FE3-05)' moved to risk-sheet-cards.test.tsx › 'risk curation and AI proposals on the sheet (16-14; moved from the Overview, 18-17 W-4)' › 'reads the Risks again when a mitigation control change is refused because the Risk was withdrawn meanwhile (FE3-05)'. */

  /* 18-17 (W-4): 'reads the Risks again when a Risk edit is refused because the Risk was withdrawn meanwhile (FE3-05)' moved to risk-sheet-cards.test.tsx › 'risk curation and AI proposals on the sheet (16-14; moved from the Overview, 18-17 W-4)' › 'reads the Risks again when a Risk edit is refused because the Risk was withdrawn meanwhile (FE3-05)'. */

  /* 18-17 (W-4): 'reads §6.3’s empty lists: every Risk withdrawn, none withdrawn while editable, and none withdrawn once released' retired: the lists are the table's. Covered by risk-table-views.test.tsx › 'first use reads No risks yet with Add row, and read-only mode offers no action', › 'Withdrawn with none reads No withdrawn risks' and › 'Show reads Active ({n}) and Withdrawn ({w}), and withdrawn rows never appear under Active', and risks-summary.test.tsx › 'shows No risks yet with Open risks when the assessment has no risks'. */

  /*
   * 22 verification gap 8 (P22-E8; D10; X-77): the Overview's `Compare with …` reads a risk's held retired Risk Type as
   * `{name} (retired)`, the route's held types passed in as 22-22 passed them elsewhere, never as unset.
   */
  it('compares a held retired Risk Type as {name} (retired) with the AI’s proposed type, never as unset', async () => {
    const holder = { ...risk, riskType: 'risk-type-retired' } as AnalystRisk;
    const similar = {
      ...similarRiskFixture,
      similarTo: { ...similarRiskFixture.similarTo, riskId: holder.documentId, riskNumber: holder.riskNumber },
    } as unknown as RiskAiProposals['items'][number];
    render(curatedEditor({
      risks: [holder],
      heldRiskTypes: [{ documentId: 'risk-type-retired', name: 'Legacy exposure' }],
      proposals: proposalsRead({ openCount: 1, items: [similar], runs: [suggestionsRunFixture as unknown as RiskAiRunFacts] }),
    }));

    const compare = await screen.findByRole('button', { name: `Compare with ${holder.riskNumber}` });
    fireEvent.click(compare);
    const table = compare.closest('[id^="ai-proposal-"]')!.querySelector('table')!;
    const row = within(table).getByRole('rowheader', { name: 'Risk type' }).closest('tr')!;
    expect(row).toHaveTextContent('Legacy exposure (retired)');
    expect(row).toHaveTextContent('Data integrity');
    expect(row).not.toHaveTextContent('Not recorded');
  });

  it('links the header’s open AI proposals to the section', () => {
    const provenance: AiProvenanceHeaderProps = {
      kind: 'assessment',
      generation: { generatedAt: '2026-10-14T00:00:00.000Z', generatedBy: analyst, providerName: null, providerVersion: null, runId: 'run-1' },
      released: false,
      review: { kind: 'counts', outstanding: 0, firstDestination: null },
    };
    render(curatedEditor({ proposals: proposalsRead({ openCount: 2 }), provenance }));

    expect(screen.getByRole('link', { name: '2 open AI proposals' })).toHaveAttribute('href', '#ai-proposals');
    // 18-17 (W-4): the card at rest moved to risk-sheet-cards.test.tsx › 'adds no form to the Risk card at rest (split from: …)'.
  });
});

/*
 * Phase 16 (16-UI-SPEC §9.1, §9.2, §12.1, §12.3; D-15, D-29, UI-D25, UI-D30): the overall-rating hint, what stays after
 * release, and the requesting analyst's readiness caption.
 */
describe('the overall-rating hint and the locked states (16-14)', () => {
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

  it('hints the highest active residual rating under Overall rating, and Use High sets the field without saving', async () => {
    render(<AssessmentEditor {...editorProps} assessment={{ ...assessment, overallRating: 'Moderate' }} proposals={proposalsRead} risks={[highRisk, withdrawnCritical]} />);

    const details = screen.getByRole('region', { name: 'Assessment details' });
    const overall = within(details).getByRole('combobox', { name: 'Overall rating' });
    expect(within(details).getByText(hintLine)).toBeInTheDocument();
    expect(overall).toHaveAccessibleDescription(hintLine);
    await userEvent.click(within(details).getByRole('button', { name: 'Use High' }));

    expect(overall).toHaveValue('High');
    expect(overall).toHaveFocus();
    expect(within(details).queryByText(hintLine)).not.toBeInTheDocument();
    expect(actionMocks.saveAssessmentAction).not.toHaveBeenCalled();
  });

  it('shows no hint when the ratings match, when no active Risk is rated, or once released', () => {
    const matching = render(<AssessmentEditor {...editorProps} assessment={{ ...assessment, overallRating: 'High' }} risks={[highRisk]} />);
    expect(screen.queryByText(/^The highest residual rating among the active risks/)).not.toBeInTheDocument();
    matching.unmount();

    const unrated = render(<AssessmentEditor {...editorProps} assessment={{ ...assessment, overallRating: 'Moderate' }} risks={[{ ...risk, residualRating: null }, withdrawnCritical]} />);
    expect(screen.queryByText(/^The highest residual rating among the active risks/)).not.toBeInTheDocument();
    unrated.unmount();

    render(<AssessmentEditor {...editorProps} assessment={{ ...releasedAssessment, overallRating: 'Moderate' }} riskListItems={[riskListItem]} risks={[highRisk]} />);
    expect(screen.queryByText(/^The highest residual rating among the active risks/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Use (Low|Moderate|High|Critical)$/ })).not.toBeInTheDocument();
  });

  /*
   * 18-17 (W-4): split. The cards' half (History, the withdrawn card, no Reinstate) moved to risk-sheet-cards.test.tsx ›
   * 'the locked states on the sheet (16-14; moved from the Overview, 18-17 W-4)' › 'offers no curation, AI or discard control
   * once released, and keeps History and the withdrawn card'; Show is the table's (risk-table-views.test.tsx).
   */
  it('offers no curation, AI or discard control once released, and says why', async () => {
    render(<AssessmentEditor {...editorProps} assessment={releasedAssessment} proposals={{ ...proposalsRead, editable: false }} riskListItems={[riskListItem]} risks={[risk, withdrawnCritical]} />);

    for (const name of [/^Withdraw risk/, /^Reinstate risk/, /^Rewrite this risk/, /^Suggest more risks/, /^Confirm/, /^Reject/, /^Discard new risk/, /^Add Risk$/, /^Actions for/]) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
    expect(screen.getByText('This assessment has been released, so the AI can no longer propose changes and its risks can’t be withdrawn or reinstated.')).toBeInTheDocument();
  });

});

/*
 * Phase 17 (17-UI-SPEC §4.1, §5.1; D-14, D-43): while a response round is open the editor is read-only. The round panel
 * comes first after the provenance header, Identified Risks opens with the pause line, the AI proposals section says the
 * round pauses it, and Release assessment is not offered. Strapi refuses every edit with RESPONSE_ROUND_OPEN (17-09).
 */
describe('the editing pause while a response round is open (17-15; §5.1)', () => {
  const allowed = { allowed: true, reason: null } as const;
  const notMutable = { allowed: false, reason: 'ASSESSMENT_NOT_MUTABLE' } as const;
  const round = {
    number: 1,
    openedAt: '2026-11-07T01:00:00.000Z',
    openedBy: analyst,
    message: null,
    closedAt: null,
    closedBy: null,
    askedCount: 2,
    submittedCount: 0,
  };
  const pausedAssessment: AnalystAssessmentDetail = {
    ...assessment,
    stage: 'released-for-response',
    responseRounds: { current: round, latest: round, earlier: [], undecidedCount: 0 },
    releaseForResponse: { viewerMayAct: true, assignedAnalyst: analyst },
  };
  const pausedProposals: RiskAiProposals = {
    assessmentId: 'assessment/id', editable: false, openCount: 0, openByRisk: [], lastAskedAt: null,
    actions: { suggest: notMutable, rewrite: notMutable, decide: notMutable }, runs: [], items: [], jobs: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    actionMocks.refreshAnalystAssessmentAction.mockResolvedValue({ ok: true, data: pausedAssessment });
  });

  it('renders read-only with the round panel, the AI section’s pause line and no Release assessment', () => {
    render(<AssessmentEditor {...editorProps} assessment={pausedAssessment} proposals={pausedProposals} riskListItems={[riskListItem]} risks={[risk]} />);

    // 18-17 (W-4): the risk list's pause line left with the list; the record's Risks route shows it in its banner (18-18, 18-UI-SPEC §7.1).
    expect(screen.getByRole('heading', { level: 2, name: 'Round 1 is open for responses' })).toBeInTheDocument();
    expect(screen.getByText('Round 1 is open for responses, so the AI can’t be asked and proposals can’t be decided until you close it.')).toBeInTheDocument();
    expect(screen.queryByText('This assessment can’t be changed now, so the AI can’t be asked and proposals can’t be decided.')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Release assessment' })).not.toBeInTheDocument();
    for (const name of [/^Add Risk$/, /^Withdraw risk/, /^Rewrite this risk/, /^Suggest more risks/, /^Actions for/, /^Save/]) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
    expect(screen.queryByRole('textbox', { name: 'Summary' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: 'Release for response' })).not.toBeInTheDocument();
  });

  it('offers the release for response card, loaded on demand, while editable with no round open', async () => {
    const readyForResponse = {
      ...assessment,
      releaseForResponse: { viewerMayAct: true, assignedAnalyst: analyst },
      releaseForResponseReadiness: { ready: true, undecidedFromEarlierRounds: 0, requirements: [{ key: 'activeRisk' as const, label: 'At least one Risk', state: 'met' as const, destination: 'identified-risks' }] },
    };
    render(<AssessmentEditor {...editorProps} assessment={readyForResponse} proposals={{ ...pausedProposals, editable: true, actions: { suggest: allowed, rewrite: allowed, decide: allowed } }} risks={[risk]} />);
    expect(await screen.findByRole('heading', { level: 2, name: 'Release for response' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Release for response' })).toBeInTheDocument();
  });
});

/*
 * Phase 17 (17-UI-SPEC §5.2; D-18, D-20): an analyst named as a risk owner reads the assessment, and one line under the
 * header replaces every withheld control; nothing is shown disabled. Strapi refuses them every edit with
 * ACTOR_IS_RISK_OWNER (17-06). §3.1: release readiness says how many responses await a decision.
 */
describe('the named-owner line and the responses readiness item (17-15; §5.2, §3.1)', () => {
  /* 17.1-UI-SPEC §5.4 (17.1-15): 17 §5.2's line with Phase 17.1's wording. */
  const namedOwnerLine = 'You’re a risk owner on this assessment, so another Security Analyst edits, reviews, submits and releases it. You can still read it, and decide your risks when asked.';

  beforeEach(() => {
    vi.clearAllMocks();
    actionMocks.refreshAnalystAssessmentAction.mockResolvedValue({ ok: true, data: assessment });
  });

  it('shows the named owner one line under the header in place of every analyst control, none disabled', () => {
    const owned: AnalystAssessmentDetail = {
      ...assessment,
      viewerParticipation: { parts: ['risk-owner'], ownRiskIds: ['risk-1'], namedOwner: true },
      releaseForResponse: { viewerMayAct: false, assignedAnalyst: { documentId: 'alex-id', displayName: 'Alex Analyst' } },
    };
    const { container } = render(<AssessmentEditor {...editorProps} assessment={owned} riskListItems={[riskListItem]} risks={[risk]} />);
    expect(screen.getAllByText(namedOwnerLine)).toHaveLength(1);
    for (const name of [/^Release assessment$/, /^Release for response$/, /^Add Risk$/, /^Set one owner for every risk$/, /^Set owners by risk$/, /^Withdraw risk/, /^Save/]) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
    expect(screen.queryByRole('textbox', { name: 'Summary' })).not.toBeInTheDocument();
    expect(container.querySelectorAll('button:disabled, [aria-disabled="true"]')).toHaveLength(0);
  });

  /*
   * 17.1-UI-SPEC §5.4 (17.1-PLAN-CHECK ruling 35): an analyst named as executive approver reads the line in its
   * executive-approver form, and gets no edit control Strapi would refuse with ACTOR_IS_EXECUTIVE_APPROVER.
   */
  it('shows an analyst named as executive approver §5.4’s line in that form, with no edit control', () => {
    const approverLine = 'You’re an executive approver on this assessment, so another Security Analyst edits, reviews, submits and releases it. You can still read it, and decide your risks when asked.';
    const approving: AnalystAssessmentDetail = {
      ...assessment,
      viewerParticipation: { parts: ['executive-approver'], ownRiskIds: [], namedOwner: false },
      releaseForResponse: { viewerMayAct: false, assignedAnalyst: { documentId: 'alex-id', displayName: 'Alex Analyst' } },
    };
    const { container } = render(<AssessmentEditor {...editorProps} assessment={approving} riskListItems={[riskListItem]} risks={[risk]} />);
    expect(screen.getAllByText(approverLine)).toHaveLength(1);
    expect(screen.queryByText(namedOwnerLine)).not.toBeInTheDocument();
    for (const name of [/^Release assessment$/, /^Release for response$/, /^Add Risk$/, /^Set one owner for every risk$/, /^Set owners by risk$/, /^Withdraw risk/, /^Save/]) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
    expect(screen.queryByRole('textbox', { name: 'Summary' })).not.toBeInTheDocument();
    expect(container.querySelectorAll('button:disabled, [aria-disabled="true"]')).toHaveLength(0);
  });

  it('reads the risk-owner form for an analyst who is both risk owner and executive approver', () => {
    const both: AnalystAssessmentDetail = { ...assessment, viewerParticipation: { parts: ['executive-approver', 'risk-owner'], ownRiskIds: ['risk-1'], namedOwner: true } };
    render(<AssessmentEditor {...editorProps} assessment={both} riskListItems={[riskListItem]} risks={[risk]} />);
    expect(screen.getAllByText(namedOwnerLine)).toHaveLength(1);
    expect(screen.queryByText(/^You’re an executive approver on this assessment/)).not.toBeInTheDocument();
  });

  it('gives an analyst who is neither risk owner nor executive approver no line, and keeps the edit controls', () => {
    const neither: AnalystAssessmentDetail = { ...assessment, viewerParticipation: { parts: [], ownRiskIds: [], namedOwner: false } };
    render(<AssessmentEditor {...editorProps} assessment={neither} riskListItems={[riskListItem]} risks={[risk]} />);
    expect(screen.queryByText(/^You’re a risk owner on this assessment/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^You’re an executive approver on this assessment/)).not.toBeInTheDocument();
    // 18-17 (W-4): the Overview's edit control is the details' Save (its risks are edited in Risks).
    expect(screen.getByRole('button', { name: 'Save assessment' })).toBeInTheDocument();
  });

});

/*
 * Phase 17 (17-17 Task 3; 17-UI-SPEC §5.3; D-37): an analyst who takes part (a nominated risk owner here) responds from
 * their own `Your response` panel after the round panel, and on each risk they may respond on; an analyst who does not
 * sees neither, at any stage.
 */
describe('the analyst who takes part (17-17; §5.3)', () => {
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

  it('gives an analyst who takes part their own response panel after the round panel', async () => {
    const taking: AnalystAssessmentDetail = { ...open, viewerParticipation: { parts: ['risk-owner'], ownRiskIds: ['risk-1'], namedOwner: true } };
    render(<AssessmentEditor {...editorProps} assessment={taking} myResponse={mine} riskListItems={[riskListItem]} risks={[risk]} />);
    const panel = screen.getByRole('heading', { level: 2, name: 'Round 1: your response' });
    const roundPanel = screen.getByRole('heading', { level: 2, name: 'Round 1 is open for responses' });
    expect(roundPanel.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // 18-17 (W-4): Your response on their risk moved to risk-sheet-cards.test.tsx › 'gives an analyst who takes part Your response on their risk'.
    expect(await screen.findByRole('button', { name: 'Submit response' })).toBeInTheDocument();
  });

  /* 18-17 (W-4): 'names the people the analyst-participant’s draft names from MyResponse.people (amendment item 1)' moved to risk-sheet-cards.test.tsx › 'the analyst who takes part, on the sheet (17-17; §5.3; moved from the Overview, 18-17 W-4)' › 'names the people the analyst-participant’s draft names from MyResponse.people (amendment item 1)'. */

  /*
   * UR-18: an analyst who raised the request and owns no risk is known by their Requestor part, as the participant page
   * knows them: their submitted responses are the ones whose parts include requestor, and the other participants are
   * told apart from them by documentId, never by display name.
   */
  it('reads an analyst-Requestor’s submitted earlier round as Submitted, though they own no risk (UR-18)', async () => {
    const roundOne = { ...round, closedAt: '2026-11-08T01:00:00.000Z', closedBy: round.openedBy };
    const roundTwo = { ...round, number: 2, openedAt: '2026-11-09T01:00:00.000Z', closedAt: '2026-11-10T01:00:00.000Z', closedBy: round.openedBy };
    const requestorAnalyst: AnalystAssessmentDetail = {
      ...assessment,
      // Once released, no round is open and the panel lists the rounds (§6.3), the earlier one from the rounds read.
      stage: 'released',
      responseRounds: { current: null, latest: roundTwo, earlier: [roundOne], undecidedCount: 0 },
      viewerParticipation: { parts: ['requestor'], ownRiskIds: [], namedOwner: false },
      participants: [{ documentId: 'alex-id', displayName: 'Alex Analyst', parts: ['requestor'], ownedRiskCount: 0, responseStatus: 'not-submitted', submittedAt: null }],
    };
    responseActions.readResponseRoundsAction.mockImplementation(async () => ({ ok: true, data: { rounds: [
      { round: { ...roundOne, openedBy: null, closedBy: null }, responses: [{ documentId: 'response-1', responder: { documentId: 'alex-id', displayName: 'Alex Analyst' }, parts: ['requestor'], former: false, submittedAt: '2026-11-07T05:00:00.000Z', nothingToAdd: true, items: [] }] },
      { round: { ...roundTwo, openedBy: null, closedBy: null }, responses: [] },
    ] } }) as never);
    const closedMine = { ...mine, round: { number: 2, openedAt: roundTwo.openedAt, closedAt: roundTwo.closedAt }, status: 'not-submitted' as const, permittedRiskIds: [] };
    render(<AssessmentEditor {...editorProps} assessment={requestorAnalyst} myResponse={closedMine} riskListItems={[riskListItem]} risks={[risk]} viewer={{ documentId: null, displayName: 'Alex Analyst' }} />);
    const panel = (await screen.findByRole('heading', { level: 2, name: 'Response rounds' })).closest('section') as HTMLElement;
    await waitFor(() => expect(panel).toHaveTextContent(/Round 1 · .+ · Your response: Submitted/));
    expect(panel).toHaveTextContent(/Round 2 · .+ · Your response: Not submitted/);
    responseActions.readResponseRoundsAction.mockImplementation(async () => ({ ok: true, data: { rounds: [] } }));
  });

  it('names another participant who shares the analyst-Requestor’s display name in the submit confirmation (UR-18)', async () => {
    const user = userEvent.setup();
    const requestorAnalyst: AnalystAssessmentDetail = {
      ...open,
      viewerParticipation: { parts: ['requestor'], ownRiskIds: [], namedOwner: false },
      participants: [
        { documentId: 'alex-id', displayName: 'Alex Analyst', parts: ['requestor'], ownedRiskCount: 0, responseStatus: 'requested', submittedAt: null },
        { documentId: 'other-alex-id', displayName: 'Alex Analyst', parts: ['risk-owner'], ownedRiskCount: 1, responseStatus: 'requested', submittedAt: null },
      ],
    };
    const commented = { ...mine, status: 'draft' as const, savedAt: '2026-11-07T02:00:00.000Z', draft: { schemaVersion: 1 as const, nothingToAdd: false, risks: [{ riskId: 'risk-1', controls: [], comment: 'Reviewed.' }] } };
    render(<AssessmentEditor {...editorProps} assessment={requestorAnalyst} myResponse={commented} riskListItems={[riskListItem]} risks={[risk]} viewer={{ documentId: null, displayName: 'Alex Analyst' }} />);
    await user.click(await screen.findByRole('button', { name: 'Submit response' }));
    const dialog = await screen.findByRole('dialog', { name: 'Submit your response to round 1?' });
    expect(dialog).toHaveTextContent('The Security Analyst and the other participants (Alex Analyst) will see it.');
  });

  /* UR-20: a failed rounds read warns once; each later failed read replaces that warning instead of adding another. */
  it('keeps one warning for a rounds read that fails on every refresh (UR-20)', async () => {
    const warning = vi.spyOn(toast, 'warning').mockImplementation(() => 'rounds-not-refreshed');
    responseActions.readResponseRoundsAction.mockImplementation(async () => ({ ok: false, kind: 'retryable', message: 'failed' }) as never);
    const { rerender } = render(<AssessmentEditor {...editorProps} assessment={open} riskListItems={[riskListItem]} risks={[risk]} />);
    await waitFor(() => expect(warning).toHaveBeenCalledTimes(1));
    rerender(<AssessmentEditor {...editorProps} assessment={{ ...open }} riskListItems={[riskListItem]} risks={[risk]} />);
    await waitFor(() => expect(warning).toHaveBeenCalledTimes(2));
    // The second warning takes the first one's id (the id Sonner returned), so Sonner replaces it in place.
    const ids = warning.mock.calls.map(([, options]) => (options as { id?: string | number } | undefined)?.id);
    expect(ids[1]).toBe('rounds-not-refreshed');
    responseActions.readResponseRoundsAction.mockImplementation(async () => ({ ok: true, data: { rounds: [] } }));
    warning.mockRestore();
  });

  /* UR-21: the response scope is always rendered, so a participation that starts or ends never remounts the editor. */
  it('keeps the editor mounted when the viewer’s participation starts or ends (UR-21)', () => {
    const taking: AnalystAssessmentDetail = { ...open, viewerParticipation: { parts: ['risk-owner'], ownRiskIds: ['risk-1'], namedOwner: true } };
    const { rerender } = render(<AssessmentEditor {...editorProps} assessment={taking} myResponse={mine} riskListItems={[riskListItem]} risks={[risk]} />);
    const roundPanel = screen.getByRole('heading', { level: 2, name: 'Round 1 is open for responses' });
    expect(screen.getByRole('heading', { level: 2, name: 'Round 1: your response' })).toBeInTheDocument();
    rerender(<AssessmentEditor {...editorProps} assessment={taking} myResponse={null} riskListItems={[riskListItem]} risks={[risk]} />);
    expect(screen.queryByRole('heading', { level: 2, name: 'Round 1: your response' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Round 1 is open for responses' })).toBe(roundPanel);
    rerender(<AssessmentEditor {...editorProps} assessment={taking} myResponse={mine} riskListItems={[riskListItem]} risks={[risk]} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Round 1: your response' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Round 1 is open for responses' })).toBe(roundPanel);
  });

  /* UL-07 (17-UI-SPEC Review amendment R1 item 5): a failed own-response read is said in the round panel, with Try again. */
  it('reads We couldn’t load your response with Try again, which refreshes the page, when the own response could not be read (UL-07)', async () => {
    const user = userEvent.setup();
    const taking: AnalystAssessmentDetail = { ...open, viewerParticipation: { parts: ['risk-owner'], ownRiskIds: ['risk-1'], namedOwner: true } };
    render(<AssessmentEditor {...editorProps} assessment={taking} myResponseError riskListItems={[riskListItem]} risks={[risk]} />);
    const panel = screen.getByRole('region', { name: 'Round 1: your response' });
    expect(screen.getByRole('heading', { level: 2, name: 'Round 1 is open for responses' }).compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const alert = within(panel).getByRole('alert');
    expect(within(alert).getByRole('heading', { level: 3, name: 'We couldn’t load your response' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Your response' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Submit response' })).not.toBeInTheDocument();
    routerRefresh.mockClear();
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(routerRefresh).toHaveBeenCalledTimes(1);
  });

  it('gives an analyst who does not take part no response panel or area', () => {
    render(<AssessmentEditor {...editorProps} assessment={open} riskListItems={[riskListItem]} risks={[risk]} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Round 1 is open for responses' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Round 1: your response' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Your response' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Submit response' })).not.toBeInTheDocument();
  });
});

/*
 * Phase 17.1 (17.1-13; 17.1-UI-SPEC §2.2; D-08; X-47): while the review is withdrawn, the Assessment details heading and
 * each Risk card a later edit changed carry a marker; an added Risk reads Added since review and a withdrawn one
 * Withdrawn since review on its X-27 card. Markers render only on the analyst page and never for a reverted edit.
 */
describe('the X-47 change markers (17.1-13; §2.2)', () => {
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

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('marks the Assessment details heading', () => {
    render(<AssessmentEditor {...editorProps} assessment={changedSince({ assessmentChanged: true, changedRiskNumbers: ['RSK-0042'], addedRiskNumbers: ['RSK-0043'], withdrawnRiskNumbers: ['RSK-0044'] })} risks={[risk, addedRisk, withdrawnRisk]} />);
    const details = screen.getByRole('heading', { level: 2, name: 'Assessment details' }).closest('section') as HTMLElement;
    expect(within(details).getAllByText('Changed since review')).toHaveLength(1);
    // 18-17 (W-4): the cards' markers moved to risk-sheet-cards.test.tsx › 'marks the changed and added Risk cards and the withdrawn Risk’s card'.
  });

  it('shows no marker for an edit since reverted, nor once the review is current', () => {
    const view = render(<AssessmentEditor {...editorProps} assessment={changedSince({ assessmentChanged: false, changedRiskNumbers: [], addedRiskNumbers: [], withdrawnRiskNumbers: [] })} risks={[risk]} />);
    const details = screen.getByRole('heading', { level: 2, name: 'Assessment details' }).closest('section') as HTMLElement;
    expect(within(details).queryByText('Changed since review')).not.toBeInTheDocument();
    view.unmount();
    const reviewed = changedSince({ assessmentChanged: true, changedRiskNumbers: ['RSK-0042'], addedRiskNumbers: [], withdrawnRiskNumbers: [] });
    render(<AssessmentEditor {...editorProps} assessment={{ ...reviewed, review: { ...reviewed.review, state: 'current', withdrawal: null } }} risks={[risk]} />);
    const current = screen.getByRole('heading', { level: 2, name: 'Assessment details' }).closest('section') as HTMLElement;
    // 18-17 (W-4): the card's half moved to risk-sheet-cards.test.tsx › 'shows no marker for an edit since reverted, nor once the review is current'.
    expect(within(current).queryByText('Changed since review')).not.toBeInTheDocument();
  });
});

/* Phase 17.1 (17.1-13; 17.1-UI-SPEC §3; D-12): the named colleague's Peer approval section, first after the header. */
describe('the peer approver’s section on the analyst page (17.1-13; §3)', () => {
  const riley = { documentId: 'riley-id', displayName: 'Riley Chen' };
  const askedOfRiley: AnalystAssessmentDetail = {
    ...assessment,
    acceptanceRound: analystAcceptanceFacts.acceptanceRound,
    review: {
      ...analystAcceptanceFacts.review,
      state: 'current',
      reviewedAt: '2026-11-14T01:00:00.000Z',
      reviewedBy: analyst,
      peerApproval: { state: 'asked', required: true, reason: { threshold: 'critical', riskNumbers: ['RSK-0042'] }, approver: riley, requestedAt: '2026-11-14T02:00:00.000Z', approvedAt: null, approvedBy: null },
    },
    releaseForResponse: { viewerMayAct: false, assignedAnalyst: analyst },
    actions: [{ action: 'approve-as-peer', allowed: true, reason: null }],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows the named colleague Peer approval requested before the details, loaded on demand, and nobody else', async () => {
    const view = render(<AssessmentEditor {...editorProps} assessment={askedOfRiley} viewer={riley} />);
    const heading = await screen.findByRole('heading', { level: 2, name: 'Peer approval requested' });
    expect(heading.compareDocumentPosition(screen.getByRole('heading', { level: 2, name: 'Assessment details' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Approve ASM-0042' })).toBeInTheDocument();
    view.unmount();
    // Strapi serves each analyst their own act: anyone but the named colleague is refused NOT_PEER_APPROVER.
    render(<AssessmentEditor {...editorProps} assessment={{ ...askedOfRiley, actions: [{ action: 'approve-as-peer', allowed: false, reason: 'NOT_PEER_APPROVER' }] }} viewer={analyst} />);
    await screen.findByRole('heading', { level: 2, name: 'Review and submit' });
    expect(screen.queryByRole('heading', { level: 2, name: 'Peer approval requested' })).not.toBeInTheDocument();
  });

  /*
   * 17.1-18: the named colleague is known from the served approve-as-peer act, which refuses everyone else
   * NOT_PEER_APPROVER, never by an identity comparison, so the section shows even when no read served the viewer's IdamBox
   * documentId (code review WD-01).
   */
  it('shows the named colleague the section from the served act when the page holds no IdamBox id for them', async () => {
    render(<AssessmentEditor {...editorProps} assessment={askedOfRiley} viewer={{ documentId: null, displayName: 'Riley Chen' }} />);
    await screen.findByRole('heading', { level: 2, name: 'Peer approval requested' });
    expect(screen.getByRole('button', { name: 'Approve ASM-0042' })).toBeInTheDocument();
  });
});

/*
 * Phase 17.1 (17.1-14; 17.1-UI-SPEC §5.1, §5.2; D-22, D-23, D-31, D-41, D-42; X-45, X-46): while an acceptance round is
 * open the editor pauses, the round panel (loaded on demand) takes Review and submit's place, and each Risk card shows
 * its read-only Decision group. No decision control renders for the analyst (T-17.1-51); Strapi refuses every edit with
 * ACCEPTANCE_ROUND_OPEN anyway.
 */
describe('the paused editor while an acceptance round is open (17.1-14; §5.1, §5.2)', () => {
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
  const renderPaused = (overrides: Partial<AnalystAssessmentDetail> = {}) => render(
    <AssessmentEditor {...editorProps} assessment={{ ...roundOpen, ...overrides }} riskListItems={[riskListItem]} risks={[{ ...risk, riskOwner: 'riley-id' }]} viewer={analyst} />,
  );

  beforeEach(() => {
    vi.clearAllMocks();
    actionMocks.refreshAnalystAssessmentAction.mockResolvedValue({ ok: true, data: roundOpen });
  });

  /* 18-17 Task 2 (D-06): the contest points panel stays on the Overview; the cards it pointed into are the sheet's. */
  it('keeps the contest points panel on the Overview and renders no risk card while the round is open (18-17)', async () => {
    renderPaused();
    expect(await screen.findByRole('heading', { level: 2, name: 'Contest points' })).toBeInTheDocument();
    expect(document.querySelector('[data-risk-card]')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Identified Risks' })).not.toBeInTheDocument();
  });

  it('shows the round panel, loaded on demand, in place of Review and submit, and no interim release control', async () => {
    renderPaused();
    expect(await screen.findByRole('heading', { level: 2, name: 'Acceptance round 1 is open' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: 'Review and submit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: 'Release readiness' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Release assessment' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Recall round 1' })).toBeInTheDocument();
    /* WA-02: the readiness line is the served releaseReadiness, which the editor hands the panel. */
    expect(screen.getByText('Release and close once every risk has a valid decision.')).toBeInTheDocument();
  });

  it('pauses editing with §5.2’s Participants line and keeps no edit control', async () => {
    renderPaused();
    await screen.findByRole('heading', { level: 2, name: 'Acceptance round 1 is open' });
    // 18-17 (W-4): the risk list's pause line left with the list; the record's Risks route shows it in its banner (18-18, 18-UI-SPEC §7.1).
    expect(screen.getByText('Risk owners and executive approvers can change once round 1 is recalled.')).toBeInTheDocument();
    for (const name of [/^Add Risk$/, /^Withdraw risk/, /^Save/, /^Set one owner for every risk$/]) {
      expect(screen.queryByRole('button', { name }), String(name)).not.toBeInTheDocument();
    }
    expect(screen.queryByRole('textbox', { name: 'Summary' })).not.toBeInTheDocument();
  });

  /* 18-17 (W-4): 'shows each Risk’s read-only Decision group, who it waits on, and no decision control for the analyst' moved to risk-sheet-cards.test.tsx › 'the sheet while an acceptance round is open (17.1-14; §5.1, §5.2; moved from the Overview, 18-17 W-4)' › 'shows each Risk’s read-only Decision group, who it waits on, and no decision control for the analyst'. */

  /*
   * 17.1-15 Task 4 (17.1-UI-SPEC §5.4; D-31; 17.1-PLAN-CHECK iteration 2, decision 11): an analyst named as a risk owner
   * gets the participant round panel, with the id your-decisions, and the decision area on their risk only.
   */
  it('gives an analyst named as a risk owner the your-decisions panel', async () => {
    const theirs = { ...awaitingRisk, viewerActs: [{ act: 'decide' as const, part: 'risk-owner' as const, allowed: true, pending: true, because: null, previewReviewDate: '2027-11-14', acceptAvailable: true, plannedControlLabel: null, revisesDecisionId: null, approvesDecisionId: null }] };
    renderPaused({ risks: [theirs], viewerParticipation: { parts: ['risk-owner'], ownRiskIds: ['risk-1'], namedOwner: true } } as unknown as Partial<AnalystAssessmentDetail>);
    expect(await screen.findByRole('heading', { level: 2, name: 'Acceptance round 1: your decisions' })).toBeInTheDocument();
    const panel = document.getElementById('your-decisions');
    expect(panel).not.toBeNull();
    expect(panel).toHaveAttribute('tabindex', '-1');
    expect(screen.getByText('You’re a risk owner on this assessment, so another Security Analyst edits, reviews, submits and releases it. You can still read it, and decide your risks when asked.')).toBeInTheDocument();
    // 18-17 (W-4): the decision area on their risk moved to risk-sheet-cards.test.tsx › 'gives an analyst named as a risk owner the decision area on their risk'.
  });

  /*
   * 17.2-13 Task 2 (17.2-PLAN-CHECK ruling 16; 17.1's ruling 35; D-11, D-19): an analyst named risk owner sends back
   * from the participant round panel with the same control and confirmation, from the analyst detail's served
   * viewerContestActs; the assigned analyst, whose detail serves null, sees no control and no line.
   */
  it('gives an analyst named risk owner Send back and its confirmation in the participant round panel', async () => {
    const user = userEvent.setup();
    const contestActions = await import('@/features/contest-points/contest-actions');
    /* The points panel reads on demand too; the confirmation's read is the one that asks for the viewer's own points. */
    vi.mocked(contestActions.loadContestPointsAction).mockImplementation(async (input) => ((input as { filter?: { mine?: boolean } }).filter?.mine ? {
      ok: true,
      data: {
        points: [{
          number: 1, status: 'open', leftAssessment: false, reason: 'The plan names a tool we retired.', raisedBy: { name: 'Bob Doe' }, raiserParts: ['risk-owner'],
          roundNumber: 1, raisedAt: '2026-11-12T03:00:00.000Z', latestAnswer: null, replyCount: 0, followsUpNumber: null,
          target: { kind: 'risk-field', field: 'treatmentPlan', key: 'risk:risk-1:treatmentPlan', label: 'R-002 · Treatment plan', riskId: 'risk-1', riskNumber: 'RSK-0042', controlImplementationId: null, controlName: null },
        }],
        pagination: { page: 1, pageSize: 25, pageCount: 1, total: 1 },
        counts: { open: 1, answered: 0, closed: 0 },
      },
    } : new Promise(() => {})) as never);
    const theirs = { ...awaitingRisk, viewerActs: [{ act: 'decide' as const, part: 'risk-owner' as const, allowed: true, pending: true, because: null, previewReviewDate: '2027-11-14', acceptAvailable: true, plannedControlLabel: null, revisesDecisionId: null, approvesDecisionId: null }] };
    renderPaused({
      risks: [theirs], viewerParticipation: { parts: ['risk-owner'], ownRiskIds: ['risk-1'], namedOwner: true },
      viewerContestActs: { raise: { allowed: true }, sendBack: { allowed: true, ownOpenPointCount: 1 } },
      contestTargetVocabulary: { assessmentFields: [], riskFields: [], controlImplementationCovers: [] },
    } as unknown as Partial<AnalystAssessmentDetail>);
    const panel = await screen.findByRole('region', { name: 'Acceptance round 1: your decisions' });
    await user.click(within(panel).getByRole('button', { name: 'Send back' }));
    const dialog = await screen.findByRole('dialog', { name: 'Send ASM-0042 back to the Security Analyst?' });
    /* WC-11: the line's target label sits in a <bdi> after its point number. */
    expect((await within(dialog).findByText('R-002 · Treatment plan', { selector: 'bdi' })).closest('li')).toHaveTextContent('Point 1 · R-002 · Treatment plan');
    expect(within(dialog).getByRole('button', { name: 'Send back' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Keep round open' })).toBeInTheDocument();
  });

  it('offers the assigned analyst, whose detail serves viewerContestActs: null, no Send back and no line', async () => {
    const theirs = { ...awaitingRisk, viewerActs: [{ act: 'decide' as const, part: 'risk-owner' as const, allowed: true, pending: true, because: null, previewReviewDate: '2027-11-14', acceptAvailable: true, plannedControlLabel: null, revisesDecisionId: null, approvesDecisionId: null }] };
    renderPaused({ risks: [theirs], viewerParticipation: { parts: ['risk-owner'], ownRiskIds: ['risk-1'], namedOwner: true }, viewerContestActs: null, contestTargetVocabulary: null } as unknown as Partial<AnalystAssessmentDetail>);
    await screen.findByRole('region', { name: 'Acceptance round 1: your decisions' });
    expect(screen.queryByRole('button', { name: 'Send back' })).not.toBeInTheDocument();
    expect(screen.queryByText(/^To send the assessment back, raise a contest point first/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Risk owners and executive approvers can send the assessment back/)).not.toBeInTheDocument();
  });

  /* 18-17 (W-4): 'pre-fills an analyst decider’s area from the recommendation’s advice, treatment owner and resolve date' moved to risk-sheet-cards.test.tsx › 'the sheet while an acceptance round is open (17.1-14; §5.1, §5.2; moved from the Overview, 18-17 W-4)' › 'pre-fills an analyst decider’s area from the recommendation’s advice, treatment owner and resolve date'. */

  /* 18-17 (W-4): 'words a risk owner the page cannot name as the risk owner, never by documentId' moved to risk-sheet-cards.test.tsx › 'the sheet while an acceptance round is open (17.1-14; §5.1, §5.2; moved from the Overview, 18-17 W-4)' › 'words a risk owner the page cannot name as the risk owner, never by documentId'. */

  it('gives an analyst named on no risk no your-decisions panel and no decision area', async () => {
    renderPaused();
    await screen.findByRole('heading', { level: 2, name: 'Acceptance round 1 is open' });
    expect(document.getElementById('your-decisions')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Your decision' })).not.toBeInTheDocument();
  });

  /*
   * 18-17 (W-4; Task 3, ruling 18): the Overview lists no risks, so the panel's figure opens the Risks route under the
   * decision column's two awaiting states, the address `?risks=awaiting` forwards to; Show's Awaiting option left with
   * the list (risk-table-views.test.tsx, Show).
   */
  it('opens the risks awaiting a decision on the Risks route from the panel’s figure', async () => {
    renderPaused();
    await userEvent.click(await screen.findByRole('button', { name: '1 risk awaits a decision' }));
    expect(routerPush).toHaveBeenLastCalledWith(risksForwardHref('assessment/id', 'awaiting'));
    expect(routerPush.mock.lastCall?.[0]).toMatch(/\/risks\?filter=decision%3AoneOf%3Aawaiting-owner%7Cawaiting-executive$/);
  });

  /* 18-17 (ruling 18): an old card fragment naming one of the record's risks opens that risk's sheet on the Risks route. */
  it('forwards a card fragment naming one of its risks to the risk’s sheet, and leaves its own fragments alone', async () => {
    window.history.replaceState(null, '', '/app/review/assessments/assessment%2Fid#risk-risk-1-responses');
    try {
      renderPaused();
      await screen.findByRole('button', { name: '1 risk awaits a decision' });
      await waitFor(() => expect(routerReplace).toHaveBeenCalledWith('/app/review/assessments/assessment%2Fid/risks?risk=RSK-0042#risk-risk-1-responses'));
    } finally {
      window.history.replaceState(null, '', '/');
    }
  });

  it('releases and closes from the panel with the served tokens, then shows the released page with focus on its title', async () => {
    const decided = {
      ...roundOpen,
      actions: [{ action: 'recall' as const, allowed: true, reason: null }, { action: 'release-and-close' as const, allowed: true, reason: null }],
      acceptanceRound: { current: round1, latest: round1, progress: { decided: 1, total: 1 }, waitingOn: [], lastDecisionId: 'decision-42' },
      releaseReadiness: { ready: true, requirements: [] },
    } as AnalystAssessmentDetail;
    actionMocks.releaseAssessmentAction.mockResolvedValue({
      ok: true,
      data: { ...decided, assessmentStatus: 'approved', assessmentDate: '2026-11-12T02:00:00.000Z', approvalDate: '2026-11-12T02:00:00.000Z', approvedBy: analyst },
    });
    render(inRecordFrame(<AssessmentEditor {...editorProps} assessment={decided} riskListItems={[riskListItem]} risks={[risk]} viewer={analyst} />, decided));
    await userEvent.click(await screen.findByRole('button', { name: 'Release and close' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Release and close' }));
    await waitFor(() => expect(actionMocks.releaseAssessmentAction).toHaveBeenCalledWith({ assessmentId: 'assessment/id', roundNumber: 1, lastDecisionId: 'decision-42', assignedAnalystName: 'Bob Doe' }));
    expect(await screen.findByText('Assessment released')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus());
    expect(screen.queryByRole('heading', { level: 2, name: /Acceptance round/ })).not.toBeInTheDocument();
  });

  /* Code review WA-12: the released answer is released by definition, so each risk shows its decision before the refresh lands. */
  it('shows the released page at once after release and close, before the page’s next read', async () => {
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
    actionMocks.releaseAssessmentAction.mockResolvedValue({
      ok: true,
      data: { ...decided, assessmentStatus: 'approved', assessmentDate: '2026-11-12T02:00:00.000Z', approvalDate: '2026-11-12T02:00:00.000Z', approvedBy: analyst },
    });
    render(<AssessmentEditor {...editorProps} assessment={decided} riskListItems={[riskListItem]} risks={[risk]} viewer={analyst} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Release and close' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Release and close' }));
    expect(await screen.findByText('Assessment released')).toBeInTheDocument();
    // 18-17 (W-4): the risk's decision group moved to risk-sheet-cards.test.tsx › 'shows a released risk’s decision group from the read’s decision block (split from: …)'.
  });
});

/* 17.1-14 Task 2 (17.1-UI-SPEC §2.2, §5.3; D-25, D-40; X-47): after a recall the editor reopens, and between rounds each risk says what a resubmission voids. */
describe('recall and between rounds (17.1-14; §2.2, §5.3)', () => {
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

  /* 18-17 (W-4): 'says on the Risk card that a standing decision stands if the analyst submits again' moved to risk-sheet-cards.test.tsx › 'between rounds on the sheet (17.1-14; §2.2, §5.3; moved from the Overview, 18-17 W-4)' › 'says on the Risk card that a standing decision stands if the analyst submits again'. */

  /* 18-17 (W-4): 'marks a changed Risk Will be decided again' moved to risk-sheet-cards.test.tsx › 'between rounds on the sheet (17.1-14; §2.2, §5.3; moved from the Overview, 18-17 W-4)' › 'marks a changed Risk Will be decided again'. */

  it('moves focus to Review and submit once the recalled page shows it', async () => {
    acceptanceActions.recallAcceptanceRoundAction.mockResolvedValue({ ok: true, data: recalled });
    const open = {
      ...between(null),
      acceptanceRound: { current: round1, latest: round1, progress: { decided: 0, total: 1 }, waitingOn: [], lastDecisionId: null },
      actions: [{ action: 'recall' as const, allowed: true, reason: null }],
    } as AnalystAssessmentDetail;
    const view = render(<AssessmentEditor {...editorProps} assessment={open} risks={[risk]} viewer={analyst} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Recall round 1' }));
    const dialog = await screen.findByRole('dialog', { name: 'Recall acceptance round 1?' });
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Reason (participants will see this)' }), 'R-2 needs a new control.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Recall round 1' }));
    await waitFor(() => expect(routerRefresh).toHaveBeenCalled());
    view.rerender(<AssessmentEditor {...editorProps} assessment={between(null)} risks={[risk]} viewer={analyst} />);
    const heading = await screen.findByRole('heading', { level: 2, name: 'Review and submit' });
    await waitFor(() => expect(heading).toHaveFocus());
  });
});

/*
 * 17.1-UI-SPEC §2.4 (code review WA-03): after a submission the page refreshes into the round-open state, and focus moves
 * to the acceptance round panel's h2 once that panel, loaded on demand, renders.
 */
describe('focus after Submit (§2.4)', () => {
  const round1 = { number: 1, openedAt: '2026-11-10T01:00:00.000Z', openedBy: analyst, message: null, closedAt: null, closedBy: null, outcome: null, outcomeReason: null, closedByParts: null };
  const submittable = {
    ...assessment,
    releaseForResponse: { viewerMayAct: false, assignedAnalyst: analyst },
    review: { ...analystAcceptanceFacts.review, state: 'current', reviewedAt: '2026-11-14T01:00:00.000Z', reviewedBy: analyst },
    submissionReadiness: { ready: true, requirements: [] },
    actions: [{ action: 'submit', allowed: true, reason: null }],
  } as unknown as AnalystAssessmentDetail;
  const roundOpen = {
    ...submittable,
    acceptanceRound: { current: round1, latest: round1, progress: { decided: 0, total: 1 }, waitingOn: [], lastDecisionId: null },
    releaseReadiness: { ready: false, requirements: [] },
    actions: [{ action: 'recall', allowed: true, reason: null }],
  } as unknown as AnalystAssessmentDetail;

  beforeEach(() => {
    vi.clearAllMocks();
    actionMocks.refreshAnalystAssessmentAction.mockResolvedValue({ ok: true, data: roundOpen });
  });

  it('moves focus to the acceptance round’s heading once the refreshed page shows the round', async () => {
    reviewActions.submitFinalAssessmentAction.mockResolvedValue({ ok: true, data: round1 });
    const view = render(<AssessmentEditor {...editorProps} assessment={submittable} risks={[risk]} viewer={analyst} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Submit final assessment' }));
    const dialog = await screen.findByRole('dialog', { name: 'Submit the final assessment for ASM-0042?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Submit final assessment' }));
    await waitFor(() => expect(routerRefresh).toHaveBeenCalled());
    view.rerender(<AssessmentEditor {...editorProps} assessment={roundOpen} risks={[risk]} viewer={analyst} />);
    const heading = await screen.findByRole('heading', { level: 2, name: 'Acceptance round 1 is open' });
    await waitFor(() => expect(heading).toHaveFocus());
  });

  it('leaves focus alone when the page shows a round it was not asked to focus', async () => {
    const view = render(<AssessmentEditor {...editorProps} assessment={submittable} risks={[risk]} viewer={analyst} />);
    await screen.findByRole('button', { name: 'Submit final assessment' });
    view.rerender(<AssessmentEditor {...editorProps} assessment={roundOpen} risks={[risk]} viewer={analyst} />);
    const heading = await screen.findByRole('heading', { level: 2, name: 'Acceptance round 1 is open' });
    expect(heading).not.toHaveFocus();
  });
});

/* 17.1-14 Task 4 (17.1-UI-SPEC §2.6, §9, §14, "Voice"; D-20, D-44, D-51, D-66; Pitfall 17; UI-D17). */
describe('the analyst recommends, and the released overview names the review (17.1-14; §2.6, §9)', () => {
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

  it('renders no visible Accept on the analyst editor in any state', async () => {
    const editable = render(<AssessmentEditor {...editorProps} />);
    expectNoVisibleAccept('editable');
    editable.unmount();
    const paused = render(<AssessmentEditor {...editorProps} assessment={{ ...assessment, actions: [{ action: 'recall', allowed: true, reason: null }], acceptanceRound: { current: round1, latest: round1, progress: { decided: 0, total: 1 }, waitingOn: [], lastDecisionId: null } }} riskListItems={[riskListItem]} viewer={analyst} />);
    await screen.findByRole('heading', { level: 2, name: 'Acceptance round 1 is open' });
    expectNoVisibleAccept('paused');
    paused.unmount();
    render(<AssessmentEditor {...editorProps} assessment={releasedReview} riskListItems={[riskListItem]} />);
    expectNoVisibleAccept('released');
  });

  /* 18-17 (W-4): 'shows the exemption read-only once the assessment is released' moved to risk-sheet-cards.test.tsx › 'the analyst recommends, on the sheet (17.1-14; §2.6, §9; moved from the Overview, 18-17 W-4)' › 'shows the exemption read-only once the assessment is released'. */

  it('adds Reviewed by and Peer approved by to the released overview', () => {
    const view = render(<AssessmentEditor {...editorProps} assessment={releasedReview} riskListItems={[riskListItem]} />);
    expect(definitionValue('Reviewed by')).toHaveTextContent(/^Bob Doe · .+2026$/);
    expect(definitionValue('Peer approved by')).toHaveTextContent(/^Not needed$/);
    view.unmount();
    const approved = {
      ...releasedReview,
      review: { ...releasedReview.review, peerApproval: { ...releasedReview.review.peerApproval, state: 'approved' as const, required: true, approver: sam, approvedBy: sam, approvedAt: '2026-08-29T04:00:00.000Z' } },
    } as AnalystAssessmentDetail;
    render(<AssessmentEditor {...editorProps} assessment={approved} riskListItems={[riskListItem]} />);
    expect(definitionValue('Peer approved by')).toHaveTextContent(/^Sam Reyes · .+2026$/);
  });

  it('keeps the overview facts off an unreleased assessment', () => {
    render(<AssessmentEditor {...editorProps} assessment={{ ...assessment, actions: [{ action: 'recall', allowed: true, reason: null }], acceptanceRound: { current: round1, latest: round1, progress: { decided: 0, total: 1 }, waitingOn: [], lastDecisionId: null } }} riskListItems={[riskListItem]} viewer={analyst} />);
    expect(screen.queryByText('Reviewed by')).not.toBeInTheDocument();
    expect(screen.queryByText('Peer approved by')).not.toBeInTheDocument();
  });
});

/* 17.2-PLAN-CHECK ruling 23 and 27 (17.2-11): a returned round is between rounds, as a recalled one is, so X-47 reads the same. */
describe('acceptanceBetweenRounds', () => {
  it('reads a recalled or a returned latest round as between rounds, and nothing while a round is open or none closed', async () => {
    const { acceptanceBetweenRounds } = await import('./assessment-editor');
    expect(acceptanceBetweenRounds(false, 'recalled')).toBe(true);
    expect(acceptanceBetweenRounds(false, 'returned')).toBe(true);
    expect(acceptanceBetweenRounds(true, 'returned')).toBe(false);
    expect(acceptanceBetweenRounds(false, 'completed')).toBe(false);
    expect(acceptanceBetweenRounds(false, null)).toBe(false);
  });
});

/*
 * Phase 17.2 (17.2-12; D-16, D-23; 17.2-UI-SPEC §2; F-W6; 17.2-PLAN-CHECK ruling 16): the editor shows the participants'
 * markers after any X-47 marker, and an analyst who takes part gets Contest from the served viewerContestActs alone.
 */
describe('contest markers and the analyst who takes part (17.2-12)', () => {
  const counted: AnalystAssessmentDetail = {
    ...assessment,
    contestPoints: { counts: { open: 2, answered: 1, closed: 0 }, byTarget: [], byRisk: [{ riskId: 'risk-1', open: 2, answered: 1, closed: 0 }] },
  } as AnalystAssessmentDetail;

  /* 18-17 (W-4): 'shows the risk’s roll-up marker on its card header and no Contest for an analyst who takes no part' moved to risk-sheet-cards.test.tsx › 'contest markers on the sheet (17.2-12; moved from the Overview, 18-17 W-4)' › 'shows the risk’s roll-up marker on its card header and no Contest for an analyst who takes no part'. */

  /* 18-17 (W-4): 'opens the panel on the risk from its roll-up marker (17.2-13; ruling 32)' retired: the roll-up marker is on the sheet in Risks, whose way back to the Overview's panel is 18-17 Task 3's (its verify names the contest marker's way back). Covered by risk-sheet-cards.test.tsx › 'opens the Overview’s points panel filtered to the risk from the card’s roll-up marker in the sheet (TE-04)' and contest-acts.test.tsx › 'opens the Overview’s points panel with its filter from a marker in the sheet on the Risks route' (18-REVIEW TE-04). */

  /* 18-17 (W-4): 'gives an analyst named risk owner Contest on the risk from the served viewerContestActs' moved to risk-sheet-cards.test.tsx › 'contest markers on the sheet (17.2-12; moved from the Overview, 18-17 W-4)' › 'gives an analyst named risk owner Contest on the risk from the served viewerContestActs'. */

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

  it('offers an analyst who takes part Contest on the Assessment details and the served assessment fields in the raise form', async () => {
    const user = userEvent.setup();
    render(<AssessmentEditor {...editorProps} assessment={takingWith(servedVocabulary)} risks={[risk]} />);
    await user.click(screen.getByRole('button', { name: 'Contest the assessment details' }));
    const form = await screen.findByRole('dialog', { name: 'Raise a contest point' });
    expect(within(form).getByRole('option', { name: 'Assessment details' })).toBeInTheDocument();
    expect(within(form).getByRole('radio', { name: 'Summary' })).toBeInTheDocument();
    expect(within(form).getByRole('radio', { name: 'Overall rating' })).toBeInTheDocument();
  });

  /* 18-17 (W-4): 'offers the served risk fields when an analyst who takes part contests a risk' moved to risk-sheet-cards.test.tsx › 'contest markers on the sheet (17.2-12; moved from the Overview, 18-17 W-4)' › 'offers the served risk fields when an analyst who takes part contests a risk'. */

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

  /* 18-17 (W-4): 'marks every served risk field in the Risk form, the owners and dates included, named from the served vocabulary' moved to risk-sheet-cards.test.tsx › 'contest markers on the sheet (17.2-12; moved from the Overview, 18-17 W-4)' › 'marks every served risk field in the Risk form, the owners and dates included, named from the served vocabulary'. */

  /* 18-17 (W-4): 'names the markers by the editor’s labels for an analyst who takes no part, who is served no vocabulary' moved to risk-sheet-cards.test.tsx › 'contest markers on the sheet (17.2-12; moved from the Overview, 18-17 W-4)' › 'names the markers by the editor’s labels for an analyst who takes no part, who is served no vocabulary'. */

  /* 18-17 (W-4): 'marks the executive approver on a risk whose served rating needs one, named from the served vocabulary' moved to risk-sheet-cards.test.tsx › 'contest markers on the sheet (17.2-12; moved from the Overview, 18-17 W-4)' › 'marks the executive approver on a risk whose served rating needs one, named from the served vocabulary'. */

  /* WH-02 with R11: per-field markers on the Assessment details and the control rows; the heading's roll-up is withdrawn. */
  it('marks the Assessment details fields, with no roll-up on the details heading', () => {
    const marked = { ...counted, contestPoints: fieldCounts, viewerContestActs: { raise: { allowed: false, reason: 'ACCEPTANCE_ROUND_NOT_OPEN' }, sendBack: { allowed: false, reason: 'ACCEPTANCE_ROUND_NOT_OPEN', ownOpenPointCount: 0 } }, contestTargetVocabulary: fieldVocabulary } as unknown as AnalystAssessmentDetail;
    render(<AssessmentEditor {...editorProps} assessment={marked} risks={[risk]} />);
    expect(screen.getByRole('button', { name: '1 contest point on Assessment details · Summary: 1 open, 0 answered' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '1 contest point on Assessment details · Next review date: 1 open, 0 answered' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^\d+ contest points? on Assessment details: / })).not.toBeInTheDocument();
    // 18-17 (W-4): the control row's marker moved to risk-sheet-cards.test.tsx › 'marks the control implementation’s row'.
  });

  /* 18-17 (W-4): 'marks a control implementation’s row in the read-only editor while a round is open' moved to risk-sheet-cards.test.tsx › 'contest markers on the sheet (17.2-12; moved from the Overview, 18-17 W-4)' › 'marks a control implementation’s row in the read-only editor while a round is open'. */

  /* WH-07 (§3.2 Apply): the editor re-reads the assessment after its raise, and after the raise's Undo. */
  it('reads the assessment again once the analyst’s raise lands', async () => {
    const user = userEvent.setup();
    const { raiseContestPointAction } = await import('@/features/contest-points/contest-actions');
    vi.mocked(raiseContestPointAction).mockResolvedValue({ ok: true, data: { number: 4, status: 'open', target: { kind: 'risk', field: null, key: 'risk:risk-1', label: 'RSK-0042', riskId: 'risk-1', riskNumber: 'RSK-0042', controlImplementationId: null, controlName: null }, leftAssessment: false, reason: 'No owner.', raisedBy: { name: 'Bob Doe' }, raiserParts: ['risk-owner'], roundNumber: 1, raisedAt: '2026-11-12T03:00:00.000Z', latestAnswer: null, replyCount: 0, followsUpNumber: null, snapshot: null, comparison: null, thread: { entries: [], earlierCount: 0 }, viewerActs: { reply: { allowed: true }, answer: { allowed: false, outcomes: [] }, resolve: { allowed: false }, withdraw: { allowed: true }, undo: { allowed: false } } } } as never);
    actionMocks.refreshAnalystAssessmentAction.mockResolvedValue({ ok: true, data: takingWith(servedVocabulary) });
    render(<AssessmentEditor {...editorProps} assessment={takingWith(servedVocabulary)} risks={[risk]} />);
    // 18-17 (W-4): raised from the Assessment details heading, the Overview's own Contest, since its risks' cards left it.
    await user.click(screen.getByRole('button', { name: 'Contest the assessment details' }));
    const form = await screen.findByRole('dialog', { name: 'Raise a contest point' });
    await user.click(within(form).getByRole('radio', { name: 'Summary' }));
    await user.type(within(form).getByRole('textbox', { name: 'Reason' }), 'No owner.');
    await user.click(within(form).getByRole('button', { name: 'Raise contest point' }));
    await waitFor(() => expect(actionMocks.refreshAnalystAssessmentAction).toHaveBeenCalledWith({ assessmentId: 'assessment/id' }));
  });

  it('offers no Contest on the Assessment details to an analyst who takes no part', () => {
    const none = { ...counted, viewerContestActs: null, contestTargetVocabulary: null } as unknown as AnalystAssessmentDetail;
    render(<AssessmentEditor {...editorProps} assessment={none} risks={[risk]} />);
    expect(screen.queryByRole('button', { name: 'Contest the assessment details' })).not.toBeInTheDocument();
    // 18-17 (W-4): the risk's half moved to risk-sheet-cards.test.tsx › 'offers no Contest on the Assessment details to an analyst who takes no part'.
  });
});

/*
 * 18-17 (W-4): 'the analyst’s read-only risk shows the served contest targets (pilot amendment 11; ruling 44; V-01)' moved
 * whole, its eight cases unchanged in what they assert, to risk-sheet-cards.test.tsx › 'the analyst’s read-only risk on the
 * sheet shows the served contest targets (pilot amendment 11; ruling 44; V-01; moved from the Overview, 18-17 W-4)'.
 */
