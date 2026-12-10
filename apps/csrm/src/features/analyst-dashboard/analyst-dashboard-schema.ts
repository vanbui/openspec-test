import { z } from 'zod';

import type { components } from '../../lib/api/generated/schema';
import { ageingTableSchema, ratingCountsSchema } from '../reports/report-schema';
import { riskRegisterRatings, riskTreatmentDueStates, type RiskTreatmentDueState } from '../risks/risk-schema';

type Schemas = components['schemas'];

/** True only when two unions hold exactly the same members. */
type SameUnion<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

/*
 * The analyst dashboard summary (DASH-01, D-34). Strapi computes every figure,
 * every treatment due state and the activity feed; the client renders what it
 * is given and never re-derives a count, a state or an order. Each vocabulary
 * is checked against its published union in both directions, so a contract
 * change fails the typecheck until it is mirrored. The identifier bounds below
 * (documentIds, the risk number and the activity identifier: min(1) and
 * max(255)) mirror the minLength and maxLength the contract declares on
 * DashboardRiskRow and ActivityItem, so they narrow nothing. No schema below
 * narrows the contract with a minimum count, an exact length or a cross-field
 * refinement; the max(65_535) caps on the free-text risk statement, title and
 * actor display name are the one client narrowing, registered beside the
 * parser in analyst-dashboard-service.ts.
 */

/** The workflow events recent activity lists (UI-SPEC §2.5.1). */
export const activityKinds = [
  'request-submitted',
  'request-returned-to-draft',
  'questionnaire-generated',
  // 22-15 Task 3 (P22-E1 item 6, option (a)): a questionnaire started without AI, never called generated.
  'questionnaire-started',
  'questionnaire-released',
  'questionnaire-returned-to-draft',
  'assessment-draft-generated',
  'assessment-released',
] as const satisfies readonly Schemas['ActivityKind'][];
export type ActivityKind = (typeof activityKinds)[number];

/** The records an activity event can be about. */
export const activityRecordTypes = [
  'assessment-request',
  'questionnaire',
  'assessment',
] as const satisfies readonly Schemas['ActivityItem']['recordType'][];
export type ActivityRecordType = (typeof activityRecordTypes)[number];

/** The residual ratings the High and Critical widget lists, most severe first: a part of the register's ladder. */
export const highCriticalRatings = ['Critical', 'High'] as const satisfies readonly (typeof riskRegisterRatings)[number][];
export type HighCriticalRating = (typeof highCriticalRatings)[number];

const dashboardVocabulariesMatchTheContract = {
  activityKinds: true satisfies SameUnion<ActivityKind, Schemas['ActivityKind']>,
  activityRecordTypes: true satisfies SameUnion<ActivityRecordType, Schemas['ActivityItem']['recordType']>,
  highCriticalRatings: true satisfies SameUnion<HighCriticalRating, Schemas['DashboardRiskRow']['residualRating']>,
  treatmentDueStates: true satisfies SameUnion<RiskTreatmentDueState, Schemas['TreatmentDueState']>,
} as const;
void dashboardVocabulariesMatchTheContract;

const countSchema = z.number().int().nonnegative();
const documentIdSchema = z.string().min(1).max(255);

/** Phase 13 (D-15): the viewer's own queue counts, each the Assigned to me list's total. */
const dashboardReviewQueueMineSchema = z.object({
  requiresAttention: countSchema,
  awaitingRequestor: countSchema,
  generationInProgress: countSchema,
  withUnreadNotes: countSchema,
}).strict();

const dashboardReviewQueueSchema = z.object({
  requiresAttention: countSchema,
  awaitingRequestor: countSchema,
  generationInProgress: countSchema,
  questionnairesReadyForReview: countSchema,
  assessmentsDraft: countSchema,
  assessmentsInReview: countSchema,
  mine: dashboardReviewQueueMineSchema,
  /** Requires attention with nobody holding the request: Requests' `assignee=unassigned`. */
  unassigned: countSchema,
}).strict();

export const dashboardRiskRowSchema = z.object({
  documentId: documentIdSchema,
  riskNumber: z.string().min(1).max(255),
  riskStatement: z.string().max(65_535).nullable(),
  residualRating: z.enum(highCriticalRatings),
  targetDate: z.iso.date().nullable(),
  treatmentDueState: z.enum(riskTreatmentDueStates),
  /**
   * Phase 21 (21-15; the follow-up amendment's item 2, WA-07; G-16): the treatment's governing date, the resolve date where
   * recorded, else the target date. Published as optional, so an earlier server that omits it still parses.
   */
  governingDate: z.iso.date().nullable().optional(),
}).strict();

/**
 * One workflow event. A questionnaire may have no number, so `identifier` may
 * be null, and the title then carries the row. `actorDisplayName` is null when
 * the event names no one: a generated draft is advisory and never attributed.
 */
export const activityItemSchema = z.object({
  kind: z.enum(activityKinds),
  recordType: z.enum(activityRecordTypes),
  documentId: documentIdSchema,
  identifier: z.string().min(1).max(255).nullable(),
  title: z.string().max(65_535).nullable(),
  actorDisplayName: z.string().max(65_535).nullable(),
  occurredAt: z.iso.datetime({ offset: true }),
}).strict();

/**
 * Risk exposure in the Risk register's two stages (D-40 to D-42): released open Risks, the confirmed acceptances
 * among them (21-15; the follow-up amendment's item 1), and open Risks under assessment, each a closed rating count. The Phase 7 flat count of both
 * stages is refused, so it can never be read as released.
 */
export const dashboardRiskExposureSchema = z.object({
  released: ratingCountsSchema,
  releasedAccepted: ratingCountsSchema,
  underAssessment: ratingCountsSchema,
}).strict();

/**
 * Phase 21 (21-15; D-18, D-21; SC4): failed and interrupted AI runs started in today and the six days before, the AI
 * assistance report's own count. Strapi serves it only to a viewer who holds the AI run read, and null when its read
 * failed, so the summary takes it as optional and nullable.
 */
export const dashboardFailedAiRunsSchema = z.object({
  count: countSchema,
  windowStart: z.iso.datetime({ offset: true }),
}).strict();

/**
 * Phase 21 (21-15; D-12, D-18, D-26): queue ageing on Home, 21-06's figure whole: the history line's facts and the team's
 * and the viewer's open requests by stage and working days, each table in 21-08's ageing table form. Strapi serves null
 * when its read failed, so the summary takes it as required and nullable.
 */
export const dashboardQueueAgeingSchema = z.object({
  recordedFrom: z.iso.date().nullable(),
  predatingOpen: countSchema,
  team: ageingTableSchema,
  yours: ageingTableSchema,
}).strict();

/**
 * Phase 21 (21-15; D-18, D-20, D-26): released open acceptances by decision review state, each the Risk Register's count
 * for the list its row opens. Null when its read failed, so the summary takes it as required and nullable.
 */
export const dashboardReviewsDueSchema = z.object({
  overdue: countSchema,
  dueSoon: countSchema,
  notConfirmed: countSchema,
  reviewerMissing: countSchema,
}).strict();

const dashboardSummarySchema = z.object({
  today: z.iso.date(),
  dueSoonWindowDays: z.number().int().min(1),
  reviewQueue: dashboardReviewQueueSchema,
  riskExposure: dashboardRiskExposureSchema,
  highCriticalRisks: z.object({
    rows: z.array(dashboardRiskRowSchema).max(5),
    total: countSchema,
    truncated: z.boolean(),
  }).strict(),
  treatmentsDue: z.object({
    overdue: countSchema,
    dueSoon: countSchema,
    total: countSchema,
  }).strict(),
  recentActivity: z.object({
    rows: z.array(activityItemSchema).max(8),
    truncated: z.boolean(),
  }).strict(),
  // Phase 20 (20-11; D-22): released open Risks per request type, Project, BAU, Other, Not set (null).
  exposureByAssessmentType: z.array(z.object({
    assessmentType: z.enum(['Project', 'BAU', 'Other']).nullable(),
    critical: countSchema,
    high: countSchema,
    all: countSchema,
  }).strict()).max(4),
  failedAiRuns: dashboardFailedAiRunsSchema.nullable().optional(),
  queueAgeing: dashboardQueueAgeingSchema.nullable(),
  reviewsDue: dashboardReviewsDueSchema.nullable(),
}).strict();

export const dashboardSummaryResponseSchema = z.object({ data: dashboardSummarySchema }).strict();

export type DashboardSummary = z.infer<typeof dashboardSummarySchema>;
export type DashboardReviewQueue = z.infer<typeof dashboardReviewQueueSchema>;
export type DashboardRiskExposure = z.infer<typeof dashboardRiskExposureSchema>;
export type DashboardRiskRow = z.infer<typeof dashboardRiskRowSchema>;
export type DashboardFailedAiRuns = z.infer<typeof dashboardFailedAiRunsSchema>;
export type DashboardQueueAgeing = z.infer<typeof dashboardQueueAgeingSchema>;
export type DashboardReviewsDue = z.infer<typeof dashboardReviewsDueSchema>;
export type ActivityItem = z.infer<typeof activityItemSchema>;

export function parseDashboardSummaryPayload(payload: unknown): DashboardSummary {
  return dashboardSummaryResponseSchema.parse(payload).data;
}
