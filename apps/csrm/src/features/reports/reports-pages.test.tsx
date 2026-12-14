import { zeroResidualRatingByAssessmentType, zeroReleasedByAssessmentType } from '@/features/reports/report-presentation';
import '@testing-library/jest-dom/vitest';

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AiAssistanceReport, AssessmentThroughputReport, CycleTimesReport, ReportDefinition, RiskExposureReport, RiskTrendReport } from './report-schema';

const calls = vi.hoisted(() => [] as string[]);
const mocks = vi.hoisted(() => ({
  can: vi.fn(),
  current: vi.fn(),
  exportButton: vi.fn(),
  exportReportAction: vi.fn(),
  getAlertSummary: vi.fn(),
  getReport: vi.fn(),
  granted: vi.fn(),
  listReportDefinitions: vi.fn(),
  notFound: vi.fn(),
  refresh: vi.fn(),
  replace: vi.fn(),
  resolveE2eUiState: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/features/requests/request-actions', () => ({ suggestRequestFieldValuesAction: vi.fn(async () => []), loadRequestListsAction: vi.fn(async () => null) }));
vi.mock('next/navigation', () => ({
  notFound: mocks.notFound,
  usePathname: () => '/app/reports',
  useRouter: () => ({ refresh: mocks.refresh, replace: mocks.replace }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/lib/capabilities/capability-adapter', () => ({ can: mocks.can }));
vi.mock('@/lib/auth/development-session-adapter', () => ({
  getSessionAdapter: () => ({
    current: mocks.current,
    capabilitiesFor: () => ({ granted: mocks.granted }),
  }),
}));
vi.mock('@/features/reports/report-service', () => ({
  getReport: mocks.getReport,
  listReportDefinitions: mocks.listReportDefinitions,
}));
vi.mock('@/features/exports/export-actions', () => ({ exportReportAction: mocks.exportReportAction }));
vi.mock('@/features/alerts/alert-service', () => ({ getAlertSummary: mocks.getAlertSummary }));
vi.mock('@/components/csrm/export/export-button', () => ({
  ExportButton: (props: { heading: string }) => {
    mocks.exportButton(props);
    return <button type="button">Export <span className="sr-only">{props.heading}</span></button>;
  },
}));
// Phase 21 (21-17; X-73): the print note names the viewer's zone, read from the zone cookie on the server.
vi.mock('@/lib/time/viewer-time-zone', () => ({ readViewerTimeZone: async () => 'Australia/Sydney' }));
vi.mock('@/lib/testing/e2e-ui-state', () => ({
  E2eUiStateBoundary: ({ children, state }: { children: ReactNode; state: string }) => <section data-ui-state={state}>{children}</section>,
  resolveE2eUiState: mocks.resolveE2eUiState,
}));

import ReportsPage, { ReportIndexContent, metadata } from '../../../app/(app)/app/reports/(report-index)/page';
import ReportsError from '../../../app/(app)/app/reports/(report-index)/error';
import ReportsLoading from '../../../app/(app)/app/reports/(report-index)/loading';
import ReportPage, { ReportDetailContent, generateMetadata } from '../../../app/(app)/app/reports/[reportKey]/page';
import ReportError from '../../../app/(app)/app/reports/[reportKey]/error';
import ReportLoading from '../../../app/(app)/app/reports/[reportKey]/loading';
import ReportNotFound from '../../../app/(app)/app/reports/[reportKey]/not-found';
import { printNoteText } from './report-index';
import { aiAssistanceReportFixture, cycleTimesReportFixture, riskHeatMapFixture, riskExposureAdditionsFixture, riskTrendReportFixture } from './test-fixtures';

const reportsDescription = 'Where risk and the assessment process stand, then every report. Read-only, from recorded history in your authorised scope.';

const riskExposure: RiskExposureReport = {
  key: 'risk-exposure',
  today: '2026-09-24',
  byResidualRating: { Critical: 2, High: 3, Moderate: 1, Low: 1, notRated: 1, total: 8 },
  byInherentRating: { Critical: 1, High: 3, Moderate: 1, Low: 1, notRated: 2, total: 8 },
  acceptedByResidualRating: { Critical: 0, High: 1, Moderate: 1, Low: 0, notRated: 0, total: 2 },
  residualByTreatmentStatus: {
    Critical: { notStarted: 1, inProgress: 1, overdue: 0, complete: 0, notProvided: 0, total: 2 },
    High: { notStarted: 1, inProgress: 1, overdue: 0, complete: 0, notProvided: 1, total: 3 },
    Moderate: { notStarted: 0, inProgress: 0, overdue: 0, complete: 1, notProvided: 0, total: 1 },
    Low: { notStarted: 0, inProgress: 0, overdue: 1, complete: 0, notProvided: 0, total: 1 },
    notRated: { notStarted: 1, inProgress: 0, overdue: 0, complete: 0, notProvided: 0, total: 1 },
  },
  exposedSystems: {
    rows: [{ documentId: 'system-1', name: 'Alpha system', critical: 2, high: 2, total: 4 }],
    total: 1,
    truncated: false,
    risksWithoutSystem: 1,
  },
  underAssessment: { byResidualRating: { Critical: 1, High: 0, Moderate: 0, Low: 0, notRated: 1, total: 2 } },
  residualRatingByAssessmentType: zeroResidualRatingByAssessmentType(),
  heatMap: riskHeatMapFixture(),
  ...riskExposureAdditionsFixture(),
};

const assessmentThroughput: AssessmentThroughputReport = {
  key: 'assessment-throughput',
  today: '2026-09-24',
  period: 6,
  periodStart: '2026-04-01',
  released: {
    months: [
      { monthStart: '2026-04-01', count: 0, partial: false },
      { monthStart: '2026-05-01', count: 0, partial: false },
      { monthStart: '2026-06-01', count: 0, partial: false },
      { monthStart: '2026-07-01', count: 1, partial: false },
      { monthStart: '2026-08-01', count: 0, partial: false },
      { monthStart: '2026-09-01', count: 2, partial: true },
    ],
    total: 3,
  },
  p90DaysToRelease: { value: null, submissionFallbackCount: 0 },
  medianDaysToRelease: { value: 20, sampleSize: 2, truncated: false },
  requestsByStatus: { submitted: 1, questionnaireInProgress: 2, riskAssessmentDrafted: 1, underReview: 3, approved: 5, closed: 1, total: 13 },
  releasedByAssessmentType: zeroReleasedByAssessmentType(),
};

type RouteSearchParams = Record<string, string | string[] | undefined>;

/** A params promise that records when the page first reads the report key. */
function trackedParams(reportKey: string): Promise<{ reportKey: string }> {
  return {
    then(resolveParams: (value: { reportKey: string }) => unknown, reject?: (reason: unknown) => unknown) {
      calls.push('params');
      return Promise.resolve({ reportKey }).then(resolveParams, reject);
    },
  } as Promise<{ reportKey: string }>;
}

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

async function renderReportPage(reportKey: string, searchParams: RouteSearchParams = {}) {
  return render(await resolveServerTree(await ReportPage({ params: trackedParams(reportKey), searchParams: Promise.resolve(searchParams) })));
}

/* The served definitions, deliberately not in the copy map's order: the index follows the server. */
const definitions: ReportDefinition[] = [
  {
    key: 'control-effectiveness',
    title: 'Control effectiveness',
    description: 'Mitigation controls on open Risks by implementation status and effectiveness rating. Released Risks only.',
  },
  {
    key: 'risk-exposure',
    title: 'Risk exposure',
    description: 'Released Risks by rating and treatment status, the most exposed Information Systems, and the Risks still under assessment.',
  },
  {
    key: 'assessment-throughput',
    title: 'Assessment throughput',
    description: 'Assessment Requests by lifecycle state, Risk Assessments released each month, and time from submission to release.',
  },
  {
    key: 'treatment-performance',
    title: 'Treatment performance',
    description: 'Risk treatments by due state and treatment status, and the most overdue treatments. Includes Risks under assessment.',
  },
  // Phase 21 (21-11, 21-08, 21-14; ruling 15): the three new reports follow the existing four in the served order.
  {
    key: 'risk-trend',
    title: 'Risk trend',
    description: 'Released open Risks by residual rating at the end of each month, with the Risks behind each point.',
  },
  {
    key: 'cycle-times',
    title: 'Cycle times',
    description: 'How long requests spend in each stage, the slowest items, rounds and queue ageing.',
  },
  {
    key: 'ai-assistance',
    title: 'AI assistance',
    description: 'AI runs by outcome, failed runs, and how analysts used what the AI proposed.',
  },
];

/* Phase 21 (21-17): the leadership view's four reads, by key; a report page reads the risk exposure unless a test says otherwise. */
const riskTrend = riskTrendReportFixture(12) as RiskTrendReport;
const cycleTimes = cycleTimesReportFixture(12) as CycleTimesReport;
const aiAssistance = aiAssistanceReportFixture(12) as AiAssistanceReport;
const reportsByKey: Readonly<Record<string, unknown>> = { 'risk-trend': riskTrend, 'risk-exposure': riskExposure, 'cycle-times': cycleTimes, 'ai-assistance': aiAssistance };
const leadershipKeys = ['risk-trend', 'risk-exposure', 'cycle-times', 'ai-assistance'];

/* P21-E10 (D-26): the alert summary the control-effectiveness page reads for Rated Ineffective, counted over both stages. */
const controlEffectiveness = {
  key: 'control-effectiveness',
  today: '2026-09-24',
  implementationStatus: { existing: 1, planned: 0, implemented: 2, retired: 0, notProvided: 1, total: 4 },
  effectivenessRating: { effective: 1, partiallyEffective: 1, ineffective: 1, notAssessed: 0, notProvided: 1, total: 4 },
  underAssessment: { implementationStatus: { existing: 0, planned: 1, implemented: 0, retired: 0, notProvided: 0, total: 1 } },
};
const alertSummary = {
  byKind: {
    'risk-treatment-overdue': 0,
    'risk-treatment-due-soon': 0,
    'request-overdue': 0,
    'request-due-soon': 0,
    'control-implementation-overdue': 0,
    'assessment-review-due': 0,
    'critical-residual-risk-untreated': 0,
    'ineffective-control': 2,
  },
  byUrgency: { overdue: 0, 'due-soon': 0, attention: 2 },
  total: 2,
  today: '2026-09-24',
  dueSoonWindowDays: 14,
};

function signInAsRequestor() {
  mocks.current.mockResolvedValue({ displayName: 'Jane Doe' });
  mocks.granted.mockResolvedValue(new Set(['assessment-request:read', 'assessment-request:create']));
}

beforeEach(() => {
  calls.length = 0;
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.current.mockResolvedValue({ displayName: 'Bob Doe' });
  mocks.granted.mockResolvedValue(new Set(['assessment:review', 'risk:manage']));
  mocks.can.mockImplementation((capability: string, granted: ReadonlySet<string>) => {
    calls.push(`capability:${capability}`);
    return granted.has(capability);
  });
  mocks.listReportDefinitions.mockImplementation(async () => {
    calls.push('report-definitions');
    return { data: definitions, error: null };
  });
  mocks.getReport.mockImplementation(async (key: string) => {
    calls.push('report');
    return { data: reportsByKey[key] ?? riskExposure, error: null };
  });
  mocks.getAlertSummary.mockImplementation(async () => {
    calls.push('alert-summary');
    return { data: alertSummary, error: null };
  });
  mocks.notFound.mockImplementation(() => {
    calls.push('not-found');
    throw new Error('NEXT_NOT_FOUND');
  });
  mocks.resolveE2eUiState.mockImplementation(() => {
    calls.push('fixture');
    return undefined;
  });
});

describe('Report index route content', () => {
  it('refuses a Requestor at the assessment:review gate before any report read', async () => {
    signInAsRequestor();

    render(await ReportIndexContent({ searchParams: Promise.resolve({ __e2eState: 'populated' }) }));

    expect(calls).toEqual(['capability:assessment:review']);
    expect(mocks.listReportDefinitions).not.toHaveBeenCalled();
    expect(mocks.getReport).not.toHaveBeenCalled();
    expect(mocks.resolveE2eUiState).not.toHaveBeenCalled();
    expect(screen.queryByRole('heading', { name: 'Leadership view' })).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to reports');
    expect(screen.getByRole('link', { name: 'Go to Home' })).toHaveAttribute('href', '/app');
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(document.querySelector('a[href^="/app/reports/"]')).toBeNull();
    expect(document.querySelector('[data-ui-state]')).toBeNull();
  });

  it('refuses a viewer with no session the same way', async () => {
    mocks.current.mockResolvedValue(null);

    render(await ReportIndexContent({ searchParams: Promise.resolve({}) }));

    expect(mocks.listReportDefinitions).not.toHaveBeenCalled();
    expect(mocks.getReport).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to reports');
  });

  it('renders the permission state when Strapi refuses the read', async () => {
    mocks.listReportDefinitions.mockResolvedValue({ data: null, error: { status: 403, message: 'Forbidden' } });

    render(await ReportIndexContent({ searchParams: Promise.resolve({ __e2eState: 'populated' }) }));

    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to reports');
    expect(document.querySelector('a[href^="/app/reports/"]')).toBeNull();
    expect(mocks.resolveE2eUiState).not.toHaveBeenCalled();
    expect(mocks.getReport).not.toHaveBeenCalled();
    expect(document.querySelector('[data-ui-state]')).toBeNull();
  });

  it('renders the page error with Try again only when every read fails (21-UI-SPEC UI Considerations: error)', async () => {
    const user = userEvent.setup();
    mocks.listReportDefinitions.mockResolvedValue({ data: null, error: { status: 500, message: 'The CSRM service is unavailable. Please try again later.' } });
    mocks.getReport.mockResolvedValue({ data: null, error: { status: 500, message: 'The CSRM service is unavailable. Please try again later.' } });

    render(await ReportIndexContent({ searchParams: Promise.resolve({}) }));

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('We couldn’t load reports');
    expect(alert).toHaveTextContent('Please try again. If the problem continues, contact your administrator.');
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(document.querySelector('a[href^="/app/reports/"]')).toBeNull();
    expect(mocks.resolveE2eUiState).not.toHaveBeenCalled();
  });

  it('keeps a failed catalogue to itself while the leadership view renders from its reads', async () => {
    mocks.listReportDefinitions.mockResolvedValue({ data: null, error: { status: 500, message: 'The CSRM service is unavailable. Please try again later.' } });

    render(await ReportIndexContent({ searchParams: Promise.resolve({ __e2eState: 'populated' }) }));

    // Without the served list every leadership report is read, and Strapi authorises each read.
    expect(mocks.getReport.mock.calls.map(([key]) => key).sort()).toEqual([...leadershipKeys].sort());
    expect(screen.getByRole('region', { name: 'Leadership view' })).toBeInTheDocument();
    const catalogue = screen.getByRole('region', { name: 'All reports' });
    expect(within(catalogue).getByRole('alert')).toHaveTextContent('We couldn’t load reports');
    expect(within(catalogue).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    // The fixture resolves only after a successful catalogue read.
    expect(mocks.resolveE2eUiState).not.toHaveBeenCalled();
  });

  it('leads the index with the recorded-history as-at line and the leadership view, then All reports (D-19; UI-D19)', async () => {
    render(await ReportIndexContent({ searchParams: Promise.resolve({}) }));

    expect(calls.slice(0, 3)).toEqual(['capability:assessment:review', 'report-definitions', 'fixture']);
    expect(calls.slice(3)).toEqual(['report', 'report', 'report', 'report']);
    expect(mocks.getReport).toHaveBeenCalledWith('risk-trend', { period: 12 });
    expect(mocks.getReport).toHaveBeenCalledWith('risk-exposure');
    expect(mocks.getReport).toHaveBeenCalledWith('cycle-times', { period: 12 });
    expect(mocks.getReport).toHaveBeenCalledWith('ai-assistance', { period: 12 });

    // 21-UI-SPEC pilot amendment item 11: the index's own as-at line; a report page keeps `Computed from current records`.
    const asAt = screen.getByText((_, element) => element?.tagName === 'P' && element.textContent === 'Computed from recorded history as at 4 Dec 2026.');
    expect(asAt.querySelector('time')).toHaveAttribute('dateTime', '2026-12-04');
    const headings = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
    expect(headings).toEqual(['Leadership view', 'All reports']);
    const leadership = screen.getByRole('region', { name: 'Leadership view' });
    const catalogue = screen.getByRole('region', { name: 'All reports' });
    expect(asAt.compareDocumentPosition(leadership) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(leadership.compareDocumentPosition(catalogue) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect([...leadership.querySelectorAll('[data-slot="leadership-summary"] > h3, [data-slot="leadership-section"] > h3')].map((heading) => heading.textContent)).toEqual([
      'Summary', 'Open released risks by residual rating', 'Risk matrix', 'Time to release and stage times', 'Accepted risks and exceptions', 'AI assistance',
    ]);
    expect(within(catalogue).getByRole('list', { name: 'Reports' })).toBeInTheDocument();
    expect(screen.queryByText(/Computed from current records/)).not.toBeInTheDocument();
  });

  it('reads only the leadership reports the server serves the viewer', async () => {
    mocks.listReportDefinitions.mockResolvedValue({ data: definitions.filter((definition) => definition.key !== 'ai-assistance'), error: null });

    render(await ReportIndexContent({ searchParams: Promise.resolve({}) }));

    expect(mocks.getReport.mock.calls.map(([key]) => key).sort()).toEqual(['cycle-times', 'risk-exposure', 'risk-trend']);
    expect(screen.queryByRole('region', { name: 'AI assistance' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Risk matrix' })).toBeInTheDocument();
  });

  it('says there are no reports, without an action, when the server lists none', async () => {
    mocks.listReportDefinitions.mockResolvedValue({ data: [], error: null });

    render(await ReportIndexContent({ searchParams: Promise.resolve({}) }));

    expect(screen.getByRole('heading', { name: 'No reports' })).toBeInTheDocument();
    expect(screen.getByText('Reports available to your role appear here.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    // No report is served, so the leadership view reads nothing and is absent.
    expect(mocks.getReport).not.toHaveBeenCalled();
    expect(screen.queryByRole('heading', { name: 'Leadership view' })).not.toBeInTheDocument();
  });

  it('renders one card per served definition under All reports, in server order, each opened by its titled link', async () => {
    render(await ReportIndexContent({ searchParams: Promise.resolve({}) }));

    const catalogue = screen.getByRole('region', { name: 'All reports' });
    expect(within(catalogue).getByRole('heading', { level: 2, name: 'All reports' })).toBeInTheDocument();
    const list = within(catalogue).getByRole('list', { name: 'Reports' });
    const cards = within(list).getAllByRole('listitem');
    expect(cards).toHaveLength(7);

    cards.forEach((card, index) => {
      const definition = definitions[index];
      const heading = within(card).getByRole('heading', { level: 3 });
      const link = within(heading).getByRole('link', { name: definition.title });
      expect(link).toHaveAttribute('href', `/app/reports/${definition.key}`);
      expect(within(card).getByText(definition.description)).toBeInTheDocument();
      // The stretched title link is the card's one tab stop; the description is not part of its name.
      expect(within(card).getAllByRole('link')).toEqual([link]);
      expect(within(card).queryByRole('button')).not.toBeInTheDocument();
    });
    expect(within(list).getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual([
      'Control effectiveness',
      'Risk exposure',
      'Assessment throughput',
      'Treatment performance',
      'Risk trend',
      'Cycle times',
      'AI assistance',
    ]);
    // Exactly one link on the page is named each report's title: its card (21-10's records route resolves through it).
    for (const definition of definitions) expect(screen.getAllByRole('link', { name: definition.title })).toHaveLength(1);
  });

  it('draws each card in the widget frame with the block-link cue, the link-card hover and a card focus ring', async () => {
    render(await ReportIndexContent({ searchParams: Promise.resolve({}) }));

    const card = within(screen.getByRole('list', { name: 'Reports' })).getAllByRole('listitem')[0].querySelector<HTMLElement>('[data-slot="report-card"]');
    expect(card).not.toBeNull();
    expect(card).toHaveClass('relative', 'rounded-lg', 'border', 'border-border', 'bg-surface', 'p-5');
    expect(card).toHaveClass('hover:border-line-ink-20', 'motion-safe:hover:-translate-y-px', 'duration-(--duration-fast)', 'ease-out-expo');
    expect(card).toHaveClass('has-focus-visible:outline-2', 'has-focus-visible:outline-offset-2', 'has-focus-visible:outline-ring');
    const heading = within(card!).getByRole('heading', { level: 3 });
    expect(heading).toHaveClass('text-heading-sm');
    // The link's box stretches over the whole card, and the chevron is the at-rest cue (X-13).
    expect(within(heading).getByRole('link')).toHaveClass('after:absolute', 'after:inset-0');
    expect(card!.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(within(card!).getByText(definitions[0].description)).toHaveClass('text-sm', 'text-foreground-secondary');
  });

  it('resolves the guarded E2E fixture only after a successful read', async () => {
    mocks.resolveE2eUiState.mockImplementation(() => {
      calls.push('fixture');
      return 'empty';
    });

    render(await ReportIndexContent({ searchParams: Promise.resolve({ __e2eState: 'empty' }) }));

    expect(calls).toEqual(['capability:assessment:review', 'report-definitions', 'fixture']);
    expect(document.querySelector('[data-ui-state="empty"]')).not.toBeNull();
    // A fixture renders safe empty data, never the definitions the read returned.
    expect(document.querySelector('a[href^="/app/reports/"]')).toBeNull();
    expect(screen.getByRole('heading', { name: 'No reports' })).toBeInTheDocument();
  });

  it('wraps the populated index in its guarded boundary for the populated fixture', async () => {
    mocks.resolveE2eUiState.mockReturnValue('populated');

    render(await ReportIndexContent({ searchParams: Promise.resolve({ __e2eState: 'populated' }) }));

    const boundary = document.querySelector<HTMLElement>('[data-ui-state="populated"]');
    expect(boundary).not.toBeNull();
    expect(within(within(boundary!).getByRole('list', { name: 'Reports' })).getAllByRole('link')).toHaveLength(7);
    expect(within(boundary!).getByRole('region', { name: 'Leadership view' })).toBeInTheDocument();
  });

  it.each(['loading', 'error', 'permission'] as const)('renders the %s fixture inside its guarded boundary without report links', async (state) => {
    mocks.resolveE2eUiState.mockReturnValue(state);

    render(await ReportIndexContent({ searchParams: Promise.resolve({ __e2eState: state }) }));

    const boundary = document.querySelector<HTMLElement>(`[data-ui-state="${state}"]`);
    expect(boundary).not.toBeNull();
    expect(document.querySelector('a[href^="/app/reports/"]')).toBeNull();
    if (state === 'loading') {
      expect(within(boundary!).getAllByRole('status')).toHaveLength(1);
      expect(within(boundary!).getByRole('status', { name: 'Loading reports' })).toBeInTheDocument();
      expect(boundary!.querySelector('[data-slot="leadership-trend-skeleton"]')).not.toBeNull();
    }
    if (state === 'error') {
      expect(within(boundary!).getByRole('alert')).toHaveTextContent('We couldn’t load reports');
      expect(within(boundary!).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    }
    if (state === 'permission') expect(within(boundary!).getByRole('alert')).toHaveTextContent('You don’t have access to reports');
  });
});

describe('Report index route files', () => {
  const route = (file: string) => readFileSync(resolve(process.cwd(), `app/(app)/app/reports/(report-index)/${file}`), 'utf8');

  it('keeps the page a synchronous, server-owned shell that gates before it reads', () => {
    const page = route('page.tsx');
    expect(metadata).toEqual({ title: 'Reports | IdamBox CSRM' });
    expect(page).toContain("can('assessment:review'");
    expect(page).toContain('listReportDefinitions');
    expect(page).toContain('<Suspense');
    expect(page).not.toContain("'use client'");
    expect(page).not.toMatch(/export default async function/);
    expect(page.indexOf("can('assessment:review'")).toBeLessThan(page.indexOf('listReportDefinitions('));
    expect(page.indexOf('listReportDefinitions(')).toBeLessThan(page.indexOf('resolveE2eUiState('));
    expect(ReportsPage.constructor.name).not.toBe('AsyncFunction');
  });

  it('gives the index its own loading and error boundaries under the real header', async () => {
    const user = userEvent.setup();
    const retry = vi.fn();

    const loading = render(<ReportsLoading />);
    expect(screen.getByRole('heading', { level: 1, name: 'Reports' })).toBeInTheDocument();
    expect(screen.getByText(reportsDescription)).toBeInTheDocument();
    expect(screen.getAllByRole('status')).toHaveLength(1);
    const status = screen.getByRole('status', { name: 'Loading reports' });
    expect(within(status).getByText('Loading reports')).toHaveClass('sr-only');
    // 21-UI-SPEC §12: tile, trend, matrix and table skeletons, then the catalogue's cards.
    expect(status.querySelectorAll('[data-slot="kpi-tile-skeleton"]').length).toBeGreaterThanOrEqual(4);
    expect(status.querySelector('[data-slot="leadership-trend-skeleton"]')).not.toBeNull();
    expect(status.querySelectorAll('[data-slot="leadership-matrix-skeleton"]')).toHaveLength(2);
    expect(status.querySelector('[data-slot="leadership-table-skeleton"]')).not.toBeNull();
    expect(status.querySelectorAll('[data-slot="report-card-skeleton"]').length).toBeGreaterThanOrEqual(4);
    const loadingSource = route('loading.tsx');
    expect(loadingSource).toContain('leadership-view-skeleton');
    expect(loadingSource).not.toMatch(/reports\/leadership-view'/);
    // Never the Requestor dashboard's skeleton.
    expect(screen.queryByRole('heading', { name: 'Dashboard' })).not.toBeInTheDocument();
    loading.unmount();

    render(<ReportsError error={new Error('boom')} retry={retry} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Reports' })).toBeInTheDocument();
    expect(screen.getByText(reportsDescription)).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t load reports');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);

    const error = route('error.tsx');
    expect(error).toContain("'use client'");
    expect(error).toMatch(/retry=\{retry\}/);
  });

  it('keeps the index boundaries inside the index route group, so no report detail inherits them', () => {
    expect(existsSync(resolve(process.cwd(), 'app/(app)/app/reports/(report-index)/loading.tsx'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'app/(app)/app/reports/(report-index)/error.tsx'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'app/(app)/app/reports/loading.tsx'))).toBe(false);
    expect(existsSync(resolve(process.cwd(), 'app/(app)/app/reports/error.tsx'))).toBe(false);
  });
});

describe('Report detail metadata', () => {
  it.each([
    ['a Requestor', 'risk-exposure', 'Reports | IdamBox CSRM'],
    ['a Requestor', 'not-a-report', 'Reports | IdamBox CSRM'],
    ['an analyst', 'risk-exposure', 'Risk Exposure Report | IdamBox CSRM'],
    ['an analyst', 'not-a-report', 'Reports | IdamBox CSRM'],
  ] as const)('titles the document for %s on %s', async (actor, reportKey, title) => {
    if (actor === 'a Requestor') signInAsRequestor();

    expect(await generateMetadata({ params: trackedParams(reportKey) })).toEqual({ title });
    // The capability is resolved first; a refused viewer's key is never even read.
    expect(calls).toEqual(actor === 'a Requestor' ? ['capability:assessment:review'] : ['capability:assessment:review', 'params']);
    expect(mocks.notFound).not.toHaveBeenCalled();
    expect(mocks.getReport).not.toHaveBeenCalled();
  });
});

describe('Report detail route', () => {
  it.each(['risk-exposure', 'not-a-report'])('refuses a Requestor on %s with the Reports header, before any key check or read', async (reportKey) => {
    signInAsRequestor();

    await renderReportPage(reportKey, { __e2eState: 'populated' });

    expect(calls).toEqual(['capability:assessment:review']);
    expect(mocks.getReport).not.toHaveBeenCalled();
    expect(mocks.notFound).not.toHaveBeenCalled();
    expect(mocks.resolveE2eUiState).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { level: 1, name: 'Reports' })).toBeInTheDocument();
    expect(screen.getByText(reportsDescription)).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to reports');
    // Nothing on the page tells a real report from an invented one.
    expect(screen.queryByRole('navigation', { name: 'breadcrumb' })).not.toBeInTheDocument();
    expect(screen.queryByText('Risk exposure')).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('calls notFound for an analyst with an unknown key, before any read', async () => {
    await expect(ReportPage({ params: trackedParams('not-a-report'), searchParams: Promise.resolve({}) })).rejects.toThrow('NEXT_NOT_FOUND');

    expect(calls).toEqual(['capability:assessment:review', 'params', 'not-found']);
    expect(mocks.getReport).not.toHaveBeenCalled();
  });

  it('renders an analyst the breadcrumb, the report header, the as-at line, the Summary tiles and the sections', async () => {
    await renderReportPage('risk-exposure');

    expect(mocks.getReport).toHaveBeenCalledTimes(1);
    expect(mocks.getReport).toHaveBeenCalledWith('risk-exposure', {});
    const breadcrumb = screen.getByRole('navigation', { name: 'breadcrumb' });
    expect(within(breadcrumb).getByRole('link', { name: 'Reports' })).toHaveAttribute('href', '/app/reports');
    expect(within(breadcrumb).getByText('Risk exposure')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('heading', { level: 1, name: 'Risk exposure' })).toBeInTheDocument();
    expect(screen.getByText('Released Risks by rating and treatment status, the most exposed Information Systems, and the Risks still under assessment.')).toBeInTheDocument();
    const asAt = screen.getByText((_, element) => element?.tagName === 'P' && element.textContent === 'Computed from current records as at 24 Sept 2026.');
    expect(asAt.querySelector('time')).toHaveAttribute('dateTime', '2026-09-24');
    expect(within(screen.getByRole('region', { name: 'Summary' })).getAllByRole('listitem')).toHaveLength(5);
    expect(screen.getByRole('region', { name: 'Inherent and residual rating' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Residual rating by treatment status' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Most exposed Information Systems' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Under assessment' })).toBeInTheDocument();
  });

  /*
   * P21-E10 (D-26; 21-16 decision 16 reversed): Rated Ineffective opens the ineffective-control alerts, which span both
   * stages, so its figure is that list's own count, read from the alert summary beside the report; the released-only
   * table keeps its own Ineffective row.
   */
  it('shows the ineffective-control alerts’ own count on Rated Ineffective, read beside the control-effectiveness report', async () => {
    mocks.getReport.mockResolvedValue({ data: controlEffectiveness, error: null });

    await renderReportPage('control-effectiveness');

    expect(mocks.getReport).toHaveBeenCalledWith('control-effectiveness', {});
    expect(mocks.getAlertSummary).toHaveBeenCalledTimes(1);
    const summary = screen.getByRole('region', { name: 'Summary' });
    expect(within(summary).getByRole('link', { name: 'Rated Ineffective 2 Includes Risks under assessment' })).toHaveAttribute('href', '/app/alerts?kind=ineffective-control');
  });

  it('shows Rated Ineffective as Not available when the alert summary fails, and the rest of the report still renders', async () => {
    mocks.getReport.mockResolvedValue({ data: controlEffectiveness, error: null });
    mocks.getAlertSummary.mockResolvedValue({ data: null, error: { status: 500 } });

    await renderReportPage('control-effectiveness');

    const summary = screen.getByRole('region', { name: 'Summary' });
    expect(within(summary).queryByRole('link', { name: /^Rated Ineffective/ })).not.toBeInTheDocument();
    expect(within(summary).getAllByRole('listitem')[1]).toHaveTextContent('Rated IneffectiveNot availableIncludes Risks under assessment');
    expect(screen.getByRole('region', { name: 'Effectiveness rating' })).toBeInTheDocument();
  });

  it('reads no alert summary for any other report', async () => {
    await renderReportPage('risk-exposure');

    expect(mocks.getAlertSummary).not.toHaveBeenCalled();
  });

  it('reads the throughput period from the URL for both the header control and the read', async () => {
    mocks.getReport.mockResolvedValue({ data: { ...assessmentThroughput, period: 12 }, error: null });

    await renderReportPage('assessment-throughput', { period: '12' });

    expect(mocks.getReport).toHaveBeenCalledTimes(1);
    expect(mocks.getReport).toHaveBeenCalledWith('assessment-throughput', { period: 12 });
    expect(screen.getByRole('heading', { level: 1, name: 'Assessment throughput' })).toBeInTheDocument();
    const period = screen.getByRole('radiogroup', { name: 'Period' });
    expect(within(period).getByRole('radio', { name: '12 months' })).toBeChecked();
    expect(screen.getByRole('region', { name: 'Released per month' })).toBeInTheDocument();
  });

  it.each([[{}], [{ period: '3' }], [{ period: 'twelve' }]] as const)('reads %j as the default six months', async (searchParams) => {
    mocks.getReport.mockResolvedValue({ data: assessmentThroughput, error: null });

    await renderReportPage('assessment-throughput', searchParams);

    expect(mocks.getReport).toHaveBeenCalledWith('assessment-throughput', { period: 6 });
    expect(within(screen.getByRole('radiogroup', { name: 'Period' })).getByRole('radio', { name: '6 months' })).toBeChecked();
  });

  it('offers no period control, and sends no period, for any other report', async () => {
    await renderReportPage('risk-exposure', { period: '12' });

    expect(mocks.getReport).toHaveBeenCalledWith('risk-exposure', {});
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
  });

  it('caps the report page at the reading width', async () => {
    const { container } = await renderReportPage('risk-exposure');

    expect(container.querySelector('[data-slot="report-page"]')).toHaveClass('max-w-container-max');
  });

  it('renders the permission state when Strapi refuses the read', async () => {
    mocks.getReport.mockResolvedValue({ data: null, error: { status: 403, message: 'Forbidden' } });

    render(await ReportDetailContent({ reportKey: 'risk-exposure', searchParams: Promise.resolve({ __e2eState: 'populated' }) }));

    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to reports');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(mocks.resolveE2eUiState).not.toHaveBeenCalled();
    expect(document.querySelector('[data-ui-state]')).toBeNull();
  });

  it('renders the error state with Try again for any other failure', async () => {
    const user = userEvent.setup();
    mocks.getReport.mockResolvedValue({ data: null, error: { status: 500, message: 'The CSRM service is unavailable. Please try again later.' } });

    render(await ReportDetailContent({ reportKey: 'risk-exposure', searchParams: Promise.resolve({}) }));

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('We couldn’t load this report');
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(mocks.resolveE2eUiState).not.toHaveBeenCalled();
  });

  it('resolves the guarded E2E fixture only after a successful read, and empties the report safely', async () => {
    mocks.resolveE2eUiState.mockImplementation(() => {
      calls.push('fixture');
      return 'empty';
    });

    render(await ReportDetailContent({ reportKey: 'risk-exposure', searchParams: Promise.resolve({ __e2eState: 'empty' }) }));

    expect(calls).toEqual(['report', 'fixture']);
    const boundary = document.querySelector<HTMLElement>('[data-ui-state="empty"]');
    expect(boundary).not.toBeNull();
    expect(within(boundary!).getAllByRole('heading', { name: 'No released open Risks' })).toHaveLength(8); // Phase 20 (20-20): with Residual rating by assessment type; Phase 21 (21-16): and the Risk matrix, the Information Assets, the Risk Types and the reviews.
    expect(within(boundary!).getByRole('heading', { name: 'No Risks under assessment' })).toBeInTheDocument();
    expect(within(boundary!).queryByRole('table')).not.toBeInTheDocument();
    expect(within(boundary!).getByRole('link', { name: 'Released open Risks 0 Released Risks only' })).toHaveAttribute('href', '/app/risks?state=open&stage=released');
    expect(within(boundary!).getByRole('link', { name: 'Under assessment 0 Not yet released' })).toHaveAttribute('href', '/app/risks?state=open&stage=under-assessment');
  });

  it.each(['loading', 'error', 'permission'] as const)('renders the %s fixture inside its guarded boundary without figures', async (state) => {
    mocks.resolveE2eUiState.mockReturnValue(state);

    render(await ReportDetailContent({ reportKey: 'risk-exposure', searchParams: Promise.resolve({ __e2eState: state }) }));

    const boundary = document.querySelector<HTMLElement>(`[data-ui-state="${state}"]`);
    expect(boundary).not.toBeNull();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Summary' })).not.toBeInTheDocument();
    if (state === 'loading') expect(within(boundary!).getByRole('status', { name: 'Loading report' })).toBeInTheDocument();
    if (state === 'error') {
      expect(within(boundary!).getByRole('alert')).toHaveTextContent('We couldn’t load this report');
      expect(within(boundary!).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    }
    if (state === 'permission') expect(within(boundary!).getByRole('alert')).toHaveTextContent('You don’t have access to reports');
  });
});

describe('Report detail route files', () => {
  const route = (file: string) => readFileSync(resolve(process.cwd(), `app/(app)/app/reports/[reportKey]/${file}`), 'utf8');

  it('ships its own page, loading, error and not-found files', () => {
    for (const file of ['page.tsx', 'loading.tsx', 'error.tsx', 'not-found.tsx']) {
      expect(existsSync(resolve(process.cwd(), `app/(app)/app/reports/[reportKey]/${file}`)), file).toBe(true);
    }
  });

  it('resolves the capability before it validates the key, in the page and in its metadata', () => {
    const page = route('page.tsx');
    expect(page).toContain('export async function generateMetadata');
    // Phase 21 (21-10; F-B23): the check lives in report-access.ts, which the records page reads too.
    expect(readFileSync(resolve(process.cwd(), 'src/features/reports/report-access.ts'), 'utf8')).toContain("can('assessment:review'");
    expect(page).toContain('canReadReports()');
    expect(page.indexOf('canReadReports()')).toBeLessThan(page.indexOf('isReportKey('));
    expect(page).toContain('getReport(');
    expect(page).not.toContain("'use client'");
  });

  it('shows the Reports root and skeletons while any report loads, never the Requestor dashboard', () => {
    render(<ReportLoading />);

    expect(within(screen.getByRole('navigation', { name: 'breadcrumb' })).getByRole('link', { name: 'Reports' })).toHaveAttribute('href', '/app/reports');
    const status = screen.getByRole('status', { name: 'Loading report' });
    expect(within(status).getByText('Loading report')).toHaveClass('sr-only');
    expect(status.querySelectorAll('[data-slot="kpi-tile-skeleton"]').length).toBeGreaterThan(0);
    expect(status.querySelectorAll('[data-slot="report-section-skeleton"]').length).toBeGreaterThan(0);
    expect(screen.queryByRole('heading', { name: 'Dashboard' })).not.toBeInTheDocument();
  });

  it('recovers from a failed report under the Reports header with Try again', async () => {
    const user = userEvent.setup();
    const retry = vi.fn();

    render(<ReportError error={new Error('boom')} retry={retry} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Reports' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t load this report');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
    const error = route('error.tsx');
    expect(error).toContain("'use client'");
    expect(error).toMatch(/retry=\{retry\}/);
  });

  it('says a report was not found and offers the Reports list', () => {
    render(<ReportNotFound />);

    expect(screen.getByRole('heading', { level: 1, name: 'Report not found' })).toBeInTheDocument();
    expect(screen.getByText('Choose a report from the Reports list.')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'View reports' });
    expect(link).toHaveAttribute('href', '/app/reports');
    expect(link).toHaveClass('border', 'border-border', 'bg-surface', 'rounded-full');
  });
});

/*
 * Phase 19 export placement (the pilot's ruling of 2026-10-16; D-16, D-20, D-22, UI-D5): the report's header carries
 * Export last in its action only when the session holds reports:export and the report read returned data. The header
 * renders inside the Suspense-wrapped content, so no second read is made, and the static fallback header carries the
 * throughput period control alone.
 */
describe('the report header’s Export (19-11)', () => {
  const holding = (...capabilities: string[]) => {
    mocks.granted.mockResolvedValue(new Set(capabilities));
  };
  const lastAction = (heading: string) => {
    const header = screen.getByRole('heading', { level: 1, name: heading }).closest('.page-header');
    const buttons = within(header as HTMLElement).getAllByRole('button');
    return buttons.at(-1);
  };

  it('shows Export Risk exposure last in the header with the report’s tables, its as-at scope and one read', async () => {
    holding('assessment:review', 'reports:export');
    render(await resolveServerTree(await ReportDetailContent({ reportKey: 'risk-exposure', searchParams: Promise.resolve({}) })));

    expect(lastAction('Risk exposure')).toHaveAccessibleName('Export Risk exposure');
    expect(mocks.getReport).toHaveBeenCalledTimes(1);
    const props = mocks.exportButton.mock.calls[0]?.[0];
    expect(props).toEqual(expect.objectContaining({
      heading: 'Risk exposure',
      query: {},
      chips: [],
      searchActive: false,
      multiplePages: false,
      total: 9,
      scope: 'The Risk exposure report as at 24 Sept 2026, with its 9 tables.',
      fixedTables: [
        { key: 'ratings', heading: 'Inherent and residual rating' },
        // Phase 21 (21-16; D-19): the matrix after the ratings.
        { key: 'risk-matrix', heading: 'Risk matrix' },
        { key: 'residual-by-treatment-status', heading: 'Residual rating by treatment status' },
        // Phase 20 (20-11; pilot amendment 7): the type table follows the treatment-status table.
        { key: 'residual-rating-by-assessment-type', heading: 'Residual rating by assessment type' },
        { key: 'exposed-systems', heading: 'Most exposed Information Systems' },
        // Phase 21 (21-16; D-19): the assets, Risk Types and review states after the systems.
        { key: 'exposed-information-assets', heading: 'Most exposed Information Assets' },
        { key: 'risk-types', heading: 'Risk Types' },
        { key: 'accepted-risks-and-exceptions', heading: 'Accepted risks and exceptions' },
        { key: 'under-assessment', heading: 'Under assessment' },
      ],
    }));
    expect(props).not.toHaveProperty('visibleColumns');
    // The action is bound to the report's key, so the dialog sends only the format, the query and the CSV table.
    await props.action({ query: {}, format: 'csv', table: 'ratings' });
    expect(mocks.exportReportAction).toHaveBeenCalledWith('risk-exposure', { query: {}, format: 'csv', table: 'ratings' });
  });

  it('keeps the throughput period control first and Export last, and exports the period', async () => {
    holding('assessment:review', 'reports:export');
    mocks.getReport.mockResolvedValue({ data: { ...assessmentThroughput, period: 12 }, error: null });
    render(await resolveServerTree(await ReportDetailContent({ reportKey: 'assessment-throughput', searchParams: Promise.resolve({ period: '12' }) })));

    expect(screen.getByRole('radiogroup', { name: 'Period' })).toBeInTheDocument();
    expect(lastAction('Assessment throughput')).toHaveAccessibleName('Export Assessment throughput');
    expect(mocks.exportButton).toHaveBeenCalledWith(expect.objectContaining({
      query: { period: '12' },
      scope: 'The Assessment throughput report as at 24 Sept 2026, for 12 months, with its 3 tables.',
    }));
  });

  /* Phase 20 review WA-04 and WC-01 (D-22; X-30): the filtered page's Export sends the filters and names them. */
  it('exports a filtered report with its scope filters and their chips (WA-04, WC-01)', async () => {
    holding('assessment:review', 'reports:export');
    mocks.getReport.mockResolvedValue({ data: { ...assessmentThroughput, period: 12 }, error: null });
    render(await resolveServerTree(await ReportDetailContent({
      reportKey: 'assessment-throughput',
      searchParams: Promise.resolve({ period: '12', assessmentType: 'Project', division: 'Retail Banking', businessUnit: 'Cards' }),
    })));

    expect(mocks.exportButton).toHaveBeenCalledWith(expect.objectContaining({
      query: { period: '12', assessmentType: 'Project', division: 'Retail Banking', businessUnit: 'Cards' },
      chips: [
        { label: 'Assessment type', value: 'Project' },
        { label: 'Division', value: 'Retail Banking' },
        { label: 'Business unit', value: 'Cards' },
      ],
    }));
  });

  it('shows the report without Export for a session holding the reports read alone', async () => {
    render(await resolveServerTree(await ReportDetailContent({ reportKey: 'risk-exposure', searchParams: Promise.resolve({}) })));

    expect(screen.getByRole('heading', { level: 1, name: 'Risk exposure' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Summary' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Export Risk exposure' })).not.toBeInTheDocument();
  });

  it.each([
    [403, 'You don’t have access to reports'],
    [500, 'We couldn’t load this report'],
  ])('shows the header without Export when the report read fails with %i', async (status, text) => {
    holding('assessment:review', 'reports:export');
    mocks.getReport.mockResolvedValue({ data: null, error: { status, message: 'x' } });
    render(await resolveServerTree(await ReportDetailContent({ reportKey: 'risk-exposure', searchParams: Promise.resolve({}) })));

    expect(screen.getByRole('heading', { level: 1, name: 'Risk exposure' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(text);
    expect(screen.queryByRole('button', { name: 'Export Risk exposure' })).not.toBeInTheDocument();
  });

  it('shows no Export when an E2E presentation fixture replaces the report', async () => {
    holding('assessment:review', 'reports:export');
    mocks.resolveE2eUiState.mockReturnValue('empty');
    render(await resolveServerTree(await ReportDetailContent({ reportKey: 'risk-exposure', searchParams: Promise.resolve({ __e2eState: 'empty' }) })));

    expect(screen.queryByRole('button', { name: 'Export Risk exposure' })).not.toBeInTheDocument();
  });

  it('keeps Export off the static header the Suspense fallback shows', () => {
    const source = readFileSync(resolve(process.cwd(), 'app/(app)/app/reports/[reportKey]/page.tsx'), 'utf8');
    const page = source.slice(source.indexOf('export default async function ReportPage'));
    const fallback = /fallback=\{([\s\S]*?)\}>\s*<ReportDetailContent/.exec(page)?.[1] ?? '';
    expect(fallback).toContain('<ReportDetailLayout');
    expect(fallback).not.toContain('ExportButton');
    expect(fallback).not.toContain('ReportExport');
    const content = source.slice(source.indexOf('export async function ReportDetailContent'), source.indexOf('export default async function ReportPage'));
    expect(content).toContain("can('reports:export'");
    expect(content).not.toContain("can('assessment:review'");
  });
});

/*
 * Phase 21 (21-17; D-19; X-73; 21-UI-SPEC §3.4 and pilot amendment 6): Print on the index and every report page. It
 * shows only to a viewer who may read reports, after a successful read: never on the permission state, a refused report
 * URL, a loading or error boundary or a presentation fixture. The page prints as a document on the A4 report page, with
 * a print-only closing note; the catalogue, the footers, Print, Export, the period control and chevrons do not print.
 */
describe('Print on the Reports index and each report (21-17)', () => {
  const headerOf = (name: string) => screen.getByRole('heading', { level: 1, name }).closest<HTMLElement>('.page-header')!;
  const noteOf = () => document.querySelector<HTMLElement>('[data-slot="report-print-note"]');
  const notePattern = (asAt: string) => new RegExp(`^Printed from CSRM on \\d{1,2} [A-Z][a-z]{2,4} \\d{4}, \\d{1,2}:\\d{2} [ap]m \\(Australia/Sydney\\)\\. Figures count the records the printing Security Analyst can read, as at ${asAt}\\.$`);

  it('words the note with the instant in the viewer’s zone, naming UTC while the zone is unknown', () => {
    expect(printNoteText('2026-12-04T23:30:00.000Z', 'Australia/Sydney', '2026-12-04')).toBe(
      'Printed from CSRM on 5 Dec 2026, 10:30 am (Australia/Sydney). Figures count the records the printing Security Analyst can read, as at 4 Dec 2026.',
    );
    expect(printNoteText('2026-12-04T23:30:00.000Z', null, '2026-12-04')).toBe(
      'Printed from CSRM on 4 Dec 2026, 11:30 pm (UTC). Figures count the records the printing Security Analyst can read, as at 4 Dec 2026.',
    );
  });

  it('gives an analyst Print in the index header and prints the header, the as-at line and the leadership view as one document', async () => {
    render(await resolveServerTree(await ReportIndexContent({ searchParams: Promise.resolve({}) })));

    const header = headerOf('Reports');
    expect(within(header).getByRole('button', { name: 'Print' })).toBeInTheDocument();
    expect(within(header).getByRole('button', { name: 'Print' }).closest('[data-print="hidden"]')).not.toBeNull();
    const document_ = header.closest<HTMLElement>('[data-report-document]');
    expect(document_).not.toBeNull();
    const leadership = screen.getByRole('region', { name: 'Leadership view' });
    expect(leadership).toHaveAttribute('data-report-document');
    expect(document_!.contains(leadership)).toBe(true);
    expect(leadership).toHaveClass('print:[&_.lucide-chevron-right]:hidden');
    // All reports and the leadership footers do not print.
    expect(screen.getByRole('region', { name: 'All reports' })).toHaveAttribute('data-print', 'hidden');
    for (const footer of within(leadership).getAllByRole('link', { name: /^Open the .+ report$/ })) expect(footer.closest('[data-print="hidden"]')).not.toBeNull();
    // The closing print-only note: last in the document, hidden on screen, the caption size.
    const note = noteOf();
    expect(note).not.toBeNull();
    expect(note!.textContent).toMatch(notePattern('4 Dec 2026'));
    expect(note).toHaveClass('hidden', 'print:block', 'text-xs');
    expect(document_!.lastElementChild).toBe(note);
  });

  it('shows no Print to a viewer refused at the capability check', async () => {
    signInAsRequestor();
    render(await resolveServerTree(await ReportIndexContent({ searchParams: Promise.resolve({}) })));
    expect(within(headerOf('Reports')).queryByRole('button', { name: 'Print' })).not.toBeInTheDocument();
    expect(noteOf()).toBeNull();
  });

  it.each([
    ['Strapi refuses the read', () => mocks.listReportDefinitions.mockResolvedValue({ data: null, error: { status: 403, message: 'Forbidden' } })],
    ['every read fails', () => {
      mocks.listReportDefinitions.mockResolvedValue({ data: null, error: { status: 500, message: 'x' } });
      mocks.getReport.mockResolvedValue({ data: null, error: { status: 500, message: 'x' } });
    }],
    ['the loading fixture renders', () => mocks.resolveE2eUiState.mockReturnValue('loading')],
    ['the error fixture renders', () => mocks.resolveE2eUiState.mockReturnValue('error')],
    ['the permission fixture renders', () => mocks.resolveE2eUiState.mockReturnValue('permission')],
    ['the empty fixture renders', () => mocks.resolveE2eUiState.mockReturnValue('empty')],
  ])('shows the index header without Print when %s', async (_, arrange) => {
    arrange();
    render(await resolveServerTree(await ReportIndexContent({ searchParams: Promise.resolve({}) })));

    expect(within(headerOf('Reports')).queryByRole('button', { name: 'Print' })).not.toBeInTheDocument();
    expect(noteOf()).toBeNull();
  });

  it('keeps Print off the loading boundary and the Suspense fallback, which carry the plain header', () => {
    render(<ReportsLoading />);
    expect(within(headerOf('Reports')).queryByRole('button', { name: 'Print' })).not.toBeInTheDocument();
    const source = readFileSync(resolve(process.cwd(), 'app/(app)/app/reports/(report-index)/page.tsx'), 'utf8');
    const fallback = /fallback=\{([\s\S]*?)\}>\s*<ReportIndexContent/.exec(source)?.[1] ?? '';
    expect(fallback).toContain('<ReportsPageHeader />');
    expect(fallback).not.toContain('PrintButton');
    expect(readFileSync(resolve(process.cwd(), 'app/(app)/app/reports/(report-index)/loading.tsx'), 'utf8')).not.toContain('print-button');
  });

  it('puts Print before Export in a report’s actions, and prints the report as a document with the note', async () => {
    mocks.granted.mockResolvedValue(new Set(['assessment:review', 'reports:export']));
    render(await resolveServerTree(await ReportDetailContent({ reportKey: 'risk-exposure', searchParams: Promise.resolve({}) })));

    const header = headerOf('Risk exposure');
    expect(within(header).getAllByRole('button').map((button) => button.textContent)).toEqual(['Print', 'Export Risk exposure']);
    expect(within(header).getByRole('button', { name: 'Print' }).closest('[data-print="hidden"]')).not.toBeNull();
    const page = document.querySelector<HTMLElement>('[data-slot="report-page"]');
    expect(page).toHaveAttribute('data-report-document');
    expect(page).toHaveClass('print:[&_.lucide-chevron-right]:hidden');
    expect(noteOf()!.textContent).toMatch(notePattern('24 Sept 2026'));
    expect(page!.contains(noteOf())).toBe(true);
  });

  it('keeps the period control first, then Print and Export together, and offers Print without the export grant', async () => {
    mocks.granted.mockResolvedValue(new Set(['assessment:review', 'reports:export']));
    mocks.getReport.mockResolvedValue({ data: { ...assessmentThroughput, period: 12 }, error: null });
    const view = render(await resolveServerTree(await ReportDetailContent({ reportKey: 'assessment-throughput', searchParams: Promise.resolve({ period: '12' }) })));

    const header = headerOf('Assessment throughput');
    const radiogroup = within(header).getByRole('radiogroup', { name: 'Period' });
    const print = within(header).getByRole('button', { name: 'Print' });
    const exportButton = within(header).getByRole('button', { name: 'Export Assessment throughput' });
    expect(radiogroup.compareDocumentPosition(print) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(print.compareDocumentPosition(exportButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(print.parentElement).toBe(exportButton.parentElement);
    view.unmount();

    mocks.granted.mockResolvedValue(new Set(['assessment:review']));
    render(await resolveServerTree(await ReportDetailContent({ reportKey: 'risk-exposure', searchParams: Promise.resolve({}) })));
    expect(within(headerOf('Risk exposure')).getByRole('button', { name: 'Print' })).toBeInTheDocument();
  });

  it.each([403, 500])('shows a report header without Print when the read fails with %i', async (status) => {
    mocks.getReport.mockResolvedValue({ data: null, error: { status, message: 'x' } });
    render(await resolveServerTree(await ReportDetailContent({ reportKey: 'risk-exposure', searchParams: Promise.resolve({}) })));

    expect(within(headerOf('Risk exposure')).queryByRole('button', { name: 'Print' })).not.toBeInTheDocument();
    expect(noteOf()).toBeNull();
  });

  it('shows no Print on a report’s presentation fixture, on a refused URL or on the static fallback', async () => {
    mocks.resolveE2eUiState.mockReturnValue('empty');
    const fixture = render(await resolveServerTree(await ReportDetailContent({ reportKey: 'risk-exposure', searchParams: Promise.resolve({ __e2eState: 'empty' }) })));
    expect(within(headerOf('Risk exposure')).queryByRole('button', { name: 'Print' })).not.toBeInTheDocument();
    fixture.unmount();

    signInAsRequestor();
    await renderReportPage('risk-exposure');
    expect(within(headerOf('Reports')).queryByRole('button', { name: 'Print' })).not.toBeInTheDocument();

    const source = readFileSync(resolve(process.cwd(), 'app/(app)/app/reports/[reportKey]/page.tsx'), 'utf8');
    const page = source.slice(source.indexOf('export default async function ReportPage'));
    const fallback = /fallback=\{([\s\S]*?)\}>\s*<ReportDetailContent/.exec(page)?.[1] ?? '';
    expect(fallback).not.toContain('PrintButton');
    for (const file of ['src/features/reports/report-detail.tsx', 'app/(app)/app/reports/[reportKey]/loading.tsx']) {
      expect(readFileSync(resolve(process.cwd(), file), 'utf8')).not.toContain('print-button');
    }
  });

  it('prints through the existing hooks alone: globals.css carries no new rule', () => {
    const css = readFileSync(resolve(process.cwd(), 'app/globals.css'), 'utf8');
    expect(css).toContain('[data-print="hidden"]');
    expect(css).toContain('[data-report-document]');
    expect(css).not.toMatch(/leadership|report-print-note/);
  });
});
