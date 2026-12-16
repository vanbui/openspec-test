'use client';

import * as React from 'react';
import { cn } from '@/lib/cn';
import { consequenceLabels, likelihoodLabels, ratingFor } from '@/lib/domain';
import { ratingBg, ratingFg } from '@/components/ui/badge';
import type { Level, Risk } from '@/lib/types';

/*
  Risk matrix as a real table: likelihood rises up the side, consequence runs
  along the bottom. Each cell takes its rating's tint; the count is the label.
  A cell with risks is a button that filters (or opens) what it counts.
*/
export function Heatmap({
  risks,
  which = 'residual',
  onSelect,
  selected,
  caption,
  size = 'md',
}: {
  risks: Risk[];
  which?: 'residual' | 'inherent';
  onSelect?: (cell: { l: Level; c: Level } | null) => void;
  selected?: { l: Level; c: Level } | null;
  caption: string;
  size?: 'sm' | 'md';
}) {
  const count = (l: number, c: number) =>
    risks.filter((r) => (which === 'residual' ? r.residualL === l && r.residualC === c : r.inherentL === l && r.inherentC === c)).length;
  const levels = [5, 4, 3, 2, 1] as Level[];
  const cols = [1, 2, 3, 4, 5] as Level[];
  const cell = size === 'sm' ? 'h-9' : 'h-12';
  return (
    <div className="min-w-0 overflow-x-auto scroll-quiet">
      <table className="w-full min-w-[17rem] border-separate border-spacing-1">
        <caption className="sr-only">{caption}</caption>
        <thead className="sr-only">
          <tr>
            <th scope="col">Likelihood</th>
            {cols.map((c) => (
              <th key={c} scope="col">
                {consequenceLabels[c - 1]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {levels.map((l) => (
            <tr key={l}>
              <th scope="row" className="w-20 pr-1 text-right align-middle font-mono text-[0.6875rem] font-normal uppercase leading-tight tracking-[0.06em] text-muted sm:w-24">
                {likelihoodLabels[l - 1]}
              </th>
              {cols.map((c) => {
                const n = count(l, c);
                const rating = ratingFor(l, c);
                const isSel = selected?.l === l && selected?.c === c;
                const style = { backgroundColor: ratingBg[rating], color: ratingFg[rating] } as React.CSSProperties;
                const label = `${n} risk${n === 1 ? '' : 's'}: ${likelihoodLabels[l - 1]} likelihood, ${consequenceLabels[c - 1]} consequence, ${rating}`;
                return (
                  <td key={c} className="p-0">
                    {n && onSelect ? (
                      <button
                        type="button"
                        aria-label={label}
                        aria-pressed={isSel}
                        onClick={() => onSelect(isSel ? null : { l, c })}
                        style={style}
                        className={cn(
                          'tabular grid w-full place-items-center rounded-md font-mono text-sm font-medium transition-[scale,box-shadow] duration-150 hover:scale-[1.04] active:scale-95',
                          cell,
                          isSel && 'ring-2 ring-accent ring-offset-2 ring-offset-card',
                        )}
                      >
                        {n}
                      </button>
                    ) : (
                      <span
                        aria-label={label}
                        role="img"
                        style={{ ...style, opacity: n ? 1 : 0.45 }}
                        className={cn('tabular grid w-full place-items-center rounded-md font-mono text-sm font-medium', cell)}
                      >
                        {n || ''}
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
          <tr aria-hidden="true">
            <td />
            {cols.map((c) => (
              <td key={c} className="pt-1 text-center font-mono text-[0.6875rem] uppercase leading-tight tracking-[0.06em] text-muted">
                {consequenceLabels[c - 1]}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
      <p className="mt-1 flex justify-between pl-24 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted" aria-hidden="true">
        <span>Consequence →</span>
        <span>↑ Likelihood</span>
      </p>
    </div>
  );
}
