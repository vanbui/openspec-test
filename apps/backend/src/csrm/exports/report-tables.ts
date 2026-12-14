import type {
  AssessmentThroughputFigures,
  ControlEffectivenessFigures,
  CycleTimesReportFigures,
  RiskExposureFigures,
  TreatmentPerformanceFigures,
} from "../../api/csrm-analyst-insight/services/report-repository";
import type { ReportKey } from "../../api/csrm-analyst-insight/services/report-definitions";
import type { RiskTrendReportFigures } from "../../api/csrm-analyst-insight/services/risk-trend-repository";
import type { AiAssistanceReportFigures, AiRunRow } from "../../api/csrm-analyst-insight/services/ai-assistance-repository";
import { REPORT_PARAMETERS } from "../../api/csrm-analyst-insight/services/report-query";
import { AGEING_BANDS } from "../insights/insight-constants";
import { throughputMonths } from "../insights/report-math";
import type { RequestStatusCounts, TreatmentStatusCounts } from "../insights/report-math";
import type { ExportCellValue } from "./export-views";
import { exportLabel, exportReport } from "./export-vocabulary";
import type { ExportAboutExtras, ExportTable } from "./run-export";

/*
 * Each report's figures as the tables its page shows (Phase 19 D-22; 19-UI-SPEC §3.3). The report is computed by the
 * report read's own code (createReportRepository, with the active-Risk rule), and this module only shapes those
 * figures: row order and row labels are the page's (apps/csrm/src/features/reports/report-presentation.ts), the table
 * keys, headings and column labels are the export vocabulary's `reports` section, and every value is a figure the
 * report carries. No figure is recomputed and no Risk is read here.
 */

/** One computed report, as GET /api/v1/reports/{reportKey} returns it: its key, its UTC today and its figures. */
export type ComputedReport =
  | ({ key: "risk-exposure"; today: string } & RiskExposureFigures)
  | ({ key: "control-effectiveness"; today: string } & ControlEffectivenessFigures)
  | ({ key: "treatment-performance"; today: string } & TreatmentPerformanceFigures)
  | ({ key: "assessment-throughput"; today: string } & AssessmentThroughputFigures)
  | ({ key: "cycle-times"; today: string } & CycleTimesReportFigures)
  | ({ key: "risk-trend"; today: string } & RiskTrendReportFigures)
  | ({ key: "ai-assistance"; today: string } & AiAssistanceReportFigures);

type Row = Readonly<Record<string, ExportCellValue>>;

/** Vertical severity lists run Critical to Low, then Risks with no rating (the page's ratingOrder). */
const RATING_ROWS = [
  ["Critical", "Critical"],
  ["High", "High"],
  ["Moderate", "Moderate"],
  ["Low", "Low"],
  ["notRated", "Not rated"],
] as const;

/** The treatment statuses as the register shows them, in the page's order. */
const TREATMENT_STATUS_ROWS = [
  ["notStarted", "Not Started"],
  ["inProgress", "In Progress"],
  ["overdue", "Overdue"],
  ["complete", "Complete"],
  ["notProvided", "Not provided"],
] as const satisfies readonly (readonly [keyof TreatmentStatusCounts, string])[];

/** The review-scope request statuses in request order, each with its count's field; a draft is outside the scope. */
const REQUEST_STATUS_ROWS = [
  ["submitted", "submitted"],
  ["questionnaire-in-progress", "questionnaireInProgress"],
  ["risk-assessment-drafted", "riskAssessmentDrafted"],
  ["under-review", "underReview"],
  ["approved", "approved"],
  ["closed", "closed"],
] as const satisfies readonly (readonly [string, keyof RequestStatusCounts])[];

const asAtFormat = new Intl.DateTimeFormat("en-AU", { dateStyle: "medium", timeZone: "UTC" });
const monthFormat = new Intl.DateTimeFormat("en-AU", { month: "long", year: "numeric", timeZone: "UTC" });
const countFormat = new Intl.NumberFormat("en-AU");
const rateFormat = new Intl.NumberFormat("en-AU", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** A calendar date the report carries, read at UTC midnight so it never slips a day. */
function calendarDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00.000Z`);
}

/** "September 2026", or "October 2026 (to date)" for the current, partial month (the page's month table label). */
function monthLabel(month: { monthStart: string; partial: boolean }): string {
  const label = monthFormat.format(calendarDate(month.monthStart));
  return month.partial ? `${label} (to date)` : label;
}

/** "Due within 14 days", with the window the report carries (the page's dueWithinWindowLabel). */
function dueWithinWindowLabel(days: number): string {
  return `Due within ${countFormat.format(days)} ${days === 1 ? "day" : "days"}`;
}

/** Phase 20 (20-UI-SPEC §6.1): the value a request with no assessment type reads. */
const NOT_SET = "Not set";

/** Phase 21 (21-16): the decision review states as the page's review-state table reads them, in its order. */
const REVIEW_STATE_ROWS = [
  ["overdue", "Overdue"],
  ["dueSoon", "Due soon"],
  ["notConfirmed", "Not confirmed"],
  ["reviewerMissing", "Reviewer needed"],
] as const satisfies readonly (readonly [keyof RiskExposureFigures["acceptedReviews"]["accepted"], string])[];

/** The implementation statuses in the page's order, for the released and the under-assessment tables alike. */
const IMPLEMENTATION_STATUS_ROWS = [
  ["existing", "Existing"],
  ["planned", "Planned"],
  ["implemented", "Implemented"],
  ["retired", "Retired"],
  ["notProvided", "Not provided"],
] as const satisfies readonly (readonly [keyof ControlEffectivenessFigures["implementationStatus"], string])[];

/** The page's off-scale row (X-69): a position missing or off the scale, read the same on both axes. */
const NOT_ON_THE_SCALE = "Not on the scale";

/**
 * Phase 21 (21-16; D-19; 21-UI-SPEC pilot amendment item 5): the risk matrix in long form, one row per position, highest
 * likelihood first and each likelihood's consequences lowest first, each position `{label} ({score})` from the served
 * scale, then the off-scale row with each side's count. A matrix the report could not draw (above the cap) has no row.
 */
function riskMatrixRows(heatMap: RiskExposureFigures["heatMap"]): Row[] {
  if (!heatMap.available) return [];
  const cellCount = (cells: readonly { likelihood: string; consequence: string; count: number }[], likelihood: string, consequence: string) =>
    cells.find((cell) => cell.likelihood === likelihood && cell.consequence === consequence)?.count ?? 0;
  const likelihoods = [...heatMap.scale.likelihoods].sort((a, b) => b.score - a.score);
  const consequences = [...heatMap.scale.consequences].sort((a, b) => a.score - b.score);
  return [
    ...likelihoods.flatMap((likelihood) => consequences.map((consequence) => ({
      likelihood: `${likelihood.label} (${likelihood.score})`,
      consequence: `${consequence.label} (${consequence.score})`,
      inherent: cellCount(heatMap.inherent.cells, likelihood.label, consequence.label),
      residual: cellCount(heatMap.residual.cells, likelihood.label, consequence.label),
    }))),
    { likelihood: NOT_ON_THE_SCALE, consequence: NOT_ON_THE_SCALE, inherent: heatMap.inherent.offScale.total, residual: heatMap.residual.offScale.total },
  ];
}

function riskExposureRows(report: RiskExposureFigures): Record<string, Row[]> {
  const inherent = report.byInherentRating;
  const residual = report.byResidualRating;
  const accepted = report.acceptedByResidualRating;
  // The page's rating table shows Not rated only when either chart has an unrated Risk.
  const ratings = RATING_ROWS.filter(([key]) => key !== "notRated" || inherent.notRated > 0 || residual.notRated > 0);
  return {
    ratings: ratings.map(([key, label]) => ({ rating: label, inherent: inherent[key], residual: residual[key], accepted: accepted[key] })),
    "risk-matrix": riskMatrixRows(report.heatMap),
    "residual-by-treatment-status": RATING_ROWS.map(([key, label]) => {
      const counts = report.residualByTreatmentStatus[key];
      return { residualRating: label, ...Object.fromEntries(TREATMENT_STATUS_ROWS.map(([status]) => [status, counts[status]])), total: counts.total };
    }),
    // Phase 20 (20-11; D-22; 20-UI-SPEC §6.1): a request with no type reads Not set.
    "residual-rating-by-assessment-type": report.residualRatingByAssessmentType.rows.map((row) => ({
      assessmentType: row.assessmentType ?? NOT_SET, critical: row.critical, high: row.high, moderate: row.moderate, low: row.low, notRated: row.notRated, total: row.total,
    })),
    "exposed-systems": report.exposedSystems.rows.map((system) => ({ informationSystem: system.name, critical: system.critical, high: system.high, total: system.total })),
    // Phase 21 (21-16; D-19, D-20): the assets, the Risk Types and the review states, after the systems.
    "exposed-information-assets": report.exposedInformationAssets.rows.map((asset) => ({ informationAsset: asset.name, critical: asset.critical, high: asset.high, total: asset.total })),
    "risk-types": report.riskTypes.rows.map((row) => ({ riskType: row.name, critical: row.critical, high: row.high, all: row.all })),
    "accepted-risks-and-exceptions": REVIEW_STATE_ROWS.map(([key, label]) => ({
      reviewState: label, acceptedRisks: report.acceptedReviews.accepted[key], exceptions: report.acceptedReviews.exceptions[key],
    })),
    "under-assessment": RATING_ROWS.map(([key, label]) => ({ residualRating: label, risks: report.underAssessment.byResidualRating[key] })),
  };
}

function treatmentPerformanceRows(report: TreatmentPerformanceFigures): Record<string, Row[]> {
  return {
    "due-state": [
      { dueState: "Overdue", risks: report.dueState.overdue },
      { dueState: dueWithinWindowLabel(report.dueWindowDays), risks: report.dueState.dueWithinWindow },
      { dueState: "Due later", risks: report.dueState.later },
      { dueState: "No target date", risks: report.dueState.noTargetDate },
    ],
    "treatment-status": TREATMENT_STATUS_ROWS.map(([key, label]) => ({ treatmentStatus: label, risks: report.treatmentStatus[key] })),
    // Phase 21 (21-16; D-19, D-20): the owners as the page lists them, most overdue first.
    "due-by-treatment-owner": report.dueByTreatmentOwner.rows.map((row) => ({
      treatmentOwner: row.treatmentOwner.displayName, overdue: row.overdue, dueSoon: row.dueSoon, total: row.total,
    })),
  };
}

function assessmentThroughputRows(report: AssessmentThroughputFigures): Record<string, Row[]> {
  return {
    "released-per-month": report.released.months.map((month) => ({ month: monthLabel(month), released: month.count })),
    "released-by-assessment-type": report.releasedByAssessmentType.rows.map((row) => ({
      assessmentType: row.assessmentType ?? NOT_SET, releasedInPeriod: row.releasedInPeriod, medianDaysToRelease: row.medianDaysToRelease,
    })),
    "request-lifecycle": REQUEST_STATUS_ROWS.map(([status, key]) => ({ lifecycleState: exportLabel("requestStatus", status), assessmentRequests: report.requestsByStatus[key] })),
  };
}

function controlEffectivenessRows(report: ControlEffectivenessFigures): Record<string, Row[]> {
  const status = report.implementationStatus;
  const rating = report.effectivenessRating;
  return {
    "implementation-status": IMPLEMENTATION_STATUS_ROWS.map(([key, label]) => ({ implementationStatus: label, mitigationControls: status[key] })),
    "effectiveness-rating": [
      { effectivenessRating: "Effective", mitigationControls: rating.effective },
      { effectivenessRating: "Partially Effective", mitigationControls: rating.partiallyEffective },
      { effectivenessRating: "Ineffective", mitigationControls: rating.ineffective },
      { effectivenessRating: "Not Assessed", mitigationControls: rating.notAssessed },
      { effectivenessRating: "Not provided", mitigationControls: rating.notProvided },
    ],
    // Phase 21 (21-16; F-W22): the mitigation controls on open Risks under assessment, last.
    "under-assessment": IMPLEMENTATION_STATUS_ROWS.map(([key, label]) => ({ implementationStatus: label, mitigationControls: report.underAssessment.implementationStatus[key] })),
  };
}

/** Phase 21 (21-08; 21-UI-SPEC §4.2): the round measures in the page's words, in the report's order. */
const ROUND_MEASURE_LABELS: Readonly<Record<string, string>> = Object.freeze({
  "response-rounds": "Response rounds per assessment",
  "days-to-response": "Days to each response",
  "acceptance-rounds": "Acceptance rounds per release",
  "contest-points": "Contest points per acceptance round",
  "days-to-first-answer": "Days to a contest point’s first answer",
  "days-to-decision": "Days from a round opening to each decision",
});

/** The stages whose episodes belong to a risk assessment's round, so their slowest items name the assessment. */
const ROUND_STAGES: ReadonlySet<string> = new Set(["response", "rework", "acceptance"]);

/** The ageing table's band columns, keyed as the vocabulary's columns, in the bands' order. */
const AGEING_BAND_COLUMNS = Object.freeze({ "0-2": "days0To2", "3-5": "days3To5", "6-10": "days6To10", "over-10": "over10", "not-recorded": "notRecorded" } as const);

/** "Response round 2", "Acceptance round 1": a slowest episode's round, as the page's caption names it. */
function roundLabel(round: { kind: string; number: number } | null): string | null {
  if (round === null) return null;
  return `${round.kind === "acceptance" ? "Acceptance" : "Response"} round ${round.number}`;
}

/**
 * Phase 21 (21-08; D-19; 21-UI-SPEC §4.2): the cycle-times page's tables. Stages read the requestStage family's words.
 * Queue ageing exports the team's table, the page's default view, with a `Not recorded` row for the open requests whose
 * stage began before the stage history (21-06 executor decision 1): the served count (22-23; LW-06), the queue's
 * `ageBand=not-recorded` list, absent at 0.
 */
function cycleTimesRows(report: CycleTimesReportFigures): Record<string, Row[]> {
  const stage = (value: string) => exportLabel("requestStage", value);
  const team = report.queueAgeing.team;
  const notRecorded = team.notRecorded;
  const bandCells = (bands: Readonly<Record<string, number>>) => Object.fromEntries(AGEING_BANDS.map((band) => [AGEING_BAND_COLUMNS[band], bands[band] ?? 0]));
  return {
    "time-in-each-stage": report.stages.map((entry) => ({ stage: stage(entry.stage), medianDays: entry.medianDays, p90Days: entry.p90Days, episodes: entry.sampleSize })),
    "slowest-items": report.stages.flatMap((entry) => entry.slowest.map((row) => ({
      stage: stage(entry.stage),
      record: ROUND_STAGES.has(entry.stage) && row.assessmentNumber !== null ? row.assessmentNumber : row.requestNumber,
      title: row.title,
      round: roundLabel(row.round),
      days: row.durationDays,
      ended: row.leftAt,
    }))),
    rounds: report.rounds.map((round) => ({ measure: ROUND_MEASURE_LABELS[round.measure] ?? round.measure, median: round.median, p90: round.p90, sample: round.sampleSize })),
    "queue-ageing": [
      ...team.rows.map((row) => ({ stage: stage(row.stage), ...bandCells(row.bands), total: row.total })),
      ...(notRecorded > 0 ? [{ stage: exportLabel("ageBand", "not-recorded"), ...bandCells({ "not-recorded": notRecorded }), total: notRecorded }] : []),
    ],
  };
}

/**
 * Phase 21 (21-11; D-13, D-19; 21-UI-SPEC §2.1, §4.1): the trend's one table, the page's: months oldest first, the
 * partial month `{Month Year} (to date)`, the ratings in panel order with Not rated always a column, then the total. An
 * unavailable trend exports no row, never a partial figure.
 */
function riskTrendRows(report: RiskTrendReportFigures): Record<string, Row[]> {
  return {
    "residual-trend": report.months.map((month) => ({
      month: monthLabel(month),
      critical: month.counts.Critical,
      high: month.counts.High,
      moderate: month.counts.Moderate,
      low: month.counts.Low,
      notRated: month.counts.notRated,
      total: month.counts.total,
    })),
  };
}

/** Phase 21 (21-14; 21-UI-SPEC §4.3): a failure rate as the page shows it, `4.2%`, or `Not available` with no run. */
function rateText(rate: number | null): string {
  return rate === null ? "Not available" : `${rateFormat.format(rate)}%`;
}

/**
 * Phase 21 (21-14; 21-UI-SPEC §5.3): a run operation as the page names it, its stored key in sentence case
 * (`assessment-draft` reads `Assessment draft`), the web's aiRunOperationLabel.
 */
function aiRunOperationLabel(operation: string): string {
  return `${operation.charAt(0).toUpperCase()}${operation.slice(1).replace(/-/g, " ")}`;
}

/** A failed or interrupted run's outcome, `Failed` with `Completed on retry` beside it when its job later completed. */
function aiRunOutcomeText(row: AiRunRow): string {
  const outcome = exportLabel("aiRunOutcome", row.status);
  return row.recovery === null ? outcome : `${outcome} · ${exportLabel("aiRunOutcome", row.recovery)}`;
}

/** 12 §2.2's outcome text: `Failed: {safe message}`, or `Interrupted by a restart`. */
function aiRunFailureText(row: AiRunRow): string | null {
  if (row.status === "failed") return row.failureMessage ? `Failed: ${row.failureMessage}` : "Failed";
  if (row.status === "interrupted") return "Interrupted by a restart";
  return null;
}

/**
 * Phase 21 (21-14; D-19, D-21 to D-23; G-3; 21-UI-SPEC §4.3): the AI assistance page's four tables. The failed runs are the
 * newest five the page lists, from 21-06's allow-listed rows: no run's instruction, context summary, proposal or decisions
 * is a column or a cell (T-21-32). Proposal outcomes count runs (orchestrator amendment 1), in the page's order.
 */
function aiAssistanceRows(report: AiAssistanceReportFigures): Record<string, Row[]> {
  return {
    "failed-runs": report.failedLastSevenDays.newest.map((row) => ({
      started: row.startedAt,
      operation: aiRunOperationLabel(row.operation),
      record: `${row.target.number} · ${row.target.title}`,
      startedBy: row.startedBy?.displayName ?? null,
      attempt: row.attempt,
      outcome: aiRunOutcomeText(row),
      failure: aiRunFailureText(row),
    })),
    "runs-per-month": report.months.map((month) => ({
      month: monthLabel(month),
      runs: month.runs,
      failedOrInterrupted: month.failedOrInterrupted,
      failureRate: rateText(month.failureRate),
    })),
    "runs-by-operation-and-provider": report.byOperationAndProvider.map((group) => ({
      operation: aiRunOperationLabel(group.operation),
      provider: group.providerName,
      completed: group.completed,
      failed: group.failed,
      interrupted: group.interrupted,
      failureRate: rateText(group.failureRate),
    })),
    "proposal-outcomes": [
      { outcome: "Confirmed", runs: report.outcomes.confirmed },
      { outcome: "Edited", runs: report.outcomes.edited },
      { outcome: "Dismissed or rejected", runs: report.outcomes.dismissedOrRejected },
      { outcome: "Lapsed", runs: report.outcomes.lapsed },
      { outcome: "Still proposed", runs: report.outcomes.stillProposed },
    ],
  };
}

function rowsOf(report: ComputedReport): Record<string, Row[]> {
  switch (report.key) {
    case "risk-exposure":
      return riskExposureRows(report);
    case "treatment-performance":
      return treatmentPerformanceRows(report);
    case "assessment-throughput":
      return assessmentThroughputRows(report);
    case "control-effectiveness":
      return controlEffectivenessRows(report);
    case "cycle-times":
      return cycleTimesRows(report);
    case "risk-trend":
      return riskTrendRows(report);
    case "ai-assistance":
      return aiAssistanceRows(report);
    default: {
      const unreachable: never = report;
      throw new Error(`Unknown report: ${JSON.stringify(unreachable)}`);
    }
  }
}

/**
 * The report's tables in the vocabulary's (the page's) order, each with its vocabulary key, heading and columns. A CSV
 * of one table is named `{reportKey}-{table slug}` (19-UI-SPEC §3.2).
 */
export function reportExportTables(report: ComputedReport): ExportTable[] {
  const rows = rowsOf(report);
  return exportReport(report.key).tables.map((table) => {
    const tableRows = rows[table.key];
    if (!tableRows) throw new TypeError(`CSRM report ${report.key} has no rows for its table ${table.key}.`);
    return { key: table.key, heading: table.heading, slug: `${report.key}-${table.slug}`, columns: table.columns, rows: tableRows };
  });
}

/**
 * The About sheet's report rows (D-22): As at, the report's date as its page shows it, and, for every key whose
 * REPORT_PARAMETERS entry takes a period (Phase 21 F-B16), its Period: the throughput's released months, the risk
 * trend's and AI assistance's served months (Phase 21 21-11, 21-14; `{p} months` alone when the trend is not available), and for any other such
 * key the same months ending with the report's own month.
 */
export function reportExportAbout(report: ComputedReport): ExportAboutExtras {
  const asAt = asAtFormat.format(calendarDate(report.today));
  if (!REPORT_PARAMETERS[report.key].period || !("period" in report)) return { asAt };
  const months = report.key === "assessment-throughput" ? report.released.months
    : report.key === "risk-trend" || report.key === "ai-assistance" ? report.months
    : throughputMonths(report.today, report.period);
  const first = months.at(0);
  const last = months.at(-1);
  const range = first && last ? `, ${monthFormat.format(calendarDate(first.monthStart))} to ${monthFormat.format(calendarDate(last.monthStart))}` : "";
  return { asAt, period: `${report.period} months${range}` };
}

/** The report's file slug (`{reportKey}-report`), heading and log view (`report:{reportKey}`). */
export function reportExportView(reportKey: ReportKey): { viewKey: string; slug: string; heading: string } {
  const spec = exportReport(reportKey);
  return { viewKey: `report:${reportKey}`, slug: spec.slug, heading: spec.heading };
}
