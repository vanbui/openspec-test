'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import type { AssessmentServerActionResult } from '../assessments/assessment-actions';
import { conflictsAlert } from '../../lib/api/risk-table-refusal-copy';
import {
  createControlImplementation,
  deleteControlImplementation,
  updateControlImplementation,
  updateRisk,
} from '../assessments/assessment-service';
import {
  controlImplementationCreateInputSchema,
  controlImplementationUpdateInputSchema,
  documentIdSchema,
  riskUpdateInputSchema,
  type ControlImplementation,
  type Risk,
} from '../assessments/assessment-schema';
import { basesNameSentFields, riskFieldBasesSchema } from '../assessments/risk-field-bases';
import type { ConflictReason } from '../../lib/api/conflict-reasons';
import { revalidateTreatmentSurfaces } from '../treatment/treatment-revalidation';
import { closeRisk, getRiskDetail, listRiskRegisterAssessments, recordControlDelivery, recordResidualReview, reopenRisk, listRiskRegisterControls, listRiskRegisterRiskTypes, searchRiskRegisterAssets, searchRiskRegisterOwners, searchRiskRegisterSystems } from './risk-service';
import type { RiskDetail, RiskPickerOption } from './risk-schema';

type RiskConflictResult =
  | {
      ok: false;
      conflict: true;
      authoritativeDetail: RiskDetail;
      formError: string;
    }
  | {
      ok: false;
      conflict: true;
      notAvailable: true;
      formError: string;
    };

export type RiskDetailServerActionResult<T> = AssessmentServerActionResult<T> | RiskConflictResult;

const nonEmptyRiskUpdateSchema = riskUpdateInputSchema.refine(
  (values) => Object.keys(values).length > 0,
  { message: 'Submit at least one changed Risk field.' },
);
const nonEmptyControlUpdateSchema = controlImplementationUpdateInputSchema.refine(
  (values) => Object.keys(values).length > 0,
  { message: 'Submit at least one changed mitigation-control field.' },
);
const updateRiskDetailInputSchema = z.object({
  riskId: documentIdSchema,
  values: nonEmptyRiskUpdateSchema,
  /* Phase 18 (18-15; D-14; 18-REVIEW WD-01): one bound with the sheet's save, each base a field the save sends. */
  bases: riskFieldBasesSchema.optional(),
}).strict().refine(basesNameSentFields, { message: 'A base names a field the save does not send.', path: ['bases'] });
const createMitigationControlInputSchema = z.object({
  riskId: documentIdSchema,
  values: controlImplementationCreateInputSchema,
}).strict();
const updateMitigationControlInputSchema = z.object({
  riskId: documentIdSchema,
  implementationId: documentIdSchema,
  values: nonEmptyControlUpdateSchema,
}).strict();
const deleteMitigationControlInputSchema = z.object({
  riskId: documentIdSchema,
  implementationId: documentIdSchema,
}).strict();
/*
 * Phase 17 (D-52, D-55): the owners kind searches people, which needs two letters, as Strapi does; the assessment,
 * system and asset searches keep their one-letter minimum. 20-21 (20-UI-SPEC §6.2): the register's Control and Risk Type
 * pickers read the served lists and match the term here, as the system and asset searches do.
 */
const relationSearchSchema = z.object({
  kind: z.enum(['owners', 'assessments', 'systems', 'assets', 'controls', 'riskTypes']),
  search: z.string().trim().min(1).max(100),
}).strict().refine((value) => value.kind !== 'owners' || value.search.length >= 2, { path: ['search'] });

export type RiskRelationSearchResult = { ok: true; data: readonly RiskPickerOption[] } | { ok: false; formError: string };

export async function searchRiskRegisterRelationsAction(input: unknown): Promise<RiskRelationSearchResult> {
  const parsed = relationSearchSchema.safeParse(input);
  if (!parsed.success) return { ok: false, formError: 'Enter a valid relation search.' };
  const { kind, search } = parsed.data;
  const result = kind === 'owners' ? await searchRiskRegisterOwners(search)
    : kind === 'assessments' ? await listRiskRegisterAssessments(search)
      : kind === 'systems' ? await searchRiskRegisterSystems(search)
        : kind === 'assets' ? await searchRiskRegisterAssets(search)
          : kind === 'controls' ? await listRiskRegisterControls(search)
            : await listRiskRegisterRiskTypes(search);
  if (result.error) return { ok: false, formError: 'Relation search is unavailable. Try again.' };
  // D-32: the server matched the assessment by number, summary or request title, so its order stands; a label holds
  // only the number and the title, and filtering on it would drop an assessment the server found by its summary.
  // WT-09 / WC-02: the same holds for a control or Risk Type the server matched through `q`.
  if (kind === 'assessments' || kind === 'controls' || kind === 'riskTypes') return { ok: true, data: result.data.slice(0, 20) };
  const needle = search.toLocaleLowerCase('en-AU');
  return { ok: true, data: result.data.filter((option) => option.label.toLocaleLowerCase('en-AU').includes(needle)).slice(0, 20) };
}

function submittedValues(input: unknown): Record<string, unknown> | undefined {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return undefined;
  const values = (input as { values?: unknown }).values;
  return typeof values === 'object' && values !== null && !Array.isArray(values)
    ? values as Record<string, unknown>
    : undefined;
}

function validationFailure(error: z.ZodError, input: unknown): AssessmentServerActionResult<never> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const path = issue.path[0] === 'values' ? issue.path.slice(1) : issue.path;
    if (issue.code === 'unrecognized_keys') {
      for (const key of issue.keys) fieldErrors[key] = [...(fieldErrors[key] ?? []), `Unrecognized field: ${key}`];
    } else if (path.length > 0) {
      const key = path.join('.');
      fieldErrors[key] = [...(fieldErrors[key] ?? []), issue.message];
    }
  }
  const values = submittedValues(input);
  return {
    ok: false,
    ...(values ? { values } : {}),
    ...(Object.keys(fieldErrors).length > 0 ? { fieldErrors } : {}),
    formError: 'Check the Risk details and try again.',
  };
}

function serviceFailure(status: number | undefined, values?: Record<string, unknown>): AssessmentServerActionResult<never> {
  let formError: string;
  if (status === 400) formError = 'The submitted Risk data is invalid. Check the fields and try again.';
  else if (status === 403) formError = 'You do not have permission to change this Risk.';
  else if (status === 404) formError = 'This Risk is no longer available.';
  else formError = 'The Risk service is unavailable. Please try again later.';
  return { ok: false, ...(values ? { values } : {}), formError };
}

function revalidateRiskPages(riskId: string): void {
  revalidatePath('/app/risks');
  revalidatePath(`/app/risks/${encodeURIComponent(riskId)}`);
}

async function refreshRiskDetail(riskId: string): Promise<RiskConflictResult> {
  const refreshed = await getRiskDetail(riskId);
  if (refreshed.error) {
    return {
      ok: false,
      conflict: true,
      notAvailable: true,
      formError: 'This Risk is no longer available.',
    };
  }
  return {
    ok: false,
    conflict: true,
    authoritativeDetail: refreshed.data,
    formError: 'This Risk changed. Your edits were not saved.',
  };
}

/*
 * WR-08 (X-56; D-34): a conflict's newer value of a person or record is an id the form may not know, and a line never
 * shows an id. The risk is read again for its names only; every edit stays and no base moves. A failed read names none.
 */
async function conflictNamesOf(riskId: string, conflicts: readonly { field: string; current: unknown }[]): Promise<Record<string, string>> {
  if (!conflicts.some((conflict) => NAMED_FIELDS.has(conflict.field) && typeof conflict.current === 'string')) return {};
  const read = await getRiskDetail(riskId).catch(() => null);
  if (!read || read.error || !read.data) return {};
  const detail = read.data;
  const names: Record<string, string> = {};
  const people = [detail.riskOwner, detail.treatmentOwner].filter((person): person is NonNullable<typeof person> => Boolean(person));
  const records = [detail.informationSystemImpacted, detail.informationAssetImpacted].filter((record): record is NonNullable<typeof record> => Boolean(record));
  for (const conflict of conflicts) {
    if (!NAMED_FIELDS.has(conflict.field) || typeof conflict.current !== 'string') continue;
    const name = people.find((person) => person.documentId === conflict.current)?.displayName ?? records.find((record) => record.documentId === conflict.current)?.name;
    if (name) names[conflict.current] = name;
  }
  return names;
}
const NAMED_FIELDS: ReadonlySet<string> = new Set(['riskOwner', 'treatmentOwner', 'informationSystemImpacted', 'informationAssetImpacted']);

export async function updateRiskDetailAction(input: unknown): Promise<RiskDetailServerActionResult<Risk>> {
  const parsed = updateRiskDetailInputSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error, input);
  const { bases } = parsed.data;
  const result = await (bases ? updateRisk(parsed.data.riskId, parsed.data.values, bases) : updateRisk(parsed.data.riskId, parsed.data.values));
  /* 18-15 (D-14; X-56): a stale field refuses the save; the form shows each conflict under its field. */
  if (result.error?.reason === 'RISK_CHANGES_CONFLICT') {
    const conflicts = result.error.conflicts ?? [];
    return { ok: false, values: parsed.data.values, formError: conflictsAlert(conflicts.length || 1).title ?? '', reason: 'RISK_CHANGES_CONFLICT', conflicts, conflictNames: await conflictNamesOf(parsed.data.riskId, conflicts) };
  }
  if (result.error?.status === 409) return refreshRiskDetail(parsed.data.riskId);
  if (result.error) return serviceFailure(result.error.status, parsed.data.values);
  revalidateRiskPages(parsed.data.riskId);
  return { ok: true, data: result.data };
}

export async function createMitigationControlAction(input: unknown): Promise<RiskDetailServerActionResult<ControlImplementation>> {
  const parsed = createMitigationControlInputSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error, input);
  const result = await createControlImplementation(parsed.data.riskId, parsed.data.values);
  if (result.error?.status === 409) return refreshRiskDetail(parsed.data.riskId);
  if (result.error) return serviceFailure(result.error.status, parsed.data.values);
  revalidateRiskPages(parsed.data.riskId);
  return { ok: true, data: result.data };
}

export async function updateMitigationControlAction(input: unknown): Promise<RiskDetailServerActionResult<ControlImplementation>> {
  const parsed = updateMitigationControlInputSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error, input);
  const result = await updateControlImplementation(parsed.data.implementationId, parsed.data.values);
  if (result.error?.status === 409) return refreshRiskDetail(parsed.data.riskId);
  if (result.error) return serviceFailure(result.error.status, parsed.data.values);
  revalidateRiskPages(parsed.data.riskId);
  return { ok: true, data: result.data };
}

export async function deleteMitigationControlAction(input: unknown): Promise<RiskDetailServerActionResult<void>> {
  const parsed = deleteMitigationControlInputSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error, input);
  const result = await deleteControlImplementation(parsed.data.implementationId);
  if (result.error?.status === 409) return refreshRiskDetail(parsed.data.riskId);
  if (result.error) return serviceFailure(result.error.status);
  revalidateRiskPages(parsed.data.riskId);
  return { ok: true, data: undefined };
}

/* ---- Phase 20 (20-22; D-13, D-15; 20-UI-SPEC §7.2, §15 Y2): the analyst's governance acts on a released risk ---- */

/**
 * An act's answer: done, or Strapi's refusal (status and reason) for the dialog to word with family Y2. Every refusal keeps
 * the person's typed input; nothing here clears it. The route is revalidated after a change, so the page re-reads the
 * risk's acts and state from the server in the same round trip.
 */
export type RiskReviewActionResult = { ok: true } | { ok: false; status?: number; reason?: ConflictReason };

const closureReasonSchema = z.string().trim().min(1).max(500);
const closeRiskInputSchema = z.object({
  riskId: documentIdSchema,
  reason: closureReasonSchema,
  base: z.object({ closureDate: z.null() }).strict(),
}).strict();
const reopenRiskInputSchema = z.object({
  riskId: documentIdSchema,
  reason: closureReasonSchema,
  base: z.object({ closureDate: z.iso.date() }).strict(),
}).strict();

function reviewActResult(riskId: string, result: { error: null } | { error: { status?: number; reason?: ConflictReason } }): RiskReviewActionResult {
  if (result.error === null) {
    // WT-19: a post-release act changes what the owner page and My risks show too.
    revalidateTreatmentSurfaces(riskId);
    return { ok: true };
  }
  return {
    ok: false,
    ...(result.error.status === undefined ? {} : { status: result.error.status }),
    ...(result.error.reason === undefined ? {} : { reason: result.error.reason }),
  };
}

/** D-15: closes a released, open risk with a reason of 1 to 500 characters. */
export async function closeRiskAction(input: unknown): Promise<RiskReviewActionResult> {
  const parsed = closeRiskInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, status: 400 };
  const { riskId, ...body } = parsed.data;
  return reviewActResult(riskId, await closeRisk(riskId, body));
}

/** D-15: reopens a closed risk with a reason of 1 to 500 characters. */
export async function reopenRiskAction(input: unknown): Promise<RiskReviewActionResult> {
  const parsed = reopenRiskInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, status: 400 };
  const { riskId, ...body } = parsed.data;
  return reviewActResult(riskId, await reopenRisk(riskId, body));
}

const effectivenessSchema = z.enum(['Effective', 'Partially Effective', 'Ineffective', 'Not Assessed']);
const scaleValueSchema = z.string().trim().min(1).max(255);
const residualReviewInputSchema = z.object({
  riskId: documentIdSchema,
  residualLikelihood: scaleValueSchema,
  highestResidualConsequence: scaleValueSchema,
  residualRating: scaleValueSchema.optional(),
  residualRatingOverrideReason: z.string().trim().min(1).max(500).nullable().optional(),
  residualRatingRationale: z.string().trim().min(1).max(2000),
  controlEffectiveness: effectivenessSchema.optional(),
  base: z.object({ residualLikelihood: z.string().nullable(), highestResidualConsequence: z.string().nullable(), residualRating: z.string().nullable() }).strict(),
}).strict();

/** D-14: the analyst's residual review: the matrix's values, an override with its reason, and a rationale of 1 to 2,000 characters. */
export async function recordResidualReviewAction(input: unknown): Promise<RiskReviewActionResult> {
  const parsed = residualReviewInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, status: 400 };
  const { riskId, ...body } = parsed.data;
  return reviewActResult(riskId, await recordResidualReview(riskId, body));
}

const controlStatusSchema = z.enum(['Existing', 'Planned', 'Implemented', 'Retired']);
const isoDateOrNull = z.iso.date().nullable();
const deliveryInputSchema = z.object({
  riskId: documentIdSchema,
  implementationId: documentIdSchema,
  controlStatus: controlStatusSchema.optional(),
  implementedDate: isoDateOrNull.optional(),
  effectivenessRating: effectivenessSchema.nullable().optional(),
  evidence: z.string().trim().max(2000).nullable().optional(),
  reviewDate: isoDateOrNull.optional(),
  base: z.object({
    controlStatus: controlStatusSchema.nullable(),
    implementedDate: isoDateOrNull,
    effectivenessRating: effectivenessSchema.nullable(),
    evidence: z.string().nullable(),
    reviewDate: isoDateOrNull,
  }).strict(),
}).strict();

/** D-16: a mitigation control's delivery after release; Strapi allows only Implemented or Retired from Planned, Retired from Existing. */
export async function recordControlDeliveryAction(input: unknown): Promise<RiskReviewActionResult> {
  const parsed = deliveryInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, status: 400 };
  const { riskId, implementationId, ...body } = parsed.data;
  return reviewActResult(riskId, await recordControlDelivery(riskId, implementationId, body));
}
