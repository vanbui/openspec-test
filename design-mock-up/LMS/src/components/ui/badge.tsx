import * as React from 'react';
import type { LucideIcon } from 'lucide-react';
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
