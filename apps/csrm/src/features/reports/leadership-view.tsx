import type { ReactNode } from 'react';

import { KpiTile, KpiTileStrip } from '@/components/csrm/kpi-tile';
import { KpiTileDelta } from '@/components/csrm/kpi-tile-trend';
import { RecordLink } from '@/components/csrm/record-link';
import { RiskTrendChart } from '@/components/csrm/risk-trend-chart';
import { RetryableErrorState } from '@/components/states/retryable-error-state';
import { EmptyState, PermissionDeniedState } from '@/components/states/states';
import { Card } from '@/components/ui/card';
import type { TransportResult } from '@/lib/api/transport/server-client';
import { QueueAgeing } from './queue-ageing';
import { reportCopy, type ReportKey } from './report-copy';
import { isPeriodReportKey } from './report-periods';
import {
  acceptedReviewRows,
  aiRunsPeriodDescription,
  cycleTimesHistoryLine,
  formatReportCount,
  hasReleasedOpenRisks,
  hasStageTimes,
  noStageTimesYet,
  queueAgeingViews,
  reportEmptyStates,
  reportKpiTiles,
  reportSectionCopy,
  riskTrendChartProps,
  riskTrendDescription,
  stagesCompletedDescription,
  stageTimesRows,
  underAssessmentMatrixRow,
  type ReportEmptyCopy,
  type ReportKpiTile,
} from './report-presentation';
import type { AiAssistanceReport, CycleTimesReport, ReportPeriod, RiskExposureReport, RiskTrendReport } from './report-schema';
import { getReport } from './report-service';
import { StatisticTable } from './report-statistic-table';
import { RiskMatrixBody, UnderAssessmentMatrixLinkRow } from './risk-exposure-report';

/*
 * Phase 21 (21-17; D-17, D-19, D-25, D-26, D-27; 07 D-34; 21-UI-SPEC §3, UI-D9): the leadership view that leads the
 * Reports index. A Server Component: it reads the risk-trend, risk-exposure, cycle-times and AI assistance reports in
 * parallel through the typed report service, and draws six sections in UI-D9's order, each from its read or its compact
 * error, so one failed read never hides another section. Every figure links as its report page links it, from the same
 * presentation builders (report-presentation.ts), so a figure here equals the list its report opens. Strapi authorises
 * every read; the index checks the reports capability before it calls these reads (D-17, D-25).
 */

/** The leadership view's period: twelve months, as 21-08, 21-11 and 21-14 name it. */
const leadershipPeriod = 12 as const satisfies ReportPeriod;

/** A section's read, or null when the server does not serve that report to the viewer (so it is never read). */
type LeadershipRead<T> = TransportResult<T> | null;

export type LeadershipReads = {
  riskTrend: LeadershipRead<RiskTrendReport>;
  riskExposure: LeadershipRead<RiskExposureReport>;
  cycleTimes: LeadershipRead<CycleTimesReport>;
  aiAssistance: LeadershipRead<AiAssistanceReport>;
};

const unexpectedFailure = { data: null, error: { message: 'The CSRM service is unavailable. Please try again later.' } } as const;

function settled<T>(result: PromiseSettledResult<LeadershipRead<T>>): LeadershipRead<T> {
  return result.status === 'fulfilled' ? result.value : unexpectedFailure;
}

/**
 * The four reads, in parallel, each settled alone (07 D-34). Only a report the server serves the viewer is read: the
 * served definitions list it (D-17), so an analyst without a report's underlying read is never sent to it.
 */
export async function readLeadershipReports(servedKeys: readonly string[]): Promise<LeadershipReads> {
  const served = (key: ReportKey) => servedKeys.includes(key);
  const [riskTrend, riskExposure, cycleTimes, aiAssistance] = await Promise.allSettled([
    served('risk-trend') ? getReport('risk-trend', { period: leadershipPeriod }) : null,
    served('risk-exposure') ? getReport('risk-exposure') : null,
    served('cycle-times') ? getReport('cycle-times', { period: leadershipPeriod }) : null,
    served('ai-assistance') ? getReport('ai-assistance', { period: leadershipPeriod }) : null,
  ]);
  return { riskTrend: settled(riskTrend), riskExposure: settled(riskExposure), cycleTimes: settled(cycleTimes), aiAssistance: settled(aiAssistance) };
}

/** The reads' as-at date: the server's today on the first read that returned a report, or null when none did. */
export function leadershipToday(reads: LeadershipReads): string | null {
  for (const read of [reads.riskTrend, reads.riskExposure, reads.cycleTimes, reads.aiAssistance]) if (read?.data) return read.data.today;
  return null;
}

/* ------------------------------------------------------------ presentation (no copy is assembled in JSX) */

/** `Open the {report title} report`, opening the report with the view's period where the report takes one (§3.1). */
function reportFooterLink(key: ReportKey): { label: string; href: string } {
  const path = `/app/reports/${key}`;
  return { label: `Open the ${reportCopy(key).title} report`, href: isPeriodReportKey(key) ? `${path}?period=${leadershipPeriod}` : path };
}

/** §3.2 item 1's fourth tile: the overdue decision reviews, opening the Accepted risks view at `Decision review: Overdue`. */
function reviewsOverdueTile(report: RiskExposureReport): ReportKpiTile {
  return {
    key: 'reviews-overdue',
    caption: 'Reviews overdue',
    value: report.acceptedReviews.accepted.overdue,
    supportingText: 'Accepted risks and exceptions',
    // The Overdue row of the report's review-state table opens exactly this list (acceptedReviewRows).
    href: '/app/risks?stage=released&state=open&treatmentAction=Accept&decisionReview=overdue',
  };
}

const timeToReleaseTileKeys = new Set(['median-days-to-release', 'p90-days-to-release']);

/** The view's sections, each with its caption, its read's outcome and the noun its compact error completes. */
const sectionCopy = {
  summary: { id: 'leadership-summary', caption: 'Summary', errorNoun: 'the summary' },
  trend: { id: 'leadership-trend', caption: 'Open released risks by residual rating', errorNoun: 'open released risks by residual rating' },
  matrix: { id: 'leadership-risk-matrix', caption: 'Risk matrix', errorNoun: 'the risk matrix' },
  stages: { id: 'leadership-stage-times', caption: 'Time to release and stage times', errorNoun: 'time to release and stage times' },
  accepted: { id: 'leadership-accepted', caption: 'Accepted risks and exceptions', errorNoun: 'accepted risks and exceptions' },
  ai: { id: 'leadership-ai-assistance', caption: 'AI assistance', errorNoun: 'AI assistance' },
} as const;

const stageCaptions = { stages: 'Time in each stage', ageing: 'Queue ageing' } as const;

const viewHeadingId = 'leadership-view-heading';

/* ------------------------------------------------------------ parts */

function SectionFailure({ read, noun }: { read: TransportResult<unknown>; noun: string }) {
  // Any 403 shows the permission state (21-UI-SPEC pilot amendment 9); any other failure the retryable compact error.
  return read.error?.status === 403
    ? <PermissionDeniedState area="reports" density="compact" headingLevel="h4" />
    : <RetryableErrorState density="compact" headingLevel="h4" noun={noun} />;
}

function SectionEmpty({ copy }: { copy: ReportEmptyCopy }) {
  return copy.kind === 'cleared'
    ? <EmptyState density="compact" description={copy.description} headingLevel="h4" kind="cleared" noun={copy.noun} />
    : <EmptyState density="compact" description={copy.description} headingLevel="h4" noun={copy.noun} title={copy.title} />;
}

function Tiles({ className, tiles }: { className?: string; tiles: readonly ReportKpiTile[] }) {
  return (
    <KpiTileStrip className={className}>
      {tiles.map((tile) => (
        <KpiTile
          caption={tile.caption}
          href={tile.href}
          key={tile.key}
          supportingText={tile.supportingText}
          trend={tile.delta ? <KpiTileDelta change={tile.delta.change} since={tile.delta.since} /> : undefined}
          value={tile.value}
          {...(tile.unit === 'percent' ? { valueFormat: 'percent' as const } : {})}
        />
      ))}
    </KpiTileStrip>
  );
}

/** One section: 07 §4.3's card with an h3 micro-label caption, its scope line, its body and its report's footer link. */
function LeadershipSection({ caption, children, description, footer, id }: {
  id: string;
  caption: string;
  description: string;
  footer: ReportKey;
  children: ReactNode;
}) {
  const headingId = `${id}-heading`;
  const link = reportFooterLink(footer);
  return (
    <Card className="min-w-0 gap-0 py-4 sm:py-5">
      <section aria-labelledby={headingId} className="@container min-w-0 px-4 sm:px-5" data-slot="leadership-section" id={id}>
        <h3 className="micro-label text-muted-foreground" id={headingId}>{caption}</h3>
        <p className="mt-1 text-sm text-foreground-secondary">{description}</p>
        <div className="mt-4 space-y-4">{children}</div>
        {/* 21-UI-SPEC §3.4: the footer links do not print. */}
        <p className="mt-4 text-sm" data-print="hidden">
          <RecordLink href={link.href}>{link.label}</RecordLink>
        </p>
      </section>
    </Card>
  );
}

function SummarySection({ exposure, trend }: { trend: LeadershipReads['riskTrend']; exposure: LeadershipReads['riskExposure'] }) {
  if (!trend && !exposure) return null;
  const copy = sectionCopy.summary;
  const failure = [trend, exposure].find((read) => read?.error);
  const tiles = [
    ...(trend?.data ? reportKpiTiles(trend.data) : []),
    ...(exposure?.data ? [reviewsOverdueTile(exposure.data)] : []),
  ];
  return (
    <section aria-labelledby={`${copy.id}-heading`} data-slot="leadership-summary" id={copy.id}>
      <h3 className="sr-only" id={`${copy.id}-heading`}>{copy.caption}</h3>
      {/* §3.3: two by two on a phone, four in a row from lg. */}
      {failure ? <SectionFailure noun={copy.errorNoun} read={failure} /> : <Tiles className="grid-cols-2 lg:grid-cols-4" tiles={tiles} />}
    </section>
  );
}

function TrendSection({ read }: { read: TransportResult<RiskTrendReport> }) {
  const copy = sectionCopy.trend;
  const chart = read.data ? riskTrendChartProps(read.data) : null;
  return (
    <LeadershipSection caption={copy.caption} description={riskTrendDescription(leadershipPeriod)} footer="risk-trend" id={copy.id}>
      {read.error ? <SectionFailure noun={copy.errorNoun} read={read} />
        : chart ? <RiskTrendChart {...chart} /> : (
          // 22-UI-SPEC pilot amendment 6: Not available says why.
          <div className="space-y-1">
            <p className="text-sm text-foreground-secondary">Not available</p>
            <p className="text-xs text-foreground-secondary">The trend is over its counting limits, so no partial figure is shown.</p>
          </div>
        )}
    </LeadershipSection>
  );
}

function MatrixSection({ read }: { read: TransportResult<RiskExposureReport> }) {
  const copy = sectionCopy.matrix;
  const report = read.data;
  return (
    <LeadershipSection caption={copy.caption} description={reportSectionCopy.riskMatrix.description} footer="risk-exposure" id={copy.id}>
      {!report ? <SectionFailure noun={copy.errorNoun} read={read} /> : (
        <>
          {hasReleasedOpenRisks(report) ? <RiskMatrixBody filters={{}} report={report} /> : <SectionEmpty copy={reportEmptyStates.releasedOpenRisks} />}
          {/* §3.2 item 3 (F-B20; 21-UI-SPEC pilot amendment item 4): after the matrices, the Risks not yet released. */}
          <UnderAssessmentMatrixLinkRow row={underAssessmentMatrixRow(report)} />
        </>
      )}
    </LeadershipSection>
  );
}

function StageTimesSection({ read }: { read: TransportResult<CycleTimesReport> }) {
  const copy = sectionCopy.stages;
  const report = read.data;
  const tiles = report ? reportKpiTiles(report).filter((tile) => timeToReleaseTileKeys.has(tile.key)) : [];
  const ageing = report ? queueAgeingViews(report.queueAgeing) : null;
  const history = report ? cycleTimesHistoryLine(report) : null;
  const tableCopy = reportSectionCopy.timeInEachStage;
  return (
    <LeadershipSection caption={copy.caption} description={stagesCompletedDescription(leadershipPeriod)} footer="cycle-times" id={copy.id}>
      {!report || !ageing ? <SectionFailure noun={copy.errorNoun} read={read} /> : (
        <>
          <Tiles className="grid-cols-2" tiles={tiles} />
          <div className="space-y-2">
            <h4 className="text-xs font-medium text-foreground-secondary">{stageCaptions.stages}</h4>
            {hasStageTimes(report) ? (
              <StatisticTable
                caption={stageCaptions.stages}
                columns={tableCopy.columns}
                rowHeader={tableCopy.rowHeader}
                rows={stageTimesRows(report).map((row) => ({ key: row.key, label: row.label, cells: [row.median, row.p90, { text: row.episodes }] }))}
              />
            ) : <SectionEmpty copy={{ ...noStageTimesYet(report), title: 'No stage times yet' }} />}
          </div>
          <div className="space-y-2">
            <h4 className="text-xs font-medium text-foreground-secondary">{stageCaptions.ageing}</h4>
            {/* §3.2 item 4: the team's ageing, with no Show control; the history line follows once. */}
            {/* UI-2: under the section's h3 caption and this h4, the empty state heads at h5. */}
            <QueueAgeing emptyHeadingLevel="h5" history={null} showControl={false} team={ageing.team} yours={ageing.yours} />
          </div>
          {history ? <p className="text-xs text-foreground-secondary" data-slot="leadership-history">{history}</p> : null}
        </>
      )}
    </LeadershipSection>
  );
}

function AcceptedSection({ read }: { read: TransportResult<RiskExposureReport> }) {
  const copy = sectionCopy.accepted;
  const report = read.data;
  const tableCopy = reportSectionCopy.acceptedReviews;
  return (
    <LeadershipSection caption={copy.caption} description={tableCopy.description} footer="risk-exposure" id={copy.id}>
      {!report ? <SectionFailure noun={copy.errorNoun} read={read} />
        : !hasReleasedOpenRisks(report) ? <SectionEmpty copy={reportEmptyStates.releasedOpenRisks} /> : (
          <StatisticTable
            caption={tableCopy.caption}
            columns={tableCopy.columns}
            rowHeader={tableCopy.rowHeader}
            rows={acceptedReviewRows(report.acceptedReviews).map((row) => ({
              key: row.key,
              label: row.label,
              cells: row.values.map((value, index) => ({ text: formatReportCount(value), ...(row.cells?.[index] ? { link: row.cells[index] } : {}) })),
            }))}
          />
        )}
    </LeadershipSection>
  );
}

function AiSection({ read }: { read: TransportResult<AiAssistanceReport> }) {
  const copy = sectionCopy.ai;
  // §3.2 item 6: the report's tiles without `Runs in period`.
  const tiles = read.data ? reportKpiTiles(read.data).filter((tile) => tile.key !== 'runs-in-period') : [];
  return (
    <LeadershipSection caption={copy.caption} description={aiRunsPeriodDescription(leadershipPeriod)} footer="ai-assistance" id={copy.id}>
      {/* §3.3: one column on a phone, three in a row once the section reaches its @lg size. */}
      {read.error ? <SectionFailure noun={copy.errorNoun} read={read} /> : <Tiles className="@lg:grid-cols-3" tiles={tiles} />}
    </LeadershipSection>
  );
}

/**
 * The leadership view (§3.1, §3.2): h2 `Leadership view` with its description, then the six sections. When every read
 * failed, one retryable error stands in for them; when the server serves the viewer none of the four reports, nothing.
 */
export function LeadershipView({ reads }: { reads: LeadershipReads }) {
  const attempted = [reads.riskTrend, reads.riskExposure, reads.cycleTimes, reads.aiAssistance].filter((read) => read !== null);
  if (attempted.length === 0) return null;
  const allFailed = attempted.every((read) => read.error);

  return (
    // 21-UI-SPEC §3.4 (X-73): the view prints as the A4 report document (X-31's hooks), without its chevrons.
    <section
      aria-labelledby={viewHeadingId}
      className="w-full max-w-container-max space-y-6 print:[&_.lucide-chevron-right]:hidden"
      data-report-document=""
      data-slot="leadership-view"
    >
      <div className="space-y-1">
        <h2 className="text-heading-md text-foreground" id={viewHeadingId}>Leadership view</h2>
        <p className="text-sm text-foreground-secondary">For risk committees and leaders. Released Risks only, unless a section says otherwise.</p>
      </div>
      {allFailed ? <RetryableErrorState density="compact" headingLevel="h3" noun="the leadership view" /> : (
        <>
          <SummarySection exposure={reads.riskExposure} trend={reads.riskTrend} />
          {reads.riskTrend ? <TrendSection read={reads.riskTrend} /> : null}
          {reads.riskExposure ? <MatrixSection read={reads.riskExposure} /> : null}
          {reads.cycleTimes ? <StageTimesSection read={reads.cycleTimes} /> : null}
          {/* §3.3: sections 5 and 6 side by side from lg, stacked below it in DOM order. */}
          {reads.riskExposure || reads.aiAssistance ? (
            <div className="grid min-w-0 gap-6 lg:grid-cols-2" data-slot="leadership-pair">
              {reads.riskExposure ? <AcceptedSection read={reads.riskExposure} /> : null}
              {reads.aiAssistance ? <AiSection read={reads.aiAssistance} /> : null}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
