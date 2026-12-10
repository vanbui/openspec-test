import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';

import { ExportButton } from '@/components/csrm/export/export-button';
import { PermissionDeniedState } from '@/components/states/states';
import { RetryableErrorState } from '@/components/states/retryable-error-state';
import { getAlertSummary } from '@/features/alerts/alert-service';
import { exportReportAction } from '@/features/exports/export-actions';
import { exportReportScopeSentence } from '@/features/exports/export-scope';
import { exportReport as reportExportSpec } from '@/features/exports/export-vocabulary';
import { PrintButton } from '@/features/reports/print-button';
import { canReadReports, reportSessionCapabilities, reportsMetadataTitle } from '@/features/reports/report-access';
import { isReportKey, reportCopy, type ReportKey } from '@/features/reports/report-copy';
import { ReportDetailFrame, ReportDetailLayout, ReportDetailSkeleton } from '@/features/reports/report-detail';
import { ReportPrintNote } from '@/features/reports/report-index';
import { ReportFilters } from '@/features/reports/report-filters';
import { ReportPeriodControl } from '@/features/reports/report-period-control';
import { asAtLabel, parseReportScopeFilters, reportScopeChips, zeroedReport, type ReportScopeFilters, type ReportTileFigures } from '@/features/reports/report-presentation';
import { isPeriodReportKey, REPORT_PARAMETERS, reportPeriodOf } from '@/features/reports/report-periods';
import type { Report, ReportPeriod } from '@/features/reports/report-schema';
import { getReport } from '@/features/reports/report-service';
import { ReportsPageHeader } from '@/features/reports/reports-page-header';
import { can } from '@/lib/capabilities/capability-adapter';
import { E2eUiStateBoundary, resolveE2eUiState } from '@/lib/testing/e2e-ui-state';
import { readViewerTimeZone } from '@/lib/time/viewer-time-zone';

type RouteSearchParams = Record<string, string | string[] | undefined>;

type ReportPageProps = {
  params: Promise<{ reportKey: string }>;
  searchParams: Promise<RouteSearchParams>;
};

/*
 * The capability check (report-access.ts, shared with the records page; Phase 21 F-B23) is resolved before the key is
 * even read, in the page and in its metadata, so a viewer who may not read reports gets the same header, state and
 * document title for every key and cannot tell a real report from an invented one (D-16, T-07-07-01).
 */
export async function generateMetadata({ params }: Pick<ReportPageProps, 'params'>): Promise<Metadata> {
  if (!(await canReadReports())) return { title: reportsMetadataTitle };
  const { reportKey } = await params;
  return { title: isReportKey(reportKey) ? reportCopy(reportKey).metadataTitle : reportsMetadataTitle };
}

/**
 * Only a report whose REPORT_PARAMETERS entry takes a period has one (Phase 21 F-B16): an absent or unknown value reads
 * as the report's default (UI-D8), six months, or twelve for the Risk trend (21-11; UI-D10).
 */
function periodOf(reportKey: ReportKey, query: RouteSearchParams): ReportPeriod | undefined {
  return isPeriodReportKey(reportKey) ? reportPeriodOf(reportKey, query.period) : undefined;
}

/*
 * The header's actions (19-UI-SPEC §1, UI-D1): the throughput period control, then Print and Export together, Export last
 * in the markup (Phase 21 21-17; X-73: `Print` before `Export`). Two groups share the administration header's wrapper, so
 * the phone stack and the keyboard read Export last while the period control keeps the right edge on desktop.
 */
function reportHeaderAction(period: ReportPeriod | undefined, printButton?: ReactNode, exportButton?: ReactNode): ReactNode {
  const periodControl = period === undefined ? undefined : <ReportPeriodControl period={period} />;
  const buttons = printButton && exportButton
    ? <div className="flex flex-col gap-2 md:flex-row">{printButton}{exportButton}</div>
    : printButton ?? exportButton;
  if (!periodControl || !buttons) return periodControl ?? buttons;
  return <div className="flex w-full flex-col gap-2 md:w-auto md:flex-row-reverse">{periodControl}{buttons}</div>;
}

/*
 * The header's Export (Phase 19 X-30, D-22, UI-D5): a fixed-table view of the report's tables in the vocabulary's (the
 * page's) order, with no column choice. The scope comes from this read's as-at date, so no second read is made; the
 * action is bound to the report's key and sends the report's own query, the period and the scope filters.
 */
function ReportExport({ filters = {}, period, report, reportKey }: { filters?: ReportScopeFilters; period?: ReportPeriod; report: Report; reportKey: ReportKey }) {
  const { title } = reportCopy(reportKey);
  const tables = reportExportSpec(reportKey).tables.map(({ heading, key }) => ({ key, heading }));
  // Phase 20 review WA-04, WC-01 (D-22; X-30): the file holds the filtered figures the page shows, and the dialog names the filters.
  return (
    <ExportButton
      action={exportReportAction.bind(null, reportKey)}
      chips={reportScopeChips(filters).map(({ label, value }) => ({ label, value }))}
      fixedTables={tables}
      heading={title}
      multiplePages={false}
      query={{ ...(period === undefined ? {} : { period: `${period}` }), ...filters }}
      scope={exportReportScopeSentence({ title, asAt: asAtLabel(report.today).date, ...(period === undefined ? {} : { period: `${period} months` }), tables: tables.length })}
      searchActive={false}
      total={tables.length}
      view={`report:${reportKey}`}
    />
  );
}

/*
 * One server-computed report (D-13) under its header, which renders here, after the read, in every state (the Export
 * placement pattern, the pilot's ruling of 2026-10-16). Export shows only when the read returned the report, no E2E
 * presentation fixture replaced it, and the session holds reports:export; the server refuses every other export (D-16).
 * The guarded E2E fixture resolves only after a successful read.
 */
export async function ReportDetailContent({ reportKey, searchParams }: { reportKey: ReportKey; searchParams: Promise<RouteSearchParams> }) {
  const query = await searchParams;
  const period = periodOf(reportKey, query);
  // Phase 20 (20-20; D-22): a report that takes the scope (Phase 21 F-B16) narrows by the URL's closed scope filters.
  const scoped = REPORT_PARAMETERS[reportKey].scope;
  const filters = scoped ? parseReportScopeFilters(query) : {};
  /*
   * P21-E10 (D-26): Rated Ineffective is the ineffective-control alerts' own count, the list it opens, read beside the
   * control-effectiveness report; a failed read leaves that one tile Not available.
   */
  const [result, alertSummary] = await Promise.all([
    getReport(reportKey, { ...(period === undefined ? {} : { period }), ...filters }),
    reportKey === 'control-effectiveness' ? getAlertSummary() : null,
  ]);
  const tileFigures: ReportTileFigures = alertSummary ? { ineffectiveControlAlerts: alertSummary.data?.byKind['ineffective-control'] ?? null } : {};
  const copy = reportCopy(reportKey);
  const page = (body: ReactNode, printButton?: ReactNode, exportButton?: ReactNode) => (
    <ReportDetailLayout action={reportHeaderAction(period, printButton, exportButton)} copy={copy}>{body}</ReportDetailLayout>
  );
  if (result.error?.status === 403) return page(<PermissionDeniedState area="reports" />);
  if (result.error) return page(<RetryableErrorState noun="this report" />);

  const fixtureState = resolveE2eUiState(query);
  if (fixtureState === 'loading') return page(<E2eUiStateBoundary state={fixtureState}><ReportDetailSkeleton reportKey={reportKey} /></E2eUiStateBoundary>);
  if (fixtureState === 'error') return page(<E2eUiStateBoundary state={fixtureState}><RetryableErrorState noun="this report" /></E2eUiStateBoundary>);
  if (fixtureState === 'permission') return page(<E2eUiStateBoundary state={fixtureState}><PermissionDeniedState area="reports" /></E2eUiStateBoundary>);
  if (fixtureState === 'empty') return page(<E2eUiStateBoundary state={fixtureState}><ReportDetailFrame report={zeroedReport(result.data)} tileFigures={alertSummary ? { ineffectiveControlAlerts: 0 } : {}} /></E2eUiStateBoundary>);

  const exportButton = can('reports:export', await reportSessionCapabilities())
    ? <ReportExport filters={filters} period={period} report={result.data} reportKey={reportKey} />
    : undefined;
  const filterRow = scoped ? <ReportFilters filters={filters} /> : undefined;
  const frame = <ReportDetailFrame filterRow={filterRow} filters={filters} report={result.data} tileFigures={tileFigures} />;
  // Phase 21 (21-17; X-73; pilot amendment 6): Print shows only on the report the read returned, closed by the print-only note.
  const body = (
    <>
      {fixtureState ? <E2eUiStateBoundary state={fixtureState}>{frame}</E2eUiStateBoundary> : frame}
      <ReportPrintNote printedAt={new Date().toISOString()} timeZone={await readViewerTimeZone()} today={result.data.today} />
    </>
  );
  return page(body, <PrintButton />, exportButton);
}

export default async function ReportPage({ params, searchParams }: ReportPageProps) {
  if (!(await canReadReports())) {
    return (
      <>
        <ReportsPageHeader />
        <PermissionDeniedState area="reports" />
      </>
    );
  }

  const { reportKey } = await params;
  if (!isReportKey(reportKey)) notFound();

  const period = periodOf(reportKey, await searchParams);

  // The static header the fallback shows carries the period control alone; Export renders only after the read.
  return (
    <Suspense fallback={<ReportDetailLayout action={reportHeaderAction(period)} copy={reportCopy(reportKey)}><ReportDetailSkeleton reportKey={reportKey} /></ReportDetailLayout>}>
      <ReportDetailContent reportKey={reportKey} searchParams={searchParams} />
    </Suspense>
  );
}
