import { render, screen, within } from '@testing-library/react';
import type { AnchorHTMLAttributes } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({
  default: ({ children, prefetch: _prefetch, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { prefetch?: boolean }) => <a {...props}>{children}</a>,
}));

import { RiskTrendChart, type RiskTrendChartProps } from './risk-trend-chart';

type Panel = RiskTrendChartProps['panels'][number];

const months = ['2026-08-01', '2026-09-01', '2026-10-01'];

function panel(rating: Panel['rating'], counts: readonly number[]): Panel {
  const key = rating === 'notRated' ? 'not-rated' : rating;
  return {
    rating,
    now: { count: counts.at(-1) ?? 0, href: `/app/risks?state=open&stage=released&residualRating=${key}` },
    points: counts.map((count, index) => ({
      monthStart: months[index]!,
      count,
      partial: index === counts.length - 1,
      href: index === counts.length - 1
        ? `/app/risks?state=open&stage=released&residualRating=${key}`
        : `/app/reports/risk-trend/records?point=${months[index]!.slice(0, 7)}&rating=${key}&period=12`,
    })),
  };
}

const props: RiskTrendChartProps = {
  scopeCaption: 'Released open Risks',
  firstMonthLabel: 'August 2026',
  // Out of order on purpose: the chart draws Critical to Low.
  panels: [panel('Low', [1, 1, 1]), panel('High', [2, 3, 2]), panel('Critical', [4, 2, 1]), panel('Moderate', [0, 5, 6]), panel('notRated', [0, 0, 0])],
};

function panels() {
  return Array.from(document.querySelectorAll<HTMLElement>('[data-slot="risk-trend-panel"]'));
}

function table() {
  return screen.getByRole('table', { name: 'Released open Risks: open released Risks by residual rating at the end of each month' });
}

describe('RiskTrendChart (X-68; 21-UI-SPEC §2.1)', () => {
  it('draws one panel per rating, Critical to Low, each an h3 with the badge, the now link and the delta', () => {
    render(<RiskTrendChart {...props} />);

    expect(panels()).toHaveLength(4);
    const headings = panels().map((element) => within(element).getByRole('heading', { level: 3 }));
    expect(headings.map((heading) => heading.querySelector('[data-slot="badge"]')?.textContent)).toEqual(['Critical', 'High', 'Moderate', 'Low']);

    const critical = headings[0]!;
    const now = within(critical).getByRole('link', { name: '1 now: Critical Risk, released and open' });
    expect(now).toHaveTextContent(/^1 now$/);
    // P21-E10 (pilot amendment 12; WCAG 2.5.3 Label in Name): the name begins with the visible `1 now`, unbroken.
    expect(now.getAttribute('aria-label')?.startsWith(now.textContent ?? '\u0000')).toBe(true);
    expect(now).toHaveAttribute('href', '/app/risks?state=open&stage=released&residualRating=Critical');
    // The delta measures the last complete month against the first: 2 − 4.
    expect(within(critical).getByText('−2 since August 2026').querySelector('svg.lucide-arrow-down')).not.toBeNull();
    expect(within(headings[2]!).getByText('+5 since August 2026')).toBeInTheDocument();
    expect(within(headings[3]!).getByText('No change since August 2026')).toBeInTheDocument();
    expect(within(headings[2]!).getByRole('link', { name: '6 now: Moderate Risks, released and open' })).toBeInTheDocument();
  });

  it('shows Not rated only when it is above zero at some point', () => {
    const { unmount } = render(<RiskTrendChart {...props} />);
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Month', 'Critical', 'High', 'Moderate', 'Low', 'Total']);
    unmount();

    render(<RiskTrendChart {...props} panels={[...props.panels.slice(0, 4), panel('notRated', [0, 2, 0])]} />);
    expect(panels()).toHaveLength(5);
    expect(within(panels()[4]!).getByRole('heading', { level: 3 })).toHaveTextContent(/^Not rated/);
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Month', 'Critical', 'High', 'Moderate', 'Low', 'Not rated', 'Total']);
  });

  it('draws every panel on one shared scale from zero, one rating per panel, in the rating’s fg', () => {
    render(<RiskTrendChart {...props} />);

    const columnMarks = panels().map((element) => Array.from(element.querySelectorAll<HTMLElement>('[data-slot="bar-chart-columns"] [data-slot="bar-chart-mark"]')));
    // The largest value anywhere is Moderate's 6, so Critical's 4 is two thirds of the full height.
    expect(columnMarks[0]!.map((mark) => mark.style.blockSize)).toEqual(['66.67%', '33.33%', '16.67%']);
    // Moderate's zero draws no mark; its partial 6 is the full height.
    expect(columnMarks[2]!.map((mark) => mark.style.blockSize)).toEqual(['83.33%', '100%']);
    expect(columnMarks[0]![0]).toHaveClass('bg-risk-critical');
    expect(columnMarks[1]![0]).toHaveClass('bg-risk-high');
    expect(columnMarks[2]![0]).toHaveClass('bg-risk-medium');
    expect(columnMarks[3]![0]).toHaveClass('bg-risk-low');
    // The current month is the partial mark, never a second hue.
    expect(columnMarks[0]![2]).toHaveClass('border-dashed', 'border-chart-1');
    for (const element of panels()) {
      expect(element.querySelectorAll('[data-slot="bar-chart"]')).toHaveLength(1);
      expect(element.querySelector('[data-slot="bar-chart"]')).toHaveAttribute('aria-hidden', 'true');
    }
    expect(screen.getAllByText('Current month to date')).toHaveLength(1);
  });

  it('follows the panels with one table: months oldest first, the partial month to date, linked non-zero cells and a plain Total', () => {
    render(<RiskTrendChart {...props} />);

    const rows = within(table()).getAllByRole('row').slice(1);
    expect(rows.map((row) => within(row).getByRole('rowheader').textContent)).toEqual(['Aug 2026', 'Sept 2026', 'October 2026 (to date)']);
    expect(rows.map((row) => within(row).getAllByRole('cell').map((cell) => cell.textContent))).toEqual([
      ['4', '2', '0', '1', '7'],
      ['2', '3', '5', '1', '11'],
      ['1', '2', '6', '1', '10'],
    ]);

    const past = within(table()).getByRole('link', { name: '4 Risks: Critical at the end of August 2026' });
    expect(past).toHaveAttribute('href', '/app/reports/risk-trend/records?point=2026-08&rating=Critical&period=12');
    expect(within(table()).getByRole('link', { name: '1 now: Low Risk, released and open' })).toHaveAttribute('href', '/app/risks?state=open&stage=released&residualRating=Low');
    // Zero cells and every Total stay plain.
    expect(within(rows[0]!).getAllByRole('cell')[2]!.querySelector('a')).toBeNull();
    for (const row of rows) expect(within(row).getAllByRole('cell').at(-1)!.querySelector('a')).toBeNull();
    expect(within(table()).getAllByRole('link')).toHaveLength(11);
    expect(within(table()).getByRole('rowheader', { name: 'Aug 2026' })).toHaveClass('sticky', 'left-0');
  });

  it('holds the same values in the table as in the panels', () => {
    render(<RiskTrendChart {...props} />);

    const rows = within(table()).getAllByRole('row').slice(1);
    panels().forEach((element, column) => {
      const plotted = Array.from(element.querySelectorAll('[data-slot="bar-chart-columns"] [data-slot="bar-chart-value"]')).map((value) => value.textContent);
      const tabled = rows.map((row) => within(row).getAllByRole('cell')[column]!.textContent);
      expect(plotted).toEqual(tabled);
    });
  });

  it('makes each column a pointer target out of the tab order and the accessibility tree', () => {
    render(<RiskTrendChart {...props} />);

    const targets = panels().map((element) => element.querySelector('[data-slot="risk-trend-targets"]') as HTMLElement);
    for (const target of targets) {
      expect(target).toHaveAttribute('aria-hidden', 'true');
      const anchors = Array.from(target.querySelectorAll('a'));
      expect(anchors).toHaveLength(3);
      for (const anchor of anchors) expect(anchor).toHaveAttribute('tabindex', '-1');
    }
    expect(targets[0]!.querySelectorAll('a')[0]).toHaveAttribute('href', '/app/reports/risk-trend/records?point=2026-08&rating=Critical&period=12');

    // Only the now links, the phone tiles and the table's cells are links a person can reach.
    const reachable = screen.getAllByRole('link');
    for (const link of reachable) expect(link).not.toHaveAttribute('tabindex', '-1');
    expect(reachable).toHaveLength(4 + 4 + 11);
  });

  it('becomes one tile per panel below the @md container size, with the delta and the sparkline as its trend', () => {
    render(<RiskTrendChart {...props} />);

    const strip = document.querySelector('[data-slot="risk-trend-tiles"]') as HTMLElement;
    expect(strip).toHaveClass('@md:hidden');
    expect(document.querySelector('[data-slot="risk-trend-panels"]')).toHaveClass('hidden', '@md:grid');
    const tiles = within(strip).getAllByRole('link');
    expect(tiles.map((tile) => tile.getAttribute('href'))).toEqual([
      '/app/risks?state=open&stage=released&residualRating=Critical',
      '/app/risks?state=open&stage=released&residualRating=High',
      '/app/risks?state=open&stage=released&residualRating=Moderate',
      '/app/risks?state=open&stage=released&residualRating=Low',
    ]);
    expect(tiles[0]).toHaveAccessibleName('Critical 1 −2 since August 2026');
    const sparkline = tiles[0]!.querySelector('[data-slot="kpi-tile-sparkline"]') as HTMLElement;
    expect(sparkline).toHaveAttribute('aria-hidden', 'true');
    const marks = Array.from(sparkline.querySelectorAll<HTMLElement>('[data-slot="kpi-tile-sparkline-mark"]'));
    expect(marks.map((mark) => mark.style.blockSize)).toEqual(['66.67%', '33.33%', '16.67%']);
    expect(marks[0]).toHaveClass('bg-risk-critical');
    expect(marks[2]).toHaveClass('border-dashed');
  });

  /* 21-UI-REVIEW (Pillar 2): the phone tiles draw the partial mark, so the legend shows at every width, once per chart. */
  it('keeps the Current month to date legend at every width, once per chart', () => {
    render(<RiskTrendChart {...props} />);

    const legends = Array.from(document.querySelectorAll<HTMLElement>('[data-slot="risk-trend-legend"]'));
    expect(legends).toHaveLength(1);
    expect(legends[0]).toHaveTextContent(/^Current month to date$/);
    expect(legends[0]).toHaveClass('flex');
    expect(legends[0]!.className).not.toMatch(/(^|\s)hidden(\s|$)/);
  });

  it('renders all-zero data as panels and a table of zeros, never an empty state', () => {
    const zeros = (['Critical', 'High', 'Moderate', 'Low'] as const).map((rating) => panel(rating, [0, 0, 0]));
    render(<RiskTrendChart {...props} panels={zeros} />);

    expect(panels()).toHaveLength(4);
    const rows = within(table()).getAllByRole('row').slice(1);
    for (const row of rows) expect(within(row).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['0', '0', '0', '0', '0']);
    expect(within(table()).queryAllByRole('link')).toHaveLength(0);
    expect(screen.getAllByText('No change since August 2026').length).toBeGreaterThan(0);
    expect(document.querySelectorAll('[data-slot="bar-chart-mark"]')).toHaveLength(0);
  });
});
