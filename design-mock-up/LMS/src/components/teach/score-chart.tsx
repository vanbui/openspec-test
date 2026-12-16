'use client';

import * as React from 'react';
import { Segmented } from '@/components/ui/field';
import { plural } from '@/lib/format';

/*
  Score distribution: ten bins of 10%, one series, so no legend (the
  heading names it). Drawn at the container's real width so labels stay
  at their true size; a table view carries the same numbers.
*/

export function binsOf(scores: number[]) {
  const bins = Array.from({ length: 10 }, (_, i) => ({ from: i * 10, to: i === 9 ? 100 : i * 10 + 9, n: 0 }));
  for (const s of scores) bins[Math.min(9, Math.floor(s / 10))].n += 1;
  return bins;
}

const rangeText = (b: { from: number; to: number }) => `${b.from}–${b.to}%`;

function useWidth<T extends HTMLElement>() {
  const ref = React.useRef<T | null>(null);
  const [w, setW] = React.useState(0);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setW(el.clientWidth));
    });
    ro.observe(el);
    setW(el.clientWidth);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);
  return [ref, w] as const;
}

export function ScoreDistribution({ scores }: { scores: number[] }) {
  const [view, setView] = React.useState<'chart' | 'table'>('chart');
  const bins = binsOf(scores);
  return (
    <div>
      <div className="mb-3 flex justify-end">
        <Segmented
          size="sm"
          ariaLabel="Show the distribution as"
          value={view}
          onValueChange={setView}
          options={[
            { value: 'chart', label: 'Chart' },
            { value: 'table', label: 'Table' },
          ]}
        />
      </div>
      {view === 'chart' ? <Chart bins={bins} total={scores.length} /> : <BinTable bins={bins} />}
    </div>
  );
}

function Chart({ bins, total }: { bins: ReturnType<typeof binsOf>; total: number }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = React.useState<number | null>(null);
  const H = 220;
  const pad = { l: 28, r: 8, t: 18, b: 34 };
  const maxN = Math.max(1, ...bins.map((b) => b.n));
  const step = maxN <= 5 ? 1 : maxN <= 10 ? 2 : 5;
  const top = Math.ceil(maxN / step) * step;
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step);
  const plotW = Math.max(0, width - pad.l - pad.r);
  const plotH = H - pad.t - pad.b;
  const band = plotW / 10;
  const barW = Math.min(24, Math.max(8, band - 10));
  const y = (n: number) => pad.t + plotH - (n / top) * plotH;
  const narrow = band < 44;

  const summary = bins
    .filter((b) => b.n)
    .map((b) => `${rangeText(b)}: ${b.n}`)
    .join(', ');

  return (
    <figure className="m-0">
      <div ref={ref} className="relative w-full">
        {width > 0 ? (
          <svg
            width={width}
            height={H}
            viewBox={`0 0 ${width} ${H}`}
            role="img"
            aria-label={`Score distribution for ${plural(total, 'submission')}. ${summary || 'No scores yet.'}`}
            className="block"
            onMouseLeave={() => setHover(null)}
          >
            {ticks.map((v) => (
              <g key={v}>
                <line x1={pad.l} x2={width - pad.r} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth={1} />
                <text
                  x={pad.l - 8}
                  y={y(v) + 3.5}
                  textAnchor="end"
                  fontSize={10}
                  fill="var(--muted)"
                  fontFamily="var(--font-geist-mono)"
                >
                  {v}
                </text>
              </g>
            ))}
            {bins.map((b, i) => {
              const cx = pad.l + band * i + band / 2;
              const h = (b.n / top) * plotH;
              const x = cx - barW / 2;
              const yTop = pad.t + plotH - h;
              const r = Math.min(4, h);
              return (
                <g key={b.from} onMouseEnter={() => setHover(i)}>
                  {/* Hit target: the whole band, bigger than the bar */}
                  <rect
                    x={pad.l + band * i}
                    y={pad.t}
                    width={band}
                    height={plotH}
                    fill={hover === i ? 'var(--hover)' : 'transparent'}
                  />
                  {b.n ? (
                    <path
                      d={`M${x},${pad.t + plotH} V${yTop + r} Q${x},${yTop} ${x + r},${yTop} H${x + barW - r} Q${x + barW},${yTop} ${x + barW},${yTop + r} V${pad.t + plotH} Z`}
                      fill="var(--accent)"
                    />
                  ) : null}
                  {b.n ? (
                    <text
                      x={cx}
                      y={yTop - 5}
                      textAnchor="middle"
                      fontSize={11}
                      fill="var(--ink)"
                      fontFamily="var(--font-geist-mono)"
                    >
                      {b.n}
                    </text>
                  ) : null}
                  {!narrow || i % 2 === 0 ? (
                    <text
                      x={narrow ? pad.l + band * i : cx}
                      y={H - pad.b + 16}
                      textAnchor={narrow ? 'start' : 'middle'}
                      fontSize={10}
                      fill="var(--muted)"
                      fontFamily="var(--font-geist-mono)"
                    >
                      {narrow ? `${b.from}%` : `${b.from}–${b.to}`}
                    </text>
                  ) : null}
                </g>
              );
            })}
            <line x1={pad.l} x2={width - pad.r} y1={pad.t + plotH} y2={pad.t + plotH} stroke="var(--line-strong)" strokeWidth={1} />
            <text x={width - pad.r} y={H - 4} textAnchor="end" fontSize={10} fill="var(--muted)">
              Score (%)
            </text>
          </svg>
        ) : (
          <div style={{ height: H }} />
        )}
        {hover != null && width > 0 ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md bg-ink px-2 py-1 text-xs text-paper"
            style={{
              left: Math.min(Math.max(pad.l + band * hover + band / 2, 60), width - 60),
              top: Math.max(y(bins[hover].n) - 10, 24),
            }}
          >
            {rangeText(bins[hover])}: {plural(bins[hover].n, 'student')}
          </div>
        ) : null}
      </div>
      <figcaption className="mt-1 text-xs text-muted">Students per 10% score band. Choose Table for the exact counts.</figcaption>
    </figure>
  );
}

function BinTable({ bins }: { bins: ReturnType<typeof binsOf> }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-card">
      <table className="w-full border-collapse text-[0.8125rem]">
        <caption className="sr-only">Score distribution</caption>
        <thead>
          <tr className="border-b border-line">
            <th scope="col" className="h-10 px-4 text-left font-mono text-[0.6875rem] font-normal uppercase tracking-[0.08em] text-muted">
              Score range
            </th>
            <th scope="col" className="h-10 px-4 text-right font-mono text-[0.6875rem] font-normal uppercase tracking-[0.08em] text-muted">
              Students
            </th>
          </tr>
        </thead>
        <tbody>
          {bins.map((b) => (
            <tr key={b.from} className="border-b border-line last:border-0">
              <th scope="row" className="h-9 px-4 text-left font-normal text-ink-2">
                {rangeText(b)}
              </th>
              <td className="tabular h-9 px-4 text-right font-mono text-ink">{b.n}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
