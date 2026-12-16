'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { MasteryBadge } from '@/components/kit/lms';
import { cn } from '@/lib/cn';
import { bandLabel, type Band, type mastery } from '@/lib/domain';
import styles from './mastery-map.module.css';

/*
  The mastery map: a subject's topics as tiles. Each tile fills from the
  bottom to its score, in the tone of its band; a topic without enough
  answers is an empty dashed outline. Tiles run weakest first, and each is a
  link that starts practice on its topic (plain tiles for a parent).

  Behind the picture it is an ordinary list, each item saying the topic, its
  band and the answers behind it in full.
*/

export type TopicRow = ReturnType<typeof mastery>[number];

/** The colour a band is drawn in: the status tones, never colour alone (the badge names it) */
const bandTone: Record<Band, string | null> = {
  NOT_ENOUGH: null,
  STARTING: 'var(--warning-fg)',
  BUILDING: 'var(--info-fg)',
  SECURE: 'var(--success-fg)',
  MASTERED: 'var(--success-fg)',
};

export const scoreOf = (r: { correct: number; total: number }) => (r.total ? Math.round((r.correct / r.total) * 100) : 0);

/** Weakest first; topics still short of answers after the ones with a band, untouched ones last */
export function weakestFirst<T extends TopicRow>(rows: T[]): T[] {
  const rank = (r: TopicRow) => (r.band !== 'NOT_ENOUGH' ? 0 : r.total ? 1 : 2);
  return [...rows].sort(
    (a, b) => rank(a) - rank(b) || (a.total ? a.correct / a.total : 0) - (b.total ? b.correct / b.total : 0) || b.total - a.total,
  );
}

const spoken = (r: TopicRow) =>
  r.total
    ? `${r.topic.title}: ${r.band === 'NOT_ENOUGH' ? bandLabel.NOT_ENOUGH : bandLabel[r.band]}, ${r.correct} of ${r.total} right${
        r.band === 'NOT_ENOUGH' ? '' : `, ${scoreOf(r)} percent`
      }`
    : `${r.topic.title}: no answers yet`;

/** The rising fill, shared by the tiles, the featured strip and the legend */
function Fill({ band, pct, index = 0 }: { band: Band; pct: number; index?: number }) {
  const tone = bandTone[band];
  if (!tone || pct <= 0) return null;
  return (
    <span
      aria-hidden="true"
      className={cn(styles.fill, 'absolute inset-x-0 bottom-0 border-t-2')}
      style={
        {
          height: `${Math.min(100, pct)}%`,
          background: `color-mix(in oklch, ${tone} 16%, var(--card))`,
          borderColor: `color-mix(in oklch, ${tone} 50%, var(--card))`,
          '--i': index,
        } as React.CSSProperties
      }
    />
  );
}

const frame = (band: Band) =>
  band === 'NOT_ENOUGH'
    ? { className: 'border-dashed', style: { borderColor: 'color-mix(in oklch, var(--field) 45%, var(--line-strong))' } as React.CSSProperties }
    : { className: 'bg-card', style: { borderColor: `color-mix(in oklch, ${bandTone[band]} 38%, var(--card))` } as React.CSSProperties };

/** A small standing gauge: the tile's fill without its words */
export function TopicGauge({ band, pct, label, className }: { band: Band; pct: number; label?: string; className?: string }) {
  const f = frame(band);
  return (
    <span aria-hidden="true" className={cn('relative block shrink-0 overflow-hidden rounded-lg border', f.className, className)} style={f.style}>
      <Fill band={band} pct={pct} />
      {label ? (
        <span className="tabular absolute inset-0 grid place-items-center font-mono text-[0.6875rem] font-medium text-ink-2">{label}</span>
      ) : null}
    </span>
  );
}

export function MasteryMap({
  rows,
  label,
  practiceLinks,
  hasQuestions,
  className,
}: {
  rows: TopicRow[];
  /** Names the list: "English · Year 8 topics" */
  label: string;
  practiceLinks: boolean;
  hasQuestions: (topicId: string) => boolean;
  className?: string;
}) {
  return (
    <ul aria-label={`${label}, weakest first`} className={cn('grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6', className)}>
      {weakestFirst(rows).map((r, i) => {
        const link = practiceLinks && hasQuestions(r.topic.id);
        const f = frame(r.band);
        const shell = cn(
          'group relative flex h-40 flex-col justify-between overflow-hidden rounded-2xl border p-3.5',
          f.className,
          link && 'transition-[translate] duration-[250ms] ease-[var(--ease-out)] hover:-translate-y-0.5 active:translate-y-0',
        );
        const inner = (
          <>
            {/* The fill rises in the space under the badge, so a full tile stops just short of it */}
            <span aria-hidden="true" className="absolute inset-x-0 bottom-0 top-11">
              <Fill band={r.band} pct={scoreOf(r)} index={i} />
            </span>
            <span className="sr-only">
              {spoken(r)}
              {link ? '. Practise this topic' : ''}
            </span>
            <span aria-hidden="true" className="relative flex">
              <MasteryBadge band={r.band} />
            </span>
            <span aria-hidden="true" className="relative">
              <span className="block text-sm font-medium leading-snug text-ink">{r.topic.title}</span>
              <span className="tabular mt-1 flex items-center gap-2 font-mono text-xs text-ink-2">
                <span className="flex-1">{r.total ? `${r.correct} of ${r.total}` : 'No answers yet'}</span>
                {r.band !== 'NOT_ENOUGH' ? <span>{scoreOf(r)}%</span> : null}
                {link ? (
                  <ArrowUpRight className="size-3.5 shrink-0 transition-[translate,color] duration-[250ms] ease-[var(--ease-out)] group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent" />
                ) : null}
              </span>
            </span>
          </>
        );
        return (
          <li key={r.topic.id} className="min-w-0">
            {link ? (
              <Link href={`/practice/${r.topic.subjectLevelId}?topic=${r.topic.id}`} className={shell} style={f.style}>
                {inner}
              </Link>
            ) : (
              <div className={shell} style={f.style}>
                {inner}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** One of the three topics worth practising next: the gauge, the facts, and the way in */
export function FeaturedTopic({ row, subject, href }: { row: TopicRow; subject?: string; href?: string }) {
  const shell = 'group flex h-full items-center gap-4 rounded-2xl border border-line bg-card p-4';
  const inner = (
    <>
      <TopicGauge
        band={row.band}
        pct={scoreOf(row)}
        // A figure, so an empty gauge never reads as a missing picture
        label={row.band === 'NOT_ENOUGH' ? '–' : `${scoreOf(row)}%`}
        className="h-[4.5rem] w-12"
      />
      <span className="min-w-0 flex-1">
        {subject ? <span className="block truncate font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">{subject}</span> : null}
        <span className={cn('mt-0.5 block text-[0.9375rem] font-medium leading-snug text-ink', href && 'transition-colors duration-150 group-hover:text-accent')}>
          {row.topic.title}
        </span>
        <span className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
          <span className="flex items-center gap-2.5">
            <MasteryBadge band={row.band} />
            <span className="tabular whitespace-nowrap font-mono text-xs text-ink-2">
              {row.correct} of {row.total}
              <span className="sr-only"> right</span>
            </span>
          </span>
          {href ? (
            <span className="inline-flex items-center gap-1 text-sm font-medium text-accent">
              Practise
              <ArrowRight
                className="size-3.5 transition-[translate] duration-[250ms] ease-[var(--ease-out)] group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </span>
          ) : null}
        </span>
      </span>
    </>
  );
  return href ? (
    <Link href={href} className={cn(shell, 'transition-[border-color] duration-150 hover:border-line-strong')}>
      {inner}
    </Link>
  ) : (
    <div className={shell}>{inner}</div>
  );
}
