import '@testing-library/jest-dom/vitest';

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ReactNode } from 'react';

import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AnalystAssessmentDetail, AnalystRiskDetail } from './assessment-schema';

/*
 * WR-206: on the analyst assessment route only the reads the editor cannot work without block it. The Risk Types
 * always do; the served Risk list does when the assessment is read-only, because the released view reads it (D-34).
 * The originating request feeds only the pickers' suggestions (D-30), so a failed request read leaves the editor
 * searching only, as the Risk Register's Risk page does (research Open Question 2). For an editable assessment the
 * Risk list only names the saved systems and assets, so its failure leaves those names unavailable, never an id.
 * A permission refusal of a read the editor depends on still shows the permission state.
 */

const mocks = vi.hoisted(() => ({
  canViewerReviewAssessments: vi.fn(),
  getAnalystAssessment: vi.fn(),
  getRequest: vi.fn(),
  listAssessmentRisks: vi.fn(),
  listControlImplementations: vi.fn(),
  listRiskTypes: vi.fn(),
  listRiskAiProposals: vi.fn(),
  getMyResponse: vi.fn(),
  notFound: vi.fn(),
  viewerCapabilities: vi.fn(async () => new Set<string>()),
}));

class TestResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', TestResizeObserver);

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  notFound: mocks.notFound,
  usePathname: () => '/app/review/assessments/assessment-1',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/lib/capabilities/analyst-review-gate', () => ({ canViewerReviewAssessments: mocks.canViewerReviewAssessments }));
// Phase 19 (19-12): the released header's Export reads the session's capabilities; its action is the export Server Action.
vi.mock('@/lib/capabilities/viewer-capabilities', () => ({ viewerCapabilities: mocks.viewerCapabilities }));
vi.mock('@/features/exports/export-actions', () => ({ exportReleasedAssessmentAction: vi.fn() }));
vi.mock('@/features/assessments/assessment-service', () => ({
  getAnalystAssessment: mocks.getAnalystAssessment,
  listAssessmentRisks: mocks.listAssessmentRisks,
  listControlImplementations: mocks.listControlImplementations,
  listRiskTypes: mocks.listRiskTypes,
}));
vi.mock('@/features/requests/request-service', () => ({ getRequest: mocks.getRequest }));
vi.mock('@/features/risk-curation/risk-curation-service', () => ({ listRiskAiProposals: mocks.listRiskAiProposals }));
// Phase 17 (§5.3; UL-07): an analyst who takes part reads their own response; the round panel's actions are mocked.
vi.mock('@/features/responses/responses-service', () => ({ getMyResponse: mocks.getMyResponse }));
vi.mock('@/features/responses/response-actions', () => ({
  releaseForResponseAction: vi.fn(),
  closeResponseRoundAction: vi.fn(),
  nominateRiskOwnersAction: vi.fn(),
  readResponseRoundsAction: vi.fn(async () => ({ ok: true, data: { rounds: [] } })),
  decideResponseItemsAction: vi.fn(),
  saveMyResponseAction: vi.fn(),
  submitMyResponseAction: vi.fn(),
}));
vi.mock('@/lib/auth/development-session-adapter', () => ({
  getSessionAdapter: () => ({ current: async () => ({ displayName: 'Bob Doe', developmentRole: 'security-analyst' }) }),
}));
vi.mock('@/features/requests/request-actions', () => ({
  revertRequestToDraftAction: vi.fn(),
  searchInformationAssetsAction: vi.fn(),
  searchInformationSystemsAction: vi.fn(),
}));
vi.mock('@/features/assessments/assessment-actions', () => ({
  createControlImplementationAction: vi.fn(),
  createRiskAction: vi.fn(),
  deleteControlImplementationAction: vi.fn(),
  refreshAnalystAssessmentAction: vi.fn(),
  releaseAssessmentAction: vi.fn(),
  saveAssessmentAction: vi.fn(),
  searchActiveUsersAction: vi.fn(),
  searchControlsAction: vi.fn(),
  updateControlImplementationAction: vi.fn(),
  updateRiskAction: vi.fn(),
}));

import { AssessmentEditorContent } from '../../../app/(app)/app/review/assessments/[documentId]/(record)/page';
import { analystAcceptanceFacts, withRiskAcceptance } from '@/test/analyst-acceptance-fixtures';
import { RecordHeaderActionsProvider } from '@/components/csrm/record-header-actions';
import { AssessmentRecordHeader } from './assessment-record-header';

const props = () => ({ params: Promise.resolve({ documentId: 'assessment-1' }) });
const analyst = { documentId: 'bob-id', displayName: 'Bob Doe' };

const risk = {
  documentId: 'risk-1', riskNumber: 'RSK-0001', issueStatement: null, riskStatement: 'Portal compromise.', riskCategory: null,
  riskSubCategory: null, riskCause: null, potentialImpact: null, riskType: null, riskOwner: null,
  informationSystemImpacted: 'system-1', informationAssetImpacted: null, dataClassification: null, inherentLikelihood: null,
  highestInherentConsequence: null, inherentRating: null, inherentRatingRationale: null, residualLikelihood: null,
  highestResidualConsequence: null, residualRating: null, residualRatingRationale: null, controlEffectiveness: null,
  riskVelocity: null, identifiedDate: null, targetDate: null, closureDate: null, isExempted: null, exemptionReviewDate: null,
  escalationDetails: null, comments: null, riskCommunicationDate: null, treatmentAction: null, treatmentPlan: null,
  treatmentOwner: null, treatmentResolveDate: null, treatmentStatus: null, aiProvenance: null, withdrawal: null,
} satisfies AnalystRiskDetail;

const editable: AnalystAssessmentDetail = {
  actor: 'analyst',
  released: false,
  // Plan 17-09 (D-06, D-10, D-13, D-37): the response stage, before any round.
  stage: 'not-shared' as const, participants: [], responseRounds: { current: null, latest: null, earlier: [], undecidedCount: 0 }, releaseForResponseReadiness: { ready: false, requirements: [], undecidedFromEarlierRounds: 0 }, releaseForResponse: { viewerMayAct: false, assignedAnalyst: null }, viewerParticipation: { parts: [], ownRiskIds: [], namedOwner: false },
  documentId: 'assessment-1',
  assessmentNumber: 'ASM-0001',
  assessmentStatus: 'in-review',
  assessmentDate: null,
  generatedDate: '2026-08-30T01:00:00.000Z',
  nextReviewDate: null,
  approvalDate: null,
  summary: 'Portal assessment.',
  overallRating: null,
  overallControlEffectiveness: null,
  recommendationsSummary: null,
  overallRiskRationale: null,
  assessmentRequest: { documentId: 'request-1', requestNumber: 'RAR-0001', title: 'Portal review', requestStatus: 'under-review' },
  generatedBy: analyst,
  reviewedBy: null,
  approvedBy: null,
  risks: [withRiskAcceptance(risk)],
  ownerLabels: [analyst],
  generation: null,
  aiProvenance: null,
  releaseReadiness: { ready: false, requirements: [] },
  ...analystAcceptanceFacts,
};

const released: AnalystAssessmentDetail = {
  ...editable,
  released: true,
  assessmentStatus: 'approved',
  assessmentDate: '2026-08-31T01:00:00.000Z',
  approvalDate: '2026-08-31T01:00:00.000Z',
  approvedBy: analyst,
};

const ok = <T,>(data: T) => ({ data, error: null });
const failed = (status: number) => ({ data: null, error: { status, message: 'raw internal detail' } });
const request = { documentId: 'request-1', informationSystems: [{ documentId: 'system-2', name: 'Payments gateway' }], informationAssets: [] };
const riskListItem = {
  documentId: 'risk-1', riskNumber: 'RSK-0001', riskStatement: 'Portal compromise.',
  informationSystemImpacted: { documentId: 'system-1', name: 'Customer portal' }, informationAssetImpacted: null,
  inherentLikelihood: null, highestInherentConsequence: null, inherentRating: null, residualLikelihood: null,
  highestResidualConsequence: null, residualRating: null, treatmentAction: null, treatmentPlan: null, treatmentStatus: null,
  riskOwner: null, treatmentOwner: null, targetDate: null,
};

/*
 * 18-17 (18-UI-SPEC §1.1): the record's layout renders the page header for a read record, so the page renders none of its
 * own; inRecordFrame renders it as the layout does, for the cases that read the header.
 */
function inRecordFrame(page: ReactNode, record: AnalystAssessmentDetail) {
  return (
    <RecordHeaderActionsProvider>
      <AssessmentRecordHeader assessment={record} />
      {page}
    </RecordHeaderActionsProvider>
  );
}

function editorLoaded() {
  expect(document.querySelector('.page-header'), 'the record frame, not the page, renders the header').toBeNull();
  expect(screen.getByRole('button', { name: 'Save assessment' })).toBeInTheDocument();
  expect(screen.queryByText('We couldn’t load this assessment')).not.toBeInTheDocument();
  expect(screen.queryByText('You don’t have permission to review this assessment')).not.toBeInTheDocument();
}

describe('the analyst assessment route’s optional reads (WR-206)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.canViewerReviewAssessments.mockResolvedValue(true);
    mocks.getAnalystAssessment.mockResolvedValue(ok(editable));
    mocks.listRiskTypes.mockResolvedValue(ok([]));
    mocks.listAssessmentRisks.mockResolvedValue(ok([riskListItem]));
    mocks.getRequest.mockResolvedValue(ok(request));
    mocks.listControlImplementations.mockResolvedValue(ok([]));
    mocks.listRiskAiProposals.mockResolvedValue(failed(503));
  });

  /*
   * 18-17 (W-4): split. The Overview renders no risk form, so naming the saved system from the Risk list moved to the risk's
   * sheet: risk-sheet-cards.test.tsx › 'the Risk form and mitigation controls on the sheet (moved from the Overview, 18-17
   * W-4)' › 'names the saved system from the served Risk list’s labels when the request serves no selections'.
   */
  it('keeps the editor when the request read fails', async () => {
    mocks.getRequest.mockResolvedValue(failed(503));
    render(await AssessmentEditorContent(props()));

    editorLoaded();
  });

  it('keeps the editor when Strapi refuses the request read, as the Risk page does', async () => {
    mocks.getRequest.mockResolvedValue(failed(403));
    render(await AssessmentEditorContent(props()));

    editorLoaded();
  });

  /*
   * 18-17 (W-4): split. The risk form's half (Name not available, never an id) moved to risk-sheet-cards.test.tsx › 'the
   * Risk form and mitigation controls on the sheet (moved from the Overview, 18-17 W-4)' › 'names a saved system it holds no
   * label for Name not available, never by id'.
   */
  it('keeps an editable assessment’s editor when the Risk list read fails, naming no saved system by id', async () => {
    mocks.listAssessmentRisks.mockResolvedValue(failed(503));
    render(await AssessmentEditorContent(props()));

    editorLoaded();
    expect(screen.queryByText(/system-1/)).not.toBeInTheDocument();
  });

  it('shows the permission state when Strapi refuses an editable assessment’s Risk list', async () => {
    mocks.listAssessmentRisks.mockResolvedValue(failed(403));
    render(await AssessmentEditorContent(props()));

    expect(screen.getByText('You don’t have permission to review this assessment')).toBeInTheDocument();
  });

  it('shows the load failure when a read-only assessment’s Risk list fails, because its view reads it', async () => {
    mocks.getAnalystAssessment.mockResolvedValue(ok(released));
    mocks.listAssessmentRisks.mockResolvedValue(failed(503));
    render(await AssessmentEditorContent(props()));

    expect(screen.getByText('We couldn’t load this assessment')).toBeInTheDocument();
    expect(mocks.getRequest).not.toHaveBeenCalled();
  });

  /*
   * Phase 13 D-16, D-25 (13-UI-SPEC §11): the page renders who holds the request and its notes figure on the server and
   * hands them to the editor, which sets them under the originating request link; the editor gains no client code.
   */
  it('shows the assignee and notes lines under the originating request link, editable or released', async () => {
    const assessmentRequest = { ...editable.assessmentRequest, assignment: { assignee: null, pickUp: 'allowed' as const }, notes: { total: 2, unread: 1 } };
    mocks.getAnalystAssessment.mockResolvedValue(ok({ ...editable, assessmentRequest }));
    const view = render(await AssessmentEditorContent(props()));

    editorLoaded();
    const block = screen.getByRole('region', { name: 'Originating assessment request' });
    expect(block).toHaveTextContent('Not picked up · Pick up on the request page');
    expect(within(block).getByRole('link', { name: 'Pick up on the request page' })).toHaveAttribute('href', '/app/review/requests/request-1#assignment');
    expect(within(block).getByRole('link', { name: '2 notes, 1 new' })).toHaveAttribute('href', '/app/review/requests/request-1#notes');
    view.unmount();

    mocks.getAnalystAssessment.mockResolvedValue(ok({ ...released, assessmentRequest: { ...assessmentRequest, assignment: { assignee: analyst, pickUp: 'not-offered' as const } } }));
    render(await AssessmentEditorContent(props()));
    expect(screen.getByRole('region', { name: 'Originating assessment request' })).toHaveTextContent('Assigned to Bob Doe');
  });

  it('shows no lines when the read serves neither', async () => {
    render(await AssessmentEditorContent(props()));

    expect(screen.getByRole('region', { name: 'Originating assessment request' })).not.toHaveTextContent(/Assigned to|Not picked up|notes?\b/);
  });

  it.each([[403, 'You don’t have permission to review this assessment'], [503, 'We couldn’t load this assessment']])('keeps the Risk Types read blocking (%s)', async (status, title) => {
    mocks.listRiskTypes.mockResolvedValue(failed(status));
    render(await AssessmentEditorContent(props()));

    expect(screen.getByText(title)).toBeInTheDocument();
  });
});

/*
 * Phase 16 (16-UI-SPEC §1, §2.4, §6.3, §12.3; T-16-39): the page reads the AI proposals beside the assessment. Strapi's
 * OWN_REQUEST refusal shows the requesting analyst's state with no proposal handed on; any other failure shows the
 * section's compact error.
 */
describe('the analyst assessment route’s AI proposals read (16-14)', () => {
  const allowed = { allowed: true, reason: null };
  const proposals = { assessmentId: 'assessment-1', editable: true, openCount: 0, openByRisk: [], lastAskedAt: null, actions: { suggest: allowed, rewrite: allowed, decide: allowed }, runs: [], items: [], jobs: [] };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.canViewerReviewAssessments.mockResolvedValue(true);
    mocks.getAnalystAssessment.mockResolvedValue(ok(editable));
    mocks.listRiskTypes.mockResolvedValue(ok([]));
    mocks.listAssessmentRisks.mockResolvedValue(ok([riskListItem]));
    mocks.getRequest.mockResolvedValue(ok(request));
    mocks.listControlImplementations.mockResolvedValue(ok([]));
  });

  /* 18-17 (18-UI-SPEC §1.2; D-06): the Risks section takes Identified Risks' place, after AI proposals. */
  it('reads the proposals for the assessment and places the section before the Risks section', async () => {
    mocks.listRiskAiProposals.mockResolvedValue(ok(proposals));
    render(await AssessmentEditorContent(props()));

    expect(mocks.listRiskAiProposals).toHaveBeenCalledWith('assessment-1');
    editorLoaded();
    const heading = screen.getByRole('heading', { level: 2, name: 'AI proposals' });
    expect(heading.compareDocumentPosition(screen.getByRole('heading', { level: 2, name: 'Risks' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText(/You raised this request/)).not.toBeInTheDocument();
  });

  it('maps an OWN_REQUEST refusal to the requesting analyst’s line, with the editor still offered', async () => {
    mocks.listRiskAiProposals.mockResolvedValue({ data: null, error: { status: 403, reason: 'OWN_REQUEST', message: 'raw internal detail' } });
    render(await AssessmentEditorContent(props()));

    editorLoaded();
    expect(screen.getByText('You raised this request, so another Security Analyst asks the AI about this assessment and decides its proposals. You can still edit, withdraw and reinstate its risks.')).toBeInTheDocument();
    expect(screen.queryByText('We couldn’t load the AI proposals')).not.toBeInTheDocument();
    // 18-17 (W-4): the risk's half (no rewrite, Withdraw risk kept) moved with the card: risk-editor.test.tsx › 'the requesting analyst’s Risk cards (16-UI-SPEC §12.3)' › 'the requesting analyst keeps editing, Withdraw risk, Reinstate risk and History, with no rewrite'.
  });

  it('shows the section’s compact error when the read fails for any other reason, and keeps the editor', async () => {
    mocks.listRiskAiProposals.mockResolvedValue(failed(503));
    render(await AssessmentEditorContent(props()));

    editorLoaded();
    expect(screen.getByText('We couldn’t load the AI proposals')).toBeInTheDocument();
  });

  /*
   * 18-17 (W-4): 'opens the Withdrawn list the address names' retired: the Overview lists no risks. Covered by
   * risk-table-views.test.tsx › 'Show, withdrawn rows and the grid’s empty states (§7.3, §13; X-27)' › '?show=withdrawn opens
   * a read-only grid with the Status column, and Reinstate is the only act'; 18-17 Task 3 forwards ?risks=withdrawn there.
   */
});

/*
 * Phase 19 (D-15, D-20, D-21; 19-UI-SPEC §1, §4.1): the analyst's page offers Print report and Export only once the
 * analyst detail's server-computed `released` is true, Export only with released-assessment:export; the page reads the
 * flag and compares no status of its own.
 */
/*
 * UL-07 (17-UI-SPEC Review amendment R1 item 5; §15, round panel): an analyst who takes part and whose own response cannot
 * be read is told so in the round panel, with Try again, never left with a page that silently drops their participation.
 */
describe('the analyst-participant’s own response read (UL-07)', () => {
  const round = { number: 1, openedAt: '2026-11-07T01:00:00.000Z', openedBy: analyst, message: null, closedAt: null, closedBy: null, askedCount: 2, submittedCount: 0 };
  const taking: AnalystAssessmentDetail = {
    ...editable,
    stage: 'released-for-response',
    responseRounds: { current: round, latest: round, earlier: [], undecidedCount: 0 },
    viewerParticipation: { parts: ['risk-owner'], ownRiskIds: ['risk-1'], namedOwner: true },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.canViewerReviewAssessments.mockResolvedValue(true);
    mocks.getAnalystAssessment.mockResolvedValue(ok(taking));
    mocks.listRiskTypes.mockResolvedValue(ok([]));
    mocks.listAssessmentRisks.mockResolvedValue(ok([riskListItem]));
    mocks.getRequest.mockResolvedValue(ok(request));
    mocks.listControlImplementations.mockResolvedValue(ok([]));
    mocks.listRiskAiProposals.mockResolvedValue(failed(503));
  });

  it.each([500, 403])('reads We couldn’t load your response with Try again in the round panel when the read fails with %i', async (status) => {
    mocks.getMyResponse.mockResolvedValue(failed(status));
    render(await AssessmentEditorContent(props()));
    expect(mocks.getMyResponse).toHaveBeenCalledWith('assessment-1');
    const panel = screen.getByRole('region', { name: 'Round 1: your response' });
    const alert = within(panel).getByRole('alert');
    expect(within(alert).getByRole('heading', { name: 'We couldn’t load your response' })).toBeInTheDocument();
    expect(within(alert).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByText('raw internal detail')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Submit response' })).not.toBeInTheDocument();
  });

  it('reads no error for an analyst who does not take part, whose own response is never read', async () => {
    mocks.getAnalystAssessment.mockResolvedValue(ok({ ...taking, viewerParticipation: { parts: [], ownRiskIds: [], namedOwner: false } }));
    render(await AssessmentEditorContent(props()));
    expect(mocks.getMyResponse).not.toHaveBeenCalled();
    expect(screen.queryByText('We couldn’t load your response')).not.toBeInTheDocument();
  });
});

describe('the analyst assessment route’s released header actions (19-12)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.canViewerReviewAssessments.mockResolvedValue(true);
    mocks.viewerCapabilities.mockResolvedValue(new Set(['assessment:review', 'released-assessment:export']));
    mocks.listRiskTypes.mockResolvedValue(ok([]));
    mocks.listAssessmentRisks.mockResolvedValue(ok([riskListItem]));
    mocks.getRequest.mockResolvedValue(ok(request));
    mocks.listControlImplementations.mockResolvedValue(ok([]));
    mocks.listRiskAiProposals.mockResolvedValue(failed(503));
  });

  it('offers Print report, then Export {number}, once released', async () => {
    mocks.getAnalystAssessment.mockResolvedValue(ok(released));
    const { container } = render(inRecordFrame(await AssessmentEditorContent(props()), released as AnalystAssessmentDetail));

    const print = screen.getByRole('link', { name: 'Print report' });
    const exportButton = screen.getByRole('button', { name: 'Export ASM-0001' });
    expect(print).toHaveAttribute('href', '/app/review/assessments/assessment-1/report');
    expect(print.compareDocumentPosition(exportButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(container.querySelector('.page-header')?.lastElementChild).toContainElement(exportButton);
  });

  it('offers Print report alone without the export', async () => {
    mocks.getAnalystAssessment.mockResolvedValue(ok(released));
    mocks.viewerCapabilities.mockResolvedValue(new Set(['assessment:review']));
    render(inRecordFrame(await AssessmentEditorContent(props()), released as AnalystAssessmentDetail));

    expect(screen.getByRole('link', { name: 'Print report' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Export/ })).not.toBeInTheDocument();
  });

  it('offers neither before release, nor when the read says it is not released whatever its status', async () => {
    mocks.getAnalystAssessment.mockResolvedValue(ok(editable));
    const before = render(await AssessmentEditorContent(props()));
    expect(screen.queryByRole('link', { name: 'Print report' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Export/ })).not.toBeInTheDocument();
    before.unmount();

    mocks.getAnalystAssessment.mockResolvedValue(ok({ ...released, released: false }));
    render(await AssessmentEditorContent(props()));
    expect(screen.queryByRole('link', { name: 'Print report' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Export/ })).not.toBeInTheDocument();
  });

  it('reads the released flag and compares no status of its own for these actions', () => {
    const page = readFileSync(resolve(process.cwd(), 'app/(app)/app/review/assessments/[documentId]/(record)/page.tsx'), 'utf8');
    expect(page).toContain('.released');
    expect(page).not.toMatch(/assessmentStatus\s*===/);
  });
});

/*
 * Code review WD-01, WA-01, WL-05 (17.1-UI-SPEC §3): the page hands the editor the signed-in analyst as Strapi resolved
 * them, by the request read's served viewer (`AssessmentRequestAssignment.viewer`), so the named colleague a reassignment
 * made the assignee is told why they can't approve. Display only: Strapi refuses the approval itself.
 */
describe('the analyst assessment route’s viewer (code review WD-01, WA-01, WL-05)', () => {
  const sam = { documentId: 'sam-id', displayName: 'Sam Lee' };
  const assignment = { assignee: analyst, assignedBy: sam, assignedAt: '2026-11-14T00:00:00.000Z', actions: [], ownRequest: false, history: [], viewer: analyst };
  const askedOfBob = (overrides: Partial<AnalystAssessmentDetail> = {}): AnalystAssessmentDetail => ({
    ...editable,
    review: {
      ...analystAcceptanceFacts.review,
      state: 'current',
      reviewedAt: '2026-11-14T01:00:00.000Z',
      reviewedBy: sam,
      peerApproval: { state: 'asked', required: true, reason: { threshold: 'critical', riskNumbers: [] }, approver: analyst, requestedAt: '2026-11-14T02:00:00.000Z', approvedAt: null, approvedBy: null },
    },
    releaseForResponse: { viewerMayAct: false, assignedAnalyst: analyst },
    actions: [{ action: 'approve-as-peer', allowed: false, reason: 'PEER_APPROVER_NOT_ELIGIBLE' }],
    ...overrides,
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.canViewerReviewAssessments.mockResolvedValue(true);
    mocks.listRiskTypes.mockResolvedValue(ok([]));
    mocks.listAssessmentRisks.mockResolvedValue(ok([riskListItem]));
    mocks.getRequest.mockResolvedValue(ok({ ...request, assignment }));
    mocks.listControlImplementations.mockResolvedValue(ok([]));
    mocks.listRiskAiProposals.mockResolvedValue(failed(503));
  });

  it('tells the named colleague who is now the assignee why they can’t approve', async () => {
    mocks.getAnalystAssessment.mockResolvedValue(ok(askedOfBob()));
    render(await AssessmentEditorContent(props()));

    expect(await screen.findByText('You can’t approve this assessment because you are assigned to it.')).toBeInTheDocument();
    expect(mocks.getRequest).toHaveBeenCalledWith('request-1');
  });

  it('tells the named colleague who is the reviewer of record why they can’t approve', async () => {
    mocks.getAnalystAssessment.mockResolvedValue(ok(askedOfBob({ review: { ...askedOfBob().review, reviewedBy: analyst }, releaseForResponse: { viewerMayAct: false, assignedAnalyst: sam } })));
    render(await AssessmentEditorContent(props()));

    expect(await screen.findByText('You can’t approve this assessment because you reviewed it.')).toBeInTheDocument();
  });

  it('reads the served viewer for the named colleague of a read-only assessment too', async () => {
    mocks.getAnalystAssessment.mockResolvedValue(ok(askedOfBob({ released: true, assessmentStatus: 'approved', assessmentDate: '2026-11-15T01:00:00.000Z', approvalDate: '2026-11-15T01:00:00.000Z', approvedBy: sam })));
    render(await AssessmentEditorContent(props()));

    expect(await screen.findByText('You can’t approve this assessment because you are assigned to it.')).toBeInTheDocument();
    expect(mocks.getRequest).toHaveBeenCalledWith('request-1');
  });

  it('gives no reason, rather than a wrong one, when the request read fails', async () => {
    mocks.getRequest.mockResolvedValue(failed(503));
    mocks.getAnalystAssessment.mockResolvedValue(ok(askedOfBob({ viewerParticipation: { parts: ['risk-owner'], ownRiskIds: [], namedOwner: true } })));
    render(await AssessmentEditorContent(props()));

    await screen.findByRole('heading', { level: 2, name: 'Peer approval requested' });
    expect(screen.queryByText(/You can’t approve this assessment because/)).not.toBeInTheDocument();
  });
});
