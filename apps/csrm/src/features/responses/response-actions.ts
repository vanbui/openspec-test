'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { getAnalystAssessment } from '@/features/assessments/assessment-service';
import type { TransportError } from '@/lib/api/transport/server-client';

import {
  MESSAGE_TOO_LONG,
  outstandingLabels,
  RESPONSE_MESSAGE_MAX_LENGTH,
  type MyResponse,
  type ResponseActionResult,
  type ResponseIssue,
  type ResponseRefusal,
  type ResponseDecision,
  type ResponseDecisionResult,
  type ResponseRound,
  type ResponseRoundsView,
  type RiskOwnerNominationResult,
} from './response-domain';
import {
  closeResponseRoundRefusal,
  myResponseRefusal,
  releaseForResponseRefusal,
  REJECT_REASON_REQUIRED,
  responseDecisionRefusal,
  riskOwnerRefusal,
  type ResponseStageRefusal,
} from './response-refusal-copy';
import { responseDraftSchema } from './responses-schema';
import { closeResponseRound, decideResponseItems, getMyResponse, listResponseRounds, nominateRiskOwners, openResponseRound, saveMyResponse, submitMyResponse } from './responses-service';

/*
 * The Server Actions for the analyst's side of the response stage (17-UI-SPEC §2 to §4; D-09, D-12, D-17): one per user
 * act. Each validates its input with a closed schema, calls one typed service function, and returns the data or the
 * refusal's kind, closed reason and family U sentence, never the served message. An act that changes something
 * revalidates the analyst's and the participants' assessment pages and the request's page. The names and numbers a
 * refusal names (the round, the assigned analyst) come from the page that sent the act; they shape copy only. Strapi
 * enforces who may act and re-validates every input; nothing here is authorisation (T-17-43, T-17-44).
 */

const documentIdSchema = z.string().trim().min(1).max(255);
const roundNumberSchema = z.number().int().min(1).max(21);
const nameSchema = z.string().trim().min(1).max(255).nullable().optional();

const releaseInputSchema = z.object({
  assessmentId: documentIdSchema,
  requestId: documentIdSchema,
  /* Checked after trimming, below, so the field error is §3.2's own sentence. */
  message: z.string().optional(),
  /** The round this release opens, which U2 names. */
  roundNumber: roundNumberSchema,
  assignedAnalystName: nameSchema,
}).strict();

/* RiskOwnerNominationRequest: 1 to 200 pairs, each Risk named once, the owner an id or null. */
const nominationInputSchema = z.object({
  assessmentId: documentIdSchema,
  requestId: documentIdSchema,
  owners: z.array(z.object({ riskId: documentIdSchema, ownerId: documentIdSchema.nullable() }).strict())
    .min(1).max(200).refine((owners) => new Set(owners.map((owner) => owner.riskId)).size === owners.length),
  /** The person the pairs name, which U1 names; null for an Undo, which names several. */
  ownerName: nameSchema,
  /** The open round, which U1's RESPONSE_ROUND_OPEN names, when the page knows one. */
  roundNumber: roundNumberSchema.optional(),
}).strict();

const closeInputSchema = z.object({
  assessmentId: documentIdSchema,
  requestId: documentIdSchema,
  /** The open round, the one this act closes and U2 names. */
  roundNumber: roundNumberSchema,
  assignedAnalystName: nameSchema,
}).strict();

/** A closed round, and how many proposals of the submitted responses now await a decision; null when unread. */
export type ClosedRound = { round: ResponseRound; undecidedCount: number | null };

type Failure = { ok: false } & ResponseStageRefusal & { status?: number; reason?: TransportError['reason'] };

function failure(error: Pick<TransportError, 'status' | 'reason'> | undefined, copy: ResponseStageRefusal): Failure {
  return {
    ok: false,
    kind: copy.kind,
    ...(error?.status === undefined ? {} : { status: error.status }),
    ...(error?.reason === undefined ? {} : { reason: error.reason }),
    message: copy.message,
  };
}

const invalidInput = (): Failure => failure({ status: 400 }, { kind: 'blocked', message: 'This can’t be done in the assessment’s current state.' });

/*
 * Releasing, nominating and closing change the analyst's editor, the participants' page and lists (17-17, 17-18), the
 * request's page (its lifecycle and the Requestor's notice) and the review lists.
 */
function revalidateResponseStage(assessmentId: string, requestId: string): void {
  const encodedAssessment = encodeURIComponent(assessmentId);
  revalidatePath(`/app/review/assessments/${encodedAssessment}`);
  revalidatePath('/app/review/assessments');
  revalidatePath('/app/review/requests');
  revalidatePath(`/app/assessments/${encodedAssessment}`);
  revalidatePath('/app/assessments');
  revalidatePath(`/app/requests/${encodeURIComponent(requestId)}`);
  revalidatePath('/app');
}

/** The release-for-response requirements still outstanding, read again for U2's sentence; none when the read fails. */
async function freshOutstandingLabels(assessmentId: string): Promise<string[]> {
  const read = await getAnalystAssessment(assessmentId);
  return read.error || !read.data ? [] : outstandingLabels(read.data.releaseForResponseReadiness);
}

/** §3.2: releases the assessment for response, opening its next round with the optional message (D-09, D-13). */
export async function releaseForResponseAction(input: unknown): Promise<ResponseActionResult<ResponseRound>> {
  const parsed = releaseInputSchema.safeParse(input);
  if (!parsed.success) return invalidInput();
  const { assessmentId, assignedAnalystName, requestId, roundNumber } = parsed.data;
  const message = parsed.data.message?.trim() ?? '';
  if (message.length > RESPONSE_MESSAGE_MAX_LENGTH) return failure({ status: 400 }, { kind: 'field', message: MESSAGE_TOO_LONG });
  const result = await openResponseRound(assessmentId, message ? { message } : {});
  if (result.error) {
    const labels = result.error.reason === 'RELEASE_FOR_RESPONSE_NOT_READY' ? await freshOutstandingLabels(assessmentId) : [];
    return failure(result.error, releaseForResponseRefusal(result.error, { roundNumber, assignedAnalystName: assignedAnalystName ?? null, outstandingLabels: labels }));
  }
  revalidateResponseStage(assessmentId, requestId);
  return { ok: true, data: result.data };
}

/**
 * §2.2 and §2.3 (D-17, D-19, D-20): sets each named Risk's owner in one transaction, or sends the previous owners back
 * (Undo). Strapi refuses the request's assigned analyst, an ineligible person, an open round and a named owner (17-05,
 * 17-06, 17-09); the refusal reads family U1.
 */
export async function nominateRiskOwnersAction(input: unknown): Promise<ResponseActionResult<RiskOwnerNominationResult>> {
  const parsed = nominationInputSchema.safeParse(input);
  if (!parsed.success) return failure({ status: 400 }, riskOwnerRefusal({ status: 400 }));
  const { assessmentId, owners, ownerName, requestId, roundNumber } = parsed.data;
  const result = await nominateRiskOwners(assessmentId, owners);
  if (result.error) return failure(result.error, riskOwnerRefusal(result.error, { ownerName: ownerName ?? null, roundNumber: roundNumber ?? null }));
  revalidateResponseStage(assessmentId, requestId);
  return { ok: true, data: result.data };
}

/**
 * §4.2 (D-12): closes the open round, ending every outstanding participant's turn in it, and reads how many proposals
 * now await the analyst's decision for the toast; a failed read only leaves the count out.
 */
export async function closeResponseRoundAction(input: unknown): Promise<ResponseActionResult<ClosedRound>> {
  const parsed = closeInputSchema.safeParse(input);
  if (!parsed.success) return invalidInput();
  const { assessmentId, assignedAnalystName, requestId, roundNumber } = parsed.data;
  const result = await closeResponseRound(assessmentId, roundNumber);
  if (result.error) return failure(result.error, closeResponseRoundRefusal(result.error, { roundNumber, assignedAnalystName: assignedAnalystName ?? null }));
  revalidateResponseStage(assessmentId, requestId);
  const read = await getAnalystAssessment(assessmentId);
  return { ok: true, data: { round: result.data, undecidedCount: read.error || !read.data ? null : read.data.responseRounds.undecidedCount } };
}

/* ---- 17-16 (17-UI-SPEC §8, §9; D-36, D-38, D-39): the rounds read and the decision batch ---- */

const readRoundsInputSchema = z.object({ assessmentId: documentIdSchema }).strict();

/** A read that failed: its status and reason only; the editor keeps what it shows and says the page may be out of date. */
export type ResponseReadResult<T> = { ok: true; data: T } | { ok: false; status?: number; reason?: TransportError['reason'] };

/** §8.1 (D-36): every response round of the assessment, newest first, with the responses submitted in it. */
export async function readResponseRoundsAction(input: unknown): Promise<ResponseReadResult<ResponseRoundsView>> {
  const parsed = readRoundsInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, status: 400 };
  const result = await listResponseRounds(parsed.data.assessmentId);
  if (result.error || !result.data) {
    return {
      ok: false,
      ...(result.error?.status === undefined ? {} : { status: result.error.status }),
      ...(result.error?.reason === undefined ? {} : { reason: result.error.reason }),
    };
  }
  return { ok: true, data: result.data };
}

const decisionInputSchema = z.object({
  itemId: documentIdSchema,
  action: z.enum(['accept', 'reject', 'restore']),
  accept: z.object({
    controlId: documentIdSchema.optional(),
    controlStatus: z.enum(['Existing', 'Planned']).optional(),
    ownerId: documentIdSchema.nullable().optional(),
    dueDate: z.iso.date().nullable().optional(),
    evidence: z.string().trim().min(1).max(2_000).nullable().optional(),
    effectivenessRating: z.enum(['Effective', 'Partially Effective', 'Ineffective', 'Not Assessed']).optional(),
  }).strict().optional(),
  /* Checked after trimming, below, so the field error is §9.2's own sentence. */
  reason: z.string().max(2_000).optional(),
}).strict();

const decideInputSchema = z.object({
  assessmentId: documentIdSchema,
  requestId: documentIdSchema,
  /* ResponseDecisionRequest: 1 to 200 decisions, each item named once. */
  decisions: z.array(decisionInputSchema).min(1).max(200).refine((decisions) => new Set(decisions.map((decision) => decision.itemId)).size === decisions.length),
  /** The Risk the decisions are on, which U4 names. */
  riskNumber: z.string().trim().min(1).max(255).optional(),
  /** The open round, which U4's RESPONSE_ROUND_OPEN names, when the page knows one. */
  roundNumber: roundNumberSchema.optional(),
  /** The act the person took, which picks U4's sentence. */
  act: z.enum(['add', 'owner', 'reject', 'undo']).optional(),
  /** The library control the decision names, the person a proposed owner names, and what an Undo takes back (U4). */
  controlLabel: z.string().trim().min(1).max(520).optional(),
  ownerName: nameSchema,
  undo: z.enum(['control', 'owner', 'rejection']).optional(),
}).strict();

/**
 * §9 (D-38, D-39): one batch of decisions on the submitted responses: Add to {risk number}, Make {name} risk owner,
 * Reject, Reject remaining, and Undo (restore). Strapi refuses a decision while a round is open, from a named owner and
 * on a decided item (17-13); the refusal reads family U4.
 */
export async function decideResponseItemsAction(input: unknown): Promise<ResponseActionResult<ResponseDecisionResult>> {
  const parsed = decideInputSchema.safeParse(input);
  if (!parsed.success) return failure({ status: 400 }, responseDecisionRefusal({ status: 400 }));
  const { act, assessmentId, controlLabel, ownerName, requestId, riskNumber, roundNumber, undo } = parsed.data;
  const decisions: ResponseDecision[] = [];
  for (const decision of parsed.data.decisions) {
    const reason = decision.reason?.trim() ?? '';
    if (reason.length > 500) return failure({ status: 400 }, responseDecisionRefusal({ status: 400 }, { act: decision.action === 'reject' ? 'reject' : 'add' }));
    if (decision.action === 'reject' && reason.length === 0) return failure({ status: 400 }, { kind: 'field', message: REJECT_REASON_REQUIRED });
    decisions.push({ itemId: decision.itemId, action: decision.action, ...(decision.accept ? { accept: decision.accept } : {}), ...(reason ? { reason } : {}) });
  }
  const result = await decideResponseItems(assessmentId, decisions);
  if (result.error || !result.data) return failure(result.error ?? undefined, responseDecisionRefusal(result.error ?? {}, {
    act,
    riskNumber: riskNumber ?? null,
    roundNumber: roundNumber ?? null,
    controlLabel: controlLabel ?? null,
    ownerName: ownerName ?? null,
    ...(undo ? { undo } : {}),
  }));
  revalidateResponseStage(assessmentId, requestId);
  return { ok: true, data: result.data };
}

/* ---- 17-17 (17-UI-SPEC §6.3, §6.4, §7.4, §13 U3; D-31, D-34, D-35): the participant's own response ---- */

const expectedSavedAtSchema = z.iso.datetime({ offset: true }).nullable();

const saveInputSchema = z.object({
  assessmentId: documentIdSchema,
  /** The round the response belongs to, which U3 names. */
  roundNumber: roundNumberSchema,
  expectedSavedAt: expectedSavedAtSchema,
  draft: responseDraftSchema,
}).strict();

const submitInputSchema = z.object({
  assessmentId: documentIdSchema,
  roundNumber: roundNumberSchema,
  expectedSavedAt: expectedSavedAtSchema,
}).strict();

/* A submission changes the participant's and the analyst's pages and the lists that count awaited responses. */
function revalidateMyResponse(assessmentId: string): void {
  const encodedAssessment = encodeURIComponent(assessmentId);
  revalidatePath(`/app/assessments/${encodedAssessment}`);
  revalidatePath(`/app/review/assessments/${encodedAssessment}`);
  revalidatePath('/app/assessments');
  revalidatePath('/app/review/assessments');
  revalidatePath('/app');
}

/**
 * §7.4 (D-31): saves the whole draft against the savedAt the page last read; a save never fails for being incomplete.
 * Strapi refuses a draft saved elsewhere since (RESPONSE_CHANGED), a closed round and a Risk the person may not respond
 * on (17-11); the refusal reads family U3. A save leaves the pages as they are: the autosave holds the latest savedAt, and
 * the page reads the response again when it next renders.
 */
export async function saveMyResponseAction(input: unknown): Promise<ResponseActionResult<MyResponse>> {
  const parsed = saveInputSchema.safeParse(input);
  if (!parsed.success) return failure({ status: 400 }, myResponseRefusal({ status: 400 }, { act: 'save' }));
  const { assessmentId, draft, expectedSavedAt, roundNumber } = parsed.data;
  const result = await saveMyResponse(assessmentId, { expectedSavedAt, draft, roundNumber });
  if (result.error || !result.data) return failure(result.error ?? undefined, myResponseRefusal(result.error ?? {}, { act: 'save', roundNumber }));
  return { ok: true, data: result.data };
}

/**
 * WD-05: the participant's own response, read again once when a save is refused as RESPONSE_CHANGED after an earlier
 * save's answer was lost, so the autosave can tell its own committed save from another tab's.
 */
export async function readMyResponseAction(input: unknown): Promise<ResponseReadResult<MyResponse>> {
  const parsed = readRoundsInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, status: 400 };
  const result = await getMyResponse(parsed.data.assessmentId);
  if (result.error || !result.data) {
    return {
      ok: false,
      ...(result.error?.status === undefined ? {} : { status: result.error.status }),
      ...(result.error?.reason === undefined ? {} : { reason: result.error.reason }),
    };
  }
  return { ok: true, data: result.data };
}

/** A refused submission: U3's sentence, with what the response still needs when it is incomplete (§6.4). */
export type SubmitMyResponseResult = { ok: true; data: MyResponse } | ({ ok: false } & ResponseRefusal & { issues?: readonly ResponseIssue[] });

/** §6.4 (D-31, D-35): submits the draft saved at `expectedSavedAt`; the server checks completeness again. */
export async function submitMyResponseAction(input: unknown): Promise<SubmitMyResponseResult> {
  const parsed = submitInputSchema.safeParse(input);
  if (!parsed.success) return failure({ status: 400 }, myResponseRefusal({ status: 400 }, { act: 'submit' }));
  const { assessmentId, expectedSavedAt, roundNumber } = parsed.data;
  const result = await submitMyResponse(assessmentId, { expectedSavedAt, roundNumber });
  if (result.error || !result.data) {
    const issues = result.issues;
    const refused = failure(result.error ?? undefined, myResponseRefusal(result.error ?? {}, { act: 'submit', roundNumber, ...(issues ? { issueCount: issues.length } : {}) }));
    return issues ? { ...refused, issues } : refused;
  }
  revalidateMyResponse(assessmentId);
  return { ok: true, data: result.data };
}
