import 'server-only';

import { z } from 'zod';

import type { ContractResponseParser } from '@/features/assessments/assessment-service';
import {
  createStrapiClient,
  normalizeResponseParserError,
  normalizeTransportError,
  type StrapiClient,
  type TransportResult,
} from '@/lib/api/transport/server-client';

import type { AcceptanceRound } from '@/features/review/review-domain';

import type { AcceptanceView, RiskDecisionItemInput } from './acceptance-domain';
import { acceptanceViewResponseSchema, executiveApproverBatchResponseSchema, recallResultSchema, riskDecisionBatchResponseSchema } from './acceptance-schema';

/*
 * The typed API layer for the analyst's acceptance acts (Phase 17.1 D-15 to D-17, D-22, D-25; 17.1-UI-SPEC §4, §5;
 * AGENTS.md: no raw fetch, no facade). Each function names its literal contract path through the generated client and
 * parses the response with its closed parser; a refusal crosses only as the transport's closed reason and the details
 * its closed list names. Strapi decides who may name approvers, recall and read, and re-validates every input; nothing
 * here is authorisation. 17.1-15 adds the decider's half: recordRiskDecisions, one batch per confirmation (D-34).
 */
const documentIdSchema = z.string().trim().min(1).max(255);
const roundNumberSchema = z.number().int().min(1).max(20);
const recallReasonSchema = z.string().trim().min(1).max(500);
const approverItemsSchema = z.array(z.object({ riskId: z.string().min(1).max(255), approverId: z.string().min(1).max(255).nullable() }).strict()).min(1).max(200);

/*
 * RiskDecisionItem's keys and bounds (17.1-01's contract), checked again here: no key the contract does not have, the text
 * bounds it publishes, a resolve date as YYYY-MM-DD, and every item in the round the batch names. Which fields each act
 * takes or forbids is Strapi's rule (risk-decisions.ts parseItem), which re-validates every item (code review WD-06).
 */
const decisionText = (max: number) => z.string().trim().min(1).max(max);
const riskDecisionItemSchema = z.object({
  riskId: documentIdSchema,
  roundNumber: roundNumberSchema,
  act: z.enum(['decide', 'propose', 'approve']),
  choice: z.enum(['Accept', 'Treat']).optional(),
  rationale: decisionText(2_000).optional(),
  treatmentPlan: decisionText(2_000).optional(),
  treatmentOwnerId: documentIdSchema.optional(),
  treatmentResolveDate: z.iso.date().optional(),
  approvesDecisionId: documentIdSchema.optional(),
  comment: decisionText(500).optional(),
  revisesDecisionId: documentIdSchema.optional(),
}).strict();
export const riskDecisionItemsSchema = z.array(riskDecisionItemSchema).min(1).max(200)
  .refine((items) => new Set(items.map((item) => item.riskId)).size === items.length, 'Each risk is named once.');

/** RiskDecisionBatchResult: the decisions recorded with each Risk's state after them, and the restated ones. */
export type RiskDecisionBatchResult = z.infer<typeof riskDecisionBatchResponseSchema>['data'];

/** ExecutiveApproverBatchResult: what applied, with the approver each item replaced, and what was unchanged. */
export type ExecutiveApproverBatchResult = z.infer<typeof executiveApproverBatchResponseSchema>['data'];

type ClientCall = (client: StrapiClient) => Promise<{ data?: unknown; error?: unknown; response: { status: number } }>;

/** One call: the client's response parsed, a refusal normalised, and a response outside the contract named by operation. */
async function call<T>(operation: string, request: ClientCall, parse: (value: unknown) => T): Promise<TransportResult<T>> {
  try {
    const client = await createStrapiClient();
    const { data, error, response } = await request(client);
    if (error !== undefined || data === undefined) return normalizeTransportError(error, response.status);
    return { data: parse(data), error: null };
  } catch (error) {
    if (error instanceof z.ZodError) return normalizeResponseParserError(operation);
    return normalizeTransportError(error);
  }
}

/** Every acceptance round, newest first, with each recall reason, and every risk decision, oldest first (D-22, D-25). */
export async function listAcceptanceRounds(assessmentId: string): Promise<TransportResult<AcceptanceView>> {
  const id = documentIdSchema.safeParse(assessmentId);
  if (!id.success) return normalizeTransportError(undefined, 400);
  return call(
    'listAcceptanceRounds',
    (client) => client.GET('/v1/risk_assessments/{assessmentId}/acceptance_rounds', { params: { path: { assessmentId: id.data } } }),
    (value) => acceptanceViewResponseSchema.parse(value).data,
  );
}

/** Recalls the open acceptance round with the reason participants see (D-25; Orchestrator amendment 1). */
export async function recallAcceptanceRound(assessmentId: string, roundNumber: number, reason: string): Promise<TransportResult<AcceptanceRound>> {
  const id = documentIdSchema.safeParse(assessmentId);
  const round = roundNumberSchema.safeParse(roundNumber);
  const text = recallReasonSchema.safeParse(reason);
  if (!id.success || !round.success || !text.success) return normalizeTransportError(undefined, 400);
  return call(
    'recallAcceptanceRound',
    (client) => client.POST('/v1/risk_assessments/{assessmentId}/acceptance_rounds/{roundNumber}/recall', {
      params: { path: { assessmentId: id.data, roundNumber: round.data } },
      body: { reason: text.data },
    }),
    (value) => recallResultSchema.parse(value).data,
  );
}

/** Names, or with null clears, the executive approver of 1 to 200 risks in one transaction (D-15 to D-17). */
export async function setExecutiveApprovers(assessmentId: string, items: readonly { riskId: string; approverId: string | null }[]): Promise<TransportResult<ExecutiveApproverBatchResult>> {
  const id = documentIdSchema.safeParse(assessmentId);
  const batch = approverItemsSchema.safeParse(items);
  if (!id.success || !batch.success) return normalizeTransportError(undefined, 400);
  return call(
    'setExecutiveApprovers',
    (client) => client.PUT('/v1/risk_assessments/{assessmentId}/executive_approvers', { params: { path: { assessmentId: id.data } }, body: { items: batch.data } }),
    (value) => executiveApproverBatchResponseSchema.parse(value).data,
  );
}

/** Records 1 to 200 decisions of the open acceptance round in one transaction, all or nothing (D-34). */
export async function recordRiskDecisions(assessmentId: string, items: readonly RiskDecisionItemInput[]): Promise<TransportResult<RiskDecisionBatchResult>> {
  const id = documentIdSchema.safeParse(assessmentId);
  const batch = riskDecisionItemsSchema.safeParse(items);
  if (!id.success || !batch.success) return normalizeTransportError(undefined, 400);
  return call(
    'recordRiskDecisions',
    (client) => client.POST('/v1/risk_assessments/{assessmentId}/risk_decisions', { params: { path: { assessmentId: id.data } }, body: { items: batch.data } }),
    (value) => riskDecisionBatchResponseSchema.parse(value).data,
  );
}

export const contractResponseParsers: readonly ContractResponseParser[] = [
  { label: 'setExecutiveApprovers', component: 'ExecutiveApproverBatchResponse', parser: executiveApproverBatchResponseSchema },
  { label: 'listAcceptanceRounds', component: 'AcceptanceViewResponse', parser: acceptanceViewResponseSchema },
  { label: 'recallAcceptanceRound', component: 'AcceptanceRoundResponse', parser: recallResultSchema },
  { label: 'recordRiskDecisions', component: 'RiskDecisionBatchResponse', parser: riskDecisionBatchResponseSchema },
];

export const responseParserModule = {
  modulePath: 'features/acceptance/acceptance-service.ts',
  mode: 'parsers' as const,
  parsers: contractResponseParsers,
};
