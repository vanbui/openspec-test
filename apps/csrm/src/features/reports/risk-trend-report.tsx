import { RiskTrendChart } from '@/components/csrm/risk-trend-chart';
import { riskTrendChartProps, riskTrendDescription, type ReportScopeFilters } from './report-presentation';
import type { RiskTrendReport } from './report-schema';
import { ReportSection } from './report-section';

/*
 * The Risk trend report (21-UI-SPEC §2.1, §4.1; D-13, D-14, D-16, D-26, D-27; X-68): open released Risks by residual
 * rating at the end of each month, as small multiples with one table, every figure opening its list. Strapi computes
 * every count; report-presentation.ts words and links them. A server component: RiskTrendChart renders on the server and
 * this view adds no client island. Zero months are data, never an empty state; a trend over its caps reads Not available
 * with its scope line, never a partial figure.
 */

/* 21-UI-SPEC §3.2's section caption; the export names its table alike (reportSectionCopy.residualTrend). */
const caption = 'Open released risks by residual rating';
const notAvailable = 'Not available';

export function RiskTrendReportView({ filters = {}, report }: { filters?: ReportScopeFilters; report: RiskTrendReport }) {
  const description = riskTrendDescription(report.period);
  const chart = riskTrendChartProps(report, filters);

  return (
    <div className="space-y-6">
      <ReportSection caption={caption} description={description} id="report-residual-trend">
        {chart ? <RiskTrendChart {...chart} /> : <p className="text-sm text-foreground-secondary">{notAvailable}</p>}
      </ReportSection>
    </div>
  );
}
