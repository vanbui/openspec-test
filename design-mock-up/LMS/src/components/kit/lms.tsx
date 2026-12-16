'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Check,
  ChevronRight,
  CircleDashed,
  FileText,
  ListChecks,
  Medal,
  PenLine,
  PlayCircle,
  ShieldCheck,
  Sprout,
  TrendingUp,
  Video,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/cn';
import { StatusBadge } from '@/components/ui/badge';
import { Dot } from '@/components/kit/page';
import {
  attendanceIcon,
  attendanceText,
  attendanceTone,
  bandLabel,
  bandOrder,
  overdueBadge,
  type Badge,
  type Band,
  type WorkItem,
} from '@/lib/domain';
import { dueLabel, fmtDay, fmtRange, fmtShort, fmtTime, fmtWeekdayShort } from '@/lib/format';
import type { Attendance, Class, Passage, Question, Session } from '@/lib/types';

/*
  LMS kit: the small pieces every screen shares, so a status, a score or a
  session reads the same everywhere.
*/

/* ---------- Status ---------- */

export function BadgeOf({ b, className }: { b: Badge; className?: string }) {
  return (
    <StatusBadge tone={b.tone} icon={b.icon} className={className}>
      {b.label}
    </StatusBadge>
  );
}

/** One score format: writing "9 / 12", tests "70%" */
export function ScoreText({
  points,
  max,
  pct,
  className,
  size = 'md',
}: {
  points?: number;
  max?: number;
  pct?: number;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  // A percentage wins whenever one is given (tests); writing has none
  const isPct = pct != null;
  const shown = isPct ? `${pct}%` : `${points ?? 0} / ${max ?? 0}`;
  const spoken = isPct ? `${pct} percent` : `${points ?? 0} out of ${max ?? 0}`;
  return (
    <span
      className={cn(
        'tabular whitespace-nowrap font-mono font-medium text-ink',
        size === 'sm' && 'text-xs',
        size === 'md' && 'text-sm',
        size === 'lg' && 'text-2xl tracking-tight',
        className,
      )}
    >
      <span aria-hidden="true">{shown}</span>
      <span className="sr-only">{spoken}</span>
    </span>
  );
}

export function AttendanceBadge({ a, className }: { a: Pick<Attendance, 'status' | 'reason'>; className?: string }) {
  return (
    <StatusBadge tone={attendanceTone[a.status]} icon={attendanceIcon[a.status]} className={className}>
      {attendanceText(a)}
    </StatusBadge>
  );
}

const bandStyle: Record<Band, { tone: 'neutral' | 'warning' | 'info' | 'success'; icon: LucideIcon }> = {
  NOT_ENOUGH: { tone: 'neutral', icon: CircleDashed },
  STARTING: { tone: 'warning', icon: Sprout },
  BUILDING: { tone: 'info', icon: TrendingUp },
  SECURE: { tone: 'success', icon: ShieldCheck },
  MASTERED: { tone: 'success', icon: Medal },
};

export function MasteryBadge({ band, className }: { band: Band; className?: string }) {
  const s = bandStyle[band];
  return (
    <StatusBadge tone={s.tone} icon={s.icon} className={className}>
      {band === 'NOT_ENOUGH' ? 'Not enough yet' : bandLabel[band]}
    </StatusBadge>
  );
}

/** Four steps, filled up to the band: a glanceable companion to MasteryBadge */
export function BandMeter({ band, className }: { band: Band; className?: string }) {
  const n = band === 'NOT_ENOUGH' ? 0 : bandOrder.indexOf(band) + 1;
  return (
    <span aria-hidden="true" className={cn('inline-flex gap-0.5', className)}>
      {bandOrder.map((b, i) => (
        <span
          key={b}
          className={cn(
            'h-1.5 w-4 rounded-full transition-[background-color] duration-[250ms]',
            i < n ? 'bg-accent' : 'bg-inset',
          )}
        />
      ))}
    </span>
  );
}

/** Thin progress bar with an accessible label */
export function Meter({
  value,
  max,
  label,
  className,
  tone = 'accent',
}: {
  value: number;
  max: number;
  label: string;
  className?: string;
  tone?: 'accent' | 'success' | 'warning';
}) {
  const pct = max ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <span
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn('block h-1.5 w-full overflow-hidden rounded-full bg-inset', className)}
    >
      <span
        className={cn(
          'meter-fill block h-full rounded-full',
          tone === 'accent' && 'bg-accent',
          tone === 'success' && 'bg-success-fg',
          tone === 'warning' && 'bg-warning-fg',
        )}
        style={{ width: `${pct}%` }}
      />
    </span>
  );
}

/* ---------- Classes ---------- */

/** Class colour, used only as a companion to the class name */
export const classColor = (hue: number) => `oklch(0.66 0.13 ${hue})`;

export function ClassDot({ hue, className }: { hue: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('inline-block size-2 shrink-0 rounded-full', className)}
      style={{ background: classColor(hue) }}
    />
  );
}

export function ClassLabel({ c, href, className }: { c: Class; href?: string; className?: string }) {
  const inner = (
    <>
      <ClassDot hue={c.hue} />
      <span className="truncate">{c.name}</span>
    </>
  );
  return href ? (
    <Link href={href} className={cn('inline-flex min-w-0 items-center gap-1.5 hover:text-accent', className)}>
      {inner}
    </Link>
  ) : (
    <span className={cn('inline-flex min-w-0 items-center gap-1.5', className)}>{inner}</span>
  );
}

export const placeText = (c: Class) => (c.online ? 'Online' : `Parramatta · ${c.room}`);

/* ---------- Work rows ---------- */

const kindIcon: Record<string, LucideIcon> = {
  homework: PenLine,
  test: ListChecks,
  material: FileText,
  video: PlayCircle,
};
export const kindLabel: Record<string, string> = {
  homework: 'Writing',
  test: 'Online test',
  material: 'Material',
  video: 'Video',
};

export function KindChip({ kind, className }: { kind: keyof typeof kindIcon; className?: string }) {
  const Icon = kindIcon[kind];
  return (
    <span
      aria-hidden="true"
      className={cn('grid size-8 shrink-0 place-items-center rounded-lg border border-line bg-paper text-muted', className)}
    >
      <Icon className="size-4" />
    </span>
  );
}

/**
  One work item as a row: kind, title, class and due date, status and score.
  On phones the badges move under the title so the title never squeezes.
*/
export function WorkRow({
  item,
  showClass = true,
  meta,
  className,
}: {
  item: WorkItem;
  showClass?: boolean;
  /** Replaces the due text (for example "Returned 4 Dec") */
  meta?: React.ReactNode;
  className?: string;
}) {
  const badges = (
    <>
      {item.overdue ? <BadgeOf b={overdueBadge} /> : null}
      <BadgeOf b={item.badge} />
    </>
  );
  return (
    <li className={cn('border-b border-line last:border-0', className)}>
      <Link
        href={item.href}
        className="group flex items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-hover sm:px-5"
      >
        <KindChip kind={item.kind} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-ink transition-colors duration-150 group-hover:text-accent">
            {item.title}
            <span className="sr-only">, {kindLabel[item.kind]}</span>
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
            {showClass ? <span>{item.className}</span> : null}
            {showClass ? <Dot /> : null}
            <span className={cn(item.overdue && 'font-medium text-warning-fg')}>{meta ?? dueLabel(item.due)}</span>
          </span>
          <span className="mt-2 flex flex-wrap items-center gap-1.5 sm:hidden">
            {badges}
            {item.score ? <ScoreText {...item.score} size="sm" className="ml-1" /> : null}
          </span>
        </span>
        <span className="hidden shrink-0 items-center gap-2 sm:flex">
          {badges}
          {item.score ? <ScoreText {...item.score} className="min-w-14 text-right" /> : null}
        </span>
        <ChevronRight
          className="size-4 shrink-0 text-muted transition-[translate,color] duration-[250ms] ease-[var(--ease-out)] group-hover:translate-x-0.5 group-hover:text-accent"
          aria-hidden="true"
        />
      </Link>
    </li>
  );
}

/* ---------- Sessions ---------- */

export function sessionBadges(s: Session): Badge[] {
  const out: Badge[] = [];
  if (s.status === 'CANCELLED') out.push({ label: 'Cancelled', tone: 'warning', icon: X });
  if (s.movedFrom) out.push({ label: 'Moved', tone: 'info', icon: TrendingUp });
  if (s.kind === 'MAKE_UP') out.push({ label: 'Make-up', tone: 'info', icon: Check });
  return out;
}

/** "Moved from Saturday 12 December, 11:00 am" · "Make-up for Saturday 14 November" */
export function sessionChangeLine(s: Session) {
  if (s.movedFrom) return `Moved from ${fmtDay(s.movedFrom)}, ${fmtTime(s.movedFrom)}`;
  if (s.makeUpFor) return `Make-up for ${fmtDay(s.makeUpFor)}`;
  return null;
}

/**
  A session as a card: class colour bar, time, class, focus and place,
  change badges and note, and room for actions (Join, Take the roll).
*/
export function SessionCard({
  s,
  c,
  showDay = false,
  actions,
  status,
  className,
  headingLevel = 3,
  live = false,
}: {
  s: Session;
  c: Class;
  showDay?: boolean;
  actions?: React.ReactNode;
  /** Roll or attendance badge */
  status?: React.ReactNode;
  className?: string;
  headingLevel?: 2 | 3 | 4;
  live?: boolean;
}) {
  const H = `h${headingLevel}` as 'h2' | 'h3' | 'h4';
  const cancelled = s.status === 'CANCELLED';
  const change = sessionChangeLine(s);
  return (
    <article
      className={cn(
        'relative flex gap-3 overflow-hidden rounded-2xl border bg-card p-4 transition-[border-color] duration-150',
        live ? 'border-success-line' : 'border-line',
        className,
      )}
    >
      <span aria-hidden="true" className="w-1 shrink-0 self-stretch rounded-full" style={{ background: classColor(c.hue) }} />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 font-mono text-xs text-muted">
          {live ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-success-fg">
              <span className="pulse-dot" data-tone="success" aria-hidden="true" />
              On now
            </span>
          ) : null}
          {showDay ? <span>{fmtWeekdayShort(s.start)} {fmtShort(s.start)}</span> : null}
          <span className={cn('tabular', cancelled && 'line-through')}>{fmtRange(s.start, s.end)}</span>
        </p>
        <H className="mt-1 text-[0.9375rem] font-medium leading-snug text-ink">{c.name}</H>
        <p className="mt-0.5 text-xs text-muted">
          {s.focus ? (
            <>
              {s.focus}
              <Dot className="mx-1.5" />
            </>
          ) : null}
          {placeText(c)}
        </p>
        {sessionBadges(s).length || status ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {sessionBadges(s).map((b) => (
              <BadgeOf key={b.label} b={b} />
            ))}
            {status}
          </div>
        ) : null}
        {change ? <p className="mt-2 text-xs text-ink-2">{change}</p> : null}
        {s.note ? <p className="mt-1 text-xs text-ink-2">{s.note}</p> : null}
        {actions ? <div className="mt-3 flex flex-wrap gap-2">{actions}</div> : null}
      </div>
    </article>
  );
}

/* ---------- Rich text ---------- */

function inline(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) =>
    p.startsWith('**') && p.endsWith('**') ? (
      <strong key={i} className="font-semibold text-ink">
        {p.slice(2, -2)}
      </strong>
    ) : (
      <React.Fragment key={i}>{p}</React.Fragment>
    ),
  );
}

/** Paragraphs on blank lines, line breaks kept, **bold** */
export function Prose({ text, className }: { text: string; className?: string }) {
  return (
    <div className={cn('space-y-3 text-[0.9375rem] leading-relaxed text-ink-2', className)}>
      {text.split(/\n{2,}/).map((para, i) => (
        <p key={i} className="whitespace-pre-line">
          {inline(para)}
        </p>
      ))}
    </div>
  );
}

/* ---------- Questions ---------- */

export function PassagePanel({ passage, className }: { passage: Passage; className?: string }) {
  const poem = passage.body.split('\n').every((l) => l.length < 60) && passage.body.includes('\n');
  return (
    <section aria-label={`Reading: ${passage.title}`} className={cn('rounded-2xl border border-line bg-paper p-5', className)}>
      <p className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Read</p>
      <h3 className="mt-1 font-serif text-lg font-medium tracking-tight text-ink">{passage.title}</h3>
      <div className={cn('mt-3 font-serif text-[1.0625rem] leading-[1.7] text-ink-2', poem ? 'whitespace-pre-line' : 'space-y-3')}>
        {poem ? passage.body : passage.body.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}
      </div>
    </section>
  );
}

const LETTERS = 'ABCDEFGHIJ';

/**
  One question: body, optional figure, options as native radios or
  checkboxes (so arrow keys and Space work), and after checking, the right
  answer with its explanation.
*/
export function QuestionView({
  q,
  chosen,
  onChange,
  reveal = false,
  disabled = false,
  index,
  idPrefix,
  hideBody = false,
}: {
  q: Question;
  chosen: number[];
  onChange?: (next: number[]) => void;
  /** Show the right answer and the explanation */
  reveal?: boolean;
  disabled?: boolean;
  index?: number;
  idPrefix: string;
  hideBody?: boolean;
}) {
  const multi = q.mode === 'MULTIPLE';
  const name = `${idPrefix}-${q.id}`;
  const legendId = `${name}-legend`;
  const toggle = (i: number) => {
    if (!onChange || disabled) return;
    if (!multi) return onChange([i]);
    onChange(chosen.includes(i) ? chosen.filter((x) => x !== i) : [...chosen, i].sort((a, b) => a - b));
  };
  return (
    <fieldset className="min-w-0" aria-describedby={`${name}-hint`}>
      <legend id={legendId} className={cn('w-full', hideBody && 'sr-only')}>
        {index != null ? (
          <span className="mb-1.5 flex items-center gap-2 font-mono text-xs text-muted">
            Question {index}
            <Dot />
            {q.points} {q.points === 1 ? 'point' : 'points'}
          </span>
        ) : null}
        <span className="block text-[1.0625rem] font-medium leading-snug text-ink">{q.body}</span>
      </legend>
      {q.figure ? <Figure kind={q.figure} className="mt-4" /> : null}
      <p id={`${name}-hint`} className="mt-2 text-xs text-muted">
        {multi ? 'Choose all answers that apply' : 'Choose one answer'}
      </p>
      <ul className="mt-3 flex flex-col gap-2">
        {q.options.map((opt, i) => {
          const checked = chosen.includes(i);
          const isRight = q.correct.includes(i);
          const state = reveal ? (isRight ? 'right' : checked ? 'wrong' : 'idle') : checked ? 'checked' : 'idle';
          return (
            <li key={i}>
              <label
                className={cn(
                  'group relative flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 text-sm transition-[border-color,background-color,scale] duration-150',
                  'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent',
                  state === 'idle' && 'border-line-strong bg-card hover:border-field',
                  state === 'checked' && 'border-accent bg-accent-soft',
                  state === 'right' && 'border-success-line bg-success-bg',
                  state === 'wrong' && 'border-danger-line bg-danger-bg',
                  (disabled || reveal) && 'cursor-default',
                  !disabled && !reveal && 'active:scale-[0.99]',
                )}
              >
                <input
                  type={multi ? 'checkbox' : 'radio'}
                  name={name}
                  value={i}
                  checked={checked}
                  disabled={disabled || reveal}
                  onChange={() => toggle(i)}
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className={cn(
                    'grid size-6 shrink-0 place-items-center border font-mono text-[0.6875rem] font-medium transition-colors duration-150',
                    multi ? 'rounded-md' : 'rounded-full',
                    state === 'idle' && 'border-line-strong bg-paper text-muted',
                    state === 'checked' && 'border-accent bg-accent text-accent-ink',
                    state === 'right' && 'border-success-fg bg-success-fg text-card',
                    state === 'wrong' && 'border-danger-fg bg-danger-fg text-card',
                  )}
                >
                  {state === 'right' ? <Check className="size-3.5" /> : state === 'wrong' ? <X className="size-3.5" /> : LETTERS[i]}
                </span>
                <span className="min-w-0 flex-1 pt-0.5 text-ink">{opt}</span>
                {reveal && (isRight || checked) ? (
                  <span
                    className={cn(
                      'shrink-0 pt-0.5 text-xs font-medium',
                      isRight ? 'text-success-fg' : 'text-danger-fg',
                    )}
                  >
                    {isRight ? (checked ? 'Your answer · right' : 'Right answer') : 'Your answer'}
                  </span>
                ) : null}
              </label>
            </li>
          );
        })}
      </ul>
      {reveal ? (
        <div className="mt-4 rounded-xl border border-line bg-paper px-4 py-3">
          <p className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Why</p>
          <p className="mt-1 text-sm leading-relaxed text-ink-2">{q.explanation || 'There is no explanation for this question.'}</p>
        </div>
      ) : null}
    </fieldset>
  );
}

/* ---------- Figures (drawn in SVG: nothing to fail to load) ---------- */

export function Figure({ kind, className }: { kind: NonNullable<Question['figure']>; className?: string }) {
  const frame = cn('w-full max-w-md rounded-xl border border-line bg-paper p-3 text-ink-2', className);
  if (kind === 'number-line') {
    const xs = Array.from({ length: 21 }, (_, i) => i - 10);
    return (
      <figure className={frame}>
        <svg viewBox="0 0 420 70" role="img" aria-label="Number line from −10 to 10, with 3 marked" className="w-full">
          <line x1="10" y1="35" x2="410" y2="35" stroke="currentColor" strokeWidth="1.5" />
          {xs.map((x) => {
            const px = 20 + (x + 10) * 19;
            return (
              <g key={x}>
                <line x1={px} y1={x % 5 === 0 ? 27 : 30} x2={px} y2={x % 5 === 0 ? 43 : 40} stroke="currentColor" strokeWidth={x === 0 ? 2 : 1} />
                {x % 5 === 0 || x === 3 ? (
                  <text x={px} y="60" textAnchor="middle" fontSize="11" fill="currentColor" fontFamily="var(--font-geist-mono)">
                    {x < 0 ? `−${-x}` : x}
                  </text>
                ) : null}
              </g>
            );
          })}
          <circle cx={20 + 13 * 19} cy="35" r="5" fill="var(--accent)" />
        </svg>
      </figure>
    );
  }
  if (kind === 'bar-chart') {
    const data = [
      ['Museum', 8],
      ['Beach', 12],
      ['Zoo', 5],
    ] as const;
    return (
      <figure className={frame}>
        <svg viewBox="0 0 320 170" role="img" aria-label="Bar chart of votes: Museum 8, Beach 12, Zoo 5" className="w-full">
          {[0, 4, 8, 12].map((v) => (
            <g key={v}>
              <line x1="40" x2="310" y1={140 - v * 10} y2={140 - v * 10} stroke="var(--line)" />
              <text x="32" y={144 - v * 10} textAnchor="end" fontSize="10" fill="currentColor" fontFamily="var(--font-geist-mono)">
                {v}
              </text>
            </g>
          ))}
          {data.map(([label, v], i) => (
            <g key={label}>
              <rect x={65 + i * 85} y={140 - v * 10} width="46" height={v * 10} rx="4" fill="var(--accent)" opacity={0.85} />
              <text x={88 + i * 85} y="158" textAnchor="middle" fontSize="11" fill="currentColor">
                {label}
              </text>
              <text x={88 + i * 85} y={134 - v * 10} textAnchor="middle" fontSize="10" fill="currentColor" fontFamily="var(--font-geist-mono)">
                {v}
              </text>
            </g>
          ))}
        </svg>
        <figcaption className="mt-1 text-xs text-muted">Votes for the class trip (25 students)</figcaption>
      </figure>
    );
  }
  if (kind === 'cell') {
    return (
      <figure className={frame}>
        <svg viewBox="0 0 320 180" role="img" aria-label="Plant cell with the cell wall, cell membrane, nucleus and vacuole labelled" className="w-full">
          <rect x="20" y="20" width="170" height="140" rx="14" fill="none" stroke="currentColor" strokeWidth="5" />
          <rect x="30" y="30" width="150" height="120" rx="10" fill="var(--success-bg)" stroke="var(--success-fg)" strokeWidth="1.5" />
          <rect x="70" y="60" width="90" height="70" rx="22" fill="var(--info-bg)" stroke="var(--info-fg)" />
          <circle cx="55" cy="60" r="16" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.5" />
          {[
            [48, 120],
            [62, 135],
            [150, 42],
          ].map(([x, y]) => (
            <ellipse key={`${x}${y}`} cx={x} cy={y} rx="9" ry="5" fill="var(--success-fg)" opacity="0.5" />
          ))}
          {[
            ['Cell wall', 190, 30, 22],
            ['Cell membrane', 180, 75, 33],
            ['Nucleus', 71, 60, 120],
            ['Vacuole', 160, 95, 150],
          ].map(([label, x1, y1, ty]) => (
            <g key={label as string}>
              <line x1={x1 as number} y1={y1 as number} x2="220" y2={ty as number} stroke="currentColor" strokeWidth="0.75" />
              <text x="224" y={(ty as number) + 4} fontSize="11" fill="currentColor">
                {label}
              </text>
            </g>
          ))}
        </svg>
      </figure>
    );
  }
  return null;
}

/* ---------- Join an online class (the mock never leaves the page) ---------- */

export function JoinButton({ c, size = 'md', variant = 'primary' }: { c: Class; size?: 'sm' | 'md'; variant?: 'primary' | 'outline' }) {
  const toast = useToast();
  if (!c.online) return null;
  return (
    <Button
      variant={variant}
      size={size}
      onClick={() =>
        toast({
          tone: 'info',
          title: `Joining ${c.name}`,
          body: 'In the product this opens the class video call in a new tab.',
        })
      }
    >
      <Video aria-hidden="true" />
      Join class
    </Button>
  );
}
