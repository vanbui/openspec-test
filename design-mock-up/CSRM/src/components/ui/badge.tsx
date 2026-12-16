import * as React from 'react';
import {
  Circle,
  Diamond,
  Triangle,
  Octagon,
  CircleDashed,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/cn';

export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

const toneClass: Record<Tone, string> = {
  neutral: 'bg-neutral-bg text-neutral-fg border-neutral-line',
  info: 'bg-info-bg text-info-fg border-info-line',
  success: 'bg-success-bg text-success-fg border-success-line',
  warning: 'bg-warning-bg text-warning-fg border-warning-line',
  danger: 'bg-danger-bg text-danger-fg border-danger-line',
};

/*
  Status badge: a small rounded rectangle (fields and facts are rectangles,
  actions are pills), tinted ground, icon + label. Never colour alone.
*/
export function StatusBadge({
  tone,
  icon: Icon,
  children,
  className,
}: {
  tone: Tone;
  icon?: LucideIcon;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex h-[1.375rem] shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2 text-xs font-medium',
        toneClass[tone],
        className,
      )}
    >
      {Icon ? <Icon className="size-3.5" aria-hidden="true" strokeWidth={2.25} /> : null}
      {children}
    </span>
  );
}

export type Rating = 'Low' | 'Moderate' | 'High' | 'Critical';

export const ratingOrder: Rating[] = ['Low', 'Moderate', 'High', 'Critical'];

const ratingStyle: Record<Rating, { cls: string; Icon: LucideIcon; fill: boolean }> = {
  Low: { cls: 'bg-risk-low-bg text-risk-low-fg', Icon: Circle, fill: false },
  Moderate: { cls: 'bg-risk-moderate-bg text-risk-moderate-fg', Icon: Diamond, fill: true },
  High: { cls: 'bg-risk-high-bg text-risk-high-fg', Icon: Triangle, fill: true },
  Critical: { cls: 'bg-risk-critical-bg text-risk-critical-fg', Icon: Octagon, fill: true },
};

export const ratingFg: Record<Rating, string> = {
  Low: 'var(--risk-low-fg)',
  Moderate: 'var(--risk-moderate-fg)',
  High: 'var(--risk-high-fg)',
  Critical: 'var(--risk-critical-fg)',
};

export const ratingBg: Record<Rating, string> = {
  Low: 'var(--risk-low-bg)',
  Moderate: 'var(--risk-moderate-bg)',
  High: 'var(--risk-high-bg)',
  Critical: 'var(--risk-critical-bg)',
};

/*
  Risk rating: a ladder, so each step has its own shape as well as its hue.
  `plain` drops the tinted chip for dense table cells.
*/
export function RatingBadge({
  rating,
  plain,
  className,
}: {
  rating: Rating | null;
  plain?: boolean;
  className?: string;
}) {
  if (!rating) {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1 whitespace-nowrap text-xs text-muted',
          !plain && 'h-[1.375rem] rounded-md border border-line px-2',
          className,
        )}
      >
        <CircleDashed className="size-3.5" aria-hidden="true" />
        Not rated
      </span>
    );
  }
  const { cls, Icon, fill } = ratingStyle[rating];
  const level = ratingOrder.indexOf(rating) + 1;
  return (
    <span
      aria-label={`Rating: ${rating} (${level} of 4)`}
      className={cn(
        'inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-medium',
        plain ? cls.split(' ').filter((c) => c.startsWith('text-')).join(' ') : cn('h-[1.375rem] rounded-md px-2', cls),
        className,
      )}
    >
      <Icon
        className="size-3"
        aria-hidden="true"
        strokeWidth={2.5}
        fill={fill ? 'currentColor' : 'none'}
      />
      <span aria-hidden="true">{rating}</span>
    </span>
  );
}

/* Neutral metadata tag: mono micro-label in a hairline pill */
export function Tag({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-5 items-center whitespace-nowrap rounded-full border border-line-strong px-2 font-mono text-[0.6875rem] uppercase tracking-[0.06em] text-muted',
        className,
      )}
    >
      {children}
    </span>
  );
}
