import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** A wide table scrolls inside its own named, focusable region and never makes the page overflow (P13-09, C-06). */
export function ScrollableTable({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return <div role="region" aria-label={label} tabIndex={0} data-slot="scrollable-table"
    className={cn('max-w-full min-w-0 overflow-x-auto rounded-lg border border-border bg-surface', className)}>
    {children}
  </div>;
}
