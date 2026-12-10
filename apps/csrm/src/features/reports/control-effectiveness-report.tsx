import { BarChart } from '@/components/csrm/bar-chart';
import {
  controlsUnderAssessmentRows,
  effectivenessRatingRows,
  implementationStatusRows,
  reportEmptyStates,
  reportSectionCopy,
  singleValueBars,
} from './report-presentation';
import type { ControlEffectivenessReport } from './report-schema';
import { ReportSection } from './report-section';
import { ReportTable } from './report-table';

/**
 * The control-effectiveness report (UI-SPEC §4.4, §9.4): mitigation controls (Control Implementations) on released
 * open Risks, with those on open Risks under assessment counted apart in the last section (Phase 21 21-16; F-W22;
 * 21-UI-SPEC §4.4). Effectiveness is not the severity ladder, so every chart is ink. The figures count mitigation
 * controls, so they stay plain; each row header opens the Risks in its stage that hold them (D-36).
 */
export function ControlEffectivenessReportView({ report }: { report: ControlEffectivenessReport }) {
  const copy = reportSectionCopy;
  const empty = report.implementationStatus.total > 0 ? undefined : reportEmptyStates.mitigationControls;
  const statuses = implementationStatusRows(report.implementationStatus);
  const ratings = effectivenessRatingRows(report.effectivenessRating);
  const underAssessment = controlsUnderAssessmentRows(report.underAssessment.implementationStatus);
  const underAssessmentEmpty = report.underAssessment.implementationStatus.total > 0 ? undefined : reportEmptyStates.mitigationControlsUnderAssessment;

  return (
    <>
      <ReportSection
        caption={copy.implementationStatus.caption}
        chart={<BarChart data={singleValueBars(statuses)} presentation="figure-with-table" />}
        description={copy.implementationStatus.description}
        empty={empty}
        id="control-effectiveness-implementation-status"
        table={<ReportTable caption={copy.implementationStatus.caption} columns={copy.implementationStatus.columns} rowHeader={copy.implementationStatus.rowHeader} rows={statuses} />}
      />
      <ReportSection
        caption={copy.effectivenessRating.caption}
        chart={<BarChart data={singleValueBars(ratings)} presentation="figure-with-table" />}
        description={copy.effectivenessRating.description}
        empty={empty}
        id="control-effectiveness-rating"
        table={<ReportTable caption={copy.effectivenessRating.caption} columns={copy.effectivenessRating.columns} rowHeader={copy.effectivenessRating.rowHeader} rows={ratings} />}
      />
      <ReportSection
        caption={copy.controlsUnderAssessment.caption}
        chart={<BarChart data={singleValueBars(underAssessment)} presentation="figure-with-table" />}
        description={copy.controlsUnderAssessment.description}
        empty={underAssessmentEmpty}
        id="control-effectiveness-under-assessment"
        table={
          <ReportTable
            caption={copy.controlsUnderAssessment.caption}
            columns={copy.controlsUnderAssessment.columns}
            rowHeader={copy.controlsUnderAssessment.rowHeader}
            rows={underAssessment}
          />
        }
      />
    </>
  );
}
