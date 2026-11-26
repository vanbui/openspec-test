'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import type { ConflictReason } from '@/lib/api/conflict-reasons';
import { contestRefusal, type ContestRefusalContext } from '@/lib/api/refusal-copy';
import type { TransportError } from '@/lib/api/transport/server-client';

import type { AcceptanceRound } from '@/features/review/review-domain';

import { contestAnswerError, contestReasonError, contestReplyError, sendBackMessageError } from './contest-domain';
import { contestTargetInputSchema, type ContestEntry, type ContestPointDetail, type ContestPointList } from './contest-schema';
import {
  answerContestPoint,
  getContestPoint,
  listContestPoints,
  raiseContestPoint,
  replyToContestPoint,
  resolveContestPoint,
  returnAcceptanceRound,
  undoContestPointAct,
  withdrawContestPoint,
} from './contest-service';

/*
 * Phase 17.2 (17.2-10; D-02, D-04 to D-11, D-19; 17.2-UI-SPEC §3 to §6, §12): the contest point Server Actions, one per
 * user act and one per read a client panel loads on demand. Each validates its input with a closed schema and calls one
 * typed service operation once. A refusal returns its kind, family W sentence and closed reason, never the served
 * message. The names, numbers and labels a refusal names come from the page that sent the act; they shape copy only.
 * Strapi enforces who may act and re-validates every input; nothing here is authorisation (T-17.2-31, T-17.2-32).
 */

export type ContestActionRefusal = {
  /** `field`: the person's input to fix; `blocked`: a change elsewhere or a refresh resolves it; `retryable`: try again. */
  kind: 'field' | 'blocked' | 'retryable';
  message: string;
  /** The closed-list rule Strapi named; never Strapi's message. */
  reason?: ConflictReason;
};

export type ContestActionResult<T> = { ok: true; data: T } | { ok: false; refusal: ContestActionRefusal };

const documentIdSchema = z.string().trim().min(1).max(255);
const roundNumberSchema = z.number().int().min(1).max(20);
const labelSchema = z.string().trim().min(1).max(600).nullable().optional();

const raiseInputSchema = z.object({
  assessmentId: documentIdSchema,
  roundNumber: roundNumberSchema,
  /* The contract's ContestTargetInput, closed. */
  target: contestTargetInputSchema,
  /* Checked after trimming, below, so the field error is §3.2's own sentence. */
  reason: z.string(),
  followsUpPointNumber: z.number().int().min(1).nullable().optional(),
  /** The target as the form named it, which W1's 404 names. */
  targetLabel: labelSchema,
}).strict();

const pointNumberSchema = z.number().int().min(1);
const sequenceSchema = z.number().int().min(0);
const nameSchema = z.string().max(255).nullable().optional();

const pointInput = { assessmentId: documentIdSchema, pointNumber: pointNumberSchema, expectedSequence: sequenceSchema };
const replyInputSchema = z.object({ ...pointInput, body: z.string() }).strict();
const answerInputSchema = z.object({
  ...pointInput,
  outcome: z.enum(['changed', 'kept']),
  body: z.string(),
  /** The open acceptance round the page shows, which W2's ACCEPTANCE_ROUND_OPEN names. */
  roundNumber: roundNumberSchema.nullable().optional(),
}).strict();
/** The raiser's name, as the page shows it, which W2's CONTEST_POINT_NOT_RAISER names (or its nameless form). */
const resolveInputSchema = z.object({ ...pointInput, raiserName: nameSchema }).strict();
const withdrawInputSchema = z.object({ ...pointInput, viaUndo: z.boolean().optional(), raiserName: nameSchema }).strict();
/* An undo names the resolution or withdrawal it undoes, at sequence 1 or more (ContestUndoRequest; WD-04); the raise's Undo is a withdraw at 0. */
const undoInputSchema = z.object({ ...pointInput, expectedSequence: z.number().int().min(1), undoing: z.enum(['resolved', 'withdrawn']), raiserName: nameSchema }).strict();
const sendBackInputSchema = z.object({
  assessmentId: documentIdSchema,
  roundNumber: roundNumberSchema,
  /* Checked after trimming, below, so the field error is §6.2's own sentence; blank is no message. */
  message: z.string().nullable().optional(),
}).strict();
const listInputSchema = z.object({
  assessmentId: documentIdSchema,
  filter: z.object({
    points: z.enum(['open', 'answered', 'closed', 'all']).optional(),
    round: roundNumberSchema.optional(),
    riskId: documentIdSchema.optional(),
    target: z.string().trim().min(1).max(600).optional(),
    mine: z.boolean().optional(),
    page: z.number().int().min(1).optional(),
    pageSize: z.number().int().min(1).max(100).optional(),
  }).strict().optional(),
}).strict();
const pointReadInputSchema = z.object({
  assessmentId: documentIdSchema,
  pointNumber: pointNumberSchema,
  entriesBefore: z.number().int().min(1).optional(),
  entriesPageSize: z.number().int().min(1).max(50).optional(),
}).strict();

/* 10 §10.2's fallback, for input no form sends: trying again cannot help. */
const FALLBACK = 'This can’t be done in the assessment’s current state.';

/*
 * 17.1 V4's gone assessment, which the acts' 404 reads too (17.2-UI-SPEC pilot amendment 8, R5; WD-05), so one panel never
 * shows two sentences for one fact; and the assessment service's unavailable line, which a refused read shows.
 */
const GONE = 'This risk assessment is no longer available to you.';
const UNAVAILABLE = 'The assessment service is unavailable. Please try again later.';

const invalidInput = <T>(): ContestActionResult<T> => ({ ok: false, refusal: { kind: 'blocked', message: FALLBACK } });
const fieldError = <T>(message: string): ContestActionResult<T> => ({ ok: false, refusal: { kind: 'field', message } });

/** A refused service call: family W's sentence and kind for the act, with the served closed reason kept. */
function refused<T>(error: Pick<TransportError, 'status' | 'reason' | 'contestLimit'> | null, context: ContestRefusalContext): ContestActionResult<T> {
  /* CONTEST_POINT_LIMIT reads by the bound Strapi served (pilot amendment 5). */
  const { kind, message } = contestRefusal(error?.reason, error?.status, { ...context, limit: error?.contestLimit ?? null });
  return { ok: false, refusal: { kind, message, ...(error?.reason === undefined ? {} : { reason: error.reason }) } };
}

/*
 * A contest act changes both assessment pages and both history routes, and the counts the lists and Homes show
 * (D-16): the participants' and the analyst's assessment pages and lists, their history routes and Home, and the
 * request pages, whose next action reads the open points and a returned round (17.2-06), the analyst's request page
 * and the review queue among them (§11's `Requires attention` after a send back; WD-08). An action names no request,
 * so every request page is revalidated by its route pattern (revalidatePath's 'page' type).
 */
function revalidateContest(assessmentId: string): void {
  const id = encodeURIComponent(assessmentId);
  revalidatePath(`/app/assessments/${id}`);
  revalidatePath(`/app/review/assessments/${id}`);
  revalidatePath(`/app/assessments/${id}/history`);
  revalidatePath(`/app/review/assessments/${id}/history`);
  revalidatePath('/app/assessments');
  revalidatePath('/app/review/assessments');
  revalidatePath('/app');
  revalidatePath('/app/requests/[documentId]', 'page');
  revalidatePath('/app/review/requests/[documentId]', 'page');
  revalidatePath('/app/review/requests');
}

/*
 * Contest text as Strapi parses it (17.2-PLAN-CHECK ruling 41, R2; the record's amendment of 2026-11-18; BC-02): CR and
 * CRLF become LF, then the text is trimmed; a C0 control other than tab and LF is refused before any service call, and
 * before the empty and length checks, so the sentence names the actual fault; the bounds count the normalised text, and
 * the normalised text is what is sent. The refusal is the field's own sentence, kind `field`, in Phase 13's form for notes
 * (17.2-UI-SPEC pilot amendment 9; ruling 42); the form keeps the typed text (D-05). The sentences live only in this
 * 'use server' module, unexported, so no client route carries them. Strapi's 400 for the same input still reads the act's
 * family W sentence, through `refused`.
 */
const CONTEST_TEXT_CONTROL = /[\u0000-\u0008\u000b-\u001f]/;
const normalisedContestText = (value: string): string => value.replace(/\r\n?/g, '\n').trim();
const HIDDEN_CHARACTERS = {
  reason: 'Remove the hidden formatting characters from the reason, then raise the point.',
  reply: 'Remove the hidden formatting characters from the reply, then post it.',
  answer: 'Remove the hidden formatting characters from the answer, then post it.',
  message: 'Remove the hidden formatting characters from the message, then send it back.',
} as const;

/** §3.2: raises a contest point in the open acceptance round (D-04, D-06); the raise's Undo is withdrawContestPointAction's viaUndo. */
export async function raiseContestPointAction(input: unknown): Promise<ContestActionResult<ContestPointDetail>> {
  const parsed = raiseInputSchema.safeParse(input);
  if (!parsed.success) return invalidInput();
  const { assessmentId, followsUpPointNumber, reason, roundNumber, target, targetLabel } = parsed.data;
  const text = normalisedContestText(reason);
  if (CONTEST_TEXT_CONTROL.test(text)) return fieldError(HIDDEN_CHARACTERS.reason);
  const error = contestReasonError(text);
  if (error) return fieldError(error);
  const result = await raiseContestPoint(assessmentId, {
    roundNumber,
    target,
    reason: text,
    ...(followsUpPointNumber === undefined ? {} : { followsUpPointNumber }),
  });
  if (result.error || !result.data) return refused(result.error, { act: 'raise', roundNumber, targetLabel: targetLabel ?? null });
  revalidateContest(assessmentId);
  return { ok: true, data: result.data };
}

/** A refused read a client panel loaded: gone, refused, or the service unavailable. */
function readRefused<T>(error: Pick<TransportError, 'status' | 'reason'> | null): ContestActionResult<T> {
  const status = error?.status;
  if (status === 404) return { ok: false, refusal: { kind: 'blocked', message: GONE } };
  if (status === 400 || status === 403 || status === 409) return { ok: false, refusal: { kind: 'blocked', message: FALLBACK } };
  return { ok: false, refusal: { kind: 'retryable', message: UNAVAILABLE } };
}

/*
 * CONTEST_POINT_CLOSED names no status, so W2's `Point {k} is {resolved|withdrawn}` reads the point again for how it
 * closed; when that read fails the sentence reads 10 §10.2's fallback.
 */
async function closedAs(assessmentId: string, pointNumber: number, reason: ConflictReason | undefined): Promise<'resolved' | 'withdrawn' | null> {
  if (reason !== 'CONTEST_POINT_CLOSED') return null;
  const read = await getContestPoint(assessmentId, pointNumber, { entriesPageSize: 1 });
  const status = read.data?.status;
  return status === 'resolved' || status === 'withdrawn' ? status : null;
}

/** §4: the points panel's page of points, read on demand with its filter (D-16). A read: it revalidates nothing. */
export async function loadContestPointsAction(input: unknown): Promise<ContestActionResult<ContestPointList>> {
  const parsed = listInputSchema.safeParse(input);
  if (!parsed.success) return invalidInput();
  const result = await listContestPoints(parsed.data.assessmentId, parsed.data.filter ?? {});
  if (result.error || !result.data) return readRefused(result.error);
  return { ok: true, data: result.data };
}

/** §5: one point with a page of its thread, read on demand when its sheet opens or pages back (D-05). */
export async function loadContestPointAction(input: unknown): Promise<ContestActionResult<ContestPointDetail>> {
  const parsed = pointReadInputSchema.safeParse(input);
  if (!parsed.success) return invalidInput();
  const { assessmentId, pointNumber, ...page } = parsed.data;
  const result = await getContestPoint(assessmentId, pointNumber, page);
  if (result.error || !result.data) return readRefused(result.error);
  return { ok: true, data: result.data };
}

/** §5.3: posts a reply as the last entry the person saw (D-07). The text stays with the composer on any refusal. */
export async function replyToContestPointAction(input: unknown): Promise<ContestActionResult<ContestEntry>> {
  const parsed = replyInputSchema.safeParse(input);
  if (!parsed.success) return invalidInput();
  const { assessmentId, body, expectedSequence, pointNumber } = parsed.data;
  const text = normalisedContestText(body);
  if (CONTEST_TEXT_CONTROL.test(text)) return fieldError(HIDDEN_CHARACTERS.reply);
  const error = contestReplyError(text);
  if (error) return fieldError(error);
  const result = await replyToContestPoint(assessmentId, pointNumber, { body: text, expectedSequence });
  if (result.error || !result.data) {
    return refused(result.error, { act: 'reply', pointNumber, pointStatus: await closedAs(assessmentId, pointNumber, result.error?.reason) });
  }
  revalidateContest(assessmentId);
  return { ok: true, data: result.data };
}

/** §5.4: the analyst's answer, Changed or Kept (D-08). The text stays with the form on any refusal. */
export async function answerContestPointAction(input: unknown): Promise<ContestActionResult<ContestEntry>> {
  const parsed = answerInputSchema.safeParse(input);
  if (!parsed.success) return invalidInput();
  const { assessmentId, body, expectedSequence, outcome, pointNumber, roundNumber } = parsed.data;
  const text = normalisedContestText(body);
  if (CONTEST_TEXT_CONTROL.test(text)) return fieldError(HIDDEN_CHARACTERS.answer);
  const error = contestAnswerError(outcome, text);
  if (error) return fieldError(error);
  const result = await answerContestPoint(assessmentId, pointNumber, { outcome, body: text, expectedSequence });
  if (result.error || !result.data) {
    return refused(result.error, { act: 'answer', pointNumber, roundNumber: roundNumber ?? null, pointStatus: await closedAs(assessmentId, pointNumber, result.error?.reason) });
  }
  revalidateContest(assessmentId);
  return { ok: true, data: result.data };
}

/** §5.5: the raiser resolves an answered point (D-09). */
export async function resolveContestPointAction(input: unknown): Promise<ContestActionResult<ContestPointDetail>> {
  const parsed = resolveInputSchema.safeParse(input);
  if (!parsed.success) return invalidInput();
  const { assessmentId, expectedSequence, pointNumber, raiserName } = parsed.data;
  const result = await resolveContestPoint(assessmentId, pointNumber, { expectedSequence });
  if (result.error || !result.data) return refused(result.error, { act: 'resolve', pointNumber, raiserName: raiserName ?? null });
  revalidateContest(assessmentId);
  return { ok: true, data: result.data };
}

/** §5.5 and §3.2's Undo: the raiser withdraws a point; with viaUndo it is the raise's Undo, at sequence 0 (D-06, D-09). */
export async function withdrawContestPointAction(input: unknown): Promise<ContestActionResult<ContestPointDetail>> {
  const parsed = withdrawInputSchema.safeParse(input);
  if (!parsed.success) return invalidInput();
  const { assessmentId, expectedSequence, pointNumber, raiserName, viaUndo } = parsed.data;
  const result = await withdrawContestPoint(assessmentId, pointNumber, { expectedSequence, ...(viaUndo === undefined ? {} : { viaUndo }) });
  if (result.error || !result.data) return refused(result.error, { act: 'withdraw', pointNumber, raiserName: raiserName ?? null, viaUndo: viaUndo === true });
  revalidateContest(assessmentId);
  return { ok: true, data: result.data };
}

/** §5.5's toast Undo: undoes the raiser's own resolution or withdrawal while the server's window lasts (D-09). */
export async function undoContestPointAction(input: unknown): Promise<ContestActionResult<ContestPointDetail>> {
  const parsed = undoInputSchema.safeParse(input);
  if (!parsed.success) return invalidInput();
  const { assessmentId, expectedSequence, pointNumber, raiserName, undoing } = parsed.data;
  const result = await undoContestPointAct(assessmentId, pointNumber, { expectedSequence });
  if (result.error || !result.data) return refused(result.error, { act: 'undo', pointNumber, undoneKind: undoing, raiserName: raiserName ?? null });
  revalidateContest(assessmentId);
  return { ok: true, data: result.data };
}

/** §6.2: a risk owner or executive approver sends the open round back with an optional message (D-11). No Undo. */
export async function sendBackAction(input: unknown): Promise<ContestActionResult<AcceptanceRound>> {
  const parsed = sendBackInputSchema.safeParse(input);
  if (!parsed.success) return invalidInput();
  const { assessmentId, message, roundNumber } = parsed.data;
  const text = normalisedContestText(message ?? '');
  if (CONTEST_TEXT_CONTROL.test(text)) return fieldError(HIDDEN_CHARACTERS.message);
  const error = sendBackMessageError(text);
  if (error) return fieldError(error);
  const result = await returnAcceptanceRound(assessmentId, roundNumber, text ? { message: text } : {});
  if (result.error || !result.data) return refused(result.error, { act: 'send-back', roundNumber });
  revalidateContest(assessmentId);
  return { ok: true, data: result.data };
}
