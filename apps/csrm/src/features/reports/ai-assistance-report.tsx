import { BarChart } from '@/components/csrm/bar-chart';
import { RecordLink } from '@/components/csrm/record-link';
import { PresentedStatusBadge } from '@/components/csrm/status-badge';
import { Badge } from '@/components/ui/badge';
import { aiRunOutcomePresentation } from './metrics-status-presentation';
import {
  aiEditShareLines,
  aiFailedRunsSection,
  aiHealthNotes,
  aiProposalOutcomeRows,
  aiRunsByOperationRows,
  aiRunsLastSevenDaysDescription,
  aiRunsPerMonthBars,
  aiRunsPerMonthRows,
  aiRunsPeriodDescription,
  reportSectionCopy,
  singleValueBars,
} from './report-presentation';
import { aiRunView } from './report-records-presentation';
import type { AiAssistanceReport } from './report-schema';
import { ReportSection } from './report-section';
import { StatisticTable } from './report-statistic-table';
import { ReportTable } from './report-table';

/*
 * The AI assistance report (21-UI-SPEC §4.3; D-21 to D-23, D-26; UI-D15; G-3): the failed AI runs of the last 7 days
 * first, as §5.3's cards with `View all {n} failed runs`, then Runs per month (columns beside a table whose counts open
 * that month's runs), Runs by operation and provider, Proposal outcomes (ink bars beside their table) and the edit share,
 * one plain sentence. Strapi computes every figure; this view only places what report-presentation.ts words and links.
 * A Server Component: it ships no JavaScript, and nothing the AI was given or proposed reaches it (G-3).
 */

const copy = reportSectionCopy;

/* 21-UI-SPEC §4.3's section captions and cleared state; the export names its tables alike (reportSectionCopy). */
const captions = {
  failedRuns: 'Failed in the last 7 days',
  runsPerMonth: 'Runs per month',
  runsByOperation: 'Runs by operation and provider',
  proposalOutcomes: 'Proposal outcomes',
  editShare: 'Edited before confirming',
} as const;
// §4.3's cleared state, its heading given as a title (ReportSection reads a heading for a first-use state only).
const noFailedRuns = { kind: 'first-use', noun: 'failed AI runs', title: 'No failed AI runs', description: 'No AI run failed or was interrupted in the last 7 days.' } as const;

export function AiAssistanceReportView({ report }: { report: AiAssistanceReport }) {
  const failed = aiFailedRunsSection(report);
  const failedRuns = failed.runs.map(aiRunView);
  const periodDescription = aiRunsPeriodDescription(report.period);
  const notes = aiHealthNotes(report);
  const outcomes = aiProposalOutcomeRows(report);
  const editShare = aiEditShareLines(report);

  return (
    <>
      <ReportSection caption={captions.failedRuns} description={aiRunsLastSevenDaysDescription} empty={failed.none ? noFailedRuns : undefined} id="ai-assistance-failed-runs">
        <ol className="space-y-3" data-slot="ai-failed-runs">
          {failedRuns.map((run) => (
            <li className="min-w-0 space-y-1 border-b border-border pb-3 last:border-b-0 last:pb-0" data-slot="ai-failed-run" key={run.id}>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{run.operation}</Badge>
                {run.outcomes.map((outcome) => <PresentedStatusBadge key={outcome} presentation={aiRunOutcomePresentation[outcome]} />)}
              </div>
              <RecordLink className="text-sm" href={run.href}>{run.record}</RecordLink>
              <p className="text-xs tabular-nums text-foreground-secondary">{run.caption}</p>
              {run.failure ? <p className="text-sm text-foreground">{run.failure}</p> : null}
            </li>
          ))}
        </ol>
        {failed.viewAll ? (
          <RecordLink aria-label={failed.viewAll.accessibleName} className="inline-flex min-h-6 items-center text-xs" href={failed.viewAll.href}>{failed.viewAll.label}</RecordLink>
        ) : null}
      </ReportSection>
      <ReportSection
        caption={captions.runsPerMonth}
        chart={<BarChart data={aiRunsPerMonthBars(report)} orientation="column" partialLabel={copy.runsPerMonth.legend} presentation="figure-with-table" />}
        description={periodDescription}
        id="ai-assistance-runs-per-month"
        notes={notes}
        table={<StatisticTable caption={captions.runsPerMonth} columns={copy.runsPerMonth.columns} rowHeader={copy.runsPerMonth.rowHeader} rows={aiRunsPerMonthRows(report)} />}
      />
      <ReportSection
        caption={captions.runsByOperation}
        description={periodDescription}
        id="ai-assistance-runs-by-operation"
        notes={notes}
        table={(
          <StatisticTable
            caption={captions.runsByOperation}
            columns={copy.runsByOperationAndProvider.columns}
            rowHeader={copy.runsByOperationAndProvider.rowHeader}
            rows={aiRunsByOperationRows(report)}
          />
        )}
      />
      <ReportSection
        caption={captions.proposalOutcomes}
        chart={<BarChart data={singleValueBars(outcomes)} presentation="figure-with-table" />}
        description={periodDescription}
        id="ai-assistance-proposal-outcomes"
        notes={notes}
        table={<ReportTable caption={captions.proposalOutcomes} columns={copy.proposalOutcomes.columns} rowHeader={copy.proposalOutcomes.rowHeader} rows={outcomes} />}
      />
      {/* UI-D15: the edit share is plain, one sentence over its named sample; it opens no list. */}
      <ReportSection caption={captions.editShare} description={editShare.sample} id="ai-assistance-edit-share">
        <p className={editShare.share === null ? 'text-sm text-foreground-secondary' : 'text-sm text-foreground'} data-slot="ai-edit-share">
          {editShare.share === null ? 'Not available' : `Analysts edited ${editShare.share} of AI-written fields before confirming them.`}
        </p>
      </ReportSection>
    </>
  );
}
