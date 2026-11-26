import { z } from 'zod';

import { acceptanceRoundResponseSchema, acceptanceRoundSchema } from '@/features/review/review-schema';

import { decisionIdSchema, riskDecisionViewSchema } from './decision-schema';

/*
 * The closed parsers of the analyst's acceptance operations (Phase 17.1 D-15 to D-17, D-22, D-25; 17.1-UI-SPEC §4, §5):
 * exactly the contract's AcceptanceView, ExecutiveApproverBatchResult and the recall's AcceptanceRoundResponse, no
 * stricter, so the parity inventory's boundary values pass. Every AcceptanceRound reads through review-schema.ts's one
 * parser and every decision row through decision-schema.ts's, so no second parser of either exists (WD-11, decision 8;
 * re-check round 2, R2C-W1: a schema that wraps a round is named without `Round`). Server code only: the typed service
 * loads it, so no client module reaches zod through it (zod-client-boundary.test.ts).
 */

/** AcceptanceView: every acceptance round, newest first, and every risk decision, oldest first (D-22, D-47 as amended). */
export const acceptanceViewSchema = z.object({
  rounds: z.array(acceptanceRoundSchema).max(20),
  decisions: z.array(riskDecisionViewSchema),
}).strict();
export const acceptanceViewResponseSchema = z.object({ data: acceptanceViewSchema }).strict();

/** The recall's answer: the round, recalled, with its reason (AcceptanceRoundResponse). */
export const recallResultSchema = acceptanceRoundResponseSchema;

/** ExecutiveApproverBatchResult (D-15 to D-17): what applied, with the approver each item replaced, and what was unchanged. */
export const executiveApproverBatchResultSchema = z.object({
  applied: z.array(z.object({ riskId: decisionIdSchema, previousApproverId: decisionIdSchema.nullable(), approverId: decisionIdSchema.nullable() }).strict()),
  unchanged: z.array(z.object({ riskId: decisionIdSchema }).strict()),
}).strict();
export const executiveApproverBatchResponseSchema = z.object({ data: executiveApproverBatchResultSchema }).strict();

/*
 * 17.1-15 (D-34; 17.1-UI-SPEC §7.2): RiskDecisionBatchResult, what the record bar's one batch recorded, with each Risk's
 * decision state after it, and the items that restated the decider's standing act.
 */
export const riskDecisionBatchResultSchema = z.object({
  applied: z.array(z.object({
    riskId: decisionIdSchema,
    decisionId: decisionIdSchema,
    act: z.enum(['decide', 'propose', 'approve']),
    revision: z.number().int(),
    acceptanceState: z.enum(['awaiting-owner', 'awaiting-executive', 'decided']),
  }).strict()),
  unchanged: z.array(z.object({ riskId: decisionIdSchema, decisionId: decisionIdSchema }).strict()),
}).strict();
export const riskDecisionBatchResponseSchema = z.object({ data: riskDecisionBatchResultSchema }).strict();
