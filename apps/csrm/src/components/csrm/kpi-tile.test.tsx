import { render, screen, within } from '@testing-library/react';
import { CalendarClockIcon, CalendarX2Icon, FlagIcon, InboxIcon } from 'lucide-react';
import type { AnchorHTMLAttributes } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({
  default: ({ children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) => <a {...props}>{children}</a>,
}));

import { KpiTile, KpiTileSkeleton, KpiTileStrip } from './kpi-tile';
import { KpiTileDelta, KpiTileSparkline } from './kpi-tile-trend';

function tileFor(caption: string) {
  const tile = screen.getByText(caption).closest('[data-slot="kpi-tile"]');
  if (!(tile instanceof HTMLElement)) throw new Error(`No KPI tile holds the caption "${caption}"`);
  return tile;
}

describe('KpiTile', () => {
  it('makes a linked tile one link named by its caption, value and supporting line in DOM order', () => {
    render(
      <KpiTile
        caption="Overdue"
        href="/app/alerts?urgency=overdue"
        icon={CalendarX2Icon}
        iconTone="danger"
        supportingText="Past a due, target or review date"
        value={3}
      />,
    );

    const link = screen.getByRole('link', { name: 'Overdue 3 Past a due, target or review date' });
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(link).toHaveAttribute('href', '/app/alerts?urgency=overdue');
    expect(link).toHaveAttribute('data-slot', 'kpi-tile');
    // The name comes from the visible content, so nothing inside the tile relabels it.
    expect(link).not.toHaveAttribute('aria-label');
    expect(link.querySelectorAll('[aria-label]')).toHaveLength(0);

    const chevron = link.querySelector('svg.lucide-chevron-right');
    expect(chevron).not.toBeNull();
    expect(chevron).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('Overdue').compareDocumentPosition(chevron as Element)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it('lifts a linked tile on hover with the link-card treatment and leaves a plain tile still', () => {
    render(
      <>
        <KpiTile caption="Requires my attention" href="/app/review/requests" value={7} />
        <KpiTile caption="Due within 30 days" value={5} />
      </>,
    );

    const linked = screen.getByRole('link', { name: 'Requires my attention 7' });
    expect(linked).toHaveClass('hover:border-line-ink-20', 'motion-safe:hover:-translate-y-px', 'duration-(--duration-fast)', 'ease-out-expo');

    const plain = tileFor('Due within 30 days');
    expect(plain.className).not.toMatch(/hover:|translate/);
  });

  /* 21-UI-REVIEW UI-3 (21-UI-SPEC Spacing; direction §4 Cards, 16 to 20px): 16px below 640px, 20px above. */
  it('pads a tile 16px on a phone and 20px from sm, linked or plain', () => {
    render(
      <>
        <KpiTile caption="Requires my attention" href="/app/review/requests" value={7} />
        <KpiTile caption="Due within 30 days" value={5} />
      </>,
    );

    expect(screen.getByRole('link', { name: 'Requires my attention 7' })).toHaveClass('p-4', 'sm:p-5');
    expect(tileFor('Due within 30 days')).toHaveClass('p-4', 'sm:p-5');
  });

  it('renders an unlinked tile as a plain block with no link and no chevron', () => {
    const { container } = render(<KpiTile caption="Rated Ineffective" value={4} />);

    expect(screen.queryByRole('link')).toBeNull();
    expect(container.querySelector('svg.lucide-chevron-right')).toBeNull();
    expect(tileFor('Rated Ineffective').tagName).toBe('DIV');
  });

  it('renders zero as 0 and keeps the tile linked', () => {
    render(<KpiTile caption="Overdue" href="/app/alerts?urgency=overdue" value={0} />);

    const link = screen.getByRole('link', { name: 'Overdue 0' });
    expect(within(link).getByText('0')).toHaveAttribute('data-slot', 'kpi-tile-value');
  });

  it('renders an unavailable value as Not available at body size, never as zero or a dash', () => {
    render(
      <KpiTile
        caption="Median days to release"
        supportingText="No release in this period has a submission date."
        value={null}
      />,
    );

    const value = tileFor('Median days to release').querySelector('[data-slot="kpi-tile-value"]');
    expect(value).toHaveTextContent(/^Not available$/);
    expect(value).toHaveClass('text-sm', 'text-foreground-secondary');
    expect(value).not.toHaveClass('text-display');
    expect(tileFor('Median days to release').textContent).not.toMatch(/0|—|–/);
  });

  it('formats the value in en-AU with tabular display figures', () => {
    render(<KpiTile caption="Control Implementations" value={1234} />);

    const value = screen.getByText('1,234');
    expect(value).toHaveAttribute('data-slot', 'kpi-tile-value');
    expect(value).toHaveClass('text-display', 'tabular-nums', 'text-foreground');
  });

  it('draws the caption as a micro-label and the supporting line as a secondary caption', () => {
    render(<KpiTile caption="Needs attention" supportingText="Untreated Critical Risks and ineffective Control Implementations" value={2} />);

    expect(screen.getByText('Needs attention')).toHaveClass('micro-label', 'text-muted-foreground');
    expect(screen.getByText('Untreated Critical Risks and ineffective Control Implementations')).toHaveClass(
      'text-xs',
      'text-foreground-secondary',
    );
  });

  it.each([
    ['danger', CalendarX2Icon, 'lucide-calendar-x-2', 'text-destructive'],
    ['warning', CalendarClockIcon, 'lucide-calendar-clock', 'text-warning'],
    ['info', FlagIcon, 'lucide-flag', 'text-info'],
    ['muted', InboxIcon, 'lucide-inbox', 'text-muted-foreground'],
  ] as const)('hides the %s caption icon from assistive technology and tints it with its tone', (tone, Icon, iconClass, toneClass) => {
    const { container } = render(<KpiTile caption="Caption" icon={Icon} iconTone={tone} value={1} />);

    const icon = container.querySelector(`svg.${iconClass}`);
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon).toHaveClass(toneClass, 'size-3');
  });

  it('defaults the caption icon to the muted tone', () => {
    const { container } = render(<KpiTile caption="Requires my attention" icon={InboxIcon} value={7} />);

    expect(container.querySelector('svg.lucide-inbox')).toHaveClass('text-muted-foreground');
  });
});

describe('KpiTileStrip', () => {
  it('renders a list whose direct children are list items, one per tile', () => {
    render(
      <KpiTileStrip className="sm:grid-cols-2">
        <KpiTile caption="Overdue" value={3} />
        <KpiTile caption="Due within 14 days" value={5} />
        {false}
        {null}
      </KpiTileStrip>,
    );

    const list = screen.getByRole('list');
    expect(list.tagName).toBe('UL');
    // The markers are removed, and WebKit then drops list semantics unless the role is stated.
    expect(list).toHaveAttribute('role', 'list');
    expect(list).toHaveClass('sm:grid-cols-2');
    expect(Array.from(list.children).map((child) => child.tagName)).toEqual(['LI', 'LI']);

    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Overdue');
    expect(items[1]).toHaveTextContent('Due within 14 days');
  });
});

describe('KpiTileSkeleton', () => {
  it('mirrors the tile frame with skeleton blocks for the caption, value and supporting lines', () => {
    const { container } = render(<KpiTileSkeleton />);

    expect(container.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(3);
  });

  it('omits the supporting-line block for tiles without a supporting line', () => {
    const { container } = render(<KpiTileSkeleton hasSupportingText={false} />);

    expect(container.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(2);
  });
});

/* Phase 21 (21-04; UI-D5; direction §4 Cards / KPI tiles, the reserved delta position and the 32px sparkline; F-B23). */
describe('KpiTile trend', () => {
  it('shows a fall with ArrowDown and the signed change, never coloured, between the value and the supporting line', () => {
    render(
      <KpiTile
        caption="Critical"
        href="/app/risks?residualRating=Critical"
        supportingText="Released open Risks"
        trend={<KpiTileDelta change={-3} since="October 2025" />}
        value={5}
      />,
    );

    const link = screen.getByRole('link', { name: 'Critical 5 −3 since October 2025 Released open Risks' });
    const delta = within(link).getByText('−3 since October 2025');
    expect(delta).toHaveAttribute('data-slot', 'kpi-tile-delta');
    expect(delta).toHaveClass('text-xs', 'tabular-nums', 'text-foreground-secondary');
    expect(delta.className).not.toMatch(/\b(text-(success|danger|destructive|warning|info|risk)|bg-)/);
    const arrow = delta.querySelector('svg.lucide-arrow-down');
    expect(arrow).toHaveAttribute('aria-hidden', 'true');
    expect(arrow?.getAttribute('class')).not.toMatch(/text-(success|danger|destructive|warning|info|risk)/);

    const value = link.querySelector('[data-slot="kpi-tile-value"]') as Element;
    const supporting = within(link).getByText('Released open Risks');
    expect(value.compareDocumentPosition(delta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(delta.compareDocumentPosition(supporting) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows a rise with ArrowUp and a plus sign', () => {
    render(<KpiTile caption="High" trend={<KpiTileDelta change={2} since="October 2025" />} value={9} />);

    const delta = screen.getByText('+2 since October 2025');
    expect(delta.querySelector('svg.lucide-arrow-up')).toHaveAttribute('aria-hidden', 'true');
  });

  it('shows no change with Equal', () => {
    render(<KpiTile caption="Low" trend={<KpiTileDelta change={0} since="October 2025" />} value={4} />);

    const delta = screen.getByText('No change since October 2025');
    expect(delta.querySelector('svg.lucide-equal')).toHaveAttribute('aria-hidden', 'true');
  });

  it('renders nothing in the slot without a trend, and keeps the tile’s three rows', () => {
    render(<KpiTile caption="Overdue" supportingText="Past a due date" value={3} />);

    const tile = tileFor('Overdue');
    expect(tile.querySelector('[data-slot="kpi-tile-trend"]')).toBeNull();
    expect(tile.children).toHaveLength(3);
  });

  it('keeps the tile’s three rows with a trend, the trend and supporting line sharing the last', () => {
    render(<KpiTile caption="Moderate" supportingText="Released open Risks" trend={<KpiTileDelta change={1} since="October 2025" />} value={6} />);

    const tile = tileFor('Moderate');
    expect(tile.children).toHaveLength(3);
    const slot = tile.querySelector('[data-slot="kpi-tile-trend"]') as Element;
    expect(slot.parentElement).toBe(tile.children[2]);
  });
});

describe('KpiTileSparkline', () => {
  it('is hidden from assistive technology, 32px tall, with one square column per value in the rating’s fg', () => {
    const { container } = render(<KpiTileSparkline tone="risk-critical" values={[2, 4, 0, 1]} />);

    const sparkline = container.querySelector('[data-slot="kpi-tile-sparkline"]') as HTMLElement;
    expect(sparkline).toHaveAttribute('aria-hidden', 'true');
    expect(sparkline).toHaveClass('h-8');
    const columns = Array.from(sparkline.querySelectorAll<HTMLElement>('[data-slot="kpi-tile-sparkline-column"]'));
    expect(columns).toHaveLength(4);
    const marks = columns.map((column) => column.querySelector<HTMLElement>('[data-slot="kpi-tile-sparkline-mark"]'));
    expect(marks.map((mark) => mark?.style.blockSize ?? null)).toEqual(['50%', '100%', null, '25%']);
    for (const mark of marks) if (mark) expect(mark).toHaveClass('bg-risk-critical');
    for (const mark of marks) if (mark) expect(mark.className).not.toMatch(/rounded/);
  });

  it('marks the last column as partial when asked: an unfilled dashed ink outline', () => {
    const { container } = render(<KpiTileSparkline partialLast tone="risk-low" values={[3, 2]} />);

    const marks = Array.from(container.querySelectorAll<HTMLElement>('[data-slot="kpi-tile-sparkline-mark"]'));
    expect(marks[0]).toHaveClass('bg-risk-low');
    expect(marks[1]).toHaveClass('border-dashed', 'border-chart-1');
    expect(marks[1]?.className).not.toMatch(/\bbg-/);
  });

  it('shares a scale when given one', () => {
    const { container } = render(<KpiTileSparkline scaleMax={8} tone="ink" values={[2, 4]} />);

    const marks = Array.from(container.querySelectorAll<HTMLElement>('[data-slot="kpi-tile-sparkline-mark"]'));
    expect(marks.map((mark) => mark.style.blockSize)).toEqual(['25%', '50%']);
    expect(marks[0]).toHaveClass('bg-chart-1');
  });

  /* 21-UI-REVIEW UI-1 (direction §4 Print: chart marks keep their tints with print-color-adjust: exact): every mark,
     filled or partial, keeps its colour on paper, without a new rule in globals.css. */
  it('keeps every mark’s colour in print', () => {
    const { container } = render(<KpiTileSparkline partialLast tone="risk-high" values={[1, 3, 2]} />);

    const marks = Array.from(container.querySelectorAll<HTMLElement>('[data-slot="kpi-tile-sparkline-mark"]'));
    expect(marks).toHaveLength(3);
    for (const mark of marks) expect(mark).toHaveClass('print:[-webkit-print-color-adjust:exact]', 'print:[print-color-adjust:exact]');
  });
});
