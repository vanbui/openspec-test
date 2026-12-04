import { BarChart } from '@/components/csrm/bar-chart';
import { RecordLink } from '@/components/csrm/record-link';
import { QueueAgeing } from './queue-ageing';
import {
  acceptanceOutcomeParts,
  cycleTimesHistoryLine,
  hasStageTimes,
  noStageTimesYet,
  queueAgeingViews,
  reportSectionCopy,
  roundMeasureRows,
  roundsDescription,
  slowestItemViews,
  stagesCompletedDescription,
  stageTimeBars,
  stageTimesRows,
  stageTimesScaleMax,
  type ReportScopeFilters,
} from './report-presentation';
import type { CycleTimesReport } from './report-schema';
import { ReportSection } from './report-section';
import { StatisticTable } from './report-statistic-table';

/*
 * The cycle-times report (21-UI-SPEC §4.2; D-08 to D-12, D-26): the history line, then Time in each stage (two bar charts
 * on one scale beside a table whose statistics open each stage's episodes slowest first), Slowest items, Rounds and Queue
 * ageing, whose Show control is the page's one client island (queue-ageing.tsx). Strapi
 * computes every figure; this view only places what report-presentation.ts words and links. A server component: only
 * the queue ageing widget ships JavaScript.
 */

/* 21-UI-SPEC §4.2's section captions and first-use heading; the export names its tables alike (reportSectionCopy). */
const captions = { stages: 'Time in each stage', slowest: 'Slowest items', rounds: 'Rounds', ageing: 'Queue ageing' } as const;
const noStageTimesHeading = 'No stage times yet';

export function CycleTimesReportView({ filters = {}, report }: { filters?: ReportScopeFilters; report: CycleTimesReport }) {
  const copy = reportSectionCopy;
  const history = cycleTimesHistoryLine(report);
  const empty = hasStageTimes(report) ? undefined : { ...noStageTimesYet(report), title: noStageTimesHeading };
  const stageRows = stageTimesRows(report, filters);
  const scaleMax = stageTimesScaleMax(stageRows);
  const slowest = slowestItemViews(report, filters);
  const outcomes = acceptanceOutcomeParts(report, filters);
  const ageing = queueAgeingViews(report.queueAgeing, filters);

  return (
    <>
      {history ? <p className="text-xs text-foreground-secondary" data-slot="cycle-times-history">{history}</p> : null}
      <ReportSection
        caption={captions.stages}
        chart={(
          <div className="grid gap-4 @md:grid-cols-2" data-slot="stage-time-charts">
            <div className="min-w-0 space-y-2">
              <h3 className="text-xs font-medium text-foreground-secondary">{copy.timeInEachStage.charts.median}</h3>
              <BarChart data={stageTimeBars(stageRows, 'median')} presentation="figure-with-table" scaleMax={scaleMax} />
            </div>
            <div className="min-w-0 space-y-2">
              <h3 className="text-xs font-medium text-foreground-secondary">{copy.timeInEachStage.charts.p90}</h3>
              <BarChart data={stageTimeBars(stageRows, 'p90')} presentation="figure-with-table" scaleMax={scaleMax} />
            </div>
          </div>
        )}
        description={stagesCompletedDescription(report.period)}
        empty={empty}
        id="cycle-times-stages"
        table={(
          <StatisticTable
            caption={captions.stages}
            columns={copy.timeInEachStage.columns}
            rowHeader={copy.timeInEachStage.rowHeader}
            rows={stageRows.map((row) => ({ key: row.key, label: row.label, cells: [row.median, row.p90, { text: row.episodes }] }))}
          />
        )}
      />
      <ReportSection caption={captions.slowest} description={stagesCompletedDescription(report.period)} empty={empty} id="cycle-times-slowest">
        <div className="grid gap-6 @3xl:grid-cols-2">
          {slowest.map((stage) => (
            <div className="min-w-0 space-y-2" key={stage.key}>
              <h3 className="micro-label text-muted-foreground">{stage.label}</h3>
              <ol className="space-y-2">
                {stage.items.map((item) => (
                  <li className="min-w-0" key={item.key}>
                    <RecordLink className="text-sm" href={item.href}>{item.label}</RecordLink>
                    <p className="text-xs tabular-nums text-foreground-secondary">{item.caption}</p>
                  </li>
                ))}
              </ol>
              <RecordLink aria-label={stage.viewAll.accessibleName} className="inline-flex min-h-6 items-center text-xs" href={stage.viewAll.href}>{stage.viewAll.label}</RecordLink>
            </div>
          ))}
        </div>
      </ReportSection>
      <ReportSection
        caption={captions.rounds}
        description={roundsDescription(report.period)}
        empty={empty}
        id="cycle-times-rounds"
        table={(
          <StatisticTable
            caption={captions.rounds}
            columns={copy.rounds.columns}
            rowHeader={copy.rounds.rowHeader}
            rows={roundMeasureRows(report, filters).map((row) => ({ key: row.key, label: row.label, cells: [row.median, row.p90, row.sample] }))}
          />
        )}
      >
        <p className="text-sm tabular-nums text-foreground" data-slot="acceptance-outcomes">
          {outcomes.map((part, index) => (
            <span key={part.key}>
              {index > 0 ? ' · ' : null}
              {part.lead}
              {part.link ? <RecordLink aria-label={part.link.accessibleName} href={part.link.href}>{part.count}</RecordLink> : part.count}
            </span>
          ))}
        </p>
      </ReportSection>
      {/* §8's widget body with its Show control; the history line is stated once, above the sections. */}
      <ReportSection caption={captions.ageing} description={copy.queueAgeing.description} id="cycle-times-queue-ageing">
        <QueueAgeing history={null} showControl team={ageing.team} yours={ageing.yours} />
      </ReportSection>
    </>
  );
}
