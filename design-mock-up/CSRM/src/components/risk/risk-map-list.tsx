'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';
import { RatingBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DueText } from '@/components/csrm/due';
import { inherent, personName, residual, treatmentState } from '@/lib/domain';
import { daysFromToday, fmtDate } from '@/lib/format';
import type { Assessment, DB, Risk } from '@/lib/types';
import { DecisionBadge, TreatmentBadge } from './risk-bits';
import { cellWords, moved, posOf } from './risk-map-layout';
import { RatingToken } from './risk-map-token';
import styles from './risk-map.module.css';

export type RegisterRow = { k: Risk; a: Assessment };

export const dueOf = (k: Risk) => (k.decision?.action === 'TREAT' ? k.treatmentResolveDate : k.reviewDate);
const isDone = (k: Risk) => !!k.closureDate || treatmentState(k) === 'COMPLETE';

const micro = 'font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted';
const STEP = 30;

/*
  The register as compact rows, linked to the map: a row lights its mark and
  trail, a mark lights its row. Selecting a risk (from either side) opens a
  short preview under its row.
*/
export function RiskMapList({
  db,
  rows,
  lit,
  onLit,
  selected,
  onSelect,
}: {
  db: DB;
  rows: RegisterRow[];
  lit: string | null;
  onLit: (id: string | null) => void;
  selected: string | null;
  onSelect: (id: string | null) => void;
}) {
  const [limit, setLimit] = React.useState(STEP);
  const items = React.useRef<Record<string, HTMLLIElement | null>>({});
  const at = selected ? rows.findIndex((x) => x.k.id === selected) : -1;
  const shown = rows.slice(0, Math.max(limit, at + 1));

  /* A risk chosen on the map may be off screen in the list: bring its row (and preview) into view */
  React.useEffect(() => {
    if (!selected) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    items.current[selected]?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
  }, [selected]);

  return (
    <>
      <ul aria-label="Risks" className="@container overflow-hidden rounded-2xl border border-line bg-card">
        {shown.map(({ k, a }) => {
          const isSel = selected === k.id;
          const isLit = lit === k.id;
          const before = inherent(k);
          const after = residual(k);
          const due = dueOf(k);
          const previewId = `risk-preview-${k.id}`;
          return (
            <li
              key={k.id}
              ref={(el) => {
                items.current[k.id] = el;
              }}
              onPointerEnter={(e) => e.pointerType !== 'touch' && onLit(k.id)}
              onPointerLeave={() => onLit(null)}
              onFocus={() => onLit(k.id)}
              onBlur={() => onLit(null)}
              className={cn(
                'relative scroll-mb-4 scroll-mt-20 border-b border-line transition-colors duration-150 last:border-0',
                'before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-accent before:opacity-0 before:transition-opacity before:duration-150',
                (isLit || isSel) && 'before:opacity-100',
                isLit && 'bg-hover',
              )}
            >
              <div
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest('a,button')) return;
                  onSelect(isSel ? null : k.id);
                }}
                className="flex cursor-pointer items-start gap-3 px-3 py-3 sm:px-4"
              >
                <span className="flex shrink-0 items-center gap-1 pt-px" aria-hidden="true">
                  <RatingToken rating={before} size={16} quiet className="hidden @md:grid" />
                  <ArrowRight className="hidden size-3 text-faint @md:block" />
                  <RatingToken rating={after} className={cn(isLit && 'ring-2 ring-accent', isSel && !isLit && 'ring-2 ring-ink')} />
                </span>

                <div className="grid min-w-0 flex-1 gap-y-1.5 @md:grid-cols-[minmax(0,1fr)_auto] @md:gap-x-4 @md:gap-y-1">
                  <Link href={`/app/risks/${k.id}`} title={k.title} className="record-link line-clamp-2 min-w-0 text-sm @md:col-start-1 @md:row-start-1">
                    {k.title}
                  </Link>
                  <p className="flex min-w-0 flex-wrap items-center gap-x-2 text-xs text-ink-2 @md:col-start-1 @md:row-start-2">
                    <span className="tabular font-mono text-[0.6875rem] text-muted">
                      {k.number} · {a.number}
                    </span>
                    <span className="truncate">{k.ownerId ? personName(db, k.ownerId) : 'No owner'}</span>
                  </p>
                  <div className="contents @max-md:flex @max-md:flex-wrap @max-md:items-center @max-md:gap-1.5">
                    <span className="flex items-center gap-1.5 @md:col-start-2 @md:row-start-1 @md:flex-row-reverse @md:justify-start">
                      <RatingBadge rating={after} />
                      <span className="sr-only">{before === after ? 'Same rating before controls.' : `${before} before controls.`}</span>
                      <DecisionBadge risk={k} assessment={a} />
                    </span>
                    <span className="flex items-center gap-2 @md:col-start-2 @md:row-start-2 @md:justify-end">
                      {treatmentState(k) ? <TreatmentBadge risk={k} /> : null}
                      {due ? (
                        <span className="flex items-baseline gap-1 text-xs text-muted">
                          {isDone(k) || daysFromToday(due) < 0 ? null : <span>Due</span>}
                          <DueText due={due} done={isDone(k)} />
                        </span>
                      ) : null}
                    </span>
                  </div>
                </div>

                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-expanded={isSel}
                  aria-controls={isSel ? previewId : undefined}
                  aria-label={`Preview ${k.number}`}
                  onClick={() => onSelect(isSel ? null : k.id)}
                  className="-my-1 -mr-1.5"
                >
                  <ChevronDown aria-hidden="true" className={cn('transition-[rotate] duration-[250ms] ease-[var(--ease-out)]', isSel && 'rotate-180')} />
                </Button>
              </div>

              {isSel ? (
                <div id={previewId} className={cn(styles.preview, 'px-3 pb-3 sm:px-4 sm:pb-4')}>
                  <div className="rounded-xl bg-inset p-3 sm:p-4">
                    <p className="max-w-prose text-sm text-ink">{k.riskStatement || 'No risk statement written yet.'}</p>
                    <dl className="mt-3 grid gap-x-6 gap-y-3 @md:grid-cols-2">
                      <div>
                        <dt className={cn(micro, 'text-ink-2')}>Before controls</dt>
                        <dd className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-2">
                          <RatingBadge rating={before} />
                          {cellWords(posOf(k, 'before'))}
                        </dd>
                      </div>
                      <div>
                        <dt className={cn(micro, 'text-ink-2')}>After controls</dt>
                        <dd className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-2">
                          <RatingBadge rating={after} />
                          {moved(k) ? cellWords(posOf(k, 'after')) : 'Not moved'}
                        </dd>
                      </div>
                      <div>
                        <dt className={cn(micro, 'text-ink-2')}>Owner</dt>
                        <dd className="mt-1 text-sm text-ink">{k.ownerId ? personName(db, k.ownerId) : 'No owner yet'}</dd>
                      </div>
                      <div>
                        <dt className={cn(micro, 'text-ink-2')}>Decision</dt>
                        <dd className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-2">
                          <DecisionBadge risk={k} assessment={a} />
                          {k.decision ? (
                            <span>
                              {personName(db, k.decision.by)} · {fmtDate(k.decision.at)}
                            </span>
                          ) : null}
                        </dd>
                      </div>
                      {treatmentState(k) || (k.decision?.action === 'ACCEPT' && k.reviewDate) ? (
                        <div className="@md:col-span-2">
                          <dt className={cn(micro, 'text-ink-2')}>{treatmentState(k) ? 'Treatment' : 'Review'}</dt>
                          <dd className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-2">
                            {treatmentState(k) ? (
                              <>
                                <TreatmentBadge risk={k} />
                                <span>
                                  {personName(db, k.treatmentOwnerId)}
                                  {k.treatmentResolveDate ? ` · due ${fmtDate(k.treatmentResolveDate)}` : ''}
                                </span>
                              </>
                            ) : (
                              <span>Review the acceptance by {fmtDate(k.reviewDate)}</span>
                            )}
                          </dd>
                        </div>
                      ) : null}
                    </dl>
                    <Button asChild size="sm" variant="primary" className="mt-4">
                      <Link href={`/app/risks/${k.id}`}>
                        Open record
                        <ArrowRight aria-hidden="true" />
                      </Link>
                    </Button>
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {rows.length > shown.length ? (
        <div className="mt-3 flex items-center justify-between gap-3 text-xs text-muted">
          <p className="tabular">
            Showing {shown.length} of {rows.length.toLocaleString('en-AU')}
          </p>
          <Button size="sm" onClick={() => setLimit(shown.length + STEP)}>
            Show {Math.min(STEP, rows.length - shown.length)} more
          </Button>
        </div>
      ) : null}
    </>
  );
}
