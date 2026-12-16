import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, CalendarClock, CalendarX2 } from 'lucide-react';
import { RatingBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { inherent, residual } from '@/lib/domain';
import { daysFromToday, fmtShort } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { Risk } from '@/lib/types';

/* Due date in mono: icon + words, danger when overdue, warning inside a week */
export function DueChip({ due, className }: { due?: string | null; className?: string }) {
  if (!due) return null;
  const n = daysFromToday(due);
  const late = n < 0;
  const Icon = late ? CalendarX2 : CalendarClock;
  return (
    <span
      className={cn(
        'tabular inline-flex items-center gap-1 whitespace-nowrap font-mono text-[0.6875rem]',
        late ? 'font-medium text-danger-fg' : n <= 7 ? 'text-warning-fg' : 'text-muted',
        className,
      )}
    >
      <Icon className="size-3 shrink-0" aria-hidden="true" />
      {late ? `Overdue ${-n} d` : `Due ${fmtShort(due)}`}
    </span>
  );
}

/* Rating before controls, then after: shape + word for each, an arrow between */
export function RatingShift({ risk, className }: { risk: Risk; className?: string }) {
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1.5', className)}>
      <span className="sr-only">Before controls: </span>
      <RatingBadge rating={inherent(risk)} plain />
      <ArrowRight className="size-3.5 text-muted" aria-hidden="true" />
      <span className="sr-only">after controls: </span>
      <RatingBadge rating={residual(risk)} />
    </span>
  );
}

/* Heading for a block on Home: serif title, optional count, one quiet link */
export function BlockHead({
  id,
  title,
  count,
  href,
  linkLabel,
  className,
}: {
  id: string;
  title: string;
  count?: number;
  href?: string;
  linkLabel?: string;
  className?: string;
}) {
  return (
    <div className={cn('mb-3 flex items-center justify-between gap-3', className)}>
      <h2 id={id} className="flex items-baseline gap-2 font-serif text-xl font-medium tracking-tight text-ink">
        {title}
        {typeof count === 'number' ? (
          <span className="tabular font-mono text-xs font-normal text-muted">
            {count}
            <span className="sr-only"> in total</span>
          </span>
        ) : null}
      </h2>
      {href && linkLabel ? (
        <Button asChild variant="quiet" size="sm" className="-mr-3">
          <Link href={href}>
            {linkLabel} <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      ) : null}
    </div>
  );
}
