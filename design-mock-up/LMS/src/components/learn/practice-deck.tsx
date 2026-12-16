'use client';

import * as React from 'react';
import { ChevronDown } from 'lucide-react';
import { PassagePanel } from '@/components/kit/lms';
import { cn } from '@/lib/cn';
import type { Passage } from '@/lib/types';
import styles from './practice-deck.module.css';

/*
  The pieces that make practice read as a deck of cards: the marks that
  count through a session, the stack drawn behind a card, and the reading
  passage that folds away on a phone.
*/

/* ---------- Marks: one per card ---------- */

export type MarkState = 'right' | 'wrong' | 'current' | 'todo';

/** Right is a filled circle, not quite a filled diamond, so shape says it as well as colour */
function Mark({ state, size }: { state: MarkState; size: 'sm' | 'lg' }) {
  const box = size === 'lg' ? 'size-4' : 'size-2.5';
  if (state === 'right') return <span className={cn(styles.markIn, box, 'rounded-full bg-success-fg')} />;
  if (state === 'wrong') {
    return (
      <span className={cn(styles.markIn, box, 'grid place-items-center')}>
        <span className={cn('rotate-45 rounded-[2px] bg-warning-fg', size === 'lg' ? 'size-3' : 'size-2')} />
      </span>
    );
  }
  if (state === 'current') {
    return (
      <span className={cn(box, 'grid place-items-center rounded-full border-[1.5px] border-accent')}>
        <span className={cn('rounded-full bg-accent', size === 'lg' ? 'size-1.5' : 'size-1')} />
      </span>
    );
  }
  return <span className={cn(box, 'rounded-full border-[1.5px] border-line-strong')} />;
}

/**
  Progress through the deck as marks, filled as you go. Read out as one
  sentence; the marks themselves are for the eye.
*/
export function DeckMarks({
  total,
  results,
  current,
  size = 'sm',
  className,
}: {
  total: number;
  /** Answered cards, in order */
  results: boolean[];
  /** Index of the card on the table, if one is */
  current?: number;
  size?: 'sm' | 'lg';
  className?: string;
}) {
  const right = results.filter(Boolean).length;
  const wrong = results.length - right;
  const label =
    current != null && current < total
      ? `Card ${current + 1} of ${total}. ${right} right, ${wrong} not quite so far.`
      : `${total === 1 ? '1 card' : `${total} cards`}: ${right} right, ${wrong} not quite.`;
  return (
    <span role="img" aria-label={label} className={cn('inline-flex flex-wrap items-center', size === 'lg' ? 'gap-2' : 'gap-1', className)}>
      {Array.from({ length: total }, (_, n) => {
        const state: MarkState = n < results.length ? (results[n] ? 'right' : 'wrong') : n === current ? 'current' : 'todo';
        return <Mark key={n} state={state} size={size} />;
      })}
    </span>
  );
}

/** A key for the shapes that appear, for the finish */
export function MarkKey({ right = true, wrong = true, className }: { right?: boolean; wrong?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-2', className)}>
      {right ? (
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-full bg-success-fg" />
          Right
        </span>
      ) : null}
      {wrong ? (
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="grid size-2.5 place-items-center">
            <span className="size-2 rotate-45 rounded-[2px] bg-warning-fg" />
          </span>
          Not quite
        </span>
      ) : null}
    </span>
  );
}

/* ---------- The stack behind a card ---------- */

/**
  One or two edges of the cards still to come, peeking out under the card
  on the table. Sits inside a relative wrapper, behind its content.
*/
export function DeckEdges({ left }: { left: number }) {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0">
      {left >= 2 ? <span className="absolute inset-x-6 -bottom-5 top-6 rounded-2xl border border-line bg-card opacity-70" /> : null}
      {left >= 1 ? <span className="absolute inset-x-3 -bottom-2.5 top-3 rounded-2xl border border-line bg-card" /> : null}
    </span>
  );
}

/**
  A small deck you could pick up: a face card with up to two more fanned
  behind it, or a dashed outline when the pile is empty. The fan opens a
  little when the surrounding `group` is hovered.
*/
export function DeckStack({
  cards,
  tint,
  children,
  className,
}: {
  /** How many cards are in the pile; one or two show behind the face from 2 and 3 up */
  cards: number;
  /** A colour to tint the face with (the class colour) */
  tint?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  const move = 'transition-[rotate,translate] duration-[250ms] ease-[var(--ease-out)]';
  const layer = cn('absolute inset-0 rounded-xl border border-line-strong bg-card', move);
  return (
    <span aria-hidden="true" className={cn('relative block shrink-0', className)}>
      {cards >= 3 ? (
        <span className={cn(layer, 'translate-x-2 translate-y-1 rotate-[7deg] group-hover:translate-x-3 group-hover:rotate-[10deg]')} />
      ) : null}
      {cards >= 2 ? (
        <span className={cn(layer, 'translate-x-1 translate-y-0.5 rotate-[3.5deg] group-hover:translate-x-1.5 group-hover:rotate-[5deg]')} />
      ) : null}
      <span
        className={cn(
          'relative flex h-full flex-col rounded-xl border bg-card',
          move,
          cards > 0 ? 'border-line-strong group-hover:-rotate-1' : 'border-dashed border-line-strong',
        )}
        style={tint && cards > 0 ? { background: `color-mix(in oklch, ${tint} 16%, var(--card))` } : undefined}
      >
        {children}
      </span>
    </span>
  );
}

/* ---------- Reading passage ---------- */

/**
  The passage a question is about. Beside the card on wide screens, where it
  stays in view and scrolls on its own if it is long. Above the card on a
  phone, folded to a few lines until it is opened.
*/
export function PassageFold({ passage, className }: { passage: Passage; className?: string }) {
  const [open, setOpen] = React.useState(false);
  const id = React.useId();
  return (
    <div className={cn('min-w-0 lg:sticky lg:top-[5.5rem]', className)}>
      <div
        id={id}
        className={cn(
          'scroll-quiet relative rounded-2xl lg:max-h-[calc(100dvh-8rem)] lg:overflow-y-auto',
          !open && 'max-lg:max-h-44 max-lg:overflow-hidden',
        )}
      >
        <PassagePanel passage={passage} />
        {!open ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-px bottom-px h-16 rounded-b-2xl bg-gradient-to-t from-paper to-transparent lg:hidden"
          />
        ) : null}
      </div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-[0.8125rem] font-medium text-accent transition-[background-color,scale] duration-150 ease-[var(--ease-out)] hover:bg-hover active:scale-95 lg:hidden"
      >
        <ChevronDown
          className={cn('size-4 transition-[rotate] duration-[250ms] ease-[var(--ease-out)]', open && 'rotate-180')}
          aria-hidden="true"
        />
        {open ? 'Fold the passage' : 'Read the whole passage'}
      </button>
    </div>
  );
}
