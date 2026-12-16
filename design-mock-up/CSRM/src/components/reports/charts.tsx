'use client';

import * as React from 'react';
import Link from 'next/link';
import { cn } from '@/lib/cn';

/*
  Report figures. Inline SVG sized to its container (measured, so text stays
  crisp), drawn only with the app's tone variables so light, dark and print
  all hold. Segments are separated by a hairline of the card colour, values
  are written on the figure, and every figure has a table of the same numbers
  below it — the table is where the counts link to their records.
*/

export type Series = { key: string; label: string; color: string; /** Hatched, so neighbours with close hues stay apart */ hatch?: boolean };

/* Diagonal hatch in the card colour, laid over a segment */
function Hatch({ id }: { id: string }) {
  return (
    <defs>
      <pattern id={id} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width={2} height={5} fill="var(--card)" opacity={0.6} />
      </pattern>
    </defs>
  );
}
const useHatchId = () => `hatch-${React.useId().replace(/[^a-zA-Z0-9]/g, '')}`;
export type Datum = { key: string; label: string; sublabel?: string; values: Record<string, number> };

function useWidth<T extends HTMLElement>() {
  const ref = React.useRef<T>(null);
  const [w, setW] = React.useState(0);
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth);
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

function niceTicks(max: number) {
  if (max <= 0) return [0, 1];
  if (max <= 6) return Array.from({ length: max + 1 }, (_, i) => i);
  /* Whole-number steps (these are counts and days), at most five intervals */
  const mag = Math.max(1, 10 ** Math.floor(Math.log10(max / 5)));
  const step = [1, 2, 5, 10, 20].map((m) => m * mag).find((s) => Math.ceil(max / s) <= 5)!;
  const top = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let v = 0; v <= top; v += step) out.push(v);
  return out;
}

const mono = { fontFamily: 'var(--font-geist-mono), ui-monospace, monospace' } as React.CSSProperties;

export function Legend({ series, className }: { series: Series[]; className?: string }) {
  return (
    <ul className={cn('flex flex-wrap gap-x-4 gap-y-1.5', className)} aria-label="Legend">
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5 text-xs text-ink-2">
          <span
            aria-hidden="true"
            className="size-2.5 rounded-[3px]"
            style={{
              backgroundColor: s.color,
              backgroundImage: s.hatch ? 'repeating-linear-gradient(135deg, transparent 0 2px, color-mix(in srgb, var(--card) 60%, transparent) 2px 3.5px)' : undefined,
            }}
          />
          {s.label}
        </li>
      ))}
    </ul>
  );
}

/* ---------- Horizontal stacked bars ---------- */

export function HBars({
  data,
  series,
  label,
  labelWidth = 132,
  unit,
}: {
  data: Datum[];
  series: Series[];
  /** Accessible summary of what the figure shows */
  label: string;
  labelWidth?: number;
  unit?: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const hatchId = useHatchId();
  const row = 30;
  const barH = 16;
  const top = 4;
  const axis = 22;
  const totals = data.map((d) => series.reduce((s, x) => s + (d.values[x.key] ?? 0), 0));
  const ticks = niceTicks(Math.max(1, ...totals));
  const max = ticks[ticks.length - 1];
  const lw = width < 420 ? Math.min(labelWidth, 104) : labelWidth;
  const plotW = Math.max(40, width - lw - 36);
  const x = (v: number) => (v / max) * plotW;
  const h = top + data.length * row + axis;
  const maxChars = Math.floor((lw - 10) / 6.4);
  return (
    <div ref={ref} className="w-full">
      {width ? (
        <svg width={width} height={h} role="img" aria-label={label} className="block overflow-visible">
          <Hatch id={hatchId} />
          {ticks.map((t) => (
            <g key={t} transform={`translate(${lw + x(t)},0)`}>
              <line y1={top - 2} y2={top + data.length * row} stroke="var(--line)" strokeWidth={1} />
              <text y={top + data.length * row + 15} textAnchor="middle" fontSize={10.5} fill="var(--muted)" style={mono}>
                {t}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            let acc = 0;
            const y = top + i * row + (row - barH) / 2;
            const name = d.label.length > maxChars ? `${d.label.slice(0, maxChars - 1)}…` : d.label;
            return (
              <g key={d.key}>
                <text x={lw - 10} y={y + barH / 2} dominantBaseline="central" textAnchor="end" fontSize={12} fill="var(--ink-2)">
                  <title>{d.label}</title>
                  {name}
                </text>
                {series.map((s) => {
                  const v = d.values[s.key] ?? 0;
                  if (!v) return null;
                  const x0 = lw + x(acc);
                  acc += v;
                  return (
                    <g key={s.key}>
                      <rect x={x0} y={y} width={Math.max(2, x(v))} height={barH} rx={3} fill={s.color} stroke="var(--card)" strokeWidth={1.5} />
                      {s.hatch ? <rect x={x0} y={y} width={Math.max(2, x(v))} height={barH} rx={3} fill={`url(#${hatchId})`} /> : null}
                    </g>
                  );
                })}
                <text x={lw + x(totals[i]) + 6} y={y + barH / 2} dominantBaseline="central" fontSize={11} fill="var(--ink)" style={mono}>
                  {totals[i]}
                  {unit ? ` ${unit}` : ''}
                </text>
              </g>
            );
          })}
        </svg>
      ) : (
        <div style={{ height: h }} />
      )}
    </div>
  );
}

/* ---------- Columns: stacked or grouped ---------- */

export function Columns({
  data,
  series,
  label,
  mode = 'stack',
  height = 220,
  minColumn = 34,
}: {
  data: Datum[];
  series: Series[];
  label: string;
  mode?: 'stack' | 'group';
  height?: number;
  minColumn?: number;
}) {
  const [ref, measured] = useWidth<HTMLDivElement>();
  const hatchId = useHatchId();
  const left = 30;
  const bottom = data.some((d) => d.sublabel) ? 38 : 26;
  const topPad = 18;
  const width = Math.max(measured, left + data.length * minColumn + 8);
  const plotW = width - left - 8;
  const plotH = height - bottom - topPad;
  const colW = plotW / data.length;
  const totals = data.map((d) => series.reduce((s, x) => s + (d.values[x.key] ?? 0), 0));
  const peak = mode === 'stack' ? Math.max(1, ...totals) : Math.max(1, ...data.flatMap((d) => series.map((s) => d.values[s.key] ?? 0)));
  const ticks = niceTicks(peak);
  const max = ticks[ticks.length - 1];
  const y = (v: number) => topPad + plotH - (v / max) * plotH;
  const barW = Math.min(mode === 'stack' ? 28 : 14, (colW - 10) / (mode === 'stack' ? 1 : series.length));
  return (
    <div ref={ref} className="scroll-quiet w-full overflow-x-auto">
      {measured ? (
        <svg width={width} height={height} role="img" aria-label={label} className="block">
          <Hatch id={hatchId} />
          {ticks.map((t) => (
            <g key={t}>
              <line x1={left} x2={width - 4} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
              <text x={left - 8} y={y(t)} dominantBaseline="central" textAnchor="end" fontSize={10.5} fill="var(--muted)" style={mono}>
                {t}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const cx = left + colW * i + colW / 2;
            let acc = 0;
            return (
              <g key={d.key}>
                {mode === 'stack'
                  ? series.map((s) => {
                      const v = d.values[s.key] ?? 0;
                      if (!v) return null;
                      const y1 = y(acc + v);
                      const hh = y(acc) - y1;
                      acc += v;
                      return (
                        <g key={s.key}>
                          <rect x={cx - barW / 2} y={y1} width={barW} height={Math.max(2, hh)} rx={3} fill={s.color} stroke="var(--card)" strokeWidth={1.5} />
                          {s.hatch ? <rect x={cx - barW / 2} y={y1} width={barW} height={Math.max(2, hh)} rx={3} fill={`url(#${hatchId})`} /> : null}
                        </g>
                      );
                    })
                  : series.map((s, si) => {
                      const v = d.values[s.key] ?? 0;
                      const bx = cx - (barW * series.length) / 2 + si * barW;
                      return v ? (
                        <g key={s.key}>
                          <rect x={bx + 1} y={y(v)} width={barW - 2} height={Math.max(2, y(0) - y(v))} rx={2.5} fill={s.color} />
                          <text x={bx + barW / 2} y={y(v) - 5} textAnchor="middle" fontSize={10} fill="var(--ink-2)" style={mono}>
                            {v}
                          </text>
                        </g>
                      ) : null;
                    })}
                {mode === 'stack' && totals[i] ? (
                  <text x={cx} y={y(totals[i]) - 5} textAnchor="middle" fontSize={10.5} fill="var(--ink)" style={mono}>
                    {totals[i]}
                  </text>
                ) : null}
                <text x={cx} y={height - bottom + 15} textAnchor="middle" fontSize={11} fill="var(--ink-2)">
                  {d.label}
                </text>
                {d.sublabel ? (
                  <text x={cx} y={height - bottom + 29} textAnchor="middle" fontSize={10} fill="var(--muted)" style={mono}>
                    {d.sublabel}
                  </text>
                ) : null}
              </g>
            );
          })}
          <line x1={left} x2={width - 4} y1={y(0)} y2={y(0)} stroke="var(--line-strong)" strokeWidth={1} />
        </svg>
      ) : (
        <div style={{ height }} />
      )}
    </div>
  );
}

/* ---------- Median with the longest wait marked ---------- */

export function RangeBars({
  rows,
  label,
  unit = 'd',
}: {
  rows: { key: string; label: string; median: number | null; longest: number | null; color: string }[];
  label: string;
  unit?: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const row = 40;
  const lw = width < 420 ? 100 : 132;
  const plotW = Math.max(40, width - lw - 70);
  const ticks = niceTicks(Math.max(1, ...rows.map((r) => r.longest ?? 0)));
  const max = ticks[ticks.length - 1];
  const x = (v: number) => (v / max) * plotW;
  const h = rows.length * row + 24;
  return (
    <div ref={ref} className="w-full">
      {width ? (
        <svg width={width} height={h} role="img" aria-label={label} className="block overflow-visible">
          {ticks.map((t) => (
            <g key={t} transform={`translate(${lw + x(t)},0)`}>
              <line y1={0} y2={rows.length * row} stroke="var(--line)" />
              <text y={rows.length * row + 15} textAnchor="middle" fontSize={10.5} fill="var(--muted)" style={mono}>
                {t}
              </text>
            </g>
          ))}
          {rows.map((r, i) => {
            const cy = i * row + row / 2;
            return (
              <g key={r.key}>
                <text x={lw - 10} y={cy} dominantBaseline="central" textAnchor="end" fontSize={12} fill="var(--ink-2)">
                  {r.label}
                </text>
                {r.median !== null ? (
                  <>
                    {r.longest !== null ? (
                      <line x1={lw + x(r.median)} x2={lw + x(r.longest)} y1={cy} y2={cy} stroke="var(--line-strong)" strokeWidth={2} strokeDasharray="2 3" />
                    ) : null}
                    <rect x={lw} y={cy - 8} width={Math.max(3, x(r.median))} height={16} rx={3} fill={r.color} />
                    {r.longest !== null ? (
                      <circle cx={lw + x(r.longest)} cy={cy} r={4.5} fill="var(--card)" stroke="var(--ink-2)" strokeWidth={2} />
                    ) : null}
                    <text x={lw + x(r.longest ?? r.median) + 10} y={cy} dominantBaseline="central" fontSize={11} fill="var(--ink)" style={mono}>
                      {r.median}
                      {unit} · {r.longest}
                      {unit}
                    </text>
                  </>
                ) : (
                  <text x={lw} y={cy} dominantBaseline="central" fontSize={11} fill="var(--muted)">
                    None finished yet
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      ) : (
        <div style={{ height: h }} />
      )}
    </div>
  );
}

/* ---------- The numbers behind a figure ---------- */

export type Cell = { n: number; href?: string; text?: string };

export function CountTable({
  caption,
  rowHeader,
  columns,
  rows,
  total,
  className,
}: {
  caption: string;
  rowHeader: string;
  columns: { key: string; label: string; color?: string }[];
  rows: { key: string; label: React.ReactNode; cells: Record<string, Cell> }[];
  total?: { label: string; cells: Record<string, Cell> };
  className?: string;
}) {
  const cell = (c: Cell | undefined, strong?: boolean) => {
    if (!c) return <span className="text-faint">—</span>;
    const text = c.text ?? c.n.toLocaleString('en-AU');
    if (c.href && c.n > 0)
      return (
        <Link href={c.href} className={cn('link tabular', strong && 'font-medium')}>
          {text}
        </Link>
      );
    return <span className={cn('tabular', c.n === 0 ? 'text-muted' : 'text-ink', strong && 'font-medium')}>{text}</span>;
  };
  return (
    <div className={cn('scroll-quiet overflow-x-auto rounded-2xl border border-line bg-card', className)}>
      <table className="w-full border-collapse text-[0.8125rem]">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line">
            <th scope="col" className="h-10 whitespace-nowrap px-4 text-left font-mono text-[0.6875rem] font-normal uppercase tracking-[0.08em] text-muted">
              {rowHeader}
            </th>
            {columns.map((c) => (
              <th key={c.key} scope="col" className="h-10 whitespace-nowrap px-4 text-right font-mono text-[0.6875rem] font-normal uppercase tracking-[0.08em] text-muted">
                <span className="inline-flex items-center gap-1.5">
                  {c.color ? <span aria-hidden="true" className="size-2 rounded-[2px]" style={{ backgroundColor: c.color }} /> : null}
                  {c.label}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-b border-line last:border-0">
              <th scope="row" className="h-10 whitespace-nowrap px-4 text-left font-normal text-ink">
                {r.label}
              </th>
              {columns.map((c) => (
                <td key={c.key} className="h-10 px-4 text-right">
                  {cell(r.cells[c.key])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {total ? (
          <tfoot>
            <tr className="border-t border-line-strong">
              <th scope="row" className="h-10 px-4 text-left font-medium text-ink">
                {total.label}
              </th>
              {columns.map((c) => (
                <td key={c.key} className="h-10 px-4 text-right">
                  {cell(total.cells[c.key], true)}
                </td>
              ))}
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}

/* Figure frame: the chart, its legend and a one-line reading of it */
export function Figure({
  children,
  legend,
  note,
  className,
}: {
  children: React.ReactNode;
  legend?: React.ReactNode;
  note?: React.ReactNode;
  className?: string;
}) {
  return (
    <figure className={cn('rise rounded-2xl border border-line bg-card p-4 sm:p-5', className)}>
      {legend ? <div className="mb-4">{legend}</div> : null}
      {children}
      {note ? <figcaption className="mt-3 border-t border-line pt-3 text-xs text-ink-2">{note}</figcaption> : null}
    </figure>
  );
}
