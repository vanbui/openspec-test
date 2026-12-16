'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  CircleDashed,
  CircleDot,
  Clock3,
  Hand,
  Hourglass,
  PenLine,
  type LucideIcon,
} from 'lucide-react';
import { Dot } from '@/components/csrm/page';
import { RatingBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { mutate, useDB, useSession } from '@/lib/store';
import { pickUp } from '@/lib/actions';
import { fmtShort } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { WorkItem } from '@/lib/work';
import { DueChip } from './bits';
import { daysSince, flowCards, lanes, offBoardWork, withDecideLinks, type FlowCard } from './flow';

/*
  The Flow board: the pipeline is the page. One lane per live stage, one card
  per request. Wide: four lanes side by side. Narrow (the board itself under
  52rem, so a tablet or a laptop with the rail open): one lane at a time behind
  a lane switch, cards two-up when there is room.
*/

type View = 'mine' | 'all';

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

/*
  Cards keep their place in the eye when the board changes: a card that moved
  slides from where it was (FLIP), a card that arrived fades up. Positions are
  kept relative to the board so scrolling never reads as movement.
*/
function useBoardMotion(root: React.RefObject<HTMLDivElement | null>, enterDir: React.RefObject<number>) {
  const seen = React.useRef(new Map<string, { x: number; y: number }>());
  const width = React.useRef(0);
  const first = React.useRef(true);

  React.useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cards = Array.from(el.querySelectorAll<HTMLElement>('[data-flip]'));
    // Measure at rest: drop any slide still running from the last change
    cards.forEach((c) => c.getAnimations().forEach((a) => a.id === 'flow' && a.cancel()));
    const base = el.getBoundingClientRect();
    const resized = Math.abs(base.width - width.current) > 1 && !first.current;
    const next = new Map<string, { x: number; y: number }>();
    let arriving = 0;
    for (const c of cards) {
      const b = c.getBoundingClientRect();
      if (!b.width) continue; // in a lane that is not on screen
      const key = c.dataset.flip!;
      const at = { x: b.left - base.left, y: b.top - base.top };
      next.set(key, at);
      if (reduce || resized) continue;
      const was = seen.current.get(key);
      if (was) {
        const dx = was.x - at.x;
        const dy = was.y - at.y;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1)
          c.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 250, easing: EASE }).id = 'flow';
      } else {
        const dir = enterDir.current;
        c.animate(
          [
            { opacity: 0, transform: dir ? `translateX(${dir * 16}px)` : 'translateY(8px)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 250, delay: Math.min(arriving++, 8) * (first.current ? 40 : 25), easing: EASE, fill: 'backwards' },
        ).id = 'flow';
      }
    }
    seen.current = next;
    width.current = base.width;
    first.current = false;
    enterDir.current = 0;
  });
}

const holderIcon = (c: FlowCard): LucideIcon =>
  c.mine ? CircleDot : c.unassigned ? CircleDashed : c.j.holder === 'requestor' ? PenLine : c.j.holder === 'participants' ? Clock3 : Hourglass;

const actionBar =
  'relative z-10 flex min-h-11 w-full items-center justify-between gap-2 border-t px-4 py-2 text-left text-[0.8125rem] font-medium transition-colors duration-150 ease-[var(--ease-out)] focus-visible:-outline-offset-2 @min-[52rem]:min-h-10';

function RequestCard({ c, leaving, onPickUp }: { c: FlowCard; leaving: boolean; onPickUp: (c: FlowCard) => void }) {
  const Icon = holderIcon(c);
  const days = daysSince(c.since);
  return (
    <li
      data-flip={c.id}
      className={cn(
        'group/card relative flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-card',
        'transition-[opacity,scale,border-color] duration-150 ease-[var(--ease-out)] hover:border-line-strong',
        c.mine ? 'border-line-strong' : 'border-line',
        leaving && 'scale-[0.97] opacity-0',
      )}
    >
      {c.mine ? <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] bg-accent" /> : null}
      <div className="flex flex-1 flex-col gap-1.5 px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-xs text-muted">{c.r.number}</span>
          {c.assessment ? <RatingBadge rating={c.rating} plain /> : null}
        </div>
        <h4 className="text-sm font-medium leading-snug text-ink">
          {/* The link covers the card; the action bar below sits above it */}
          <Link
            href={c.href}
            className="transition-colors duration-150 after:absolute after:inset-0 after:rounded-2xl hover:text-accent focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent"
          >
            {c.r.title}
          </Link>
        </h4>
        <p className="text-xs text-muted">
          <span className="sr-only">Requested by </span>
          {c.requestor}
        </p>
        <p className="mt-auto flex flex-wrap items-center gap-x-1.5 gap-y-1 pt-2 text-xs">
          <span className={cn('inline-flex items-center gap-1', c.mine ? 'font-medium text-accent' : 'text-ink-2')}>
            <Icon className="size-3.5 shrink-0" aria-hidden="true" />
            {c.holder}
          </span>
          {days !== null ? (
            <>
              <Dot />
              <span className="tabular text-muted">{days === 0 ? 'New today' : `${days} d in step`}</span>
            </>
          ) : null}
        </p>
        <DueChip due={c.r.dueDate} />
      </div>
      {c.work ? (
        <Link href={c.work.href} data-action className={cn(actionBar, 'group/act border-line bg-accent-soft text-accent hover:underline')}>
          <span className="min-w-0">{c.work.action}</span>
          <ArrowRight
            className="size-4 shrink-0 transition-[translate] duration-[250ms] ease-[var(--ease-out)] group-hover/act:translate-x-0.5"
            aria-hidden="true"
          />
        </Link>
      ) : c.unassigned && c.lane === 0 ? (
        <button
          type="button"
          data-action
          aria-label={`Pick up ${c.r.number}`}
          onClick={() => onPickUp(c)}
          className={cn(actionBar, 'border-line text-ink-2 hover:bg-hover hover:text-accent active:bg-accent-soft')}
        >
          Pick up
          <Hand className="size-4 shrink-0" aria-hidden="true" />
        </button>
      ) : null}
    </li>
  );
}

export function FlowBoard({ work: rawWork }: { work: WorkItem[] }) {
  const db = useDB();
  const { me } = useSession();
  const router = useRouter();
  const toast = useToast();

  const work = React.useMemo(() => withDecideLinks(rawWork), [rawWork]);
  const cards = React.useMemo(() => flowCards(db, me, work), [db, me, work]);
  const extra = React.useMemo(() => offBoardWork(db, cards, work), [db, cards, work]);
  const mineTotal = cards.filter((c) => c.mine).length;

  /* "With me" lets the others fade out before the board closes up */
  const [view, setView] = React.useState<View>('all');
  const [shown, setShown] = React.useState<View>('all');
  const [leaving, setLeaving] = React.useState(false);
  const timer = React.useRef<number | undefined>(undefined);
  React.useEffect(() => () => window.clearTimeout(timer.current), []);
  const changeView = (v: View) => {
    setView(v);
    window.clearTimeout(timer.current);
    if (v === 'mine' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setLeaving(true);
      timer.current = window.setTimeout(() => {
        setShown('mine');
        setLeaving(false);
      }, 150);
    } else {
      setLeaving(false);
      setShown(v);
    }
  };

  const byLane = lanes.map((_, i) => cards.filter((c) => c.lane === i));

  /* Narrow layout: start on the lane with the most cards waiting on the viewer */
  const [lane, setLaneState] = React.useState(() => {
    const score = byLane.map((cs) => cs.filter((c) => c.mine).length * 100 + cs.length);
    return Math.max(0, score.indexOf(Math.max(...score)));
  });
  const enterDir = React.useRef(0);
  const setLane = (i: number) => {
    enterDir.current = Math.sign(i - lane);
    setLaneState(i);
  };

  const board = React.useRef<HTMLDivElement>(null);
  useBoardMotion(board, enterDir);

  /* Picking up swaps the card's button for its next step: keep focus on the card */
  const focusAfter = React.useRef<string | null>(null);
  React.useLayoutEffect(() => {
    if (!focusAfter.current) return;
    const target = board.current?.querySelector<HTMLElement>(`[data-flip="${focusAfter.current}"] a[data-action]`);
    if (target) {
      target.focus({ preventScroll: true });
      focusAfter.current = null;
    }
  });

  const onPickUp = (c: FlowCard) => {
    focusAfter.current = c.id;
    mutate((d) => pickUp(d, c.r.id, me.id, me.id));
    toast({
      tone: 'success',
      title: `Picked up ${c.r.number}`,
      body: 'It is now with you.',
      action: { label: 'Open', onClick: () => router.push(c.href) },
    });
  };

  const released = db.assessments
    .filter((a) => a.stage === 'RELEASED')
    .sort((a, b) => (b.approvalDate ?? '').localeCompare(a.approvalDate ?? ''))
    .slice(0, 3);

  return (
    <section aria-labelledby="flow-title" className="@container">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <h2 id="flow-title" className="font-serif text-xl font-medium tracking-tight text-ink">
          In flow
        </h2>
        <div className="flex items-center gap-1">
          <Segmented<View>
            value={view}
            onValueChange={changeView}
            ariaLabel="Whose requests to show"
            options={[
              { value: 'mine', label: 'With me', count: mineTotal },
              { value: 'all', label: 'Everyone', count: cards.length },
            ]}
          />
          <Button asChild variant="quiet" size="sm" className="-mr-3 max-sm:hidden">
            <Link href="/app/review/requests">
              Open queue <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>
      <p className="sr-only" role="status">
        {shown === 'mine' ? `Showing ${mineTotal} with you` : `Showing all ${cards.length} requests in flow`}
      </p>

      {extra.length ? (
        <ul aria-label="Also with you" className="mb-4 flex flex-wrap gap-2">
          {extra.map((w) => (
            <li key={w.key}>
              <Link
                href={w.href}
                className="group/x inline-flex min-h-9 items-center gap-2 rounded-full border border-line-strong bg-card px-3.5 text-[0.8125rem] text-ink-2 transition-colors duration-150 hover:border-accent hover:text-accent max-sm:min-h-11"
              >
                <CircleDot className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
                <span className="font-medium">{w.action}</span>
                <span className="font-mono text-xs text-muted">{w.number}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}

      {/* Narrow: the pipeline becomes the lane switch */}
      <div
        role="group"
        aria-label="Stage"
        className="relative mb-4 grid grid-cols-4 rounded-2xl border border-line-strong bg-card p-1 @min-[52rem]:hidden"
      >
        <span
          aria-hidden="true"
          className="slide-marker absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/4)] rounded-xl bg-accent-soft"
          style={{ transform: `translateX(${lane * 100}%)` }}
        />
        {lanes.map((name, i) => {
          const all = byLane[i];
          const mine = all.filter((c) => c.mine).length;
          const n = shown === 'mine' ? mine : all.length;
          const on = lane === i;
          return (
            <button
              key={name}
              type="button"
              aria-pressed={on}
              onClick={() => setLane(i)}
              className={cn(
                'relative z-10 flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 transition-colors duration-150 focus-visible:-outline-offset-2',
                on ? 'text-accent' : 'text-ink-2 hover:text-ink',
              )}
            >
              <span aria-hidden="true" className="tabular flex items-center gap-1 font-serif text-xl leading-none">
                {n}
                {mine ? <span className="size-1.5 rounded-full bg-accent" /> : null}
              </span>
              <span aria-hidden="true" className="max-w-full truncate text-[0.6875rem] font-medium leading-tight">
                {name}
              </span>
              <span className="sr-only">
                {name}, {n} request{n === 1 ? '' : 's'}
                {mine ? `, ${mine} with you` : ''}
              </span>
              {i < lanes.length - 1 ? (
                <ChevronRight aria-hidden="true" className="absolute -right-[7px] top-1/2 size-3.5 -translate-y-1/2 text-faint" />
              ) : null}
            </button>
          );
        })}
      </div>

      <div ref={board} className="grid gap-x-5 @min-[52rem]:grid-cols-4">
        {lanes.map((name, i) => {
          const all = byLane[i];
          const mine = all.filter((c) => c.mine).length;
          const list = shown === 'mine' ? all.filter((c) => c.mine) : all;
          const hidden = all.length - list.length;
          return (
            <section
              key={name}
              aria-labelledby={`lane-${i}`}
              className={cn('min-w-0 flex-col', lane === i ? 'flex' : 'hidden @min-[52rem]:flex')}
            >
              <header
                className={cn(
                  'relative @min-[52rem]:mb-3 @min-[52rem]:border-t-2 @min-[52rem]:pt-2.5',
                  mine ? 'border-accent' : 'border-line-strong',
                )}
              >
                <div className="flex items-baseline gap-2 @max-[52rem]:sr-only">
                  <h3 id={`lane-${i}`} className="font-serif text-lg font-medium tracking-tight text-ink">
                    {name}
                  </h3>
                  <span className="tabular font-mono text-xs text-muted">
                    {all.length}
                    <span className="sr-only"> request{all.length === 1 ? '' : 's'}</span>
                  </span>
                  {mine ? <span className="ml-auto whitespace-nowrap text-xs font-medium text-accent">{mine} with you</span> : null}
                </div>
                {i < lanes.length - 1 ? (
                  <ChevronRight aria-hidden="true" className="absolute -right-[18px] -top-[9px] hidden size-4 text-muted @min-[52rem]:block" />
                ) : null}
              </header>
              {list.length ? (
                <ul className="grid content-start gap-3 @min-[36rem]:grid-cols-2 @min-[52rem]:grid-cols-1">
                  {list.map((c) => (
                    <RequestCard key={c.id} c={c} leaving={leaving && !c.mine} onPickUp={onPickUp} />
                  ))}
                </ul>
              ) : (
                <p className="rounded-2xl border border-dashed border-line-strong px-4 py-7 text-center text-xs text-muted">
                  {shown === 'mine' ? 'Nothing with you' : 'Nothing here'}
                </p>
              )}
              {hidden && !leaving ? (
                <p className="mt-2.5 px-1 text-xs text-muted">
                  {hidden} more with others
                </p>
              ) : null}
            </section>
          );
        })}
      </div>

      {released.length ? (
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-3.5">
          <h3 className="inline-flex items-center gap-1.5 font-mono text-[0.6875rem] font-normal uppercase tracking-[0.08em] text-muted">
            <CheckCircle2 className="size-3.5" aria-hidden="true" />
            Released recently
          </h3>
          <ul className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-1">
            {released.map((a) => (
              <li key={a.id}>
                <Link
                  href={`/app/review/assessments/${a.id}`}
                  className="group/r inline-flex min-h-8 items-center gap-2 text-xs text-ink-2 transition-colors duration-150 hover:text-accent max-sm:min-h-11"
                >
                  <span className="font-mono">{a.number}</span>
                  <RatingBadge rating={a.overallRating} plain />
                  <span className="tabular font-mono text-[0.6875rem] text-muted">{fmtShort(a.approvalDate)}</span>
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/app/review/assessments" className="link ml-auto text-xs max-sm:ml-0 max-sm:inline-flex max-sm:min-h-11 max-sm:items-center">
            All assessments
          </Link>
        </div>
      ) : null}
    </section>
  );
}
