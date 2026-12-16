'use client';

import * as React from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';
import { ratingBg, ratingFg, ratingOrder } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Segmented, Switch } from '@/components/ui/field';
import { consequenceLabels, likelihoodLabels, ratingFor } from '@/lib/domain';
import type { Level, Risk } from '@/lib/types';
import { cellWords, cols, drop, keyOf, levels, markSize, moved, place, posOf, ratingAt, trail, type Cell, type Geom, type Mode } from './risk-map-layout';
import { RatingShape } from './risk-map-token';
import styles from './risk-map.module.css';

const micro = 'font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted';
const modeWords = { before: 'before controls', after: 'after controls' } as const;

/*
  The register's instrument: the 5 by 5 matrix with every risk in view as a
  mark in its cell. Each risk has two cells (before and after controls); the
  switch sends the marks from one to the other, and a trail shows the move.
  Cells filter the list, marks select a risk. The list beside it is the
  complete equivalent.
*/
export function RiskMap({
  risks,
  mode,
  onModeChange,
  every,
  onEveryChange,
  lit,
  onLit,
  selected,
  onSelect,
  cell,
  onCell,
  inCell,
  open,
  onOpenChange,
  className,
}: {
  /** Risks in the current view, search and filters */
  risks: Risk[];
  mode: Mode;
  onModeChange: (m: Mode) => void;
  every: boolean;
  onEveryChange: (v: boolean) => void;
  lit: string | null;
  onLit: (id: string | null) => void;
  selected: string | null;
  onSelect: (id: string | null) => void;
  /** The cell the list is filtered to, and which position it was chosen in */
  cell: (Cell & { basis: Mode }) | null;
  onCell: (cell: Cell | null) => void;
  /** Ids inside the chosen cell; the rest dim */
  inCell: Set<string> | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  className?: string;
}) {
  const bodyId = React.useId();
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const cellEls = React.useRef<Record<string, HTMLTableCellElement | null>>({});
  const [geom, setGeom] = React.useState<Geom | null>(null);
  const [travel, setTravel] = React.useState(false);
  /* Phones: cells are the touch targets, so the marks are shown but not operable */
  const [small, setSmall] = React.useState(false);
  /* Once, on arrival: marks start where the risks were before controls and travel to where they are */
  const [intro, setIntro] = React.useState(mode === 'after');
  const timer = React.useRef<number | undefined>(undefined);

  /* Measure the cells so marks and trails can be placed in pixels */
  React.useLayoutEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const measure = () => {
      const o = wrap.getBoundingClientRect();
      if (!o.width) return;
      setSmall(window.matchMedia('(max-width: 639.98px)').matches);
      const next: Geom = {};
      for (const [key, el] of Object.entries(cellEls.current)) {
        if (!el) continue;
        const r = el.getBoundingClientRect();
        next[key] = { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height };
      }
      setGeom((g) => (g && Object.keys(next).every((k) => g[k] && Math.abs(g[k].x - next[k].x) + Math.abs(g[k].y - next[k].y) + Math.abs(g[k].w - next[k].w) + Math.abs(g[k].h - next[k].h) < 0.5) ? g : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);
  React.useEffect(() => () => window.clearTimeout(timer.current), []);

  const ready = !!geom;
  React.useEffect(() => {
    if (!ready || !intro) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setIntro(false);
      return;
    }
    const t = window.setTimeout(() => {
      setTravel(true);
      setIntro(false);
      timer.current = window.setTimeout(() => setTravel(false), 1000);
    }, 350);
    return () => window.clearTimeout(t);
  }, [ready, intro]);
  const shown: Mode = intro ? 'before' : mode;

  const ordered = React.useMemo(() => [...risks].sort((a, b) => a.number.localeCompare(b.number)), [risks]);
  const mark = geom ? markSize(geom) : 20;
  const layout = React.useMemo(
    () => (geom ? { before: place(ordered, geom, 'before', mark), after: place(ordered, geom, 'after', mark) } : null),
    [ordered, geom, mark],
  );

  const switchMode = (next: Mode) => {
    if (next === mode) return;
    setIntro(false);
    window.clearTimeout(timer.current);
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTravel(true);
      timer.current = window.setTimeout(() => setTravel(false), 1000);
    }
    onModeChange(next);
  };

  /* On small screens the list is below the map: dock the matrix at the top so both show */
  const dock = React.useRef(false);
  const pickCell = (c: Cell | null) => {
    dock.current = !!c && window.matchMedia('(max-width: 1023.98px)').matches;
    onCell(c);
  };
  const cellKey = cell ? keyOf(cell) : '';
  React.useEffect(() => {
    if (!dock.current || !cellKey) return;
    dock.current = false;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    wrapRef.current?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
  }, [cellKey]);

  const count = (c: Cell) => risks.filter((k) => keyOf(posOf(k, mode)) === keyOf(c)).length;
  const strong = [...new Set([selected, lit])].filter((id): id is string => !!id && ordered.some((k) => k.id === id));
  const focus = ordered.find((k) => k.id === (lit ?? selected)) ?? null;

  const lower = risks.filter((k) => drop(k) > 0).length;
  const higher = risks.filter((k) => drop(k) < 0).length;
  const same = risks.length - lower - higher;
  const summary = risks.length
    ? [lower ? `${lower} lower after controls` : '', same ? `${same} unchanged` : '', higher ? `${higher} higher` : ''].filter(Boolean).join(' · ')
    : 'No risks in this view';

  const cw = geom?.['1-1']?.w ?? 0;
  const twoTier = cw > 0 && cw < 104;

  return (
    <section
      aria-label="Risk map"
      className={cn('min-w-0 rounded-2xl border border-line bg-card p-3 xl:p-4', className)}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && selected) onSelect(null);
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className={cn(micro, 'lg:sr-only')}>Risk map</h2>
        <Button size="sm" variant="ghost" aria-expanded={open} aria-controls={bodyId} onClick={() => onOpenChange(!open)} className="-my-1 -mr-1 lg:hidden">
          {open ? 'Hide map' : 'Show map'}
          <ChevronDown aria-hidden="true" className={cn('transition-[rotate] duration-[250ms] ease-[var(--ease-out)]', open && 'rotate-180')} />
        </Button>
      </div>

      <div id={bodyId} className={cn(!open && 'max-lg:hidden')}>
        <a href="#risk-list" className="sr-only rounded-full bg-card px-3 py-1 text-xs text-ink focus:not-sr-only focus:absolute focus:z-30">
          Skip the map
        </a>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 max-lg:mt-3">
          <Segmented
            ariaLabel="Position shown"
            value={mode}
            onValueChange={switchMode}
            options={[
              { value: 'before', label: 'Before controls' },
              { value: 'after', label: 'After controls' },
            ]}
          />
          <Switch checked={every} onCheckedChange={onEveryChange} label="Show every move" />
        </div>

        <div ref={wrapRef} className="relative isolate mt-4 scroll-mt-[4.5rem]">
          <table className="-m-[3px] w-[calc(100%+6px)] table-fixed border-separate border-spacing-[3px]">
            <caption className="sr-only">
              Risk matrix, {modeWords[mode]}: likelihood by consequence. {risks.length} risk{risks.length === 1 ? '' : 's'}. Choose a cell to filter the list.
            </caption>
            <colgroup>
              <col className="w-16" />
              <col span={5} />
            </colgroup>
            <thead className="sr-only">
              <tr>
                <th scope="col">Likelihood</th>
                {cols.map((c) => (
                  <th key={c} scope="col">
                    {consequenceLabels[c - 1]} consequence
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {levels.map((l) => (
                <tr key={l}>
                  <th scope="row" className="w-16 pr-1.5 text-right align-middle font-mono text-[0.6875rem] font-normal uppercase leading-tight tracking-[0.04em] text-muted">
                    {likelihoodLabels[l - 1]}
                    <span className="sr-only"> likelihood</span>
                  </th>
                  {cols.map((c) => {
                    const n = count({ l, c });
                    const rating = ratingFor(l, c);
                    const isSel = !!cell && cell.basis === mode && cell.l === l && cell.c === c;
                    const label = `${n} risk${n === 1 ? '' : 's'}: ${likelihoodLabels[l - 1]} likelihood, ${consequenceLabels[c - 1]} consequence, ${rating}`;
                    const box = 'block aspect-square max-h-[5.5rem] w-full rounded-md';
                    return (
                      <td
                        key={c}
                        ref={(el) => {
                          cellEls.current[`${l}-${c}`] = el;
                        }}
                        className="p-0"
                      >
                        {n ? (
                          <button
                            type="button"
                            aria-label={label}
                            aria-pressed={isSel}
                            onClick={() => pickCell(isSel ? null : { l, c })}
                            style={{ backgroundColor: ratingBg[rating], color: ratingFg[rating] }}
                            className={cn(
                              box,
                              'relative hover:ring-1 hover:ring-inset hover:ring-current/40 focus-visible:z-[1]',
                              isSel && 'z-[1] ring-2 ring-accent ring-offset-2 ring-offset-card hover:ring-2 hover:ring-accent hover:ring-offset-2',
                            )}
                          />
                        ) : (
                          <span role="img" aria-label={label} style={{ backgroundColor: ratingBg[rating] }} className={cn(box, 'opacity-50')} />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>

          {layout ? (
            <>
              {/* Trails: where each risk was before controls, to where it is after */}
              <svg aria-hidden="true" className="pointer-events-none absolute inset-0 z-[2] size-full overflow-visible">
                {every
                  ? ordered
                      .filter((k) => moved(k) && !strong.includes(k.id))
                      .map((k, i) => {
                        const t = trail(layout.before.at[k.id], layout.after.at[k.id], mark);
                        if (!t) return null;
                        return (
                          <g key={k.id} className={cn('text-ink-2', inCell && !inCell.has(k.id) ? 'opacity-20' : 'opacity-50')} style={{ '--d': `${Math.min(i * 30, 360)}ms` } as React.CSSProperties}>
                            {t.line ? <line x1={t.sx} y1={t.sy} x2={t.ex} y2={t.ey} pathLength={1} stroke="currentColor" strokeWidth={1.25} className={styles.draw} /> : null}
                            <path d="M0,0 L-6,-3 L-6,3 Z" fill="currentColor" transform={`translate(${t.tx} ${t.ty}) rotate(${t.deg})`} className={styles.head} />
                          </g>
                        );
                      })
                  : null}
                {strong.map((id) => {
                  const k = ordered.find((x) => x.id === id)!;
                  const a = layout.before.at[id];
                  const b = layout.after.at[id];
                  const t = moved(k) ? trail(a, b, mark) : null;
                  return (
                    <g key={id} className="text-ink">
                      {t ? (
                        <>
                          <circle cx={t.x1} cy={t.y1} r={mark / 2 - 0.75} fill="none" stroke="currentColor" strokeWidth={1.25} strokeDasharray="2 2.5" />
                          <circle cx={t.x2} cy={t.y2} r={mark / 2 - 0.75} fill="none" stroke="currentColor" strokeWidth={1.25} strokeDasharray="2 2.5" />
                          {t.line ? <line x1={t.sx} y1={t.sy} x2={t.ex} y2={t.ey} pathLength={1} stroke="currentColor" strokeWidth={1.75} className={every ? undefined : styles.draw} /> : null}
                          <path d="M0,0 L-7,-3.5 L-7,3.5 Z" fill="currentColor" transform={`translate(${t.tx} ${t.ty}) rotate(${t.deg})`} className={every ? undefined : styles.head} />
                        </>
                      ) : null}
                    </g>
                  );
                })}
              </svg>

              {layout[shown].more.map((m) => {
                const [l, c] = m.key.split('-').map(Number) as [Level, Level];
                return (
                  <span
                    key={m.key}
                    aria-hidden="true"
                    style={{ transform: `translate(${m.x}px, ${m.y}px)`, width: mark, height: mark, color: ratingFg[ratingFor(l, c)] }}
                    className="tabular pointer-events-none absolute left-0 top-0 z-[2] grid place-items-center font-mono text-[0.625rem] font-medium"
                  >
                    {m.plus ? '+' : ''}
                    {m.n}
                  </span>
                );
              })}

              <ul aria-label={`Risks on the map, ${modeWords[mode]}`} inert={small} className="pointer-events-none absolute inset-0 z-[3]">
                {ordered.map((k, i) => {
                  const p = layout[shown].at[k.id];
                  if (!p) return null;
                  const before = ratingAt(k, 'before');
                  const after = ratingAt(k, 'after');
                  const now = shown === 'before' ? before : after;
                  const isSel = selected === k.id;
                  const isLit = lit === k.id;
                  const on = isSel || isLit;
                  const dim = !!inCell && !inCell.has(k.id);
                  return (
                    <li
                      key={k.id}
                      inert={p.hidden && !on}
                      style={{ transform: `translate(${p.x}px, ${p.y}px)`, '--d': `${Math.min(i * 25, 300)}ms` } as React.CSSProperties}
                      className={cn('absolute left-0 top-0', styles.mark, travel && styles.travel, on && 'z-10', p.hidden && !on ? 'opacity-0' : dim && !on ? 'opacity-40' : null)}
                    >
                      <button
                        type="button"
                        aria-pressed={isSel}
                        aria-label={`${k.number}, ${k.title}. Before controls: ${before}, ${likelihoodLabels[k.inherentL - 1]} likelihood, ${consequenceLabels[k.inherentC - 1]} consequence. After controls: ${after}, ${likelihoodLabels[k.residualL - 1]} likelihood, ${consequenceLabels[k.residualC - 1]} consequence.`}
                        onClick={() => onSelect(isSel ? null : k.id)}
                        onPointerEnter={(e) => e.pointerType !== 'touch' && onLit(k.id)}
                        onPointerLeave={() => onLit(null)}
                        onFocus={() => onLit(k.id)}
                        onBlur={() => onLit(null)}
                        style={{ width: mark, height: mark, color: ratingFg[now] }}
                        className={cn(
                          'pointer-events-auto relative grid place-items-center rounded-full border border-current/40 bg-card transition-[scale] duration-150 ease-[var(--ease-out)] hover:scale-110 active:scale-95',
                          isSel && 'scale-125 ring-2 ring-ink hover:scale-125',
                          isLit && 'scale-125 ring-2 ring-accent hover:scale-125',
                        )}
                      >
                        <RatingShape rating={before} className={cn('col-start-1 row-start-1', styles.shape, shown === 'before' ? 'opacity-100' : 'opacity-0')} />
                        <RatingShape rating={after} className={cn('col-start-1 row-start-1', styles.shape, shown === 'after' ? 'opacity-100' : 'opacity-0')} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : null}
        </div>

        {/* Consequence names, on two levels where the cells are narrower than the words */}
        <div aria-hidden="true" className={cn('relative mt-1.5', twoTier ? 'h-9' : 'h-4', micro)}>
          {geom
            ? cols.map((c) => {
                const b = geom[`1-${c}`];
                if (!b) return null;
                const low = twoTier && c % 2 === 0;
                return (
                  <span key={c} style={{ left: b.x + b.w / 2 }} className={cn('absolute top-0 flex -translate-x-1/2 flex-col items-center whitespace-nowrap tracking-[0.04em]', low && 'gap-0.5')}>
                    {low ? <span className="h-4 w-px bg-line-strong" /> : null}
                    {consequenceLabels[c - 1]}
                  </span>
                );
              })
            : null}
        </div>
        <p aria-hidden="true" className={cn('mt-1.5 flex justify-between', micro)}>
          <span>↑ Likelihood</span>
          <span>Consequence →</span>
        </p>

        <ul aria-label={`Ratings in this view, ${modeWords[mode]}`} className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line pt-3 text-xs text-ink-2">
          {ratingOrder.map((rt) => (
            <li key={rt} className="flex items-center gap-1.5">
              <RatingShape rating={rt} />
              {rt}
              <span className="tabular font-mono text-[0.6875rem] text-muted">{risks.filter((k) => ratingAt(k, mode) === rt).length}</span>
            </li>
          ))}
        </ul>

        {/* Readout: the lit or selected risk in words; otherwise how the view moves */}
        <div className="mt-3 flex min-h-[2.75rem] flex-col justify-center border-t border-line pt-3">
          {focus ? (
            <div aria-hidden="true" className="min-w-0">
              <p className="truncate text-sm font-medium text-ink">
                <span className="tabular mr-2 font-mono text-[0.6875rem] font-normal text-muted">{focus.number}</span>
                {focus.title}
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-ink-2">
                {moved(focus) ? (
                  <>
                    <RatingShape rating={ratingAt(focus, 'before')} />
                    {cellWords(posOf(focus, 'before'))}
                    <ArrowRight className="size-3 text-muted" />
                    <RatingShape rating={ratingAt(focus, 'after')} />
                    {cellWords(posOf(focus, 'after'))}
                  </>
                ) : (
                  <>
                    <RatingShape rating={ratingAt(focus, 'after')} />
                    {cellWords(posOf(focus, 'after'))} · not moved by controls
                  </>
                )}
              </p>
            </div>
          ) : (
            <p className="text-xs text-ink-2">{summary}</p>
          )}
        </div>
      </div>
    </section>
  );
}
