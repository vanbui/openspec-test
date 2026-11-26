import type { ReactNode } from 'react';

import { Skeleton } from '@/components/ui/skeleton';

/*
 * The participant routes' loading skeletons (17-UI-SPEC §15; UL-06), as a server module. They used to live in the
 * 'use client' `released-assessment.tsx`, so each `assessments` loading boundary was a client entry of its own for that
 * module and its imports, and the build loaded the same 50 modules twice on `/app/assessments/{documentId}` (17.2-PLAN-
 * CHECK ruling 22; route-boundary-client-imports.test.ts). Here they render on the server from `Skeleton` alone and send
 * no client code; `released-assessment.tsx` re-exports them.
 */

const LIST_SKELETON_ROWS = 10;

/**
 * My risk assessments while it loads (§14.1): the search and filter row, then the list's rows as cards below 768px and
 * a table from 768px, named `Loading risk assessments`, the DataTable's own loading name.
 */
export function ReleasedAssessmentListSkeleton() {
  return (
    <div className="space-y-4">
      <div aria-hidden="true" className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end" data-skeleton-part="filters">
        <div className="grid flex-1 gap-1.5"><Skeleton className="h-4 w-40" /><Skeleton className="h-9 w-full" /></div>
        {['part', 'stage', 'awaiting', 'rating'].map((key) => <div className="grid gap-1.5" key={key}><Skeleton className="h-4 w-24" /><Skeleton className="h-9 w-36" /></div>)}
      </div>
      <div aria-label="Loading risk assessments" aria-live="polite" role="status">
        <span className="sr-only">Loading risk assessments</span>
        <div className="space-y-2 md:hidden" data-skeleton-part="cards">
          {Array.from({ length: LIST_SKELETON_ROWS }, (_, index) => (
            <div className="h-11 space-y-2 rounded-lg border border-border bg-surface p-3" key={index}>
              <Skeleton className="h-3 w-2/5" />
              <Skeleton className="h-4 w-4/5" />
            </div>
          ))}
        </div>
        <div className="hidden overflow-hidden rounded-lg border border-border bg-surface md:block" data-skeleton-part="table">
          <div className="h-10 border-b border-border px-4 py-3"><Skeleton className="h-3 w-1/3" /></div>
          {Array.from({ length: LIST_SKELETON_ROWS }, (_, index) => (
            <div className="flex h-11 items-center gap-4 border-b border-border px-4 last:border-b-0" key={index}>
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-4 flex-1" />
              <Skeleton className="h-4 w-24" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* A card of the participant page's skeleton, with the part it stands for. */
function SkeletonCard({ children, part }: { children: ReactNode; part: string }) {
  return <div className="grid gap-3 rounded-lg border border-border bg-card p-6" data-skeleton-part={part}>{children}</div>;
}

/*
 * UL-06 (17-UI-SPEC §15, R1 item 4): the route skeleton mirrors the participant page in its order (§6.1): the header's
 * eyebrow and h1, the stage notice line, the round panel's card, the overview's definition-list card and two risk cards.
 */
export function ReleasedAssessmentDetailSkeleton() {
  return (
    <section aria-label="Loading risk assessment" className="space-y-8" role="status">
      <span className="sr-only">Loading risk assessment</span>
      <div className="grid gap-2" data-skeleton-part="header"><Skeleton className="h-3 w-24" /><Skeleton className="h-8 w-2/3 max-w-md" /></div>
      <div data-skeleton-part="notice"><Skeleton className="h-4 w-full max-w-2xl" /></div>
      <SkeletonCard part="panel"><Skeleton className="h-6 w-48" /><Skeleton className="h-4 w-2/3" /><Skeleton className="h-9 w-40" /></SkeletonCard>
      <SkeletonCard part="definition-list">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => <div className="grid gap-1" key={index}><Skeleton className="h-3 w-24" /><Skeleton className="h-4 w-32" /></div>)}
        </div>
      </SkeletonCard>
      {['first', 'second'].map((key) => (
        <SkeletonCard key={key} part="risk"><Skeleton className="h-6 w-28" /><Skeleton className="h-4 w-full" /><Skeleton className="h-24 w-full" /></SkeletonCard>
      ))}
    </section>
  );
}
