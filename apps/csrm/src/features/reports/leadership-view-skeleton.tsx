import type { ReactNode } from 'react';

import { KpiTileSkeleton, KpiTileStrip } from '@/components/csrm/kpi-tile';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

/*
 * Phase 21 (21-17; D-27; 21-UI-SPEC §12, UI Considerations: loading; 17.2 rulings 22 and 26): the leadership view's
 * loading form, for the Reports index's loading boundary and its guarded loading fixture. A server module that imports
 * no client module (not the queue ageing island, not Print, not the view itself), so the route boundary guard gains no
 * exception. It carries no status of its own: the index skeleton around it states `Loading reports` once.
 */

/** A section card's caption and description bars. */
function SectionHead() {
  return (
    <div className="space-y-2">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-5 w-full max-w-md" />
    </div>
  );
}

/** Table rows at the report tables' row height. */
function TableRows({ rows }: { rows: number }) {
  return (
    <div className="space-y-2" data-slot="leadership-table-skeleton">
      {Array.from({ length: rows }, (_, index) => <Skeleton className="h-8 w-full" key={index} />)}
    </div>
  );
}

/** The trend: two panel headers over column blocks at plot height, then table rows (§2.1). */
function TrendSkeleton() {
  return (
    <div className="space-y-4" data-slot="leadership-trend-skeleton">
      <div className="grid gap-6 md:grid-cols-2">
        {Array.from({ length: 2 }, (_, panel) => (
          <div className="space-y-3" key={panel}>
            <Skeleton className="h-5 w-32" />
            <div className="flex h-32 items-end gap-1">
              {Array.from({ length: 12 }, (_, column) => <Skeleton className="h-2/3 flex-1" key={column} />)}
            </div>
          </div>
        ))}
      </div>
      <TableRows rows={3} />
    </div>
  );
}

/** One matrix: five rows of five inset blocks at cell size (§2.2). */
function MatrixSkeleton() {
  return (
    <div className="space-y-2" data-slot="leadership-matrix-skeleton">
      <Skeleton className="h-4 w-48" />
      <div className="grid grid-cols-5 gap-0.5">
        {Array.from({ length: 25 }, (_, cell) => <Skeleton className="h-11" key={cell} />)}
      </div>
    </div>
  );
}

function SectionSkeleton({ children }: { children: ReactNode }) {
  return (
    <Card className="min-w-0 gap-0 py-4 sm:py-5">
      <div className="space-y-4 px-4 sm:px-5">
        <SectionHead />
        {children}
      </div>
    </Card>
  );
}

/** The leadership view while its reads resolve: the heading bars, then tiles, trend, matrices, stage times and tables. */
export function LeadershipViewSkeleton() {
  return (
    <div className="w-full max-w-container-max space-y-6" data-slot="leadership-view-skeleton">
      <div className="space-y-2">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-5 w-full max-w-lg" />
      </div>
      <KpiTileStrip className="grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => <KpiTileSkeleton key={index} />)}
      </KpiTileStrip>
      <SectionSkeleton><TrendSkeleton /></SectionSkeleton>
      <SectionSkeleton>
        <div className="grid gap-6 lg:grid-cols-2">
          <MatrixSkeleton />
          <MatrixSkeleton />
        </div>
      </SectionSkeleton>
      <SectionSkeleton>
        <KpiTileStrip className="grid-cols-2">
          {Array.from({ length: 2 }, (_, index) => <KpiTileSkeleton key={index} />)}
        </KpiTileStrip>
        <TableRows rows={4} />
      </SectionSkeleton>
      <div className="grid gap-6 lg:grid-cols-2">
        <SectionSkeleton><TableRows rows={4} /></SectionSkeleton>
        <SectionSkeleton><TableRows rows={2} /></SectionSkeleton>
      </div>
    </div>
  );
}
