import { Skeleton } from '@/components/ui/skeleton';

/*
 * Phase 17.2 (17.2-14; D-24; 17.2-UI-SPEC §9 Loading): the history routes' loading skeleton, as a server module, so a
 * loading boundary imports no 'use client' feature module (17.2-PLAN-CHECK ruling 22): the header, a filter row and two
 * round groups of four entries.
 */
const GROUPS = 2;
const ENTRIES = 4;

export function HistorySkeleton() {
  return (
    <div aria-busy="true" className="space-y-8" role="status">
      <span className="sr-only">Loading…</span>
      <div aria-hidden="true" className="grid gap-2" data-skeleton-part="header">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-4 w-64" />
      </div>
      <div aria-hidden="true" className="flex flex-wrap gap-3" data-skeleton-part="filters">
        <Skeleton className="h-9 w-80 max-w-full" />
      </div>
      {Array.from({ length: GROUPS }, (_, group) => (
        <div aria-hidden="true" className="grid gap-3" data-skeleton-part="group" key={group}>
          {/* The group's h2, at text-heading-sm's 24px line (17.2-UI-SPEC Typography; WH-09). */}
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-3 w-40" />
          {Array.from({ length: ENTRIES }, (_, entry) => (
            <div className="flex gap-3" data-skeleton-part="entry" key={entry}>
              <Skeleton className="size-4 shrink-0" />
              <div className="grid flex-1 gap-2"><Skeleton className="h-4 w-4/5" /><Skeleton className="h-3 w-1/3" /></div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
