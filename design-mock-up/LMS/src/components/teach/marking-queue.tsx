'use client';

import * as React from 'react';
import Link from 'next/link';
import { RadioGroup as RRadio } from 'radix-ui';
import { AlarmClock, ArrowUpRight, Inbox } from 'lucide-react';
import { ClassDot, ScoreText } from '@/components/kit/lms';
import { Select } from '@/components/ui/field';
import { Tooltip } from '@/components/ui/overlay';
import { cn } from '@/lib/cn';
import { classById, markingBadge, markingQueue, writingScore, type MarkingState } from '@/lib/domain';
import { daysFromToday, fmtDateTime, TODAY } from '@/lib/format';
import type { Class, DB } from '@/lib/types';
import { lateText } from './data';
import styles from './marking-desk.module.css';

/*
  The marking queue beside the desk. Same order as the marking list's default
  (oldest submitted first). The list is taken when a view opens and then keeps
  its rows for the sitting: a row that gets published or becomes ready changes
  where it stands instead of jumping away, so the tutor's place never moves.

  Opening another submission is a real navigation, which mounts the page anew.
  What must feel continuous (the rows, the scroll position, where the
  selection was) is kept in this module so the pane comes back exactly as it
  was, with the selection sliding to the new row.
*/

export type QueueItem = ReturnType<typeof markingQueue>[number];
type Sitting = { view: MarkingState; cls: string; ids: string[] };

const memory: {
  sitting: Sitting | null;
  /** When the desk last left the screen; a sitting resumes only straight away */
  leftAt: number | null;
  scrollTop: number;
  markerTop: number | null;
  /** Put focus back on the open row after the page mounts again */
  refocus: boolean;
  /** Published a moment ago by Publish and next: its icon pops once on arrival */
  popId: string | null;
  /** The move came from the desk (keys or Publish and next): focus lands on the new heading */
  arrived: boolean;
} = { sitting: null, leftAt: null, scrollTop: 0, markerTop: null, refocus: false, popId: null, arrived: false };

const bySubmitted = (a: QueueItem, b: QueueItem) =>
  (a.sub.submittedAt ?? '').localeCompare(b.sub.submittedAt ?? '') || a.sub.id.localeCompare(b.sub.id);

const VIEWS: { value: MarkingState; short: string }[] = [
  { value: 'TO_MARK', short: 'To mark' },
  { value: 'READY', short: 'Ready' },
  { value: 'PUBLISHED', short: 'Published' },
];

const emptyText: Record<MarkingState, string> = {
  TO_MARK: 'Nothing to mark',
  READY: 'Nothing ready to publish',
  PUBLISHED: 'Nothing published yet',
};

const toneText = {
  neutral: 'text-neutral-fg',
  info: 'text-info-fg',
  success: 'text-success-fg',
  warning: 'text-warning-fg',
  danger: 'text-danger-fg',
} as const;

/** How long a submission has waited: "12 min", "5 h", "4 days" */
function waited(iso: string) {
  const mins = Math.max(1, Math.round((TODAY.getTime() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins} min`;
  const days = -daysFromToday(iso);
  if (days <= 0) return `${Math.round(mins / 60)} h`;
  return days === 1 ? '1 day' : `${days} days`;
}

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Call before the desk moves on by itself, so focus has somewhere to land when the page mounts again */
export function rememberQueueFocus() {
  const el = document.activeElement;
  memory.refocus = !!el?.closest?.('[data-queue-rows]');
  memory.arrived = !memory.refocus;
}

/** Publish and next: the row just published pops once the next page is up */
export function notePublished(subId: string) {
  memory.popId = subId;
}

/** True once, on the page the desk moved to by itself */
export function takeArrival() {
  const was = memory.arrived;
  memory.arrived = false;
  return was;
}

/* ---------- The sitting: which rows, in which view ---------- */

export function useMarkingQueue(db: DB, tutorId: string, subId: string, scope: string) {
  const all = React.useMemo(() => markingQueue(db, tutorId).sort(bySubmitted), [db, tutorId]);
  const inScope = React.useMemo(() => (scope ? all.filter((x) => x.hw.classId === scope) : all), [all, scope]);
  const take = (view: MarkingState): Sitting => ({
    view,
    cls: scope,
    ids: inScope.filter((x) => x.state === view).map((x) => x.sub.id),
  });

  const [stored, setStored] = React.useState<Sitting>(() => {
    const s = memory.sitting;
    const fresh = memory.leftAt == null || Date.now() - memory.leftAt < 1500;
    if (s && fresh && s.cls === scope && s.ids.includes(subId)) return s;
    memory.scrollTop = 0;
    memory.markerTop = null;
    return take(all.find((x) => x.sub.id === subId)?.state ?? 'TO_MARK');
  });
  // The class filter lives in the URL; when it changes, take the list again
  let sitting = stored;
  if (sitting.cls !== scope) {
    sitting = take(sitting.view);
    setStored(sitting);
  }

  React.useEffect(() => {
    memory.sitting = sitting;
  }, [sitting]);
  React.useEffect(() => {
    memory.leftAt = null;
    return () => {
      memory.leftAt = Date.now();
    };
  }, []);

  const byId = React.useMemo(() => new Map(all.map((x) => [x.sub.id, x])), [all]);
  const rows = React.useMemo(
    () => sitting.ids.map((id) => byId.get(id)).filter((x): x is QueueItem => !!x),
    [sitting, byId],
  );
  const counts = React.useMemo(() => {
    const n: Record<MarkingState, number> = { TO_MARK: 0, READY: 0, PUBLISHED: 0 };
    for (const x of inScope) n[x.state] += 1;
    return n;
  }, [inScope]);
  const pos = rows.findIndex((x) => x.sub.id === subId);

  return {
    view: sitting.view,
    setView: (view: MarkingState) => {
      memory.scrollTop = 0;
      setStored(take(view));
    },
    rows,
    counts,
    /** Every submission the class filter allows, oldest first */
    inScope,
    pos,
    prev: pos > 0 ? rows[pos - 1] : null,
    next: pos === -1 ? (rows[0] ?? null) : (rows[pos + 1] ?? null),
  };
}

export type MarkingQueueState = ReturnType<typeof useMarkingQueue>;

/* ---------- The pane ---------- */

export function MarkingQueue({
  variant,
  db,
  queue,
  currentId,
  classes,
  scope,
  onScope,
  hrefOf,
  onGo,
  onNavigate,
}: {
  /** 'pane' beside the desk from 1280px, 'sheet' inside the Queue sheet below that */
  variant: 'pane' | 'sheet';
  db: DB;
  queue: MarkingQueueState;
  currentId: string;
  classes: Class[];
  scope: string;
  onScope: (classId: string) => void;
  hrefOf: (subId: string) => string;
  /** Open a submission from the keyboard (pane only) */
  onGo: (subId: string) => void;
  /** A row was chosen with the pointer or Enter */
  onNavigate?: () => void;
}) {
  const { rows, view, counts } = queue;
  const pane = variant === 'pane';
  const listRef = React.useRef<HTMLElement>(null);
  const markerRef = React.useRef<HTMLSpanElement>(null);
  const placedFor = React.useRef('');
  const viewIndex = VIEWS.findIndex((v) => v.value === view);
  const rowKey = rows.map((r) => r.sub.id).join('|');

  // Bring the pane back as it was, then slide the selection to the open row
  React.useLayoutEffect(() => {
    const list = listRef.current;
    const marker = markerRef.current;
    if (!list || !marker) return;
    const place = (animate: boolean) => {
      const row = list.querySelector<HTMLElement>('[aria-current="page"]')?.closest('li') ?? null;
      if (!row) {
        marker.style.opacity = '0';
        if (pane) memory.markerTop = null;
        return;
      }
      const top = row.offsetTop;
      const from = pane ? memory.markerTop : null;
      const slide = animate && from != null && from !== top;
      // Start from where the selection was (or, with nothing to slide from, simply appear in place)
      marker.style.transition = 'none';
      marker.style.height = `${row.offsetHeight}px`;
      marker.style.opacity = '1';
      marker.style.transform = `translateY(${slide ? from : top}px)`;
      void marker.offsetHeight;
      marker.style.transition = '';
      if (slide) marker.style.transform = `translateY(${top}px)`;
      if (pane) memory.markerTop = top;
      return row;
    };

    // Once per open row: a repeated effect (development's double run) must not restart it
    const key = `${variant}|${currentId}|${rowKey}`;
    const again = placedFor.current === key;
    placedFor.current = key;

    if (again) {
      place(false);
    } else if (pane) {
      const continuing = memory.markerTop != null;
      list.scrollTop = memory.scrollTop;
      const row = place(true);
      if (row) {
        // Keep the open row, and the one after it, inside the pane
        const pad = Math.min(row.offsetHeight, list.clientHeight / 4);
        const top = row.offsetTop;
        const bottom = top + row.offsetHeight;
        let to: number | null = null;
        if (top < list.scrollTop + pad) to = Math.max(0, top - pad);
        else if (bottom > list.scrollTop + list.clientHeight - pad) to = bottom - list.clientHeight + pad;
        if (to != null) {
          memory.scrollTop = to;
          list.scrollTo({ top: to, behavior: continuing && !reducedMotion() ? 'smooth' : 'auto' });
        }
      }
      if (memory.refocus) {
        memory.refocus = false;
        list.querySelector<HTMLElement>('[aria-current="page"]')?.focus({ preventScroll: true });
      }
    } else {
      const row = place(false);
      row?.scrollIntoView({ block: 'center' });
    }

    const ro = new ResizeObserver(() => place(false));
    ro.observe(list);
    return () => ro.disconnect();
  }, [pane, variant, currentId, rowKey]);

  React.useEffect(() => {
    memory.popId = null;
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const link = (e.target as HTMLElement).closest<HTMLElement>('a[data-row]');
    if (!link) return;
    const i = rows.findIndex((r) => r.sub.id === link.dataset.row);
    const to = rows[i + (e.key === 'ArrowDown' ? 1 : -1)];
    e.preventDefault();
    if (!to) return;
    if (pane) {
      // Like a mail client: the arrows open the next one and focus follows
      memory.refocus = true;
      memory.arrived = false;
      onGo(to.sub.id);
    } else {
      listRef.current?.querySelector<HTMLElement>(`a[data-row="${to.sub.id}"]`)?.focus();
    }
  };

  return (
    <div data-marking-queue className={cn('flex min-h-0 flex-col', pane && 'h-full')}>
      <div
        className={cn(
          'flex shrink-0 flex-col gap-2.5',
          pane ? 'px-3 pb-3 pt-4' : 'sticky -top-4 z-20 -mx-5 -mt-4 mb-2 border-b border-line bg-card px-5 pb-3 pt-4',
        )}
      >
        {pane ? (
          <div className="flex items-baseline justify-between gap-2 px-1">
            <h2 className="font-serif text-lg font-medium tracking-tight text-ink">Queue</h2>
            <Link
              href={scope ? `/marking?class=${scope}` : '/marking'}
              className="inline-flex items-center gap-0.5 text-xs text-muted transition-colors duration-150 hover:text-accent"
            >
              All marking
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        ) : null}

        <RRadio.Root
          value={view}
          onValueChange={(v) => queue.setView(v as MarkingState)}
          aria-label="Queue view"
          orientation="horizontal"
          className="relative grid grid-cols-3 rounded-xl border border-line-strong bg-card p-0.5"
        >
          <span
            aria-hidden="true"
            className="slide-marker absolute bottom-0.5 left-0.5 top-0.5 w-[calc((100%-0.25rem)/3)] rounded-[0.625rem] bg-accent-soft"
            style={{ transform: `translateX(${viewIndex * 100}%)` }}
          />
          {VIEWS.map((v) => {
            const b = markingBadge[v.value];
            const Icon = b.icon;
            return (
              <Tooltip key={v.value} content={b.label}>
                <RRadio.Item
                  value={v.value}
                  aria-label={`${b.label}, ${counts[v.value]}`}
                  className="relative z-10 flex h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-[0.625rem] text-muted transition-colors duration-150 hover:text-ink aria-checked:text-accent"
                >
                  <span className="tabular flex items-center gap-1 font-mono text-[0.8125rem] font-medium leading-none">
                    <Icon className="size-3.5" aria-hidden="true" />
                    {counts[v.value]}
                  </span>
                  <span className="text-[0.6875rem] font-medium leading-none">{v.short}</span>
                </RRadio.Item>
              </Tooltip>
            );
          })}
        </RRadio.Root>

        <Select
          size="sm"
          aria-label="Class"
          value={scope || 'all'}
          onValueChange={(v) => onScope(v === 'all' ? '' : v)}
          options={[{ value: 'all', label: 'All classes' }, ...classes.map((c) => ({ value: c.id, label: c.name }))]}
          className="pointer-coarse:h-11"
        />
      </div>

      <nav
        ref={listRef}
        aria-label="Marking queue"
        data-queue-rows
        onKeyDown={onKeyDown}
        onScroll={pane ? (e) => (memory.scrollTop = e.currentTarget.scrollTop) : undefined}
        className={cn('relative', pane && 'scroll-quiet min-h-0 flex-1 overflow-y-auto border-t border-line px-2 py-2')}
      >
        <span
          ref={markerRef}
          aria-hidden="true"
          className={cn(
            styles.marker,
            'pointer-events-none absolute top-0 rounded-xl border border-line-strong bg-card opacity-0',
            'before:absolute before:inset-y-2.5 before:left-0 before:w-[3px] before:rounded-r-full before:bg-accent',
            pane ? 'inset-x-2' : 'inset-x-0',
          )}
        />
        {rows.length ? (
          <ol className="flex flex-col gap-px">
            {rows.map((r) => (
              <li key={r.sub.id}>
                <QueueRow
                  r={r}
                  cls={classById(db, r.hw.classId)}
                  score={r.state === 'PUBLISHED' ? writingScore(db, r.sub) : null}
                  current={r.sub.id === currentId}
                  href={hrefOf(r.sub.id)}
                  pane={pane}
                  onClick={() => {
                    memory.refocus = pane;
                    memory.arrived = false;
                    onNavigate?.();
                  }}
                />
              </li>
            ))}
          </ol>
        ) : (
          <p className="flex flex-col items-center gap-2 px-3 py-10 text-center text-sm text-muted">
            <Inbox className="size-5" aria-hidden="true" />
            {emptyText[view]}
          </p>
        )}
      </nav>

      {pane ? (
        <p className="flex shrink-0 items-center justify-between gap-2 border-t border-line px-4 py-2.5 font-mono text-[0.6875rem] text-muted">
          <span className="tabular">
            {queue.pos >= 0 ? `${queue.pos + 1} of ${rows.length}` : `${rows.length} in view`}
          </span>
          <span className="flex items-center gap-1.5">
            <Key>J</Key>
            <span>next</span>
            <Key>K</Key>
            <span>previous</span>
          </span>
        </p>
      ) : null}
    </div>
  );
}

function Key({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="grid h-[1.125rem] min-w-[1.125rem] place-items-center rounded border border-line-strong bg-card px-1 font-mono text-[0.625rem] font-medium text-ink-2">
      {children}
    </kbd>
  );
}

function QueueRow({
  r,
  cls,
  score,
  current,
  href,
  pane,
  onClick,
}: {
  r: QueueItem;
  cls?: Class;
  score: { points: number; max: number } | null;
  current: boolean;
  href: string;
  pane: boolean;
  onClick: () => void;
}) {
  const b = markingBadge[r.state];
  const Icon = b.icon;
  const late = r.sub.submittedAt ? lateText(r.sub.submittedAt, r.hw.due) : null;

  // The icon pops when this row's state changes while it is on screen
  const [seen, setSeen] = React.useState(r.state);
  const [pops, setPops] = React.useState(() => (memory.popId === r.sub.id ? 1 : 0));
  if (seen !== r.state) {
    setSeen(r.state);
    // Publish and next pops it on the page that follows instead
    if (memory.popId !== r.sub.id) setPops((n) => n + 1);
  }

  return (
    <Link
      href={href}
      scroll={!pane}
      data-row={r.sub.id}
      data-autofocus={!pane && current ? '' : undefined}
      aria-current={current ? 'page' : undefined}
      onClick={onClick}
      className={cn(
        'relative z-10 flex gap-2.5 rounded-xl px-3 py-2.5 transition-[background-color] duration-150 ease-[var(--ease-out)]',
        !current && 'hover:bg-hover',
      )}
    >
      <span key={pops} className={cn('mt-0.5 shrink-0', toneText[b.tone], pops ? styles.pop : undefined)}>
        <Icon className="size-4" aria-hidden="true" strokeWidth={2.25} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className={cn('truncate text-[0.8125rem] font-medium', r.state === 'PUBLISHED' && !current ? 'text-ink-2' : 'text-ink')}>
            {r.student.name}
          </span>
          {score ? (
            <ScoreText points={score.points} max={score.max} size="sm" className="shrink-0 text-[0.6875rem] text-ink-2" />
          ) : (
            <span className="tabular shrink-0 font-mono text-[0.6875rem] text-muted">
              <span className="sr-only">, submitted {fmtDateTime(r.sub.submittedAt)}, waiting </span>
              {waited(r.sub.submittedAt!)}
            </span>
          )}
        </span>
        <span className="block truncate text-xs text-ink-2">
          <span className="sr-only">, </span>
          {r.hw.title}
        </span>
        <span className="mt-1 flex items-center gap-1.5 text-[0.6875rem] leading-none text-muted">
          <span className="sr-only">, </span>
          <span className={cn('shrink-0 font-medium', toneText[b.tone])}>{b.label}</span>
          {cls ? (
            <>
              <span aria-hidden="true" className="text-faint">
                ·
              </span>
              <ClassDot hue={cls.hue} className="size-1.5" />
              <span className="truncate">{cls.name}</span>
            </>
          ) : null}
          {late ? (
            <span className="ml-auto inline-flex shrink-0 items-center gap-0.5 font-medium text-warning-fg">
              <span className="sr-only">, </span>
              <AlarmClock className="size-3" aria-hidden="true" />
              Late
              <span className="sr-only">{late.slice(4)}</span>
            </span>
          ) : null}
        </span>
      </span>
    </Link>
  );
}
