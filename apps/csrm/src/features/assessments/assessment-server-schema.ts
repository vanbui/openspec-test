import 'server-only';

import { z } from 'zod';

import {
  analystAssessmentDetailSchema,
  analystRiskDetailSchema,
  assessmentDetailShape,
  assessmentRatingSchema,
  assessmentStageSchema,
  assessmentStatusSchema,
  assessmentRiskListItemSchema,
  assessmentSummarySchema,
  participantPartSchema,
  releaseReadinessSchema,
  requireReleaseFacts,
  type ReleasedAssessmentSummary,
} from './assessment-schema';
import { isAiAssistedGeneration } from './assessment-report-model';

/* Phase 17 (D-28; RD-B1): the viewer's own facts on a My risk assessments item, as the contract bounds them. */
const myRiskAssessmentFactsShape = {
  parts: z.array(participantPartSchema).min(1).max(3).refine((parts) => new Set(parts).size === parts.length, 'Parts repeat.'),
  ownRiskCount: z.number().int().nonnegative(),
  roundNumber: z.number().int().min(1).nullable(),
  awaitingYourResponse: z.boolean(),
  roundOpenedAt: z.iso.datetime({ offset: true }).nullable(),
  yourResponseDraft: z.boolean(),
  // Phase 17.1 (D-50; UI-D13): the viewer's pending acts in the open acceptance round.
  pendingDecideCount: z.number().int().nonnegative(),
  pendingApproveCount: z.number().int().nonnegative(),
};

const collectionMetaSchema = z.object({
  pagination: z.object({ page: z.number().int().min(1), pageSize: z.number().int().min(1).max(100), pageCount: z.number().int().nonnegative(), total: z.number().int().nonnegative() }).strict(),
}).strict();

/*
 * Phase 17 (D-28; RD-W4): My risk assessments' full read (MyRiskAssessmentListResponse), for 17-18's list. It carries
 * only the bounds the contract declares: the strings the contract leaves unbounded (the documentId, the assessment
 * number, the summary and generatedBy's two strings) have no client bound, so it reuses neither assessmentSummarySchema
 * nor activeUserSchema, which keep theirs for their own readers. Server-only: no client module loads it.
 */
export const myRiskAssessmentSummarySchema = z.object({
  documentId: z.string(),
  assessmentNumber: z.string(),
  assessmentStatus: assessmentStatusSchema,
  summary: z.string().nullable(),
  overallRating: assessmentRatingSchema.nullable(),
  generatedDate: z.iso.datetime({ offset: true }).nullable(),
  generatedBy: z.object({ documentId: z.string(), displayName: z.string() }).strict().nullable(),
  approvalDate: z.iso.datetime({ offset: true }).nullable(),
  requestTitle: z.string().min(1).max(255).nullable(),
  riskCount: z.number().int().nonnegative(),
  highestResidualRating: assessmentRatingSchema.nullable(),
  stage: assessmentStageSchema,
  ...myRiskAssessmentFactsShape,
}).strict();
export type MyRiskAssessmentSummary = z.infer<typeof myRiskAssessmentSummarySchema>;
export const myRiskAssessmentListResponseSchema = z.object({ data: z.array(myRiskAssessmentSummarySchema), meta: collectionMetaSchema }).strict();

/*
 * listMyReleasedAssessments' item (Home, quick find and today's My list page): the analyst item's fields with their
 * client-only bounds kept and the My item's facts, released only. The read sends filters[stage]=released, and this
 * refinement refuses anything else, as before Phase 17.
 */
export const releasedAssessmentSummarySchema = z.object({ ...assessmentSummarySchema.omit({ readyToReleaseAndClose: true }).shape, ...myRiskAssessmentFactsShape }).strict().superRefine((assessment, context) => {
  if (assessment.assessmentStatus !== 'approved' || assessment.approvalDate === null) {
    context.addIssue({ code: 'custom', path: ['assessmentStatus'], message: 'Assessment is not released.' });
  }
}) satisfies z.ZodType<ReleasedAssessmentSummary>;

/*
 * The assessment detail parsers only server code runs (19-10; 19-PLAN-CHECK recheck B W-2). The client modules of
 * /app/risks/{documentId} and /app/requests/{documentId} load assessment-schema.ts, whose top-level schemas are not
 * tree-shaken, so a parser only the server needs lives here and those route budgets keep their headroom.
 */

const uniqueParts = (parts: readonly string[]) => new Set(parts).size === parts.length;
const roundPersonSchema = z.object({ documentId: z.string(), displayName: z.string() }).strict().nullable();
const responseStatusSchema = z.enum(['requested', 'draft', 'submitted', 'not-submitted']);

/* Phase 17 (D-09, D-12): one response round as the analyst reads it (ResponseRound). */
const responseRoundSchema = z.object({
  number: z.number().int().min(1).max(20),
  openedAt: z.iso.datetime({ offset: true }),
  openedBy: roundPersonSchema,
  message: z.string().max(2_000).nullable(),
  closedAt: z.iso.datetime({ offset: true }).nullable(),
  closedBy: roundPersonSchema,
  askedCount: z.number().int().nonnegative(),
  submittedCount: z.number().int().nonnegative(),
}).strict();

/*
 * Phase 17 (D-10): the closed release-for-response requirement keys (ReleaseForResponseRequirementKey); Phase 17.1 (D-22;
 * 17.1-07) adds noAcceptanceRoundOpen after noRoundOpen.
 */
const releaseForResponseKeySchema = z.enum([
  'activeRisk', 'riskStatement', 'inherentRating', 'residualRating', 'eligibleOwner', 'aiValuesConfirmed', 'aiProposalsDecided',
  'noAiJobRunning', 'noRoundOpen', 'noAcceptanceRoundOpen', 'assessmentEditable', 'requestAssigned',
]);

/*
 * Phase 17 (17-09; D-06, D-10, D-13, D-37): the analyst detail's response stage, parsed here beside the released flag,
 * so the client-loaded assessment-schema.ts gains no runtime code and the route budgets keep their headroom (ruling 9).
 */
const analystResponseStageShape = {
  stage: assessmentStageSchema,
  participants: z.array(z.object({
    documentId: z.string(),
    displayName: z.string(),
    parts: z.array(participantPartSchema).min(1).max(3).refine(uniqueParts, 'Parts repeat.'),
    ownedRiskCount: z.number().int().nonnegative(),
    responseStatus: responseStatusSchema.nullable(),
    submittedAt: z.iso.datetime({ offset: true }).nullable(),
  }).strict()).max(1_001),
  responseRounds: z.object({
    current: responseRoundSchema.nullable(),
    latest: responseRoundSchema.nullable(),
    earlier: z.array(responseRoundSchema).max(19),
    undecidedCount: z.number().int().nonnegative(),
  }).strict(),
  releaseForResponseReadiness: z.object({
    ready: z.boolean(),
    requirements: z.array(z.object({
      key: releaseForResponseKeySchema,
      label: z.string(),
      state: z.enum(['met', 'outstanding']),
      destination: z.string(),
      riskId: z.string().optional(),
    }).strict()).max(4_007),
    undecidedFromEarlierRounds: z.number().int().nonnegative(),
  }).strict(),
  releaseForResponse: z.object({ viewerMayAct: z.boolean(), assignedAnalyst: roundPersonSchema }).strict(),
  viewerParticipation: z.object({
    parts: z.array(participantPartSchema).max(3).refine(uniqueParts, 'Parts repeat.'),
    ownRiskIds: z.array(z.string()).max(1_000),
    namedOwner: z.boolean(),
  }).strict(),
};
const analystResponseStageSchema = z.object(analystResponseStageShape).strict();
/** The analyst detail's response stage, typed for client modules through AnalystAssessmentDetail (erased at build). */
export type AnalystResponseStage = z.infer<typeof analystResponseStageSchema>;

/*
 * Phase 17 (D-22 to D-27): the participant detail every non-analyst reader gets from the gate on, at every stage, the
 * legacy Requestor's released read included. D-23 still holds: a participant learns only that AI assisted, nothing of
 * the provenance, and not who generated the draft (WR-304, IN-107). The read is closed, so a generator, a risk list or
 * an analyst aggregate served to a participant is refused rather than passed on. Once released, the release facts are
 * required, as they were of the Requestor's released read. Parsed here since 17.1-09 (ruling 9), with its acceptance
 * facts.
 */
const timestampSchema = z.iso.datetime({ offset: true });
const participantNamesSchema = z.array(z.string()).max(1_000);
const participantRequestSummarySchema = z.object({
  requestNumber: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  assessmentType: z.enum(['BAU', 'Project', 'Other']).nullable(),
  division: z.string().nullable(),
  businessUnit: z.string().nullable(),
  businessCriticality: assessmentRatingSchema.nullable(),
  informationSystems: participantNamesSchema,
  informationAssets: participantNamesSchema,
}).strict();
const participantRoundSummarySchema = z.object({
  number: z.number().int().min(1),
  openedAt: timestampSchema,
  openedByName: z.string().nullable(),
  message: z.string().max(2_000).nullable(),
  closedAt: timestampSchema.nullable(),
  yourResponseStatus: z.enum(['requested', 'draft', 'submitted', 'not-submitted']).nullable(),
}).strict();

/*
 * Phase 17.1 (17.1-09; D-25, D-36, D-47 as amended): the latest acceptance round as a participant reads it, the recall
 * reason included, and the review disclosure: only that a Security Analyst reviewed it and that a second approved.
 */
const participantAcceptanceRoundSchema = z.object({
  number: z.number().int().min(1).max(20),
  message: z.string().max(2_000).nullable(),
  openedAt: timestampSchema,
  openedByName: z.string().nullable(),
  closedAt: timestampSchema.nullable(),
  outcome: z.enum(['recalled', 'completed']).nullable(),
  outcomeReason: z.string().max(500).nullable(),
}).strict();
const participantReviewDisclosureSchema = z.object({ reviewed: z.boolean(), peerApproved: z.boolean() }).strict();

const { generatedBy: _analystOnlyGenerator, ...participantDetailShape } = assessmentDetailShape;
export const participantAssessmentDetailSchema = z.object({
  ...participantDetailShape,
  actor: z.literal('participant'),
  aiAssisted: z.boolean(),
  stage: assessmentStageSchema,
  /* The contract's uniqueItems (WD-07), as every other parts parser of this phase checks. */
  parts: z.array(participantPartSchema).min(1).max(3).refine((parts) => new Set(parts).size === parts.length, 'Parts repeat.'),
  ownRiskIds: z.array(z.string()).max(1_000),
  requestorName: z.string().nullable(),
  assignedAnalystName: z.string().nullable(),
  request: participantRequestSummarySchema,
  releasedAt: timestampSchema.nullable(),
  releasedByName: z.string().nullable(),
  responseRound: participantRoundSummarySchema.nullable(),
  acceptanceRound: participantAcceptanceRoundSchema.nullable(),
  review: participantReviewDisclosureSchema,
  viewerPendingActCount: z.number().int().nonnegative(),
}).strict().superRefine((detail, context) => {
  if (detail.stage === 'released') requireReleaseFacts(detail, context as unknown as z.RefinementCtx<typeof detail>);
});
/** The participant detail, typed for client modules through ParticipantAssessmentDetail (erased at build). */
export type ParticipantAssessmentRead = z.infer<typeof participantAssessmentDetailSchema>;

/*
 * Phase 17.1 (17.1-09; D-26 to D-36; record 2, "What Participants Read"): each risk's decision facts, from the one
 * projector both reads use: one decision row (RiskDecisionView: never a fingerprint or a snapshot), the authority its
 * rating needs, the Security Analyst's recommendation and the viewer's own acts, each closed.
 */
const decisionPersonSchema = z.object({ documentId: z.string(), displayName: z.string() }).strict();
const decisionIdSchema = z.string().min(1).max(255);
const decisionAuthoritySchema = z.enum(['risk-owner', 'risk-owner-with-executive-approval', 'executive-exception']);
export const riskDecisionViewSchema = z.object({
  id: decisionIdSchema,
  riskId: decisionIdSchema,
  riskNumber: z.string().nullable(),
  roundNumber: z.number().int().min(1).nullable(),
  act: z.enum(['decide', 'propose', 'approve', 'void']),
  part: z.enum(['risk-owner', 'executive-approver']).nullable(),
  actor: decisionPersonSchema.nullable(),
  choice: z.enum(['Accept', 'Treat']).nullable(),
  rationale: z.string().nullable(),
  comment: z.string().nullable(),
  treatmentPlan: z.string().nullable(),
  treatmentOwner: decisionPersonSchema.nullable(),
  treatmentResolveDate: z.iso.date().nullable(),
  reviewDate: z.iso.date().nullable(),
  authority: decisionAuthoritySchema.nullable(),
  residualRating: z.string().nullable(),
  revision: z.number().int().min(1).nullable(),
  supersedesId: decisionIdSchema.nullable(),
  approvesId: decisionIdSchema.nullable(),
  voidsIds: z.array(decisionIdSchema),
  voidCause: z.enum(['risk-changed', 'risk-withdrawn']).nullable(),
  voidRoundNumber: z.number().int().min(1).nullable(),
  recordedAt: timestampSchema.nullable(),
}).strict();
export const riskAuthoritySchema = z.object({
  kind: decisionAuthoritySchema,
  reviewIntervalMonths: z.number().int().min(1),
  exception: z.boolean(),
  executiveApproverRequired: z.boolean(),
}).strict();
const riskRecommendationSchema = z.object({
  treatmentAction: z.enum(['Accept', 'Treat']),
  advice: z.string().max(65_535).nullable(),
  suggestedTreatmentOwner: decisionPersonSchema.nullable(),
  suggestedResolveDate: z.iso.date().nullable(),
}).strict();
export const viewerDecisionActSchema = z.object({
  act: z.enum(['decide', 'propose', 'approve']),
  part: z.enum(['risk-owner', 'executive-approver']),
  allowed: z.boolean(),
  pending: z.boolean(),
  because: z.enum(['owner-has-not-decided', 'executive-has-decided', 'owner-proposal-missing', 'not-this-rating', 'revision-limit']).nullable(),
  previewReviewDate: z.iso.date().nullable(),
  acceptAvailable: z.boolean(),
  plannedControlLabel: z.string().max(511).nullable(),
  revisesDecisionId: decisionIdSchema.nullable(),
  approvesDecisionId: decisionIdSchema.nullable(),
}).strict();
export const acceptanceStateSchema = z.enum(['awaiting-owner', 'awaiting-executive', 'decided']);

/*
 * Phase 17 (D-25, D-26; W9): one Risk in a participant's risk list (ParticipantRiskListItem): the analyst item's fields,
 * the issue statement, cause, impact and rating rationales, and whether the Security Analyst is still preparing it (then
 * every field but the number is null, and no decision or act is listed). Phase 17.1 (17.1-09) adds the recommendation
 * and the decision block. The analyst list keeps assessmentRiskListResponseSchema unchanged.
 */
const participantRiskTextSchema = z.string().max(65_535).nullable();
export const participantRiskListItemSchema = assessmentRiskListItemSchema.extend({
  issueStatement: participantRiskTextSchema,
  riskCause: participantRiskTextSchema,
  potentialImpact: participantRiskTextSchema,
  inherentRatingRationale: participantRiskTextSchema,
  residualRatingRationale: participantRiskTextSchema,
  beingPrepared: z.boolean(),
  recommendation: riskRecommendationSchema.nullable(),
  executiveApprover: decisionPersonSchema.nullable(),
  acceptanceState: acceptanceStateSchema.nullable(),
  authority: riskAuthoritySchema.nullable(),
  decisions: z.array(riskDecisionViewSchema),
  viewerActs: z.array(viewerDecisionActSchema).max(2),
}).strict();
/** A participant's risk, typed for client modules through ParticipantRiskListItem (erased at build). */
export type ParticipantRiskRead = z.infer<typeof participantRiskListItemSchema>;
export const participantRiskListResponseSchema = z.object({
  data: z.array(participantRiskListItemSchema).max(1_000),
}).strict();

/**
 * D-14: the analyst detail as GET /v1/risk_assessments/{id} serves it to an analyst, with `released`: whether the
 * assessment is released, decided by Strapi's one released-assessment record-read check. The analyst page offers its
 * Export and Print report from this flag, never from a copy of the rule. Phase 17 (17-09): with its response stage.
 */
/*
 * Phase 17.1 (17.1-09; D-08, D-09, D-40, D-48; UX-06 criterion 1): the analyst detail's review block, submission
 * readiness, acceptance round and allowed actions, and each risk's decision facts, parsed here beside the response
 * stage (ruling 9), closed at every level.
 */
const reviewPersonSchema = z.object({ documentId: z.string(), displayName: z.string() }).strict();
const riskNumbersSchema = z.array(z.string().min(1).max(255)).max(1_000);
const reviewEditSchema = z.union([
  z.object({ target: z.literal('assessment'), kind: z.literal('fields') }).strict(),
  z.object({
    target: z.literal('risk'),
    riskId: z.string().min(1).max(255),
    riskNumber: z.string().min(1).max(255),
    kind: z.enum(['fields', 'created', 'withdrawn', 'reinstated', 'owner', 'executive-approver', 'control-added', 'control-updated', 'control-removed', 'ai-accepted', 'response-accepted']),
  }).strict(),
]);
export const assessmentReviewStateSchema = z.object({
  state: z.enum(['not-reviewed', 'current', 'withdrawn', 'reviewed-before-reassignment', 'reviewed-before-recall']),
  reviewedAt: timestampSchema.nullable(),
  reviewedBy: reviewPersonSchema.nullable(),
  withdrawal: z.object({ at: timestampSchema, by: reviewPersonSchema.nullable(), edit: reviewEditSchema.nullable() }).strict().nullable(),
  changed: z.object({
    assessmentChanged: z.boolean(),
    changedRiskNumbers: riskNumbersSchema,
    addedRiskNumbers: riskNumbersSchema,
    withdrawnRiskNumbers: riskNumbersSchema,
  }).strict().nullable(),
  peerApproval: z.object({
    state: z.enum(['not-required', 'not-asked', 'asked', 'approved']),
    required: z.boolean(),
    reason: z.object({ threshold: z.enum(['critical', 'high', 'all', 'off']), riskNumbers: riskNumbersSchema }).strict(),
    approver: reviewPersonSchema.nullable(),
    requestedAt: timestampSchema.nullable(),
    approvedAt: timestampSchema.nullable(),
    approvedBy: reviewPersonSchema.nullable(),
  }).strict(),
}).strict();
const acceptanceRoundSchema = z.object({
  number: z.number().int().min(1).max(20),
  openedAt: timestampSchema,
  openedBy: reviewPersonSchema.nullable(),
  message: z.string().max(2_000).nullable(),
  closedAt: timestampSchema.nullable(),
  closedBy: reviewPersonSchema.nullable(),
  outcome: z.enum(['recalled', 'completed']).nullable(),
  outcomeReason: z.string().max(500).nullable(),
}).strict();
export const acceptanceRoundSummarySchema = z.object({
  current: acceptanceRoundSchema.nullable(),
  latest: acceptanceRoundSchema.nullable(),
  progress: z.object({ decided: z.number().int().nonnegative(), total: z.number().int().nonnegative() }).strict(),
  waitingOn: z.array(z.object({ person: reviewPersonSchema, toDecide: z.number().int().nonnegative(), toApprove: z.number().int().nonnegative() }).strict()).max(2_000),
  lastDecisionId: z.string().min(1).max(255).nullable(),
}).strict();
export const assessmentAllowedActionSchema = z.object({
  action: z.enum(['mark-reviewed', 'ask-peer', 'approve-as-peer', 'submit', 'recall', 'release-and-close']),
  allowed: z.boolean(),
  reason: z.enum([
    'OWN_REQUEST', 'REQUEST_UNASSIGNED', 'NOT_ASSIGNED_ANALYST', 'ASSESSMENT_NOT_MUTABLE', 'RESPONSE_ROUND_OPEN', 'ACCEPTANCE_ROUND_OPEN',
    'ACTOR_IS_RISK_OWNER', 'ACTOR_IS_EXECUTIVE_APPROVER', 'REVIEW_NOT_READY', 'HISTORY_UNAVAILABLE', 'NOT_PEER_APPROVER', 'PEER_APPROVER_NOT_ELIGIBLE',
    'REVIEW_NOT_CURRENT', 'PEER_APPROVAL_REQUIRED', 'SUBMISSION_NOT_READY', 'ACCEPTANCE_ROUND_LIMIT', 'ACCEPTANCE_ROUND_NOT_OPEN', 'RELEASE_NOT_READY',
  ]).nullable(),
}).strict();
const decisionOutlookSchema = z.object({
  stands: z.boolean(),
  decidedBy: reviewPersonSchema.nullable(),
  roundNumber: z.number().int().min(1).max(20).nullable(),
}).strict();
const analystRiskAcceptanceShape = {
  executiveApprover: reviewPersonSchema.nullable(),
  acceptanceState: acceptanceStateSchema.nullable(),
  authority: riskAuthoritySchema.nullable(),
  decisions: z.array(riskDecisionViewSchema),
  decisionOutlook: decisionOutlookSchema.nullable(),
  viewerActs: z.array(viewerDecisionActSchema).max(2),
};
export const analystRiskReadSchema = analystRiskDetailSchema.extend(analystRiskAcceptanceShape).strict();
const analystAcceptanceShape = {
  review: assessmentReviewStateSchema,
  submissionReadiness: releaseReadinessSchema,
  acceptanceRound: acceptanceRoundSummarySchema,
  actions: z.array(assessmentAllowedActionSchema).max(6),
};
const analystAcceptanceSchema = z.object({ ...analystAcceptanceShape, risks: z.array(analystRiskReadSchema).max(1_000) }).strict();
/** The analyst detail's acceptance facts, typed for client modules through AnalystAssessmentDetail (erased at build). */
export type AnalystAcceptanceFacts = z.infer<typeof analystAcceptanceSchema>;
/** One analyst risk with its decision facts (AnalystRiskDetail as served since 17.1-09). */
export type AnalystRiskRead = z.infer<typeof analystRiskReadSchema>;

export const analystAssessmentReadSchema = analystAssessmentDetailSchema.extend({
  released: z.boolean(),
  ...analystResponseStageShape,
  ...analystAcceptanceShape,
  risks: z.array(analystRiskReadSchema).max(1_000),
}).strict();

/*
 * D10, WR-304: exactly what ReleasedAssessmentDetailView renders, with the stage it gates its actions on (Phase 17). The route passes the parsed read to a Client
 * Component, so whatever the parse keeps reaches the browser: it keeps no generating analyst, no generation date, no
 * analyst aggregate, no released flag and no record id the view never shows.
 */
const releasedAssessmentViewSchema = z.object({
  assessmentNumber: assessmentDetailShape.assessmentNumber,
  assessmentStatus: assessmentDetailShape.assessmentStatus,
  assessmentDate: assessmentDetailShape.assessmentDate,
  nextReviewDate: assessmentDetailShape.nextReviewDate,
  approvalDate: assessmentDetailShape.approvalDate,
  summary: assessmentDetailShape.summary,
  overallRating: assessmentDetailShape.overallRating,
  overallControlEffectiveness: assessmentDetailShape.overallControlEffectiveness,
  recommendationsSummary: assessmentDetailShape.recommendationsSummary,
  overallRiskRationale: assessmentDetailShape.overallRiskRationale,
  assessmentRequest: assessmentDetailShape.assessmentRequest,
  reviewedBy: assessmentDetailShape.reviewedBy,
  approvedBy: assessmentDetailShape.approvedBy,
  stage: assessmentStageSchema,
}).strict().superRefine((view, context) => {
  // Phase 17 (D-27): a participant reads before release; once released, the release facts are required.
  if (view.stage === 'released') requireReleaseFacts(view, context as unknown as Parameters<typeof requireReleaseFacts>[1]);
});
const releasedAssessmentViewKeys = Object.keys(releasedAssessmentViewSchema.shape);

/*
 * Phase 17 (D-25, D-27; 17-UI-SPEC §6.1; 17-17): the participant facts the stage-aware page renders: the viewer's parts and
 * own Risks, the request's summary (never its questionnaire, notes or attachments), the round as they read it, and the
 * Requestor's name, whom a submission names. An analyst's view carries none of them.
 */
export type ParticipantViewFacts = {
  parts: z.infer<typeof participantAssessmentDetailSchema>['parts'];
  ownRiskIds: string[];
  requestorName: string | null;
  request: z.infer<typeof participantAssessmentDetailSchema>['request'];
  responseRound: z.infer<typeof participantAssessmentDetailSchema>['responseRound'];
};
type ReleasedAssessmentView = z.infer<typeof releasedAssessmentViewSchema>;
type ReleasedAssessmentViewForActor =
  | (ReleasedAssessmentView & { actor: 'participant'; aiAssisted: boolean; participation?: ParticipantViewFacts })
  | (ReleasedAssessmentView & { actor: 'analyst'; aiAssisted: boolean });

/**
 * `/v1/risk_assessments/{id}` serves the analyst detail to an analyst and the
 * participant detail (Phase 17) to every other reader, discriminated by `actor`
 * exactly as the contract declares. The released screen shows the same released facts either
 * way, so it accepts both and keeps only the fields it renders — an analyst
 * opening their own released assessment from the My screen must not be told the
 * assessment could not be loaded.
 */
export const releasedAssessmentDetailForActorSchema = z
  .discriminatedUnion('actor', [analystAssessmentReadSchema, participantAssessmentDetailSchema])
  .transform((detail, context): ReleasedAssessmentViewForActor | null => {
    /*
     * FE4-02 (D-16, 19-UI-SPEC §4.4): Strapi serves an analyst the detail released or not, and decides `released`. An
     * assessment it says is not released is the released read's missing record, decided before its release facts are
     * checked, so it is never mistaken for a contract mismatch. getParticipantAssessment answers it as the 404 Strapi
     * gives a participant.
     */
    if (detail.actor === 'analyst' && !detail.released) return null;
    const released: Record<string, unknown> = {};
    for (const key of releasedAssessmentViewKeys) {
      released[key] = key === 'stage' && detail.actor === 'analyst' ? 'released' : (detail as Record<string, unknown>)[key];
    }
    const parsed = releasedAssessmentViewSchema.safeParse(released);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        context.addIssue({ code: 'custom', path: issue.path, message: issue.message });
      }
      return z.NEVER;
    }
    /*
     * D-23, FE4-01 (19-UI-SPEC §4.3): either actor's view keeps whether AI assisted, and nothing else of the AI facts, so
     * the paper discloses an AI draft whoever prints it. The analyst's flag is Strapi's rule read from the generation
     * facts. The released screen still shows Phase 12 §10.1's sentence to participants only (IN-302).
     */
    return detail.actor === 'participant'
      ? {
        ...parsed.data,
        actor: detail.actor,
        aiAssisted: detail.aiAssisted,
        participation: { parts: detail.parts, ownRiskIds: detail.ownRiskIds, requestorName: detail.requestorName, request: detail.request, responseRound: detail.responseRound },
      }
      : { ...parsed.data, actor: detail.actor, aiAssisted: isAiAssistedGeneration(detail.generation) };
  });
/** The view of a readable detail; the parse's null, an analyst's unreleased assessment, never leaves getParticipantAssessment. */
export type ReleasedAssessmentDetailForActor = NonNullable<z.infer<typeof releasedAssessmentDetailForActorSchema>>;
