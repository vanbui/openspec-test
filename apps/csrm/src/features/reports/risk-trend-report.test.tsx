import '@testing-library/jest-dom/vitest';

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { riskTrendReportFixture, unavailableRiskTrendReportFixture } from './test-fixtures';

/*
 * Phase 21 (21-11; D-13, D-14, D-16, D-26, D-27; X-68; F-W15; 21-UI-SPEC §2.1, §4.1, §10): the Risk trend report page.
 * Strapi computes every figure; the page shows three tiles with their deltas and X-68's small multiples with one table,
 * every figure opening its list: the current month the register's live filters (Not rated as residualRating=none), a
 * past month the point's Risks.
 */

const mocks = vi.hoisted(() => ({
  can: vi.fn(),
  current: vi.fn(),
  exportReportAction: vi.fn(),
  getReport: vi.fn(),
  granted: vi.fn(),
  loadRequestListsAction: vi.fn(),
  notFound: vi.fn(),
  refresh: vi.fn(),
  replace: vi.fn(),
  resolveE2eUiState: vi.fn(),
}));

vi.mock('server-only', () => ({}));
// Phase 21 (21-17; X-73): the report page's print note reads the viewer's zone from the zone cookie.
vi.mock('@/lib/time/viewer-time-zone', () => ({ readViewerTimeZone: async () => 'Australia/Sydney' }));
vi.mock('@/features/requests/request-actions', () => ({ suggestRequestFieldValuesAction: vi.fn(async () => []), loadRequestListsAction: mocks.loadRequestListsAction }));
vi.mock('next/navigation', () => ({
  notFound: mocks.notFound,
  usePathname: () => '/app/reports/risk-trend',
  useRouter: () => ({ refresh: mocks.refresh, replace: mocks.replace }),
  useSearchParams: () => new URLSearchParams(''),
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

async function renderRiskTrend(searchParams: RouteSearchParams = {}) {
  return render(await resolveServerTree(await ReportPage({ params: Promise.resolve({ reportKey: 'risk-trend' }), searchParams: Promise.resolve(searchParams) })));
}

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.current.mockResolvedValue({ displayName: 'Bob Doe' });
  mocks.granted.mockResolvedValue(new Set(['assessment:review', 'reports:export']));
  mocks.can.mockImplementation((capability: string, granted: ReadonlySet<string>) => granted.has(capability));
  mocks.getReport.mockResolvedValue({ data: riskTrendReportFixture(12), error: null });
  mocks.notFound.mockImplementation(() => { throw new Error('NEXT_NOT_FOUND'); });
  mocks.resolveE2eUiState.mockReturnValue(undefined);
});

const summary = () => within(screen.getByRole('region', { name: 'Summary' }));
const trendSection = () => within(screen.getByRole('region', { name: 'Open released risks by residual rating' }));
const register = (query: string) => `/app/risks?state=open&stage=released${query}`;
const pointHref = (query: string) => `/app/reports/risk-trend/records?${query}`;

describe('the Risk trend report page', () => {
  it('reads twelve months by default, with the period control holding 12 months, and keeps the report pages’ as-at line', async () => {
    await renderRiskTrend();

    expect(mocks.getReport).toHaveBeenCalledTimes(1);
    expect(mocks.getReport).toHaveBeenCalledWith('risk-trend', { period: 12 });
    expect(screen.getByRole('heading', { level: 1, name: 'Risk trend' })).toBeInTheDocument();
    expect(screen.getByText('Released open Risks by residual rating at the end of each month, with the Risks behind each point.')).toBeInTheDocument();
    const period = within(screen.getByRole('radiogroup', { name: 'Period' }));
    expect(period.getByRole('radio', { name: '12 months' })).toBeChecked();
    expect(period.getByRole('radio', { name: '6 months' })).not.toBeChecked();
    // Pilot amendment 11: a report page keeps 07 §4.2's line; `recorded history` is the Reports index's alone.
    expect(screen.getByText((_, element) => element?.tagName === 'P' && element.textContent === 'Computed from current records as at 4 Dec 2026.')).toBeInTheDocument();
    expect(screen.queryByText(/Computed from recorded history/)).not.toBeInTheDocument();
    expect(JSON.parse(screen.getByRole('button', { name: 'Export' }).dataset.query ?? '{}')).toEqual({ period: '12' });
  });

  it('reads six months and the scope from the URL, and Export sends them', async () => {
    mocks.getReport.mockResolvedValue({ data: riskTrendReportFixture(6), error: null });

    await renderRiskTrend({ period: '6', assessmentType: 'BAU', division: 'Retail Banking', point: '2026-03' });

    expect(mocks.getReport).toHaveBeenCalledWith('risk-trend', { period: 6, assessmentType: 'BAU', division: 'Retail Banking' });
    expect(within(screen.getByRole('radiogroup', { name: 'Period' })).getByRole('radio', { name: '6 months' })).toBeChecked();
    expect(JSON.parse(screen.getByRole('button', { name: 'Export' }).dataset.query ?? '{}')).toEqual({ period: '6', assessmentType: 'BAU', division: 'Retail Banking' });
    expect(trendSection().getByText('Released open Risks at each month end, last 6 months.')).toBeInTheDocument();
  });

  /* 22-30 (D-19; 22-UI-SPEC §7.4; rulings 26 and 33): the report's Business unit offers the Admin's lists, grouped by division. */
  it('offers the Admin’s lists in the scope filters, the chosen division’s units only (22-30)', async () => {
    const user = userEvent.setup();
    mocks.loadRequestListsAction.mockResolvedValue([
      { id: 'div-retail', label: 'Retail Banking', isActive: true, businessUnits: [{ id: 'bu-cards', label: 'Cards', isActive: true }, { id: 'bu-old', label: 'Branches', isActive: false }] },
      { id: 'div-corp', label: 'Corporate', isActive: true, businessUnits: [{ id: 'bu-people', label: 'People', isActive: true }] },
    ]);
    await renderRiskTrend({ division: 'Retail Banking' });
    await user.click(screen.getByRole('textbox', { name: 'Business unit' }));
    const units = await screen.findByRole('listbox', { name: 'Business unit' });
    expect(within(units).getAllByRole('option').map((option) => option.textContent)).toEqual(['Cards', 'Branches (retired)']);
  });

  it('shows the three tiles with their deltas since the first month, each opening the register’s live list', async () => {
    await renderRiskTrend({ division: 'Retail Banking' });

    expect(summary().getAllByRole('listitem')).toHaveLength(3);
    const released = summary().getByRole('link', { name: /^Released open Risks 14\b/ });
    expect(released).toHaveAttribute('href', register('&division=Retail+Banking'));
    expect(released).toHaveTextContent('Released Risks only');
    expect(released).toHaveTextContent('+4 since January 2026');
    const critical = summary().getByRole('link', { name: /^Critical residual 1\b/ });
    expect(critical).toHaveAttribute('href', register('&residualRating=Critical&division=Retail+Banking'));
    expect(critical).toHaveTextContent('Released open Risks');
    expect(critical).toHaveTextContent('−1 since January 2026');
    const high = summary().getByRole('link', { name: /^High residual 4\b/ });
    expect(high).toHaveAttribute('href', register('&residualRating=High&division=Retail+Banking'));
    expect(high).toHaveTextContent('+1 since January 2026');
  });

  it('draws four panels and one table, the current month and `now` opening the register and a past month its Risks', async () => {
    await renderRiskTrend({ assessmentType: 'BAU' });

    const section = trendSection();
    expect(section.getByText('Released open Risks at each month end, last 12 months.')).toBeInTheDocument();
    // Not rated is never above zero here, so it has no panel and no column (D-13).
    expect(section.getAllByText('Critical').length).toBeGreaterThan(0);
    expect(section.queryByRole('columnheader', { name: 'Not rated' })).not.toBeInTheDocument();
    const now = section.getAllByRole('link', { name: '1 now: Critical Risk, released and open' });
    for (const link of now) expect(link).toHaveAttribute('href', register('&residualRating=Critical&assessmentType=BAU'));
    const table = section.getByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(13);
    expect(within(table).getByRole('link', { name: '5 Risks: High at the end of March 2026' }))
      .toHaveAttribute('href', pointHref('point=2026-03&rating=High&period=12&assessmentType=BAU'));
    expect(within(table).getByRole('link', { name: '6 now: Moderate Risks, released and open' }))
      .toHaveAttribute('href', register('&residualRating=Moderate&assessmentType=BAU'));
    expect(within(table).getByRole('rowheader', { name: 'December 2026 (to date)' })).toBeInTheDocument();
  });

  it('opens Not rated with the register’s none and its past points with not-rated, when it is above zero (F-W15)', async () => {
    mocks.getReport.mockResolvedValue({ data: riskTrendReportFixture(12, 2), error: null });

    await renderRiskTrend();

    const section = trendSection();
    expect(section.getByRole('columnheader', { name: 'Not rated' })).toBeInTheDocument();
    for (const link of section.getAllByRole('link', { name: '2 now: Not rated Risks, released and open' })) {
      expect(link).toHaveAttribute('href', register('&residualRating=none'));
    }
    expect(section.getByRole('link', { name: '1 Risk: Low at the end of January 2026' }))
      .toHaveAttribute('href', pointHref('point=2026-01&rating=Low&period=12'));
  });

  it('shows an unavailable trend as Not available with its scope line, never a partial figure or a table', async () => {
    mocks.getReport.mockResolvedValue({ data: unavailableRiskTrendReportFixture(12), error: null });

    await renderRiskTrend();

    const section = trendSection();
    expect(section.getByText('Released open Risks at each month end, last 12 months.')).toBeInTheDocument();
    expect(section.getByText('Not available')).toBeInTheDocument();
    // 22-23 (pilot amendment 6): Not available says why.
    expect(section.getByText('The trend is over its counting limits, so no partial figure is shown.')).toBeInTheDocument();
    expect(section.queryByRole('table')).not.toBeInTheDocument();
    expect(section.queryByRole('link')).not.toBeInTheDocument();
    for (const item of summary().getAllByRole('listitem')) {
      expect(item).toHaveTextContent('Not available');
      expect(within(item).queryByRole('link')).not.toBeInTheDocument();
    }
  });

  it('draws zero months as data: panels and a table of zeros, with no figure link', async () => {
    const report = riskTrendReportFixture(12);
    const zero = { Critical: 0, High: 0, Moderate: 0, Low: 0, notRated: 0, total: 0 };
    mocks.getReport.mockResolvedValue({ data: { ...report, months: report.months.map((month) => ({ ...month, counts: zero })) }, error: null });

    await renderRiskTrend();

    const section = trendSection();
    const table = section.getByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(13);
    expect(within(table).queryByRole('link')).not.toBeInTheDocument();
    expect(section.queryByText('Not available')).not.toBeInTheDocument();
    expect(section.queryByText('The trend is over its counting limits, so no partial figure is shown.')).not.toBeInTheDocument();
  });

  it('is a server module the copy guard reads', () => {
    const view = readFileSync(resolve(process.cwd(), 'src/features/reports/risk-trend-report.tsx'), 'utf8');
    expect(view).not.toMatch(/['"]use client['"]/);
    expect(view).toContain('RiskTrendChart');
    const guard = readFileSync(resolve(process.cwd(), 'src/lib/performance/interface-copy-guard.test.ts'), 'utf8');
    expect(guard).toContain("'src/features/reports/risk-trend-report.tsx',");
  });
});
