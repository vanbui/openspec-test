'use client';

import * as React from 'react';
import { Check } from 'lucide-react';
import { ScoreText } from '@/components/kit/lms';
import { cn } from '@/lib/cn';
import type { Criterion } from '@/lib/types';

const pts = (n: number) => `${n} ${n === 1 ? 'point' : 'points'}`;
const maxOf = (c: Criterion) => Math.max(...c.tiers.map((t) => t.points));

/* The rubric before marking: what each level looks like, highest first */
export function RubricList({ criteria, headingLevel = 3 }: { criteria: Criterion[]; headingLevel?: 3 | 4 }) {
  const H = `h${headingLevel}` as 'h3' | 'h4';
  return (
    <ol className="flex flex-col">
      {criteria.map((c) => (
        <li key={c.id} className="border-b border-line py-4 first:pt-0 last:border-0 last:pb-0">
          <div className="flex items-baseline justify-between gap-3">
            <H className="text-sm font-medium text-ink">{c.name}</H>
            <span className="tabular shrink-0 font-mono text-xs text-muted">{pts(maxOf(c))}</span>
          </div>
          <p className="mt-0.5 text-xs text-muted">{c.description}</p>
          <ul className="mt-2.5 flex flex-col gap-1.5">
            {[...c.tiers]
              .sort((a, b) => b.points - a.points)
              .map((t) => (
                <li key={t.points} className="flex gap-3 text-[0.8125rem] leading-snug">
                  <span className="tabular w-16 shrink-0 font-mono text-xs leading-5 text-ink-2">{pts(t.points)}</span>
                  <span className="min-w-0 text-ink-2">{t.description}</span>
                </li>
              ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

/*
  After feedback: every criterion as a row of its levels, lowest to highest,
  with the level the tutor chose marked by a border, a fill, a tick and the
  words "Your level" (never colour alone).
*/
export function RubricGrid({ criteria, achieved }: { criteria: Criterion[]; achieved: Record<string, number> }) {
  return (
    <ol className="flex flex-col gap-5">
      {criteria.map((c) => {
        const tiers = [...c.tiers].sort((a, b) => a.points - b.points);
        const got = achieved[c.id];
        return (
          <li key={c.id}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <div className="min-w-0">
                <h3 className="text-sm font-medium text-ink">{c.name}</h3>
                <p className="text-xs text-muted">{c.description}</p>
              </div>
              {got != null ? <ScoreText points={got} max={maxOf(c)} /> : <span className="text-xs text-muted">Not marked</span>}
            </div>
            <ul
              className="mt-2.5 grid gap-2 sm:[grid-template-columns:repeat(var(--n),minmax(0,1fr))]"
              style={{ ['--n' as string]: tiers.length } as React.CSSProperties}
            >
              {tiers.map((t) => {
                const mine = got === t.points;
                return (
                  <li
                    key={t.points}
                    aria-current={mine ? 'true' : undefined}
                    className={cn(
                      'relative flex min-w-0 flex-col rounded-xl border px-3 py-2.5',
                      mine ? 'border-accent bg-accent-soft' : 'border-line bg-card',
                    )}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className={cn('tabular font-mono text-xs', mine ? 'font-medium text-ink' : 'text-muted')}>{pts(t.points)}</span>
                      {mine ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-accent">
                          <Check className="size-3.5" aria-hidden="true" strokeWidth={2.5} />
                          Your level
                        </span>
                      ) : null}
                    </span>
                    <span className={cn('mt-1 text-[0.8125rem] leading-snug', mine ? 'text-ink' : 'text-ink-2')}>{t.description}</span>
                  </li>
                );
              })}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}
