import { cn } from '@/lib/utils';

import { HorizontalScrollRegion } from './horizontal-scroll-region';
import { RecordLink } from './record-link';
import { RiskRatingBadge, riskRatingPresentations } from './risk-rating-badge';

/*
 * Phase 21 (21-04; X-69; D-15, D-16; UI-D6 to UI-D8; SC2; 21-UI-SPEC §2.2): counts of Risks by likelihood and
 * consequence, as a native table that is its own data table. Cells are tinted by band, never by count, and carry the
 * band's icon and word, so the matrix reads without colour. Every label, count and href arrives in the props: no axis
 * label is written here. A server module, zod-free; it imports the client scroll region, never a value from a client
 * module. While the compact matrix cannot fit, it scrolls inside a region named `{caption}, scrolls horizontally`.
 */

export type RiskMatrixBand = 'Critical' | 'High' | 'Moderate' | 'Low';

export type RiskMatrixLevel = { label: string; score: number };

export type RiskMatrixCell = {
  likelihood: string;
  consequence: string;
  band: RiskMatrixBand;
  count: number;
  /** The register's list for this position; null when there is nothing to open. */
  href: string | null;
};

export type RiskMatrixAxisCount = { count: number; href: string | null };

export type RiskMatrixProps = {
  side: 'inherent' | 'residual';
  /** The population the matrix counts (`Released open Risks`). */
  scopeCaption: string;
  likelihoods: readonly RiskMatrixLevel[];
  consequences: readonly RiskMatrixLevel[];
  cells: readonly RiskMatrixCell[];
  /** Risks whose position is missing or off the scale, alike, as the server's fold counts them (X-69). */
  offScale: { likelihood: RiskMatrixAxisCount; consequence: RiskMatrixAxisCount; total: number };
};

/* Each band's §3.6 background and foreground, the token classes RiskRatingBadge uses (never a hex value). */
const bandClassNames = {
  Low: { cell: 'bg-risk-low-subtle', fg: 'text-risk-low' },
  Moderate: { cell: 'bg-risk-medium-subtle', fg: 'text-risk-medium' },
  High: { cell: 'bg-risk-high-subtle', fg: 'text-risk-high' },
  Critical: { cell: 'bg-risk-critical-subtle', fg: 'text-risk-critical' },
} as const satisfies Record<RiskMatrixBand, { cell: string; fg: string }>;

const bandKeyOrder: readonly RiskMatrixBand[] = ['Low', 'Moderate', 'High', 'Critical'];
const sideNames = { inherent: 'Inherent', residual: 'Residual' } as const;

const countFormat = new Intl.NumberFormat('en-AU');

function risks(count: number): string {
  return `${countFormat.format(count)} ${count === 1 ? 'Risk' : 'Risks'}`;
}

function levelLabel(level: RiskMatrixLevel): string {
  return `${level.label} (${level.score})`;
}

/** `{n} {Risk|Risks}: likelihood {label}, consequence {label}, {band}`, beginning with the visible count (SC 2.5.3). */
function cellName(cell: RiskMatrixCell): string {
  return `${risks(cell.count)}: likelihood ${cell.likelihood}, consequence ${cell.consequence}, ${cell.band}`;
}

/** `{n} {Risk|Risks} with the {side} {likelihood|consequence} not on the scale`. */
function offScaleName(count: number, side: RiskMatrixProps['side'], axis: 'likelihood' | 'consequence'): string {
  return `${risks(count)} with the ${side} ${axis} not on the scale`;
}

const headClassName = 'px-1 py-2 text-xs font-medium text-foreground-secondary';

/*
 * Direction §4 Print: the band tints print as exact colour, as badges and chart marks do, so the matrix keeps its
 * shading under the browser's default of no background graphics (21-UI-REVIEW UI-1). A utility on the cell, because
 * globals.css takes no new rule in this phase.
 */
const printExactColorClassName = 'print:[-webkit-print-color-adjust:exact] print:[print-color-adjust:exact]';

function MatrixCell({ cell }: { cell: RiskMatrixCell | undefined }) {
  const count = cell?.count ?? 0;
  const band = cell ? bandClassNames[cell.band] : null;
  const presentation = cell ? riskRatingPresentations[cell.band] : null;
  const Icon = presentation?.icon;
  const linked = Boolean(cell?.href) && count > 0;

  return (
    <td
      className={cn(
        'relative h-11 p-2 align-top',
        band ? band.cell : 'bg-surface',
        printExactColorClassName,
        linked && 'focus-within:ring-2 focus-within:ring-ring',
      )}
    >
      <span className="block text-sm font-medium tabular-nums text-foreground" data-slot="risk-matrix-count">
        {linked && cell?.href ? (
          // The link's hit area stretches over the whole cell (07 §4.1's overlay); the ring is drawn on the cell.
          <RecordLink aria-label={cellName(cell)} className="after:absolute after:inset-0 focus-visible:outline-none" href={cell.href}>
            {countFormat.format(count)}
          </RecordLink>
        ) : countFormat.format(count)}
      </span>
      {presentation && band && Icon ? (
        <span className={cn('flex items-center gap-1 text-xs font-medium', band.fg)} data-slot="risk-matrix-band">
          <Icon aria-hidden="true" className="size-3 shrink-0" />
          {/* The compact form shows the icon only; the word stays for assistive technology and the band key. */}
          <span className="sr-only @md:not-sr-only" data-slot="risk-matrix-band-label">{presentation.label}</span>
        </span>
      ) : null}
    </td>
  );
}

function OffScale({ offScale, side }: Pick<RiskMatrixProps, 'offScale' | 'side'>) {
  if (!(offScale.total > 0)) return null;
  const axis = (name: 'likelihood' | 'consequence', value: RiskMatrixAxisCount) =>
    value.href && value.count > 0
      ? <RecordLink aria-label={offScaleName(value.count, side, name)} className="tabular-nums" href={value.href}>{countFormat.format(value.count)}</RecordLink>
      : <span className="tabular-nums">{countFormat.format(value.count)}</span>;

  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm text-foreground" data-slot="risk-matrix-off-scale">
      {/* A plain sum: the register's filters combine with AND, so only each axis has a list equal to its figure (UI-D8). */}
      <p className="tabular-nums">{`${risks(offScale.total)} not on the scale`}</p>
      <p>Likelihood: {axis('likelihood', offScale.likelihood)}</p>
      <p>Consequence: {axis('consequence', offScale.consequence)}</p>
    </div>
  );
}

/**
 * X-69's risk matrix: a caption, a `Likelihood` header over the row headers and a `Consequence` header spanning the
 * five consequence columns, likelihood highest first and consequence lowest first, labelled `{label} ({score})` from
 * the served scale. Below the `@md` container size it takes its compact form: 44px cells with the count and the icon,
 * score-only column headers, the `Consequence:` key and the `Bands` key. Zeros are data, never an empty state.
 */
export function RiskMatrix({ cells, consequences, likelihoods, offScale, scopeCaption, side }: RiskMatrixProps) {
  const caption = `${sideNames[side]} risk matrix: ${scopeCaption}`;
  const rows = [...likelihoods].sort((a, b) => b.score - a.score);
  const columns = [...consequences].sort((a, b) => a.score - b.score);
  const cellAt = (likelihood: string, consequence: string) =>
    cells.find((cell) => cell.likelihood === likelihood && cell.consequence === consequence);
  const consequenceKey = `Consequence: ${columns.map((level) => `${level.score} ${level.label}`).join(' · ')}`;

  return (
    <div className="flex min-w-0 flex-col gap-3 @container" data-slot="risk-matrix">
      <HorizontalScrollRegion label={caption}>
        <table className="w-full table-fixed border-separate border-spacing-0.5 bg-surface text-sm" data-slot="risk-matrix-table">
          <caption className="pb-2 text-left text-sm font-medium text-foreground">{caption}</caption>
          <colgroup>
            <col className="w-20 @md:w-32" />
          </colgroup>
          <colgroup span={columns.length}>
            {columns.map((level) => <col className="w-11 @md:w-auto" key={level.label} />)}
          </colgroup>
          <thead>
            <tr>
              <th className={cn(headClassName, 'text-left align-bottom')} rowSpan={2} scope="col">Likelihood</th>
              <th className={cn(headClassName, 'text-center')} colSpan={columns.length} scope="colgroup">Consequence</th>
            </tr>
            <tr>
              {columns.map((level) => (
                <th className={cn(headClassName, 'whitespace-normal break-words text-center align-bottom')} key={level.label} scope="col">
                  <span aria-hidden="true" className="tabular-nums @md:hidden" data-slot="risk-matrix-score">{level.score}</span>
                  <span className="sr-only @md:not-sr-only" data-slot="risk-matrix-axis-label">{levelLabel(level)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((likelihood) => (
              <tr key={likelihood.label}>
                <th className={cn(headClassName, 'whitespace-normal break-words text-left')} scope="row">{levelLabel(likelihood)}</th>
                {columns.map((consequence) => (
                  <MatrixCell cell={cellAt(likelihood.label, consequence.label)} key={consequence.label} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </HorizontalScrollRegion>
      <p className="text-xs text-foreground-secondary @md:hidden">{consequenceKey}</p>
      <div className="flex flex-wrap items-center gap-2 @md:hidden" data-slot="risk-matrix-bands">
        <span className="text-xs text-foreground-secondary">Bands</span>
        {bandKeyOrder.map((band) => <RiskRatingBadge key={band} rating={band} />)}
      </div>
      <OffScale offScale={offScale} side={side} />
    </div>
  );
}

export type RiskMatrixPairProps = {
  inherent: Omit<RiskMatrixProps, 'side'>;
  residual: Omit<RiskMatrixProps, 'side'>;
};

/** Inherent before residual: side by side from the `@5xl` container size, stacked below it, 24px apart (UI-D7). */
export function RiskMatrixPair({ inherent, residual }: RiskMatrixPairProps) {
  return (
    <div className="@container">
      <div className="grid gap-6 @5xl:grid-cols-2" data-slot="risk-matrix-pair">
        <RiskMatrix {...inherent} side="inherent" />
        <RiskMatrix {...residual} side="residual" />
      </div>
    </div>
  );
}
