import '@testing-library/jest-dom/vitest';

import { render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TimeZoneProvider } from '@/components/csrm/local-time';
import type { MyRequestItem } from '../requests/request-domain';

/*
 * The Requestor Home (UX-08; D-19 to D-24; UI-SPEC §5.2, §5.4). Its sections come from GET /v1/my_requests's
 * holder, never from the stored status: Needs your action is holder=requestor, With the Security Analyst is
 * holder=analyst. The transport is mocked at the service boundary the Home reads through, so these cases prove
 * what the Home asks for and what it shows for what the server answers.
 */

const calls = vi.hoisted(() => [] as string[]);
const mocks = vi.hoisted(() => ({
  listMyRequests: vi.fn(),
  getMyRequestStatusSummary: vi.fn(),
  listMyReleasedAssessments: vi.fn(),
  listMyRiskAssessments: vi.fn(),
  countMyRiskAssessments: vi.fn(),
  getMyAssessmentRatingSummary: vi.fn(),
  listAcceptanceRounds: vi.fn(),
  listAssessmentRequests: vi.fn(),
  listAnalystAssessments: vi.fn(),
  getAnalystDashboard: vi.fn(),
  resolveE2eUiState: vi.fn(),
  resolveE2eRequestorHomePartial: vi.fn(),
  refresh: vi.fn(),
  listMyRisks: vi.fn(),
  listRoleHolders: vi.fn(),
  listConfigurationChanges: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/app',
  useRouter: () => ({ refresh: mocks.refresh, replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/features/requests/request-service', () => ({
  listMyRequests: mocks.listMyRequests,
  getMyRequestStatusSummary: mocks.getMyRequestStatusSummary,
}));
vi.mock('@/features/assessments/assessment-service', () => ({
  listMyReleasedAssessments: mocks.listMyReleasedAssessments,
  listMyRiskAssessments: mocks.listMyRiskAssessments,
  countMyRiskAssessments: mocks.countMyRiskAssessments,
  getMyAssessmentRatingSummary: mocks.getMyAssessmentRatingSummary,
  listAssessmentRequests: mocks.listAssessmentRequests,
  listAnalystAssessments: mocks.listAnalystAssessments,
}));
vi.mock('@/features/my-risks/my-risks-service', () => ({ listMyRisks: mocks.listMyRisks }));
vi.mock('@/features/access-review/access-review-service', () => ({ listRoleHolders: mocks.listRoleHolders, listConfigurationChanges: mocks.listConfigurationChanges }));
vi.mock('@/features/acceptance/acceptance-service', () => ({ listAcceptanceRounds: mocks.listAcceptanceRounds }));
vi.mock('@/features/analyst-dashboard/analyst-dashboard-service', () => ({ getAnalystDashboard: mocks.getAnalystDashboard }));
vi.mock('@/lib/testing/e2e-ui-state', () => ({
  E2eUiStateBoundary: ({ children, state }: { children: ReactNode; state: string }) => <section data-ui-state={state}>{children}</section>,
  resolveE2eUiState: mocks.resolveE2eUiState,
  resolveE2eRequestorHomePartial: mocks.resolveE2eRequestorHomePartial,
}));

import { getRequestorHome } from './requestor-home-service';
import { RequestorHomeContent, RequestorHomeSkeleton } from './requestor-home';
import type { ReleasedAssessmentSummary } from '../assessments/assessment-schema';

function myRequest(overrides: Partial<MyRequestItem> = {}): MyRequestItem {
  return {
    documentId: 'req-draft',
    requestNumber: 'RAR-2026-000101',
    title: 'Payroll cloud migration',
    requestStatus: 'draft',
    submittedDate: null,
    dueDate: '2026-09-12',
    updatedAt: '2026-09-27T20:00:00.000Z',
    daysSinceSubmission: null,
    holder: 'requestor',
    stage: { key: 'draft', label: 'Draft' },
    nextAction: { summary: 'Complete and submit this request.', href: '/app/requests/req-draft' },
    returned: null,
    questionnaire: null,
    assignee: null,
    unreadNotes: 0,
    ...overrides,
  };
}

const returnedDraft = myRequest({
  documentId: 'req-returned',
  requestNumber: 'RAR-2026-000102',
  title: 'Supplier portal upgrade',
  nextAction: { summary: 'Complete and submit this request.', href: '/app/requests/req-returned' },
  // 20:00 UTC on 27 September is 28 September in Sydney (D-55).
  returned: { reason: 'Add the hosting provider.', at: '2026-09-27T20:00:00.000Z' },
});

const returnedWithoutReason = myRequest({
  documentId: 'req-returned-quiet',
  requestNumber: 'RAR-2026-000103',
  title: 'Contact centre telephony',
  nextAction: { summary: 'Complete and submit this request.', href: '/app/requests/req-returned-quiet' },
  returned: { reason: null, at: '2026-09-27T20:00:00.000Z' },
});

const questionnaireToAnswer = myRequest({
  documentId: 'req-questionnaire',
  requestNumber: 'RAR-2026-000104',
  title: 'Customer data platform',
  requestStatus: 'questionnaire-in-progress',
  submittedDate: '2026-09-20T01:00:00.000Z',
  dueDate: null,
  daysSinceSubmission: 13,
  stage: { key: 'questionnaire-released', label: 'Questionnaire released' },
  nextAction: { summary: 'Answer and submit the questionnaire.', href: '/app/questionnaires/q-104' },
  questionnaire: { documentId: 'q-104', answered: 3, total: 8 },
});

function page(items: readonly MyRequestItem[], total = items.length) {
  return { data: { items, pagination: { page: 1, pageSize: 10, pageCount: Math.ceil(total / 10), total } }, error: null };
}

const noReleased = { data: { records: [], pagination: { page: 1, pageSize: 10, pageCount: 0, total: 0 } }, error: null };
const noRatings = { data: { Low: 0, Moderate: 0, High: 0, Critical: 0, total: 0 }, error: null };
const failed = { data: null, error: { message: 'The CSRM service is unavailable. Please try again later.', status: 503 } };
const refused = { data: null, error: { message: 'You do not have permission to view these requests.', status: 403 } };

/* 13-UI-SPEC §12.1: the sentence a submitted request nobody has picked up reads for its Requestor. */
const waitingSentence = 'Your request is waiting for a Security Analyst to pick it up. They’ll then send you a questionnaire to answer.';

/** A parsed status summary whose only figure that matters here is the requests with new notes (D-24). */
function summaryWith(withUnreadNotes: number) {
  return { data: { statuses: [], byHolder: { requestor: 0, participants: 0, analyst: 0, none: 0 }, withUnreadNotes }, error: null };
}

function withSummary(summary: unknown) {
  mocks.getMyRequestStatusSummary.mockImplementation(async () => { calls.push('summary'); return summary; });
}

function withAnalystItem(overrides: Partial<MyRequestItem> = {}): MyRequestItem {
  return myRequest({
    documentId: 'req-analyst',
    requestNumber: 'RAR-2026-000201',
    title: 'Identity platform renewal',
    requestStatus: 'submitted',
    submittedDate: '2026-09-20T01:00:00.000Z',
    daysSinceSubmission: 13,
    holder: 'analyst',
    stage: { key: 'submitted', label: 'Submitted' },
    nextAction: { summary: waitingSentence },
    ...overrides,
  });
}

function releasedAssessment(overrides: Partial<ReleasedAssessmentSummary> = {}): ReleasedAssessmentSummary {
  return {
    documentId: 'asm-1',
    assessmentNumber: 'ASM-2026-000301',
    assessmentStatus: 'approved',
    summary: 'Three Risks were identified.',
    overallRating: 'High',
    generatedDate: '2026-09-25T01:00:00.000Z',
    generatedBy: null,
    approvalDate: '2026-09-27T20:00:00.000Z',
    requestTitle: 'Payments gateway replacement',
    riskCount: 3,
    highestResidualRating: 'High',
    stage: 'released',
    parts: ['requestor'],
    ownRiskCount: 0,
    roundNumber: null,
    awaitingYourResponse: false,
    roundOpenedAt: null,
    yourResponseDraft: false,
    pendingDecideCount: 0,
    pendingApproveCount: 0,
    openContestPointCount: 0,
    viewerAnsweredPointCount: 0,
    ...overrides,
  };
}

/* Plan 17-18 (D-28): a participation whose open round awaits the viewer's response, as the full My list serves it. */
function awaitedResponse(overrides: Partial<ReleasedAssessmentSummary> = {}): ReleasedAssessmentSummary {
  return releasedAssessment({
    documentId: 'asm-awaited',
    assessmentNumber: 'ASM-2026-000401',
    assessmentStatus: 'in-review',
    approvalDate: null,
    requestTitle: 'Payments gateway risk review',
    stage: 'released-for-response',
    parts: ['risk-owner'],
    ownRiskCount: 1,
    roundNumber: 1,
    awaitingYourResponse: true,
    // 20:00 UTC on 4 November is 5 November in Sydney (X-3).
    roundOpenedAt: '2026-11-04T20:00:00.000Z',
    yourResponseDraft: false,
    ...overrides,
  });
}

function withAwaited(records: readonly ReleasedAssessmentSummary[], total = records.length, participations = total) {
  mocks.listMyRiskAssessments.mockImplementation(async () => { calls.push('awaited'); return releasedPage(records, total); });
  mocks.countMyRiskAssessments.mockImplementation(async () => { calls.push('participations'); return { data: participations, error: null }; });
}

function releasedPage(records: readonly ReleasedAssessmentSummary[], total = records.length) {
  return { data: { records, pagination: { page: 1, pageSize: 10, pageCount: Math.ceil(total / 10), total } }, error: null };
}

function withReleased(released: unknown, ratings: unknown = noRatings) {
  mocks.listMyReleasedAssessments.mockImplementation(async () => { calls.push('released'); return released; });
  mocks.getMyAssessmentRatingSummary.mockImplementation(async () => { calls.push('ratings'); return ratings; });
}

function withHolders(requestor: ReturnType<typeof page>, analyst: ReturnType<typeof page> = page([]), participants: ReturnType<typeof page> = page([])) {
  mocks.listMyRequests.mockImplementation(async (query: { holder?: string }) => {
    calls.push(`my-requests:${query.holder}`);
    return query.holder === 'requestor' ? requestor : query.holder === 'participants' ? participants : analyst;
  });
}

/* Phase 17 D-08: a request whose open round waits on a risk owner, which the Requestor reads in With others. */
function withParticipantsItem(overrides: Partial<MyRequestItem> = {}): MyRequestItem {
  return withAnalystItem({
    documentId: 'req-participants',
    requestNumber: 'RAR-2026-000401',
    title: 'Payments gateway risk review',
    requestStatus: 'under-review',
    holder: 'participants',
    stage: { key: 'released-for-response', label: 'Released for response' },
    nextAction: { summary: 'Waiting for Riley Chen to respond to round 1.' },
    ...overrides,
  });
}

async function renderHome(searchParams: Record<string, string> = {}) {
  const content = await RequestorHomeContent({ searchParams: Promise.resolve(searchParams) });
  return render(<TimeZoneProvider zone="Australia/Sydney">{content}</TimeZoneProvider>);
}

function section(name: string): HTMLElement {
  return screen.getByRole('region', { name });
}

beforeEach(() => {
  calls.length = 0;
  for (const mock of Object.values(mocks)) mock.mockReset();
  withHolders(page([myRequest()]));
  mocks.listMyReleasedAssessments.mockImplementation(async () => { calls.push('released'); return noReleased; });
  mocks.getMyAssessmentRatingSummary.mockImplementation(async () => { calls.push('ratings'); return noRatings; });
  withAwaited([]);
  withSummary(summaryWith(0));
  mocks.listMyRisks.mockResolvedValue({ data: { items: [], pagination: { page: 1, pageSize: 25, pageCount: 0, total: 0 } }, error: null });
  mocks.resolveE2eUiState.mockImplementation(() => { calls.push('fixture'); return undefined; });
  mocks.resolveE2eRequestorHomePartial.mockImplementation(() => { calls.push('partial'); return false; });
});

describe('getRequestorHome', () => {
  it('reads the Requestor’s own requests by holder, ten held by them and those with others, beside the released reads', async () => {
    await getRequestorHome();

    expect(mocks.listMyRequests).toHaveBeenCalledTimes(3);
    // Phase 17 D-08: With others reads the requests with other participants and those with the Security Analyst.
    expect(mocks.listMyRequests).toHaveBeenCalledWith(expect.objectContaining({ holder: 'participants', sort: 'updatedAt:desc', page: 1 }));
    expect(mocks.listMyRequests).toHaveBeenCalledWith({ q: '', status: undefined, holder: 'requestor', sort: 'updatedAt:desc', page: 1, pageSize: 10 });
    expect(mocks.listMyRequests).toHaveBeenCalledWith(expect.objectContaining({ holder: 'analyst', sort: 'updatedAt:desc', page: 1 }));
    expect(mocks.listMyReleasedAssessments).toHaveBeenCalledTimes(1);
    expect(mocks.listMyReleasedAssessments).toHaveBeenCalledWith(expect.objectContaining({ sort: 'approvalDate:desc', page: 1 }));
    expect(mocks.getMyAssessmentRatingSummary).toHaveBeenCalledTimes(1);
  });

  it('issues no analyst read (T-11-01)', async () => {
    await getRequestorHome();

    for (const analystRead of [mocks.listAssessmentRequests, mocks.listAnalystAssessments, mocks.getAnalystDashboard]) {
      expect(analystRead).not.toHaveBeenCalled();
    }
  });
});

describe('Requestor Home: Needs your action', () => {
  it('leads the Home: its first section is Needs your action, described as the work waiting for them', async () => {
    await renderHome();

    expect(screen.getAllByRole('heading', { level: 2 })[0]).toHaveTextContent('Needs your action');
    expect(within(section('Needs your action')).getByText('Requests, questionnaires, risk assessments, treatments and reviews waiting for you.')).toBeInTheDocument();
  });

  it('lists a draft by its title, its number and due date, and the server’s next step as plain text', async () => {
    await renderHome();

    const needs = section('Needs your action');
    expect(within(needs).getByRole('link', { name: 'Payroll cloud migration' })).toHaveAttribute('href', '/app/requests/req-draft');
    expect(within(needs).getByText('RAR-2026-000101 · Due 12 Sept 2026')).toBeInTheDocument();
    const nextStep = within(needs).getByText('Complete and submit this request.');
    // Its destination is the title's (UI-D17): the sentence is not a second link to the same page.
    expect(nextStep.closest('a')).toBeNull();
  });

  it('says when and why a draft was returned, in the viewer’s time zone, with or without a reason', async () => {
    withHolders(page([returnedDraft, returnedWithoutReason]));

    await renderHome();

    const needs = section('Needs your action');
    expect(within(needs).getByText((_, element) => element?.tagName === 'P' && element.textContent === 'Returned to draft on 28 Sept 2026. Reason: Add the hosting provider.')).toBeInTheDocument();
    expect(within(needs).getByText((_, element) => element?.tagName === 'P' && element.textContent === 'Returned to draft on 28 Sept 2026.')).toBeInTheDocument();
  });

  it('links a questionnaire to answer, with how many questions are answered and a named progress bar', async () => {
    withHolders(page([questionnaireToAnswer]));

    await renderHome();

    const needs = section('Needs your action');
    expect(within(needs).getByText('RAR-2026-000104 · No due date')).toBeInTheDocument();
    expect(within(needs).getByRole('link', { name: 'Answer and submit the questionnaire.' })).toHaveAttribute('href', '/app/questionnaires/q-104');
    expect(within(needs).getByText('3 of 8 answered')).toHaveClass('tabular-nums');
    expect(within(needs).getByRole('progressbar', { name: '3 of 8 questions answered' })).toBeInTheDocument();
    // Only a questionnaire item carries progress.
    expect(within(needs).getAllByRole('progressbar')).toHaveLength(1);
  });

  it('shows ten of eleven, says so, and opens My requests filtered to the same eleven', async () => {
    const eleven = Array.from({ length: 10 }, (_, index) => myRequest({
      documentId: `req-${index}`,
      requestNumber: `RAR-2026-0002${String(index).padStart(2, '0')}`,
      title: `Request ${index + 1}`,
      nextAction: { summary: 'Complete and submit this request.', href: `/app/requests/req-${index}` },
    }));
    withHolders(page(eleven, 11));

    await renderHome();

    const needs = section('Needs your action');
    expect(within(needs).getAllByRole('listitem')).toHaveLength(10);
    expect(within(needs).getByText('Showing 10 of 11')).toBeInTheDocument();
    expect(within(needs).getByRole('link', { name: 'View all 11 in My requests' })).toHaveAttribute('href', '/app/requests?holder=requestor');
  });

  it('carries request facts only: no Risk Assessment number or link on a request item (T-11-06)', async () => {
    withHolders(page([myRequest(), questionnaireToAnswer, returnedDraft]));

    await renderHome();

    const needs = section('Needs your action');
    expect(needs.querySelector('a[href^="/app/assessments/"], a[href^="/app/review/"]')).toBeNull();
    expect(within(needs).queryByText(/^RA-\d/)).toBeNull();
  });
});

/*
 * Plan 17-18 (D-28; 17-UI-SPEC §14.2; UI-D13): the awaited responses lead Needs your action, read from the full My list
 * with awaiting=me; the footer opens that list, and a person who takes part in an assessment never sees No requests yet.
 */
describe('Requestor Home: awaited responses in Needs your action (17-18)', () => {
  it('reads the awaited responses from the full My list with awaiting=me, beside the released-only read', async () => {
    await getRequestorHome();

    expect(mocks.listMyRiskAssessments).toHaveBeenCalledTimes(1);
    expect(mocks.listMyRiskAssessments).toHaveBeenCalledWith(expect.objectContaining({ awaiting: 'me', page: 1, pageSize: 10 }));
    expect(mocks.listMyReleasedAssessments).toHaveBeenCalledTimes(1);
  });

  it('lists the awaited response first with its number and title, round and release date, and the next step', async () => {
    withHolders(page([myRequest()]));
    withAwaited([awaitedResponse()]);

    await renderHome();

    const items = within(section('Needs your action')).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    const [first] = items;
    expect(within(first).getByRole('link', { name: 'ASM-2026-000401 · Payments gateway risk review' })).toHaveAttribute('href', '/app/assessments/asm-awaited#your-response');
    const lines = [...first.querySelectorAll('p')].map((line) => line.textContent);
    expect(lines).toEqual(['Round 1 · Released for response 5 Nov 2026', 'Respond to round 1.']);
    expect(first.querySelector('time')).not.toBeNull();
    expect(within(first).queryByRole('link', { name: 'Respond to round 1.' })).toBeNull();
    expect(within(items[1]).getByRole('link', { name: 'Payroll cloud migration' })).toBeInTheDocument();
  });

  it('ends line 2 with Draft saved only when the viewer’s response is a draft', async () => {
    withAwaited([awaitedResponse({ documentId: 'asm-draft', assessmentNumber: 'ASM-2026-000402', roundNumber: 2, yourResponseDraft: true }), awaitedResponse()]);

    await renderHome();

    const items = within(section('Needs your action')).getAllByRole('listitem');
    expect(items[0].querySelector('p')?.textContent).toBe('Round 2 · Released for response 5 Nov 2026 · Draft saved');
    expect(items[1].querySelector('p')?.textContent).toBe('Round 1 · Released for response 5 Nov 2026');
  });

  it('adds View all in My risk assessments, opening the awaited list whose total equals it, and counts both in the note', async () => {
    const requests = Array.from({ length: 9 }, (_, index) => myRequest({ documentId: `req-${index}`, title: `Request ${index + 1}` }));
    withHolders(page(requests, 9));
    withAwaited([awaitedResponse(), awaitedResponse({ documentId: 'asm-2', assessmentNumber: 'ASM-2026-000402' })], 3);

    await renderHome();

    const needs = section('Needs your action');
    expect(within(needs).getAllByRole('listitem')).toHaveLength(10);
    expect(within(needs).getByText('Showing 10 of 12')).toBeInTheDocument();
    expect(within(needs).getByRole('link', { name: 'View all 9 in My requests' })).toHaveAttribute('href', '/app/requests?holder=requestor');
    expect(within(needs).getByRole('link', { name: 'View all 3 in My risk assessments' })).toHaveAttribute('href', '/app/assessments?awaiting=me');
  });

  /* UL-02: a Requestor's own awaited response is one piece of work, listed and counted once (§14.2). */
  it('lists the Requestor’s own awaited response once, as the awaited row, and counts it once in the note', async () => {
    const ownRound = myRequest({
      documentId: 'req-own-round', requestNumber: 'RAR-2026-000150', title: 'Payments gateway risk review', requestStatus: 'approved',
      stage: { key: 'released-for-response', label: 'Released for response' },
      nextAction: { summary: 'Respond to round 1.', href: '/app/assessments/asm-awaited#your-response' },
    });
    const others = Array.from({ length: 9 }, (_, index) => myRequest({ documentId: `req-${index}`, title: `Request ${index + 1}` }));
    withHolders(page([ownRound, ...others], 10));
    withAwaited([awaitedResponse({ parts: ['requestor'], ownRiskCount: 0 })]);

    await renderHome();

    const needs = section('Needs your action');
    expect(within(needs).getAllByRole('link', { name: /Payments gateway risk review/ })).toHaveLength(1);
    expect(within(needs).getAllByText('Respond to round 1.')).toHaveLength(1);
    expect(within(needs).getAllByRole('listitem')).toHaveLength(10);
    expect(within(needs).queryByText(/^Showing /)).not.toBeInTheDocument();
    expect(within(needs).getByRole('link', { name: 'View all 10 in My requests' })).toHaveAttribute('href', '/app/requests?holder=requestor');
    expect(within(needs).getByRole('link', { name: 'View all 1 in My risk assessments' })).toHaveAttribute('href', '/app/assessments?awaiting=me');
  });

  it('shows No work waiting for you, never No requests yet, to a person who takes part in an assessment but has no request', async () => {
    withHolders(page([]), page([]));
    withAwaited([], 0, 1);

    await renderHome();

    const needs = section('Needs your action');
    expect(within(needs).getByRole('heading', { name: 'No work waiting for you' })).toBeInTheDocument();
    expect(within(needs).queryByRole('heading', { name: 'No requests yet' })).toBeNull();
    expect(within(needs).queryByRole('link', { name: 'New request' })).toBeNull();
  });

  it('fails Needs your action on its own when the awaited read fails', async () => {
    mocks.listMyRiskAssessments.mockResolvedValue(failed);

    await renderHome();

    expect(within(section('Needs your action')).getByRole('alert')).toHaveTextContent('We couldn’t load requests waiting for you');
    expect(within(section('With others')).queryByRole('alert')).toBeNull();
  });
});

describe('Requestor Home: With others', () => {
  it('follows Needs your action, then Released assessments, in DOM order', async () => {
    await renderHome();

    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      'Needs your action',
      'With others',
      'Released assessments',
    ]);
    expect(within(section('With others')).getByText('Requests a Security Analyst or another participant is working on.')).toBeInTheDocument();
  });

  /* 21-07 (D-17; 21-UI-SPEC §9; UI-D13): the Security Analyst's time on the request, from its stage history. */
  it('says how long the Security Analyst has had each request from its stage history, and keeps the submitted age without one (21-07)', async () => {
    withHolders(page([myRequest()]), page([
      withAnalystItem({ documentId: 'three', requestNumber: 'RAR-2026-000221', title: 'Three days with Bob', inStage: { stage: 'intake', enteredAt: '2026-11-30T09:00:00.000Z', workingDays: 3, calendarDays: 3 } }),
      withAnalystItem({ documentId: 'one', requestNumber: 'RAR-2026-000222', title: 'One day with Bob', inStage: { stage: 'drafting', enteredAt: '2026-12-02T09:00:00.000Z', workingDays: 1, calendarDays: 1 } }),
      withAnalystItem({ documentId: 'zero', requestNumber: 'RAR-2026-000223', title: 'Today with Bob', inStage: { stage: 'rework', enteredAt: '2026-12-03T09:00:00.000Z', workingDays: 0, calendarDays: 0 } }),
      withAnalystItem({ documentId: 'before', requestNumber: 'RAR-2026-000224', title: 'Before the history', daysSinceSubmission: 5, inStage: null }),
    ]), page([
      withAnalystItem({ documentId: 'owners', requestNumber: 'RAR-2026-000225', title: 'With the risk owners', holder: 'participants', daysSinceSubmission: 2, inStage: { stage: 'response', enteredAt: '2026-11-01T09:00:00.000Z', workingDays: 23, calendarDays: 32 } }),
    ]));

    await renderHome();

    const withOthers = section('With others');
    expect(within(withOthers).getByText('RAR-2026-000221 · With the Security Analyst for 3 days')).toBeInTheDocument();
    expect(within(withOthers).getByText('RAR-2026-000222 · With the Security Analyst for 1 day')).toBeInTheDocument();
    expect(within(withOthers).getByText('RAR-2026-000223 · With the Security Analyst since today')).toBeInTheDocument();
    expect(within(withOthers).getByText('RAR-2026-000224 · Submitted 5 days ago')).toBeInTheDocument();
    // An item other participants hold keeps its submitted line.
    expect(within(withOthers).getByText('RAR-2026-000225 · Submitted 2 days ago')).toBeInTheDocument();
    expect(within(withOthers).queryByText(/RAR-2026-000225 · With the Security Analyst/)).toBeNull();
  });

  /*
   * MD-02 (21-REVIEW): the holder follows responses and decisions, while the stage follows rounds, so the analyst can hold
   * a request whose stage began when the risk owners took it. Only a stage the Security Analyst holds (intake, drafting,
   * rework; record 1's stage table) times the line; otherwise it keeps the submitted age.
   */
  it('times the Security Analyst’s line only from a stage the analyst holds, and keeps the submitted age in a round they do not (MD-02)', async () => {
    withHolders(page([myRequest()]), page([
      // An open response round whose responses are all submitted: with the analyst, in the stage the round opened.
      withAnalystItem({ documentId: 'responded', requestNumber: 'RAR-2026-000231', title: 'All responses submitted', daysSinceSubmission: 40, inStage: { stage: 'response', enteredAt: '2026-11-21T09:00:00.000Z', workingDays: 9, calendarDays: 12 } }),
      // An open acceptance round whose risks are all decided (17.1 D-49): with the analyst, in the stage the round opened.
      withAnalystItem({ documentId: 'decided', requestNumber: 'RAR-2026-000232', title: 'All risks decided', daysSinceSubmission: 60, inStage: { stage: 'acceptance', enteredAt: '2026-11-25T09:00:00.000Z', workingDays: 6, calendarDays: 8 } }),
      // A stage the analyst holds still times the line.
      withAnalystItem({ documentId: 'rework', requestNumber: 'RAR-2026-000233', title: 'Back with Bob', daysSinceSubmission: 70, inStage: { stage: 'rework', enteredAt: '2026-11-29T09:00:00.000Z', workingDays: 3, calendarDays: 4 } }),
    ]));

    await renderHome();

    const withOthers = section('With others');
    expect(within(withOthers).getByText('RAR-2026-000231 · Submitted 40 days ago')).toBeInTheDocument();
    expect(within(withOthers).getByText('RAR-2026-000232 · Submitted 60 days ago')).toBeInTheDocument();
    expect(within(withOthers).queryByText(/RAR-2026-00023[12] · With the Security Analyst/)).toBeNull();
    expect(within(withOthers).getByText('RAR-2026-000233 · With the Security Analyst for 4 days')).toBeInTheDocument();
  });

  it('names how long each request has been submitted and shows the server’s sentence naming the Security Analyst', async () => {
    withHolders(page([myRequest()]), page([
      withAnalystItem({ documentId: 'today', requestNumber: 'RAR-2026-000211', title: 'Submitted today', daysSinceSubmission: 0 }),
      withAnalystItem({ documentId: 'yesterday', requestNumber: 'RAR-2026-000212', title: 'Submitted yesterday', daysSinceSubmission: 1 }),
      withAnalystItem(),
    ]));

    await renderHome();

    const withAnalyst = section('With others');
    expect(within(withAnalyst).getByRole('link', { name: 'Identity platform renewal' })).toHaveAttribute('href', '/app/requests/req-analyst');
    expect(within(withAnalyst).getByText('RAR-2026-000211 · Submitted today')).toBeInTheDocument();
    expect(within(withAnalyst).getByText('RAR-2026-000212 · Submitted 1 day ago')).toBeInTheDocument();
    expect(within(withAnalyst).getByText('RAR-2026-000201 · Submitted 13 days ago')).toBeInTheDocument();
    const sentences = within(withAnalyst).getAllByText(waitingSentence);
    expect(sentences).toHaveLength(3);
    // The Requestor does not hold this step, so the sentence is never a link (T-11-29).
    for (const sentence of sentences) expect(sentence.closest('a')).toBeNull();
  });

  it('shows five of six, says so, and opens My requests filtered to the Security Analyst’s six', async () => {
    const six = Array.from({ length: 6 }, (_, index) => withAnalystItem({ documentId: `analyst-${index}`, requestNumber: `RAR-2026-0003${index}0`, title: `With analyst ${index + 1}` }));
    withHolders(page([myRequest()]), page(six));

    await renderHome();

    const withAnalyst = section('With others');
    expect(within(withAnalyst).getAllByRole('listitem')).toHaveLength(5);
    expect(within(withAnalyst).getByText('Showing 5 of 6')).toBeInTheDocument();
    expect(within(withAnalyst).getByRole('link', { name: 'View 6 with the Security Analyst' })).toHaveAttribute('href', '/app/requests?holder=analyst');
    // No request waits on another participant, so that link is absent rather than a zero.
    expect(within(withAnalyst).queryByRole('link', { name: /with other participants/ })).toBeNull();
    expect(within(withAnalyst).queryByRole('link', { name: /^View all/ })).toBeNull();
  });

  /* Phase 17 D-08 (17-UI-SPEC §14.2): the requests waiting on other participants come first, then the analyst's. */
  it('lists the requests with other participants first, then the Security Analyst’s, up to five, with a link to each list', async () => {
    const analysts = Array.from({ length: 4 }, (_, index) => withAnalystItem({ documentId: `analyst-${index}`, requestNumber: `RAR-2026-0005${index}0`, title: `With analyst ${index + 1}` }));
    withHolders(page([myRequest()]), page(analysts), page([withParticipantsItem(), withParticipantsItem({ documentId: 'req-participants-2', requestNumber: 'RAR-2026-000402', title: 'Second participant request' })]));

    await renderHome();

    const withOthers = section('With others');
    const titles = within(withOthers).getAllByRole('listitem').map((item) => within(item).getAllByRole('link')[0]?.textContent);
    expect(titles).toEqual(['Payments gateway risk review', 'Second participant request', 'With analyst 1', 'With analyst 2', 'With analyst 3']);
    expect(within(withOthers).getAllByText('Waiting for Riley Chen to respond to round 1.')).toHaveLength(2);
    for (const sentence of within(withOthers).getAllByText('Waiting for Riley Chen to respond to round 1.')) expect(sentence.closest('a')).toBeNull();
    expect(within(withOthers).getByText('Showing 5 of 6')).toBeInTheDocument();
    const links = within(withOthers).getAllByRole('link', { name: /^View / }).map((link) => [link.textContent, link.getAttribute('href')]);
    expect(links).toEqual([
      ['View 4 with the Security Analyst', '/app/requests?holder=analyst'],
      ['View 2 with other participants', '/app/requests?holder=participants'],
    ]);
  });

  it('fails With others on its own when the participants read fails', async () => {
    withHolders(page([myRequest()]), page([withAnalystItem()]), failed as unknown as ReturnType<typeof page>);

    await renderHome();

    expect(within(section('With others')).getByRole('alert')).toHaveTextContent('We couldn’t load requests with others');
    expect(within(section('Needs your action')).getByRole('link', { name: 'Payroll cloud migration' })).toBeInTheDocument();
  });
});

describe('Requestor Home: Released assessments', () => {
  it('lists the counts by overall rating, linking each count above zero to My risk assessments for that rating', async () => {
    withReleased(releasedPage([releasedAssessment()], 3), { data: { Low: 0, Moderate: 0, High: 2, Critical: 1, total: 3 }, error: null });

    await renderHome();

    const released = section('Released assessments');
    expect(within(released).getByText('Your most recently released risk assessments.')).toBeInTheDocument();
    const chips = within(within(released).getByRole('list', { name: 'Released assessments by overall rating' })).getAllByRole('listitem');
    // The visible rating and count read as words, so the link's name contains its visible text (WCAG 2.5.3; axe
    // label-content-name-mismatch): a flex row draws no word break between the badge and the count.
    expect(chips.map((chip) => chip.textContent)).toEqual(['Low 0', 'Moderate 0', 'High 2', 'Critical 1']);
    // UL-01, the pilot's revised fix: a chip opens the list filtered by its rating alone, which matches released
    // assessments only, so its total equals the chip (X-10); the frozen conformance spec pins this href.
    expect(within(chips[2]!).getByRole('link', { name: 'High: 2 released risk assessments' })).toHaveAttribute('href', '/app/assessments?overallRating=High');
    expect(within(chips[3]!).getByRole('link', { name: 'Critical: 1 released risk assessment' })).toHaveAttribute('href', '/app/assessments?overallRating=Critical');
    // A zero is plain (X-10).
    expect(within(chips[0]!).queryByRole('link')).toBeNull();
    expect(within(chips[1]!).queryByRole('link')).toBeNull();
  });

  it('shows the newest five by number, request title, local release date and rating, and opens My risk assessments', async () => {
    const records = [
      releasedAssessment(),
      releasedAssessment({ documentId: 'asm-2', assessmentNumber: 'ASM-2026-000302', overallRating: null, requestTitle: 'Unrated change' }),
      ...Array.from({ length: 3 }, (_, index) => releasedAssessment({ documentId: `asm-${index + 3}`, assessmentNumber: `ASM-2026-00031${index}`, requestTitle: `Release ${index + 3}` })),
      releasedAssessment({ documentId: 'asm-6', assessmentNumber: 'ASM-2026-000399', requestTitle: 'Sixth, not shown' }),
    ];
    withReleased(releasedPage(records, 7), { data: { Low: 0, Moderate: 0, High: 6, Critical: 0, total: 7 }, error: null });

    await renderHome();

    const released = section('Released assessments');
    const items = within(within(released).getByRole('list', { name: 'Released risk assessments' })).getAllByRole('listitem');
    expect(items).toHaveLength(5);
    expect(within(items[0]!).getByRole('link', { name: 'ASM-2026-000301' })).toHaveAttribute('href', '/app/assessments/asm-1');
    expect(within(items[0]!).getByText('Payments gateway replacement')).toBeInTheDocument();
    // 20:00 UTC on 27 September is 28 September in Sydney (D-55).
    expect(within(items[0]!).getByText((_, element) => element?.tagName === 'P' && element.textContent === 'Released 28 Sept 2026')).toBeInTheDocument();
    expect(within(items[0]!).getByText('High')).toBeInTheDocument();
    expect(within(items[1]!).getByText('Not rated')).toBeInTheDocument();
    expect(within(released).queryByText('Sixth, not shown')).toBeNull();
    expect(within(released).getByText('Showing 5 of 7')).toBeInTheDocument();
    // UL-01: the released figures open the released stage of the list, whose total equals them (X-10).
    expect(within(released).getByRole('link', { name: 'View all 7 in My risk assessments' })).toHaveAttribute('href', '/app/assessments?stage=released');
  });
});

describe('Requestor Home: new notes and the assigned Security Analyst (D-17, D-24; 13-UI-SPEC §12.3)', () => {
  it('reads the status summary once, beside the other four reads', async () => {
    await getRequestorHome();

    expect(mocks.getMyRequestStatusSummary).toHaveBeenCalledTimes(1);
    expect(mocks.getMyRequestStatusSummary).toHaveBeenCalledWith();
    expect(calls).toEqual(expect.arrayContaining(['my-requests:requestor', 'my-requests:analyst', 'released', 'ratings', 'summary']));
  });

  it.each([
    [2, 'New notes on 2 requests'],
    [1, 'New notes on 1 request'],
    [1_234, 'New notes on 1,234 requests'],
  ] as const)('with %i requests with new notes, shows one row under the header that opens My requests filtered to them', async (count, name) => {
    withSummary(summaryWith(count));

    await renderHome();

    const row = screen.getByRole('link', { name });
    expect(row).toHaveAttribute('href', '/app/requests?notes=unread');
    expect(row).toHaveTextContent(new RegExp(`^${name}$`));
    // A block link: the chevron is its at-rest cue, and both icons are hidden from the name (X-10).
    expect(row.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(2);
    // UI-08 (13-UI-SPEC token names): the chevron takes the contract's secondary text token.
    const chevron = row.querySelectorAll('svg[aria-hidden="true"]')[1]!;
    expect(chevron).toHaveClass('text-foreground-secondary');
    expect(chevron).not.toHaveClass('text-muted-foreground');
    // Directly under the page header: before Needs your action, at every width (DOM order equals visual order).
    const firstSection = screen.getAllByRole('heading', { level: 2 })[0]!;
    expect(firstSection).toHaveTextContent('Needs your action');
    expect(row.compareDocumentPosition(firstSection) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(row.closest('[data-slot="requestor-home"]')).toBeNull();
    expect(screen.getAllByRole('link', { name: /^New notes on/ })).toHaveLength(1);
  });

  it('shows no new-notes row at zero (UI-D25)', async () => {
    withSummary(summaryWith(0));

    await renderHome();

    expect(screen.queryByRole('link', { name: /New notes on/ })).toBeNull();
    expect(screen.queryByText(/New notes on/)).toBeNull();
  });

  it.each([
    ['fails', async () => failed],
    ['is refused', async () => refused],
    ['rejects', async () => { throw new Error('internal connection detail'); }],
  ] as const)('leaves the row out and the Home exactly as at zero when the status summary read %s', async (_label, read) => {
    withHolders(page([myRequest()]), page([withAnalystItem()]));
    withSummary(summaryWith(0));
    const first = await renderHome();
    const atZero = first.container.innerHTML;
    first.unmount();

    mocks.getMyRequestStatusSummary.mockImplementation(async () => { calls.push('summary'); return read(); });
    const view = await renderHome();

    expect(screen.queryByRole('link', { name: /New notes on/ })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      'Needs your action',
      'With others',
      'Released assessments',
    ]);
    expect(view.container.innerHTML).toBe(atZero);
  });

  it('keeps the page error and the permission state to the other reads: the summary joins neither', async () => {
    withSummary(summaryWith(3));
    mocks.listMyRequests.mockResolvedValue(failed);
    withReleased(failed, failed);
    await expect(getRequestorHome()).resolves.toEqual({ kind: 'error' });

    withHolders(page([myRequest()]));
    withReleased(noReleased, noRatings);
    withSummary(refused);
    await expect(getRequestorHome()).resolves.toMatchObject({ kind: 'ready' });
  });

  it('names the assigned Security Analyst on line 2 of an item, and adds nothing when nobody holds it', async () => {
    withHolders(
      page([myRequest({ assignee: { displayName: 'Bob Doe' } }), questionnaireToAnswer]),
      page([
        withAnalystItem({ assignee: { displayName: 'Bob Doe' }, nextAction: { summary: 'Bob Doe is reviewing your request and will send you a questionnaire to answer.' } }),
        withAnalystItem({ documentId: 'req-waiting', requestNumber: 'RAR-2026-000202', title: 'Waiting for pick-up', daysSinceSubmission: 1 }),
      ]),
    );

    await renderHome();

    const needs = section('Needs your action');
    expect(within(needs).getByText('RAR-2026-000101 · Due 12 Sept 2026 · Assigned to Bob Doe')).toBeInTheDocument();
    expect(within(needs).getByText('RAR-2026-000104 · No due date')).toBeInTheDocument();
    const withAnalyst = section('With others');
    expect(within(withAnalyst).getByText('RAR-2026-000201 · Submitted 13 days ago · Assigned to Bob Doe')).toBeInTheDocument();
    expect(within(withAnalyst).getByText('Bob Doe is reviewing your request and will send you a questionnaire to answer.')).toBeInTheDocument();
    expect(within(withAnalyst).getByText('RAR-2026-000202 · Submitted 1 day ago')).toBeInTheDocument();
    expect(within(withAnalyst).getByText(waitingSentence)).toBeInTheDocument();
    expect(screen.queryByText(/Assigned to $/)).toBeNull();
  });

  it('marks an item’s new notes below its last line, linking to the request’s thread, and nothing at zero (X-17)', async () => {
    withHolders(
      page([myRequest({ unreadNotes: 2 }), questionnaireToAnswer]),
      page([
        withAnalystItem({ unreadNotes: 1 }),
        withAnalystItem({ documentId: 'req-quiet', requestNumber: 'RAR-2026-000203', title: 'No new notes' }),
      ]),
    );

    await renderHome();

    const one = within(section('With others')).getByRole('link', { name: '1 new note on RAR-2026-000201' });
    expect(one).toHaveTextContent(/^1 new note$/);
    expect(one).toHaveAttribute('href', '/app/requests/req-analyst#notes');
    // The marker is the item's last line.
    expect(one.closest('li')!.lastElementChild!.contains(one)).toBe(true);
    const two = within(section('Needs your action')).getByRole('link', { name: '2 new notes on RAR-2026-000101' });
    expect(two).toHaveTextContent(/^2 new notes$/);
    expect(two).toHaveAttribute('href', '/app/requests/req-draft#notes');
    expect(two.closest('li')!.lastElementChild!.contains(two)).toBe(true);
    expect(screen.getAllByRole('link', { name: /new notes? on/ })).toHaveLength(2);
  });
});

describe('Requestor Home: empty states', () => {
  it('offers New request only on first use, when the Requestor has no request at all', async () => {
    withHolders(page([]), page([]));

    await renderHome();

    const needs = section('Needs your action');
    expect(within(needs).getByRole('heading', { name: 'No requests yet' })).toBeInTheDocument();
    expect(within(needs).getByText('Start a request when you plan a change that needs a cyber risk assessment.')).toBeInTheDocument();
    expect(within(needs).getByRole('link', { name: 'New request' })).toHaveAttribute('href', '/app/requests/new');
    expect(within(section('With others')).getByRole('heading', { name: 'No requests with others' })).toBeInTheDocument();
    expect(within(section('With others')).getByText('Requests appear here while a Security Analyst or another participant works on them.')).toBeInTheDocument();
    const released = section('Released assessments');
    expect(within(released).getByRole('heading', { name: 'No released risk assessments yet' })).toBeInTheDocument();
    expect(within(released).getByText('Assessments appear here after a Security Analyst releases them.')).toBeInTheDocument();
    // The chips still show, plain.
    expect(within(within(released).getByRole('list', { name: 'Released assessments by overall rating' })).getAllByRole('listitem')).toHaveLength(4);
    expect(within(released).queryByRole('link')).toBeNull();
    // Only Needs your action carries a call to action (UI-D18).
    expect(screen.getAllByRole('link', { name: 'New request' })).toHaveLength(1);
  });

  it('says Needs your action is cleared, with no action, once the Requestor has requests elsewhere', async () => {
    withHolders(page([]), page([withAnalystItem()]));

    await renderHome();

    const needs = section('Needs your action');
    expect(within(needs).getByRole('heading', { name: 'No work waiting for you' })).toBeInTheDocument();
    expect(within(needs).getByText('When a request, questionnaire, risk assessment, treatment or review needs you, it appears here.')).toBeInTheDocument();
    expect(within(needs).queryByRole('link')).toBeNull();
  });
});

describe('Requestor Home: errors, permission and loading', () => {
  it.each([
    ['Needs your action', 'requestor', 'We couldn’t load requests waiting for you'],
    ['With others', 'analyst', 'We couldn’t load requests with others'],
  ] as const)('fails %s on its own with a compact error and Try again', async (name, holder, message) => {
    mocks.listMyRequests.mockImplementation(async (query: { holder?: string }) => (query.holder === holder ? failed : page([myRequest()])));

    await renderHome();

    const failedSection = section(name);
    expect(within(failedSection).getByRole('alert')).toHaveTextContent(message);
    expect(within(failedSection).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(within(failedSection).queryByRole('link')).toBeNull();
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(3);
  });

  it('fails Released assessments on its own when either released read fails', async () => {
    withReleased(releasedPage([releasedAssessment()]), failed);

    await renderHome();

    expect(within(section('Released assessments')).getByRole('alert')).toHaveTextContent('We couldn’t load released assessments');
    expect(within(section('Needs your action')).getByRole('link', { name: 'Payroll cloud migration' })).toBeInTheDocument();
  });

  it('shows the page error with Try again when every read fails', async () => {
    mocks.listMyRequests.mockResolvedValue(failed);
    withReleased(failed, failed);

    await renderHome({ __e2eState: 'populated' });

    expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t load your requests');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    // The page error stands alone: no section renders beside it.
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual(['We couldn’t load your requests']);
    // A failed read is authoritative: no fixture or partial stands in for it (D-23).
    expect(mocks.resolveE2eUiState).not.toHaveBeenCalled();
    expect(mocks.resolveE2eRequestorHomePartial).not.toHaveBeenCalled();
  });

  it('shows the permission state with Return to sign in when Strapi refuses a read', async () => {
    withReleased(refused);

    await renderHome({ __e2eState: 'populated', __e2ePartial: 'requestor-home-with-analyst-error' });

    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to your requests');
    expect(screen.getByRole('link', { name: 'Return to sign in' })).toHaveAttribute('href', '/sign-in');
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(mocks.resolveE2eUiState).not.toHaveBeenCalled();
    expect(mocks.resolveE2eRequestorHomePartial).not.toHaveBeenCalled();
  });

  it('loads as three section skeletons in the final grid, a status named Loading Home', () => {
    render(<RequestorHomeSkeleton />);

    const status = screen.getByRole('status', { name: 'Loading Home' });
    const skeletons = status.querySelectorAll('[data-slot="dashboard-widget-skeleton"]');
    expect(skeletons).toHaveLength(3);
    expect(skeletons[2]).toHaveClass('lg:col-span-2');
    expect(skeletons[0]).not.toHaveClass('lg:col-span-2');
    expect(skeletons[0]!.parentElement).toHaveClass('lg:grid-cols-2');
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('Requestor Home: guarded fixtures', () => {
  it('fails With others alone under the partial selector, resolved only after the real reads succeeded', async () => {
    withHolders(page([myRequest()]), page([withAnalystItem()]));
    withReleased(releasedPage([releasedAssessment()]), { data: { Low: 0, Moderate: 0, High: 1, Critical: 0, total: 1 }, error: null });
    mocks.resolveE2eUiState.mockImplementation(() => { calls.push('fixture'); return 'populated'; });
    mocks.resolveE2eRequestorHomePartial.mockImplementation(() => { calls.push('partial'); return true; });

    await renderHome({ __e2eState: 'populated', __e2ePartial: 'requestor-home-with-analyst-error' });

    expect(calls.indexOf('partial')).toBeGreaterThan(Math.max(calls.indexOf('my-requests:requestor'), calls.indexOf('my-requests:participants'), calls.indexOf('my-requests:analyst'), calls.indexOf('released'), calls.indexOf('ratings')));
    const withAnalyst = section('With others');
    expect(within(withAnalyst).getByRole('alert')).toHaveTextContent('We couldn’t load requests with others');
    expect(within(withAnalyst).queryByRole('link', { name: 'Identity platform renewal' })).toBeNull();
    expect(within(section('Needs your action')).getByRole('link', { name: 'Payroll cloud migration' })).toBeInTheDocument();
    expect(within(section('Released assessments')).getByRole('link', { name: 'ASM-2026-000301' })).toBeInTheDocument();
    expect(document.querySelector('[data-ui-state="populated"]')).not.toBeNull();
  });

  it.each([
    ['loading', () => expect(screen.getByRole('status', { name: 'Loading Home' })).toBeInTheDocument()],
    ['empty', () => expect(within(section('Needs your action')).getByRole('heading', { name: 'No requests yet' })).toBeInTheDocument()],
    ['error', () => expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t load your requests')],
    ['permission', () => expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to your requests')],
  ] as const)('renders the %s fixture inside its guarded boundary, never the records the reads returned', async (state, expectState) => {
    mocks.resolveE2eUiState.mockImplementation(() => { calls.push('fixture'); return state; });

    await renderHome({ __e2eState: state });

    expect(document.querySelector(`[data-ui-state="${state}"]`)).not.toBeNull();
    expectState();
    expect(screen.queryByRole('link', { name: 'Payroll cloud migration' })).toBeNull();
  });
});

/*
 * Plan 17.1-16 (D-50; 17.1-UI-SPEC §11.2; SC4): Needs your action lists each assessment whose open acceptance round waits
 * on the viewer, beside the awaited responses, from the same awaiting=me read (filters[awaiting]=any). Line 1 opens the
 * viewer's decisions in one step; line 2 is the round and when the analyst submitted it, from the acceptance read; line 3
 * says what waits, from the served counts.
 */
describe('Requestor Home: decisions waiting for the viewer in Needs your action (17.1-16)', () => {
  /* A participation whose open acceptance round waits on the viewer, as the full My list serves it. */
  function awaitedDecision(overrides: Partial<ReleasedAssessmentSummary> = {}): ReleasedAssessmentSummary {
    return releasedAssessment({
      documentId: 'asm-decide',
      assessmentNumber: 'ASM-2026-000501',
      assessmentStatus: 'in-review',
      approvalDate: null,
      requestTitle: 'Vendor portal acceptance',
      stage: 'awaiting-acceptance',
      parts: ['risk-owner'],
      ownRiskCount: 2,
      roundNumber: 1,
      awaitingYourResponse: false,
      roundOpenedAt: null,
      yourResponseDraft: false,
      pendingDecideCount: 2,
      pendingApproveCount: 0,
      openContestPointCount: 0,
      viewerAnsweredPointCount: 0,
      // 17.2-14 (ruling 7): the served open round, submitted at 20:00 UTC on 31 October, 1 November in Sydney (X-3).
      acceptanceRound: { number: 1, submittedAt: '2026-10-31T20:00:00.000Z' },
      ...overrides,
    });
  }

  /* The acceptance read: its open round, submitted at 20:00 UTC on 31 October, which is 1 November in Sydney (X-3). */
  function withOpenRound(number = 1, openedAt = '2026-10-31T20:00:00.000Z') {
    mocks.listAcceptanceRounds.mockImplementation(async () => ({
      data: { rounds: [{ number, openedAt, openedBy: null, message: null, closedAt: null, closedBy: null, outcome: null, outcomeReason: null }], decisions: [] },
      error: null,
    }));
  }

  function lines(item: HTMLElement): (string | null)[] {
    return [...item.querySelectorAll('p')].map((line) => line.textContent);
  }

  it('shows the number and title opening #your-decisions, the round and its submission date, and Decide 2 risks.', async () => {
    withHolders(page([]));
    withAwaited([awaitedDecision()]);
    withOpenRound();

    await renderHome();

    const [item] = within(section('Needs your action')).getAllByRole('listitem');
    expect(within(item).getByRole('link', { name: 'ASM-2026-000501 · Vendor portal acceptance' })).toHaveAttribute('href', '/app/assessments/asm-decide#your-decisions');
    expect(lines(item)).toEqual(['Acceptance round 1 · Submitted 1 Nov 2026', 'Decide 2 risks.']);
    expect(item.querySelector('time')).not.toBeNull();
    expect(within(item).getAllByRole('link')).toHaveLength(1);
    // 17.2-14 (ruling 7): line 2 is the served acceptanceRound; Home makes no per-item round read.
    expect(mocks.listAcceptanceRounds).not.toHaveBeenCalled();
  });

  it.each([
    [{ pendingDecideCount: 1, pendingApproveCount: 0 }, 'Decide 1 risk.'],
    [{ pendingDecideCount: 0, pendingApproveCount: 1 }, 'Approve 1 decision.'],
    [{ pendingDecideCount: 0, pendingApproveCount: 3 }, 'Approve 3 decisions.'],
    /* Code review WL-01, WD-05: both acts are one sentence, as Strapi's next action words them (§11.2, §11.4). */
    [{ pendingDecideCount: 1, pendingApproveCount: 1 }, 'Decide 1 risk and approve 1 decision.'],
    [{ pendingDecideCount: 2, pendingApproveCount: 2 }, 'Decide 2 risks and approve 2 decisions.'],
    [{ pendingDecideCount: 1, pendingApproveCount: 3 }, 'Decide 1 risk and approve 3 decisions.'],
  ] as const)('words line 3 from the served counts %o as "%s"', async (counts, line) => {
    withHolders(page([]));
    withAwaited([awaitedDecision({ ...counts, parts: counts.pendingApproveCount ? ['executive-approver'] : ['risk-owner'], acceptanceRound: { number: 2, submittedAt: '2026-10-31T20:00:00.000Z' } })]);

    await renderHome();

    const [item] = within(section('Needs your action')).getAllByRole('listitem');
    expect(lines(item)).toEqual(['Acceptance round 2 · Submitted 1 Nov 2026', line]);
  });

  it('lists awaited responses and decisions together, oldest first, before the requests', async () => {
    withHolders(page([myRequest()]));
    // The response's round opened on 5 November in Sydney; the decision's round was submitted on 1 November.
    withAwaited([awaitedResponse(), awaitedDecision()]);
    withOpenRound();

    await renderHome();

    const items = within(section('Needs your action')).getAllByRole('listitem');
    expect(items.map((item) => within(item).getAllByRole('link')[0].textContent)).toEqual([
      'ASM-2026-000501 · Vendor portal acceptance',
      'ASM-2026-000401 · Payments gateway risk review',
      'Payroll cloud migration',
    ]);
    // 17.2-14 (ruling 7): neither reads a round: the decision's is served on the list item, as the response's is.
    expect(mocks.listAcceptanceRounds).not.toHaveBeenCalled();
  });

  it('keeps the item and its next step when the served acceptanceRound is absent or null, and leaves line 2 out', async () => {
    withHolders(page([]));
    withAwaited([awaitedDecision({ acceptanceRound: null })]);
    mocks.listAcceptanceRounds.mockResolvedValue(failed);

    await renderHome();

    const [item] = within(section('Needs your action')).getAllByRole('listitem');
    expect(within(item).getByRole('link', { name: 'ASM-2026-000501 · Vendor portal acceptance' })).toHaveAttribute('href', '/app/assessments/asm-decide#your-decisions');
    expect(lines(item)).toEqual(['Decide 2 risks.']);
  });

  /* 17.1-UI-SPEC §11.2 :464 (ruling 7): every pending decide act a re-decide reads Decide {k} {risk|risks} again. */
  it.each([
    [{ pendingDecideCount: 2, pendingRedecideCount: 2, pendingApproveCount: 0 }, 'Decide 2 risks again.'],
    [{ pendingDecideCount: 1, pendingRedecideCount: 1, pendingApproveCount: 0 }, 'Decide 1 risk again.'],
    [{ pendingDecideCount: 2, pendingRedecideCount: 1, pendingApproveCount: 0 }, 'Decide 2 risks.'],
    [{ pendingDecideCount: 2, pendingRedecideCount: 2, pendingApproveCount: 1 }, 'Decide 2 risks and approve 1 decision.'],
    [{ pendingDecideCount: 0, pendingRedecideCount: 0, pendingApproveCount: 1 }, 'Approve 1 decision.'],
  ] as const)('words line 3 from %o as "%s"', async (counts, line) => {
    withHolders(page([]));
    withAwaited([awaitedDecision({ ...counts, acceptanceRound: { number: 2, submittedAt: '2026-10-31T20:00:00.000Z' } })]);

    await renderHome();

    const [item] = within(section('Needs your action')).getAllByRole('listitem');
    expect(lines(item)).toEqual(['Acceptance round 2 · Submitted 1 Nov 2026', line]);
  });

  /* 17.2-PLAN-CHECK ruling 23: a returned round is closed, so nothing waits on the viewer and Home lists no decision. */
  it('lists no decision for an assessment whose round was sent back', async () => {
    withHolders(page([]), page([]));
    withAwaited([awaitedDecision({ stage: 'with-security-analyst', acceptanceRound: null, pendingDecideCount: 0, pendingRedecideCount: 0, pendingApproveCount: 0, openContestPointCount: 1 })], 1, 1);

    await renderHome();

    expect(within(section('Needs your action')).queryByRole('link', { name: /Vendor portal acceptance/ })).toBeNull();
  });

  it('counts decisions in the footer’s View all in My risk assessments, whose list holds them (X-10)', async () => {
    withHolders(page([]));
    withAwaited([awaitedDecision(), awaitedResponse()], 2);
    withOpenRound();

    await renderHome();

    expect(within(section('Needs your action')).getByRole('link', { name: 'View all 2 in My risk assessments' })).toHaveAttribute('href', '/app/assessments?awaiting=me');
  });

  it('shows the cleared state when nothing waits for the viewer', async () => {
    withHolders(page([]), page([]));
    withAwaited([], 0, 1);

    await renderHome();

    expect(within(section('Needs your action')).getByRole('heading', { name: 'No work waiting for you' })).toBeInTheDocument();
    expect(mocks.listAcceptanceRounds).not.toHaveBeenCalled();
  });
});

/* Phase 20 (20-19; D-20; 20-UI-SPEC §9.2): the treatments and reviews that need the viewer, after 17.1's decisions. */
describe('Requestor Home: treatments and reviews in Needs your action (Phase 20)', () => {
  const base = { assessment: { id: 'asm-t', assessmentNumber: 'ASM-2026-000900' }, decisionReview: null, tracking: null, riskStatement: null, parts: ['risk-owner'], residualRating: 'High', stage: 'released', closed: false, treatmentOwner: null, destination: 'owner-page' };
  const tracked = (id: string, number: string, dueState: string, status: string, resolveDate: string) => ({
    ...base, id, riskNumber: number, nextStep: 'update-treatment',
    tracking: { applicable: true, status, progress: 'In Progress', dueState, resolveDate },
  });
  const review = { ...base, id: 'r-review', riskNumber: 'RSK-REVIEW', nextStep: 'review-acceptance', decisionReview: { date: '2026-12-03', state: 'due-soon' } };
  const decision = { ...base, id: 'r-decide', riskNumber: 'RSK-DECIDE', stage: 'under-assessment', nextStep: 'decide', destination: 'decision-view' };
  function withRisks(items: unknown[], total = items.length) {
    mocks.listMyRisks.mockResolvedValue({ data: { items, pagination: { page: 1, pageSize: 25, pageCount: 1, total } }, error: null });
  }

  it('reads My risks and treatments’ needs-you view once', async () => {
    withHolders(page([]));
    await renderHome();
    expect(mocks.listMyRisks).toHaveBeenCalledTimes(1);
    expect(mocks.listMyRisks).toHaveBeenCalledWith(expect.objectContaining({ show: 'needs-you', page: 1, pageSize: 25 }));
  });

  it('lists overdue treatments, then due-soon ones, then reviews, each by date, opening the owner page, and never a decision', async () => {
    withHolders(page([]));
    withRisks([review, tracked('r-soon', 'RSK-SOON', 'due-soon', 'In Progress', '2026-12-04'), decision, tracked('r-late', 'RSK-LATE', 'overdue', 'Overdue', '2026-11-20')], 4);
    await renderHome();
    const needs = section('Needs your action');
    const links = within(needs).getAllByRole('link').filter((link) => /^RSK-/.test(link.textContent ?? ''));
    expect(links.map((link) => link.textContent)).toEqual(['RSK-LATE · ASM-2026-000900', 'RSK-SOON · ASM-2026-000900', 'RSK-REVIEW · ASM-2026-000900']);
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/app/my-risks/r-late#treatment', '/app/my-risks/r-soon#treatment', '/app/my-risks/r-review#decision-review']);
    const late = links[0]!.closest('li')!;
    expect(late).toHaveTextContent('Treatment · Resolve by 20 Nov 2026');
    expect(late).toHaveTextContent('Overdue');
    expect(late).toHaveTextContent('Update the treatment or mark it complete.');
    const reviewRow = links[2]!.closest('li')!;
    expect(reviewRow).toHaveTextContent('Acceptance review · Review by 3 Dec 2026');
    expect(reviewRow).toHaveTextContent('Review the acceptance.');
    expect(within(needs).queryByText(/RSK-DECIDE/)).toBeNull();
    expect(within(needs).getByRole('link', { name: 'View all 4 in My risks and treatments' })).toHaveAttribute('href', '/app/my-risks?show=needs-you');
  });

  /* 20-review WA-11 (ruling 16; 21-07): past the read's 25 rows, the note and the link state the list's served total. */
  it('counts the needs-you list’s served total in the note and the link past 25 rows, with the list still capped (WA-11)', async () => {
    withHolders(page([myRequest()]));
    const many = Array.from({ length: 25 }, (_, index) => tracked(`r-${index}`, `RSK-MANY-${String(index).padStart(2, '0')}`, 'overdue', 'Overdue', '2026-11-20'));
    withRisks(many, 30);
    await renderHome();
    const needs = section('Needs your action');
    const rows = within(needs).getAllByRole('link').filter((link) => /^RSK-MANY-/.test(link.textContent ?? ''));
    expect(rows).toHaveLength(10);
    expect(within(needs).getByText('Showing 10 of 31')).toBeInTheDocument();
    expect(within(needs).getByRole('link', { name: 'View all 30 in My risks and treatments' })).toHaveAttribute('href', '/app/my-risks?show=needs-you');
  });

  it('keeps the figures at 25 needs-you rows or fewer (WA-11)', async () => {
    withHolders(page([myRequest()]));
    withRisks(Array.from({ length: 12 }, (_, index) => tracked(`r-${index}`, `RSK-TWELVE-${String(index).padStart(2, '0')}`, 'overdue', 'Overdue', '2026-11-20')), 12);
    await renderHome();
    const needs = section('Needs your action');
    expect(within(needs).getByText('Showing 10 of 13')).toBeInTheDocument();
    expect(within(needs).getByRole('link', { name: 'View all 12 in My risks and treatments' })).toBeInTheDocument();
  });

  it('leaves the items out, and nothing else, when the read fails', async () => {
    withHolders(page([myRequest()]));
    mocks.listMyRisks.mockResolvedValue({ data: null, error: { message: 'down', status: 503 } });
    await renderHome();
    const needs = section('Needs your action');
    expect(within(needs).queryByRole('link', { name: /My risks and treatments/ })).toBeNull();
    expect(within(needs).queryByText(/Treatment · /)).toBeNull();
  });
});

/* Phase 22 (22-19 Task 3; D-24; 22-UI-SPEC §3): the Admin's Administration section, read only with access-review:read. */
describe('Requestor Home: the Admin’s Administration section', () => {
  const admin = new Set(['access-review:read'] as const);
  const pagination = (total: number) => ({ page: 1, pageSize: 10, pageCount: Math.ceil(total / 10), total });
  const change = {
    id: 'change-1', createdAt: '2026-12-01T03:15:00.000Z', area: 'configuration', subjectType: 'setting', subjectRef: 'risk-appetite',
    subjectLabel: 'Risk appetite', subjectExists: true, action: 'updated', fields: [], reason: null,
    changedBy: { kind: 'person', documentId: 'user-avery', displayName: 'Avery Quinn' }, batchId: null,
  };

  beforeEach(() => {
    mocks.listRoleHolders.mockResolvedValue({ data: { data: { roles: [], people: [], recordingStartedAt: '2026-12-01T00:00:00.000Z' }, meta: { pagination: pagination(2) } }, error: null });
    mocks.listConfigurationChanges.mockResolvedValue({ data: { data: [change], meta: { pagination: pagination(1), unreadable: 0 } }, error: null });
  });

  async function renderAdminHome(granted: ReadonlySet<string> = admin) {
    const content = await RequestorHomeContent({ searchParams: Promise.resolve({}), granted: granted as never });
    return render(<TimeZoneProvider zone="Australia/Sydney">{content}</TimeZoneProvider>);
  }

  it('reads the review notes’ total and the newest change only for the Admin', async () => {
    await getRequestorHome(admin as never);
    expect(mocks.listRoleHolders).toHaveBeenCalledWith(expect.objectContaining({ notes: 'any', page: 1, pageSize: 10 }));
    expect(mocks.listConfigurationChanges).toHaveBeenCalledWith({ page: 1, pageSize: 10 });
  });

  it('renders Administration after Needs your action', async () => {
    await renderAdminHome();
    const needs = section('Needs your action');
    const administration = section('Administration');
    expect(needs.compareDocumentPosition(administration) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(administration).getByRole('link', { name: /^2 review notes/ })).toHaveAttribute('href', '/app/admin/role-holders?notes=any');
    expect(within(administration).getByRole('link', { name: /^Last change .+ by Avery Quinn/ })).toHaveAttribute('href', '/app/admin/change-log');
  });

  it('fails the section alone when a read fails', async () => {
    mocks.listRoleHolders.mockResolvedValue({ data: null, error: { status: 500 } });
    await renderAdminHome();
    expect(within(section('Administration')).getByRole('heading', { name: 'We couldn’t load the administration summary' })).toBeInTheDocument();
    expect(section('Needs your action')).toBeInTheDocument();
  });

  it('shows a Requestor no Administration section and makes neither read', async () => {
    await renderAdminHome(new Set());
    expect(screen.queryByRole('region', { name: 'Administration' })).not.toBeInTheDocument();
    expect(mocks.listRoleHolders).not.toHaveBeenCalled();
    expect(mocks.listConfigurationChanges).not.toHaveBeenCalled();
  });
});
