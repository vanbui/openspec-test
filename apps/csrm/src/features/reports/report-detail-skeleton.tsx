import Link from 'next/link';

import { KpiTileSkeleton, KpiTileStrip } from '@/components/csrm/kpi-tile';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { Skeleton } from '@/components/ui/skeleton';
import type { ReportKey } from './report-copy';
import { ReportSectionSkeleton } from './report-section';

/*
 * Phase 21 (21-08; 17.2-PLAN-CHECK ruling 22): the report route's breadcrumb and skeletons, apart from report-detail.tsx,
 * so the route's loading boundary renders them without reaching any report view or client module (the period control,
 * the report table and the queue ageing island); report-detail.tsx re-exports them for the page.
 */

/** A report is a reading page, so the whole frame is capped at the container width (UI-D15). */
export const readingPageClassName = 'w-full max-w-container-max';

/** "Reports" then the report's title, or a title bar while the report is not yet known. */
export function ReportBreadcrumb({ title }: { title?: string }) {
  return (
    <Breadcrumb className="mb-4">
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink asChild>
            <Link href="/app/reports">Reports</Link>
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          {title ? <BreadcrumbPage>{title}</BreadcrumbPage> : <Skeleton className="h-4 w-32" />}
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}

/**
 * The Summary strip's columns for a number of tiles: two or three tiles share one row from sm; five
 * tiles take two columns below sm, three from sm and five from xl, so no caption, value or supporting
 * line is squeezed at 1024 or 1280 (UI-D38).
 */
export function kpiStripClassName(tiles: number): string {
  if (tiles > 3) return 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-5';
  return tiles > 2 ? 'sm:grid-cols-3' : 'sm:grid-cols-2';
}

/** The skeleton shape of each report: its tiles, whether they carry a supporting line, and its sections. */
const reportSkeletonShapes = {
  'risk-exposure': { tiles: 5, supportingText: true, sections: 4 },
  'treatment-performance': { tiles: 3, supportingText: false, sections: 3 },
  'assessment-throughput': { tiles: 2, supportingText: true, sections: 2 },
  'control-effectiveness': { tiles: 2, supportingText: true, sections: 2 },
  'cycle-times': { tiles: 3, supportingText: true, sections: 4 },
  // Phase 21 (21-11; 21-UI-SPEC §4.1): three tiles with their deltas, and the trend's one section.
  'risk-trend': { tiles: 3, supportingText: true, sections: 1 },
  // Phase 21 (21-14; 21-UI-SPEC §4.3): four tiles, the failed runs first, then runs, operations, outcomes and the edit share.
  'ai-assistance': { tiles: 4, supportingText: true, sections: 5 },
} as const satisfies Record<ReportKey, { tiles: number; supportingText: boolean; sections: number }>;

const genericSkeletonShape = { tiles: 3, supportingText: false, sections: 2 } as const;

/**
 * A loading report body in its final layout: the as-at line, one tile skeleton per tile, and one
 * section skeleton per section. Without a key (the route's own loading boundary) it draws a
 * generic report.
 */
export function ReportDetailSkeleton({ reportKey }: { reportKey?: ReportKey }) {
  const shape = reportKey ? reportSkeletonShapes[reportKey] : genericSkeletonShape;

  return (
    <div aria-label="Loading report" aria-live="polite" className="space-y-8" role="status">
      <span className="sr-only">Loading report</span>
      <div className="space-y-4">
        <Skeleton className="h-4 w-64 max-w-full" />
        <KpiTileStrip className={kpiStripClassName(shape.tiles)}>
          {Array.from({ length: shape.tiles }, (_, index) => <KpiTileSkeleton hasSupportingText={shape.supportingText} key={index} />)}
        </KpiTileStrip>
      </div>
      {Array.from({ length: shape.sections }, (_, index) => <ReportSectionSkeleton key={index} />)}
    </div>
  );
}

/** The report route's loading boundary, which cannot know the key: the Reports root, a title bar and a generic body. */
export function ReportDetailLoading() {
  return (
    <div className={readingPageClassName} data-slot="report-page">
      <ReportBreadcrumb />
      <div className="mb-6 space-y-2">
        <Skeleton className="h-8 w-56 max-w-full" />
        <Skeleton className="h-5 w-full max-w-xl" />
      </div>
      <ReportDetailSkeleton />
    </div>
  );
}
