import '@testing-library/jest-dom/vitest';

import { render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { aiAssistanceReportFixture } from './test-fixtures';

/*
 * Phase 21 (21-14; D-21 to D-23, D-26, D-27; UI-D15; G-3; SC4; 21-UI-SPEC §3.2, §4.3, §5.3, §10): the AI assistance report
 * page. Strapi computes every figure; the page shows the failed runs of the last 7 days first, then runs per month, by
 * operation and provider, proposal outcomes and the edit share, every count opening the runs behind it, none showing what
 * the AI was given or proposed.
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
  usePathname: () => '/app/reports/ai-assistance',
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

async function renderAiAssistance(searchParams: RouteSearchParams = {}) {
  return render(await resolveServerTree(await ReportPage({ params: Promise.resolve({ reportKey: 'ai-assistance' }), searchParams: Promise.resolve(searchParams) })));
}

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.current.mockResolvedValue({ displayName: 'Bob Doe' });
  mocks.granted.mockResolvedValue(new Set(['assessment:review', 'reports:export']));
  mocks.can.mockImplementation((capability: string, granted: ReadonlySet<string>) => granted.has(capability));
  mocks.getReport.mockResolvedValue({ data: aiAssistanceReportFixture(6), error: null });
  mocks.notFound.mockImplementation(() => { throw new Error('NEXT_NOT_FOUND'); });
  mocks.resolveE2eUiState.mockReturnValue(undefined);
});

const summary = () => within(screen.getByRole('region', { name: 'Summary' }));
const section = (name: string) => within(screen.getByRole('region', { name }));
const runs = (query: string) => `/app/reports/ai-assistance/records?${query}`;

describe('the AI assistance report page', () => {
  it('reads six months by default with no scope filters, keeps the report pages’ as-at line, and Export sends the period', async () => {
    await renderAiAssistance({ division: 'Retail Banking' });

    expect(mocks.getReport).toHaveBeenCalledTimes(1);
    expect(mocks.getReport).toHaveBeenCalledWith('ai-assistance', { period: 6 });
    expect(screen.getByRole('heading', { level: 1, name: 'AI assistance' })).toBeInTheDocument();
    expect(screen.getByText('AI runs by outcome, failed runs, and how analysts used what the AI proposed.')).toBeInTheDocument();
    expect(within(screen.getByRole('radiogroup', { name: 'Period' })).getByRole('radio', { name: '6 months' })).toBeChecked();
    // §4: every new report but AI assistance has the scope filters.
    expect(screen.queryByLabelText('Assessment type')).not.toBeInTheDocument();
    // Pilot amendment 11: a report page keeps 07 §4.2's line; `recorded history` is the Reports index's alone.
    expect(screen.getByText((_, element) => element?.tagName === 'P' && element.textContent === 'Computed from current records as at 4 Dec 2026.')).toBeInTheDocument();
    expect(screen.queryByText(/Computed from recorded history/)).not.toBeInTheDocument();
    expect(JSON.parse(screen.getByRole('button', { name: 'Export' }).dataset.query ?? '{}')).toEqual({ period: '6' });
  });

  it('shows the four tiles, the failed runs and the period’s runs opening their lists, the rates as percentages, the edit share plain', async () => {
    await renderAiAssistance();

    expect(summary().getAllByRole('listitem')).toHaveLength(4);
    const failed = summary().getByRole('link', { name: /^Failed in the last 7 days 3\b/ });
    expect(failed).toHaveAttribute('href', runs('period=6'));
    expect(failed).toHaveTextContent('AI runs, failed or interrupted');
    expect(summary().getByRole('link', { name: /^Runs in period 126\b/ })).toHaveAttribute('href', runs('outcome=any&window=period&period=6'));
    const rate = summary().getByRole('link', { name: /^Failure rate 5\.6%/ });
    expect(rate).toHaveAttribute('href', runs('window=period&period=6'));
    expect(rate).toHaveTextContent('7 of 126 runs in the last 6 months. View the failed runs');
    const items = summary().getAllByRole('listitem');
    const edited = items.find((item) => item.textContent?.startsWith('Edited before confirming'));
    expect(edited).toHaveTextContent('42.5%');
    expect(edited).toHaveTextContent('Of the newest 40 AI-written fields confirmed');
    expect(within(edited!).queryByRole('link')).not.toBeInTheDocument();
  });

  it('lists the failed runs of the last 7 days first, as cards with their badges, record and failure, then View all', async () => {
    await renderAiAssistance();

    const sections = screen.getAllByRole('region').filter((region) => region.getAttribute('data-slot') === 'report-section');
    expect(sections.map((region) => region.querySelector('h2')?.textContent)).toEqual(['Failed in the last 7 days', 'Runs per month', 'Runs by operation and provider', 'Proposal outcomes', 'Edited before confirming']);
    const failed = section('Failed in the last 7 days');
    expect(failed.getByText('AI runs started in the last 7 days.')).toBeInTheDocument();
    const cards = failed.getAllByRole('listitem');
    expect(cards).toHaveLength(3);
    expect(within(cards[0]!).getByText('Questionnaire generation')).toBeInTheDocument();
    expect(within(cards[0]!).getByText('Failed')).toBeInTheDocument();
    expect(within(cards[0]!).getByRole('link', { name: 'REQ-2026-0042 · Payroll platform renewal' })).toHaveAttribute('href', '/app/review/requests/request-0042');
    expect(cards[0]).toHaveTextContent('Bob Doe · Attempt 1 · 3 Dec 2026, 9:00 am UTC');
    expect(cards[0]).toHaveTextContent('Failed: The provider did not answer.');
    // A failed attempt whose job later completed shows Completed on retry; a run with no job never does (F-W19).
    expect(within(cards[1]!).getByText('Completed on retry')).toBeInTheDocument();
    expect(within(cards[0]!).queryByText('Completed on retry')).not.toBeInTheDocument();
    expect(cards[2]).toHaveTextContent('Interrupted by a restart');
    expect(failed.getByRole('link', { name: 'View all 3 failed runs' })).toHaveAttribute('href', runs('period=6'));
  });

  it('reads No failed AI runs when none failed or was interrupted in the last 7 days', async () => {
    mocks.getReport.mockResolvedValue({ data: aiAssistanceReportFixture(6, { failed: false }), error: null });

    await renderAiAssistance();

    const failed = section('Failed in the last 7 days');
    expect(failed.getByText('No failed AI runs')).toBeInTheDocument();
    expect(failed.getByText('No AI run failed or was interrupted in the last 7 days.')).toBeInTheDocument();
    expect(failed.queryByRole('link')).not.toBeInTheDocument();
    expect(summary().getByRole('link', { name: /^Failed in the last 7 days 0\b/ })).toBeInTheDocument();
  });

  it('draws runs per month as columns and a table whose Runs and Failed or interrupted cells open that month', async () => {
    await renderAiAssistance();

    const months = section('Runs per month');
    expect(months.getByText('AI runs started in the last 6 months.')).toBeInTheDocument();
    const table = months.getByRole('table', { name: 'Runs per month' });
    expect(within(table).getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Month', 'Runs', 'Failed or interrupted', 'Failure rate']);
    expect(within(table).getAllByRole('row')).toHaveLength(7);
    expect(within(table).getByRole('rowheader', { name: 'Dec 2026 (to date)' })).toBeInTheDocument();
    expect(within(table).getByRole('link', { name: '26 runs started in December 2026 (to date)' })).toHaveAttribute('href', runs('outcome=any&window=2026-12&period=6'));
    expect(within(table).getByRole('link', { name: '2 runs failed or interrupted in December 2026 (to date)' })).toHaveAttribute('href', runs('window=2026-12&period=6'));
    expect(within(table).getByRole('link', { name: '1 run failed or interrupted in August 2026' })).toHaveAttribute('href', runs('window=2026-08&period=6'));
    expect(within(table).getAllByRole('row')[1]).toHaveTextContent('12.5%');
  });

  it('opens each operation and provider count with its operation, provider and outcome over the period', async () => {
    await renderAiAssistance();

    const table = section('Runs by operation and provider').getByRole('table', { name: 'Runs by operation and provider' });
    expect(within(table).getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Operation', 'Provider', 'Completed', 'Failed', 'Interrupted', 'Failure rate']);
    expect(within(table).getByRole('link', { name: '36 runs completed: Assessment draft, openai' }))
      .toHaveAttribute('href', runs('outcome=completed&operation=assessment-draft&provider=openai&window=period&period=6'));
    expect(within(table).getByRole('link', { name: '1 run interrupted: Assessment draft, openai' }))
      .toHaveAttribute('href', runs('outcome=interrupted&operation=assessment-draft&provider=openai&window=period&period=6'));
    expect(within(table).getByRole('rowheader', { name: 'Questionnaire generation' })).toBeInTheDocument();
    expect(within(table).getAllByRole('row')[1]).toHaveTextContent('10.0%');
  });

  it('counts proposal outcomes by run in §4.3’s order, each opening its runs, and words the edit share in one plain sentence', async () => {
    mocks.getReport.mockResolvedValue({ data: aiAssistanceReportFixture(12), error: null });
    await renderAiAssistance({ period: '12' });

    expect(mocks.getReport).toHaveBeenCalledWith('ai-assistance', { period: 12 });
    const outcomes = section('Proposal outcomes').getByRole('table', { name: 'Proposal outcomes' });
    expect(within(outcomes).getAllByRole('rowheader').map((header) => header.textContent)).toEqual(['Confirmed', 'Edited', 'Dismissed or rejected', 'Lapsed', 'Still proposed']);
    expect(within(outcomes).getByRole('link', { name: '18 runs: Confirmed' })).toHaveAttribute('href', runs('outcome=confirmed&window=period&period=12'));
    expect(within(outcomes).getByRole('link', { name: '2 runs: Still proposed' })).toHaveAttribute('href', runs('outcome=still-proposed&window=period&period=12'));
    const edited = section('Edited before confirming');
    expect(edited.getByText('Analysts edited 42.5% of AI-written fields before confirming them.')).toBeInTheDocument();
    expect(edited.getByText('Of the newest 40 AI-written fields confirmed')).toBeInTheDocument();
    expect(edited.queryByRole('link')).not.toBeInTheDocument();
  });

  /* 21-UI-REVIEW (Pillar 1): a capped sample already reads `Of the newest {k}`, so it never repeats `Newest {k} only.`. */
  it('words a capped edit-share sample once, never repeating the newest count', async () => {
    const report = aiAssistanceReportFixture(12);
    mocks.getReport.mockResolvedValue({ data: { ...report, editShare: { share: 42.5, sampleSize: 5_000, truncated: true } }, error: null });
    await renderAiAssistance({ period: '12' });

    const edited = section('Edited before confirming');
    expect(edited.getByText('Of the newest 5,000 AI-written fields confirmed')).toBeInTheDocument();
    expect(edited.queryByText(/Newest 5,000 only\./)).not.toBeInTheDocument();
  });

  it('shows no run content anywhere on the page (G-3)', async () => {
    await renderAiAssistance();

    expect(document.body.textContent).not.toMatch(/instruction|context summary|contextSummary|decisions/i);
  });

  it('refuses a Requestor with the Reports permission state before any read', async () => {
    mocks.current.mockResolvedValue({ displayName: 'Jane Doe' });
    mocks.granted.mockResolvedValue(new Set(['assessment-request:read']));

    await renderAiAssistance();

    expect(mocks.getReport).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to reports');
    expect(screen.queryByText('Failed in the last 7 days')).not.toBeInTheDocument();
  });

  it('is a server module the copy guard reads', () => {
    const view = readFileSync(resolve(process.cwd(), 'src/features/reports/ai-assistance-report.tsx'), 'utf8');
    expect(view).not.toMatch(/['"]use client['"]/);
    const guard = readFileSync(resolve(process.cwd(), 'src/lib/performance/interface-copy-guard.test.ts'), 'utf8');
    expect(guard).toContain("'src/features/reports/ai-assistance-report.tsx',");
  });
});
