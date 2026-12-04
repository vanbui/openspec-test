import type { AssessmentRating } from '../assessments/assessment-schema';
import { statusLabel } from '../../components/csrm/status-badge';
import { requestStatuses, type RequestStatus } from '../requests/request-domain';
import { ageBandLabel, ageBands, type AgeBand, formatFallbackLine, formatHistoryLine, formatPartialMonth, formatPercentileShortfall, formatRate, formatSampleLine, formatStatisticDays, formatMonth } from './metrics-format';
import { requestStageLabel } from './metrics-status-presentation';
import { aiRunOperationLabel } from './ai-run-presentation';
import type {
  AssessmentThroughputReport,
  ControlEffectivenessReport,
  CycleTimesReport,
  Report,
  RiskExposureReport,
  RiskTrendMonth,
  RiskTrendReport,
  TreatmentPerformanceReport,
  AiAssistanceReport,
} from './report-schema';
import type { RiskTrendChartProps, RiskTrendRating } from '../../components/csrm/risk-trend-chart';

/*
 * Every word and row a report screen shows (UI-SPEC §4.4, §7.4). Strapi computes every figure
 * (D-02, D-13); these functions only order, label and word what the report carries, so no copy is
 * assembled in JSX and the browser never re-derives a count, a month or a median.
 */

type RatingCounts = RiskExposureReport['byResidualRating'];
type TreatmentStatusCounts = RiskExposureReport['residualByTreatmentStatus']['Critical'];
type ExposedSystems = RiskExposureReport['exposedSystems'];
type ThroughputMonth = AssessmentThroughputReport['released']['months'][number];
type MedianDaysToRelease = AssessmentThroughputReport['medianDaysToRelease'];
type RequestStatusCounts = AssessmentThroughputReport['requestsByStatus'];

/** A link that opens the records a figure counts or a row header describes, named for what it opens (X-10). */
export type ReportLink = { href: string; accessibleName: string };

/**
 * One table row: its row header, then one figure per numeric column. `cells` aligns with `values`: a
 * figure's list link, or null where the figure is zero or no list holds exactly its records. `header`
 * opens the records the row describes when its figures cannot (UI-SPEC §8.1).
 */
export type ReportTableRow = {
  key: string;
  label: string;
  values: readonly number[];
  header?: ReportLink;
  cells?: readonly (ReportLink | null)[];
};

/** One bar of a report chart, labelled in plain text. */
export type ReportBar = { key: string; label: string; labelText: string; value: number; partial?: boolean };

/** The bars of a one-figure table, in the table's order: the chart and its table always agree. */
export function singleValueBars(rows: readonly ReportTableRow[]): ReportBar[] {
  return rows.map((row) => ({ key: row.key, label: row.label, labelText: row.label, value: row.values[0] ?? 0 }));
}

/** A tile of the report's Summary strip (UI-SPEC §4.4). A tile with `href` opens a list whose total equals its value. */
export type ReportKpiTile = {
  key: string;
  caption: string;
  value: number | null;
  supportingText?: string;
  href?: string;
  /** Phase 21 (21-11; UI-D5; §2.1): the change since the first month, shown in the tile's reserved delta position. */
  delta?: { change: number; since: string };
  /** Phase 21 (21-14; §4.3): a rate the tile shows as `4.2%`; a count by default. */
  unit?: 'percent';
};

const reportDateFormat = new Intl.DateTimeFormat('en-AU', { dateStyle: 'medium', timeZone: 'UTC' });
const reportMonthFormats = {
  short: new Intl.DateTimeFormat('en-AU', { month: 'short', timeZone: 'UTC' }),
  long: new Intl.DateTimeFormat('en-AU', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
} as const;
const reportCountFormat = new Intl.NumberFormat('en-AU');

/** A calendar date the server sent, read at UTC midnight so it never slips a day in any zone. */
function utcCalendarDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00.000Z`);
}

/** A figure as en-AU text ("1,204"), for table cells and notes. */
export function formatReportCount(value: number): string {
  return reportCountFormat.format(value);
}

export type AsAtLabel = { text: string; lead: string; date: string; dateTime: string; end: string };

/** "Computed from current records as at 24 Sept 2026.", from the server's own today (D-02). */
export function asAtLabel(today: string): AsAtLabel {
  const date = reportDateFormat.format(utcCalendarDate(today));
  const lead = 'Computed from current records as at ';
  const end = '.';
  return { text: `${lead}${date}${end}`, lead, date, dateTime: today, end };
}

/** A month the server sent, en-AU at UTC: "Sept" for chart labels, "September 2026" for tables. */
export function formatReportMonth(monthStart: string, style: 'long' | 'short'): string {
  return reportMonthFormats[style].format(utcCalendarDate(monthStart));
}

/** "April 2026 to September 2026": the first and last months of a throughput period. */
export function throughputRangeLabel(months: readonly { monthStart: string }[]): string {
  const first = months.at(0);
  const last = months.at(-1);
  if (!first || !last) return '';
  const start = formatReportMonth(first.monthStart, 'long');
  const end = formatReportMonth(last.monthStart, 'long');
  return start === end ? start : `${start} to ${end}`;
}

/* ------------------------------------------------------------ figure links */

/*
 * Every figure link is an internal path built here, never in JSX, from the target list's own closed filter
 * vocabulary (D-35, T-11-42): a served value (an id, a date, a stored status) is encoded, and the list
 * re-validates its URL. The names follow UI-SPEC §8.1 and begin with the visible figure or label (WCAG 2.5.3).
 */

/** A Risk register list filtered by `filters`, in the given order, each value encoded. */
function riskListHref(filters: Readonly<Record<string, string>>): string {
  return `/app/risks?${new URLSearchParams(filters).toString()}`;
}

/** "{n} {Risk|Risks}: {row label}", with ", {column label}" in a table of more than one figure column. */
export function cellLinkName(count: number, rowLabel: string, columnLabel?: string): string {
  const counted = `${formatReportCount(count)} ${count === 1 ? 'Risk' : 'Risks'}`;
  return columnLabel ? `${counted}: ${rowLabel}, ${columnLabel}` : `${counted}: ${rowLabel}`;
}

/** "{n} released in {Month Year}": a month cell of the throughput report. */
export function monthLinkName(count: number, monthStart: string): string {
  return `${formatReportCount(count)} released in ${formatReportMonth(monthStart, 'long')}`;
}

/** "{n} {request|requests}: {status label}": a lifecycle cell of the throughput report. */
export function lifecycleLinkName(count: number, statusLabel: string): string {
  return `${formatReportCount(count)} ${count === 1 ? 'request' : 'requests'}: ${statusLabel}`;
}

/** "{label}: view {what}": a row header that opens the records its row describes. */
export function rowHeaderLinkName(label: string, what: string): string {
  return `${label}: view ${what}`;
}

/** A figure's link, or null for a zero, which stays plain (X-10). */
function figureLink(count: number, href: string, accessibleName: string): ReportLink | null {
  return count > 0 ? { href, accessibleName } : null;
}

/** A text link beside a note, such as "View Critical" after the no-impacted-system note (UI-SPEC §9.3). */
export type ReportTextLink = ReportLink & { label: string };

/** The register filters of every released risk-exposure figure: open Risks whose risk assessment is released (D-40). */
const releasedOpenFilters = { state: 'open', stage: 'released' } as const;

/** A rating's register filter value: the rating, or `none` for a Risk with no rating (D-35). */
function ratingFilterValue(rating: AssessmentRating | null): string {
  return rating ?? 'none';
}

/**
 * The period's released Risk Assessments, as the list's own filters read them: approved, released from
 * `approvedFrom` to `approvedTo` inclusive (11-07). Both dates are calendar dates the server sent.
 */
function releasedAssessmentsHref(approvedFrom: string, approvedTo: string): string {
  return `/app/review/assessments?status=approved&approvedFrom=${encodeURIComponent(approvedFrom)}&approvedTo=${encodeURIComponent(approvedTo)}`;
}

/** The open Risks that hold mitigation controls, in either stage: what the Mitigation controls tile opens (D-36). */
const mitigationControlRisksHref = '/app/risks?mitigationStatus=any&state=open';

/* ---------------------------------------------------------------- KPI tiles */

/** The list of every overdue treatment: the risk-treatment-overdue alerts, the same D-04 predicate. */
export const overdueTreatmentsHref = '/app/alerts?kind=risk-treatment-overdue';

/** The treatments due within the product's due-soon window: the risk-treatment-due-soon alerts (D-38). */
const dueSoonTreatmentsHref = '/app/alerts?kind=risk-treatment-due-soon';

/** The register's open treatments due after the window, and those with no target date, by the shared rule (D-35). */
const dueLaterTreatmentsHref = '/app/risks?dueState=later';
const noTargetDateTreatmentsHref = '/app/risks?dueState=no-target-date';

/** The register's released open Risks: the population of every released risk-exposure figure (D-40). */
const releasedOpenRisksHref = '/app/risks?state=open&stage=released';

/** "Due within 14 days", with the window the server sent (D-38); never hard-coded. */
export function dueWithinWindowLabel(dueWindowDays: number): string {
  return `Due within ${formatReportCount(dueWindowDays)} ${dueWindowDays === 1 ? 'day' : 'days'}`;
}

/** What the median is computed over, or why there is none. A null median is never shown as zero. */
function medianSupportingText(median: MedianDaysToRelease): string {
  if (median.value === null) return 'No release in this period has a submission date.';
  const count = formatReportCount(median.sampleSize);
  const releases = median.sampleSize === 1 ? 'release' : 'releases';
  // A capped sample is the newest releases in the period (D-03), and the line says so.
  return median.truncated
    ? `Across the ${count} most recent ${releases} with a submission date`
    : `Across ${count} ${releases} with a submission date`;
}

/* ------------------------------------------------------------ cycle times (Phase 21, 21-08) */

/** The server's sample cap for a statistic (THROUGHPUT_SAMPLE_CAP), which a capped sample's line names (21-UI-SPEC §2.3). */
const statisticSampleCap = 5_000;

/** The fewest values a 90th percentile is served from (STAGE_PERCENTILE_MIN_SAMPLE). */
const percentileMinSample = 10;

/** The first day of the oldest month of a period of `period` months ending with `today`'s month, as the server counts it. */
export function reportPeriodStart(today: string, period: number): string {
  const [year, month] = today.split('-').map(Number);
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1 - (period - 1), 1)).toISOString().slice(0, 10);
}

/** `Across {k} releases`, then `Newest 5,000 only.` when capped and the submission-date fallback line when it applies (§2.3). */
function timeToReleaseSupportingText(timeToRelease: CycleTimesReport['timeToRelease']): string {
  const sample = formatSampleLine(timeToRelease.truncated
    ? { sampleSize: timeToRelease.sampleSize, unit: 'release', truncated: true, cap: statisticSampleCap }
    : { sampleSize: timeToRelease.sampleSize, unit: 'release', truncated: false });
  if (!(timeToRelease.submissionFallbackCount > 0)) return sample;
  return `${sample.endsWith('.') ? sample : `${sample}.`} ${formatFallbackLine(timeToRelease.submissionFallbackCount)}`;
}

/** The team's open requests over ten working days in their current stage: what the Over 10 tile counts and opens. */
export function overTenWorkingDays(report: Pick<CycleTimesReport, 'queueAgeing'>): number {
  return report.queueAgeing.team.rows.reduce((sum, row) => sum + row.bands['over-10'], 0);
}

/** The review queue's open requests over ten working days in their stage: the Over 10 tile's list (21-07's filter). */
const overTenWorkingDaysHref = '/app/review/requests?queue=open&ageBand=over-10';

/** The history line (§2.3), or null before any stage row is recorded. */
export function cycleTimesHistoryLine(report: Pick<CycleTimesReport, 'history'>): string | null {
  const { recordedFrom, predatingOpen } = report.history;
  return recordedFrom === null ? null : formatHistoryLine({ recordedFrom, predatingOpen });
}

function cycleTimesKpiTiles(report: CycleTimesReport): ReportKpiTile[] {
  const timeToRelease = report.timeToRelease;
  // Both statistics open the period's released Risk Assessments, as the throughput's median does (11 §8.2).
  const releasedHref = releasedAssessmentsHref(reportPeriodStart(report.today, report.period), report.today);
  const supporting = timeToReleaseSupportingText(timeToRelease);
  const shortfall = timeToRelease.p90Days === null && timeToRelease.sampleSize < percentileMinSample;
  return [
    {
      key: 'median-days-to-release',
      caption: 'Median days to release',
      value: timeToRelease.medianDays,
      supportingText: supporting,
      ...(timeToRelease.medianDays === null ? {} : { href: releasedHref }),
    },
    {
      key: 'p90-days-to-release',
      caption: '90th percentile days to release',
      value: timeToRelease.p90Days,
      // Under ten releases the percentile is Not available, says how many it needs, and is never a link (§2.3).
      supportingText: shortfall ? formatPercentileShortfall(timeToRelease.sampleSize) : supporting,
      ...(timeToRelease.p90Days === null ? {} : { href: releasedHref }),
    },
    {
      key: 'over-ten-working-days',
      caption: 'Over 10 working days in stage',
      value: overTenWorkingDays(report),
      supportingText: 'Open requests now',
      href: overTenWorkingDaysHref,
    },
  ];
}

/**
 * The Summary tiles of one report (UI-SPEC §4.4). A tile links only when a list exists whose total
 * is computed with exactly the tile's predicate (D-18, D-24); every other tile is plain. No tile
 * carries a delta except the Risk trend's, whose months are its comparison (21-11; UI-D5); no other report has an
 * honest comparison period (UI-D6).
 */
export function reportKpiTiles(report: Report, filters: ReportScopeFilters = {}): ReportKpiTile[] {
  // Phase 20 review WA-01 (X-10; 20-UI-SPEC §10): a filtered report's tiles open their lists with the same filters.
  return unscopedKpiTiles(report).map((tile) => (tile.href ? { ...tile, href: withReportScope(tile.href, filters) } : tile));
}

function unscopedKpiTiles(report: Report): ReportKpiTile[] {
  switch (report.key) {
    case 'risk-exposure':
      /*
       * D-40 to D-42: the released tiles open the register's released open list (with the rating, or with
       * the treatment action Accept), and Under assessment opens the other stage's list, so the two stages
       * sit side by side as separate figures and never add up.
       */
      return [
        {
          key: 'released-open-risks',
          caption: 'Released open Risks',
          value: report.byResidualRating.total,
          supportingText: 'Released Risks only',
          href: releasedOpenRisksHref,
        },
        {
          key: 'critical-residual',
          caption: 'Critical residual',
          value: report.byResidualRating.Critical,
          supportingText: 'Released open Risks',
          href: '/app/risks?residualRating=Critical&state=open&stage=released',
        },
        {
          key: 'high-residual',
          caption: 'High residual',
          value: report.byResidualRating.High,
          supportingText: 'Released open Risks',
          href: '/app/risks?residualRating=High&state=open&stage=released',
        },
        {
          key: 'accepted',
          caption: 'Accepted',
          value: report.acceptedByResidualRating.total,
          supportingText: 'Released Risks with the treatment action Accept',
          href: `${releasedOpenRisksHref}&treatmentAction=Accept`,
        },
        {
          key: 'under-assessment',
          caption: 'Under assessment',
          value: report.underAssessment.byResidualRating.total,
          supportingText: 'Not yet released',
          href: '/app/risks?state=open&stage=under-assessment',
        },
      ];
    case 'treatment-performance':
      return [
        // Each figure equals its list: the overdue and due-soon alerts, and the register's dueState list (UI-SPEC §8.2).
        { key: 'overdue', caption: 'Overdue', value: report.dueState.overdue, href: overdueTreatmentsHref },
        { key: 'due-within-window', caption: dueWithinWindowLabel(report.dueWindowDays), value: report.dueState.dueWithinWindow, href: dueSoonTreatmentsHref },
        { key: 'no-target-date', caption: 'No resolve date', value: report.dueState.noTargetDate, href: noTargetDateTreatmentsHref },
      ];
    case 'assessment-throughput':
      return [
        /*
         * Both tiles open the period's released Risk Assessments, from its first day to today (UI-SPEC §8.2). The
         * median is computed from those releases (D-39), and its supporting line says from how many.
         */
        {
          key: 'released-in-period',
          caption: 'Released in period',
          value: report.released.total,
          supportingText: throughputRangeLabel(report.released.months),
          href: releasedAssessmentsHref(report.periodStart, report.today),
        },
        {
          key: 'median-days-to-release',
          caption: 'Median days to release',
          value: report.medianDaysToRelease.value,
          supportingText: medianSupportingText(report.medianDaysToRelease),
          href: releasedAssessmentsHref(report.periodStart, report.today),
        },
      ];
    case 'control-effectiveness':
      return [
        /*
         * UI-D33: "Mitigation controls" is the display term. No list shows every mitigation control, so the tile
         * opens the open Risks that hold them and its supporting line says so (D-36, UI-D32).
         */
        {
          key: 'mitigation-controls',
          caption: 'Mitigation controls',
          value: report.implementationStatus.total,
          supportingText: 'View the Risks that have them',
          href: mitigationControlRisksHref,
        },
        { key: 'rated-ineffective', caption: 'Rated Ineffective', value: report.effectivenessRating.ineffective, href: '/app/alerts?kind=ineffective-control' },
      ];
    case 'cycle-times':
      return cycleTimesKpiTiles(report);
    case 'risk-trend':
      return riskTrendKpiTiles(report);
    case 'ai-assistance':
      return aiAssistanceKpiTiles(report);
  }
}


/* ------------------------------------------------------------ risk trend (Phase 21, 21-11 Task 2) */

/*
 * 21-UI-SPEC §2.1, §3.2, §4.1 and §10 (D-13, D-14; X-68; F-W15): the Risk trend's tiles and chart, worded and linked here.
 * The current month and every `now` figure open the register's live list of released open Risks at the rating, Not rated
 * as the register's `none`; a past month opens the Risks counted at its end (the drill-down's `not-rated`), with the
 * page's period and scope. Each delta is the last complete month less the first, as the chart's panels state it.
 */

const riskTrendRatings = ['Critical', 'High', 'Moderate', 'Low', 'notRated'] as const satisfies readonly RiskTrendRating[];
const riskTrendRegisterRatings = Object.freeze({ Critical: 'Critical', High: 'High', Moderate: 'Moderate', Low: 'Low', notRated: 'none' } as const);
const riskTrendPointRatings = Object.freeze({ Critical: 'Critical', High: 'High', Moderate: 'Moderate', Low: 'Low', notRated: 'not-rated' } as const);
const riskTrendRecordsPath = '/app/reports/risk-trend/records';
type RiskTrendCounts = RiskTrendMonth['counts'];

/** The register's live list of released open Risks at `rating` (§10: the `now` figures, current-month cells and phone tiles). */
export function riskTrendNowHref(rating: RiskTrendRating, filters: ReportScopeFilters = {}): string {
  return withReportScope(riskListHref({ ...releasedOpenFilters, residualRating: riskTrendRegisterRatings[rating] }), filters);
}

/** The Risks counted at the end of the month starting `monthStart` at `rating` (§5.1), with the page's period and scope. */
export function riskTrendPointHref(monthStart: string, rating: RiskTrendRating, period: number, filters: ReportScopeFilters = {}): string {
  const search = new URLSearchParams({ point: monthStart.slice(0, 7), rating: riskTrendPointRatings[rating], period: String(period) });
  for (const [key, value] of Object.entries(filters)) if (value) search.set(key, value);
  return `${riskTrendRecordsPath}?${search.toString()}`;
}

/** The trend's scope string (§2.3). */
export function riskTrendDescription(period: number): string {
  return `Released open Risks at each month end, last ${period} months.`;
}

/** The last complete month less the first (§2.1's delta), or null when no month is complete. */
function riskTrendChange(months: readonly RiskTrendMonth[], read: (counts: RiskTrendCounts) => number): number | null {
  const first = months.at(0);
  const lastComplete = [...months].reverse().find((month) => !month.partial);
  return first && lastComplete ? read(lastComplete.counts) - read(first.counts) : null;
}

function riskTrendKpiTiles(report: RiskTrendReport): ReportKpiTile[] {
  const first = report.months.at(0);
  const now = report.months.at(-1);
  const since = first ? formatMonth(first.monthStart, 'description') : '';
  const tile = (key: string, caption: string, supportingText: string, read: (counts: RiskTrendCounts) => number, href: string): ReportKpiTile => {
    // A trend over its caps is Not available: no figure, no delta and no link (07 D-03).
    if (!report.available || !now) return { key, caption, value: null, supportingText };
    const change = riskTrendChange(report.months, read);
    return { key, caption, value: read(now.counts), supportingText, href, ...(change === null ? {} : { delta: { change, since } }) };
  };
  return [
    tile('released-open-risks', 'Released open Risks', 'Released Risks only', (counts) => counts.total, releasedOpenRisksHref),
    tile('critical-residual', 'Critical residual', 'Released open Risks', (counts) => counts.Critical, riskTrendNowHref('Critical')),
    tile('high-residual', 'High residual', 'Released open Risks', (counts) => counts.High, riskTrendNowHref('High')),
  ];
}

/**
 * X-68's small multiples (§2.1) from the served months, every href built here; null when the trend is not available, so
 * the section reads Not available rather than a partial figure.
 */
export function riskTrendChartProps(report: RiskTrendReport, filters: ReportScopeFilters = {}): RiskTrendChartProps | null {
  const first = report.months.at(0);
  const now = report.months.at(-1);
  if (!report.available || !first || !now) return null;
  return {
    scopeCaption: 'Released open Risks',
    firstMonthLabel: formatMonth(first.monthStart, 'description'),
    panels: riskTrendRatings.map((rating) => ({
      rating,
      now: { count: now.counts[rating], href: riskTrendNowHref(rating, filters) },
      points: report.months.map((month) => ({
        monthStart: month.monthStart,
        count: month.counts[rating],
        partial: month.partial,
        href: month.partial ? riskTrendNowHref(rating, filters) : riskTrendPointHref(month.monthStart, rating, report.period, filters),
      })),
    })),
  };
}
/* ------------------------------------------------------------ AI assistance (Phase 21, 21-14 Task 3) */

/*
 * 21-UI-SPEC §3.2, §4.3, §5.3 and §10 (D-21 to D-23, D-26; UI-D15): the AI assistance page's tiles and sections, worded
 * and linked here. Every count opens the runs behind it (`/app/reports/ai-assistance/records` with its outcome, operation,
 * provider and window, and the page's period), so each list's total equals its figure; the edit share is plain. No run's
 * instruction, context summary, proposal or decisions is shown (G-3): the served rows carry none.
 */

const aiRunsPath = '/app/reports/ai-assistance/records';

/** The runs behind a figure: the drill-down's own filters, then the page's period. */
export function aiRunsHref(filters: { outcome?: string; operation?: string; provider?: string; window?: string }, period: number): string {
  const search = new URLSearchParams();
  for (const name of ['outcome', 'operation', 'provider', 'window'] as const) {
    const value = filters[name];
    if (value !== undefined) search.set(name, value);
  }
  search.set('period', String(period));
  return `${aiRunsPath}?${search.toString()}`;
}

/** §2.3's scope strings for the AI runs. */
export function aiRunsPeriodDescription(period: number): string {
  return `AI runs started in the last ${period} months.`;
}
export const aiRunsLastSevenDaysDescription = 'AI runs started in the last 7 days.';

function runsWords(count: number): string {
  return `${formatReportCount(count)} ${count === 1 ? 'run' : 'runs'}`;
}

function aiAssistanceKpiTiles(report: AiAssistanceReport): ReportKpiTile[] {
  const failed = report.failedLastSevenDays.count;
  const share = report.editShare;
  return [
    {
      key: 'failed-last-seven-days',
      caption: 'Failed in the last 7 days',
      value: failed,
      supportingText: 'AI runs, failed or interrupted',
      href: aiRunsHref({}, report.period),
    },
    {
      key: 'runs-in-period',
      caption: 'Runs in period',
      value: report.runsInPeriod,
      supportingText: `AI runs started in the last ${report.period} months`,
      href: aiRunsHref({ outcome: 'any', window: 'period' }, report.period),
    },
    {
      key: 'failure-rate',
      caption: 'Failure rate',
      value: report.failureRate,
      unit: 'percent',
      supportingText: `${formatReportCount(report.failedOrInterruptedInPeriod)} of ${runsWords(report.runsInPeriod)} in the last ${report.period} months. View the failed runs`,
      href: aiRunsHref({ window: 'period' }, report.period),
    },
    // UI-D15: the edit share is plain, never a link; its sample is named.
    {
      key: 'edited-before-confirming',
      caption: 'Edited before confirming',
      value: share.share,
      unit: 'percent',
      supportingText: `Of the newest ${formatReportCount(share.sampleSize)} AI-written fields confirmed`,
    },
  ];
}

/**
 * §4.3's failed runs: up to five, newest first, which the page words as §5.3's cards (report-records-presentation.ts's
 * aiRunView), then `View all {n} failed runs`; `none` when no run failed or was interrupted, for the page's cleared state.
 */
export function aiFailedRunsSection(report: AiAssistanceReport): { runs: AiAssistanceReport['failedLastSevenDays']['newest']; viewAll: ReportTextLink | null; none: boolean } {
  const { count, newest } = report.failedLastSevenDays;
  if (count === 0) return { runs: [], viewAll: null, none: true };
  const label = `View all ${formatReportCount(count)} failed runs`;
  return { runs: newest, viewAll: { label, accessibleName: label, href: aiRunsHref({}, report.period) }, none: false };
}

function monthCell(monthStart: string, partial: boolean): string {
  const label = formatMonth(monthStart, 'cell');
  return partial ? `${label} (to date)` : label;
}

/** One figure cell of the AI tables: its count, linked to its runs when above zero. */
function runsCell(count: number, href: string, accessibleName: string): StatisticCell {
  return count > 0 ? { text: formatReportCount(count), link: { href, accessibleName } } : { text: formatReportCount(count) };
}

/** §4.3's Runs per month: a column per month, oldest first, the current month partial (07 §4.4). */
export function aiRunsPerMonthBars(report: AiAssistanceReport): ReportBar[] {
  return report.months.map((month) => ({
    key: month.monthStart,
    label: formatMonth(month.monthStart, 'cell'),
    labelText: month.partial ? formatPartialMonth(month.monthStart) : formatMonth(month.monthStart, 'description'),
    value: month.runs,
    partial: month.partial,
  }));
}

/** §4.3's month table: Runs and Failed or interrupted open that month's runs (`window={YYYY-MM}`), the rate plain. */
export function aiRunsPerMonthRows(report: AiAssistanceReport): Array<{ key: string; label: string; cells: StatisticCell[] }> {
  return report.months.map((month) => {
    const window = month.monthStart.slice(0, 7);
    const name = month.partial ? formatPartialMonth(month.monthStart) : formatMonth(month.monthStart, 'description');
    return {
      key: month.monthStart,
      label: monthCell(month.monthStart, month.partial),
      cells: [
        runsCell(month.runs, aiRunsHref({ outcome: 'any', window }, report.period), `${runsWords(month.runs)} started in ${name}`),
        runsCell(month.failedOrInterrupted, aiRunsHref({ window }, report.period), `${runsWords(month.failedOrInterrupted)} failed or interrupted in ${name}`),
        { text: formatRate(month.failureRate) },
      ],
    };
  });
}

/** §4.3's Runs by operation and provider: each count opens its runs in the period, by operation, provider and status. */
export function aiRunsByOperationRows(report: AiAssistanceReport): Array<{ key: string; label: string; cells: StatisticCell[] }> {
  return report.byOperationAndProvider.map((group) => {
    const operation = aiRunOperationLabel(group.operation);
    const cell = (count: number, outcome: 'completed' | 'failed' | 'interrupted', words: string) =>
      runsCell(count, aiRunsHref({ outcome, operation: group.operation, provider: group.providerName, window: 'period' }, report.period), `${runsWords(count)} ${words}: ${operation}, ${group.providerName}`);
    return {
      key: `${group.operation}-${group.providerName}`,
      label: operation,
      cells: [
        { text: group.providerName },
        cell(group.completed, 'completed', 'completed'),
        cell(group.failed, 'failed', 'failed'),
        cell(group.interrupted, 'interrupted', 'interrupted'),
        { text: formatRate(group.failureRate) },
      ],
    };
  });
}

/** Record 2's proposal outcomes, in §4.3's order, counting runs (orchestrator amendment 1). */
const aiProposalOutcomes = [
  ['confirmed', 'confirmed', 'Confirmed'],
  ['edited', 'edited', 'Edited'],
  ['dismissed-or-rejected', 'dismissedOrRejected', 'Dismissed or rejected'],
  ['lapsed', 'lapsed', 'Lapsed'],
  ['still-proposed', 'stillProposed', 'Still proposed'],
] as const;

/** §4.3's Proposal outcomes: each count opens its runs in the period (`outcome`, `window=period`). */
export function aiProposalOutcomeRows(report: AiAssistanceReport): ReportTableRow[] {
  return aiProposalOutcomes.map(([outcome, key, label]) => {
    const count = report.outcomes[key];
    return {
      key: outcome,
      label,
      values: [count],
      cells: [figureLink(count, aiRunsHref({ outcome, window: 'period' }, report.period), `${runsWords(count)}: ${label}`)],
    };
  });
}

/** §4.3's edit share as a rate (`42.5%`), null with no sample, for the page's one plain sentence; then its sample line (§2.3). */
export function aiEditShareLines(report: AiAssistanceReport): { share: string | null; sample: string } {
  const { sampleSize, share, truncated } = report.editShare;
  return {
    share: share === null ? null : formatRate(share),
    sample: `Of the newest ${formatReportCount(sampleSize)} AI-written fields confirmed${truncated ? `. Newest ${formatReportCount(sampleSize)} only.` : ''}`,
  };
}

/** The health folds read the newest runs only when the period held more than the read takes (§2.3's capped sample). */
export function aiHealthNotes(report: AiAssistanceReport): string[] {
  return report.truncated ? [`Newest ${formatReportCount(report.runsInPeriod)} only.`] : [];
}

/* ------------------------------------------------------------ cycle times: sections (Phase 21, 21-08 Task 3) */

/*
 * 21-UI-SPEC §2.3, §4.2 and §10: every statistic of the Cycle times page, worded here and linked to its records. A
 * stage's statistics open its episodes slowest first, a round measure its rows, an outcome its rounds; every link keeps
 * the page's period and scope. A percentile under ten values reads Not available with how many it needs, and never links.
 */

const cycleTimesRecordsPath = '/app/reports/cycle-times/records';
const statisticFormat = new Intl.NumberFormat('en-AU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const countStatisticFormat = new Intl.NumberFormat('en-AU', { maximumFractionDigits: 1 });

/** The cycle-times records drill-down (21-09, 21-10) for `params`, with the page's period and scope. */
export function cycleTimesRecordsHref(params: Readonly<Record<string, string>>, period: number, filters: ReportScopeFilters = {}): string {
  const search = new URLSearchParams(params);
  search.set('period', String(period));
  for (const [key, value] of Object.entries(filters)) if (value) search.set(key, value);
  return `${cycleTimesRecordsPath}?${search.toString()}`;
}

/** The stage figures' scope string (§2.3). */
export function stagesCompletedDescription(period: number): string {
  return `Stages completed in the last ${period} months.`;
}

/** The round measures' description: the rounds of the period. */
export function roundsDescription(period: number): string {
  return `Response and acceptance rounds in the last ${period} months.`;
}

/** One statistic in a table cell: its text, a note under it, and the link that opens its records. */
export type StatisticCell = { text: string; note?: string; link?: ReportLink };

function episodesWords(count: number): string {
  return `${formatReportCount(count)} ${count === 1 ? 'episode' : 'episodes'}`;
}

/** A statistic with no value: Not available, with how many values a 90th percentile still needs. */
function unavailableCell(sampleSize: number, percentile: boolean): StatisticCell {
  return percentile && sampleSize < percentileMinSample ? { text: 'Not available', note: formatPercentileShortfall(sampleSize) } : { text: 'Not available' };
}

export type StageTimesRow = { key: string; label: string; median: StatisticCell; p90: StatisticCell; episodes: string; medianValue: number; p90Value: number };

/** `Time in each stage`'s table rows, in the stages' served order (§1, released excluded). */
export function stageTimesRows(report: Pick<CycleTimesReport, 'stages' | 'period'>, filters: ReportScopeFilters = {}): StageTimesRow[] {
  return report.stages.map((stage) => {
    const label = requestStageLabel(stage.stage);
    const href = cycleTimesRecordsHref({ stage: stage.stage }, report.period, filters);
    const view = `view ${episodesWords(stage.sampleSize)}, slowest first`;
    const cell = (value: number | null, statistic: 'median' | '90th percentile'): StatisticCell => (value === null
      ? unavailableCell(stage.sampleSize, statistic === '90th percentile')
      : { text: statisticFormat.format(value), link: { href, accessibleName: `${formatStatisticDays(value)} ${statistic} in ${label}: ${view}` } });
    return {
      key: stage.stage,
      label,
      median: cell(stage.medianDays, 'median'),
      p90: cell(stage.p90Days, '90th percentile'),
      episodes: formatReportCount(stage.sampleSize),
      medianValue: stage.medianDays ?? 0,
      p90Value: stage.p90Days ?? 0,
    };
  });
}

/** The two small multiples' bars, Median and 90th percentile, in the table's order; both share `stageTimesScaleMax`. */
export function stageTimeBars(rows: readonly StageTimesRow[], statistic: 'median' | 'p90'): ReportBar[] {
  return rows.map((row) => ({ key: row.key, label: row.label, labelText: row.label, value: statistic === 'median' ? row.medianValue : row.p90Value }));
}

export function stageTimesScaleMax(rows: readonly StageTimesRow[]): number {
  return Math.max(1, ...rows.flatMap((row) => [row.medianValue, row.p90Value]));
}

/** True when the period holds at least one recorded episode. */
export function hasStageTimes(report: Pick<CycleTimesReport, 'stages'>): boolean {
  return report.stages.some((stage) => stage.sampleSize > 0);
}

/** First use (§4.2): no stage time yet, and from when the history is recorded. */
export function noStageTimesYet(report: Pick<CycleTimesReport, 'history'>): ReportEmptyCopy {
  const lead = 'Stage times appear once requests move between stages.';
  const from = report.history.recordedFrom;
  return { kind: 'first-use', noun: 'stage times', description: from ? `${lead} Stage history is recorded from ${reportDateFormat.format(utcCalendarDate(from))}.` : lead };
}

export type SlowestItemView = { key: string; label: string; href: string; caption: string };
export type SlowestStageView = { key: string; label: string; items: SlowestItemView[]; viewAll: ReportTextLink };

/** The stages whose episodes belong to a risk assessment's round: their slowest items open the assessment (§4.2). */
const roundStages: ReadonlySet<string> = new Set(['response', 'rework', 'acceptance']);

function roundWords(round: { kind: 'response' | 'acceptance'; number: number } | null): string | null {
  return round === null ? null : `${round.kind === 'acceptance' ? 'Acceptance' : 'Response'} round ${round.number}`;
}

/** `Slowest items`: per stage with episodes, up to five, slowest first, and a footer opening every episode of the stage. */
export function slowestItemViews(report: Pick<CycleTimesReport, 'stages' | 'period'>, filters: ReportScopeFilters = {}): SlowestStageView[] {
  return report.stages.filter((stage) => stage.sampleSize > 0 && stage.slowest.length > 0).map((stage) => {
    const label = requestStageLabel(stage.stage);
    const viewAll = `View all ${formatReportCount(stage.sampleSize)} in ${label}`;
    return {
      key: stage.stage,
      label,
      items: stage.slowest.map((item, index) => {
        const assessment = roundStages.has(stage.stage) && item.assessmentDocumentId !== null && item.assessmentNumber !== null;
        const number = assessment ? item.assessmentNumber : item.requestNumber;
        const href = assessment
          ? `/app/review/assessments/${encodeURIComponent(item.assessmentDocumentId ?? '')}`
          : `/app/review/requests/${encodeURIComponent(item.requestDocumentId)}`;
        const ended = `Ended ${reportDateFormat.format(new Date(item.leftAt))}`;
        return {
          key: `${stage.stage}-${index}`,
          label: `${number} · ${item.title}`,
          href,
          caption: [formatStatisticDays(item.durationDays), roundWords(item.round), ended].filter(Boolean).join(' · '),
        };
      }),
      viewAll: { label: viewAll, accessibleName: viewAll, href: cycleTimesRecordsHref({ stage: stage.stage }, report.period, filters) },
    };
  });
}

const roundMeasureLabels = Object.freeze({
  'response-rounds': 'Response rounds per assessment',
  'days-to-response': 'Days to each response',
  'acceptance-rounds': 'Acceptance rounds per release',
  'contest-points': 'Contest points per acceptance round',
  'days-to-first-answer': 'Days to a contest point’s first answer',
  'days-to-decision': 'Days from a round opening to each decision',
} satisfies Record<CycleTimesReport['rounds'][number]['measure'], string>);

/** A round measure's label, as the Rounds table and its drill-down (21-10) name it. */
export function roundMeasureLabel(measure: CycleTimesReport['rounds'][number]['measure']): string {
  return roundMeasureLabels[measure];
}

export type RoundMeasureRow = { key: string; label: string; median: StatisticCell; p90: StatisticCell; sample: StatisticCell };

/** `Rounds`: the six measures, each median and percentile opening the measure's records. */
export function roundMeasureRows(report: Pick<CycleTimesReport, 'rounds' | 'period'>, filters: ReportScopeFilters = {}): RoundMeasureRow[] {
  return report.rounds.map((round) => {
    const label = roundMeasureLabels[round.measure];
    const href = cycleTimesRecordsHref({ measure: round.measure }, report.period, filters);
    const records = `${formatReportCount(round.sampleSize)} ${round.sampleSize === 1 ? 'record' : 'records'}`;
    const cell = (value: number | null, statistic: 'median' | '90th percentile'): StatisticCell => {
      if (value === null) return unavailableCell(round.sampleSize, statistic === '90th percentile');
      const text = round.unit === 'days' ? statisticFormat.format(value) : countStatisticFormat.format(value);
      const figure = round.unit === 'days' ? formatStatisticDays(value) : text;
      return { text, link: { href, accessibleName: `${figure} ${statistic}, ${label}: view ${records}` } };
    };
    return {
      key: round.measure,
      label,
      median: cell(round.median, 'median'),
      p90: cell(round.p90, '90th percentile'),
      sample: round.truncated
        ? { text: formatReportCount(round.sampleSize), note: `Newest ${formatReportCount(statisticSampleCap)} only.` }
        : { text: formatReportCount(round.sampleSize) },
    };
  });
}

export type OutcomePart = { key: string; lead: string; count: string; link: ReportLink | null };

/** `Acceptance rounds in the period: {a} · recalled {r} · returned {t}`, each figure opening its rounds; zero is plain. */
export function acceptanceOutcomeParts(report: Pick<CycleTimesReport, 'acceptanceRoundOutcomes' | 'period'>, filters: ReportScopeFilters = {}): OutcomePart[] {
  const outcomes = report.acceptanceRoundOutcomes;
  const rounds = (count: number) => (count === 1 ? 'acceptance round' : 'acceptance rounds');
  const parts = [
    { key: 'any', lead: 'Acceptance rounds in the period: ', count: outcomes.any, name: `${formatReportCount(outcomes.any)} ${rounds(outcomes.any)} in the period` },
    { key: 'recalled', lead: 'recalled ', count: outcomes.recalled, name: `${formatReportCount(outcomes.recalled)} ${rounds(outcomes.recalled)} recalled` },
    { key: 'returned', lead: 'returned ', count: outcomes.returned, name: `${formatReportCount(outcomes.returned)} ${rounds(outcomes.returned)} returned` },
  ];
  return parts.map((part) => ({
    key: part.key,
    lead: part.lead,
    count: formatReportCount(part.count),
    link: figureLink(part.count, cycleTimesRecordsHref({ measure: 'acceptance-rounds', roundOutcome: part.key }, report.period, filters), part.name),
  }));
}

/* ------------------------------------------------------------ queue ageing (Phase 21, 21-08 Task 4) */

/** One ageing cell: its count and, above zero, the review queue filtered by its stage and band (21-07's filters). */
export type AgeingCellView = { band: AgeBand; label: string; count: number; text: string; link: ReportLink | null };
export type AgeingRowView = { key: string; label: string; cells: AgeingCellView[]; total: string };
/** One ageing table as the widget draws it: every href and name computed here, on the server (D-12, D-26). */
export type AgeingTableView = { rows: AgeingRowView[]; total: number };

type AgeingTableFigures = CycleTimesReport['queueAgeing']['team'];

function openRequestsWords(count: number): string {
  return `${formatReportCount(count)} open ${count === 1 ? 'request' : 'requests'}`;
}

function ageingTableView(table: AgeingTableFigures, yours: boolean, filters: ReportScopeFilters): AgeingTableView {
  const assigned = yours ? ', assigned to you' : '';
  const queueHref = (stage: string | null, band: AgeBand) => {
    const params = new URLSearchParams({ queue: 'open', ...(stage ? { stage } : {}), ageBand: band, ...(yours ? { assignee: 'me' } : {}) });
    return withReportScope(`/app/review/requests?${params.toString()}`, filters);
  };
  const rows: AgeingRowView[] = table.rows.map((row) => {
    const label = requestStageLabel(row.stage);
    return {
      key: row.stage,
      label,
      cells: ageBands.map((band) => {
        const count = row.bands[band];
        return { band, label: ageBandLabel(band), count, text: formatReportCount(count), link: figureLink(count, queueHref(row.stage, band), `${openRequestsWords(count)} in ${label}, ${ageBandLabel(band)}${assigned}`) };
      }),
      total: formatReportCount(row.total),
    };
  });
  // 21-06 executor decision 1: a request whose stage began before the history has no recorded stage, so it sits in no
  // stage row; the table's total less its rows is the Not recorded count, which the queue lists by its band alone.
  const notRecorded = table.total - table.rows.reduce((sum, row) => sum + row.total, 0);
  if (notRecorded > 0) {
    const label = ageBandLabel('not-recorded');
    rows.push({
      key: 'not-recorded',
      label,
      cells: ageBands.map((band) => {
        const count = band === 'not-recorded' ? notRecorded : 0;
        return { band, label: ageBandLabel(band), count, text: formatReportCount(count), link: figureLink(count, queueHref(null, band), `${openRequestsWords(count)} not recorded${assigned}`) };
      }),
      total: formatReportCount(notRecorded),
    });
  }
  return { rows, total: table.total };
}

/** The team's and the viewer's ageing tables, Yours opening the queue with `assignee=me` (21-15 and 21-17 call it too). */
export function queueAgeingViews(queueAgeing: { team: AgeingTableFigures; yours: AgeingTableFigures }, filters: ReportScopeFilters = {}): { team: AgeingTableView; yours: AgeingTableView } {
  return { team: ageingTableView(queueAgeing.team, false, filters), yours: ageingTableView(queueAgeing.yours, true, filters) };
}

/* ------------------------------------------------------------ risk exposure */

/** Vertical severity lists run Critical to Low (UI-D5). */
const ratingOrder = ['Critical', 'High', 'Moderate', 'Low'] as const satisfies readonly AssessmentRating[];

export type RatingRow = {
  key: AssessmentRating | 'notRated';
  label: string;
  /** The rating, or null for Risks that have none. */
  rating: AssessmentRating | null;
  inherent: number;
  residual: number;
  /** The released open Risks with this residual rating whose treatment action is Accept (D-41). */
  accepted: number;
};

/**
 * The rating rows of the inherent and residual small multiples, with each residual rating's accepted
 * count for the table. Not rated comes last and appears in both charts when either has an unrated
 * Risk, so the two charts always compare row for row. An accepted Risk is one of the residual
 * figures, so the residual count already decides whether Not rated shows.
 */
export function ratingRows(inherent: RatingCounts, residual: RatingCounts, accepted: RatingCounts): RatingRow[] {
  const rows: RatingRow[] = ratingOrder.map((rating) => ({
    key: rating,
    label: rating,
    rating,
    inherent: inherent[rating],
    residual: residual[rating],
    accepted: accepted[rating],
  }));
  return inherent.notRated > 0 || residual.notRated > 0
    ? [...rows, { key: 'notRated', label: 'Not rated', rating: null, inherent: inherent.notRated, residual: residual.notRated, accepted: accepted.notRated }]
    : rows;
}

/**
 * The rating table: Rating | Inherent | Residual | Accepted. Each figure opens the released open Risks with that
 * inherent or residual rating (`none` for Not rated); an accepted figure adds `treatmentAction=Accept` (UI-SPEC §9.3).
 */
export function ratingTableRows(rows: readonly RatingRow[]): ReportTableRow[] {
  const [inherentLabel, residualLabel, acceptedLabel] = reportSectionCopy.ratings.columns;
  return rows.map((row) => {
    const rating = ratingFilterValue(row.rating);
    return {
      key: row.key,
      label: row.label,
      values: [row.inherent, row.residual, row.accepted],
      cells: [
        figureLink(row.inherent, riskListHref({ inherentRating: rating, ...releasedOpenFilters }), cellLinkName(row.inherent, row.label, inherentLabel)),
        figureLink(row.residual, riskListHref({ residualRating: rating, ...releasedOpenFilters }), cellLinkName(row.residual, row.label, residualLabel)),
        figureLink(
          row.accepted,
          riskListHref({ residualRating: rating, ...releasedOpenFilters, treatmentAction: 'Accept' }),
          cellLinkName(row.accepted, row.label, acceptedLabel),
        ),
      ],
    };
  });
}

/** The one scale both rating charts share, so a bar in one compares honestly with a bar in the other. */
export function ratingScaleMax(rows: readonly RatingRow[]): number {
  return rows.reduce((largest, row) => Math.max(largest, row.inherent, row.residual), 0);
}

/** Whether the report counted any released open Risk: the population of the three released sections (D-42). */
export function hasReleasedOpenRisks(report: Pick<RiskExposureReport, 'byResidualRating'>): boolean {
  return report.byResidualRating.total > 0;
}

/** Whether any open Risk is under assessment: the population of the Under assessment section (D-42). */
export function hasRisksUnderAssessment(report: Pick<RiskExposureReport, 'underAssessment'>): boolean {
  return report.underAssessment.byResidualRating.total > 0;
}

/** One row of the Under assessment table, with its rating for the severity tone of its bar. */
export type UnderAssessmentRow = ReportTableRow & { rating: AssessmentRating | null };

/**
 * The open Risks under assessment by residual rating: Critical to Low, then Not rated, zeros included,
 * so the table always reads the same five rows (UI-SPEC §9.3). Each figure opens the register's
 * under-assessment list with its rating (`none` for Not rated).
 */
export function underAssessmentRows(counts: RatingCounts): UnderAssessmentRow[] {
  const ratings: Array<{ key: AssessmentRating | 'notRated'; label: string; rating: AssessmentRating | null }> = [
    ...ratingOrder.map((rating) => ({ key: rating, label: rating, rating })),
    { key: 'notRated', label: 'Not rated', rating: null },
  ];
  return ratings.map(({ key, label, rating }) => {
    const count = counts[key];
    const href = riskListHref({ residualRating: ratingFilterValue(rating), state: 'open', stage: 'under-assessment' });
    return { key, label, rating, values: [count], cells: [figureLink(count, href, cellLinkName(count, label))] };
  });
}

/** The treatment status columns, headed with the stored values as the register shows them. */
export const treatmentStatusColumns = [
  // Phase 20 (UI-D2; 20-UI-SPEC §1): the treatment status labels in sentence case.
  { key: 'notStarted', label: 'Not started' },
  { key: 'inProgress', label: 'In progress' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'complete', label: 'Complete' },
  { key: 'notProvided', label: 'Not provided' },
  { key: 'total', label: 'Total' },
] as const satisfies readonly { key: keyof TreatmentStatusCounts; label: string }[];

/**
 * The residual rating by treatment status matrix, Critical to Low, then Not rated. Each figure opens the released
 * open Risks with its residual rating and treatment status (`none` for Not rated and Not provided); a row's Total
 * opens them by the rating alone (UI-SPEC §9.3).
 */
export function residualByTreatmentStatusRows(matrix: RiskExposureReport['residualByTreatmentStatus']): ReportTableRow[] {
  const rows: Array<{ key: keyof RiskExposureReport['residualByTreatmentStatus']; label: string; rating: AssessmentRating | null }> = [
    ...ratingOrder.map((rating) => ({ key: rating, label: rating, rating })),
    { key: 'notRated', label: 'Not rated', rating: null },
  ];
  return rows.map(({ key, label, rating }) => ({
    key,
    label,
    values: treatmentStatusColumns.map((column) => matrix[key][column.key]),
    cells: treatmentStatusColumns.map((column) => {
      const count = matrix[key][column.key];
      const filters = isRecordedTreatmentStatus(column.key)
        ? { residualRating: ratingFilterValue(rating), treatmentStatus: treatmentStatusFilterValues[column.key], ...releasedOpenFilters }
        : { residualRating: ratingFilterValue(rating), ...releasedOpenFilters };
      return figureLink(count, riskListHref(filters), cellLinkName(count, label, column.label));
    }),
  }));
}

/**
 * The ranked Information Systems: Critical, High and their total, by system name. The name opens the system's
 * released open Risks, and Critical and High open those with the rating; Total is their sum and stays plain
 * beside them (D-37, UI-SPEC §9.3).
 */
export function exposedSystemRows(exposedSystems: ExposedSystems): ReportTableRow[] {
  const [criticalLabel, highLabel] = reportSectionCopy.exposedSystems.columns;
  return exposedSystems.rows.map((system) => ({
    key: system.documentId,
    label: system.name,
    values: [system.critical, system.high, system.total],
    header: {
      href: riskListHref({ system: system.documentId, ...releasedOpenFilters }),
      accessibleName: rowHeaderLinkName(system.name, 'its released open Risks'),
    },
    cells: [
      figureLink(system.critical, riskListHref({ system: system.documentId, residualRating: 'Critical', ...releasedOpenFilters }), cellLinkName(system.critical, system.name, criticalLabel)),
      figureLink(system.high, riskListHref({ system: system.documentId, residualRating: 'High', ...releasedOpenFilters }), cellLinkName(system.high, system.name, highLabel)),
      null,
    ],
  }));
}

/** One ink bar per ranked Information System: its open High plus Critical residual total. */
export function exposedSystemBars(exposedSystems: ExposedSystems): ReportBar[] {
  return exposedSystems.rows.map((system) => ({ key: system.documentId, label: system.name, labelText: system.name, value: system.total }));
}

/** Truncation and coverage notes for the Information System ranking, only when they apply. */
export function exposedSystemsNotes(exposedSystems: ExposedSystems): string[] {
  const notes: string[] = [];
  if (exposedSystems.truncated) {
    notes.push(`Showing the top ${formatReportCount(exposedSystems.rows.length)} of ${formatReportCount(exposedSystems.total)} Information Systems.`);
  }
  const withoutSystem = exposedSystems.risksWithoutSystem;
  if (withoutSystem === 1) notes.push('1 High or Critical residual Risk has no impacted Information System.');
  if (withoutSystem > 1) notes.push(`${formatReportCount(withoutSystem)} High or Critical residual Risks have no impacted Information System.`);
  return notes;
}

/**
 * "View Critical" and "View High" after the no-impacted-system note, each opening the released open Risks of that
 * rating with no impacted Information System; the note's own figure is their sum and stays plain (D-37, §9.3).
 */
export function exposedSystemsNoteLinks(exposedSystems: ExposedSystems, filters: ReportScopeFilters = {}): ReportTextLink[] {
  if (exposedSystems.risksWithoutSystem === 0) return [];
  return (['Critical', 'High'] as const).map((rating) => ({
    label: `View ${rating}`,
    href: withReportScope(`/app/risks?impactedSystem=none&residualRating=${rating}&state=open&stage=released`, filters),
    accessibleName: `View ${rating} Risks with no impacted Information System`,
  }));
}

/** Whether any open High or Critical residual Risk exists: one in a ranked system, or one with none. */
export function hasHighOrCriticalResidualRisk(exposedSystems: ExposedSystems): boolean {
  return exposedSystems.total > 0 || exposedSystems.risksWithoutSystem > 0;
}

/* ---------------------------------------------------- treatment performance */

/** A one-figure row whose figure opens `href`, named "{n} {Risk|Risks}: {label}". */
function singleFigureRow(key: string, label: string, count: number, href: string): ReportTableRow {
  return { key, label, values: [count], cells: [figureLink(count, href, cellLinkName(count, label))] };
}

/**
 * The due states of open treatments that are not Complete, in fixed order (D-04). Overdue and due within the
 * window open their alert lists; Due later and No target date open the register's dueState lists (UI-SPEC §8.2).
 */
export function dueStateRows(report: Pick<TreatmentPerformanceReport, 'dueState' | 'dueWindowDays'>): ReportTableRow[] {
  return [
    singleFigureRow('overdue', 'Overdue', report.dueState.overdue, overdueTreatmentsHref),
    singleFigureRow('dueWithinWindow', dueWithinWindowLabel(report.dueWindowDays), report.dueState.dueWithinWindow, dueSoonTreatmentsHref),
    singleFigureRow('later', 'Due later', report.dueState.later, dueLaterTreatmentsHref),
    singleFigureRow('noTargetDate', 'No resolve date', report.dueState.noTargetDate, noTargetDateTreatmentsHref),
  ];
}

type RecordedTreatmentStatus = Exclude<keyof TreatmentStatusCounts, 'total'>;

/** Each treatment status's register filter value: the stored status, or `none` for a Risk with none (D-35). */
const treatmentStatusFilterValues = {
  notStarted: 'Not Started',
  inProgress: 'In Progress',
  overdue: 'Overdue',
  complete: 'Complete',
  notProvided: 'none',
} as const satisfies Record<RecordedTreatmentStatus, string>;

function isRecordedTreatmentStatus(key: keyof TreatmentStatusCounts): key is RecordedTreatmentStatus {
  return key !== 'total';
}

/**
 * The treatment status recorded on each open Risk in either stage, headed with the stored values. Each figure
 * opens the open Risks with that status, in both stages, as the report counts them (D-43, UI-SPEC §8.2).
 */
export function treatmentStatusRows(counts: TreatmentStatusCounts): ReportTableRow[] {
  return treatmentStatusColumns.flatMap((column) => {
    const key = column.key;
    if (!isRecordedTreatmentStatus(key)) return [];
    return [singleFigureRow(key, column.label, counts[key], riskListHref({ state: 'open', treatmentStatus: treatmentStatusFilterValues[key] }))];
  });
}

/** Whether the report counted any open Risk, in either stage: the population of both treatment sections (D-43). */
export function hasOpenTreatmentRisks(report: Pick<TreatmentPerformanceReport, 'treatmentStatus'>): boolean {
  return report.treatmentStatus.total > 0;
}

/** "Showing 5 of 12", only when the server marks the list truncated (D-03). */
export function mostOverdueNote(mostOverdue: TreatmentPerformanceReport['mostOverdue']): string | null {
  return mostOverdue.truncated
    ? `Showing ${formatReportCount(mostOverdue.rows.length)} of ${formatReportCount(mostOverdue.total)}`
    : null;
}

/* ---------------------------------------------------- assessment throughput */

/** The table label of a month: its full name and year, and "(to date)" for the current, partial month. */
function releasedMonthLabel(month: ThroughputMonth): string {
  const label = formatReportMonth(month.monthStart, 'long');
  return month.partial ? `${label} (to date)` : label;
}

/** One column per month, oldest first, labelled with its short month; zero months stay. */
export function releasedMonthBars(months: readonly ThroughputMonth[]): ReportBar[] {
  return months.map((month) => ({
    key: month.monthStart,
    label: formatReportMonth(month.monthStart, 'short'),
    labelText: releasedMonthLabel(month),
    value: month.count,
    partial: month.partial,
  }));
}

/** The last calendar day of the month that starts on `monthStart`, as YYYY-MM-DD at UTC. */
function monthLastDay(monthStart: string): string {
  const start = utcCalendarDate(monthStart);
  return new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
}

/**
 * The month table: Month | Released, with full month names and the partial month marked "(to date)". Each figure
 * opens the month's released Risk Assessments: its first day to its last, or to `today` for the current month.
 */
export function releasedMonthRows(months: readonly ThroughputMonth[], today: string): ReportTableRow[] {
  return months.map((month) => {
    const href = releasedAssessmentsHref(month.monthStart, month.partial ? today : monthLastDay(month.monthStart));
    return { key: month.monthStart, label: releasedMonthLabel(month), values: [month.count], cells: [figureLink(month.count, href, monthLinkName(month.count, month.monthStart))] };
  });
}

export function releasedPerMonthDescription(months: readonly ThroughputMonth[]): string {
  return `Risk Assessments released by a Security Analyst in each UTC calendar month, ${throughputRangeLabel(months)}. Release dates in the lists use your time zone.`;
}

/** Each review-scope request status's field in the report. A draft is outside the analyst's scope. */
const requestStatusCountKeys = {
  submitted: 'submitted',
  'questionnaire-in-progress': 'questionnaireInProgress',
  'risk-assessment-drafted': 'riskAssessmentDrafted',
  'under-review': 'underReview',
  approved: 'approved',
  closed: 'closed',
} as const satisfies Record<Exclude<RequestStatus, 'draft'>, keyof RequestStatusCounts>;

function isReviewScopeStatus(status: RequestStatus): status is Exclude<RequestStatus, 'draft'> {
  return status !== 'draft';
}

/**
 * Assessment Requests by lifecycle state, in request order with the request labels, zeros included. Each figure
 * opens the Requests queue's All requests view filtered by that status, so `approved` reads Released (11-06).
 */
export function requestLifecycleRows(counts: RequestStatusCounts, filters: ReportScopeFilters = {}): ReportTableRow[] {
  const rows = requestStatuses
    .filter(isReviewScopeStatus)
    .map((status) => {
      const label = statusLabel('request', status);
      const count = counts[requestStatusCountKeys[status]];
      const href = `/app/review/requests?queue=all&status=${encodeURIComponent(status)}`;
      return { key: status, label, values: [count], cells: [figureLink(count, href, lifecycleLinkName(count, label))] };
    });
  // Phase 20 review WA-01: Strapi counts the lifecycle within the scope, and the queue takes the same three filters (20-21).
  return scopeReportRows(rows, filters);
}

/* ---------------------------------------------------- control effectiveness */

/*
 * D-36: a count of mitigation controls never poses as an equal list, so these figures stay plain. Each row header
 * opens the open Risks (in either stage, as the report counts them) that hold such mitigation controls, and its
 * name says so: "{label}: view the Risks with {label} mitigation controls" (UI-SPEC §8.2).
 */
function mitigationControlHeader(label: string, filter: 'mitigationStatus' | 'mitigationEffectiveness', value: string, what = `the Risks with ${label} mitigation controls`): ReportLink {
  return { href: riskListHref({ [filter]: value, state: 'open' }), accessibleName: rowHeaderLinkName(label, what) };
}

/**
 * Mitigation controls by implementation status. Phase 20 (20-19; ruling 14; F-B25; pilot amendments 6 and 12): Not
 * provided opens 20-10's `mitigationStatus=not-provided` list, the open Risks holding a mitigation control whose status
 * is not recorded, as every other row header does; its figure stays plain under D-36.
 */
export function implementationStatusRows(counts: ControlEffectivenessReport['implementationStatus']): ReportTableRow[] {
  return [
    { key: 'existing', label: 'Existing', values: [counts.existing], header: mitigationControlHeader('Existing', 'mitigationStatus', 'Existing') },
    { key: 'planned', label: 'Planned', values: [counts.planned], header: mitigationControlHeader('Planned', 'mitigationStatus', 'Planned') },
    { key: 'implemented', label: 'Implemented', values: [counts.implemented], header: mitigationControlHeader('Implemented', 'mitigationStatus', 'Implemented') },
    { key: 'retired', label: 'Retired', values: [counts.retired], header: mitigationControlHeader('Retired', 'mitigationStatus', 'Retired') },
    {
      key: 'notProvided',
      label: 'Not provided',
      values: [counts.notProvided],
      header: mitigationControlHeader('Not provided', 'mitigationStatus', 'not-provided', 'the Risks with mitigation controls whose implementation status is not recorded'),
    },
  ];
}

/** Mitigation controls by effectiveness rating; Not provided opens the register's `none` value, a rating not recorded. */
export function effectivenessRatingRows(counts: ControlEffectivenessReport['effectivenessRating']): ReportTableRow[] {
  return [
    { key: 'effective', label: 'Effective', values: [counts.effective], header: mitigationControlHeader('Effective', 'mitigationEffectiveness', 'Effective') },
    {
      key: 'partiallyEffective',
      label: 'Partially Effective',
      values: [counts.partiallyEffective],
      header: mitigationControlHeader('Partially Effective', 'mitigationEffectiveness', 'Partially Effective'),
    },
    { key: 'ineffective', label: 'Ineffective', values: [counts.ineffective], header: mitigationControlHeader('Ineffective', 'mitigationEffectiveness', 'Ineffective') },
    { key: 'notAssessed', label: 'Not Assessed', values: [counts.notAssessed], header: mitigationControlHeader('Not Assessed', 'mitigationEffectiveness', 'Not Assessed') },
    {
      key: 'notProvided',
      label: 'Not provided',
      values: [counts.notProvided],
      header: mitigationControlHeader('Not provided', 'mitigationEffectiveness', 'none', 'the Risks with mitigation controls whose effectiveness is not recorded'),
    },
  ];
}

/* ------------------------------------------------------------ section copy */

/** An empty section's state (UI-SPEC §7.4): cleared "No {noun}", or first-use "No {noun} yet". */
export type ReportEmptyCopy = { kind: 'cleared' | 'first-use'; noun: string; description?: string; /** A heading in place of "No {noun} yet". */ title?: string };

export const reportEmptyStates = {
  openRisks: { kind: 'cleared', noun: 'open Risks', description: 'Risks appear here when a Risk Assessment identifies them.' },
  releasedOpenRisks: { kind: 'cleared', noun: 'released open Risks', description: 'Risks count here once their risk assessment is released.' },
  risksUnderAssessment: { kind: 'cleared', noun: 'Risks under assessment', description: 'Risks appear here while their risk assessment is a draft or in review.' },
  highOrCriticalResidualRisks: { kind: 'cleared', noun: 'High or Critical residual Risks' },
  overdueTreatments: { kind: 'cleared', noun: 'overdue treatments', description: 'Treatments past their resolve date appear here.' },
  assessmentRequests: { kind: 'first-use', noun: 'Assessment Requests' },
  mitigationControls: { kind: 'cleared', noun: 'mitigation controls', description: 'Mitigation controls appear here when they are added to open Risks.' },
} as const satisfies Record<string, ReportEmptyCopy>;

/** Each section's caption and the one line that states its measure and population (UI-SPEC §4.3, §4.4). */
export const reportSectionCopy = {
  ratings: {
    caption: 'Inherent and residual rating',
    description: 'Released open Risks by inherent and residual rating, with accepted Risks by residual rating.',
    rowHeader: 'Rating',
    columns: ['Inherent', 'Residual', 'Accepted'],
    /* The small multiples' own captions: the table's Inherent and Residual headers are their text equivalent. */
    charts: { inherent: 'Inherent', residual: 'Residual' },
  },
  residualByTreatmentStatus: {
    caption: 'Residual rating by treatment status',
    description: 'Released open Risks by residual rating and treatment status. Treatment status is the value recorded on each Risk. Overdue is set by each treatment’s resolve date.',
    rowHeader: 'Residual rating',
    scrollLabel: 'Residual rating by treatment status, scrolls horizontally',
  },
  // Phase 20 (20-11; D-22; 20-UI-SPEC §10): released open Risks by the request's type.
  residualRatingByAssessmentType: {
    caption: 'Residual rating by assessment type',
    description: 'Released open Risks by assessment type and residual rating.',
    rowHeader: 'Assessment type',
    columns: ['Critical', 'High', 'Moderate', 'Low', 'Not rated', 'Total'],
  },
  exposedSystems: {
    caption: 'Most exposed Information Systems',
    description: 'Information Systems carrying the most released open High and Critical residual Risks, highest first. Select a system to view its released open Risks.',
    rowHeader: 'Information System',
    columns: ['Critical', 'High', 'Total'],
  },
  underAssessment: {
    caption: 'Under assessment',
    description: 'Open Risks in risk assessments not yet released, by residual rating. They are not counted in the sections above.',
    rowHeader: 'Residual rating',
    columns: ['Risks'],
  },
  dueState: {
    caption: 'Due state',
    description: 'Tracked treatments not yet Complete, by resolve date. Released Risks only.',
    rowHeader: 'Due state',
    columns: ['Risks'],
  },
  treatmentStatus: {
    caption: 'Treatment status',
    description: 'All open Risks, by the treatment status recorded on each Risk. Includes Risks under assessment.',
    rowHeader: 'Treatment status',
    columns: ['Risks'],
  },
  mostOverdue: {
    caption: 'Most overdue treatments',
    description: 'Tracked treatments past their resolve date, oldest resolve date first.',
    viewAll: 'View overdue treatments',
  },
  releasedPerMonth: {
    caption: 'Released per month',
    rowHeader: 'Month',
    columns: ['Released'],
    legend: 'Current month to date',
  },
  // Phase 20 (20-11; D-22; 20-UI-SPEC §10): releases in the period by the request's type.
  releasedByAssessmentType: {
    caption: 'Released by assessment type',
    // Phase 20 (20-20): the section's description, which ReportSection requires.
    description: 'Risk Assessments released in the period, by their request’s assessment type.',
    rowHeader: 'Assessment type',
    columns: ['Released in period', 'Median days to release'],
  },
  requestLifecycle: {
    caption: 'Assessment Requests by lifecycle state',
    description: 'Current state of every Assessment Request in your review scope. Not limited to the period.',
    rowHeader: 'Lifecycle state',
    columns: ['Assessment Requests'],
  },
  implementationStatus: {
    caption: 'Implementation status',
    description: 'Mitigation controls on open Risks by implementation status. Select a status to view the Risks with those mitigation controls.',
    rowHeader: 'Implementation status',
    columns: ['Mitigation controls'],
  },
  // Phase 21 (21-08; 21-UI-SPEC §4.2): the cycle-times sections, each exported as a table of the same name (D-19).
  timeInEachStage: {
    caption: 'Time in each stage',
    rowHeader: 'Stage',
    columns: ['Median (days)', '90th percentile (days)', 'Episodes'],
    charts: { median: 'Median', p90: '90th percentile' },
  },
  slowestItems: {
    caption: 'Slowest items',
    rowHeader: 'Stage',
    columns: ['Record', 'Title', 'Round', 'Days', 'Ended'],
  },
  rounds: {
    caption: 'Rounds',
    rowHeader: 'Measure',
    columns: ['Median', '90th percentile', 'Sample'],
  },
  queueAgeing: {
    caption: 'Queue ageing',
    description: 'Open requests now, by working days in their current stage.',
    tableCaption: 'Open requests by working days in their current stage',
    rowHeader: 'Stage',
    columns: [...ageBands.map(ageBandLabel), 'Total'],
  },
  // Phase 21 (21-11; 21-UI-SPEC §2.1, §4.1): the Risk trend's one section, exported as a table of the same name (D-19).
  residualTrend: {
    caption: 'Open released risks by residual rating',
    rowHeader: 'Month',
    columns: ['Critical', 'High', 'Moderate', 'Low', 'Not rated', 'Total'],
  },
  // Phase 21 (21-14; 21-UI-SPEC §4.3, §5.3): the AI assistance page's four tables, each exported under its name (D-19).
  failedRuns: {
    caption: 'Failed in the last 7 days',
    rowHeader: 'Started',
    columns: ['Operation', 'Record', 'Started by', 'Attempt', 'Outcome', 'Failure'],
  },
  runsPerMonth: {
    caption: 'Runs per month',
    rowHeader: 'Month',
    columns: ['Runs', 'Failed or interrupted', 'Failure rate'],
    legend: 'Current month to date',
  },
  runsByOperationAndProvider: {
    caption: 'Runs by operation and provider',
    rowHeader: 'Operation',
    columns: ['Provider', 'Completed', 'Failed', 'Interrupted', 'Failure rate'],
  },
  proposalOutcomes: {
    caption: 'Proposal outcomes',
    rowHeader: 'Outcome',
    columns: ['Runs'],
  },
  effectivenessRating: {
    caption: 'Effectiveness rating',
    description: 'Mitigation controls on open Risks by effectiveness rating. Select a rating to view the Risks with those mitigation controls.',
    rowHeader: 'Effectiveness rating',
    columns: ['Mitigation controls'],
  },
} as const;

/* ------------------------------------------------------ guarded empty fixture */

function zeroRatings(): RatingCounts {
  return { Critical: 0, High: 0, Moderate: 0, Low: 0, notRated: 0, total: 0 };
}

/** Phase 20 (20-11; D-22): the four type rows, Project, BAU, Other and Not set, each at zero. */
const REPORT_ASSESSMENT_TYPES = ['Project', 'BAU', 'Other', null] as const;
export function zeroResidualRatingByAssessmentType(): RiskExposureReport['residualRatingByAssessmentType'] {
  return {
    rows: REPORT_ASSESSMENT_TYPES.map((assessmentType) => ({ assessmentType, critical: 0, high: 0, moderate: 0, low: 0, notRated: 0, total: 0 })),
    total: 0,
  };
}
export function zeroReleasedByAssessmentType(): AssessmentThroughputReport['releasedByAssessmentType'] {
  return { rows: REPORT_ASSESSMENT_TYPES.map((assessmentType) => ({ assessmentType, releasedInPeriod: 0, medianDaysToRelease: null })) };
}

function zeroTreatmentStatuses(): TreatmentStatusCounts {
  return { notStarted: 0, inProgress: 0, overdue: 0, complete: 0, notProvided: 0, total: 0 };
}

/**
 * The same report with every count at zero: the safe data the guarded E2E `empty` fixture renders
 * after a successful read, so each section shows its own empty state. The report's key, dates,
 * windows and months are kept, because zero months are data (UI-SPEC §4.3).
 */
export function zeroedReport<R extends Report>(report: R): R;
export function zeroedReport(report: Report): Report {
  switch (report.key) {
    case 'risk-exposure':
      return {
        key: report.key,
        today: report.today,
        byResidualRating: zeroRatings(),
        byInherentRating: zeroRatings(),
        acceptedByResidualRating: zeroRatings(),
        residualByTreatmentStatus: {
          Critical: zeroTreatmentStatuses(),
          High: zeroTreatmentStatuses(),
          Moderate: zeroTreatmentStatuses(),
          Low: zeroTreatmentStatuses(),
          notRated: zeroTreatmentStatuses(),
        },
        exposedSystems: { rows: [], total: 0, truncated: false, risksWithoutSystem: 0 },
        underAssessment: { byResidualRating: zeroRatings() },
        residualRatingByAssessmentType: zeroResidualRatingByAssessmentType(),
      } satisfies RiskExposureReport;
    case 'treatment-performance':
      return {
        key: report.key,
        today: report.today,
        dueWindowDays: report.dueWindowDays,
        dueState: { overdue: 0, dueWithinWindow: 0, later: 0, noTargetDate: 0, total: 0 },
        treatmentStatus: zeroTreatmentStatuses(),
        mostOverdue: { rows: [], total: 0, truncated: false },
      } satisfies TreatmentPerformanceReport;
    case 'assessment-throughput':
      return {
        key: report.key,
        today: report.today,
        period: report.period,
        periodStart: report.periodStart,
        released: { months: report.released.months.map((month) => ({ ...month, count: 0 })), total: 0 },
        medianDaysToRelease: { value: null, sampleSize: 0, truncated: false },
        requestsByStatus: { submitted: 0, questionnaireInProgress: 0, riskAssessmentDrafted: 0, underReview: 0, approved: 0, closed: 0, total: 0 },
        releasedByAssessmentType: zeroReleasedByAssessmentType(),
      } satisfies AssessmentThroughputReport;
    case 'control-effectiveness':
      return {
        key: report.key,
        today: report.today,
        implementationStatus: { existing: 0, planned: 0, implemented: 0, retired: 0, notProvided: 0, total: 0 },
        effectivenessRating: { effective: 0, partiallyEffective: 0, ineffective: 0, notAssessed: 0, notProvided: 0, total: 0 },
      } satisfies ControlEffectivenessReport;
    case 'cycle-times':
      // Every stage and measure is kept, with no episode, value or open request; the history line is kept as served.
      return {
        ...report,
        timeToRelease: { medianDays: null, p90Days: null, sampleSize: 0, truncated: false, submissionFallbackCount: 0 },
        stages: report.stages.map((stage) => ({ ...stage, medianDays: null, p90Days: null, sampleSize: 0, truncated: false, slowest: [] })),
        rounds: report.rounds.map((round) => ({ ...round, median: null, p90: null, sampleSize: 0, truncated: false })),
        acceptanceRoundOutcomes: { any: 0, recalled: 0, returned: 0 },
        queueAgeing: { team: { rows: [], total: 0 }, yours: { rows: [], total: 0 } },
      } satisfies CycleTimesReport;
    case 'risk-trend':
      // Zero months are data (07 §4.3): every month is kept at zero; an unavailable trend stays unavailable.
      return { ...report, months: report.months.map((month) => ({ ...month, counts: zeroRatings() })) } satisfies RiskTrendReport;
    case 'ai-assistance':
      // Zero months are data (07 §4.3): every month and outcome is kept at zero, with no failed run and no sample.
      return {
        ...report,
        failedLastSevenDays: { ...report.failedLastSevenDays, count: 0, newest: [] },
        runsInPeriod: 0,
        failedOrInterruptedInPeriod: 0,
        failureRate: null,
        truncated: false,
        months: report.months.map((month) => ({ ...month, runs: 0, failedOrInterrupted: 0, failureRate: null })),
        byOperationAndProvider: [],
        outcomes: { confirmed: 0, edited: 0, dismissedOrRejected: 0, lapsed: 0, stillProposed: 0 },
        editShare: { share: null, sampleSize: 0, truncated: false },
      } satisfies AiAssistanceReport;
  }
}

/* ------------------------------------------------------ Phase 20: reports by assessment type (20-20; D-22) */

export const REPORT_SCOPE_TYPES = ['Project', 'BAU', 'Other', 'none'] as const;
export type ReportAssessmentTypeFilter = (typeof REPORT_SCOPE_TYPES)[number];

/** The scope filters the risk-exposure and throughput reports take (20-UI-SPEC §10), each closed or absent. */
export type ReportScopeFilters = { readonly assessmentType?: ReportAssessmentTypeFilter; readonly division?: string; readonly businessUnit?: string };

export const reportAssessmentTypeLabels: Readonly<Record<ReportAssessmentTypeFilter, string>> = Object.freeze({ Project: 'Project', BAU: 'BAU', Other: 'Other', none: 'Not set' });

const scopeText = (value: string | readonly string[] | undefined): string | undefined => {
  const text = (typeof value === 'string' ? value : Array.isArray(value) ? value[0] : undefined)?.trim();
  return text && text.length <= 200 ? text : undefined;
};

/** The URL's scope filters, closed: an unknown type or an empty or over-long text is absent, never sent. */
export function parseReportScopeFilters(query: Readonly<Record<string, string | readonly string[] | undefined>>): ReportScopeFilters {
  const type = scopeText(query.assessmentType);
  const division = scopeText(query.division);
  const businessUnit = scopeText(query.businessUnit);
  return {
    ...(type && (REPORT_SCOPE_TYPES as readonly string[]).includes(type) ? { assessmentType: type as ReportAssessmentTypeFilter } : {}),
    ...(division ? { division } : {}),
    ...(businessUnit ? { businessUnit } : {}),
  };
}

/** The filters' chips: `Assessment type: Project`, `Division: …`, `Business unit: …`. */
export function reportScopeChips(filters: ReportScopeFilters): { id: keyof ReportScopeFilters; label: string; value: string }[] {
  return [
    ...(filters.assessmentType ? [{ id: 'assessmentType' as const, label: 'Assessment type', value: reportAssessmentTypeLabels[filters.assessmentType] }] : []),
    ...(filters.division ? [{ id: 'division' as const, label: 'Division', value: filters.division }] : []),
    ...(filters.businessUnit ? [{ id: 'businessUnit' as const, label: 'Business unit', value: filters.businessUnit }] : []),
  ];
}

const SCOPED_LISTS = ['/app/risks', '/app/review/assessments', '/app/review/requests'];

/** A figure link that opens the register, the assessments list or the requests queue, narrowed by the active filters (20-UI-SPEC §10). */
export function withReportScope(href: string, filters: ReportScopeFilters): string {
  const [path, search = ''] = href.split('?');
  if (!SCOPED_LISTS.includes(path ?? '') || !Object.values(filters).some(Boolean)) return href;
  const params = new URLSearchParams(search);
  for (const [key, value] of Object.entries(filters)) if (value && !params.has(key)) params.set(key, value);
  return `${path}?${params.toString()}`;
}

/** Every figure and row-header link of a table's rows, narrowed by the active filters. */
export function scopeReportRows<T extends ReportTableRow>(rows: readonly T[], filters: ReportScopeFilters): T[] {
  if (Object.keys(filters).length === 0) return [...rows];
  const scope = (link: ReportLink | null | undefined) => (link ? { ...link, href: withReportScope(link.href, filters) } : link);
  return rows.map((row) => ({
    ...row,
    ...(row.header ? { header: scope(row.header) as ReportLink } : {}),
    ...(row.cells ? { cells: row.cells.map((cell) => scope(cell) ?? null) } : {}),
  }));
}

const typeParam = (type: 'Project' | 'BAU' | 'Other' | null): ReportAssessmentTypeFilter => type ?? 'none';
const ORDERED_TYPES = ['Project', 'BAU', 'Other', null] as const;

/**
 * Residual rating by assessment type (20-11's section; 20-UI-SPEC §10): Project, BAU, Other and Not set, each with
 * Critical to Not rated and Total. A non-zero cell opens the register's released open list for the type and rating,
 * Total the type's; zero stays plain.
 */
export function residualByAssessmentTypeRows(section: RiskExposureReport['residualRatingByAssessmentType'], filters: ReportScopeFilters = {}): ReportTableRow[] {
  const columns = reportSectionCopy.residualRatingByAssessmentType.columns;
  const rows = ORDERED_TYPES.map((type) => {
    const entry = section.rows.find((row) => row.assessmentType === type);
    const label = reportAssessmentTypeLabels[typeParam(type)];
    const figures = [entry?.critical ?? 0, entry?.high ?? 0, entry?.moderate ?? 0, entry?.low ?? 0, entry?.notRated ?? 0, entry?.total ?? 0];
    const ratings = ['Critical', 'High', 'Moderate', 'Low', 'none', null] as const;
    return {
      key: typeParam(type),
      label,
      values: figures,
      cells: figures.map((value, index) => {
        const rating = ratings[index];
        const href = riskListHref({ state: 'open', stage: 'released', assessmentType: typeParam(type), ...(rating ? { residualRating: rating } : {}) });
        return figureLink(value, href, cellLinkName(value, label, columns[index]));
      }),
    };
  });
  return scopeReportRows(rows, filters);
}

/**
 * Released by assessment type (20-11's section; 20-UI-SPEC §10): the period's releases by type, `Released in period`
 * opening the analyst's released assessments of the period with the type; `Median days to release` stays plain.
 */
export function releasedByAssessmentTypeRows(section: AssessmentThroughputReport['releasedByAssessmentType'], periodStart: string, today: string, filters: ReportScopeFilters = {}): ReportTableRow[] {
  const rows = ORDERED_TYPES.map((type) => {
    const entry = section.rows.find((row) => row.assessmentType === type);
    const label = reportAssessmentTypeLabels[typeParam(type)];
    const released = entry?.releasedInPeriod ?? 0;
    const href = `${releasedAssessmentsHref(periodStart, today)}&assessmentType=${typeParam(type)}`;
    const name = `${formatReportCount(released)} ${released === 1 ? 'Risk Assessment' : 'Risk Assessments'}: ${label}, released in the period`;
    return { key: typeParam(type), label, values: [released, entry?.medianDaysToRelease ?? Number.NaN], cells: [figureLink(released, href, name), null] };
  });
  return scopeReportRows(rows, filters);
}
