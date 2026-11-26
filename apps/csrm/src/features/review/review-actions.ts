'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { getAnalystAssessment } from '@/features/assessments/assessment-service';
import { reviewRefusal, type ReviewAct, type ReviewRefusalFacts } from '@/lib/api/refusal-copy';
import type { TransportError } from '@/lib/api/transport/server-client';

import {
  outstandingReadinessLabels,
  submitMessageError,
  type AcceptanceRound,
  type AssessmentReviewState,
  type ReviewActionResult,
  type ReviewPerson,
  type ReviewRefusalResult,
} from './review-domain';
import { approveAsPeer, listPeerApprovers, markReviewed, setPeerApprover, submitFinalAssessment, undoReview } from './review-service';

/*
 * The Server Actions for the review and the submission (Phase 17.1 D-05 to D-14, D-21; 17.1-UI-SPEC §2, §3): one per
 * user act, each validating its input with a closed schema and calling one typed service operation once. A refusal
 * returns its kind, closed reason and family V sentence, never the served message. An act that changes something
 * revalidates the analyst's and the participants' assessment pages and the request's page. The names and numbers a
 * refusal names come from the page that sent the act; they shape copy only. Strapi enforces who may act and
 * re-validates every input; nothing here is authorisation (T-17.1-48, T-17.1-49).
 */

const documentIdSchema = z.string().trim().min(1).max(255);
const nameSchema = z.string().trim().min(1).max(255).nullable().optional();
const instantSchema = z.iso.datetime({ offset: true });
const personIdSchema = z.string().trim().min(1).max(255).nullable();

const markInputSchema = z.object({ assessmentId: documentIdSchema, requestId: documentIdSchema, assignedAnalystName: nameSchema }).strict();
const undoInputSchema = z.object({ assessmentId: documentIdSchema, requestId: documentIdSchema, reviewedAt: instantSchema }).strict();
const listInputSchema = z.object({ assessmentId: documentIdSchema, search: z.string().max(100).optional() }).strict();
const askInputSchema = z.object({
  assessmentId: documentIdSchema,
  requestId: documentIdSchema,
  approverId: personIdSchema,
  expectedApproverId: personIdSchema,
  /** The colleague the ask names, which V1 names; for an Undo, the colleague it withdraws. */
  approverName: nameSchema,
  assignedAnalystName: nameSchema,
}).strict();
const approveInputSchema = z.object({
  assessmentId: documentIdSchema,
  requestId: documentIdSchema,
  reviewedAt: instantSchema,
  assignedAnalystName: nameSchema,
  /** The colleague asked to approve, whom V1's NOT_PEER_APPROVER names. */
  approverName: nameSchema,
}).strict();
const submitInputSchema = z.object({
  assessmentId: documentIdSchema,
  requestId: documentIdSchema,
  /* Checked after trimming, below, so the field error is §2.4's own sentence. */
  message: z.string().optional(),
  /** The round this submission opens, which V3 names. */
  roundNumber: z.number().int().min(1).max(21).optional(),
  assignedAnalystName: nameSchema,
}).strict();


function failure(error: Pick<TransportError, 'status' | 'reason'> | undefined, copy: { kind: ReviewRefusalResult['kind']; message: string }): ReviewRefusalResult {
  return {
    ok: false,
    kind: copy.kind,
    ...(error?.status === undefined ? {} : { status: error.status }),
    ...(error?.reason === undefined ? {} : { reason: error.reason }),
    message: copy.message,
  };
}

const invalidInput = (): ReviewRefusalResult => failure({ status: 400 }, { kind: 'blocked', message: 'This can’t be done in the assessment’s current state.' });

/* The review and the submission change the analyst's editor, the participants' page and lists, the request's page and Home. */
function revalidateReview(assessmentId: string, requestId: string): void {
  const encodedAssessment = encodeURIComponent(assessmentId);
  revalidatePath(`/app/review/assessments/${encodedAssessment}`);
  revalidatePath('/app/review/assessments');
  revalidatePath(`/app/assessments/${encodedAssessment}`);
  revalidatePath('/app/assessments');
  revalidatePath(`/app/requests/${encodeURIComponent(requestId)}`);
  revalidatePath('/app');
}

/** The readiness requirements still outstanding, read again for V1's and V3's sentence; none when the read fails. */
async function freshOutstandingLabels(assessmentId: string, forReview: boolean): Promise<string[]> {
  const read = await getAnalystAssessment(assessmentId);
  return read.error || !read.data ? [] : outstandingReadinessLabels(read.data.submissionReadiness, { forReview });
}

/** The refusal of one act, with V1's or V3's outstanding labels read again when the server found it not ready. */
async function refused(act: ReviewAct, assessmentId: string, error: TransportError | null, facts: ReviewRefusalFacts): Promise<ReviewRefusalResult> {
  const notReady = error?.reason === 'REVIEW_NOT_READY' || error?.reason === 'SUBMISSION_NOT_READY';
  const outstandingLabels = notReady ? await freshOutstandingLabels(assessmentId, error?.reason === 'REVIEW_NOT_READY') : undefined;
  return failure(error ?? undefined, reviewRefusal(act, { ...(error?.status === undefined ? {} : { status: error.status }), ...(error?.reason === undefined ? {} : { reason: error.reason }) }, { ...facts, ...(outstandingLabels ? { outstandingLabels } : {}) }));
}

/** §2.1: marks the assessment reviewed (D-05). */
export async function markReviewedAction(input: unknown): Promise<ReviewActionResult<AssessmentReviewState>> {
  const parsed = markInputSchema.safeParse(input);
  if (!parsed.success) return invalidInput();
  const { assessmentId, assignedAnalystName, requestId } = parsed.data;
  const result = await markReviewed(assessmentId);
  if (result.error || !result.data) return refused('mark-reviewed', assessmentId, result.error, { assignedAnalystName: assignedAnalystName ?? null });
  revalidateReview(assessmentId, requestId);
  return { ok: true, data: result.data };
}

/** §2.1's Undo: withdraws the review recorded at `reviewedAt` (D-06). */
export async function undoReviewAction(input: unknown): Promise<ReviewActionResult<AssessmentReviewState>> {
  const parsed = undoInputSchema.safeParse(input);
  if (!parsed.success) return invalidInput();
  const { assessmentId, requestId, reviewedAt } = parsed.data;
  const result = await undoReview(assessmentId, reviewedAt);
  if (result.error || !result.data) return refused('undo-review', assessmentId, result.error, {});
  revalidateReview(assessmentId, requestId);
  return { ok: true, data: result.data };
}

/** §2.3's picker: the colleagues who may approve, searched by part of a display name (D-12). */
export async function listPeerApproversAction(input: unknown): Promise<ReviewActionResult<ReviewPerson[]>> {
  const parsed = listInputSchema.safeParse(input);
  if (!parsed.success) return invalidInput();
  const result = await listPeerApprovers(parsed.data.assessmentId, parsed.data.search);
  if (result.error || !result.data) return refused('ask-peer', parsed.data.assessmentId, result.error, {});
  return { ok: true, data: result.data };
}

/** §2.3: asks a colleague to approve the current review, or nobody (the ask's Undo), against the colleague last seen (D-11, D-13). */
export async function setPeerApproverAction(input: unknown): Promise<ReviewActionResult<AssessmentReviewState>> {
  const parsed = askInputSchema.safeParse(input);
  if (!parsed.success) return invalidInput();
  const { approverId, approverName, assessmentId, assignedAnalystName, expectedApproverId, requestId } = parsed.data;
  const result = await setPeerApprover(assessmentId, { approverId, expectedApproverId });
  if (result.error || !result.data) {
    return refused(approverId === null ? 'undo-ask' : 'ask-peer', assessmentId, result.error, { assignedAnalystName: assignedAnalystName ?? null, approverName: approverName ?? null });
  }
  revalidateReview(assessmentId, requestId);
  return { ok: true, data: result.data };
}

/** §3: approves the review recorded at `reviewedAt` as the named second Security Analyst (D-12, D-14). */
export async function approveAsPeerAction(input: unknown): Promise<ReviewActionResult<AssessmentReviewState>> {
  const parsed = approveInputSchema.safeParse(input);
  if (!parsed.success) return invalidInput();
  const { approverName, assessmentId, assignedAnalystName, requestId, reviewedAt } = parsed.data;
  const result = await approveAsPeer(assessmentId, reviewedAt);
  if (result.error || !result.data) return refused('approve', assessmentId, result.error, { assignedAnalystName: assignedAnalystName ?? null, approverName: approverName ?? null });
  revalidateReview(assessmentId, requestId);
  return { ok: true, data: result.data };
}

/** §2.4: submits the final assessment, opening its next acceptance round with the optional message (D-21). */
export async function submitFinalAssessmentAction(input: unknown): Promise<ReviewActionResult<AcceptanceRound>> {
  const parsed = submitInputSchema.safeParse(input);
  if (!parsed.success) return invalidInput();
  const { assessmentId, assignedAnalystName, requestId, roundNumber } = parsed.data;
  const message = parsed.data.message?.trim() ?? '';
  /* Code review WD-08: §2.4's limit and its sentence live once, in the review domain. */
  const tooLong = submitMessageError(message);
  if (tooLong) return failure({ status: 400 }, { kind: 'field', message: tooLong });
  const result = await submitFinalAssessment(assessmentId, message ? { message } : {});
  if (result.error || !result.data) return refused('submit', assessmentId, result.error, { assignedAnalystName: assignedAnalystName ?? null, roundNumber: roundNumber ?? null });
  revalidateReview(assessmentId, requestId);
  return { ok: true, data: result.data };
}
