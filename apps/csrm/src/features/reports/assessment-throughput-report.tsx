import { BarChart } from '@/components/csrm/bar-chart';
import {
  releasedMonthBars,
  releasedMonthRows,
  releasedPerMonthDescription,
  reportEmptyStates,
  releasedByAssessmentTypeRows,
  reportSectionCopy,
  scopeReportRows,
  type ReportScopeFilters,
  requestLifecycleRows,
  singleValueBars,
} from './report-presentation';
import type { AssessmentThroughputReport } from './report-schema';
import { ReportSection } from './report-section';
import { ReportTable } from './report-table';

/**
 * The assessment-throughput report (UI-SPEC §4.4). Released months are a time series, so they are
 * columns from the medium container size and bars below it, and they never collapse to an empty
 * state: zero months are data. The current month is partial, marked by a dashed outline, the
 * "Current month to date" legend and "(to date)" in its table row, never by colour alone (X-7).
 * The lifecycle section is a current snapshot, not limited to the period.
 */
export function AssessmentThroughputReportView({ filters = {}, report }: { filters?: ReportScopeFilters; report: AssessmentThroughputReport }) {
  const copy = reportSectionCopy;
  const lifecycle = requestLifecycleRows(report.requestsByStatus, filters);

  return (
    <>
      <ReportSection
        caption={copy.releasedPerMonth.caption}
        chart={(
          <BarChart
            data={releasedMonthBars(report.released.months)}
            orientation="column"
            partialLabel={copy.releasedPerMonth.legend}
            presentation="figure-with-table"
          />
        )}
        description={releasedPerMonthDescription(report.released.months)}
        id="assessment-throughput-released"
        table={(
          <ReportTable
            caption={copy.releasedPerMonth.caption}
            columns={copy.releasedPerMonth.columns}
            rowHeader={copy.releasedPerMonth.rowHeader}
            rows={scopeReportRows(releasedMonthRows(report.released.months, report.today), filters)}
          />
        )}
      />
      {/* Phase 20 (20-20; D-22; 20-UI-SPEC §10): releases in the period by type, in 20-11's words, after Released per month. */}
      <ReportSection
        caption={copy.releasedByAssessmentType.caption}
        description={copy.releasedByAssessmentType.description}
        id="assessment-throughput-by-type"
        table={(
          <ReportTable
            caption={copy.releasedByAssessmentType.caption}
            cardsBelowMd
            columns={copy.releasedByAssessmentType.columns}
            rowHeader={copy.releasedByAssessmentType.rowHeader}
            rows={releasedByAssessmentTypeRows(report.releasedByAssessmentType, report.periodStart, report.today, filters)}
          />
        )}
      />
      <ReportSection
        caption={copy.requestLifecycle.caption}
        chart={<BarChart data={singleValueBars(lifecycle)} presentation="figure-with-table" />}
        description={copy.requestLifecycle.description}
        empty={report.requestsByStatus.total > 0 ? undefined : reportEmptyStates.assessmentRequests}
        id="assessment-throughput-lifecycle"
        table={<ReportTable caption={copy.requestLifecycle.caption} columns={copy.requestLifecycle.columns} rowHeader={copy.requestLifecycle.rowHeader} rows={lifecycle} />}
      />
    </>
  );
}
