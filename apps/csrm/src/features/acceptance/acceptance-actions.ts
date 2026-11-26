'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import type { AcceptanceRound } from '@/features/review/review-domain';
import { decisionRefusal, executiveApproverRefusal, reviewRefusal } from '@/lib/api/refusal-copy';
import type { TransportError } from '@/lib/api/transport/server-client';

import { recallReasonError, type AcceptanceActionResult, type AcceptanceRefusalResult, type AcceptanceView } from './acceptance-domain';
import {
  listAcceptanceRounds,
  recallAcceptanceRound,
  recordRiskDecisions,
  setExecutiveApprovers,
  type ExecutiveApproverBatchResult,
  type RiskDecisionBatchResult,
} from './acceptance-service';

/*
 * The analyst's acceptance Server Actions (Phase 17.1 D-15 to D-17, D-22, D-25; 17.1-UI-SPEC §4, §5): one per user act,
 * each validating its input with a closed schema and calling one typed service operation once. A refusal returns its
 * kind, closed reason and family V sentence, never the served message. The names and numbers a refusal names come from
 * the page that sent the act; they shape copy only. Strapi enforces who may act and re-validates every input; nothing
 * here is authorisation (T-17.1-51, T-17.1-52). 17.1-15 adds the decider's half: one batch per confirmation (D-34).
 */

const documentIdSchema = z.string().trim().min(1).max(255);
const nameSchema = z.string().trim().min(1).max(255).nullable().optional();
const readInputSchema = z.object({ assessmentId: documentIdSchema }).strict();
const recallInputSchema = z.object({
  assessmentId: documentIdSchema,
  requestId: documentIdSchema,
  roundNumber: z.number().int().min(1).max(20),
  /* Checked after trimming, below, so the field error is §5.3's own sentence. */
  reason: z.string(),
  assignedAnalystName: nameSchema,
}).strict();

const approverInputSchema = z.object({
  assessmentId: documentIdSchema,
  requestId: documentIdSchema,
  items: z.array(z.object({ riskId: documentIdSchema, approverId: documentIdSchema.nullable() }).strict()).min(1).max(200),
  /** The person the sheet names, which V2 names; null for an Undo that restores several. */
  approverName: nameSchema,
  /** Each risk's number by id, from the page, so V2 can name the risk the refusal names. */
  riskNumbers: z.record(z.string(), z.string().max(255)).optional(),
}).strict();

/*
 * 17.1-15 (§7.2; D-34): the record bar's one batch, every item in the round the page shows. The risk numbers and the
 * treatment owners' names come from the page, so a refusal can name the item it refuses (new decision 23).
 */
const decisionItemSchema = z.object({
  riskId: documentIdSchema,
  roundNumber: z.number().int().min(1).max(20),
  act: z.enum(['decide', 'propose', 'approve']),
  choice: z.enum(['Accept', 'Treat']).optional(),
  rationale: z.string().max(2_000).optional(),
  treatmentPlan: z.string().max(2_000).optional(),
  treatmentOwnerId: documentIdSchema.optional(),
  treatmentResolveDate: z.iso.date().optional(),
  approvesDecisionId: documentIdSchema.optional(),
  comment: z.string().max(500).optional(),
  revisesDecisionId: documentIdSchema.optional(),
}).strict();
const recordInputSchema = z.object({
  assessmentId: documentIdSchema,
  requestId: documentIdSchema,
  roundNumber: z.number().int().min(1).max(20),
  items: z.array(decisionItemSchema).min(1).max(200),
  riskNumbers: z.record(z.string(), z.string().max(255)).optional(),
  treatmentOwnerNames: z.record(z.string(), z.string().max(255)).optional(),
}).strict().refine((input) => input.items.every((item) => item.roundNumber === input.roundNumber), 'Every item names the batch round.');

/* The recall changes the analyst's editor, the participants' page and lists, the request's page and Home. */
function revalidateAcceptance(assessmentId: string, requestId: string): void {
  const encodedAssessment = encodeURIComponent(assessmentId);
  revalidatePath(`/app/review/assessments/${encodedAssessment}`);
  revalidatePath('/app/review/assessments');
  revalidatePath(`/app/assessments/${encodedAssessment}`);
  revalidatePath('/app/assessments');
  revalidatePath(`/app/requests/${encodeURIComponent(requestId)}`);
  revalidatePath('/app');
}

/* 10 §10.2's fallback, Phase 10's locked assessment refusal and the assessment service's unavailable line. */
const FALLBACK = 'This can’t be done in the assessment’s current state.';
const GONE = 'This assessment is no longer available.';
const UNAVAILABLE = 'The assessment service is unavailable. Please try again later.';

function failure(error: Pick<TransportError, 'status' | 'reason'> | undefined, copy: { kind: AcceptanceRefusalResult['kind']; message: string }): AcceptanceRefusalResult {
  return {
    ok: false,
    kind: copy.kind,
    ...(error?.status === undefined ? {} : { status: error.status }),
    ...(error?.reason === undefined ? {} : { reason: error.reason }),
    message: copy.message,
  };
}

const invalidInput = (): AcceptanceRefusalResult => failure({ status: 400 }, { kind: 'blocked', message: FALLBACK });

/** A refused read: gone, refused, or the service unavailable. */
function readRefusal(error: TransportError | null): AcceptanceRefusalResult {
  const status = error?.status;
  if (status === 404) return failure(error ?? undefined, { kind: 'blocked', message: GONE });
  if (status === 400 || status === 403 || status === 409) return failure(error ?? undefined, { kind: 'blocked', message: FALLBACK });
  return failure(error ?? undefined, { kind: 'retryable', message: UNAVAILABLE });
}

/** §5.1's earlier rounds: every acceptance round with its recall reason, and every risk decision (D-22, D-25). */
export async function readAcceptanceRoundsAction(input: unknown): Promise<AcceptanceActionResult<AcceptanceView>> {
  const parsed = readInputSchema.safeParse(input);
  if (!parsed.success) return invalidInput();
  const result = await listAcceptanceRounds(parsed.data.assessmentId);
  if (result.error || !result.data) return readRefusal(result.error);
  return { ok: true, data: result.data };
}

/** §5.3: recalls the open round with the reason participants will see (D-25; Orchestrator amendment 1). */
export async function recallAcceptanceRoundAction(input: unknown): Promise<AcceptanceActionResult<AcceptanceRound>> {
  const parsed = recallInputSchema.safeParse(input);
  if (!parsed.success) return invalidInput();
  const { assessmentId, assignedAnalystName, reason, requestId, roundNumber } = parsed.data;
  const error = recallReasonError(reason);
  if (error) return failure({ status: 400 }, { kind: 'field', message: error });
  const result = await recallAcceptanceRound(assessmentId, roundNumber, reason.trim());
  if (result.error || !result.data) {
    const status = result.error?.status;
    const served = result.error?.reason;
    return failure(result.error ?? undefined, reviewRefusal('recall', { ...(status === undefined ? {} : { status }), ...(served === undefined ? {} : { reason: served }) }, { assignedAnalystName: assignedAnalystName ?? null, roundNumber }));
  }
  revalidateAcceptance(assessmentId, requestId);
  return { ok: true, data: result.data };
}

/**
 * §4: names one executive approver for the risks chosen, or with Undo sends back the approvers each risk had (D-15 to
 * D-17). A refusal reads V2 with the person and risk the sheet names and the served reason (new decision 18).
 */
export async function setExecutiveApproversAction(input: unknown): Promise<AcceptanceActionResult<ExecutiveApproverBatchResult>> {
  const parsed = approverInputSchema.safeParse(input);
  if (!parsed.success) return invalidInput();
  const { approverName, assessmentId, items, requestId, riskNumbers = {} } = parsed.data;
  const result = await setExecutiveApprovers(assessmentId, items);
  if (result.error || !result.data) {
    const error = result.error;
    const riskId = error?.refusedRiskId ?? (items.length === 1 ? items[0]!.riskId : undefined);
    const copy = executiveApproverRefusal(
      { ...(error?.status === undefined ? {} : { status: error.status }), ...(error?.reason === undefined ? {} : { reason: error.reason }), ...(error?.eligibility ? { eligibility: error.eligibility } : {}) },
      { approverName: approverName ?? null, riskNumber: riskId ? riskNumbers[riskId] ?? null : null },
    );
    return failure(error ?? undefined, copy);
  }
  revalidateAcceptance(assessmentId, requestId);
  return { ok: true, data: result.data };
}

/**
 * §7.2: records every prepared decision in one batch with the round number the page shows (D-34; T-17.1-55). Nothing is
 * recorded unless all of it is; the prepared input stays in the page's session store on any refusal.
 */
export async function recordRiskDecisionsAction(input: unknown): Promise<AcceptanceActionResult<RiskDecisionBatchResult>> {
  const parsed = recordInputSchema.safeParse(input);
  if (!parsed.success) return invalidInput();
  const { assessmentId, items, requestId, riskNumbers = {}, roundNumber, treatmentOwnerNames = {} } = parsed.data;
  const result = await recordRiskDecisions(assessmentId, items);
  if (result.error || !result.data) {
    /* V4 (new decision 23): the refusal names its item; its risk number and prepared treatment owner come from the page. */
    const error = result.error;
    const riskId = error?.refusedRiskId ?? (items.length === 1 ? items[0]!.riskId : undefined);
    const copy = decisionRefusal(
      { ...(error?.status === undefined ? {} : { status: error.status }), ...(error?.reason === undefined ? {} : { reason: error.reason }), ...(error?.decisionBecause ? { because: error.decisionBecause } : {}) },
      { roundNumber, riskNumber: riskId ? riskNumbers[riskId] ?? null : null, treatmentOwnerName: riskId ? treatmentOwnerNames[riskId] ?? null : null },
    );
    return { ...failure(error ?? undefined, copy), ...(error?.refusedRiskId ? { riskId: error.refusedRiskId } : {}) };
  }
  revalidateAcceptance(assessmentId, requestId);
  return { ok: true, data: result.data };
}
