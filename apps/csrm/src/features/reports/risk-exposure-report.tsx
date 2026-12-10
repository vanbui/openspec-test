import { ChevronRightIcon } from 'lucide-react';
import Link from 'next/link';

import { BarChart, type BarChartTone } from '@/components/csrm/bar-chart';
import { RiskMatrixPair } from '@/components/csrm/risk-matrix';
import { RiskRatingBadge } from '@/components/csrm/risk-rating-badge';
import type { AssessmentRating } from '../assessments/assessment-schema';
import {
  acceptedReviewRows,
  exposedInformationAssetBars,
  exposedInformationAssetRows,
  exposedInformationAssetsNotes,
  exposedSystemBars,
  exposedSystemRows,
  exposedSystemsNoteLinks,
  exposedSystemsNotes,
  hasHighOrCriticalResidualRisk,
  hasReleasedOpenRisks,
  hasRisksUnderAssessment,
  ratingRows,
  ratingScaleMax,
  ratingTableRows,
  reportEmptyStates,
  reportSectionCopy,
  residualByAssessmentTypeRows,
  residualByTreatmentStatusRows,
  riskMatrixUnavailableLine,
  riskMatrixViews,
  riskTypeRows,
  riskTypesNotes,
  scopeReportRows,
  treatmentStatusColumns,
  underAssessmentMatrixRow,
  underAssessmentRows,
  type RatingRow,
  type ReportScopeFilters,
  type UnderAssessmentMatrixRow,
  type UnderAssessmentRow,
} from './report-presentation';
import type { RiskExposureReport } from './report-schema';
import { ReportSection } from './report-section';
import { ReportTable } from './report-table';

/* A severity mark fills with the rating's own fg token; an unrated Risk is ink (§3.14). */
const ratingTones = {
  Critical: 'risk-critical',
  High: 'risk-high',
  Moderate: 'risk-moderate',
  Low: 'risk-low',
} as const satisfies Record<AssessmentRating, BarChartTone>;

function ratingBars(rows: readonly RatingRow[], measure: 'inherent' | 'residual') {
  return rows.map((row) => ({
    key: row.key,
    // The badge keeps the rating's icon and word beside its colour.
    label: row.rating ? <RiskRatingBadge rating={row.rating} /> : row.label,
    labelText: row.label,
    value: row[measure],
    tone: row.rating ? ratingTones[row.rating] : 'ink',
  } as const));
}

/** The Under assessment bars, Critical to Low then Not rated, each toned by its rating (§3.14). */
function underAssessmentBars(rows: readonly UnderAssessmentRow[]) {
  return rows.map((row) => ({
    key: row.key,
    label: row.rating ? <RiskRatingBadge rating={row.rating} /> : row.label,
    labelText: row.label,
    value: row.values[0] ?? 0,
    tone: row.rating ? ratingTones[row.rating] : 'ink',
  } as const));
}

/**
 * Inherent and residual ratings as small multiples on one shared scale: side by side once the
 * section is wide enough, stacked below that. The whole graphic, captions included, is hidden from
 * assistive technology; the rating table beside it carries the same figures.
 */
function RatingMultiples({ rows }: { rows: readonly RatingRow[] }) {
  const scaleMax = ratingScaleMax(rows);
  const captions = reportSectionCopy.ratings.charts;

  return (
    <div aria-hidden="true" className="grid gap-gutter-xs sm:gap-gutter-sm @xl:grid-cols-2" data-slot="report-chart">
      {(['inherent', 'residual'] as const).map((measure) => (
        <div className="min-w-0 space-y-2" key={measure}>
          <p className="micro-label text-muted-foreground">{captions[measure]}</p>
          <BarChart data={ratingBars(rows, measure)} presentation="figure-with-table" scaleMax={scaleMax} />
        </div>
      ))}
    </div>
  );
}

/**
 * Phase 21 (21-16; D-15; 21-UI-SPEC §2.2, §4.4): the released open Risks on the inherent and residual matrices, each count
 * opening its list; above the heat map's cap, the scope line with its matched total and `Not available` (21-13's display).
 * The leadership view (21-17) draws its Risk matrix section with this body and the link row below, so the two are equal.
 */
export function RiskMatrixBody({ filters, report }: { filters: ReportScopeFilters; report: RiskExposureReport }) {
  const matrices = riskMatrixViews(report.heatMap, filters);
  if (matrices) return <RiskMatrixPair inherent={matrices.inherent} residual={matrices.residual} />;
  const line = riskMatrixUnavailableLine(report.heatMap);
  return (
    <div className="space-y-2">
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm text-foreground-secondary">
        <span>{line.scope}</span>
        <span className="font-medium tabular-nums text-foreground">{line.count}</span>
      </p>
      <p className="text-body text-foreground-secondary">Not available</p>
    </div>
  );
}

/*
 * 21-UI-SPEC §3.2 item 3 (11 §9.2; F-B20): the open Risks under assessment, which the matrix does not show, as a link row
 * after a hairline, then its caption, so the two stages are never read as one total.
 */
export function UnderAssessmentMatrixLinkRow({ row }: { row: UnderAssessmentMatrixRow }) {
  return (
    <div className="border-t border-border pt-3" data-slot="report-under-assessment-row">
      <Link
        aria-label={row.accessibleName}
        className="-mx-2 flex min-h-11 items-center gap-3 rounded-md px-2 text-sm text-foreground transition-colors duration-(--duration-micro) ease-standard hover:bg-surface-hover"
        href={row.href}
      >
        <span className="min-w-0 flex-1 break-words">{row.label}</span>
        {' '}
        <span className="shrink-0 font-medium tabular-nums">{row.countText}</span>
        <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </Link>
      <p className="text-xs text-foreground-secondary">{row.caption}</p>
    </div>
  );
}

/**
 * The risk-exposure report (UI-SPEC §4.4, §9.3). The first three sections count released open Risks
 * (the register's state=open and stage=released); the Under assessment section counts the open Risks
 * whose risk assessment is not yet released, apart, so the two stages are never read as one total.
 */
export function RiskExposureReportView({ filters = {}, report }: { filters?: ReportScopeFilters; report: RiskExposureReport }) {
  const copy = reportSectionCopy;
  const ratings = ratingRows(report.byInherentRating, report.byResidualRating, report.acceptedByResidualRating);
  const released = hasReleasedOpenRisks(report);
  const releasedEmpty = released ? undefined : reportEmptyStates.releasedOpenRisks;
  const systems = exposedSystemRows(report.exposedSystems);
  const underAssessment = underAssessmentRows(report.underAssessment.byResidualRating);
  const systemsEmpty = releasedEmpty ?? (hasHighOrCriticalResidualRisk(report.exposedSystems) ? undefined : reportEmptyStates.highOrCriticalResidualRisks);
  const assets = exposedInformationAssetRows(report.exposedInformationAssets);
  const assetsEmpty = releasedEmpty ?? (assets.length > 0 ? undefined : reportEmptyStates.informationAssets);
  const riskTypes = riskTypeRows(report.riskTypes);
  const riskTypesEmpty = releasedEmpty ?? (riskTypes.length > 0 ? undefined : reportEmptyStates.riskTypes);

  return (
    <>
      <ReportSection
        caption={copy.ratings.caption}
        chart={<RatingMultiples rows={ratings} />}
        description={copy.ratings.description}
        empty={releasedEmpty}
        id="risk-exposure-ratings"
        table={<ReportTable caption={copy.ratings.caption} columns={copy.ratings.columns} rowHeader={copy.ratings.rowHeader} rows={scopeReportRows(ratingTableRows(ratings), filters)} />}
      />
      {/* Phase 21 (21-16; D-15; 21-UI-SPEC §4.4): the risk matrix, after the ratings. */}
      <ReportSection caption={copy.riskMatrix.caption} description={copy.riskMatrix.description} empty={releasedEmpty} id="risk-exposure-risk-matrix">
        <RiskMatrixBody filters={filters} report={report} />
      </ReportSection>
      <ReportSection
        caption={copy.residualByTreatmentStatus.caption}
        description={copy.residualByTreatmentStatus.description}
        empty={releasedEmpty}
        id="risk-exposure-treatment-status"
        // A rating-by-status matrix needs more than two series, so it is a table only (§3.14).
        table={(
          <ReportTable
            caption={copy.residualByTreatmentStatus.caption}
            columns={treatmentStatusColumns.map((column) => column.label)}
            rowHeader={copy.residualByTreatmentStatus.rowHeader}
            rows={scopeReportRows(residualByTreatmentStatusRows(report.residualByTreatmentStatus), filters)}
            scrollLabel={copy.residualByTreatmentStatus.scrollLabel}
          />
        )}
      />
      {/* Phase 20 (20-20; D-22; 20-UI-SPEC §10): released open Risks by type, in 20-11's words, after the treatment status. */}
      <ReportSection
        caption={copy.residualRatingByAssessmentType.caption}
        description={copy.residualRatingByAssessmentType.description}
        empty={report.residualRatingByAssessmentType.total > 0 ? undefined : reportEmptyStates.releasedOpenRisks}
        id="risk-exposure-by-type"
        table={(
          <ReportTable
            caption={copy.residualRatingByAssessmentType.caption}
            cardsBelowMd
            columns={copy.residualRatingByAssessmentType.columns}
            rowHeader={copy.residualRatingByAssessmentType.rowHeader}
            rows={residualByAssessmentTypeRows(report.residualRatingByAssessmentType, filters)}
          />
        )}
      />
      <ReportSection
        caption={copy.exposedSystems.caption}
        chart={systems.length > 0 ? <BarChart data={exposedSystemBars(report.exposedSystems)} presentation="figure-with-table" /> : undefined}
        description={copy.exposedSystems.description}
        empty={systemsEmpty}
        id="risk-exposure-information-systems"
        noteLinks={exposedSystemsNoteLinks(report.exposedSystems, filters)}
        notes={exposedSystemsNotes(report.exposedSystems)}
        table={systems.length > 0 ? <ReportTable caption={copy.exposedSystems.caption} columns={copy.exposedSystems.columns} rowHeader={copy.exposedSystems.rowHeader} rows={scopeReportRows(systems, filters)} /> : undefined}
      />
      {/* Phase 21 (21-16; D-20, D-26; 21-UI-SPEC §4.4): after the systems, the assets, the Risk Types and the reviews. */}
      <ReportSection
        caption={copy.exposedInformationAssets.caption}
        chart={assets.length > 0 ? <BarChart data={exposedInformationAssetBars(report.exposedInformationAssets)} presentation="figure-with-table" /> : undefined}
        description={copy.exposedInformationAssets.description}
        empty={assetsEmpty}
        id="risk-exposure-information-assets"
        notes={exposedInformationAssetsNotes(report.exposedInformationAssets)}
        table={assets.length > 0 ? <ReportTable caption={copy.exposedInformationAssets.caption} columns={copy.exposedInformationAssets.columns} rowHeader={copy.exposedInformationAssets.rowHeader} rows={scopeReportRows(assets, filters)} /> : undefined}
      />
      <ReportSection
        caption={copy.riskTypes.caption}
        description={copy.riskTypes.description}
        empty={riskTypesEmpty}
        id="risk-exposure-risk-types"
        notes={riskTypesNotes(report.riskTypes)}
        table={riskTypes.length > 0 ? <ReportTable caption={copy.riskTypes.caption} columns={copy.riskTypes.columns} rowHeader={copy.riskTypes.rowHeader} rows={scopeReportRows(riskTypes, filters)} /> : undefined}
      />
      <ReportSection
        caption={copy.acceptedReviews.caption}
        description={copy.acceptedReviews.description}
        empty={releasedEmpty}
        id="risk-exposure-accepted-reviews"
        table={<ReportTable caption={copy.acceptedReviews.caption} columns={copy.acceptedReviews.columns} rowHeader={copy.acceptedReviews.rowHeader} rows={scopeReportRows(acceptedReviewRows(report.acceptedReviews), filters)} />}
      />
      <ReportSection
        caption={copy.underAssessment.caption}
        chart={<BarChart data={underAssessmentBars(underAssessment)} presentation="figure-with-table" />}
        description={copy.underAssessment.description}
        empty={hasRisksUnderAssessment(report) ? undefined : reportEmptyStates.risksUnderAssessment}
        id="risk-exposure-under-assessment"
        table={<ReportTable caption={copy.underAssessment.caption} columns={copy.underAssessment.columns} rowHeader={copy.underAssessment.rowHeader} rows={scopeReportRows(underAssessment, filters)} />}
      >
        <UnderAssessmentMatrixLinkRow row={underAssessmentMatrixRow(report, filters)} />
      </ReportSection>
    </>
  );
}
