'use client';

import * as React from 'react';
import { Check, Sparkles } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { Criterion } from '@/lib/types';

/*
  Rubric as a tier grid: each criterion is a row of tier cards. Native radios
  underneath, so Tab moves between criteria and the arrow keys move between
  tiers, exactly as a radio group should.
*/
export function TierGrid({
  criteria,
  value,
  onChange,
  idPrefix,
  suggested,
}: {
  criteria: Criterion[];
  value: Record<string, number>;
  onChange: (criterionId: string, points: number) => void;
  idPrefix: string;
  /** AI-suggested tier per criterion, marked on the card */
  suggested?: Record<string, number>;
}) {
  return (
    <div className="flex flex-col gap-6">
      {criteria.map((c) => {
        const tiers = [...c.tiers].sort((a, b) => a.points - b.points);
        const max = tiers[tiers.length - 1]?.points ?? 0;
        const chosen = value[c.id];
        const name = `${idPrefix}-${c.id}`;
        return (
          <fieldset key={c.id} className="min-w-0">
            <legend className="flex w-full items-start justify-between gap-3">
              <span className="min-w-0">
                <span className="block text-sm font-medium text-ink">{c.name}</span>
                <span className="block text-xs text-muted">{c.description}</span>
              </span>
              <span className="tabular shrink-0 pt-0.5 font-mono text-xs text-muted">
                {chosen != null ? (
                  <>
                    <span className="text-ink">{chosen}</span> / {max}
                  </>
                ) : (
                  <>
                    <span aria-hidden="true">– / {max}</span>
                    <span className="sr-only">Not marked yet</span>
                  </>
                )}
              </span>
            </legend>
            <div className="mt-2.5 grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(7.25rem,1fr))]">
              {tiers.map((t) => {
                const checked = chosen === t.points;
                const isSuggested = suggested?.[c.id] === t.points;
                return (
                  <label
                    key={t.points}
                    className={cn(
                      'relative flex min-h-[4.5rem] cursor-pointer flex-col gap-1 rounded-xl border px-3 py-2.5 transition-[border-color,background-color,scale] duration-150 ease-[var(--ease-out)] active:scale-[0.98]',
                      'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent',
                      checked ? 'border-accent bg-accent-soft' : 'border-line-strong bg-card hover:border-field',
                    )}
                  >
                    <input
                      type="radio"
                      name={name}
                      value={t.points}
                      checked={checked}
                      onChange={() => onChange(c.id, t.points)}
                      className="sr-only"
                    />
                    <span className="flex items-center gap-1.5">
                      <span className={cn('tabular font-mono text-base font-medium leading-none', checked ? 'text-accent' : 'text-ink')}>
                        {t.points}
                      </span>
                      <span className="text-[0.6875rem] text-muted">{t.points === 1 ? 'point' : 'points'}</span>
                      <span className="sr-only">: </span>
                      {isSuggested ? (
                        <span className="ml-auto inline-flex items-center gap-0.5 font-mono text-[0.625rem] uppercase tracking-[0.06em] text-muted">
                          <Sparkles className="size-3" aria-hidden="true" />
                          AI
                          <span className="sr-only"> suggestion</span>
                        </span>
                      ) : null}
                      {checked ? (
                        <Check className={cn('size-3.5 text-accent', !isSuggested && 'ml-auto')} aria-hidden="true" strokeWidth={2.5} />
                      ) : null}
                    </span>
                    <span className={cn('text-xs leading-snug', checked ? 'text-ink' : 'text-ink-2')}>{t.description}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}
