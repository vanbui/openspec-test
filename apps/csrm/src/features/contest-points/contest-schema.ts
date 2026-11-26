import { z } from 'zod';

import { snapshotComparisonSchema } from '@/features/acceptance/decision-schema';

import { CONTEST_ACT_REASONS } from './contest-act-reasons';

/*
 * Phase 17.2 (17.2-10; D-02, D-04 to D-10, D-14, D-16; F-W6): the closed parsers of the contest point operations,
 * exactly the contract's ContestPointDetail, ContestPointSummary, ContestEntryView and their responses, no stricter, so
 * the parity inventory's boundary values pass. Every enum is closed (status, entry kind, outcome, target kind, parts).
 * The comparison reads through decision-schema.ts's one SnapshotComparison parser and a send back's round through
 * review-schema.ts's one AcceptanceRound parser, so no second parser of either exists. Server code only: the typed
 * service loads it, so no client module reaches zod through it (zod-client-boundary.test.ts).
 */

const timestampSchema = z.iso.datetime({ offset: true });
const pointNumberSchema = z.number().int().min(1);
const countSchema = z.number().int().min(0);

/** The parts a person acts in on a contest point, each once (ContestPointSummary.raiserParts, ContestEntryView.authorParts). */
export const contestPartSchema = z.enum(['requestor', 'risk-owner', 'executive-approver', 'security-analyst']);
const contestPartsSchema = z.array(contestPartSchema).max(4).refine((parts) => new Set(parts).size === parts.length, 'Parts repeat.');

export const contestTargetKindSchema = z.enum(['assessment-field', 'risk', 'risk-field', 'control-implementation']);
export const contestPointStatusSchema = z.enum(['open', 'answered', 'resolved', 'withdrawn']);
export const contestOutcomeSchema = z.enum(['changed', 'kept']);

/** The closed reasons a viewer's contest act is refused with (ContestViewerActs, ViewerContestActs), from the one list. */
export const contestActReasonSchema = z.enum(CONTEST_ACT_REASONS);

/** ContestTargetView: the target as its snapshot names it, which keeps every id after the target leaves the assessment. */
export const contestTargetViewSchema = z.object({
  kind: contestTargetKindSchema,
  field: z.string().max(64).nullable(),
  key: z.string().nullable(),
  label: z.string().nullable(),
  riskId: z.string().nullable(),
  riskNumber: z.string().nullable(),
  controlImplementationId: z.string().nullable(),
  controlName: z.string().nullable(),
}).strict();

const latestAnswerSchema = z.object({ outcome: contestOutcomeSchema, byName: z.string().nullable(), at: timestampSchema }).strict();

/** ContestPointSummary's keys, which ContestPointDetail repeats before its own. */
const contestPointSummaryShape = {
  number: pointNumberSchema,
  status: contestPointStatusSchema,
  target: contestTargetViewSchema,
  leftAssessment: z.boolean(),
  reason: z.string().min(1).max(2_000),
  raisedBy: z.object({ name: z.string().nullable() }).strict(),
  raiserParts: contestPartsSchema,
  roundNumber: pointNumberSchema.nullable(),
  raisedAt: timestampSchema,
  latestAnswer: latestAnswerSchema.nullable(),
  replyCount: z.number().int().min(0).max(100),
  followsUpNumber: pointNumberSchema.nullable(),
};

/** ContestPointSummary (D-05, D-16): one point as listed. */
export const contestPointSummarySchema = z.object(contestPointSummaryShape).strict();

/** ContestEntryView (D-05): one append-only entry of a point's thread. */
export const contestEntrySchema = z.object({
  sequence: pointNumberSchema,
  kind: z.enum(['reply', 'answer', 'resolved', 'withdrawn', 'undo']),
  authorName: z.string().nullable(),
  authorParts: contestPartsSchema,
  body: z.string().max(5_000).nullable(),
  answerOutcome: contestOutcomeSchema.nullable(),
  viaUndo: z.boolean(),
  postedAt: timestampSchema,
  replacedAt: timestampSchema.nullable(),
}).strict();

/* A value as the participant read it (ContestSnapshotView): text, a date, a rating or a person or record with its label. */
const snapshotValueSchema = z.union([
  z.string(), z.number(), z.boolean(), z.null(),
  z.object({ documentId: z.string().min(1), label: z.string().nullable() }).strict(),
]);
const snapshotFieldSchema = z.object({ key: z.string().min(1).max(64), value: snapshotValueSchema }).strict();

/** ContestSnapshotView (D-04, D-14): the target as the raiser read it when raising. */
export const contestSnapshotSchema = z.object({
  fields: z.array(snapshotFieldSchema).max(64),
  controlImplementations: z.array(z.object({
    id: z.string().min(1),
    controlNumber: z.string().nullable(),
    controlName: z.string().nullable(),
    fields: z.array(snapshotFieldSchema).max(16),
  }).strict()).max(1_000),
}).strict();

/** The one SnapshotComparison parser, decision-schema.ts's, which the decision void's comparison also reads. */
export { snapshotComparisonSchema };

const actSchema = z.object({ allowed: z.boolean(), reason: contestActReasonSchema.optional() }).strict();

/** ContestViewerActs (D-16): the acts the viewer may take on the point now, each from the decision its write uses. */
export const contestViewerActsSchema = z.object({
  reply: actSchema,
  answer: z.object({
    allowed: z.boolean(),
    reason: contestActReasonSchema.optional(),
    outcomes: z.array(contestOutcomeSchema).max(2).refine((outcomes) => new Set(outcomes).size === outcomes.length, 'Outcomes repeat.'),
  }).strict(),
  resolve: actSchema,
  withdraw: actSchema,
  undo: z.object({ allowed: z.boolean(), reason: contestActReasonSchema.optional(), until: timestampSchema.optional() }).strict(),
}).strict();

/** ContestPointDetail (D-05, D-14, D-16): one point with its snapshot, comparison, a page of its thread and the viewer's acts. */
export const contestPointDetailSchema = z.object({
  ...contestPointSummaryShape,
  snapshot: contestSnapshotSchema.nullable(),
  comparison: snapshotComparisonSchema.nullable(),
  thread: z.object({ entries: z.array(contestEntrySchema).max(50), earlierCount: countSchema }).strict(),
  viewerActs: contestViewerActsSchema,
}).strict();

export const contestPointResponseSchema = z.object({ data: contestPointDetailSchema }).strict();

export type ContestPart = z.infer<typeof contestPartSchema>;
export type ContestPointStatus = z.infer<typeof contestPointStatusSchema>;
export type ContestOutcome = z.infer<typeof contestOutcomeSchema>;
export type ContestActReason = z.infer<typeof contestActReasonSchema>;
export type ContestTargetView = z.infer<typeof contestTargetViewSchema>;
export type ContestPointSummary = z.infer<typeof contestPointSummarySchema>;
export type ContestEntry = z.infer<typeof contestEntrySchema>;
export type ContestSnapshot = z.infer<typeof contestSnapshotSchema>;
export type ContestViewerActs = z.infer<typeof contestViewerActsSchema>;
export type ContestPointDetail = z.infer<typeof contestPointDetailSchema>;

/*
 * The raise's body, checked again here before it is sent (RaiseContestPointRequest): the round the raiser saw, a target
 * in the contract's vocabulary, a reason of 1 to 2,000 characters after trimming, and an optional follow-up. Strapi
 * re-validates every key and decides whether the target is the raiser's to contest.
 */
const idSchema = z.string().trim().min(1).max(255);
export const contestTargetFieldSchema = z.enum([
  'summary', 'overallRating', 'overallControlEffectiveness', 'recommendationsSummary', 'nextReviewDate', 'issueStatement', 'riskStatement',
  'riskCause', 'potentialImpact', 'informationSystemImpacted', 'informationAssetImpacted', 'inherentRating', 'residualRating', 'riskOwner',
  'executiveApprover', 'treatmentAction', 'treatmentPlan', 'treatmentOwner', 'treatmentResolveDate', 'targetDate',
]);
export const contestTargetInputSchema = z.object({
  kind: contestTargetKindSchema,
  field: contestTargetFieldSchema.nullable().optional(),
  riskId: idSchema.nullable().optional(),
  controlImplementationId: idSchema.nullable().optional(),
}).strict();
export const raiseContestPointBodySchema = z.object({
  roundNumber: z.number().int().min(1).max(20),
  target: contestTargetInputSchema,
  reason: z.string().trim().min(1).max(2_000),
  followsUpPointNumber: pointNumberSchema.nullable().optional(),
}).strict();

export type ContestTargetInput = z.infer<typeof contestTargetInputSchema>;
export type RaiseContestPointBody = z.input<typeof raiseContestPointBodySchema>;

/** ContestPointListResponse (D-05, D-16): a page of the points, with the counts by status over every filter but status. */
export const contestPointListResponseSchema = z.object({
  data: z.array(contestPointSummarySchema).max(100),
  meta: z.object({
    pagination: z.object({ page: z.number().int().min(1), pageSize: z.number().int().min(1).max(100), pageCount: countSchema, total: countSchema }).strict(),
    counts: z.object({ open: countSchema, answered: countSchema, closed: countSchema }).strict(),
  }).strict(),
}).strict();

/** ContestEntryResponse (D-07, D-08): the reply or answer appended. */
export const contestEntryResponseSchema = z.object({ data: contestEntrySchema }).strict();

export type ContestPointList = {
  points: ContestPointSummary[];
  pagination: z.infer<typeof contestPointListResponseSchema>['meta']['pagination'];
  counts: z.infer<typeof contestPointListResponseSchema>['meta']['counts'];
};

/*
 * The other acts' inputs, checked again before they are sent: the panel filter as the list's query, a thread page, and
 * each body as the contract publishes it (ContestReplyRequest, ContestAnswerRequest, ContestClosingActRequest,
 * ContestUndoRequest, ReturnAcceptanceRoundRequest). Strapi re-validates every key.
 */
export const contestPointNumberSchema = pointNumberSchema;
const sequenceSchema = z.number().int().min(0);
export const contestListQuerySchema = z.object({
  points: z.enum(['open', 'answered', 'closed', 'all']).optional(),
  round: z.number().int().min(1).max(20).optional(),
  riskId: idSchema.optional(),
  target: z.string().trim().min(1).max(600).optional(),
  mine: z.boolean().optional(),
  page: z.number().int().min(1).optional(),
  pageSize: z.number().int().min(1).max(100).optional(),
}).strict();
export const contestPointQuerySchema = z.object({
  entriesBefore: z.number().int().min(1).optional(),
  entriesPageSize: z.number().int().min(1).max(50).optional(),
}).strict();
export const contestReplyBodySchema = z.object({ body: z.string().trim().min(1).max(5_000), expectedSequence: sequenceSchema }).strict();
export const contestAnswerBodySchema = z.object({ outcome: contestOutcomeSchema, body: z.string().trim().min(1).max(2_000), expectedSequence: sequenceSchema }).strict();
export const contestResolveBodySchema = z.object({ expectedSequence: sequenceSchema }).strict();
export const contestWithdrawBodySchema = z.object({ expectedSequence: sequenceSchema, viaUndo: z.boolean().optional() }).strict();
/* ContestUndoRequest.expectedSequence is minimum 1: the undone resolution or withdrawal, never the raise at 0 (WD-04). */
export const contestUndoBodySchema = z.object({ expectedSequence: z.number().int().min(1) }).strict();
export const returnAcceptanceRoundBodySchema = z.object({ message: z.string().trim().max(2_000).nullable().optional() }).strict();

export type ContestListQuery = z.input<typeof contestListQuerySchema>;
export type ContestPointQuery = z.input<typeof contestPointQuerySchema>;
export type ContestReplyBody = z.input<typeof contestReplyBodySchema>;
export type ContestAnswerBody = z.input<typeof contestAnswerBodySchema>;
export type ContestResolveBody = z.input<typeof contestResolveBodySchema>;
export type ContestWithdrawBody = z.input<typeof contestWithdrawBodySchema>;
export type ContestUndoBody = z.input<typeof contestUndoBodySchema>;
export type ReturnAcceptanceRoundBody = z.input<typeof returnAcceptanceRoundBodySchema>;
