import Link from 'next/link';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatMonth, formatPartialMonth } from '@/features/reports/metrics-format';
import { cn } from '@/lib/utils';

import { BarChart, barChartPartialMarkClassName, type BarChartFigureDatum, type BarChartTone } from './bar-chart';
import { tableHeaderMicroClassName } from './data-table-skeleton';
import { HorizontalScrollRegion } from './horizontal-scroll-region';
import { KpiTile, KpiTileStrip } from './kpi-tile';
import { KpiTileDelta, KpiTileSparkline } from './kpi-tile-trend';
import { RecordLink } from './record-link';
import { RiskRatingBadge } from './risk-rating-badge';

/*
 * Phase 21 (21-04; X-68; D-13, D-14, D-16; UI-D1 to UI-D5; 21-UI-SPEC §2.1): open released Risks by residual rating at
 * each month end, as small multiples, never stacked, on one shared scale from zero, with one data table. Every figure,
 * href and count arrives in the props; the chart computes only the shared scale, the deltas and the table's totals.
 * A server module, zod-free; it imports the client scroll region, never a value from a client module.
 */

export type RiskTrendRating = 'Critical' | 'High' | 'Moderate' | 'Low' | 'notRated';

export type RiskTrendPoint = {
  /** The month's first day (`YYYY-MM-01`); points run oldest first. */
  monthStart: string;
  count: number;
  /** The current month, to date. */
  partial: boolean;
  /** What the point opens: the register's live filters for the current month, the point drill-down before it. */
  href: string | null;
};

export type RiskTrendPanel = {
  rating: RiskTrendRating;
  now: { count: number; href: string };
  points: readonly RiskTrendPoint[];
};

export type RiskTrendChartProps = {
  /** The population the chart counts, opening the table's caption (`Released open Risks`). */
  scopeCaption: string;
  /** The first month as a description reads it (`October 2025`), which every delta is measured from. */
  firstMonthLabel: string;
  panels: readonly RiskTrendPanel[];
};

const panelOrder: readonly RiskTrendRating[] = ['Critical', 'High', 'Moderate', 'Low', 'notRated'];

const ratingTones = {
  Critical: 'risk-critical',
  High: 'risk-high',
  Moderate: 'risk-moderate',
  Low: 'risk-low',
  notRated: 'ink',
} as const satisfies Record<RiskTrendRating, BarChartTone>;

const countFormat = new Intl.NumberFormat('en-AU');
/* The column micro-labels: the month alone (`Sept`), at UTC like every served month. */
const monthMicroFormat = new Intl.DateTimeFormat('en-AU', { month: 'short', timeZone: 'UTC' });

function ratingLabel(rating: RiskTrendRating): string {
  return rating === 'notRated' ? 'Not rated' : rating;
}

function risks(count: number): string {
  return `${countFormat.format(count)} ${count === 1 ? 'Risk' : 'Risks'}`;
}

/**
 * `{n} now: {Rating} {Risk|Risks}, released and open`, beginning with the visible `{n} now`, unbroken (SC 2.5.3 Label in
 * Name; 21-UI-SPEC §2.1, pilot amendment 12, P21-E10).
 */
function nowName(rating: RiskTrendRating, count: number): string {
  return `${countFormat.format(count)} now: ${ratingLabel(rating)} ${count === 1 ? 'Risk' : 'Risks'}, released and open`;
}

/** A table cell's name: the current month opens the live register, so reads as `now`; a past month names its point. */
function cellName(rating: RiskTrendRating, point: RiskTrendPoint): string {
  if (point.partial) return nowName(rating, point.count);
  return `${risks(point.count)}: ${ratingLabel(rating)} at the end of ${formatMonth(point.monthStart, 'description')}`;
}

/** The panels to draw, in rating order: `Not rated` only when it is above zero at some point (D-13). */
function visiblePanels(panels: readonly RiskTrendPanel[]): RiskTrendPanel[] {
  return panelOrder.flatMap((rating) => {
    const panel = panels.find((candidate) => candidate.rating === rating);
    if (!panel) return [];
    if (rating === 'notRated' && !panel.points.some((point) => point.count > 0)) return [];
    return [panel];
  });
}

/** The change from the first month to the last complete one; none when no month is complete. */
function panelChange(panel: RiskTrendPanel): number | null {
  const first = panel.points.at(0);
  const lastComplete = [...panel.points].reverse().find((point) => !point.partial);
  return first && lastComplete ? lastComplete.count - first.count : null;
}

function RatingCaption({ rating }: { rating: RiskTrendRating }) {
  return rating === 'notRated'
    ? <span className="text-sm font-medium text-foreground">Not rated</span>
    : <RiskRatingBadge rating={rating} />;
}

function PanelDelta({ change, since }: { change: number | null; since: string }) {
  return change === null ? null : <KpiTileDelta change={change} since={since} />;
}

/*
 * One panel: an h3 holding the rating, the current figure and the delta, then the hidden column chart with a pointer
 * target over each column. A target opens what its table cell opens, out of the tab order and the accessibility tree,
 * because the table is the keyboard path (UI-D4).
 */
function TrendPanel({ firstMonthLabel, panel, scaleMax }: { firstMonthLabel: string; panel: RiskTrendPanel; scaleMax: number }) {
  const tone = ratingTones[panel.rating];
  const data: BarChartFigureDatum[] = panel.points.map((point) => ({
    key: point.monthStart,
    label: monthMicroFormat.format(new Date(`${point.monthStart.slice(0, 10)}T00:00:00.000Z`)),
    labelText: formatMonth(point.monthStart, 'description'),
    value: point.count,
    partial: point.partial,
    tone,
  }));

  return (
    <div className="flex min-w-0 flex-col gap-3" data-slot="risk-trend-panel">
      <h3 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium">
        <RatingCaption rating={panel.rating} />
        <RecordLink aria-label={nowName(panel.rating, panel.now.count)} className="tabular-nums" href={panel.now.href}>
          {`${countFormat.format(panel.now.count)} now`}
        </RecordLink>
        <PanelDelta change={panelChange(panel)} since={firstMonthLabel} />
      </h3>
      <div className="relative @container">
        <BarChart data={data} orientation="column" presentation="figure-with-table" scaleMax={scaleMax} />
        <div aria-hidden="true" className="absolute inset-0 hidden md:@md:flex" data-slot="risk-trend-targets">
          {panel.points.map((point) =>
            point.href ? (
              <Link
                className="min-w-0 flex-1 transition-colors duration-(--duration-micro) ease-standard hover:bg-surface-hover"
                href={point.href}
                key={point.monthStart}
                prefetch={false}
                tabIndex={-1}
              />
            ) : (
              <span className="min-w-0 flex-1" key={point.monthStart} />
            ),
          )}
        </div>
      </div>
    </div>
  );
}

/* Below the @md container size each panel is a tile linking to the register's live filters (§2.1 Phone). */
function TrendTiles({ firstMonthLabel, panels, scaleMax }: { firstMonthLabel: string; panels: readonly RiskTrendPanel[]; scaleMax: number }) {
  return (
    <KpiTileStrip className="grid-cols-1 @md:hidden" data-slot="risk-trend-tiles">
      {panels.map((panel) => (
        <KpiTile
          caption={ratingLabel(panel.rating)}
          captionBadge={panel.rating === 'notRated' ? undefined : <RiskRatingBadge labelled={false} rating={panel.rating} />}
          href={panel.now.href}
          key={panel.rating}
          trend={(
            <>
              <PanelDelta change={panelChange(panel)} since={firstMonthLabel} />
              <KpiTileSparkline
                partialLast={panel.points.at(-1)?.partial ?? false}
                scaleMax={scaleMax}
                tone={ratingTones[panel.rating]}
                values={panel.points.map((point) => point.count)}
              />
            </>
          )}
          value={panel.now.count}
        />
      ))}
    </KpiTileStrip>
  );
}

const headClassName = cn('h-10 whitespace-normal border-b border-border px-2 py-2 align-bottom', tableHeaderMicroClassName);
const stickyClassName = 'sticky left-0 z-10 bg-surface';

/* The trend's one data table: months oldest first, ratings in panel order, then a plain Total (X-10: a sum). */
function TrendTable({ caption, panels }: { caption: string; panels: readonly RiskTrendPanel[] }) {
  const months = panels[0]?.points ?? [];

  return (
    // The region is the table's one scroller (§2.1 phone: the table scrolls inside its named region, never the page).
    <HorizontalScrollRegion className="overflow-x-auto" label={caption}>
      <Table className="border-separate border-spacing-0 text-[length:var(--text-table-size)]" data-slot="risk-trend-table">
        <caption className="sr-only">{caption}</caption>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className={cn(headClassName, stickyClassName, 'pl-0 text-left')} scope="col">Month</TableHead>
            {panels.map((panel) => (
              <TableHead className={cn(headClassName, 'text-right')} key={panel.rating} scope="col">{ratingLabel(panel.rating)}</TableHead>
            ))}
            <TableHead className={cn(headClassName, 'pr-0 text-right')} scope="col">Total</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {months.map((month, row) => {
            const total = panels.reduce((sum, panel) => sum + (panel.points[row]?.count ?? 0), 0);

            return (
              <TableRow className="group hover:bg-transparent" key={month.monthStart}>
                <TableHead
                  className={cn('h-11 whitespace-normal border-b border-border py-2 pl-0 pr-2 text-left font-medium text-foreground group-last:border-b-0', stickyClassName)}
                  scope="row"
                >
                  {month.partial ? formatPartialMonth(month.monthStart) : formatMonth(month.monthStart, 'cell')}
                </TableHead>
                {panels.map((panel) => {
                  const point = panel.points[row];
                  const count = point?.count ?? 0;

                  return (
                    <TableCell className="h-11 border-b border-border px-2 py-2 text-right tabular-nums text-foreground group-last:border-b-0" key={panel.rating}>
                      {point?.href && count > 0
                        ? <RecordLink aria-label={cellName(panel.rating, point)} href={point.href}>{countFormat.format(count)}</RecordLink>
                        : countFormat.format(count)}
                    </TableCell>
                  );
                })}
                <TableCell className="h-11 border-b border-border py-2 pl-2 pr-0 text-right tabular-nums text-foreground group-last:border-b-0">
                  {countFormat.format(total)}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </HorizontalScrollRegion>
  );
}

/**
 * X-68's trend by rating: four panels, Critical to Low, then `Not rated` only when it is above zero at some point; two
 * to a row from the `@3xl` container size, one below it; tiles with sparklines below `@md`; then one table. Zeros are
 * data, never an empty state.
 */
export function RiskTrendChart({ firstMonthLabel, panels, scopeCaption }: RiskTrendChartProps) {
  const shown = visiblePanels(panels);
  const scaleMax = shown.reduce((largest, panel) => panel.points.reduce((max, point) => Math.max(max, point.count), largest), 0);
  const partial = shown.some((panel) => panel.points.some((point) => point.partial));
  const caption = `${scopeCaption}: open released Risks by residual rating at the end of each month`;

  return (
    <div className="flex min-w-0 flex-col gap-6 @container" data-slot="risk-trend-chart">
      <div className="hidden gap-6 @md:grid @3xl:grid-cols-2" data-slot="risk-trend-panels">
        {shown.map((panel) => (
          <TrendPanel firstMonthLabel={firstMonthLabel} key={panel.rating} panel={panel} scaleMax={scaleMax} />
        ))}
      </div>
      <TrendTiles firstMonthLabel={firstMonthLabel} panels={shown} scaleMax={scaleMax} />
      {partial ? (
        // Once per chart at every width: the phone tiles' sparklines draw the partial mark too (21-UI-REVIEW, Pillar 2).
        <p className="flex items-center gap-2 text-xs text-foreground-secondary" data-slot="risk-trend-legend">
          <span aria-hidden="true" className={cn('size-3 shrink-0', barChartPartialMarkClassName)} />
          Current month to date
        </p>
      ) : null}
      <TrendTable caption={caption} panels={shown} />
    </div>
  );
}
