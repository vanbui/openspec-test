import '@testing-library/jest-dom/vitest';

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  acceptedReviewRows,
  aiRunsHref,
  queueAgeingViews,
  riskMatrixViews,
  riskTrendNowHref,
  stageTimesRows,
  underAssessmentMatrixRow,
  zeroResidualRatingByAssessmentType,
} from './report-presentation';
import type { AiAssistanceReport, CycleTimesReport, RiskExposureReport, RiskTrendReport } from './report-schema';
import {
  aiAssistanceReportFixture,
  cycleTimesReportFixture,
  riskExposureAdditionsFixture,
  riskHeatMapFixture,
  riskTrendReportFixture,
  unavailableRiskTrendReportFixture,
} from './test-fixtures';

/*
 * Phase 21 (21-17; D-17, D-19, D-25, D-26; 07 D-34; 21-UI-SPEC §3, UI-D9): the leadership view at the top of the Reports
 * index. It reads the risk-trend, risk-exposure, cycle-times and AI assistance reports in parallel, each section failing
 * alone, and every figure links as its report page links it, from the same presentation builders.
 */

const mocks = vi.hoisted(() => ({ getReport: vi.fn(), refresh: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/app/reports',
  useRouter: () => ({ refresh: mocks.refresh, replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('./report-service', () => ({ getReport: mocks.getReport, listReportDefinitions: vi.fn() }));

import { LeadershipView, readLeadershipReports, type LeadershipReads } from './leadership-view';
import { LeadershipViewSkeleton } from './leadership-view-skeleton';

const noReviews = { overdue: 0, dueSoon: 0, notConfirmed: 0, reviewerMissing: 0 };

const riskExposure: RiskExposureReport = {
  key: 'risk-exposure',
  today: '2026-12-04',
  byResidualRating: { Critical: 1, High: 3, Moderate: 1, Low: 0, notRated: 0, total: 5 },
  byInherentRating: { Critical: 2, High: 2, Moderate: 1, Low: 0, notRated: 0, total: 5 },
  acceptedByResidualRating: { Critical: 0, High: 2, Moderate: 0, Low: 0, notRated: 0, total: 2 },
  residualByTreatmentStatus: {
    Critical: { notStarted: 1, inProgress: 0, overdue: 0, complete: 0, notProvided: 0, total: 1 },
    High: { notStarted: 1, inProgress: 1, overdue: 1, complete: 0, notProvided: 0, total: 3 },
    Moderate: { notStarted: 0, inProgress: 0, overdue: 0, complete: 1, notProvided: 0, total: 1 },
    Low: { notStarted: 0, inProgress: 0, overdue: 0, complete: 0, notProvided: 0, total: 0 },
    notRated: { notStarted: 0, inProgress: 0, overdue: 0, complete: 0, notProvided: 0, total: 0 },
  },
  exposedSystems: { rows: [], total: 0, truncated: false, risksWithoutSystem: 0 },
  underAssessment: { byResidualRating: { Critical: 1, High: 1, Moderate: 0, Low: 0, notRated: 1, total: 3 } },
  residualRatingByAssessmentType: zeroResidualRatingByAssessmentType(),
  heatMap: riskHeatMapFixture({ inherent: { 'Likely|Major': 3, 'Possible|Moderate': 2 }, residual: { 'Possible|Major': 4, 'Rare|Minor': 1 } }),
  ...riskExposureAdditionsFixture(),
  acceptedReviews: { accepted: { ...noReviews, overdue: 2, dueSoon: 1 }, exceptions: { ...noReviews, overdue: 1 } },
};

const trend = riskTrendReportFixture(12) as RiskTrendReport;
const cycleTimes = cycleTimesReportFixture(12) as CycleTimesReport;
const aiAssistance = aiAssistanceReportFixture(12) as AiAssistanceReport;

const ok = <T,>(data: T) => ({ data, error: null });
const failed = { data: null, error: { status: 500, message: 'The CSRM service is unavailable. Please try again later.' } };

function reads(overrides: Partial<LeadershipReads> = {}): LeadershipReads {
  return { riskTrend: ok(trend), riskExposure: ok(riskExposure), cycleTimes: ok(cycleTimes), aiAssistance: ok(aiAssistance), ...overrides } as LeadershipReads;
}

const sectionCaptions = [
  'Summary',
  'Open released risks by residual rating',
  'Risk matrix',
  'Time to release and stage times',
  'Accepted risks and exceptions',
  'AI assistance',
];

const reportTitles = ['Risk exposure', 'Treatment performance', 'Assessment throughput', 'Control effectiveness', 'Risk trend', 'Cycle times', 'AI assistance'];

function section(name: string) {
  return screen.getByRole('region', { name });
}

beforeEach(() => {
  mocks.getReport.mockReset();
  mocks.refresh.mockReset();
});

describe('the leadership view’s reads', () => {
  it('reads the four reports in parallel, the periods as each report names them', async () => {
    const started: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>((resolveGate) => { release = resolveGate; });
    mocks.getReport.mockImplementation(async (key: string) => {
      started.push(key);
      await gate;
      return ok({ 'risk-trend': trend, 'risk-exposure': riskExposure, 'cycle-times': cycleTimes, 'ai-assistance': aiAssistance }[key]);
    });

    const pending = readLeadershipReports(['risk-exposure', 'risk-trend', 'cycle-times', 'ai-assistance']);
    await Promise.resolve();
    // All four started before any finished: the reads are parallel.
    expect([...started].sort()).toEqual(['ai-assistance', 'cycle-times', 'risk-exposure', 'risk-trend']);
    release();
    const result = await pending;

    expect(mocks.getReport).toHaveBeenCalledWith('risk-trend', { period: 12 });
    expect(mocks.getReport).toHaveBeenCalledWith('risk-exposure');
    expect(mocks.getReport).toHaveBeenCalledWith('cycle-times', { period: 12 });
    expect(mocks.getReport).toHaveBeenCalledWith('ai-assistance', { period: 12 });
    expect(result.riskTrend?.data).toBe(trend);
    expect(result.aiAssistance?.data).toBe(aiAssistance);
  });

  it('reads only the reports the server serves the viewer, and keeps a rejected read as that section’s failure', async () => {
    mocks.getReport.mockImplementation(async (key: string) => {
      if (key === 'cycle-times') throw new Error('boom');
      return ok(riskExposure);
    });

    const result = await readLeadershipReports(['risk-exposure', 'cycle-times', 'assessment-throughput']);

    expect(mocks.getReport.mock.calls.map(([key]) => key).sort()).toEqual(['cycle-times', 'risk-exposure']);
    expect(result.riskTrend).toBeNull();
    expect(result.aiAssistance).toBeNull();
    expect(result.riskExposure?.error).toBeNull();
    expect(result.cycleTimes?.error).not.toBeNull();
  });
});

describe('the leadership view', () => {
  it('heads the view and renders its six sections in UI-D9’s order, each with its caption and scope line', () => {
    render(<LeadershipView reads={reads()} />);

    const view = screen.getByRole('region', { name: 'Leadership view' });
    expect(within(view).getByRole('heading', { level: 2, name: 'Leadership view' })).toBeInTheDocument();
    expect(within(view).getByText('For risk committees and leaders. Released Risks only, unless a section says otherwise.')).toBeInTheDocument();
    // The section captions (the trend's panels carry h3 rating headers of their own).
    const captions = [...view.querySelectorAll('[data-slot="leadership-summary"] > h3, [data-slot="leadership-section"] > h3')].map((heading) => heading.textContent);
    expect(captions).toEqual(sectionCaptions);
    for (const caption of sectionCaptions) expect(within(view).getByRole('heading', { level: 3, name: caption })).toBeInTheDocument();
    expect(captions).toEqual(sectionCaptions);
    expect(within(view).getByRole('heading', { level: 3, name: 'Summary' })).toHaveClass('sr-only');

    expect(within(section('Open released risks by residual rating')).getByText('Released open Risks at each month end, last 12 months.')).toBeInTheDocument();
    expect(within(section('Risk matrix')).getByText('Released open Risks by likelihood and consequence, before and after treatment.')).toBeInTheDocument();
    expect(within(section('Time to release and stage times')).getByText('Stages completed in the last 12 months.')).toBeInTheDocument();
    expect(within(section('Accepted risks and exceptions')).getByText(/Accepted risks and exceptions on released open Risks\.$/)).toBeInTheDocument();
    expect(within(section('AI assistance')).getByText('AI runs started in the last 12 months.')).toBeInTheDocument();
  });

  it('shows the four summary tiles, the trend’s three with their deltas and Reviews overdue opening the Accepted risks view', () => {
    render(<LeadershipView reads={reads()} />);

    const summary = section('Summary');
    const tiles = within(summary).getAllByRole('listitem');
    expect(tiles.map((tile) => tile.querySelector('[data-slot="kpi-tile-caption"]')?.textContent)).toEqual(['Released open Risks', 'Critical residual', 'High residual', 'Reviews overdue']);
    expect(within(summary).getByRole('link', { name: /^Released open Risks 14 / })).toHaveAttribute('href', '/app/risks?state=open&stage=released');
    expect(within(summary).getByRole('link', { name: /^Critical residual 1 / })).toHaveAttribute('href', riskTrendNowHref('Critical'));
    expect(summary.querySelectorAll('[data-slot="kpi-tile-trend"]')).toHaveLength(3);
    const overdue = within(summary).getByRole('link', { name: /^Reviews overdue 2 Accepted risks and exceptions$/ });
    expect(overdue).toHaveAttribute('href', acceptedReviewRows(riskExposure.acceptedReviews)[0]!.cells![0]!.href);
    expect(overdue).toHaveAttribute('href', '/app/risks?stage=released&state=open&treatmentAction=Accept&decisionReview=overdue');
  });

  it('says why the trend is not available, with no chart and no error (22-23; pilot amendment 6)', () => {
    render(<LeadershipView reads={reads({ riskTrend: ok(unavailableRiskTrendReportFixture(12) as RiskTrendReport) })} />);
    const trendSection = section('Open released risks by residual rating');
    expect(within(trendSection).getByText('Not available')).toBeInTheDocument();
    expect(within(trendSection).getByText('The trend is over its counting limits, so no partial figure is shown.')).toBeInTheDocument();
    expect(within(trendSection).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('links each figure as its report page links it: now, a matrix cell, under assessment, a median, an ageing cell, a review cell and the failed runs', () => {
    const { container } = render(<LeadershipView reads={reads()} />);
    const hasLink = (scope: HTMLElement, href: string) => expect([...scope.querySelectorAll('a')].map((link) => link.getAttribute('href')), href).toContain(href);

    hasLink(section('Open released risks by residual rating'), riskTrendNowHref('High'));

    const matrix = section('Risk matrix');
    const views = riskMatrixViews(riskExposure.heatMap)!;
    for (const cell of [...views.inherent.cells, ...views.residual.cells]) if (cell.href) hasLink(matrix, cell.href);
    const underAssessment = underAssessmentMatrixRow(riskExposure);
    const row = within(matrix).getByRole('link', { name: underAssessment.accessibleName });
    expect(row).toHaveAttribute('href', '/app/risks?stage=under-assessment&state=open&display=heat-map');
    expect(within(matrix).getByText('Not yet released, so not shown in the matrix.')).toBeInTheDocument();
    // The row follows the matrices.
    expect(matrix.querySelector('[data-slot="risk-matrix-pair"]')!.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    const stages = section('Time to release and stage times');
    const median = stageTimesRows(cycleTimes)[0]!.median.link!;
    hasLink(stages, median.href);
    const ageing = queueAgeingViews(cycleTimes.queueAgeing).team.rows[0]!.cells.find((cell) => cell.link)!.link!;
    hasLink(stages, ageing.href);
    expect(within(stages).getAllByRole('link', { name: /^Median days to release / })).toHaveLength(1);
    expect(within(stages).getAllByRole('link', { name: /^90th percentile days to release / })).toHaveLength(1);
    expect(within(stages).queryByRole('radiogroup', { name: 'Show' })).not.toBeInTheDocument();
    expect(within(stages).getByText('Stage history recorded from 1 July 2026. 2 open requests began their stage earlier and aren’t timed.')).toBeInTheDocument();

    const accepted = section('Accepted risks and exceptions');
    const table = within(accepted).getByRole('table', { name: 'Accepted risks and exceptions' });
    expect(within(table).getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Review state', 'Accepted risks', 'Exceptions']);
    for (const reviewRow of acceptedReviewRows(riskExposure.acceptedReviews)) for (const cell of reviewRow.cells ?? []) if (cell) hasLink(accepted, cell.href);

    const ai = section('AI assistance');
    const failedTile = within(ai).getByRole('link', { name: /^Failed in the last 7 days / });
    expect(failedTile).toHaveAttribute('href', aiRunsHref({}, 12));
    const aiCaptions = [...ai.querySelectorAll('[data-slot="kpi-tile-caption"]')].map((caption) => caption.textContent);
    expect(aiCaptions).toEqual(['Failed in the last 7 days', 'Failure rate', 'Edited before confirming']);

    // No figure of the view is named exactly a report title: the All reports cards keep those names.
    for (const title of reportTitles) expect(within(container).queryByRole('link', { name: title })).not.toBeInTheDocument();
  });

  it('opens each section’s detailed report with the same period from its footer', () => {
    render(<LeadershipView reads={reads()} />);

    expect(within(section('Open released risks by residual rating')).getByRole('link', { name: 'Open the Risk trend report' })).toHaveAttribute('href', '/app/reports/risk-trend?period=12');
    expect(within(section('Risk matrix')).getByRole('link', { name: 'Open the Risk exposure report' })).toHaveAttribute('href', '/app/reports/risk-exposure');
    expect(within(section('Time to release and stage times')).getByRole('link', { name: 'Open the Cycle times report' })).toHaveAttribute('href', '/app/reports/cycle-times?period=12');
    expect(within(section('Accepted risks and exceptions')).getByRole('link', { name: 'Open the Risk exposure report' })).toHaveAttribute('href', '/app/reports/risk-exposure');
    expect(within(section('AI assistance')).getByRole('link', { name: 'Open the AI assistance report' })).toHaveAttribute('href', '/app/reports/ai-assistance?period=12');
  });

  it('fails the AI section alone with its compact error and Try again, while the other five render', async () => {
    const user = userEvent.setup();
    render(<LeadershipView reads={reads({ aiAssistance: failed } as Partial<LeadershipReads>)} />);

    const ai = section('AI assistance');
    const alert = within(ai).getByRole('alert');
    expect(alert).toHaveTextContent('We couldn’t load AI assistance');
    expect(ai.querySelector('[data-slot="state"][data-state-kind="error"]')).not.toBeNull();
    await user.click(within(ai).getByRole('button', { name: 'Try again' }));
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    // No figure: the footer still opens the report.
    expect(within(ai).getAllByRole('link').map((link) => link.textContent)).toEqual(['Open the AI assistance report']);

    expect(screen.getAllByRole('alert')).toHaveLength(1);
    for (const caption of sectionCaptions.slice(0, 5)) expect(section(caption)).toBeInTheDocument();
    expect(section('Risk matrix').querySelector('[data-slot="risk-matrix-pair"]')).not.toBeNull();
  });

  it('fails the summary, the matrix and the accepted risks when the exposure read fails, and leaves the trend, stage times and AI', () => {
    render(<LeadershipView reads={reads({ riskExposure: failed } as Partial<LeadershipReads>)} />);

    expect(within(section('Summary')).getByRole('alert')).toHaveTextContent('We couldn’t load the summary');
    expect(within(section('Risk matrix')).getByRole('alert')).toHaveTextContent('We couldn’t load the risk matrix');
    expect(within(section('Accepted risks and exceptions')).getByRole('alert')).toHaveTextContent('We couldn’t load accepted risks and exceptions');
    for (const caption of ['Open released risks by residual rating', 'Time to release and stage times', 'AI assistance']) {
      expect(within(section(caption)).queryByRole('alert')).not.toBeInTheDocument();
    }
  });

  it('shows one retryable error in place of the sections when all four reads fail', () => {
    render(<LeadershipView reads={reads({ riskTrend: failed, riskExposure: failed, cycleTimes: failed, aiAssistance: failed } as Partial<LeadershipReads>)} />);

    const view = screen.getByRole('region', { name: 'Leadership view' });
    expect(within(view).getAllByRole('alert')).toHaveLength(1);
    expect(within(view).getByRole('alert')).toHaveTextContent('We couldn’t load the leadership view');
    expect(within(view).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    for (const caption of sectionCaptions) expect(within(view).queryByRole('heading', { name: caption })).not.toBeInTheDocument();
  });

  it('renders nothing when the server serves the viewer none of the four reports', () => {
    const { container } = render(<LeadershipView reads={{ riskTrend: null, riskExposure: null, cycleTimes: null, aiAssistance: null }} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('is a Server Component that reads through the typed report service only', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/features/reports/leadership-view.tsx'), 'utf8');
    expect(source).not.toMatch(/['"]use client['"]/);
    expect(source).toContain('Promise.allSettled');
    expect(source).toContain("from './report-service'");
    expect(source).not.toMatch(/\bfetch\(/);
  });
});

describe('the leadership view’s skeleton', () => {
  it('draws tile, trend, matrix and table skeletons without a status of its own', () => {
    const { container } = render(<LeadershipViewSkeleton />);

    expect(container.querySelectorAll('[data-slot="kpi-tile-skeleton"]').length).toBeGreaterThanOrEqual(4);
    expect(container.querySelector('[data-slot="leadership-trend-skeleton"]')).not.toBeNull();
    expect(container.querySelectorAll('[data-slot="leadership-matrix-skeleton"]')).toHaveLength(2);
    expect(container.querySelector('[data-slot="leadership-table-skeleton"]')).not.toBeNull();
    // The index's catalogue skeleton carries the one Loading reports status.
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('is a server module that imports no client module, so the route boundary gains no exception', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/features/reports/leadership-view-skeleton.tsx'), 'utf8');
    expect(source).not.toMatch(/['"]use client['"]/);
    expect(source).not.toMatch(/queue-ageing|print-button|\/leadership-view'/);
  });
});

/*
 * 21-UI-SPEC §3.3 (D-27): at 1440 the body is capped, the tiles sit four in a row, sections 2 to 4 run full width and
 * sections 5 and 6 sit side by side; at 375 one column in DOM order, the tiles two by two, the ageing table as cards
 * below the widget's @xl size, and the accepted table in its three columns.
 */
describe('the leadership view’s layouts', () => {
  const cardOf = (name: string) => section(name).closest<HTMLElement>('[data-slot="card"]')!;

  it('caps the view at the container width and lays the summary tiles two by two, four in a row from lg', () => {
    render(<LeadershipView reads={reads()} />);

    const view = screen.getByRole('region', { name: 'Leadership view' });
    expect(view).toHaveClass('w-full', 'max-w-container-max');
    const strip = within(section('Summary')).getByRole('list');
    expect(strip).toHaveAttribute('data-slot', 'kpi-tile-strip');
    expect(strip).toHaveClass('grid-cols-2', 'lg:grid-cols-4');
    expect(within(strip).getAllByRole('listitem')).toHaveLength(4);
  });

  it('runs sections 2 to 4 full width and sets sections 5 and 6 side by side from lg, stacked below it', () => {
    render(<LeadershipView reads={reads()} />);

    const view = screen.getByRole('region', { name: 'Leadership view' });
    for (const name of ['Open released risks by residual rating', 'Risk matrix', 'Time to release and stage times']) {
      expect(cardOf(name).parentElement).toBe(view);
    }
    const pair = cardOf('Accepted risks and exceptions').parentElement!;
    expect(pair).not.toBe(view);
    expect(pair).toHaveAttribute('data-slot', 'leadership-pair');
    expect(pair).toHaveClass('grid', 'lg:grid-cols-2');
    expect(pair.className).not.toMatch(/(^|\s)grid-cols-2/);
    expect(cardOf('AI assistance').parentElement).toBe(pair);
    expect([...pair.children]).toEqual([cardOf('Accepted risks and exceptions'), cardOf('AI assistance')]);
  });

  it('keeps §3.3’s phone reading order in the DOM: tiles, trend, matrices, stage tiles and table, ageing, history, accepted table, AI tiles', () => {
    render(<LeadershipView reads={reads()} />);

    const view = screen.getByRole('region', { name: 'Leadership view' });
    const stages = section('Time to release and stage times');
    const marks = [
      within(section('Summary')).getByRole('list'),
      section('Open released risks by residual rating'),
      view.querySelector('[data-slot="risk-trend-table"]'),
      section('Risk matrix'),
      within(stages).getAllByRole('list')[0],
      within(stages).getByRole('heading', { level: 4, name: 'Time in each stage' }),
      within(stages).getByRole('heading', { level: 4, name: 'Queue ageing' }),
      stages.querySelector('[data-slot="leadership-history"]'),
      within(section('Accepted risks and exceptions')).getByRole('table'),
      within(section('AI assistance')).getByRole('list'),
    ];
    for (const mark of marks) expect(mark).not.toBeNull();
    for (let index = 1; index < marks.length; index += 1) {
      expect(marks[index - 1]!.compareDocumentPosition(marks[index]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    // The stage tiles two by two at every width.
    expect(within(stages).getAllByRole('list')[0]).toHaveClass('grid-cols-2');
  });

  it('shows the ageing as cards below the widget’s @xl size and as the table from it, and keeps the accepted table’s three columns', () => {
    render(<LeadershipView reads={reads()} />);

    const ageing = section('Time to release and stage times').querySelector<HTMLElement>('[data-slot="queue-ageing"]')!;
    expect(ageing).toHaveClass('@container');
    expect(ageing.querySelector('[data-slot="queue-ageing-cards"]')!.parentElement).toHaveClass('@xl:hidden');
    expect(ageing.querySelector('[data-slot="queue-ageing-table"]')!.closest('.hidden')).toHaveClass('@xl:block');
    expect(within(within(section('Accepted risks and exceptions')).getByRole('table')).getAllByRole('columnheader')).toHaveLength(3);
  });

  /* 21-UI-REVIEW UI-2: under the h3 caption and the h4 `Queue ageing`, the empty ageing heads at h5, never back up at h3. */
  it('heads an empty queue ageing below its h4, so the section’s outline never steps back up', () => {
    const noOpen = { rows: [], total: 0, notRecorded: 0 };
    const emptyAgeing = { ...cycleTimes, queueAgeing: { ...cycleTimes.queueAgeing, team: { ...cycleTimes.queueAgeing.team, ...noOpen }, yours: { ...cycleTimes.queueAgeing.yours, ...noOpen } } } as CycleTimesReport;
    render(<LeadershipView reads={reads({ cycleTimes: ok(emptyAgeing) })} />);

    const stages = section('Time to release and stage times');
    expect(within(stages).getByRole('heading', { level: 5, name: 'No open requests' })).toBeInTheDocument();
    const levels = within(stages).getAllByRole('heading').map((heading) => Number(heading.tagName.slice(1)));
    expect(levels[0]).toBe(3);
    for (const level of levels.slice(1)) expect(level).toBeGreaterThan(3);
  });

  /* 21-UI-REVIEW UI-3 (21-UI-SPEC Spacing): 16px card padding below 640px, 20px above, on every section and its skeleton. */
  it('pads each section card 16px on a phone and 20px from sm, as its skeleton does', () => {
    const { unmount } = render(<LeadershipView reads={reads()} />);
    const sections = Array.from(document.querySelectorAll<HTMLElement>('[data-slot="leadership-section"]'));
    expect(sections).toHaveLength(5);
    for (const node of sections) {
      expect(node).toHaveClass('px-4', 'sm:px-5');
      expect(node.closest('[data-slot="card"]')).toHaveClass('py-4', 'sm:py-5');
    }
    unmount();

    const { container } = render(<LeadershipViewSkeleton />);
    const cards = Array.from(container.querySelectorAll<HTMLElement>('[data-slot="card"]'));
    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards) {
      expect(card).toHaveClass('py-4', 'sm:py-5');
      expect(card.firstElementChild).toHaveClass('px-4', 'sm:px-5');
    }
  });

  it('lays the AI tiles in one column on a phone and three in a row from the section’s @lg size', () => {
    render(<LeadershipView reads={reads()} />);

    const strip = within(section('AI assistance')).getByRole('list');
    expect(strip).toHaveClass('@lg:grid-cols-3');
    expect(within(strip).getAllByRole('listitem')).toHaveLength(3);
  });

  it('holds no hard-coded colour', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/features/reports/leadership-view.tsx'), 'utf8');
    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(/);
  });
});
