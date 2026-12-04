import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { PermissionDeniedState } from '@/components/states/states';
import { RetryableErrorState } from '@/components/states/retryable-error-state';
import { canReadReports, reportsMetadataTitle } from '@/features/reports/report-access';
import { isReportKey, reportCopy } from '@/features/reports/report-copy';
import { ReportDrillDown, ReportDrillDownHeader, ReportDrillDownLayout, ReportDrillDownRefused } from '@/features/reports/report-drill-down';
import { ReportDrillDownSkeleton } from '@/features/reports/report-drill-down-skeleton';
import { recordsPresentation, recordsRequestInput, type RecordsPresentation } from '@/features/reports/report-records-presentation';
import { recordsReportKeys, reportRecordsRequestSchema, type RecordsReportKey, type ReportRecordsQuery } from '@/features/reports/report-schema';
import { getReportRecords } from '@/features/reports/report-service';
import { ReportsPageHeader } from '@/features/reports/reports-page-header';
import { reportRecordsRefusal, staleLinkRefusal } from '@/lib/api/report-refusal-copy';

type RouteSearchParams = Record<string, string | string[] | undefined>;

type ReportRecordsPageProps = {
  params: Promise<{ reportKey: string }>;
  searchParams: Promise<RouteSearchParams>;
};

/*
 * Phase 21 (21-10; D-10, D-12, D-25 to D-27; X-72): the records behind a report figure. The page mirrors the report
 * page: the shared capability check first (presentation only; Strapi refuses the read itself), so a viewer who may not
 * read reports gets the same header, state and title at every records URL and no analyst read is issued (D-25, 07 §6.3);
 * then the key, then the closed query, which the shared schema parses before any read (a refusal is Z1's stale link);
 * then the one read through the typed layer.
 */

const recordsKeySet: ReadonlySet<string> = new Set(recordsReportKeys);

function isRecordsReportKey(value: string): value is RecordsReportKey {
  return isReportKey(value) && recordsKeySet.has(value);
}

type ParsedRecords = { reportKey: RecordsReportKey; request: ReportRecordsQuery | null };

/** The key and the closed query, or null for a key with no drill-down; `request` is null when the query is refused. */
function parseRecordsAddress(reportKey: string, query: RouteSearchParams): ParsedRecords | null {
  if (!isRecordsReportKey(reportKey)) return null;
  const parsed = reportRecordsRequestSchema.safeParse(recordsRequestInput(reportKey, query));
  if (!parsed.success) return { reportKey, request: null };
  const { key: _key, ...request } = parsed.data;
  return { reportKey, request };
}

export async function generateMetadata({ params, searchParams }: ReportRecordsPageProps): Promise<Metadata> {
  if (!(await canReadReports())) return { title: reportsMetadataTitle };
  const parsed = parseRecordsAddress((await params).reportKey, await searchParams);
  if (!parsed) return { title: reportsMetadataTitle };
  return { title: parsed.request ? recordsPresentation(parsed.reportKey, parsed.request).metadataTitle : reportCopy(parsed.reportKey).metadataTitle };
}

/** The read and its states: the records, Z1's stale link, the permission state, the not-found page or Try again. */
async function ReportRecordsContent({ presentation, reportKey, request }: { presentation: RecordsPresentation; reportKey: RecordsReportKey; request: ReportRecordsQuery }) {
  const result = await getReportRecords(reportKey, request);
  if (result.error) {
    if (result.error.status === 404) notFound();
    const refusal = reportRecordsRefusal(result.error.status, result.error.reason, presentation.reportTitle);
    // Ruling 13: a 403 carries no reason the page may show, so every 403 is the one permission state.
    if (refusal.kind === 'blocked' && refusal.state === 'permission') return <><ReportsPageHeader /><PermissionDeniedState area="reports" /></>;
    if (refusal.kind === 'blocked' && refusal.state === 'stale-link') return <ReportDrillDownRefused reportKey={reportKey} refusal={refusal} />;
    return (
      <ReportDrillDownLayout header={<ReportDrillDownHeader presentation={presentation} />}>
        <RetryableErrorState noun="these records" />
      </ReportDrillDownLayout>
    );
  }
  return <ReportDrillDown presentation={presentation} records={result.data} reportKey={reportKey} request={request} />;
}

export default async function ReportRecordsPage({ params, searchParams }: ReportRecordsPageProps) {
  if (!(await canReadReports())) {
    return (
      <>
        <ReportsPageHeader />
        <PermissionDeniedState area="reports" />
      </>
    );
  }

  const parsed = parseRecordsAddress((await params).reportKey, await searchParams);
  if (!parsed) notFound();
  // Z1: a link the closed query refuses is stale; it is explained without a read.
  if (!parsed.request) return <ReportDrillDownRefused reportKey={parsed.reportKey} refusal={staleLinkRefusal(reportCopy(parsed.reportKey).title)} />;

  const presentation = recordsPresentation(parsed.reportKey, parsed.request);
  return (
    <Suspense fallback={<ReportDrillDownSkeleton columns={presentation.columns} header={<ReportDrillDownHeader presentation={presentation} />} />}>
      <ReportRecordsContent presentation={presentation} reportKey={parsed.reportKey} request={parsed.request} />
    </Suspense>
  );
}
