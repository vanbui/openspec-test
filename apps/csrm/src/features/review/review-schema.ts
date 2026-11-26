import { z } from 'zod';

/*
 * The closed parsers of the review and submission operations (Phase 17.1 D-05 to D-14, D-21; 17.1-UI-SPEC §2, §3):
 * exactly the contract's AssessmentReviewState, PeerApproversResponse and AcceptanceRound, no stricter, so the parity
 * inventory's boundary values pass. The analyst detail's parser (assessment-server-schema.ts) reads its review block and
 * its acceptance rounds through these, and 17.1-14's acceptance-schema.ts imports acceptanceRoundSchema: one parser of
 * each component (WD-11; 17.1-PLAN-CHECK iteration 2, W2). Only server code loads this module (the typed service and
 * the analyst detail's parser), so no client module reaches zod through it (zod-client-boundary.test.ts).
 */

const timestampSchema = z.iso.datetime({ offset: true });
const personSchema = z.object({ documentId: z.string(), displayName: z.string() }).strict();
const riskNumbersSchema = z.array(z.string().min(1).max(255)).max(1_000);

const reviewEditSchema = z.union([
  z.object({ target: z.literal('assessment'), kind: z.literal('fields') }).strict(),
  z.object({
    target: z.literal('risk'),
    riskId: z.string().min(1).max(255),
    riskNumber: z.string().min(1).max(255),
    // Phase 18 (ruling 11): a risk table save and an import commit name themselves, with their first changed risk.
    kind: z.enum(['fields', 'created', 'withdrawn', 'reinstated', 'owner', 'executive-approver', 'control-added', 'control-updated', 'control-removed', 'ai-accepted', 'response-accepted', 'table-saved', 'import-committed']),
  }).strict(),
]);

/** AssessmentReviewState: the explicit review, whether it counts, what changed since, and the peer approval. */
export const assessmentReviewStateSchema = z.object({
  state: z.enum(['not-reviewed', 'current', 'withdrawn', 'reviewed-before-reassignment', 'reviewed-before-recall']),
  reviewedAt: timestampSchema.nullable(),
  reviewedBy: personSchema.nullable(),
  withdrawal: z.object({ at: timestampSchema, by: personSchema.nullable(), edit: reviewEditSchema.nullable() }).strict().nullable(),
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
    approver: personSchema.nullable(),
    requestedAt: timestampSchema.nullable(),
    approvedAt: timestampSchema.nullable(),
    approvedBy: personSchema.nullable(),
  }).strict(),
}).strict();

export const assessmentReviewResponseSchema = z.object({ data: assessmentReviewStateSchema }).strict();

/*
 * Phase 17.2 (D-11, D-13): the participant parts an owner or approver sent a round back in, each once; null for a round
 * closed any other way.
 */
const closedByPartsSchema = z.array(z.enum(['requestor', 'risk-owner', 'executive-approver'])).min(1).max(3)
  .refine((parts) => new Set(parts).size === parts.length, 'Parts repeat.');

/**
 * The one AcceptanceRound parser (D-22, D-25; Phase 17.2 D-11, D-13): the round, who opened and closed it, its message,
 * its outcome (recalled, returned or completed), the recall reason or the send-back message (at most 2,000 characters,
 * ruling 13) and the sender's parts.
 */
export const acceptanceRoundSchema = z.object({
  number: z.number().int().min(1).max(20),
  openedAt: timestampSchema,
  openedBy: personSchema.nullable(),
  message: z.string().max(2_000).nullable(),
  closedAt: timestampSchema.nullable(),
  closedBy: personSchema.nullable(),
  outcome: z.enum(['recalled', 'returned', 'completed']).nullable(),
  outcomeReason: z.string().max(2_000).nullable(),
  closedByParts: closedByPartsSchema.nullable(),
}).strict();

export const acceptanceRoundResponseSchema = z.object({ data: acceptanceRoundSchema }).strict();

/** PeerApproversResponse: the colleagues who may approve, display names only, at most 50 (D-12). */
export const peerApproversResponseSchema = z.object({ data: z.array(personSchema).max(50) }).strict();
