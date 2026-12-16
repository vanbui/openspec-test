'use client';

import * as React from 'react';
import { ArrowRight } from 'lucide-react';
import { RatingBadge, ratingBg, ratingFg } from '@/components/ui/badge';
import { consequenceLabels, inherent, likelihoodLabels, ratingFor, residual } from '@/lib/domain';
import type { Level, Risk } from '@/lib/types';
import styles from './decision-desk.module.css';

/*
  Where one risk sat before controls and where it sits after, on the 5 by 5
  scale, joined by an arrow: the movement is the argument for the decision.
  The drawing is decoration for a reader who can see it; the same facts are
  written out beside it (before, after, and what moved), which is what a
  screen reader gets.
*/

const CW = 100;
const CH = 76;
const levels = [5, 4, 3, 2, 1] as Level[];
const cols = [1, 2, 3, 4, 5] as Level[];
const steps = ['', 'one step', 'two steps', 'three steps', 'four steps'];

/** "Likelihood down one step. The rating stays High." */
export function movementText(risk: Risk) {
  const dl = risk.residualL - risk.inherentL;
  const dc = risk.residualC - risk.inherentC;
  const parts: string[] = [];
  if (dl) parts.push(`likelihood ${dl < 0 ? 'down' : 'up'} ${steps[Math.abs(dl)]}`);
  if (dc) parts.push(`consequence ${dc < 0 ? 'down' : 'up'} ${steps[Math.abs(dc)]}`);
  const i = inherent(risk);
  const r = residual(risk);
  if (!parts.length) return `Controls do not move it yet. The rating stays ${r}.`;
  const moved = parts.join(', ');
  return `${moved[0].toUpperCase()}${moved.slice(1)}. ${i === r ? `The rating stays ${r}.` : `The rating goes from ${i} to ${r}.`}`;
}

function BeforeMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden="true">
      <circle cx="8" cy="8" r="6" fill="none" stroke="var(--ink-2)" strokeWidth="1.75" strokeDasharray="2.6 2.1" />
    </svg>
  );
}

function AfterMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden="true">
      <circle cx="8" cy="8" r="7" fill="var(--ink)" />
      <circle cx="8" cy="8" r="2.25" fill="var(--card)" />
    </svg>
  );
}

export function DecisionMatrix({ risk }: { risk: Risk }) {
  const x = (c: number) => (c - 0.5) * CW;
  const y = (l: number) => (5 - l + 0.5) * CH;
  const b = { x: x(risk.inherentC), y: y(risk.inherentL) };
  const a = { x: x(risk.residualC), y: y(risk.residualL) };
  const dist = Math.hypot(a.x - b.x, a.y - b.y);
  const moved = dist > 0;
  const ux = moved ? (a.x - b.x) / dist : 0;
  const uy = moved ? (a.y - b.y) / dist : 0;
  // The shaft runs from the edge of the "before" ring to just short of the "after" disc
  const from = { x: b.x + ux * 16, y: b.y + uy * 16 };
  const tip = { x: a.x - ux * 18, y: a.y - uy * 18 };
  const base = { x: tip.x - ux * 13, y: tip.y - uy * 13 };
  const len = Math.max(0, Math.hypot(base.x - from.x, base.y - from.y));
  const head = `${tip.x},${tip.y} ${base.x - uy * 8},${base.y + ux * 8} ${base.x + uy * 8},${base.y - ux * 8}`;
  const after = residual(risk);

  return (
    <div className="grid gap-x-6 gap-y-5 @[34rem]/brief:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] @[34rem]/brief:items-center">
      <div aria-hidden="true" className="grid w-full max-w-[19rem] grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-1.5">
        <div className="font-mono text-[0.625rem] uppercase tracking-[0.08em] text-muted [writing-mode:vertical-rl] rotate-180">Likelihood →</div>
        {/* key: the arrow draws again when a different risk arrives */}
        <svg key={risk.id} viewBox={`0 0 ${CW * 5} ${CH * 5}`} className="block h-auto w-full">
          {levels.map((l) =>
            cols.map((c) => {
              const here = l === risk.residualL && c === risk.residualC;
              return (
                <rect
                  key={`${l}-${c}`}
                  x={(c - 1) * CW + 3}
                  y={(5 - l) * CH + 3}
                  width={CW - 6}
                  height={CH - 6}
                  rx="9"
                  fill={ratingBg[ratingFor(l, c)]}
                  stroke={here ? ratingFg[after] : 'none'}
                  strokeWidth="3"
                />
              );
            }),
          )}
          {moved ? (
            <>
              <line className={styles.shaft} style={{ '--len': len } as React.CSSProperties} x1={from.x} y1={from.y} x2={base.x} y2={base.y} stroke="var(--ink)" strokeWidth="3.5" strokeLinecap="round" />
              <polygon className={styles.land} points={head} fill="var(--ink)" />
              <circle cx={b.x} cy={b.y} r="11.5" fill="var(--card)" stroke="var(--ink-2)" strokeWidth="3" strokeDasharray="5 4" />
            </>
          ) : (
            <circle cx={a.x} cy={a.y} r="21" fill="none" stroke="var(--ink-2)" strokeWidth="3" strokeDasharray="5 4" />
          )}
          <g className={moved ? styles.land : undefined}>
            <circle cx={a.x} cy={a.y} r="13" fill="var(--ink)" />
            <circle cx={a.x} cy={a.y} r="4.5" fill="var(--card)" />
          </g>
        </svg>
        <span />
        <div className="font-mono text-[0.625rem] uppercase tracking-[0.08em] text-muted">Consequence →</div>
      </div>

      <div className="min-w-0">
        <dl className="flex flex-col gap-3">
          <div className="grid grid-cols-[1rem_minmax(0,1fr)] items-start gap-x-2.5">
            <BeforeMark className="mt-0.5 size-4" />
            <div>
              <dt className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Before controls</dt>
              <dd className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink">
                <RatingBadge rating={inherent(risk)} />
                <span>
                  {likelihoodLabels[risk.inherentL - 1]} × {consequenceLabels[risk.inherentC - 1]}
                </span>
              </dd>
            </div>
          </div>
          <div className="grid grid-cols-[1rem_minmax(0,1fr)] items-start gap-x-2.5">
            <AfterMark className="mt-0.5 size-4" />
            <div>
              <dt className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">After controls</dt>
              <dd className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink">
                <RatingBadge rating={after} />
                <span>
                  {likelihoodLabels[risk.residualL - 1]} × {consequenceLabels[risk.residualC - 1]}
                </span>
              </dd>
            </div>
          </div>
        </dl>
        <p className="mt-4 flex items-start gap-2 border-t border-line pt-3 text-sm font-medium text-ink">
          <ArrowRight className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
          {movementText(risk)}
        </p>
        {risk.residualRationale ? <p className="mt-1.5 pl-6 text-sm text-ink-2">{risk.residualRationale}</p> : null}
      </div>
    </div>
  );
}
