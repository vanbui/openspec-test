import Link from 'next/link';
import type { ReactNode } from 'react';

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/*
 * Phase 21 (21-10; F-B23; 21-UI-SPEC §2.4, §12): the drill-down's breadcrumb and loading skeleton, a server module with no
 * client directive that reaches no client module, so the records route's loading boundary sends no client code of its
 * own (route-boundary-client-imports.test.ts). The view imports the breadcrumb from here too, and the page renders the
 * skeleton under the real header as its Suspense fallback.
 */

/** A drill-down is a data page: it takes the shell's full grid width (`--spacing-grid-max`). */
export const drillDownPageClassName = 'w-full';

const SKELETON_ROWS = 10;
/* The DataTable's header micro-label (data-table-skeleton.tsx's tableHeaderMicroClassName), written here because that module imports the client table primitive. */
const columnHeaderClassName = 'font-mono text-[length:var(--text-micro-size)] font-normal uppercase tracking-[var(--tracking-micro)] text-muted-foreground';

/**
 * `Reports` › `{report title}` › `{drill-down title}`; a title not yet known is a title bar. With `title` null (a refused
 * link names no figure) the report is the current page.
 */
export function ReportDrillDownBreadcrumb({ report, title }: { report?: { title: string; href: string }; title?: string | null }) {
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
          {!report ? <Skeleton className="h-4 w-24" /> : title === null ? <BreadcrumbPage>{report.title}</BreadcrumbPage> : (
            <BreadcrumbLink asChild>
              <Link href={report.href}>{report.title}</Link>
            </BreadcrumbLink>
          )}
        </BreadcrumbItem>
        {title === null ? null : (
          <>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              {title ? <BreadcrumbPage>{title}</BreadcrumbPage> : <Skeleton className="h-4 w-32" />}
            </BreadcrumbItem>
          </>
        )}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

/** The header's shape while the figure is not yet known: the route's own boundary cannot read the address. */
function DrillDownHeaderSkeleton() {
  return (
    <>
      <ReportDrillDownBreadcrumb />
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-start md:justify-between" data-skeleton-part="header">
        <div className="w-full space-y-2">
          <Skeleton className="h-8 w-64 max-w-full" />
          <Skeleton className="h-5 w-full max-w-xl" />
        </div>
        <Skeleton className="h-9 w-40 shrink-0 rounded-full" />
      </div>
    </>
  );
}

/**
 * The drill-down while its records load (§12), in its final layout: the real header and the figure's own column headers
 * when the page knows the figure, else their shape; the total line's bar; then the DataTable's controls, the rows as
 * cards below 768px and a table from 768px, named `Loading records`, visually hidden. `components/ui/table` is a client
 * module, so the table is plain markup, as the review lists' skeleton draws it.
 */
export function ReportDrillDownSkeleton({ columns, header }: { columns?: readonly { header: string }[]; header?: ReactNode } = {}) {
  return (
    <div className={drillDownPageClassName} data-slot="report-drill-down">
      {header ?? <DrillDownHeaderSkeleton />}
      <div className="space-y-4">
        <Skeleton className="h-5 w-56 max-w-full" />
        <div className="space-y-3">
          <div aria-hidden="true" className="flex flex-wrap items-center justify-end gap-3" data-skeleton-part="controls">
            <Skeleton className="h-8 w-44 max-md:hidden" />
          </div>
          <div aria-label="Loading records" aria-live="polite" role="status">
            <span className="sr-only">Loading records</span>
            <div className="space-y-2 md:hidden" data-skeleton-part="cards">
              {Array.from({ length: SKELETON_ROWS }, (_, index) => (
                <div className="space-y-2 rounded-lg border border-border bg-surface p-3" key={index}>
                  <Skeleton className="h-3 w-2/5" />
                  <Skeleton className="h-4 w-4/5" />
                  <Skeleton className="h-3 w-3/5" />
                </div>
              ))}
            </div>
            <div aria-hidden="true" className="hidden overflow-hidden rounded-lg border border-border bg-surface md:block" data-skeleton-part="table">
              <div className="flex h-10 items-center gap-4 border-b border-border px-4">
                {columns
                  ? columns.map((column) => <span className={cn('min-w-0 flex-1', columnHeaderClassName)} data-skeleton-part="column" key={column.header}>{column.header}</span>)
                  : <Skeleton className="h-3 w-1/3" />}
              </div>
              {Array.from({ length: SKELETON_ROWS }, (_, index) => (
                <div className="flex h-11 items-center gap-4 border-b border-border px-4 last:border-b-0" key={index}>
                  {Array.from({ length: columns?.length ?? 5 }, (_, cell) => <Skeleton className="h-4 min-w-0 flex-1" key={cell} />)}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
