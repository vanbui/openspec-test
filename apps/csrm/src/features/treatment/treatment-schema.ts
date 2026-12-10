import 'server-only';

import { z } from 'zod';

import { participantRiskListItemSchema } from '../assessments/assessment-server-schema';
import { riskHistoryResponseSchema } from '../risk-curation/risk-curation-schema';
import { riskPostReleaseShape, treatmentTrackingSchema } from '../risks/risk-post-release-schema';

/*
 * Phase 20 (20-16; D-19 to D-21; the contract's OwnerRiskDetail, TreatmentTracking, ProgressNote and
 * TreatmentConflictResponse): the owner risk page's closed parsers, server-only, so client modules import their types
 * only and no zod reaches a route's first load. The register detail's post-release block (20-10) is the same shape, so its
 * tracking, decision review, residual review and closure parsers are reused, and the two reads can never disagree.
 */
const personSchema = z.object({ documentId: z.string().min(1).max(255), displayName: z.string().nullable() }).strict();
const partSchema = z.enum(['treatment-owner', 'risk-owner', 'executive-approver', 'control-owner', 'security-analyst']);

export const progressNoteSchema = z.object({
  id: z.string().min(1).max(255),
  text: z.string().min(1).max(2000),
  author: personSchema.nullable(),
  authorPart: partSchema,
  notedAt: z.string(),
}).strict();

/* 22-09 (ruling 12; follow-up item 6): a control implementation as the risk's people read it; no analyst-only fact. */
const ownerMitigationControlSchema = z.object({
  id: z.string(),
  control: z.object({ id: z.string(), label: z.string() }).strict(),
  controlOwner: personSchema.nullable(),
  status: z.enum(['Existing', 'Planned', 'Implemented', 'Retired']).nullable(),
  implementationDueDate: z.iso.date().nullable(),
  implementedDate: z.iso.date().nullable(),
}).strict();

export const ownerRiskDetailSchema = z.object({
  id: z.string(),
  riskNumber: z.string().nullable(),
  assessment: z.object({ id: z.string(), assessmentNumber: z.string().nullable() }).strict(),
  request: z.object({ title: z.string().nullable() }).strict(),
  parts: z.array(z.enum(['risk-owner', 'executive-approver', 'treatment-owner', 'control-owner'])).max(4),
  risk: participantRiskListItemSchema,
  // 22-09 (ruling 12; follow-up item 6): the risk's category, Risk Type (a retired one included) and mitigation controls.
  category: z.string().nullable(),
  riskType: z.object({ id: z.string(), name: z.string(), isActive: z.boolean() }).strict().nullable(),
  mitigationControls: z.array(ownerMitigationControlSchema).max(1000),
  tracking: treatmentTrackingSchema,
  notes: z.array(progressNoteSchema).max(200),
  decisionReview: riskPostReleaseShape.decisionReview,
  residualReview: riskPostReleaseShape.residualReview,
  closure: riskPostReleaseShape.closure,
  allowedActs: riskPostReleaseShape.allowedActs,
}).strict();

export const ownerRiskDetailResponseSchema = z.object({ data: ownerRiskDetailSchema }).strict();
export const progressNoteResponseSchema = z.object({ data: progressNoteSchema }).strict();
export const treatmentTrackingResponseSchema = z.object({ data: treatmentTrackingSchema }).strict();

/** 409 TREATMENT_CHANGED's body: the current tracking facts, in details.current. */
export const treatmentConflictResponseSchema = z.object({
  error: z.object({
    status: z.number().int(),
    name: z.string().optional(),
    message: z.string(),
    details: z.object({ reason: z.literal('TREATMENT_CHANGED'), current: treatmentTrackingSchema }).strict(),
  }),
});

export type OwnerRiskDetail = z.infer<typeof ownerRiskDetailSchema>;
export type ProgressNote = z.infer<typeof progressNoteSchema>;
export type TreatmentTracking = z.infer<typeof treatmentTrackingSchema>;

/** RiskReviewStateResponse: what a decision review answers (the review's new state and the tracking facts). */
export const riskReviewStateResponseSchema = z.object({
  data: z.object({
    riskId: z.string().min(1).max(255),
    closure: riskPostReleaseShape.closure,
    residual: z.object({
      likelihood: z.string().nullable(), consequence: z.string().nullable(), rating: z.string().nullable(),
      overrideReason: z.string().nullable(), rationale: z.string().nullable(), controlEffectiveness: z.string().nullable(),
    }).strict(),
    exception: z.object({ isExempted: z.boolean(), exemptionReviewDate: z.string().nullable() }).strict(),
    decisionReview: z.object({
      date: z.iso.date().nullable(),
      state: z.enum(['not-confirmed', 'reviewer-missing', 'overdue', 'due', 'due-soon', 'later']),
      outcome: z.enum(['confirmed', 'not-confirmed']).nullable(),
    }).strict().nullable(),
    tracking: treatmentTrackingSchema,
  }).strict(),
}).strict();
export type RiskReviewState = z.infer<typeof riskReviewStateResponseSchema>['data'];

/*
 * Phase 20 (20-17; D-19; the contract's OwnerRiskHistoryResponse): the risk's people's post-release history. Strapi serves
 * the analyst history's page (RiskHistoryEvent rows with actorPart, and the same four pagination counts, which the
 * contract leaves an open object), so the analyst history's parser reads it and the sheet presents both alike.
 */
export const ownerRiskHistoryResponseSchema = riskHistoryResponseSchema;
