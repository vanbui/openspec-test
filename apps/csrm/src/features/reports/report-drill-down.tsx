import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { PageHeader } from '@/components/csrm/page-header';
import { EmptyState, ErrorState } from '@/components/states/states';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { StaleLinkRefusal } from '@/lib/api/report-refusal-copy';
import { reportCopy } from './report-copy';
import { drillDownPageClassName, ReportDrillDownBreadcrumb } from './report-drill-down-skeleton';
import { ReportDrillDownTable } from './report-drill-down-table';
import {
  drillDownPageSizes,
  recordsCleared,
  recordsPageHref,
  recordsRowViews,
  recordsTotal,
  reportHref,
  type RecordsPresentation,
} from './report-records-presentation';

/*
 * Phase 21 (21-14; 21-UI-SPEC §5.3): the chip row of a drill-down that declares filters (the AI runs): each active filter
 * as `{label}: {value}`, the defaults included, and `Clear filters` back to the defaults while another filter applies.
 * Links only, so the row adds no client code to the records route.
 */
function RecordsFilterChips({ presentation }: { presentation: Pick<RecordsPresentation, 'chips' | 'clearFiltersHref'> }) {
  if (presentation.chips.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2" data-slot="drill-down-filters">
      {presentation.chips.map((chip) => (
        <span className="inline-flex items-center rounded-full border border-border px-3 py-1 text-xs text-foreground" data-slot="drill-down-chip" key={chip.id}>{`${chip.label}: ${chip.value}`}</span>
      ))}
      {presentation.clearFiltersHref ? (
        <Link className={cn(buttonVariants({ size: 'sm', variant: 'ghost' }), 'max-md:min-h-11')} href={presentation.clearFiltersHref}>Clear filters</Link>
      ) : null}
    </div>
  );
}
import type { RecordsReportKey, ReportRecords, ReportRecordsQuery } from './report-schema';

/*
 * Phase 21 (21-10; D-10, D-12, D-25 to D-27; X-72; 21-UI-SPEC §2.4, §5.2): the figure drill-down, a Server Component.
 * The breadcrumb and header name the figure, its population and window, with `Back to {report}`; the total line equals
 * the figure as read; the table lists the records in the served order, each opening its request or assessment. Every
 * word, href and cell comes from report-records-presentation.ts; the table itself is the one client island.
 */

/** `Back to {report}`: an outline pill link with ArrowLeft that restores the report's period and scope (§2.4). */
function BackToReport({ presentation }: { presentation: Pick<RecordsPresentation, 'backHref' | 'backLabel'> }) {
  return (
    <Link className={buttonVariants({ variant: 'outline' })} href={presentation.backHref}>
      <ArrowLeft aria-hidden="true" />
      {presentation.backLabel}
    </Link>
  );
}

/** The drill-down's breadcrumb and page header, which render before the read and above every state. */
export function ReportDrillDownHeader({ presentation }: { presentation: RecordsPresentation }) {
  return (
    <>
      <ReportDrillDownBreadcrumb report={{ title: presentation.reportTitle, href: presentation.backHref }} title={presentation.breadcrumbTitle} />
      <PageHeader action={<BackToReport presentation={presentation} />} description={presentation.description} title={presentation.title} />
    </>
  );
}

/** The drill-down page's frame: the full grid width, the header, then the body. */
export function ReportDrillDownLayout({ children, header }: { children: ReactNode; header: ReactNode }) {
  return (
    <div className={drillDownPageClassName} data-slot="report-drill-down">
      {header}
      {children}
    </div>
  );
}

/**
 * Z1's stale link (a query the shared schema or Strapi refuses): the report's own header, since the link names no figure
 * the page can trust, then the refusal with the way back to the report.
 */
export function ReportDrillDownRefused({ refusal, reportKey }: { refusal: StaleLinkRefusal; reportKey: RecordsReportKey }) {
  const report = reportCopy(reportKey);
  const header = (
    <>
      <ReportDrillDownBreadcrumb report={{ title: report.title, href: reportHref(reportKey) }} title={null} />
      <PageHeader description={report.description} title={report.title} />
    </>
  );
  return (
    <ReportDrillDownLayout header={header}>
      <ErrorState action={{ label: refusal.action, href: reportHref(reportKey) }} description={refusal.message} noun="these records" />
    </ReportDrillDownLayout>
  );
}

export type ReportDrillDownProps = {
  reportKey: RecordsReportKey;
  request: ReportRecordsQuery;
  presentation: RecordsPresentation;
  records: ReportRecords;
};

/** The records behind one figure: the total line, then the table with its densities, pager and phone cards. */
export function ReportDrillDown({ presentation, records, reportKey, request }: ReportDrillDownProps) {
  const { pagination } = records.meta;
  const rows = recordsRowViews(records, presentation);
  const pageHrefs = Object.fromEntries([pagination.page - 1, pagination.page + 1]
    .filter((page) => page >= 1)
    .map((page) => [page, recordsPageHref(reportKey, request, page, pagination.pageSize)]));
  const pageSizeHrefs = Object.fromEntries(drillDownPageSizes.map((size) => [size, recordsPageHref(reportKey, request, 1, size)]));

  const header = <ReportDrillDownHeader presentation={presentation} />;
  // §2.4 cleared: the figure changed after the report was read, so nothing remains to list.
  if (pagination.total === 0) {
    const cleared = recordsCleared(presentation.recordNoun);
    return (
      <ReportDrillDownLayout header={header}>
        <div className="space-y-4">
          <RecordsFilterChips presentation={presentation} />
          <EmptyState description={cleared.description} kind="cleared" noun={cleared.noun} />
        </div>
      </ReportDrillDownLayout>
    );
  }

  return (
    <ReportDrillDownLayout header={header}>
      <div className="space-y-4">
        <RecordsFilterChips presentation={presentation} />
        <p className="text-sm tabular-nums text-foreground" data-slot="drill-down-total">{recordsTotal(pagination.total, presentation.recordNoun)} make up this figure.</p>
        <ReportDrillDownTable
          ariaLabel={presentation.title}
          columns={presentation.columns}
          noun={presentation.recordNoun}
          page={pagination.page}
          pageHrefs={pageHrefs}
          pageSize={pagination.pageSize}
          pageSizeHrefs={pageSizeHrefs}
          pageSizes={drillDownPageSizes}
          rows={rows}
          sortDirection={presentation.sortDirection}
          sortedColumn={presentation.sortedColumn}
          total={pagination.total}
        />
      </div>
    </ReportDrillDownLayout>
  );
}
