import { z } from 'zod';

import type { components } from '../../lib/api/generated/schema';
import { alertItemSchema } from '../alerts/alert-schema';
import { riskHeatMapSchema } from '../risks/risk-schema';
import { reportKeys, type ReportKey } from './report-copy';
import { ageBands, openRequestStages, requestStages } from './metrics-format';
import { REPORT_PARAMETERS, reportPeriods, type ReportPeriod } from './report-periods';

export { reportPeriods, type ReportPeriod };

type Schemas = components['schemas'];

/** True only when two unions hold exactly the same members. */
type SameUnion<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

/*
 * The analyst reports (D-13). Strapi computes every figure; the client renders
 * what it is given and never re-derives a count, a month or a median. Each
 * report is one closed branch of the published union discriminated by its key,
 * and each branch has its own strict parser, so a report can never be read as
 * another. The identifier bounds below (an exposed system's documentId and
 * name: min(1) and max(255)) mirror the minLength and maxLength the contract
 * declares on ExposedSystem, so they narrow nothing. No schema below narrows
 * the contract with a bound it does not declare, an exact length or a
 * cross-field refinement, except the free-text cap of the alert rows the
 * treatment report reuses, registered as a narrowing beside that parser in
 * report-service.ts.
 */

const reportVocabulariesMatchTheContract = {
  keys: true satisfies SameUnion<ReportKey, Schemas['ReportKey']>,
  periods: true satisfies SameUnion<ReportPeriod, Schemas['AssessmentThroughputReport']['period']>,
} as const;
void reportVocabulariesMatchTheContract;

const countSchema = z.number().int().nonnegative();
const dateSchema = z.iso.date();
const periodSchema = z.union([z.literal(6), z.literal(12)]);

export const reportDefinitionSchema = z.object({
  key: z.enum(reportKeys),
  title: z.string().min(1),
  description: z.string().min(1),
}).strict();

export const reportDefinitionListResponseSchema = z.object({
  data: z.array(reportDefinitionSchema).max(reportKeys.length),
}).strict();

/** The published RatingCounts: Risks by rating on the closed ladder, plus notRated and the total. */
export const ratingCountsSchema = z.object({
  Critical: countSchema,
  High: countSchema,
  Moderate: countSchema,
  Low: countSchema,
  notRated: countSchema,
  total: countSchema,
}).strict();

const treatmentStatusCountsSchema = z.object({
  notStarted: countSchema,
  inProgress: countSchema,
  overdue: countSchema,
  complete: countSchema,
  notProvided: countSchema,
  total: countSchema,
}).strict();

const controlStatusCountsSchema = z.object({
  existing: countSchema,
  planned: countSchema,
  implemented: countSchema,
  retired: countSchema,
  notProvided: countSchema,
  total: countSchema,
}).strict();

const effectivenessCountsSchema = z.object({
  effective: countSchema,
  partiallyEffective: countSchema,
  ineffective: countSchema,
  notAssessed: countSchema,
  notProvided: countSchema,
  total: countSchema,
}).strict();

const requestStatusCountsSchema = z.object({
  submitted: countSchema,
  questionnaireInProgress: countSchema,
  riskAssessmentDrafted: countSchema,
  underReview: countSchema,
  approved: countSchema,
  closed: countSchema,
  total: countSchema,
}).strict();

const exposedSystemSchema = z.object({
  documentId: z.string().min(1).max(255),
  name: z.string().min(1).max(255),
  critical: countSchema,
  high: countSchema,
  total: countSchema,
}).strict();

/** Phase 21 (21-16; D-20, D-26): released open acceptances in each decision review state. */
const reviewStateCountsSchema = z.object({
  overdue: countSchema,
  dueSoon: countSchema,
  notConfirmed: countSchema,
  reviewerMissing: countSchema,
}).strict();

/*
 * D-40 to D-42: every section of the risk-exposure report counts released open Risks; the accepted Risks
 * among them and the open Risks under assessment are their own required counts, so the under-assessment
 * figure is never read as, or added to, a released one.
 */
/** Phase 20 (20-11; D-22): the request's type, in the fixed row order Project, BAU, Other, Not set (null). */
const reportAssessmentTypeSchema = z.enum(['Project', 'BAU', 'Other']).nullable();

export const riskExposureReportSchema = z.object({
  key: z.literal('risk-exposure'),
  today: dateSchema,
  byResidualRating: ratingCountsSchema,
  byInherentRating: ratingCountsSchema,
  acceptedByResidualRating: ratingCountsSchema,
  residualByTreatmentStatus: z.object({
    Critical: treatmentStatusCountsSchema,
    High: treatmentStatusCountsSchema,
    Moderate: treatmentStatusCountsSchema,
    Low: treatmentStatusCountsSchema,
    notRated: treatmentStatusCountsSchema,
  }).strict(),
  exposedSystems: z.object({
    rows: z.array(exposedSystemSchema).max(10),
    total: countSchema,
    truncated: z.boolean(),
    risksWithoutSystem: countSchema,
  }).strict(),
  underAssessment: z.object({ byResidualRating: ratingCountsSchema }).strict(),
  residualRatingByAssessmentType: z.object({
    rows: z.array(z.object({
      assessmentType: reportAssessmentTypeSchema,
      critical: countSchema, high: countSchema, moderate: countSchema, low: countSchema, notRated: countSchema, total: countSchema,
    }).strict()).max(4),
    total: countSchema,
  }).strict(),
  // Phase 21 (21-16; D-15; F-B11): 21-12's heat map of the released open Risks in the report's scope, its one parser.
  heatMap: riskHeatMapSchema,
  // Phase 21 (21-16; D-20, D-26): the Information Assets in the systems' anatomy, the Risk Types and the review states.
  exposedInformationAssets: z.object({
    rows: z.array(exposedSystemSchema).max(10),
    total: countSchema,
    truncated: z.boolean(),
  }).strict(),
  riskTypes: z.object({
    rows: z.array(z.object({
      riskTypeDocumentId: z.string().min(1).max(255),
      name: z.string().min(1).max(255),
      critical: countSchema,
      high: countSchema,
      all: countSchema,
    }).strict()).max(10),
    total: countSchema,
  }).strict(),
  acceptedReviews: z.object({ accepted: reviewStateCountsSchema, exceptions: reviewStateCountsSchema }).strict(),
}).strict();

export const treatmentPerformanceReportSchema = z.object({
  key: z.literal('treatment-performance'),
  today: dateSchema,
  dueWindowDays: z.number().int().min(1),
  dueState: z.object({
    overdue: countSchema,
    dueWithinWindow: countSchema,
    later: countSchema,
    noTargetDate: countSchema,
    total: countSchema,
  }).strict(),
  treatmentStatus: treatmentStatusCountsSchema,
  mostOverdue: z.object({
    rows: z.array(alertItemSchema).max(5),
    total: countSchema,
    truncated: z.boolean(),
  }).strict(),
  // Phase 21 (21-16; D-20, D-26; G-16): released tracked treatments overdue and due soon by owner, the register's user.
  dueByTreatmentOwner: z.object({
    rows: z.array(z.object({
      treatmentOwner: z.object({ documentId: z.string(), displayName: z.string() }).strict(),
      overdue: countSchema,
      dueSoon: countSchema,
      total: countSchema,
    }).strict()).max(10),
    total: countSchema,
  }).strict(),
}).strict();

export const assessmentThroughputReportSchema = z.object({
  key: z.literal('assessment-throughput'),
  today: dateSchema,
  period: periodSchema,
  periodStart: dateSchema,
  released: z.object({
    months: z.array(z.object({ monthStart: dateSchema, count: countSchema, partial: z.boolean() }).strict()).max(12),
    total: countSchema,
  }).strict(),
  medianDaysToRelease: z.object({
    value: z.number().nonnegative().nullable(),
    sampleSize: countSchema,
    truncated: z.boolean(),
  }).strict(),
  requestsByStatus: requestStatusCountsSchema,
  releasedByAssessmentType: z.object({
    rows: z.array(z.object({
      assessmentType: reportAssessmentTypeSchema,
      releasedInPeriod: countSchema,
      medianDaysToRelease: z.number().nonnegative().nullable(),
    }).strict()).max(4),
  }).strict(),
  // Phase 21 (21-16; D-04, D-11; F-B17): the median's sample's 90th percentile, null under ten releases.
  p90DaysToRelease: z.object({ value: z.number().nonnegative().nullable(), submissionFallbackCount: countSchema }).strict(),
}).strict();

export const controlEffectivenessReportSchema = z.object({
  key: z.literal('control-effectiveness'),
  today: dateSchema,
  implementationStatus: controlStatusCountsSchema,
  effectivenessRating: effectivenessCountsSchema,
  // Phase 21 (21-16; F-W22): released open Risks above; the open Risks under assessment apart, by implementation status.
  underAssessment: z.object({ implementationStatus: controlStatusCountsSchema }).strict(),
}).strict();

/*
 * Phase 21 (21-08; D-03, D-08 to D-12, D-18): the cycle-times report, closed at every level, its stages, bands, measures
 * and units the server's closed lists. A statistic is days (or a count) to one decimal, or null where none is served.
 */
const statisticSchema = z.number().nonnegative().nullable();
/** Every stage with episodes: all but `released` (the server's EPISODE_STAGES), in process order. */
const episodeStages = ['intake', 'questionnaire', 'drafting', 'response', 'rework', 'acceptance', 'returned-to-draft'] as const satisfies readonly (typeof requestStages)[number][];

export const slowestItemSchema = z.object({
  requestDocumentId: z.string().min(1),
  requestNumber: z.string(),
  title: z.string(),
  assessmentDocumentId: z.string().nullable(),
  assessmentNumber: z.string().nullable(),
  round: z.object({ kind: z.enum(['response', 'acceptance']), number: z.number().int().min(1) }).strict().nullable(),
  durationDays: z.number().nonnegative(),
  leftAt: z.iso.datetime({ offset: true }),
}).strict();

export const stageTimesSchema = z.object({
  stage: z.enum(episodeStages),
  medianDays: statisticSchema,
  p90Days: statisticSchema,
  sampleSize: countSchema,
  truncated: z.boolean(),
  slowest: z.array(slowestItemSchema).max(5),
}).strict();

export const roundMeasureSchema = z.object({
  measure: z.enum(['response-rounds', 'days-to-response', 'acceptance-rounds', 'contest-points', 'days-to-first-answer', 'days-to-decision']),
  unit: z.enum(['days', 'count']),
  median: statisticSchema,
  p90: statisticSchema,
  sampleSize: countSchema,
  truncated: z.boolean(),
}).strict();

const ageingBandsSchema = z.object(Object.fromEntries(ageBands.map((band) => [band, countSchema])) as Record<(typeof ageBands)[number], typeof countSchema>).strict();

export const ageingTableSchema = z.object({
  rows: z.array(z.object({ stage: z.enum(openRequestStages), bands: ageingBandsSchema, total: countSchema }).strict()).max(6),
  total: countSchema,
  // 22-23 Task 4 (LW-06): the served Not recorded count, the queue's `ageBand=not-recorded` list.
  notRecorded: countSchema,
}).strict();

export const cycleTimesReportSchema = z.object({
  key: z.literal('cycle-times'),
  today: dateSchema,
  period: periodSchema,
  scope: z.object({
    assessmentType: z.enum(['Project', 'BAU', 'Other', 'none']).nullable(),
    division: z.string().min(1).max(200).nullable(),
    businessUnit: z.string().min(1).max(200).nullable(),
  }).strict(),
  history: z.object({ recordedFrom: dateSchema.nullable(), predatingOpen: countSchema }).strict(),
  timeToRelease: z.object({
    medianDays: statisticSchema,
    p90Days: statisticSchema,
    sampleSize: countSchema,
    truncated: z.boolean(),
    submissionFallbackCount: countSchema,
  }).strict(),
  stages: z.array(stageTimesSchema).max(7),
  rounds: z.array(roundMeasureSchema).max(6),
  acceptanceRoundOutcomes: z.object({ any: countSchema, recalled: countSchema, returned: countSchema }).strict(),
  queueAgeing: z.object({ team: ageingTableSchema, yours: ageingTableSchema }).strict(),
}).strict();

/*
 * Phase 21 (21-11; D-03, D-13, D-14): open released Risks by residual rating at each month end, oldest first, the current
 * month to date last; months empty when the trend is not available (never a partial total). Closed, and echoing no scope.
 */
export const riskTrendReportSchema = z.object({
  key: z.literal('risk-trend'),
  today: dateSchema,
  period: periodSchema,
  available: z.boolean(),
  months: z.array(z.object({ monthStart: dateSchema, partial: z.boolean(), counts: ratingCountsSchema }).strict()).max(12),
}).strict();

/*
 * Phase 21 (21-14; D-03, D-21 to D-23; G-3): failed AI runs and AI assistance health, closed at every level, so a row
 * carrying a run's instruction, context summary, proposal or decisions is a contract mismatch, never rendered.
 */
/** Phase 12's run operations (the contract's AiRunRow operation), in the server's order. */
export const aiRunOperations = ['questionnaire-generation', 'assessment-draft', 'questionnaire-proposals', 'question-rewrite', 'risk-suggestions', 'risk-rewrite', 'residual-reassessment'] as const;
export type AiRunOperation = (typeof aiRunOperations)[number];
const rateSchema = z.number().nonnegative().nullable();

export const aiRunRowSchema = z.object({
  runDocumentId: z.string().min(1),
  operation: z.enum(aiRunOperations),
  providerName: z.string(),
  startedAt: z.iso.datetime({ offset: true }).nullable(),
  completedAt: z.iso.datetime({ offset: true }).nullable(),
  attempt: z.number().int().nonnegative().nullable(),
  status: z.enum(['running', 'completed', 'failed', 'interrupted']),
  recovery: z.literal('completed-on-retry').nullable(),
  failureCode: z.string().nullable(),
  failureMessage: z.string().nullable(),
  target: z.object({
    kind: z.enum(['request', 'questionnaire', 'assessment', 'risk']),
    documentId: z.string().min(1),
    number: z.string(),
    title: z.string(),
  }).strict(),
  startedBy: z.object({ documentId: z.string().min(1), displayName: z.string() }).strict().nullable(),
}).strict();

export const aiAssistanceReportSchema = z.object({
  key: z.literal('ai-assistance'),
  today: dateSchema,
  period: periodSchema,
  failedLastSevenDays: z.object({
    count: countSchema,
    windowStart: z.iso.datetime({ offset: true }),
    newest: z.array(aiRunRowSchema).max(5),
  }).strict(),
  runsInPeriod: countSchema,
  failedOrInterruptedInPeriod: countSchema,
  failureRate: rateSchema,
  truncated: z.boolean(),
  months: z.array(z.object({
    monthStart: dateSchema,
    partial: z.boolean(),
    runs: countSchema,
    failedOrInterrupted: countSchema,
    failureRate: rateSchema,
  }).strict()).max(12),
  byOperationAndProvider: z.array(z.object({
    operation: z.enum(aiRunOperations),
    providerName: z.string(),
    runs: countSchema,
    completed: countSchema,
    failed: countSchema,
    interrupted: countSchema,
    failureRate: rateSchema,
  }).strict()),
  outcomes: z.object({
    confirmed: countSchema,
    edited: countSchema,
    dismissedOrRejected: countSchema,
    lapsed: countSchema,
    stillProposed: countSchema,
  }).strict(),
  editShare: z.object({ share: rateSchema, sampleSize: countSchema, truncated: z.boolean() }).strict(),
}).strict();

/** Any report, discriminated by its key. */
export const reportSchema = z.discriminatedUnion('key', [
  riskExposureReportSchema,
  treatmentPerformanceReportSchema,
  assessmentThroughputReportSchema,
  controlEffectivenessReportSchema,
  cycleTimesReportSchema,
  riskTrendReportSchema,
  aiAssistanceReportSchema,
]);

/** One closed response parser per report key: the response for one key never parses as another report. */
export const reportResponseSchemas = {
  'risk-exposure': z.object({ data: riskExposureReportSchema }).strict(),
  'treatment-performance': z.object({ data: treatmentPerformanceReportSchema }).strict(),
  'assessment-throughput': z.object({ data: assessmentThroughputReportSchema }).strict(),
  'control-effectiveness': z.object({ data: controlEffectivenessReportSchema }).strict(),
  'cycle-times': z.object({ data: cycleTimesReportSchema }).strict(),
  'risk-trend': z.object({ data: riskTrendReportSchema }).strict(),
  'ai-assistance': z.object({ data: aiAssistanceReportSchema }).strict(),
} as const satisfies Record<ReportKey, z.ZodType>;

export type ReportDefinition = z.infer<typeof reportDefinitionSchema>;
export type RiskExposureReport = z.infer<typeof riskExposureReportSchema>;
export type TreatmentPerformanceReport = z.infer<typeof treatmentPerformanceReportSchema>;
export type AssessmentThroughputReport = z.infer<typeof assessmentThroughputReportSchema>;
export type ControlEffectivenessReport = z.infer<typeof controlEffectivenessReportSchema>;
export type CycleTimesReport = z.infer<typeof cycleTimesReportSchema>;
export type StageTimes = CycleTimesReport['stages'][number];
export type SlowestItem = StageTimes['slowest'][number];
export type RoundMeasure = CycleTimesReport['rounds'][number];
export type AgeingTable = CycleTimesReport['queueAgeing']['team'];
export type RiskTrendReport = z.infer<typeof riskTrendReportSchema>;
export type RiskTrendMonth = RiskTrendReport['months'][number];
export type AiAssistanceReport = z.infer<typeof aiAssistanceReportSchema>;
export type AiRunRow = z.infer<typeof aiRunRowSchema>;
export type Report = z.infer<typeof reportSchema>;
export type ReportFor<K extends ReportKey> = Extract<Report, { key: K }>;

export function parseReportDefinitionListPayload(payload: unknown): ReportDefinition[] {
  return reportDefinitionListResponseSchema.parse(payload).data;
}

/** Parses the response for `key` with that key's own branch parser. */
export function parseReportPayload<K extends ReportKey>(key: K, payload: unknown): ReportFor<K> {
  return reportResponseSchemas[key].parse(payload).data as ReportFor<K>;
}

/*
 * One report read, validated before any request: a report names a period and the request scope (Phase 20 D-22) only
 * where its REPORT_PARAMETERS entry takes them (Phase 21 F-B16), so Strapi's own table refuses nothing it is sent.
 */
const scopeFilterShape = {
  assessmentType: z.enum(['Project', 'BAU', 'Other', 'none']).optional(),
  division: z.string().trim().min(1).max(200).optional(),
  businessUnit: z.string().trim().min(1).max(200).optional(),
};
const periodShape = { period: periodSchema.optional() };
const reportRequestBranches = reportKeys.map((key) => z.object({
  key: z.literal(key),
  ...(REPORT_PARAMETERS[key].period ? periodShape : {}),
  ...(REPORT_PARAMETERS[key].scope ? scopeFilterShape : {}),
}).strict());
export const reportRequestSchema = z.union(reportRequestBranches);
export type ReportRequest = { key: ReportKey; period?: ReportPeriod; assessmentType?: 'Project' | 'BAU' | 'Other' | 'none'; division?: string; businessUnit?: string };

const firstValue = (value: unknown): unknown => Array.isArray(value) ? value[0] : value;

/**
 * The throughput report's URL value (`?period=`). Exactly 12 reads as twelve
 * months; anything else, or nothing, reads as the default of six (UI-D8).
 */
export const reportPeriodSchema = z.preprocess((value) => {
  const period = firstValue(value);
  return period === '12' || period === 12 ? 12 : 6;
}, periodSchema);

/*
 * Phase 21 (21-09; D-02, D-03 items 2 and 7, D-10, D-12, D-26; F-I7): the records behind a report figure. The response
 * is closed at every level and discriminated on its kind, with the contract's own bounds; the request is the closed
 * query Strapi's parser takes, so the page never sends what Strapi would refuse.
 */

/** The report keys with a drill-down (Strapi's RECORDS_REPORT_KEYS). */
export const recordsReportKeys = ['cycle-times', 'risk-trend', 'ai-assistance'] as const satisfies readonly ReportKey[];
export type RecordsReportKey = (typeof recordsReportKeys)[number];
/** The round measures, in the report's order (Strapi's ROUND_MEASURES). */
export const roundMeasures = ['response-rounds', 'days-to-response', 'acceptance-rounds', 'contest-points', 'days-to-first-answer', 'days-to-decision'] as const;
export const roundOutcomes = ['any', 'recalled', 'returned'] as const;
export const reportRecordsPageSizes = [5, 10, 25, 50] as const;
/** Phase 21 (21-11; D-14): a trend point's ratings, in the drill-down's words (`not-rated` is the register's `none`). */
export const trendPointRatings = ['Critical', 'High', 'Moderate', 'Low', 'not-rated'] as const;
export type TrendPointRating = (typeof trendPointRatings)[number];
/** A trend point: a calendar month written YYYY-MM (Strapi decides whether it is a complete month of the period). */
const trendPointSchema = z.string().regex(/^[0-9]{4}-(0[1-9]|1[0-2])$/);
/**
 * Phase 21 (21-14; D-22): the AI runs' outcome filter: a run status (failed or interrupted by default; any for every
 * run), or a completed run's proposal outcome (record 2).
 */
export const aiRunStatusOutcomes = ['failed-or-interrupted', 'failed', 'interrupted', 'completed', 'any'] as const;
export const aiRunProposalOutcomes = ['confirmed', 'edited', 'dismissed-or-rejected', 'lapsed', 'still-proposed'] as const;
export const aiRunRecordOutcomes = [...aiRunStatusOutcomes, ...aiRunProposalOutcomes] as const;
export type AiRunRecordOutcome = (typeof aiRunRecordOutcomes)[number];
/** The runs' window: 7d (the default), the period, or one YYYY-MM month (Strapi decides whether it is in the period). */
const aiRunWindowSchema = z.string().regex(/^(7d|period|[0-9]{4}-(0[1-9]|1[0-2]))$/);
// Phase 21 code review MD-03: any stored provider name, exactly, 1 to 200 characters (the label is free text).
const aiRunProviderSchema = z.string().min(1).max(200);

const recordRoundSchema = z.object({ kind: z.enum(['response', 'acceptance']), number: z.number().int().min(1) }).strict().nullable();
const instantSchema = z.iso.datetime({ offset: true });

export const stageEpisodeRecordSchema = z.object({
  requestDocumentId: z.string().min(1),
  requestNumber: z.string(),
  title: z.string(),
  assessmentDocumentId: z.string().nullable(),
  assessmentNumber: z.string().nullable(),
  round: recordRoundSchema,
  enteredAt: instantSchema,
  leftAt: instantSchema,
  durationDays: z.number().nonnegative(),
}).strict();

export const roundMeasureRecordSchema = z.object({
  assessmentDocumentId: z.string().min(1),
  assessmentNumber: z.string(),
  requestDocumentId: z.string().min(1),
  requestNumber: z.string(),
  title: z.string(),
  round: recordRoundSchema,
  value: statisticSchema,
  unit: z.enum(['days', 'count']),
  at: instantSchema.nullable(),
}).strict();

const stageEpisodeRecordsSchema = z.object({
  kind: z.literal('stage-episodes'),
  figure: z.object({
    stage: z.enum(episodeStages),
    medianDays: statisticSchema,
    p90Days: statisticSchema,
    sampleSize: countSchema,
    truncated: z.boolean(),
  }).strict(),
  rows: z.array(stageEpisodeRecordSchema).max(50),
}).strict();

const roundMeasureRecordsSchema = z.object({
  kind: z.literal('round-measure'),
  figure: z.object({
    measure: z.enum(roundMeasures),
    roundOutcome: z.enum(roundOutcomes).nullable(),
    unit: z.enum(['days', 'count']),
    median: statisticSchema,
    p90: statisticSchema,
    sampleSize: countSchema,
    truncated: z.boolean(),
  }).strict(),
  rows: z.array(roundMeasureRecordSchema).max(50),
}).strict();

export const trendPointRecordSchema = z.object({
  riskDocumentId: z.string().min(1),
  riskNumber: z.string(),
  riskStatement: z.string(),
  assessmentDocumentId: z.string().min(1),
  assessmentNumber: z.string(),
  ratingThen: z.enum(trendPointRatings),
  ratingNow: z.enum(trendPointRatings),
  ratingNowState: z.enum(['open', 'closed', 'withdrawn']),
  released: instantSchema,
}).strict();

const trendPointRecordsSchema = z.object({
  kind: z.literal('trend-point'),
  figure: z.object({
    monthStart: dateSchema,
    rating: z.enum(trendPointRatings),
    available: z.boolean(),
    count: countSchema.nullable(),
  }).strict(),
  rows: z.array(trendPointRecordSchema).max(50),
}).strict();

const aiRunRecordsSchema = z.object({
  kind: z.literal('ai-runs'),
  figure: z.object({
    outcome: z.enum(aiRunRecordOutcomes),
    window: aiRunWindowSchema,
    count: countSchema,
    truncated: z.boolean(),
  }).strict(),
  rows: z.array(aiRunRowSchema).max(50),
}).strict();

export const reportRecordsResponseSchema = z.object({
  data: z.discriminatedUnion('kind', [stageEpisodeRecordsSchema, roundMeasureRecordsSchema, trendPointRecordsSchema, aiRunRecordsSchema]),
  meta: z.object({
    pagination: z.object({
      page: z.number().int().min(1),
      pageSize: z.union(reportRecordsPageSizes.map((size) => z.literal(size))),
      pageCount: countSchema,
      total: countSchema,
    }).strict(),
    scope: z.object({
      asAt: dateSchema,
      period: periodSchema,
      scope: z.object({
        assessmentType: z.enum(['Project', 'BAU', 'Other', 'none']).nullable(),
        division: z.string().min(1).max(200).nullable(),
        businessUnit: z.string().min(1).max(200).nullable(),
      }).strict(),
    }).strict(),
  }).strict(),
}).strict();

export type ReportRecords = z.infer<typeof reportRecordsResponseSchema>;
export type StageEpisodeRecord = z.infer<typeof stageEpisodeRecordSchema>;
export type RoundMeasureRecord = z.infer<typeof roundMeasureRecordSchema>;
export type TrendPointRecord = z.infer<typeof trendPointRecordSchema>;
export type AiRunRecords = z.infer<typeof aiRunRecordsSchema>;

/**
 * One drill-down query, validated before any request: for cycle-times exactly one of a stage (every stage but released)
 * or a round measure, the acceptance outcome only with measure=acceptance-rounds; for risk-trend a point (YYYY-MM) and a
 * rating together (21-11); the period and the scope as the report takes them; a page from 1 and one of the served page
 * sizes.
 */
export const reportRecordsRequestSchema = z.object({
  key: z.enum(recordsReportKeys),
  stage: z.enum(episodeStages).optional(),
  measure: z.enum(roundMeasures).optional(),
  roundOutcome: z.enum(roundOutcomes).optional(),
  point: trendPointSchema.optional(),
  rating: z.enum(trendPointRatings).optional(),
  outcome: z.enum(aiRunRecordOutcomes).optional(),
  operation: z.enum(aiRunOperations).optional(),
  provider: aiRunProviderSchema.optional(),
  window: aiRunWindowSchema.optional(),
  ...periodShape,
  ...scopeFilterShape,
  page: z.number().int().min(1).max(1_000_000).optional(),
  pageSize: z.union(reportRecordsPageSizes.map((size) => z.literal(size))).optional(),
}).strict().superRefine((request, context) => {
  const aiFilters = request.outcome !== undefined || request.operation !== undefined || request.provider !== undefined || request.window !== undefined;
  if (request.key === 'ai-assistance') {
    // Phase 21 (21-14; D-22): the AI runs take their own four filters and the period, and no scope or other selector.
    if (request.stage !== undefined || request.measure !== undefined || request.roundOutcome !== undefined || request.point !== undefined || request.rating !== undefined) {
      context.addIssue({ code: 'custom', message: 'The AI runs take no stage, measure, point or rating.', path: ['stage'] });
    }
    if (request.assessmentType !== undefined || request.division !== undefined || request.businessUnit !== undefined) {
      context.addIssue({ code: 'custom', message: 'The AI runs take no report scope.', path: ['assessmentType'] });
    }
    return;
  }
  if (aiFilters) {
    context.addIssue({ code: 'custom', message: 'Only the AI runs take an outcome, operation, provider or window.', path: ['outcome'] });
  }
  if (request.key === 'risk-trend') {
    // Phase 21 (21-11; D-14): a trend point takes both a point and a rating, and no cycle-times selector.
    if (request.point === undefined || request.rating === undefined) {
      context.addIssue({ code: 'custom', message: 'A trend point needs both a point and a rating.', path: ['point'] });
    }
    if (request.stage !== undefined || request.measure !== undefined || request.roundOutcome !== undefined) {
      context.addIssue({ code: 'custom', message: 'A trend point takes no stage or measure.', path: ['stage'] });
    }
    return;
  }
  if (request.point !== undefined || request.rating !== undefined) {
    context.addIssue({ code: 'custom', message: 'Only the risk trend takes a point and a rating.', path: ['point'] });
  }
  if ((request.stage === undefined) === (request.measure === undefined)) {
    context.addIssue({ code: 'custom', message: 'Exactly one of stage or measure is required.', path: ['stage'] });
  }
  if (request.roundOutcome !== undefined && request.measure !== 'acceptance-rounds') {
    context.addIssue({ code: 'custom', message: 'roundOutcome applies to the acceptance rounds only.', path: ['roundOutcome'] });
  }
});
export type ReportRecordsRequest = z.infer<typeof reportRecordsRequestSchema>;
export type ReportRecordsQuery = Omit<ReportRecordsRequest, 'key'>;

export function parseReportRecordsPayload(payload: unknown): ReportRecords {
  return reportRecordsResponseSchema.parse(payload);
}
