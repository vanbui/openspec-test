'use server';

import { z } from 'zod';

import type { ConflictReason } from '../../lib/api/conflict-reasons';
import { addProgressNote, changeTreatment, reviewDecision, completeTreatment, reopenTreatment, setTreatmentProgress, type TreatmentActResult } from './treatment-service';
import type { ProgressNote } from './treatment-schema';
import type { TrackingFacts } from './treatment-domain';
import { revalidateTreatmentSurfaces } from './treatment-revalidation';

/*
 * Phase 20 (20-16; D-08, D-10, D-13): the owner page's treatment acts as Server Actions. Input is validated with closed
 * schemas before Strapi is called; Strapi authorises each act and the answer is carried back as a typed result, with the
 * current facts on TREATMENT_CHANGED. The page is revalidated after a change, so a reload reads the server's facts.
 */
export type TreatmentActionResult =
  | { ok: true; data: TrackingFacts }
  | { ok: false; status?: number; reason?: ConflictReason; current?: TrackingFacts };

const riskIdSchema = z.string().trim().min(1).max(255);
const progressSchema = z.enum(['Not Started', 'In Progress', 'Complete']);

const progressInputSchema = z.object({
  riskId: riskIdSchema,
  progress: z.enum(['Not Started', 'In Progress']),
  base: z.object({ progress: progressSchema }).strict(),
}).strict();

const completionInputSchema = z.object({
  riskId: riskIdSchema,
  evidenceStatement: z.string(),
  base: z.object({ progress: progressSchema }).strict(),
}).strict();

const reopenInputSchema = z.object({
  riskId: riskIdSchema,
  reason: z.string().optional(),
  undo: z.literal(true).optional(),
  base: z.object({ completedAt: z.string().min(1).max(64).nullable() }).strict(),
}).strict();

function settle(riskId: string, result: TreatmentActResult): TreatmentActionResult {
  if (result.error === null) {
    revalidateTreatmentSurfaces(riskId);
    return { ok: true, data: result.data };
  }
  return {
    ok: false,
    ...(result.error.status === undefined ? {} : { status: result.error.status }),
    ...(result.error.reason === undefined ? {} : { reason: result.error.reason }),
    ...(result.current === undefined ? {} : { current: result.current }),
  };
}

const invalid: TreatmentActionResult = { ok: false, status: 400 };

export async function setTreatmentProgressAction(input: unknown): Promise<TreatmentActionResult> {
  const parsed = progressInputSchema.safeParse(input);
  if (!parsed.success) return invalid;
  const { riskId, ...body } = parsed.data;
  return settle(riskId, await setTreatmentProgress(riskId, body));
}

export async function completeTreatmentAction(input: unknown): Promise<TreatmentActionResult> {
  const parsed = completionInputSchema.safeParse(input);
  if (!parsed.success) return invalid;
  const { riskId, evidenceStatement, base } = parsed.data;
  const statement = evidenceStatement.trim();
  // The server's own rule (1 to 2,000 characters after trimming); a refusal here reads as the server's would.
  if (statement.length === 0 || statement.length > 2000) return { ok: false, status: 400, reason: 'TREATMENT_EVIDENCE_REQUIRED' };
  return settle(riskId, await completeTreatment(riskId, { evidenceStatement: statement, base }));
}

export async function reopenTreatmentAction(input: unknown): Promise<TreatmentActionResult> {
  const parsed = reopenInputSchema.safeParse(input);
  if (!parsed.success) return invalid;
  const { riskId, reason, undo, base } = parsed.data;
  if (undo) return settle(riskId, await reopenTreatment(riskId, { undo: true, base }));
  const trimmed = reason?.trim() ?? '';
  if (trimmed.length === 0 || trimmed.length > 500) return invalid;
  return settle(riskId, await reopenTreatment(riskId, { reason: trimmed, base }));
}

const changeInputSchema = z.object({
  riskId: riskIdSchema,
  field: z.enum(['treatmentResolveDate', 'treatmentPlan', 'treatmentOwner']),
  value: z.string().trim().min(1).max(2000),
  reason: z.string().trim().min(1).max(500),
  base: z.object({ value: z.string().max(2000).nullable() }).strict(),
}).strict();

/** Phase 20 (20-17; D-12): a reasoned change of the resolve date, the plan or the treatment owner. */
export async function changeTreatmentAction(input: unknown): Promise<TreatmentActionResult> {
  const parsed = changeInputSchema.safeParse(input);
  if (!parsed.success) return invalid;
  const { riskId, ...body } = parsed.data;
  return settle(riskId, await changeTreatment(riskId, body));
}

export type ProgressNoteActionResult = { ok: true; data: ProgressNote } | { ok: false; status?: number; reason?: ConflictReason };

const noteInputSchema = z.object({ riskId: riskIdSchema, text: z.string() }).strict();

/** Phase 20 (20-17; D-11): adds one progress note, 1 to 2,000 characters after trimming. */
export async function addProgressNoteAction(input: unknown): Promise<ProgressNoteActionResult> {
  const parsed = noteInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, status: 400 };
  const text = parsed.data.text.trim();
  if (text.length === 0 || text.length > 2000) return { ok: false, status: 400 };
  const result = await addProgressNote(parsed.data.riskId, text);
  if (result.error) return { ok: false, ...(result.error.status === undefined ? {} : { status: result.error.status }), ...(result.error.reason === undefined ? {} : { reason: result.error.reason }) };
  revalidateTreatmentSurfaces(parsed.data.riskId);
  return { ok: true, data: result.data };
}

export type DecisionReviewActionResult = { ok: true; nextReviewDate: string | null } | { ok: false; status?: number; reason?: ConflictReason };

const reviewInputSchema = z.object({
  riskId: riskIdSchema,
  outcome: z.enum(['confirmed', 'not-confirmed']),
  rationale: z.string(),
  base: z.object({ reviewDate: z.string().max(10).nullable() }).strict(),
}).strict();

/** Phase 20 (20-17; D-17): the decision review, rationale 1 to 2,000 characters after trimming. */
export async function reviewDecisionAction(input: unknown): Promise<DecisionReviewActionResult> {
  const parsed = reviewInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, status: 400 };
  const rationale = parsed.data.rationale.trim();
  if (rationale.length === 0 || rationale.length > 2000) return { ok: false, status: 400 };
  const result = await reviewDecision(parsed.data.riskId, { outcome: parsed.data.outcome, rationale, base: parsed.data.base });
  if (result.error) return { ok: false, ...(result.error.status === undefined ? {} : { status: result.error.status }), ...(result.error.reason === undefined ? {} : { reason: result.error.reason }) };
  revalidateTreatmentSurfaces(parsed.data.riskId);
  return { ok: true, nextReviewDate: result.data.decisionReview?.date ?? null };
}

