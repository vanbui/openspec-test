import '@testing-library/jest-dom/vitest';

import { fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { aiRunRecordsFixture, roundMeasureRecordsFixture, stageEpisodeRecordsFixture, trendPointRecordsFixture } from './test-fixtures';

/*
 * Phase 21 (21-10; D-10, D-12, D-25 to D-27; X-72; SC3; 21-UI-SPEC §2.4, §5.2): the figure drill-down page,
 * /app/reports/{reportKey}/records. Strapi serves the records behind the figure; the page names the figure, states its
 * total, and lists the records slowest first, each opening its request or assessment. A viewer who may not read reports
 * sees the Reports permission state at every records URL and no read is made.
 */

const mocks = vi.hoisted(() => ({
  can: vi.fn(),
  current: vi.fn(),
  getReportRecords: vi.fn(),
  granted: vi.fn(),
  notFound: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  notFound: mocks.notFound,
  usePathname: () => '/app/reports/cycle-times/records',
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh, replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams('stage=intake'),
}));
vi.mock('@/lib/capabilities/capability-adapter', () => ({ can: mocks.can }));
vi.mock('@/lib/auth/development-session-adapter', () => ({
  getSessionAdapter: () => ({ current: mocks.current, capabilitiesFor: () => ({ granted: mocks.granted }) }),
}));
vi.mock('@/features/reports/report-service', () => ({ getReportRecords: mocks.getReportRecords, getReport: vi.fn(), listReportDefinitions: vi.fn() }));

import ReportRecordsLoading from '../../../app/(app)/app/reports/[reportKey]/records/loading';
import ReportRecordsPage, { generateMetadata } from '../../../app/(app)/app/reports/[reportKey]/records/page';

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

async function renderRecords(searchParams: RouteSearchParams = { stage: 'intake' }, reportKey = 'cycle-times') {
  return render(await resolveServerTree(await ReportRecordsPage({ params: Promise.resolve({ reportKey }), searchParams: Promise.resolve(searchParams) })));
}

async function titleFor(searchParams: RouteSearchParams, reportKey = 'cycle-times') {
  return (await generateMetadata({ params: Promise.resolve({ reportKey }), searchParams: Promise.resolve(searchParams) })).title;
}

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.current.mockResolvedValue({ displayName: 'Bob Doe' });
  mocks.granted.mockResolvedValue(new Set(['assessment:review', 'reports:export']));
  mocks.can.mockImplementation((capability: string, granted: ReadonlySet<string>) => granted.has(capability));
  mocks.getReportRecords.mockResolvedValue({ data: stageEpisodeRecordsFixture({ total: 12, period: 12 }), error: null });
  mocks.notFound.mockImplementation(() => { throw new Error('NEXT_NOT_FOUND'); });
});

const table = (name: string) => screen.getByRole('table', { name });

describe('the figure drill-down page', () => {
  it('names a stage’s figure, states its total and lists its episodes slowest first, each opening its request', async () => {
    await renderRecords({ stage: 'intake', period: '12' });

    expect(mocks.getReportRecords).toHaveBeenCalledTimes(1);
    expect(mocks.getReportRecords).toHaveBeenCalledWith('cycle-times', { stage: 'intake', period: 12 });
    const breadcrumb = screen.getByRole('navigation', { name: 'breadcrumb' });
    expect(within(breadcrumb).getAllByRole('listitem').map((item) => item.textContent).filter(Boolean)).toEqual(['Reports', 'Cycle times', 'Intake: time in stage']);
    expect(within(breadcrumb).getByRole('link', { name: 'Cycle times' })).toHaveAttribute('href', '/app/reports/cycle-times?period=12');
    expect(screen.getByRole('heading', { level: 1, name: 'Intake: time in stage' })).toBeInTheDocument();
    expect(screen.getByText('Times in intake that ended in the last 12 months, slowest first.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Cycle times' })).toHaveAttribute('href', '/app/reports/cycle-times?period=12');
    expect(screen.getByText('12 episodes make up this figure.')).toBeInTheDocument();

    const episodes = table('Intake: time in stage');
    expect(within(episodes).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['Request', 'Title', 'Entered', 'Left', 'Days']);
    const links = within(episodes).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual(Array.from({ length: 12 }, (_, index) => `REQ-2026-${String(index + 1).padStart(4, '0')}`));
    expect(links[0]).toHaveAttribute('href', '/app/review/requests/request-0001');
    // Each row opens its record through one link (D-26).
    expect(within(links[0]!.closest('tr') as HTMLElement).getAllByRole('link')).toHaveLength(1);
    // The served order is Days descending, and the header says so.
    expect(within(episodes).getByRole('columnheader', { name: 'Days' })).toHaveAttribute('aria-sort', 'descending');
    // No selection, export or bulk bar (D-26).
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /export/i })).not.toBeInTheDocument();
  });

  it('opens a round stage’s assessment and shows its round', async () => {
    mocks.getReportRecords.mockResolvedValue({ data: stageEpisodeRecordsFixture({ stage: 'rework', total: 3 }), error: null });

    await renderRecords({ stage: 'rework' });

    const episodes = table('Rework: time in stage');
    expect(within(episodes).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['Risk assessment', 'Title', 'Round', 'Entered', 'Left', 'Days']);
    expect(within(episodes).getByRole('link', { name: 'ASM-2026-0001' })).toHaveAttribute('href', '/app/review/assessments/assessment-0001');
    expect(within(episodes).getAllByText('Response round 1')).toHaveLength(3);
    expect(screen.getByText('3 episodes make up this figure.')).toBeInTheDocument();
  });

  it('shows a round measure’s rows with the instant each closed and its count', async () => {
    mocks.getReportRecords.mockResolvedValue({ data: roundMeasureRecordsFixture({ measure: 'contest-points', period: 12 }), error: null });

    await renderRecords({ measure: 'contest-points', period: '12' });

    expect(mocks.getReportRecords).toHaveBeenCalledWith('cycle-times', { measure: 'contest-points', period: 12 });
    const rounds = table('Contest points per acceptance round');
    expect(within(rounds).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['Risk assessment', 'Title', 'Round', 'Closed', 'Count']);
    expect(within(rounds).getByRole('columnheader', { name: 'Count' })).toHaveAttribute('aria-sort', 'descending');
    expect(screen.getByText('2 rounds make up this figure.')).toBeInTheDocument();
  });

  it('lists an acceptance outcome’s rounds with the instant each opened', async () => {
    mocks.getReportRecords.mockResolvedValue({ data: roundMeasureRecordsFixture({ measure: 'acceptance-rounds', roundOutcome: 'returned' }), error: null });

    await renderRecords({ measure: 'acceptance-rounds', roundOutcome: 'returned' });

    const rounds = table('Acceptance rounds returned');
    expect(within(rounds).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['Risk assessment', 'Title', 'Round', 'Opened']);
  });

  it('pages five at a time and keeps the figure and the period in every page link', async () => {
    mocks.getReportRecords.mockResolvedValue({ data: stageEpisodeRecordsFixture({ total: 12, pageSize: 5, period: 12 }), error: null });

    await renderRecords({ stage: 'intake', period: '12', pageSize: '5' });

    expect(mocks.getReportRecords).toHaveBeenCalledWith('cycle-times', { stage: 'intake', period: 12, pageSize: 5 });
    expect(within(table('Intake: time in stage')).getAllByRole('link')).toHaveLength(5);
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
    expect(screen.getByText('12 episodes', { selector: 'output' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(mocks.push).toHaveBeenLastCalledWith('/app/reports/cycle-times/records?stage=intake&period=12&page=2&pageSize=5');
    fireEvent.change(screen.getByRole('combobox', { name: 'Rows per page' }), { target: { value: '50' } });
    expect(mocks.push).toHaveBeenLastCalledWith('/app/reports/cycle-times/records?stage=intake&period=12&pageSize=50');
  });

  it('draws each episode as a phone card with its number, days, title and when it left', async () => {
    await renderRecords({ stage: 'intake', period: '12' });

    const cards = screen.getByRole('list', { name: 'Intake: time in stage' });
    const [first] = within(cards).getAllByRole('listitem');
    expect(within(first!).getByRole('link', { name: 'REQ-2026-0001' })).toHaveAttribute('href', '/app/review/requests/request-0001');
    expect(first).toHaveTextContent('30.5 days');
    expect(first).toHaveTextContent('Request 0001');
    expect(first).toHaveTextContent('Intake · Left 2 Nov 2026');
  });

  it('titles the page by its figure for a reader', async () => {
    expect(await titleFor({ stage: 'intake' })).toBe('Intake: time in stage | IdamBox CSRM');
    expect(await titleFor({ measure: 'days-to-response' })).toBe('Days to each response | IdamBox CSRM');
    expect(await titleFor({ stage: 'intake' }, 'nonsense')).toBe('Reports | IdamBox CSRM');
  });

  it('gives a viewer who may not read reports the permission state and one title at every records URL, with no read', async () => {
    mocks.current.mockResolvedValue({ displayName: 'Jane Doe' });
    mocks.granted.mockResolvedValue(new Set(['assessment-request:read']));

    for (const reportKey of ['cycle-times', 'nonsense']) {
      const { unmount } = await renderRecords({ stage: 'intake', period: '12' }, reportKey);
      expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to reports');
      expect(screen.queryByText('Intake: time in stage')).not.toBeInTheDocument();
      expect(await titleFor({ stage: 'intake' }, reportKey)).toBe('Reports | IdamBox CSRM');
      unmount();
    }
    expect(mocks.getReportRecords).not.toHaveBeenCalled();
    expect(mocks.notFound).not.toHaveBeenCalled();
  });

  it('shows the not-found page for a key with no drill-down', async () => {
    await expect(renderRecords({ stage: 'intake' }, 'nonsense')).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(renderRecords({ stage: 'intake' }, 'risk-exposure')).rejects.toThrow('NEXT_NOT_FOUND');
    expect(mocks.getReportRecords).not.toHaveBeenCalled();
  });

  it('decides every report URL and every records URL through the one shared capability check (F-B23)', () => {
    for (const path of ['app/(app)/app/reports/[reportKey]/page.tsx', 'app/(app)/app/reports/[reportKey]/records/page.tsx']) {
      const source = readFileSync(resolve(process.cwd(), path), 'utf8');
      expect(source, path).toMatch(/import \{[^}]*canReadReports[^}]*\} from '@\/features\/reports\/report-access'/);
      expect(source, path).not.toMatch(/function canReadReports/);
    }
  });
});

/*
 * 21-10 Task 2 (D-25, D-27; Z1; ruling 13; 21-UI-SPEC §2.4, §11): every way a drill-down can fail says what happened and
 * what to do next.
 */
describe('the drill-down’s states', () => {
  const staleLink = 'This link doesn’t match a figure any more. Go back to Cycle times and choose the figure again.';

  it('shows the cleared state when the figure has no records left, with no table', async () => {
    mocks.getReportRecords.mockResolvedValue({ data: stageEpisodeRecordsFixture({ total: 0, period: 12 }), error: null });

    await renderRecords({ stage: 'intake', period: '12' });

    expect(screen.getByRole('heading', { level: 1, name: 'Intake: time in stage' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'No episodes' })).toBeInTheDocument();
    expect(screen.getByText('The figure has changed since you opened it.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByText(/make up this figure/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Cycle times' })).toHaveAttribute('href', '/app/reports/cycle-times?period=12');
  });

  it.each([
    ['a stage with no episodes', { stage: 'released' }],
    ['a period the report does not take', { stage: 'intake', period: '3' }],
    ['both a stage and a measure', { stage: 'intake', measure: 'contest-points' }],
    ['an outcome on another measure', { measure: 'contest-points', roundOutcome: 'recalled' }],
    ['a repeated stage', { stage: ['intake', 'drafting'] }],
    ['an unknown parameter', { stage: 'intake', sort: 'days' }],
  ])('explains a stale link (%s) under the report’s header without a read', async (_case, query) => {
    await renderRecords(query);

    expect(mocks.getReportRecords).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { level: 1, name: 'Cycle times' })).toBeInTheDocument();
    const state = screen.getByRole('alert');
    expect(state).toHaveTextContent(staleLink);
    expect(within(state).getByRole('link', { name: 'Back to Cycle times' })).toHaveAttribute('href', '/app/reports/cycle-times');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(await titleFor(query)).toBe('Cycle Times Report | IdamBox CSRM');
  });

  /*
   * U-2 (21-SECURITY): the key is the route's. A `key` in the address never overrides it, so a query valid for another
   * key's rules never reaches Strapi: the address takes no key parameter, and Z1's stale link explains it with no read.
   */
  it.each([
    ['another key whose rules the query meets', { key: 'risk-trend', point: '2026-03', rating: 'High' }],
    ['another key whose rules the query breaks', { key: 'ai-assistance', stage: 'intake' }],
    ['the route’s own key repeated', { key: 'cycle-times', stage: 'intake' }],
  ])('explains a key in the address (%s) as a stale link, with no read (U-2)', async (_case, query) => {
    await renderRecords(query);

    expect(mocks.getReportRecords).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { level: 1, name: 'Cycle times' })).toBeInTheDocument();
    const state = screen.getByRole('alert');
    expect(state).toHaveTextContent(staleLink);
    expect(within(state).getByRole('link', { name: 'Back to Cycle times' })).toHaveAttribute('href', '/app/reports/cycle-times');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(await titleFor(query)).toBe('Cycle Times Report | IdamBox CSRM');
  });

  it('explains a link Strapi refuses as stale', async () => {
    mocks.getReportRecords.mockResolvedValue({ data: null, error: { message: 'Report records query is invalid.', status: 400, reason: 'REPORT_RECORDS_QUERY_INVALID' } });

    await renderRecords({ stage: 'intake', period: '12' });

    const state = screen.getByRole('alert');
    expect(state).toHaveTextContent(staleLink);
    expect(within(state).getByRole('link', { name: 'Back to Cycle times' })).toHaveAttribute('href', '/app/reports/cycle-times');
    expect(screen.queryByText('Report records query is invalid.')).not.toBeInTheDocument();
  });

  it.each([
    ['with a reason', { message: 'CSRM analyst insight access is denied.', status: 403, reason: 'INSIGHT_SCOPE_MISSING' }],
    ['without a reason', { message: 'Policy Failed', status: 403 }],
  ])('shows the Reports permission state for any 403 (%s) and nothing from its body', async (_case, error) => {
    mocks.getReportRecords.mockResolvedValue({ data: null, error });

    await renderRecords({ stage: 'intake', period: '12' });

    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to reports');
    expect(screen.queryByText(error.message)).not.toBeInTheDocument();
    expect(screen.queryByText('Intake: time in stage')).not.toBeInTheDocument();
    expect(screen.queryByText(/These figures count records/)).not.toBeInTheDocument();
  });

  it('offers Try again under the figure’s header when the records cannot be loaded', async () => {
    mocks.getReportRecords.mockResolvedValue({ data: null, error: { message: 'Internal Server Error', status: 500 } });

    await renderRecords({ stage: 'intake', period: '12' });

    expect(screen.getByRole('heading', { level: 1, name: 'Intake: time in stage' })).toBeInTheDocument();
    const state = screen.getByRole('alert');
    expect(state).toHaveTextContent('We couldn’t load these records');
    fireEvent.click(within(state).getByRole('button', { name: 'Try again' }));
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  it('shows the not-found page when Strapi serves no such figure', async () => {
    mocks.getReportRecords.mockResolvedValue({ data: null, error: { message: 'Not Found', status: 404 } });

    await expect(renderRecords({ stage: 'intake' })).rejects.toThrow('NEXT_NOT_FOUND');
  });
});

/*
 * 21-10 Task 3 (D-27; X-72; F-B23; 21-UI-SPEC §2.4, §12): the skeleton under the real header, both densities, the sticky
 * identifier column and the phone cards.
 */
describe('the drill-down’s skeleton, densities and phone cards', () => {
  it('draws the loading boundary from the server skeleton: the Reports root, the header’s shape and `Loading records`, hidden', () => {
    render(<ReportRecordsLoading />);

    expect(within(screen.getByRole('navigation', { name: 'breadcrumb' })).getByRole('link', { name: 'Reports' })).toHaveAttribute('href', '/app/reports');
    const status = screen.getByRole('status', { name: 'Loading records' });
    expect(within(status).getByText('Loading records')).toHaveClass('sr-only');
    // Cards below 768px, a table from 768px, as the DataTable draws them.
    expect(status.querySelector('[data-skeleton-part="cards"]')).toHaveClass('md:hidden');
    expect(status.querySelector('[data-skeleton-part="table"]')).toHaveClass('hidden', 'md:block');
  });

  it('shows the skeleton under the real header, with the figure’s own columns, while the records load', async () => {
    const page = await ReportRecordsPage({ params: Promise.resolve({ reportKey: 'cycle-times' }), searchParams: Promise.resolve({ stage: 'rework', period: '12' }) });
    const fallback = (page as ReactElement<{ fallback: ReactNode }>).props.fallback;
    render(<>{fallback}</>);

    expect(mocks.getReportRecords).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { level: 1, name: 'Rework: time in stage' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Cycle times' })).toHaveAttribute('href', '/app/reports/cycle-times?period=12');
    const status = screen.getByRole('status', { name: 'Loading records' });
    expect([...status.querySelectorAll('[data-skeleton-part="table"] [data-skeleton-part="column"]')].map((cell) => cell.textContent)).toEqual(['Risk assessment', 'Title', 'Round', 'Entered', 'Left', 'Days']);
  });

  it('offers both densities and names each row by its record, the sticky identifier column', async () => {
    await renderRecords({ stage: 'intake', period: '12' });

    const episodes = table('Intake: time in stage');
    expect(within(episodes).getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual(Array.from({ length: 12 }, (_, index) => `REQ-2026-${String(index + 1).padStart(4, '0')}`));
    expect(within(episodes).getAllByRole('row')[1]).toHaveClass('h-11');
    fireEvent.click(screen.getByRole('button', { name: 'Use compact density' }));
    expect(within(episodes).getAllByRole('row')[1]).toHaveClass('h-9');
    expect(screen.getByRole('button', { name: 'Use default density' })).toBeInTheDocument();
  });

  it('draws each phone card as the number and its days, then the title, then where and when it left', async () => {
    mocks.getReportRecords.mockResolvedValue({ data: stageEpisodeRecordsFixture({ stage: 'rework', total: 3 }), error: null });

    await renderRecords({ stage: 'rework' });

    const [first] = within(screen.getByRole('list', { name: 'Rework: time in stage' })).getAllByRole('listitem');
    const card = first!.querySelector('[data-slot="drill-down-card"]') as HTMLElement;
    expect(card).not.toBeNull();
    const lines = [...card.children].map((line) => line.textContent);
    expect(lines).toEqual(['ASM-2026-000130.5 days', 'Request 0001', 'Response round 1 · Left 2 Nov 2026']);
    expect(within(card).getByRole('link', { name: 'ASM-2026-0001' })).toHaveAttribute('href', '/app/review/assessments/assessment-0001');
  });
});

/* Phase 21 (21-11; D-14, D-26; 21-UI-SPEC §5.1): a past trend point's Risks, with their rating then and now. */
describe('the trend point drill-down', () => {
  it('names the point, states its total and lists its Risks by number with their ratings as badges and their assessments', async () => {
    mocks.getReportRecords.mockResolvedValue({ data: trendPointRecordsFixture({ division: 'Retail Banking' }), error: null });

    await renderRecords({ point: '2026-03', rating: 'High', period: '12', division: 'Retail Banking' }, 'risk-trend');

    expect(mocks.getReportRecords).toHaveBeenCalledWith('risk-trend', { point: '2026-03', rating: 'High', period: 12, division: 'Retail Banking' });
    expect(screen.getByRole('heading', { level: 1, name: 'High at the end of March 2026' })).toBeInTheDocument();
    expect(screen.getByText('Released Risks that were open and rated High at the end of March 2026, with their rating now.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Risk trend' })).toHaveAttribute('href', '/app/reports/risk-trend?period=12&division=Retail+Banking');
    expect(screen.getByText((_, element) => element?.tagName === 'P' && element.textContent === '3 Risks make up this figure.')).toBeInTheDocument();

    const records = table('High at the end of March 2026');
    expect(within(records).getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Risk', 'Risk statement', 'Risk assessment', 'Rating then', 'Rating now', 'Released']);
    expect(within(records).getByRole('columnheader', { name: 'Risk' })).toHaveAttribute('aria-sort', 'ascending');
    const [first, second, third] = within(records).getAllByRole('row').slice(1);
    expect(within(first!).getByRole('link', { name: 'RSK-2026-0011' })).toHaveAttribute('href', '/app/risks/risk-0011');
    expect(within(first!).getByRole('link', { name: 'ASM-2026-0007' })).toHaveAttribute('href', '/app/review/assessments/assessment-0007');
    expect(within(first!).getAllByLabelText('Severity: high (3 of 4)')).toHaveLength(2);
    expect(first).toHaveTextContent('10 Feb 2026');
    expect(within(second!).getByLabelText('Severity: moderate (2 of 4)')).toBeInTheDocument();
    expect(third).toHaveTextContent('Closed');
    expect(within(third!).getAllByLabelText(/^Severity: /)).toHaveLength(1);
  });

  it('draws each Risk as a phone card with its number, rating now, statement, and its rating then and release', async () => {
    mocks.getReportRecords.mockResolvedValue({ data: trendPointRecordsFixture(), error: null });

    await renderRecords({ point: '2026-03', rating: 'High' }, 'risk-trend');

    const cards = screen.getByRole('list', { name: 'High at the end of March 2026' });
    const [first, , third] = within(cards).getAllByRole('listitem');
    expect(within(first!).getByRole('link', { name: 'RSK-2026-0011' })).toHaveAttribute('href', '/app/risks/risk-0011');
    expect(within(first!).getByLabelText('Severity: high (3 of 4)')).toBeInTheDocument();
    expect(first).toHaveTextContent('Risk statement 0011');
    expect(first).toHaveTextContent('Then High · Released 10 Feb 2026');
    expect(third).toHaveTextContent('Closed');
  });

  it('explains a malformed point or rating as a stale link, with no read', async () => {
    for (const query of [{ point: '2026-3', rating: 'High' }, { point: '2026-03', rating: 'none' }, { point: '2026-03' }, { point: '2026-03', rating: 'High', stage: 'intake' }]) {
      const { unmount } = await renderRecords(query, 'risk-trend');
      expect(screen.getByText('This link doesn’t match a figure any more. Go back to Risk trend and choose the figure again.')).toBeInTheDocument();
      unmount();
    }
    expect(mocks.getReportRecords).not.toHaveBeenCalled();
  });
});

/* Phase 21 (21-14; D-21, D-22, D-26; 21-UI-SPEC §1, §5.3; G-3; SC4): the runs behind an AI assistance figure. */
describe('the AI runs drill-down', () => {
  it('names the runs, states their total and lists them newest first with their outcome badges, failures and records', async () => {
    mocks.getReportRecords.mockResolvedValue({ data: aiRunRecordsFixture(), error: null });

    await renderRecords({}, 'ai-assistance');

    expect(mocks.getReportRecords).toHaveBeenCalledWith('ai-assistance', {});
    expect(screen.getByRole('heading', { level: 1, name: 'AI runs' })).toBeInTheDocument();
    expect(screen.getByText('AI runs in your scope, newest first. Retry from the record while CSRM still holds the job.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to AI assistance' })).toHaveAttribute('href', '/app/reports/ai-assistance');
    expect(screen.getByText((_, element) => element?.tagName === 'P' && element.textContent === '3 runs make up this figure.')).toBeInTheDocument();

    const runs = table('AI runs');
    expect(within(runs).getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Started', 'Operation', 'Record', 'Started by', 'Attempt', 'Outcome', 'Failure']);
    expect(within(runs).getByRole('columnheader', { name: 'Started' })).toHaveAttribute('aria-sort', 'descending');
    const [noJob, retried, interrupted] = within(runs).getAllByRole('row').slice(1);
    expect(within(noJob!).getByRole('link', { name: 'REQ-2026-0042 · Payroll platform renewal' })).toHaveAttribute('href', '/app/review/requests/request-0042');
    expect(within(noJob!).getByText('Failed', { selector: '[data-slot="badge"]' })).toBeInTheDocument();
    expect(within(noJob!).queryByText('Completed on retry')).not.toBeInTheDocument();
    expect(noJob).toHaveTextContent('Failed: The provider did not answer.');
    expect(noJob).toHaveTextContent('Questionnaire generation');
    expect(noJob).toHaveTextContent('Bob Doe');
    expect(within(retried!).getByRole('link', { name: 'ASM-2026-0007 · Payroll platform renewal' })).toHaveAttribute('href', '/app/review/assessments/assessment-0007');
    expect(within(retried!).getByText('Failed', { selector: '[data-slot="badge"]' })).toBeInTheDocument();
    expect(within(retried!).getByText('Completed on retry', { selector: '[data-slot="badge"]' })).toBeInTheDocument();
    expect(within(interrupted!).getByText('Interrupted', { selector: '[data-slot="badge"]' })).toBeInTheDocument();
    expect(interrupted).toHaveTextContent('Interrupted by a restart');
    expect(within(interrupted!).getByRole('link', { name: 'RSK-2026-0011 · Payroll data exposed through a shared account' })).toHaveAttribute('href', '/app/risks/risk-0011');
  });

  it('shows the Outcome and Window chips at their defaults, a month as `Month: Sept 2026`, and Clear filters back to the defaults', async () => {
    mocks.getReportRecords.mockResolvedValue({ data: aiRunRecordsFixture(), error: null });
    const { unmount } = await renderRecords({}, 'ai-assistance');
    expect(screen.getByText('Outcome: Failed or interrupted')).toBeInTheDocument();
    expect(screen.getByText('Window: Last 7 days')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Clear filters' })).not.toBeInTheDocument();
    unmount();

    mocks.getReportRecords.mockResolvedValue({ data: aiRunRecordsFixture({ outcome: 'any', window: '2026-09', period: 12 }), error: null });
    await renderRecords({ outcome: 'any', operation: 'assessment-draft', window: '2026-09', period: '12' }, 'ai-assistance');
    expect(mocks.getReportRecords).toHaveBeenLastCalledWith('ai-assistance', { outcome: 'any', operation: 'assessment-draft', window: '2026-09', period: 12 });
    expect(screen.getByText('Outcome: All')).toBeInTheDocument();
    expect(screen.getByText('Operation: Assessment draft')).toBeInTheDocument();
    expect(screen.getByText('Month: Sept 2026')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Clear filters' })).toHaveAttribute('href', '/app/reports/ai-assistance/records?period=12');
  });

  it('draws each run as a phone card with its operation and outcome badges, its record, who started it and its failure', async () => {
    mocks.getReportRecords.mockResolvedValue({ data: aiRunRecordsFixture(), error: null });

    await renderRecords({}, 'ai-assistance');

    const cards = screen.getByRole('list', { name: 'AI runs' });
    const [noJob, retried, interrupted] = within(cards).getAllByRole('listitem');
    expect(within(noJob!).getByText('Questionnaire generation')).toBeInTheDocument();
    expect(within(noJob!).getByRole('link', { name: 'REQ-2026-0042 · Payroll platform renewal' })).toHaveAttribute('href', '/app/review/requests/request-0042');
    expect(noJob).toHaveTextContent('Bob Doe · Attempt 1 · 3 Dec 2026, 9:00 am UTC');
    expect(noJob).toHaveTextContent('Failed: The provider did not answer.');
    expect(within(retried!).getByText('Completed on retry')).toBeInTheDocument();
    expect(interrupted).toHaveTextContent('Not recorded · Attempt 2 · 1 Dec 2026, 9:00 am UTC');
    expect(interrupted).toHaveTextContent('Interrupted by a restart');
    // G-3: no run content anywhere on the page.
    expect(document.body.textContent).not.toMatch(/instruction|context summary|proposal|decisions/i);
  });

  it('explains a filter outside the closed set as a stale link, with no read', async () => {
    for (const query of [{ outcome: 'running' }, { operation: 'unknown' }, { provider: 'a'.repeat(201) }, { window: '7days' }, { division: 'Retail Banking' }, { stage: 'intake' }]) {
      const { unmount } = await renderRecords(query, 'ai-assistance');
      expect(screen.getByText('This link doesn’t match a figure any more. Go back to AI assistance and choose the figure again.')).toBeInTheDocument();
      unmount();
    }
    expect(mocks.getReportRecords).not.toHaveBeenCalled();
  });
});
