import '@testing-library/jest-dom/vitest';

import { render, screen, within } from '@testing-library/react';
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { cycleTimesReportFixture, emptyCycleTimesReportFixture } from './test-fixtures';

/*
 * Phase 21 (21-08; D-03, D-08 to D-12, D-26, D-27; 21-UI-SPEC §2.3, §4.2): the Cycle times report page. Strapi computes
 * every figure; the page shows the tiles, the history line and the sections from report-presentation.ts, with every
 * figure opening its records. A viewer who may not read reports sees the Reports permission state.
 */

const mocks = vi.hoisted(() => ({
  can: vi.fn(),
  current: vi.fn(),
  exportReportAction: vi.fn(),
  getReport: vi.fn(),
  granted: vi.fn(),
  notFound: vi.fn(),
  refresh: vi.fn(),
  replace: vi.fn(),
  resolveE2eUiState: vi.fn(),
}));

vi.mock('server-only', () => ({}));
// Phase 21 (21-17; X-73): the report page's print note reads the viewer's zone from the zone cookie.
vi.mock('@/lib/time/viewer-time-zone', () => ({ readViewerTimeZone: async () => 'Australia/Sydney' }));
vi.mock('@/features/requests/request-actions', () => ({ suggestRequestFieldValuesAction: vi.fn(async () => []), loadRequestListsAction: vi.fn(async () => null) }));
vi.mock('next/navigation', () => ({
  notFound: mocks.notFound,
  usePathname: () => '/app/reports/cycle-times',
  useRouter: () => ({ refresh: mocks.refresh, replace: mocks.replace }),
  useSearchParams: () => new URLSearchParams('period=12'),
}));
vi.mock('@/lib/capabilities/capability-adapter', () => ({ can: mocks.can }));
vi.mock('@/lib/auth/development-session-adapter', () => ({
  getSessionAdapter: () => ({ current: mocks.current, capabilitiesFor: () => ({ granted: mocks.granted }) }),
}));
vi.mock('@/features/reports/report-service', () => ({ getReport: mocks.getReport, listReportDefinitions: vi.fn() }));
vi.mock('@/features/exports/export-actions', () => ({ exportReportAction: mocks.exportReportAction }));
vi.mock('@/components/csrm/export/export-button', () => ({
  ExportButton: (props: { heading: string; query: Record<string, string> }) => <button data-query={JSON.stringify(props.query)} type="button">Export</button>,
}));
vi.mock('@/lib/testing/e2e-ui-state', () => ({
  E2eUiStateBoundary: ({ children, state }: { children: ReactNode; state: string }) => <section data-ui-state={state}>{children}</section>,
  resolveE2eUiState: mocks.resolveE2eUiState,
}));

import ReportPage from '../../../app/(app)/app/reports/[reportKey]/page';

type RouteSearchParams = Record<string, string | string[] | undefined>;

/* jsdom cannot await a server component, so every async component is resolved first, as the server streams it. */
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

async function renderCycleTimes(searchParams: RouteSearchParams = {}) {
  return render(await resolveServerTree(await ReportPage({ params: Promise.resolve({ reportKey: 'cycle-times' }), searchParams: Promise.resolve(searchParams) })));
}

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.current.mockResolvedValue({ displayName: 'Bob Doe' });
  mocks.granted.mockResolvedValue(new Set(['assessment:review', 'reports:export']));
  mocks.can.mockImplementation((capability: string, granted: ReadonlySet<string>) => granted.has(capability));
  mocks.getReport.mockResolvedValue({ data: cycleTimesReportFixture(12), error: null });
  mocks.notFound.mockImplementation(() => { throw new Error('NEXT_NOT_FOUND'); });
  mocks.resolveE2eUiState.mockReturnValue(undefined);
});

function tile(name: RegExp) {
  return within(screen.getByRole('region', { name: 'Summary' })).getByRole('link', { name });
}

describe('the Cycle times report page', () => {
  it('reads the period and the scope from the URL and shows the period control holding 12 months', async () => {
    await renderCycleTimes({ period: '12', assessmentType: 'Project', division: 'Retail Banking', stage: 'intake' });

    expect(mocks.getReport).toHaveBeenCalledTimes(1);
    expect(mocks.getReport).toHaveBeenCalledWith('cycle-times', { period: 12, assessmentType: 'Project', division: 'Retail Banking' });
    expect(screen.getByRole('heading', { level: 1, name: 'Cycle times' })).toBeInTheDocument();
    expect(screen.getByText('How long requests spend in each stage, the slowest items, rounds and queue ageing.')).toBeInTheDocument();
    expect(within(screen.getByRole('radiogroup', { name: 'Period' })).getByRole('radio', { name: '12 months' })).toBeChecked();
    // The report pages keep 07 §4.2's as-at line (pilot amendment 11).
    expect(screen.getByText((_, element) => element?.tagName === 'P' && element.textContent === 'Computed from current records as at 18 Nov 2026.')).toBeInTheDocument();
    // Export sends the period and the scope the page reads (F-B16).
    expect(JSON.parse(screen.getByRole('button', { name: 'Export' }).dataset.query ?? '{}')).toEqual({ period: '12', assessmentType: 'Project', division: 'Retail Banking' });
  });

  it('shows the three tiles, each opening its records with the page’s period and scope', async () => {
    await renderCycleTimes({ period: '12', division: 'Retail Banking' });

    const strip = within(screen.getByRole('region', { name: 'Summary' }));
    expect(strip.getAllByRole('listitem')).toHaveLength(3);
    const median = tile(/^Median days to release 24\.5 /);
    expect(median).toHaveTextContent('Across 12 releases');
    expect(median).toHaveTextContent('3 of these use the submission date, because their stage history starts later.');
    expect(median).toHaveAttribute('href', '/app/review/assessments?status=approved&approvedFrom=2025-12-01&approvedTo=2026-11-18&division=Retail+Banking');
    const p90 = tile(/^90th percentile days to release 41 /);
    expect(p90).toHaveAttribute('href', median.getAttribute('href'));
    // Over 10: the team's open requests over ten working days in their stage, the queue's own filter.
    const over = tile(/^Over 10 working days in stage 3 Open requests now$/);
    expect(over).toHaveAttribute('href', '/app/review/requests?queue=open&ageBand=over-10&division=Retail+Banking');
  });

  it('states the history line with the open requests that predate it', async () => {
    await renderCycleTimes();

    expect(screen.getAllByText('Stage history recorded from 1 July 2026. 2 open requests began their stage earlier and aren’t timed.').length).toBeGreaterThan(0);
  });

  it('shows a 90th percentile under ten values as Not available with how many are needed, never a link', async () => {
    const report = cycleTimesReportFixture(6);
    mocks.getReport.mockResolvedValue({ data: { ...report, timeToRelease: { ...report.timeToRelease, p90Days: null, sampleSize: 7 } }, error: null });

    await renderCycleTimes();

    const strip = within(screen.getByRole('region', { name: 'Summary' }));
    const p90 = strip.getAllByRole('listitem')[1];
    expect(p90).toHaveTextContent('90th percentile days to release');
    expect(p90).toHaveTextContent('Not available');
    expect(p90).toHaveTextContent('7 of 10 needed');
    expect(within(p90).queryByRole('link')).not.toBeInTheDocument();
  });

  it('refuses a Requestor with the Reports permission state before any read', async () => {
    mocks.current.mockResolvedValue({ displayName: 'Jane Doe' });
    mocks.granted.mockResolvedValue(new Set(['assessment-request:read']));

    await renderCycleTimes({ period: '12' });

    expect(mocks.getReport).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to reports');
    expect(screen.queryByText('Cycle times')).not.toBeInTheDocument();
  });
});

/*
 * 21-08 Task 3 (D-08 to D-12, D-26; SC3; 21-UI-SPEC §2.3, §4.2): Time in each stage, Slowest items and Rounds, every
 * statistic linked to its records with the page's period and scope, every limit stated.
 */
describe('the Cycle times sections', () => {
  it('shows Time in each stage as two bar charts on one scale with a table whose statistics open each stage slowest first', async () => {
    await renderCycleTimes({ period: '12', division: 'Retail Banking' });

    const section = screen.getByRole('region', { name: 'Time in each stage' });
    expect(within(section).getByText('Stages completed in the last 12 months.')).toBeInTheDocument();
    expect(within(section).getByRole('heading', { level: 3, name: 'Median' })).toBeInTheDocument();
    expect(within(section).getByRole('heading', { level: 3, name: '90th percentile' })).toBeInTheDocument();
    const table = within(section).getByRole('table', { name: 'Time in each stage' });
    expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['Stage', 'Median (days)', '90th percentile (days)', 'Episodes']);
    expect(within(table).getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual(['Intake', 'Questionnaire', 'Drafting', 'Response round', 'Rework', 'Acceptance round', 'Returned to draft']);
    const median = within(table).getByRole('link', { name: '6.0 days median in Questionnaire: view 14 episodes, slowest first' });
    expect(median).toHaveTextContent('6.0');
    expect(median).toHaveAttribute('href', '/app/reports/cycle-times/records?stage=questionnaire&period=12&division=Retail+Banking');
    expect(within(table).getByRole('link', { name: '12.5 days 90th percentile in Questionnaire: view 14 episodes, slowest first' })).toHaveAttribute('href', median.getAttribute('href'));
    // Episodes is plain; a 90th percentile under ten values is Not available, says how many it needs and never links.
    const drafting = within(table).getByRole('rowheader', { name: 'Drafting' }).closest('tr') as HTMLElement;
    expect(within(drafting).getAllByRole('link')).toHaveLength(1);
    expect(drafting).toHaveTextContent('Not available');
    expect(drafting).toHaveTextContent('7 of 10 needed');
    expect(within(table).queryByRole('link', { name: /^14/ })).not.toBeInTheDocument();
  });

  it('lists the slowest items per stage, each opening its request or, for a round stage, its assessment', async () => {
    await renderCycleTimes({ period: '12' });

    const section = screen.getByRole('region', { name: 'Slowest items' });
    // Stages without episodes are omitted.
    expect(within(section).getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual(['Intake', 'Questionnaire', 'Drafting', 'Response round', 'Acceptance round']);
    expect(within(section).getByRole('link', { name: 'REQ-2026-0101 · Request 0101' })).toHaveAttribute('href', '/app/review/requests/request-0101');
    expect(within(section).getByText('9.5 days · Ended 2 Nov 2026')).toBeInTheDocument();
    expect(within(section).getByRole('link', { name: 'ASM-2026-0105 · Request 0105' })).toHaveAttribute('href', '/app/review/assessments/assessment-0105');
    expect(within(section).getByText('12.0 days · Response round 2 · Ended 1 Nov 2026')).toBeInTheDocument();
    expect(within(section).getByRole('link', { name: 'View all 5,000 in Intake' })).toHaveAttribute('href', '/app/reports/cycle-times/records?stage=intake&period=12');
  });

  it('shows the round measures and the acceptance-round outcomes, each figure opening its records', async () => {
    await renderCycleTimes({ period: '12' });

    const section = screen.getByRole('region', { name: 'Rounds' });
    const table = within(section).getByRole('table', { name: 'Rounds' });
    expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['Measure', 'Median', '90th percentile', 'Sample']);
    expect(within(table).getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual([
      'Response rounds per assessment', 'Days to each response', 'Acceptance rounds per release', 'Contest points per acceptance round', 'Days to a contest point’s first answer', 'Days from a round opening to each decision',
    ]);
    expect(within(table).getByRole('link', { name: '4.5 days median, Days to each response: view 15 records' })).toHaveAttribute('href', '/app/reports/cycle-times/records?measure=days-to-response&period=12');
    const firstAnswer = within(table).getByRole('rowheader', { name: 'Days to a contest point’s first answer' }).closest('tr') as HTMLElement;
    expect(firstAnswer).toHaveTextContent('4 of 10 needed');
    const outcomes = section.querySelector('[data-slot="acceptance-outcomes"]') as HTMLElement;
    expect(outcomes).toHaveTextContent('Acceptance rounds in the period: 9 · recalled 2 · returned 1');
    expect(within(outcomes).getByRole('link', { name: '2 acceptance rounds recalled' })).toHaveAttribute('href', '/app/reports/cycle-times/records?measure=acceptance-rounds&roundOutcome=recalled&period=12');
  });

  it('shows No stage times yet in the first three sections when no episode was recorded', async () => {
    mocks.getReport.mockResolvedValue({ data: emptyCycleTimesReportFixture(), error: null });

    await renderCycleTimes();

    for (const name of ['Time in each stage', 'Slowest items', 'Rounds']) {
      const section = screen.getByRole('region', { name });
      expect(within(section).getByRole('heading', { name: 'No stage times yet' })).toBeInTheDocument();
      expect(within(section).getByText('Stage times appear once requests move between stages. Stage history is recorded from 1 Nov 2026.')).toBeInTheDocument();
    }
  });

  it('keeps the report pages’ as-at line and adds no recorded-history line to it (pilot amendment 11)', async () => {
    await renderCycleTimes();

    expect(screen.queryByText(/^Computed from recorded history/)).not.toBeInTheDocument();
  });
});

describe('the Cycle times Queue ageing section (21-08 Task 4; D-12, D-18)', () => {
  it('renders the widget with its Show control, the team’s table first', async () => {
    await renderCycleTimes({ period: '12' });

    const section = screen.getByRole('region', { name: 'Queue ageing' });
    expect(within(section).getByText('Open requests now, by working days in their current stage.')).toBeInTheDocument();
    expect(within(within(section).getByRole('radiogroup', { name: 'Show' })).getByRole('radio', { name: 'Team' })).toBeChecked();
    expect(within(section).getByRole('table', { name: 'Open requests by working days in their current stage' })).toBeInTheDocument();
  });
});
