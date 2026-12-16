'use client';

import Link from 'next/link';
import { AlarmClock, ListChecks, PenLine } from 'lucide-react';
import { BadgeOf, ClassDot, classColor, kindLabel, placeText, ScoreText, sessionBadges } from '@/components/kit/lms';
import { isLive, overdueBadge, type WorkItem } from '@/lib/domain';
import { dueLabel, fmtDay, fmtRange, fmtShort, fmtTime, fmtWeekdayShort, plural } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { Class, Session } from '@/lib/types';
import { classTint } from './now-band';
import type { DayPlan, WeekPlan } from './week';
import css from './home.module.css';

/*
  The week runway: seven days starting today. Wide, it is a row of day
  columns with today wider and overdue work pinned in front; narrow, the same
  list reads as an agenda grouped by day, and an empty day is one quiet line.
  One list in the page either way, so a screen reader meets each day once.

  Breakpoints are the runway's own width (container queries), not the
  screen's: 30rem gives the day labels a gutter, 68rem turns days into columns.
*/

const kindIcon = { homework: PenLine, test: ListChecks } as const;

export function WeekRunway({
  plan,
  readOnly = false,
  emptyDays = 'show',
  framed = true,
  headingLevel = 3,
  className,
}: {
  plan: WeekPlan;
  /** A parent's view: the same blocks and labels, without links */
  readOnly?: boolean;
  /** 'hide' drops days with nothing on (when a strip above already shows the week's shape) */
  emptyDays?: 'show' | 'hide';
  /** Draw the frame and the today and overdue grounds; off when it sits inside a card */
  framed?: boolean;
  /** Level of the day headings: 3 under the page's "This week", 4 inside a child's card */
  headingLevel?: 3 | 4;
  className?: string;
}) {
  const H = `h${headingLevel}` as 'h3' | 'h4';
  const classes = new Map(plan.classes.map((c) => [c.id, c]));
  const days = emptyDays === 'hide' ? plan.days.filter((d) => d.sessions.length || d.work.length) : plan.days;
  const columns = `${plan.overdue.length ? 'minmax(0,1.1fr) ' : ''}${days.map((d) => (d.today ? 'minmax(0,1.5fr)' : 'minmax(0,1fr)')).join(' ')}`;

  // Each item's place in the week, so they arrive left to right, lightly staggered
  let seq = plan.overdue.length;
  const startOf = days.map((d) => {
    const at = seq;
    seq += d.sessions.length + d.work.length;
    return at;
  });

  if (!days.length && !plan.overdue.length) {
    return <p className={cn('text-sm text-muted', className)}>Nothing on in the next seven days.</p>;
  }

  return (
    <div className={cn('@container', className)}>
      <ol
        className={cn('flex flex-col @[68rem]:grid @[68rem]:items-stretch', framed && 'overflow-hidden rounded-2xl border border-line')}
        style={{ gridTemplateColumns: columns }}
      >
        {plan.overdue.length ? (
          <li
            className={cn(
              'min-w-0 @[30rem]:grid @[30rem]:grid-cols-[6.5rem_minmax(0,1fr)] @[30rem]:items-start @[30rem]:gap-x-4',
              '@[68rem]:flex @[68rem]:min-h-60 @[68rem]:flex-col @[68rem]:gap-0',
              framed
                ? 'bg-warning-bg px-4 py-3.5 @[68rem]:p-0'
                : 'mb-1 rounded-xl border border-warning-line bg-warning-bg px-3 py-3 @[68rem]:p-0',
            )}
          >
            <H className="flex items-center gap-1.5 text-sm font-medium text-warning-fg @[30rem]:pt-2 @[68rem]:px-3 @[68rem]:pt-3.5">
              <AlarmClock className="size-4 shrink-0" aria-hidden="true" strokeWidth={2.25} />
              Overdue
              <span className="sr-only">, {plural(plan.overdue.length, 'item')}</span>
            </H>
            <ul className="mt-2.5 flex flex-col gap-1.5 @[30rem]:mt-0 @[68rem]:mt-3 @[68rem]:px-1 @[68rem]:pb-2">
              {plan.overdue.map((w, i) => (
                <WorkChip key={w.key} w={w} c={classes.get(w.classId)} meta={dueLabel(w.due)} readOnly={readOnly} i={i} pinned />
              ))}
            </ul>
          </li>
        ) : null}
        {days.map((d, di) => (
          <Day key={d.key} d={d} classes={classes} readOnly={readOnly} framed={framed} first={di === 0 && (!plan.overdue.length || !framed)} seq={startOf[di]} H={H} />
        ))}
      </ol>
    </div>
  );
}

function Day({
  d,
  classes,
  readOnly,
  framed,
  first,
  seq,
  H,
}: {
  d: DayPlan;
  classes: Map<string, Class>;
  readOnly: boolean;
  framed: boolean;
  first: boolean;
  seq: number;
  H: 'h3' | 'h4';
}) {
  const empty = !d.sessions.length && !d.work.length;
  const dateNum = Number(d.key.slice(8));
  const month = fmtShort(d.iso).split(' ')[1];
  return (
    <li
      aria-current={d.today ? 'date' : undefined}
      className={cn(
        'relative min-w-0 border-line',
        !first && 'border-t @[68rem]:border-l @[68rem]:border-t-0',
        empty
          ? 'flex items-center justify-between gap-3 @[30rem]:grid @[30rem]:grid-cols-[6.5rem_minmax(0,1fr)] @[30rem]:gap-x-4'
          : '@[30rem]:grid @[30rem]:grid-cols-[6.5rem_minmax(0,1fr)] @[30rem]:items-start @[30rem]:gap-x-4',
        '@[68rem]:flex @[68rem]:min-h-60 @[68rem]:flex-col @[68rem]:items-stretch @[68rem]:justify-start @[68rem]:gap-0',
        framed ? cn('px-4 @[68rem]:p-0', d.today ? 'bg-card' : 'bg-paper') : '@[68rem]:p-0',
        empty ? 'py-2.5' : framed ? 'py-3.5' : 'py-3',
      )}
    >
      {d.today && framed ? (
        <span aria-hidden="true" className="absolute left-0 top-0 h-full w-[3px] bg-accent @[68rem]:h-[3px] @[68rem]:w-full" />
      ) : null}
      <H className={cn('min-w-0 @[68rem]:px-3 @[68rem]:pt-3.5', !empty && '@[30rem]:pt-2 @[68rem]:pt-3.5')}>
        <span className="sr-only">
          {fmtDay(d.iso)}
          {d.today ? ', today' : ''}
        </span>
        <span
          aria-hidden="true"
          className="flex flex-wrap items-center gap-x-1.5 gap-y-1 @[68rem]:grid @[68rem]:grid-cols-[auto_minmax(0,1fr)] @[68rem]:gap-x-2 @[68rem]:gap-y-1"
        >
          <span
            className={cn(
              'whitespace-nowrap text-sm @[68rem]:col-span-2 @[68rem]:font-mono @[68rem]:text-[0.6875rem] @[68rem]:font-normal @[68rem]:uppercase @[68rem]:tracking-[0.08em]',
              empty ? 'text-muted' : 'font-medium text-ink',
              d.today ? '@[68rem]:text-accent' : '@[68rem]:text-muted',
            )}
          >
            {fmtWeekdayShort(d.iso)}
          </span>
          <span
            className={cn(
              'tabular whitespace-nowrap text-sm @[68rem]:font-serif @[68rem]:text-[1.625rem] @[68rem]:font-medium @[68rem]:leading-none @[68rem]:tracking-tight',
              empty ? 'text-muted' : 'font-medium text-ink',
              empty && !d.today ? '@[68rem]:text-muted' : '@[68rem]:text-ink',
            )}
          >
            {dateNum}
            <span className="@[68rem]:hidden"> {month}</span>
          </span>
          {d.today ? (
            <span className="justify-self-start rounded-md bg-accent px-1.5 py-px font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-accent-ink">
              Today
            </span>
          ) : null}
        </span>
      </H>
      {empty ? (
        <p className="text-xs text-muted @[68rem]:flex @[68rem]:flex-1 @[68rem]:items-start @[68rem]:px-3 @[68rem]:pt-4">
          <span className="@[68rem]:sr-only">Nothing on</span>
          <span aria-hidden="true" className="hidden h-px w-4 bg-line-strong @[68rem]:block" />
        </p>
      ) : (
        <ul className="mt-2.5 flex flex-col gap-1.5 @[30rem]:mt-0 @[68rem]:mt-3 @[68rem]:px-1 @[68rem]:pb-2">
          {d.sessions.map((s, i) => (
            <ClassBlock key={s.id} s={s} c={classes.get(s.classId)!} readOnly={readOnly} i={seq + i} />
          ))}
          {d.work.map((w, i) => (
            <WorkChip
              key={w.key}
              w={w}
              c={classes.get(w.classId)}
              meta={`Due ${fmtTime(w.due)}`}
              readOnly={readOnly}
              i={seq + d.sessions.length + i}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

/** A class as a block in its own colour: time, name, topic and place */
function ClassBlock({ s, c, readOnly, i }: { s: Session; c: Class; readOnly: boolean; i: number }) {
  const live = isLive(s);
  const cancelled = s.status === 'CANCELLED';
  const badges = sessionBadges(s);
  const body = (
    <>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[0.6875rem] text-ink-2">
        {live ? (
          <span className="inline-flex items-center gap-1.5 font-medium text-success-fg">
            <span className="pulse-dot" data-tone="success" aria-hidden="true" />
            On now
          </span>
        ) : null}
        <span className={cn('tabular', cancelled && 'line-through')}>{fmtRange(s.start, s.end)}</span>
      </span>
      <span
        className={cn(
          'mt-0.5 block text-[0.8125rem] font-medium leading-snug text-ink',
          !readOnly && 'transition-colors duration-150 group-hover:text-accent',
        )}
      >
        {c.name}
      </span>
      <span className="mt-0.5 flex flex-wrap gap-x-1.5 text-xs leading-snug text-ink-2 @[68rem]:flex-col">
        {s.focus ? <span>{s.focus}</span> : null}
        {s.focus ? (
          <span aria-hidden="true" className="@[68rem]:hidden">
            ·
          </span>
        ) : null}
        <span>{c.online ? 'Online' : c.room ?? placeText(c)}</span>
      </span>
      {badges.length ? (
        <span className="mt-1.5 flex flex-wrap gap-1">
          {badges.map((b) => (
            <BadgeOf key={b.label} b={b} className="@[68rem]:px-1.5" />
          ))}
        </span>
      ) : null}
    </>
  );
  const box = cn('block min-h-11 rounded-xl border border-l-[3px] px-3 py-2 @[68rem]:px-2', cancelled && 'border-dashed');
  // A cancelled class keeps its colour bar but loses its ground, so it reads as not happening
  const style = cancelled
    ? { borderColor: 'var(--line-strong)', borderLeftColor: classTint(c.hue, 55) }
    : { background: classTint(c.hue, 13), borderColor: classTint(c.hue, 40), borderLeftColor: classColor(c.hue) };
  return (
    <li className={css.arrive} style={{ ['--i' as string]: i }}>
      {readOnly ? (
        <div className={box} style={style}>
          {body}
        </div>
      ) : (
        <Link href={`/classes/${c.id}`} className={cn(box, 'group')} style={style}>
          {body}
        </Link>
      )}
    </li>
  );
}

/** A piece of work as a compact item: kind, title, class, when, and the state every other screen shows */
function WorkChip({
  w,
  c,
  meta,
  readOnly,
  i,
  pinned = false,
}: {
  w: WorkItem;
  c?: Class;
  meta: string;
  readOnly: boolean;
  i: number;
  /** In the Overdue slot, where the heading already says so */
  pinned?: boolean;
}) {
  const Icon = kindIcon[w.kind];
  const body = (
    <>
      {/* Title first for screen readers; the due time sits above it on screen, as the time does on a class */}
      <span className="flex min-w-0 flex-col @[30rem]:flex-1">
        <span
          className={cn(
            'order-2 mt-0.5 block text-[0.8125rem] font-medium leading-snug text-ink [overflow-wrap:anywhere]',
            !readOnly && 'transition-colors duration-150 group-hover:text-accent',
          )}
        >
          {w.title}
          <span className="sr-only">, {kindLabel[w.kind]}. </span>
        </span>
        <span
          className={cn(
            'order-1 flex items-start gap-1.5 font-mono text-[0.6875rem] leading-[1.3] @[68rem]:gap-1',
            w.overdue ? 'font-medium text-warning-fg' : 'text-muted',
          )}
        >
          <Icon className="size-3.5 shrink-0 @[68rem]:size-3" aria-hidden="true" />
          <span className={cn('tabular', !pinned && 'whitespace-nowrap')}>{meta}</span>
        </span>
        <span className="order-3 mt-0.5 flex items-center gap-1.5 text-xs leading-snug text-muted">
          {c ? <ClassDot hue={c.hue} className="size-1.5" /> : null}
          {w.className}
        </span>
      </span>
      <span className="flex shrink-0 flex-wrap items-center gap-1">
        {w.overdue && !pinned ? <BadgeOf b={overdueBadge} className="@[68rem]:px-1.5" /> : null}
        <BadgeOf b={w.badge} className="@[68rem]:px-1.5" />
        {w.score ? <ScoreText {...w.score} size="sm" className="ml-1" /> : null}
      </span>
    </>
  );
  const box =
    'flex min-h-11 flex-col items-start gap-x-3 gap-y-2 rounded-xl border border-line bg-card px-3 py-2 @[30rem]:flex-row @[30rem]:items-center @[68rem]:flex-col @[68rem]:items-start @[68rem]:px-2';
  return (
    <li className={css.arrive} style={{ ['--i' as string]: i }}>
      {readOnly ? (
        <div className={box}>{body}</div>
      ) : (
        <Link href={w.href} className={cn(box, 'group transition-[border-color] duration-150 hover:border-line-strong')}>
          {body}
        </Link>
      )}
    </li>
  );
}
