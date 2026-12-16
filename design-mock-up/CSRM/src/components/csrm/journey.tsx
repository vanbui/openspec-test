import * as React from 'react';
import { Check } from 'lucide-react';
import {
  CircleDashed,
  CircleDot,
  Clock3,
  Hourglass,
  CheckCircle2,
  PenLine,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { StatusBadge } from '@/components/ui/badge';
import { holderLabel, journeySteps, type Journey } from '@/lib/domain';

const holderIcon: Record<Journey['holder'], LucideIcon> = {
  requestor: PenLine,
  analyst: Hourglass,
  participants: Clock3,
  none: CheckCircle2,
};

/* One badge for where a request stands: the journey step and who holds it */
export function JourneyBadge({ j, mine }: { j: Journey; mine?: boolean }) {
  const Icon = j.index === 0 ? CircleDashed : mine ? CircleDot : holderIcon[j.holder];
  return (
    <StatusBadge tone={mine && j.holder !== 'none' ? 'info' : j.tone} icon={Icon}>
      {j.step}
    </StatusBadge>
  );
}

export function HolderText({ j, mine }: { j: Journey; mine: boolean }) {
  return (
    <span className={cn('text-xs', mine ? 'font-medium text-accent' : 'text-muted')}>
      {holderLabel(j.holder, mine)}
    </span>
  );
}

/*
  Six-step journey line. Compact: dots joined by hairlines (lists, cards).
  Full: labelled steps with the current step's detail (record pages).
*/
export function JourneyLine({ j, variant = 'compact', className }: { j: Journey; variant?: 'compact' | 'full'; className?: string }) {
  if (variant === 'compact') {
    return (
      <div className={cn('flex items-center', className)} role="img" aria-label={`Step ${j.index + 1} of 6: ${j.step}`}>
        {journeySteps.map((s, i) => (
          <React.Fragment key={s}>
            {i > 0 ? (
              <span className={cn('h-px flex-1', i <= j.index ? 'bg-accent' : 'bg-line-strong')} aria-hidden="true" />
            ) : null}
            <span
              aria-hidden="true"
              className={cn(
                'size-2 shrink-0 rounded-full border',
                i < j.index || (i === j.index && j.index === 5)
                  ? 'border-accent bg-accent'
                  : i === j.index
                    ? 'border-accent bg-card ring-2 ring-accent-soft'
                    : 'border-line-strong bg-card',
              )}
            />
          </React.Fragment>
        ))}
      </div>
    );
  }
  return (
    <ol className={cn('grid grid-cols-6 gap-1.5', className)} aria-label="Journey">
      {journeySteps.map((s, i) => {
        const done = i < j.index || (i === j.index && j.index === 5);
        const current = i === j.index && j.index < 5;
        return (
          <li key={s} className="min-w-0" aria-current={current ? 'step' : undefined}>
            <span
              aria-hidden="true"
              className={cn('block h-1 rounded-full', done ? 'bg-accent' : current ? 'bg-accent/40' : 'bg-line')}
            />
            <span className="mt-2 flex items-center gap-1">
              {done ? <Check className="size-3 shrink-0 text-accent" aria-hidden="true" /> : null}
              <span
                className={cn(
                  'truncate text-[0.6875rem] sm:text-xs',
                  current ? 'font-medium text-ink' : done ? 'text-ink-2' : 'text-muted',
                )}
              >
                {s}
              </span>
              <span className="sr-only">{done ? ', done' : current ? `, current: ${j.detail}` : ', to come'}</span>
            </span>
            {current ? <span className="mt-0.5 hidden truncate text-[0.6875rem] text-muted sm:block">{j.detail}</span> : null}
          </li>
        );
      })}
    </ol>
  );
}
