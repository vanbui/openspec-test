import Link from 'next/link';
import type { ReportScopeFilters, ReportTileFigures } from './report-presentation';
import type { ReactNode } from 'react';

import { KpiTile, KpiTileStrip } from '@/components/csrm/kpi-tile';
import { KpiTileDelta } from '@/components/csrm/kpi-tile-trend';
import { PageHeader } from '@/components/csrm/page-header';
import { buttonVariants } from '@/components/ui/button';
import { AssessmentThroughputReportView } from './assessment-throughput-report';
import { ControlEffectivenessReportView } from './control-effectiveness-report';
import { CycleTimesReportView } from './cycle-times-report';
import type { ReportCopy } from './report-copy';
import { kpiStripClassName, readingPageClassName, ReportBreadcrumb } from './report-detail-skeleton';
import { ReportBody, ReportTransitionProvider } from './report-period-control';
import { asAtLabel, reportKpiTiles } from './report-presentation';
import type { Report } from './report-schema';
import { RiskExposureReportView } from './risk-exposure-report';
import { RiskTrendReportView } from './risk-trend-report';
import { AiAssistanceReportView } from './ai-assistance-report';
import { TreatmentPerformanceReportView } from './treatment-performance-report';

export { ReportBreadcrumb, ReportDetailLoading, ReportDetailSkeleton } from './report-detail-skeleton';

/*
 * The report detail frame (UI-SPEC §4.2): breadcrumb, header, the as-at line, the Summary strip and
 * the sections. A report is a reading page, so the whole frame is capped at the container width
 * (UI-D15); at 1440 and below the cap has no effect.
 */

/**
 * A report's page: the breadcrumb and the header from the copy map, which render before any data
 * resolves, then the report body. `action` is the header's action slot (the throughput period); it
 * shares one navigation transition with the body, which is busy while a new period loads.
 */
export function ReportDetailLayout({ action, children, copy }: { action?: ReactNode; children: ReactNode; copy: ReportCopy }) {
  return (
    // Phase 21 (21-17; X-73): the report prints as the A4 report document (X-31's hooks), without its chevrons.
    <div className={`${readingPageClassName} print:[&_.lucide-chevron-right]:hidden`} data-report-document="" data-slot="report-page">
      <ReportTransitionProvider>
        <ReportBreadcrumb title={copy.title} />
        <PageHeader action={action} description={copy.description} title={copy.title} />
        <ReportBody>{children}</ReportBody>
      </ReportTransitionProvider>
    </div>
  );
}

function ReportSections({ filters, report }: { filters: ReportScopeFilters; report: Report }) {
  switch (report.key) {
    case 'risk-exposure':
      return <RiskExposureReportView filters={filters} report={report} />;
    case 'treatment-performance':
      return <TreatmentPerformanceReportView report={report} />;
    case 'assessment-throughput':
      return <AssessmentThroughputReportView filters={filters} report={report} />;
    case 'control-effectiveness':
      return <ControlEffectivenessReportView report={report} />;
    case 'cycle-times':
      return <CycleTimesReportView filters={filters} report={report} />;
    case 'risk-trend':
      return <RiskTrendReportView filters={filters} report={report} />;
    case 'ai-assistance':
      return <AiAssistanceReportView report={report} />;
  }
}

const summaryHeadingId = 'report-summary-heading';

/** A report as the server computed it: the as-at line, the Summary tiles, then the sections. */
export function ReportDetailFrame({
  filterRow,
  filters = {},
  report,
  tileFigures = {},
}: {
  /** Phase 20 (20-20): the page's filter row, a client module the loading boundary must not import. */
  filterRow?: ReactNode;
  filters?: ReportScopeFilters;
  report: Report;
  /** P21-E10 (D-26): tile figures read beside the report, each the count of the list its tile opens. */
  tileFigures?: ReportTileFigures;
}) {
  const asAt = asAtLabel(report.today);
  const tiles = reportKpiTiles(report, filters, tileFigures);

  return (
    <div className="space-y-8" data-slot="report-detail">
      {/* Phase 20 (20-20; D-22; 20-UI-SPEC §10): the scope filters of risk exposure and throughput, under the description (review WA-13). */}
      {filterRow}
      <div className="space-y-4">
        <p className="text-xs text-foreground-secondary">
          {asAt.lead}
          <time dateTime={asAt.dateTime}>{asAt.date}</time>
          {asAt.end}
        </p>
        <section aria-labelledby={summaryHeadingId}>
          <h2 className="sr-only" id={summaryHeadingId}>Summary</h2>
          <KpiTileStrip className={kpiStripClassName(tiles.length)}>
            {tiles.map((tile) => (
              <KpiTile
                caption={tile.caption}
                href={tile.href}
                key={tile.key}
                supportingText={tile.supportingText}
                // Phase 21 (21-11; UI-D5): the Risk trend's deltas, in the tile's reserved delta position.
                trend={tile.delta ? <KpiTileDelta change={tile.delta.change} since={tile.delta.since} /> : undefined}
                value={tile.value}
                // Phase 21 (21-14; §4.3): a rate tile, `4.2%`.
                {...(tile.unit === 'percent' ? { valueFormat: 'percent' as const } : {})}
              />
            ))}
          </KpiTileStrip>
        </section>
      </div>
      <ReportSections filters={filters} report={report} />
    </div>
  );
}

/** An analyst's unknown report key (UI-SPEC §7.5). A refused viewer never reaches it. */
export function ReportNotFoundState() {
  return (
    <PageHeader
      action={<Link className={buttonVariants({ variant: 'outline' })} href="/app/reports">View reports</Link>}
      description="Choose a report from the Reports list."
      title="Report not found"
    />
  );
}
