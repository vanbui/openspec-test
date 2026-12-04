import { Skeleton } from '@/components/ui/skeleton';

/*
 * Phase 20 (20-16; 20-UI-SPEC §16; F-W16): the owner risk page's loading skeleton, a server module, so the route's loading
 * boundary imports no 'use client' module: the header, the status line, two fact rows, then the notes and evidence blocks.
 */
export function OwnerRiskSkeleton() {
  return (
    <div aria-busy="true" className="mx-auto grid w-full max-w-container-max gap-8" role="status">
      <span className="sr-only">Loading…</span>
      <div aria-hidden="true" className="grid gap-2" data-skeleton-part="header">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-4 w-full max-w-xl" />
      </div>
      <div aria-hidden="true" className="flex gap-2" data-skeleton-part="status-line">
        <Skeleton className="h-6 w-28" />
        <Skeleton className="h-4 w-48" />
      </div>
      {[0, 1].map((row) => (
        <div aria-hidden="true" className="grid gap-4 sm:grid-cols-2" data-skeleton-part="facts" key={row}>
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
      {['notes', 'evidence'].map((block) => (
        <div aria-hidden="true" className="grid gap-3" data-skeleton-part={block} key={block}>
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-20 w-full" />
        </div>
      ))}
    </div>
  );
}
