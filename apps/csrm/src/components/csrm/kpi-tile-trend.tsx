import { ArrowDownIcon, ArrowUpIcon, EqualIcon } from 'lucide-react';

import { cn } from '@/lib/utils';

import { barChartPartialMarkClassName, barChartToneFillClassNames, type BarChartTone } from './bar-chart';

/*
 * Phase 21 (21-04; UI-D5; X-68; direction §4 Cards / KPI tiles, the delta and the optional 32px sparkline; F-B23;
 * form 15): a tile's trend, passed to KpiTile's `trend` slot. It lives apart from kpi-tile.tsx, a shared first-load
 * module, so its three icons load only where a trend is shown. A server module, zod-free.
 */

const changeFormat = new Intl.NumberFormat('en-AU');

export type KpiTileDeltaProps = {
  /** The latest complete figure minus the first; its sign gives the direction. */
  change: number;
  /** The first month the change is measured from, as a description reads it (`October 2025`). */
  since: string;
};

/** The words of a change: `+{k} since {since}`, `−{k} since {since}` with the minus sign, or `No change since {since}`. */
function deltaText({ change, since }: KpiTileDeltaProps): string {
  if (change === 0) return `No change since ${since}`;
  return `${change > 0 ? '+' : '−'}${changeFormat.format(Math.abs(change))} since ${since}`;
}

/**
 * The delta: `ArrowUp`, `ArrowDown` or `Equal` with the signed change, in `--text-caption` / `--color-text-secondary`.
 * Never coloured: whether more of a rating is good is not knowable from the count (UI-D5).
 */
export function KpiTileDelta(props: KpiTileDeltaProps) {
  const Icon = props.change > 0 ? ArrowUpIcon : props.change < 0 ? ArrowDownIcon : EqualIcon;

  return (
    // A span, so the delta can sit inside the trend panel's h3 as well as in a tile (§2.1).
    <span className="flex items-center gap-1 text-xs tabular-nums text-foreground-secondary" data-slot="kpi-tile-delta">
      <Icon aria-hidden="true" className="size-3 shrink-0" />
      {deltaText(props)}
    </span>
  );
}

export type KpiTileSparklineProps = {
  values: readonly number[];
  /** The last value is an incomplete period, such as the current month to date. */
  partialLast?: boolean;
  /** The rating's fg when the figure is a severity, otherwise ink (§3.14). */
  tone: BarChartTone;
  /** The value a full-height column stands for; defaults to the largest value. */
  scaleMax?: number;
};

function columnShare(value: number, scaleMax: number): string | null {
  if (!(value > 0) || !(scaleMax > 0)) return null;
  return `${Math.round(Math.min(value / scaleMax, 1) * 10_000) / 100}%`;
}

/* Direction §4 Print: chart marks keep their tints in print (21-UI-REVIEW UI-1), without a new rule in globals.css. */
const printExactColorClassName = 'print:[-webkit-print-color-adjust:exact] print:[print-color-adjust:exact]';

/**
 * A 32px sparkline of square columns, hidden from assistive technology: the tile's value and delta are its words. The
 * last column is the partial mark when asked. Columns never animate.
 */
export function KpiTileSparkline({ partialLast = false, scaleMax, tone, values }: KpiTileSparklineProps) {
  const max = scaleMax ?? values.reduce((largest, value) => Math.max(largest, value), 0);

  return (
    <span aria-hidden="true" className="flex h-8 items-end gap-px" data-slot="kpi-tile-sparkline">
      {values.map((value, index) => {
        const share = columnShare(value, max);
        const partial = partialLast && index === values.length - 1;

        return (
          // Values sit in fixed positions (months, oldest first), so the index is the column's identity.
          <span className="flex h-full min-w-0 flex-1 items-end" data-slot="kpi-tile-sparkline-column" key={index}>
            {share ? (
              <span
                className={cn('block w-full min-h-chart-bar-min-length', partial ? barChartPartialMarkClassName : barChartToneFillClassNames[tone], printExactColorClassName)}
                data-slot="kpi-tile-sparkline-mark"
                style={{ blockSize: share }}
              />
            ) : null}
          </span>
        );
      })}
    </span>
  );
}
