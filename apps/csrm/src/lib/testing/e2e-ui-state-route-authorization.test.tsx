import '@testing-library/jest-dom/vitest';

import { render, screen } from '@testing-library/react';
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => [] as string[]);
const mocks = vi.hoisted(() => ({
  current: vi.fn(),
  granted: vi.fn(),
  can: vi.fn(),
  listMyQuestionnaires: vi.fn(),
  listMyRiskAssessments: vi.fn(),
  listAssessmentRequests: vi.fn(),
  listAnalystAssessments: vi.fn(),
  listQuestionnairesForReview: vi.fn(),
  listAdministrationControls: vi.fn(),
  listAlerts: vi.fn(),
  getAlertSummary: vi.fn(),
  listNotifications: vi.fn(),
  listReportDefinitions: vi.fn(),
  getReport: vi.fn(),
  getReportRecords: vi.fn(),
  listRiskRegister: vi.fn(),
  getRiskHeatMap: vi.fn(),
  getAnalystDashboard: vi.fn(),
  getRequestorHome: vi.fn(),
  notFound: vi.fn(),
  resolveE2eUiState: vi.fn(),
  resolveE2eRequestorHomePartial: vi.fn(),
  resolveE2eAnalystDashboardPartial: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ notFound: mocks.notFound, usePathname: () => '/app', useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock('@/lib/auth/development-session-adapter', () => ({ getSessionAdapter: () => ({ current: mocks.current, capabilitiesFor: () => ({ granted: mocks.granted }) }) }));
vi.mock('@/lib/capabilities/capability-adapter', () => ({ can: mocks.can }));
vi.mock('@/features/assessments/assessment-service', async (importOriginal) => ({ ...await importOriginal<typeof import('@/features/assessments/assessment-service')>(), listMyRiskAssessments: mocks.listMyRiskAssessments, listAssessmentRequests: mocks.listAssessmentRequests, listAnalystAssessments: mocks.listAnalystAssessments }));
vi.mock('@/features/questionnaires/questionnaire-service', async (importOriginal) => ({ ...await importOriginal<typeof import('@/features/questionnaires/questionnaire-service')>(), listMyQuestionnaires: mocks.listMyQuestionnaires, listQuestionnairesForReview: mocks.listQuestionnairesForReview }));
vi.mock('@/features/administration/administration-service', async (importOriginal) => ({ ...await importOriginal<typeof import('@/features/administration/administration-service')>(), listAdministrationControls: mocks.listAdministrationControls }));
vi.mock('@/features/alerts/alert-service', () => ({ listAlerts: mocks.listAlerts, getAlertSummary: mocks.getAlertSummary }));
vi.mock('@/features/notifications/notifications-service', () => ({ listNotifications: mocks.listNotifications }));
vi.mock('@/features/reports/report-service', () => ({ getReport: mocks.getReport, getReportRecords: mocks.getReportRecords, listReportDefinitions: mocks.listReportDefinitions }));
vi.mock('@/features/risks/risk-service', async (importOriginal) => ({ ...await importOriginal<typeof import('@/features/risks/risk-service')>(), listRiskRegister: mocks.listRiskRegister, getRiskHeatMap: mocks.getRiskHeatMap }));
vi.mock('@/features/analyst-dashboard/analyst-dashboard-service', () => ({ getAnalystDashboard: mocks.getAnalystDashboard }));
vi.mock('@/features/home/requestor-home-service', () => ({ getRequestorHome: mocks.getRequestorHome }));
vi.mock('@/lib/testing/e2e-ui-state', () => ({
  E2eUiStateBoundary: ({ children, state }: { children: ReactNode; state: string }) => <section data-ui-state={state}>{children}</section>,
  resolveE2eAnalystDashboardPartial: mocks.resolveE2eAnalystDashboardPartial,
  resolveE2eRequestorHomePartial: mocks.resolveE2eRequestorHomePartial,
  resolveE2eUiState: mocks.resolveE2eUiState,
}));

import { AssessmentListContent } from '../../../app/(app)/app/review/assessments/page';
import AssessmentsPage from '../../../app/(app)/app/assessments/page';
import QuestionnairesPage from '../../../app/(app)/app/questionnaires/page';
import { AssessmentRequestListContent } from '../../../app/(app)/app/review/requests/page';
import { AssignedRequestListContent } from '../../../app/(app)/app/review/assigned/page';
import QuestionnaireReviewsPage from '../../../app/(app)/app/review/questionnaires/page';
import AdministrationCollectionPage from '../../../app/(app)/app/admin/[collection]/page';
import { AlertsContent } from '../../../app/(app)/app/alerts/page';
import { NotificationsContent } from '../../../app/(app)/app/notifications/page';
import { ReportIndexContent } from '../../../app/(app)/app/reports/(report-index)/page';
import ReportPage, { ReportDetailContent } from '../../../app/(app)/app/reports/[reportKey]/page';
import ReportRecordsPage from '../../../app/(app)/app/reports/[reportKey]/records/page';
import { RiskRegisterContent } from '../../../app/(app)/app/risks/(register)/page';
import HomePage from '../../../app/(app)/app/page';
import { AnalystHomeContent } from '@/features/home/analyst-home';
import { emptyAnalystDashboard } from '../../features/analyst-dashboard/analyst-dashboard-presentation';
import { emptyRequestorHome } from '../../features/home/requestor-home-presentation';

const params = Promise.resolve({ __e2eState: 'error' });
const success = { data: { records: [], pagination: { page: 1, pageSize: 25, pageCount: 0, total: 0 } }, error: null };
const alertSuccess = { data: { data: [], meta: { pagination: { page: 1, pageSize: 25, pageCount: 0, total: 0 }, today: '2026-09-24', dueSoonWindowDays: 14 } }, error: null };
const alertSummarySuccess = {
  data: {
    byKind: {
      'risk-treatment-overdue': 0, 'risk-treatment-due-soon': 0, 'request-overdue': 0, 'request-due-soon': 0,
      'control-implementation-overdue': 0, 'assessment-review-due': 0, 'critical-residual-risk-untreated': 0, 'ineffective-control': 1,
    },
    byUrgency: { overdue: 0, 'due-soon': 0, attention: 1 },
    total: 1,
    today: '2026-09-24',
    dueSoonWindowDays: 14,
  },
  error: null,
};
const notificationSuccess = { data: { items: [], pagination: { page: 1, pageSize: 25, pageCount: 0, total: 0 }, unread: 0, asOf: '2026-10-25T09:00:00.000Z' }, error: null };
const reportDefinitionsSuccess = { data: [{ key: 'risk-exposure', title: 'Risk exposure', description: 'Open contextual Risks by rating.' }], error: null };
const reportSuccess = {
  data: {
    key: 'control-effectiveness',
    today: '2026-09-24',
    implementationStatus: { existing: 1, planned: 0, implemented: 0, retired: 0, notProvided: 0, total: 1 },
    effectivenessRating: { effective: 0, partiallyEffective: 0, ineffective: 1, notAssessed: 0, notProvided: 0, total: 1 },
    underAssessment: { implementationStatus: { existing: 0, planned: 0, implemented: 0, retired: 0, notProvided: 0, total: 0 } },
  },
  error: null,
};

/*
 * jsdom renders client React, which cannot await a server component. This resolves every async
 * component in a server-rendered tree first, so a test sees what the server streams to the page.
 */
async function resolveServerTree(node: ReactNode): Promise<ReactNode> {
  if (Array.isArray(node)) return Promise.all(node.map((child) => resolveServerTree(child)));
  if (!isValidElement(node)) return node;
  const element = node as ReactElement<{ children?: ReactNode }>;
  if (typeof element.type === 'function' && element.type.constructor.name === 'AsyncFunction') {
    return resolveServerTree(await (element.type as (props: unknown) => Promise<ReactNode>)(element.props));
  }
  if (element.props.children === undefined) return element;
  const children = await resolveServerTree(element.props.children);
  return cloneElement(element, undefined, ...(Array.isArray(children) ? children : [children]));
}

beforeEach(() => {
  calls.length = 0;
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.current.mockResolvedValue({ displayName: 'Security Analyst' });
  mocks.granted.mockResolvedValue(new Set(['reference-data:read']));
  mocks.can.mockImplementation(() => { calls.push('capability'); return true; });
  mocks.listMyQuestionnaires.mockImplementation(async () => { calls.push('my-questionnaires'); return { data: { questionnaires: [], pagination: success.data.pagination }, error: null }; });
  mocks.listMyRiskAssessments.mockImplementation(async () => { calls.push('my-assessments'); return success; });
  mocks.listAssessmentRequests.mockImplementation(async () => { calls.push('review-requests'); return success; });
  mocks.listAnalystAssessments.mockImplementation(async () => { calls.push('assessments'); return success; });
  mocks.listQuestionnairesForReview.mockImplementation(async () => { calls.push('questionnaires'); return { data: { questionnaires: [], pagination: success.data.pagination }, error: null }; });
  mocks.listAdministrationControls.mockImplementation(async () => { calls.push('controls'); return { data: { data: [], meta: { pagination: success.data.pagination } }, error: null }; });
  mocks.listAlerts.mockImplementation(async () => { calls.push('alerts'); return alertSuccess; });
  // P21-E10 (D-26): the control-effectiveness page reads the alert summary beside its report for Rated Ineffective.
  mocks.getAlertSummary.mockImplementation(async () => { calls.push('alert-summary'); return alertSummarySuccess; });
  mocks.listNotifications.mockImplementation(async () => { calls.push('notifications'); return notificationSuccess; });
  mocks.listReportDefinitions.mockImplementation(async () => { calls.push('report-definitions'); return reportDefinitionsSuccess; });
  mocks.getReport.mockImplementation(async () => { calls.push('report'); return reportSuccess; });
  mocks.getAnalystDashboard.mockImplementation(async () => { calls.push('analyst-dashboard'); return { kind: 'ready', dashboard: emptyAnalystDashboard(14) }; });
  mocks.getRequestorHome.mockImplementation(async () => { calls.push('requestor-home'); return { kind: 'ready', home: emptyRequestorHome }; });
  mocks.resolveE2eRequestorHomePartial.mockImplementation(() => { calls.push('requestor-partial'); return false; });
  mocks.resolveE2eAnalystDashboardPartial.mockImplementation(() => { calls.push('analyst-partial'); return false; });
  mocks.notFound.mockImplementation(() => { calls.push('not-found'); throw new Error('NEXT_NOT_FOUND'); });
  mocks.resolveE2eUiState.mockImplementation(() => { calls.push('fixture'); return 'error'; });
});

describe('guarded route presentation fixtures', () => {
  it.each([
    ['my questionnaires', async () => QuestionnairesPage({ searchParams: params }), 'my-questionnaires'],
    ['my released assessments', async () => AssessmentsPage({ searchParams: params }), 'my-assessments'],
    ['assessment request review', async () => AssessmentRequestListContent({ searchParams: params }), 'review-requests'],
    ['Assigned to me', async () => AssignedRequestListContent({ searchParams: params }), 'review-requests'],
    ['assessment review', async () => AssessmentListContent({ searchParams: params }), 'assessments'],
    ['questionnaire review', async () => QuestionnaireReviewsPage({ searchParams: params }), 'questionnaires'],
    ['administration', async () => AdministrationCollectionPage({ params: Promise.resolve({ collection: 'controls' }), searchParams: params }), 'controls'],
    ['alerts', async () => AlertsContent({ searchParams: params }), 'alerts'],
    ['notifications', async () => NotificationsContent({ searchParams: params }), 'notifications'],
    ['reports index', async () => ReportIndexContent({ searchParams: params }), 'report-definitions'],
    ['report detail', async () => ReportDetailContent({ reportKey: 'control-effectiveness', searchParams: params }), 'report'],
    ['analyst Home', async () => AnalystHomeContent({ searchParams: params }), 'analyst-dashboard'],
  ] as const)('authorizes and loads %s before resolving its fixture', async (_name, route, service) => {
    render(await route());
    expect(calls.indexOf(service)).toBeGreaterThanOrEqual(0);
    expect(calls.indexOf('fixture')).toBeGreaterThan(calls.indexOf(service));
    expect(document.querySelector('[data-ui-state="error"]')).toBeTruthy();
  });

  it.each([
    ['my questionnaires', async () => QuestionnairesPage({ searchParams: params }), mocks.listMyQuestionnaires],
    ['my released assessments', async () => AssessmentsPage({ searchParams: params }), mocks.listMyRiskAssessments],
    ['assessment request review', async () => AssessmentRequestListContent({ searchParams: params }), mocks.listAssessmentRequests],
    ['Assigned to me', async () => AssignedRequestListContent({ searchParams: params }), mocks.listAssessmentRequests],
    ['assessment review', async () => AssessmentListContent({ searchParams: params }), mocks.listAnalystAssessments],
    ['questionnaire review', async () => QuestionnaireReviewsPage({ searchParams: params }), mocks.listQuestionnairesForReview],
    ['administration', async () => AdministrationCollectionPage({ params: Promise.resolve({ collection: 'controls' }), searchParams: params }), mocks.listAdministrationControls],
    ['alerts', async () => AlertsContent({ searchParams: params }), mocks.listAlerts],
    ['notifications', async () => NotificationsContent({ searchParams: params }), mocks.listNotifications],
    ['reports index', async () => ReportIndexContent({ searchParams: params }), mocks.listReportDefinitions],
    ['report detail', async () => ReportDetailContent({ reportKey: 'control-effectiveness', searchParams: params }), mocks.getReport],
  ] as const)('keeps authoritative %s denial outside a fixture boundary', async (_name, route, service) => {
    service.mockResolvedValueOnce({ data: null, error: { status: 403, message: 'Forbidden' } });
    render(await route());
    expect(document.querySelector('[data-ui-state]')).toBeNull();
    expect(screen.getByRole('alert')).toBeVisible();
    expect(mocks.resolveE2eUiState).not.toHaveBeenCalled();
  });

  it('keeps authoritative analyst Home denial outside a fixture boundary and its partial selector', async () => {
    // Any refused read makes the composed dashboard permission denied (D-34).
    mocks.getAnalystDashboard.mockResolvedValueOnce({ kind: 'permission-denied' });
    render(await AnalystHomeContent({ searchParams: Promise.resolve({ __e2eState: 'error', __e2ePartial: 'analyst-top-alerts-error' }) }));
    expect(document.querySelector('[data-ui-state]')).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to the review summary');
    expect(mocks.resolveE2eUiState).not.toHaveBeenCalled();
    expect(mocks.resolveE2eAnalystDashboardPartial).not.toHaveBeenCalled();
  });
});

describe('Requestor isolation on restricted routes', () => {
  const restrictedRecord = 'Restricted analyst record';

  function signInAsRequestor() {
    mocks.current.mockResolvedValue({ displayName: 'Requestor' });
    mocks.granted.mockResolvedValue(new Set());
    // The real adapter grants only what the session holds; a Requestor holds no analyst or
    // Administration capability.
    mocks.can.mockImplementation((capability: string, granted: Set<string>) => {
      calls.push('capability');
      return granted.has(capability);
    });
  }

  it.each([
    ['Requests', async () => AssessmentRequestListContent({ searchParams: params }), mocks.listAssessmentRequests],
    ['Assigned to me', async () => AssignedRequestListContent({ searchParams: params }), mocks.listAssessmentRequests],
    ['Questionnaires', async () => QuestionnaireReviewsPage({ searchParams: params }), mocks.listQuestionnairesForReview],
    ['Risk assessments', async () => AssessmentListContent({ searchParams: params }), mocks.listAnalystAssessments],
  ] as const)('refuses the %s review list before any analyst read or fixture', async (_name, route, service) => {
    signInAsRequestor();
    // Read access to one's own requests does not grant analyst review access.
    mocks.granted.mockResolvedValue(new Set(['assessment-request:read']));
    render(await route());
    expect(screen.getByRole('alert')).toBeVisible();
    expect(service).not.toHaveBeenCalled();
    expect(mocks.resolveE2eUiState).not.toHaveBeenCalled();
  });

  it('denies Administration at its capability gate before any service read or fixture', async () => {
    signInAsRequestor();
    render(await AdministrationCollectionPage({ params: Promise.resolve({ collection: 'controls' }), searchParams: params }));
    expect(mocks.listAdministrationControls).not.toHaveBeenCalled();
    expect(mocks.resolveE2eUiState).not.toHaveBeenCalled();
    expect(document.querySelector('[data-ui-state]')).toBeNull();
    // Phase 22 (22-UI-SPEC §2): a first-line person at a reference list.
    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have permission to view reference data');
    expect(screen.getByRole('alert')).toHaveTextContent('Reference data is for Security Analysts and the Admin. Your workspace shows the work you can open.');
    expect(screen.getByRole('link', { name: 'Go to Home' })).toHaveAttribute('href', '/app');
  });

  it('denies Alerts at its capability gate before any alert read or fixture', async () => {
    signInAsRequestor();
    render(await AlertsContent({ searchParams: params }));
    expect(calls).toEqual(['capability']);
    expect(mocks.listAlerts).not.toHaveBeenCalled();
    expect(mocks.resolveE2eUiState).not.toHaveBeenCalled();
    expect(document.querySelector('[data-ui-state]')).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to alerts');
    expect(screen.queryByRole('table')).toBeNull();
    expect(document.querySelector('a[href^="/app/risks/"], a[href^="/app/review/"]')).toBeNull();
  });

  it('denies the analyst Home content at its own capability gate before any analyst read, fixture or partial selector', async () => {
    signInAsRequestor();
    render(await AnalystHomeContent({ searchParams: Promise.resolve({ __e2eState: 'error', __e2ePartial: 'analyst-top-alerts-error' }) }));
    expect(calls).toEqual(['capability']);
    expect(mocks.getAnalystDashboard).not.toHaveBeenCalled();
    expect(mocks.resolveE2eUiState).not.toHaveBeenCalled();
    expect(mocks.resolveE2eAnalystDashboardPartial).not.toHaveBeenCalled();
    expect(document.querySelector('[data-ui-state]')).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to the review summary');
    expect(document.querySelector('[data-slot="kpi-tile"]')).toBeNull();
    expect(document.querySelector('a[href^="/app/risks/"], a[href^="/app/review/"]')).toBeNull();
  });

  it('gives a Requestor at /app the Requestor Home before any analyst read, analyst fixture or partial selector', async () => {
    signInAsRequestor();
    render(await resolveServerTree(await HomePage({ searchParams: Promise.resolve({ __e2eState: 'error', __e2ePartial: 'analyst-top-alerts-error' }) })));
    // The variant is chosen from the session's capabilities first; only the Requestor's own reads
    // follow, and its fixture and its own partial selector resolve after they succeeded (T-11-01, D-23).
    expect(calls[0]).toBe('capability');
    expect(calls).not.toContain('analyst-dashboard');
    expect(calls).not.toContain('analyst-partial');
    expect(mocks.getRequestorHome).toHaveBeenCalledTimes(1);
    expect(calls.indexOf('fixture')).toBeGreaterThan(calls.indexOf('requestor-home'));
    expect(calls.indexOf('requestor-partial')).toBeGreaterThan(calls.indexOf('requestor-home'));
    expect(mocks.getAnalystDashboard).not.toHaveBeenCalled();
    expect(mocks.resolveE2eAnalystDashboardPartial).not.toHaveBeenCalled();
    expect(document.querySelector('[data-slot="kpi-tile"], [data-slot="analyst-dashboard"]')).toBeNull();
    expect(document.querySelector('a[href^="/app/risks/"], a[href^="/app/review/"]')).toBeNull();
  });

  it('resolves no fixture or partial selector for a Requestor whose own reads Strapi refused', async () => {
    signInAsRequestor();
    mocks.getRequestorHome.mockImplementation(async () => { calls.push('requestor-home'); return { kind: 'permission-denied' }; });
    render(await resolveServerTree(await HomePage({ searchParams: Promise.resolve({ __e2eState: 'populated', __e2ePartial: 'requestor-home-with-analyst-error' }) })));
    expect(calls).toEqual(['capability', 'capability', 'requestor-home']);
    expect(mocks.resolveE2eUiState).not.toHaveBeenCalled();
    expect(mocks.resolveE2eRequestorHomePartial).not.toHaveBeenCalled();
    expect(document.querySelector('[data-ui-state]')).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to your requests');
  });

  it('denies the Reports index at its capability gate before any report read or fixture', async () => {
    signInAsRequestor();
    render(await ReportIndexContent({ searchParams: params }));
    expect(calls).toEqual(['capability']);
    expect(mocks.listReportDefinitions).not.toHaveBeenCalled();
    expect(mocks.resolveE2eUiState).not.toHaveBeenCalled();
    expect(document.querySelector('[data-ui-state]')).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to reports');
    expect(document.querySelector('a[href^="/app/reports/"]')).toBeNull();
  });

  it.each(['control-effectiveness', 'not-a-report'])('denies the %s report URL at its capability gate before key validation, any read or fixture', async (reportKey) => {
    signInAsRequestor();
    render(await ReportPage({ params: Promise.resolve({ reportKey }), searchParams: params }));
    expect(calls).toEqual(['capability']);
    expect(mocks.getReport).not.toHaveBeenCalled();
    expect(mocks.notFound).not.toHaveBeenCalled();
    expect(mocks.resolveE2eUiState).not.toHaveBeenCalled();
    expect(document.querySelector('[data-ui-state]')).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to reports');
    expect(screen.queryByRole('table')).toBeNull();
  });

  it.each([
    ['assessment request review', async () => AssessmentRequestListContent({ searchParams: params }), mocks.listAssessmentRequests],
    ['Assigned to me', async () => AssignedRequestListContent({ searchParams: params }), mocks.listAssessmentRequests],
    ['assessment review', async () => AssessmentListContent({ searchParams: params }), mocks.listAnalystAssessments],
    ['questionnaire review', async () => QuestionnaireReviewsPage({ searchParams: params }), mocks.listQuestionnairesForReview],
  ] as const)('renders the %s denial for a Requestor without a fixture boundary or restricted records', async (_name, route, service) => {
    signInAsRequestor();
    // The route gate refuses before a collection read; the fixture cannot override that refusal.
    service.mockResolvedValue({ data: null, error: { status: 403, message: 'Forbidden' } });
    render(await route());
    expect(service).not.toHaveBeenCalled();
    expect(mocks.resolveE2eUiState).not.toHaveBeenCalled();
    expect(document.querySelector('[data-ui-state]')).toBeNull();
    expect(screen.getByRole('alert')).toBeVisible();
    expect(screen.queryByText(restrictedRecord)).toBeNull();
  });
});

/*
 * Phase 22 (22-18; ruling 18; 21 D-25; D-24; T-22-54): the Admin holds the Requestor's birthright grants and the four
 * Phase 22 capabilities, never `assessment:review` or `risk:manage`. At every Phase 21 route, Alerts, the Risk register
 * and the analyst review lists the Admin gets 10 §11.1's permission state before any read or fixture, and the Admin's
 * Home is the Requestor's, with no figure, tile or dashboard read. Presentation only: Strapi refuses each read (22-04).
 */
describe('Admin isolation on analyst routes', () => {
  // The Admin's development grants (development-capabilities.ts): the Requestor's, the four Phase 22 capabilities and the
  // four reference-list exports.
  const adminGrants = [
    'assessment-request:create', 'assessment-request:read', 'my-requests:export', 'my-questionnaires:export',
    'my-risk-assessments:export', 'released-assessment:export', 'notification:read', 'my-risks:read',
    'reference-data:read', 'reference-data:manage', 'configuration:manage', 'access-review:read',
    'risk-types:export', 'controls:export', 'information-systems:export', 'information-assets:export',
  ];

  function signInAsAdmin() {
    mocks.current.mockResolvedValue({ displayName: 'Admin' });
    mocks.granted.mockResolvedValue(new Set(adminGrants));
    mocks.can.mockImplementation((capability: string, granted: ReadonlySet<string>) => {
      calls.push('capability');
      return granted.has(capability);
    });
  }

  function expectNoAnalystRead({ fixture = true }: { fixture?: boolean } = {}) {
    for (const read of [
      mocks.listReportDefinitions, mocks.getReport, mocks.getReportRecords, mocks.listRiskRegister, mocks.getRiskHeatMap,
      mocks.listAlerts, mocks.getAlertSummary, mocks.getAnalystDashboard, mocks.listAssessmentRequests,
      mocks.listAnalystAssessments, mocks.listQuestionnairesForReview,
    ]) expect(read).not.toHaveBeenCalled();
    if (!fixture) return;
    expect(mocks.resolveE2eUiState).not.toHaveBeenCalled();
    expect(document.querySelector('[data-ui-state]')).toBeNull();
  }

  it('refuses the Reports index (ReportIndexContent) before any report read or fixture', async () => {
    signInAsAdmin();
    render(await ReportIndexContent({ searchParams: params }));
    expect(calls).toEqual(['capability']);
    expectNoAnalystRead();
    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to reports');
    expect(document.querySelector('a[href^="/app/reports/"]')).toBeNull();
  });

  it.each([
    'risk-exposure', 'treatment-performance', 'assessment-throughput', 'control-effectiveness',
    'cycle-times', 'risk-trend', 'ai-assistance',
  ])('refuses the %s report page before any read or fixture', async (reportKey) => {
    signInAsAdmin();
    render(await ReportPage({ params: Promise.resolve({ reportKey }), searchParams: params }));
    expect(calls).toEqual(['capability']);
    expectNoAnalystRead();
    expect(mocks.notFound).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to reports');
    expect(screen.queryByRole('table')).toBeNull();
  });

  it.each(['cycle-times', 'risk-trend', 'ai-assistance'])('refuses the %s report records (ReportRecordsPage) before any read', async (reportKey) => {
    signInAsAdmin();
    render(await ReportRecordsPage({ params: Promise.resolve({ reportKey }), searchParams: params }));
    expect(calls).toEqual(['capability']);
    expectNoAnalystRead();
    expect(mocks.notFound).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to reports');
    expect(screen.queryByRole('table')).toBeNull();
  });

  it.each([
    ['the list display', {}],
    ['the heat-map display', { display: 'heat-map' }],
  ] as const)('refuses the Risk register (RiskRegisterContent) in %s before any register or heat-map read', async (_name, query) => {
    signInAsAdmin();
    render(await RiskRegisterContent({ searchParams: Promise.resolve(query) }));
    expect(calls).toEqual(['capability']);
    expectNoAnalystRead();
    expect(screen.getByRole('alert')).toBeVisible();
    expect(screen.queryByRole('table')).toBeNull();
    expect(document.querySelector('a[href^="/app/risks/"]')).toBeNull();
  });

  it('refuses Alerts (AlertsContent) before any alert read or fixture', async () => {
    signInAsAdmin();
    render(await AlertsContent({ searchParams: params }));
    expect(calls).toEqual(['capability']);
    expectNoAnalystRead();
    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to alerts');
    expect(screen.queryByRole('table')).toBeNull();
  });

  it.each([
    ['review queue', async () => AssessmentRequestListContent({ searchParams: params })],
    ['Assigned to me', async () => AssignedRequestListContent({ searchParams: params })],
    ['questionnaire review', async () => QuestionnaireReviewsPage({ searchParams: params })],
    ['assessment review', async () => AssessmentListContent({ searchParams: params })],
  ] as const)('refuses the %s list before any analyst read or fixture', async (_name, route) => {
    signInAsAdmin();
    render(await route());
    expectNoAnalystRead();
    expect(screen.getByRole('alert')).toBeVisible();
  });

  it('refuses the analyst Home content before any dashboard read, fixture or partial selector', async () => {
    signInAsAdmin();
    render(await AnalystHomeContent({ searchParams: Promise.resolve({ __e2eState: 'error', __e2ePartial: 'analyst-top-alerts-error' }) }));
    expect(calls).toEqual(['capability']);
    expectNoAnalystRead();
    expect(mocks.resolveE2eAnalystDashboardPartial).not.toHaveBeenCalled();
    expect(document.querySelector('[data-slot="kpi-tile"]')).toBeNull();
  });

  it('gives the Admin at /app (HomePage) the Requestor Home with no figure, tile or dashboard read', async () => {
    signInAsAdmin();
    mocks.resolveE2eUiState.mockImplementation(() => { calls.push('fixture'); return undefined; });
    render(await resolveServerTree(await HomePage({ searchParams: Promise.resolve({}) })));
    expect(calls[0]).toBe('capability');
    expect(mocks.getRequestorHome).toHaveBeenCalledTimes(1);
    expect(calls).not.toContain('analyst-dashboard');
    expect(calls).not.toContain('analyst-partial');
    expectNoAnalystRead({ fixture: false });
    expect(document.querySelector('[data-slot="kpi-tile"], [data-slot="analyst-dashboard"]')).toBeNull();
    for (const figure of ['Queue ageing', 'Reviews due', 'Failed AI runs', 'Failed in the last 7 days']) expect(screen.queryByText(figure)).toBeNull();
    expect(document.querySelector('a[href^="/app/risks"], a[href^="/app/review/"], a[href^="/app/reports"], a[href^="/app/alerts"]')).toBeNull();
  });
});

/*
 * D-14 (13-UI-SPEC §2.1): Assigned to me is the viewer's own open requests. The scope is fixed on the server, so
 * the URL can neither widen it nor name another person, and the view opens on All open.
 */
describe('Assigned to me reads only the viewer’s requests', () => {
  beforeEach(() => mocks.resolveE2eUiState.mockImplementation(() => { calls.push('fixture'); return undefined; }));

  it('sends filters[assignee]=me and the All open queue by default', async () => {
    render(await AssignedRequestListContent({ searchParams: Promise.resolve({}) }));
    expect(mocks.listAssessmentRequests).toHaveBeenCalledTimes(1);
    expect(mocks.listAssessmentRequests).toHaveBeenCalledWith(expect.objectContaining({ queue: 'open', assignee: 'me', notes: undefined, q: '' }));
  });

  it('keeps a chosen queue, search, status and notes filter, and never takes the assignee from the URL', async () => {
    render(await AssignedRequestListContent({ searchParams: Promise.resolve({ queue: 'requires-attention', assignee: 'unassigned', notes: 'unread', q: 'vendor', status: 'submitted' }) }));
    expect(mocks.listAssessmentRequests).toHaveBeenCalledWith(expect.objectContaining({ queue: 'requires-attention', assignee: 'me', notes: 'unread', q: 'vendor', status: 'submitted' }));
  });

  it('falls back to All open for a queue it does not know', async () => {
    render(await AssignedRequestListContent({ searchParams: Promise.resolve({ queue: 'everything' }) }));
    expect(mocks.listAssessmentRequests).toHaveBeenCalledWith(expect.objectContaining({ queue: 'open', assignee: 'me' }));
  });
});
