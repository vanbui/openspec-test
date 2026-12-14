'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { RelationPickerItem } from '@/components/csrm/relation-picker';
import { listAdministrationControls } from '@/features/administration/administration-service';
import { parseAdministrationQuery } from '@/features/administration/administration-schema';
import type { ConflictReason } from '@/lib/api/conflict-reasons';
import { ASSESSMENT_RISK_LIMIT_SENTENCE, conflictsAlert } from '@/lib/api/risk-table-refusal-copy';
import type { ManualStartBecause, ServedCellConflict } from '@/lib/api/transport/server-client';
import { assessmentEditRefusalMessage, executiveApproverRefusal, manualStartRefusal, refusalMessage, releaseAndCloseRefusal, type ReleaseAndCloseFacts } from '@/lib/api/refusal-copy';
import { aiProposalStartRefusalCopy } from '@/features/questionnaire-ai/questionnaire-ai-refusal-copy';
import { riskCurationRefusal } from '@/features/risk-curation/risk-curation-refusal-copy';
import { generationFailureMessage, type GenerationOperation, type GenerationSubject } from './generation-failure-copy';

import {
  createControlImplementation,
  createRisk,
  deleteControlImplementation,
  getAssessmentDraftJob,
  getAnalystAssessment,
  listControlImplementations,
  releaseAssessment,
  searchActiveUsers,
  retryAssessmentDraftJob,
  getQuestionnaireGenerationJob,
  getRequestGenerationJobs,
  retryQuestionnaireGenerationJob,
  startQuestionnaireGeneration,
  startAssessmentDraft,
  startAssessmentWithoutAi,
  startQuestionnaireWithoutAi,
  updateAssessment,
  updateControlImplementation,
  updateRisk,
} from './assessment-service';

import {
  assessmentUpdateInputSchema,
  controlImplementationCreateInputSchema,
  controlImplementationUpdateInputSchema,
  documentIdSchema,
  riskCreateInputSchema,
  riskSaveInputSchema,
  riskUpdateInputSchema,
  type AssessmentDetail,
  type AnalystAssessmentDetail,
  type AssessmentDraftJob,
  type QuestionnaireGenerationJob,
  type RequestGenerationJobs,
  type ActiveUser,
  type ControlImplementation,
  type ReleasedAssessmentDetail,
  type Risk,
} from './assessment-schema';
import { controlPickerItem } from './control-label';
import { basesNameSentFields, riskFieldBasesSchema } from './risk-field-bases';

export type AssessmentServerActionResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      values?: Record<string, unknown>;
      fieldErrors?: Record<string, string[]>;
      formError: string;
      /** The closed-list rule a refused workflow action named; never Strapi's message (T-10-17). */
      reason?: ConflictReason;
      /** Phase 18 (18-15; D-14): each stale field of a single-risk save refused with RISK_CHANGES_CONFLICT. */
      conflicts?: readonly ServedCellConflict[];
      /** WR-08: the names of the people and records the conflicts' newer values hold, by documentId, read again with them. */
      conflictNames?: Readonly<Record<string, string>>;
    };

/* X-56 (18-UI-SPEC §3.5): a stale single-risk save keeps every edit and says how many fields conflict. */
const riskConflictFormError = (count: number): string => conflictsAlert(count).title ?? '';

const questionnaireIdInputSchema = z.object({ questionnaireId: documentIdSchema }).strict();
const jobIdInputSchema = z.object({ jobId: documentIdSchema }).strict();
const requestIdInputSchema = z.object({ requestId: documentIdSchema }).strict();
const questionnaireGenerationInputSchema = z.object({
  requestId: documentIdSchema,
  replaceUnansweredQuestionnaire: z.boolean(),
  /* Phase 15 D-12, D-18: no length cap here, so Strapi's INSTRUCTION_TOO_LONG reaches the field; a blank one is none. */
  instruction: z.string().optional().transform((value) => (value === undefined || value.trim() === '' ? undefined : value)),
}).strict();

/* Phase 15 (15-UI-SPEC §13 Q1 and family I): the instruction refusals, shown beside the field. */
const INSTRUCTION_REASONS: ReadonlySet<string> = new Set(['INSTRUCTION_TOO_LONG', 'INSTRUCTION_CHARACTERS_NOT_ALLOWED', 'INSTRUCTION_REPEATS_REQUESTOR_TEXT']);
const assessmentInputSchema = z.object({
  assessmentId: documentIdSchema,
  values: assessmentUpdateInputSchema,
}).strict();
const createRiskInputSchema = z.object({
  assessmentId: documentIdSchema,
  values: riskCreateInputSchema,
}).strict();
const updateRiskInputSchema = z.object({
  assessmentId: documentIdSchema,
  riskId: documentIdSchema,
  /* Phase 17.1 (17.1-14): the risk's fields and, where its rating needs one, its executive approver. */
  values: riskSaveInputSchema,
  /* Phase 17.1 (17.1-14; 17.1-UI-SPEC §12 V2; new decision 18): the approver the form names and the risk, which V2 names. */
  approverName: z.string().trim().min(1).max(255).nullable().optional(),
  riskNumber: z.string().trim().min(1).max(255).nullable().optional(),
  /* Phase 18 (18-15; D-14): the value each changed field was edited from, which Strapi compares with the stored one. */
  bases: riskFieldBasesSchema.optional(),
}).strict().refine(basesNameSentFields, { path: ['bases'] });
const createControlImplementationInputSchema = z.object({
  assessmentId: documentIdSchema,
  riskId: documentIdSchema,
  values: controlImplementationCreateInputSchema,
}).strict();
const updateControlImplementationInputSchema = z.object({
  assessmentId: documentIdSchema,
  implementationId: documentIdSchema,
  values: controlImplementationUpdateInputSchema,
}).strict();
const deleteControlImplementationInputSchema = z.object({
  assessmentId: documentIdSchema,
  implementationId: documentIdSchema,
}).strict();
/*
 * Phase 17.1 (D-41, D-42): release and close carries the round and the newest decision the analyst saw, as served: null
 * for a round that holds no decision row (record 3's amendment of 2026-11-15, ruling 40; the key stays required). From
 * 17.1-14 the page also names the assigned analyst, whom V5 names. The name shapes copy only.
 */
const releaseInputSchema = z.object({
  assessmentId: documentIdSchema,
  roundNumber: z.number().int().min(1),
  lastDecisionId: documentIdSchema.nullable(),
  assignedAnalystName: z.string().trim().min(1).max(255).nullable().optional(),
}).strict();
/* Phase 17 (D-52, D-55): the people search needs two letters, as Strapi does, so a shorter term is never sent. */
const activeUserSearchInputSchema = z.object({
  search: z.string().trim().min(2).max(100),
}).strict();
/* The Control picker's search: the Administration list's own 200-character bound on its query. */
const controlSearchInputSchema = z.object({
  search: z.string().trim().min(1).max(200),
}).strict();
/** One bounded page per search; a full page tells the analyst to keep typing (UI-SPEC §13.1). */
const controlSearchPageSize = 10;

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
      for (const key of issue.keys) {
        fieldErrors[key] = [...(fieldErrors[key] ?? []), `Unrecognized field: ${key}`];
      }
      continue;
    }
    if (path.length > 0) {
      const key = path.join('.');
      fieldErrors[key] = [...(fieldErrors[key] ?? []), issue.message];
    }
  }

  return {
    ok: false,
    ...(submittedValues(input) ? { values: submittedValues(input) } : {}),
    ...(Object.keys(fieldErrors).length > 0 ? { fieldErrors } : {}),
    formError: 'Check the assessment details and try again.',
  };
}

function serviceFailure(
  status: number | undefined,
  values?: Record<string, unknown>,
  release = false,
  reason?: ConflictReason,
  releaseFacts: ReleaseAndCloseFacts = {},
): AssessmentServerActionResult<never> {
  let formError: string;
  /*
   * Phase 17.1 (17.1-14; 17.1-UI-SPEC §12 V5): a release and close refusal reads V5 through refusal-copy.ts, with the
   * risks the refusal names and the analyst and round the page names; a 400, and a 403 naming no reason, keep the
   * sentences below, and 17.1-10's release sentence stays for a refusal that names no reason.
   */
  const releaseRefusal = release && status !== 400 && !(status === 403 && reason === undefined);
  /* FE3-05 (§6.5): a Risk withdrawn meanwhile names its reason, so the page reads the Risk again. */
  const withdrawn = status === 409 && !release && reason === 'RISK_WITHDRAWN';
  if (releaseRefusal) formError = releaseAndCloseRefusal({ ...(status === undefined ? {} : { status }), ...(reason === undefined ? {} : { reason }) }, releaseFacts)?.message ?? 'This assessment changed or is not ready for release. Reload and try again.';
  else if (status === 400) formError = 'The submitted assessment data is invalid. Check the fields and try again.';
  else if (status === 403) formError = 'You do not have permission to change this assessment.';
  else if (status === 404) formError = 'This assessment is no longer available.';
  /* Phase 16 §6.5 (16-UI-SPEC §13 R1): an edit or control change on a Risk withdrawn meanwhile says so. Server-only copy. */
  else if (withdrawn) formError = riskCurationRefusal({ status, reason }, 'edit').message;
  /* 18-REVIEW TS-01 (R4): the single create past the assessment's 1,000 stored risks reads X1's sentence. */
  else if (status === 409 && reason === 'ASSESSMENT_RISK_LIMIT') formError = ASSESSMENT_RISK_LIMIT_SENTENCE;
  /* WR-103: a refusal a reload can't fix reads its own sentence. */
  else if (status === 409) formError = assessmentEditRefusalMessage(reason) ?? 'This assessment changed. Reload and try again.';
  else formError = 'The assessment service is unavailable. Please try again later.';

  /* 22-22 (§12 AA3; D-18): a Risk Type retired since the form loaded names its reason, so the form words it at the field. */
  const retiredType = status === 409 && !release && reason === 'RISK_TYPE_RETIRED';
  return { ok: false, ...(values ? { values } : {}), formError, ...(withdrawn || retiredType ? { reason } : {}) };
}

/**
 * A failed questionnaire generation or assessment draft, start or retry (WR-205). A 409 reads the operation's
 * refusal family for the served reason (UI-SPEC §10.2 I for questionnaire generation) and returns it; any other
 * status names the request, the questionnaire or the generation, never an assessment that may not exist.
 */
function generationFailure(
  operation: 'questionnaireGeneration' | 'assessmentDraft',
  error: { status?: number; reason?: ConflictReason },
  subject: GenerationSubject,
): AssessmentServerActionResult<never> {
  if (error.status !== 409) return generationReadFailure(operation, error.status, subject);
  return { ok: false, formError: refusalMessage(operation, error.reason), ...(error.reason ? { reason: error.reason } : {}) };
}

/*
 * Phase 15 (D-18, D-32): a refused instruction reads Q1's sentence, kept beside the field; a 403 OWN_REQUEST reads family
 * I's sentence for an instruction on a request the analyst raised. Anything else reads as before.
 */
function instructionRefusal(error: { status?: number; reason?: ConflictReason }, instruction: string | undefined): AssessmentServerActionResult<never> | null {
  const { status, reason } = error;
  if (reason !== undefined && INSTRUCTION_REASONS.has(reason)) {
    return { ok: false, formError: aiProposalStartRefusalCopy({ status, reason }, instruction === undefined ? {} : { instructionLength: instruction.length }).text, reason };
  }
  if (status === 403 && reason === 'OWN_REQUEST') return { ok: false, formError: refusalMessage('questionnaireGeneration', reason), reason };
  return null;
}

/** A generation status check that failed: worded about what it reads (WR-205). */
function generationReadFailure(operation: GenerationOperation, status: number | undefined, subject: GenerationSubject): AssessmentServerActionResult<never> {
  return { ok: false, formError: generationFailureMessage(operation, status, subject) };
}

function revalidateJobStart(questionnaireId: string): void {
  revalidatePath('/app/review/requests');
  revalidatePath(`/app/review/questionnaires/${encodeURIComponent(questionnaireId)}`);
  revalidatePath('/app/review/assessments');
}

function revalidateJobRetry(): void {
  revalidatePath('/app/review/requests');
  revalidatePath('/app/review/assessments');
}

function revalidateAssessmentPages(assessmentId: string): void {
  const encodedId = encodeURIComponent(assessmentId);
  revalidatePath('/app');
  revalidatePath('/app/assessments');
  revalidatePath(`/app/assessments/${encodedId}`);
  revalidatePath('/app/review/requests');
  revalidatePath('/app/review/assessments');
  revalidatePath(`/app/review/assessments/${encodedId}`);
}

export async function startAssessmentDraftAction(input: unknown): Promise<AssessmentServerActionResult<AssessmentDraftJob>> {
  const parsed = questionnaireIdInputSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error, input);
  const result = await startAssessmentDraft(parsed.data.questionnaireId);
  if (result.error) return generationFailure('assessmentDraft', result.error, 'record');
  revalidateJobStart(parsed.data.questionnaireId);
  return { ok: true, data: result.data };
}

export async function getAssessmentDraftJobAction(input: unknown): Promise<AssessmentServerActionResult<AssessmentDraftJob>> {
  const parsed = jobIdInputSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error, input);
  const result = await getAssessmentDraftJob(parsed.data.jobId);
  if (result.error) return generationReadFailure('assessmentDraft', result.error.status, 'job');
  return { ok: true, data: result.data };
}

/** Returns the authoritative analyst projection after a mutation changes release facts. */
export async function refreshAnalystAssessmentAction(input: unknown): Promise<AssessmentServerActionResult<AnalystAssessmentDetail>> {
  const parsed = z.object({ assessmentId: documentIdSchema }).strict().safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error, input);
  const result = await getAnalystAssessment(parsed.data.assessmentId);
  if (result.error) return serviceFailure(result.error.status);
  return { ok: true, data: result.data };
}

/* A Risk's mitigation controls, read again after an AI suggestion adds or removes one (12-UI-SPEC §5). */
export async function listControlImplementationsAction(input: unknown): Promise<AssessmentServerActionResult<readonly ControlImplementation[]>> {
  const parsed = z.object({ riskId: documentIdSchema }).strict().safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error, input);
  const result = await listControlImplementations(parsed.data.riskId);
  if (result.error) return serviceFailure(result.error.status);
  return { ok: true, data: result.data ?? [] };
}

export async function retryAssessmentDraftJobAction(input: unknown): Promise<AssessmentServerActionResult<AssessmentDraftJob>> {
  const parsed = jobIdInputSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error, input);
  const result = await retryAssessmentDraftJob(parsed.data.jobId);
  if (result.error) return generationFailure('assessmentDraft', result.error, 'job');
  revalidateJobRetry();
  return { ok: true, data: result.data };
}

/**
 * 22-24 (G-20; D-22, D-23): a start without AI. A success names the record it created and the editor that opens it; a
 * refusal keeps what Strapi named (its status, its reason and, beside MANUAL_START_NOT_AVAILABLE, why), so the card words
 * it with the names it holds (22-UI-SPEC §12 AA4).
 */
export type ManualStartActionResult =
  | { ok: true; data: { documentId: string; href: string } }
  | { ok: false; formError: string; status?: number; reason?: ConflictReason; because?: ManualStartBecause };

function manualStartFailure(
  record: 'questionnaire' | 'assessmentDraft',
  error: { status?: number; reason?: ConflictReason; manualStartBecause?: ManualStartBecause },
): ManualStartActionResult {
  /* §12 AA4 without the names the card holds; the card words it again with the assignee it was served. */
  const formError = manualStartRefusal(record, { ...(error.status !== undefined ? { status: error.status } : {}), ...(error.reason ? { reason: error.reason } : {}), ...(error.manualStartBecause ? { because: error.manualStartBecause } : {}) }).message;
  return {
    ok: false,
    formError,
    ...(error.status !== undefined ? { status: error.status } : {}),
    ...(error.reason ? { reason: error.reason } : {}),
    ...(error.manualStartBecause ? { because: error.manualStartBecause } : {}),
  };
}

/** Starts the request's questionnaire without AI; it opens in the questionnaire editor (§11.2). */
export async function startQuestionnaireWithoutAiAction(input: unknown): Promise<ManualStartActionResult> {
  const parsed = requestIdInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, formError: manualStartRefusal('questionnaire', { status: 400 }).message, status: 400 };
  const result = await startQuestionnaireWithoutAi(parsed.data.requestId);
  if (result.error) return manualStartFailure('questionnaire', result.error);
  revalidateQuestionnaireGeneration(parsed.data.requestId, result.data.documentId);
  return { ok: true, data: { documentId: result.data.documentId, href: `/app/review/questionnaires/${encodeURIComponent(result.data.documentId)}` } };
}

/** Starts the questionnaire's assessment draft without AI; it opens on the draft's risks, where the first risk is added (§11.2). */
export async function startAssessmentWithoutAiAction(input: unknown): Promise<ManualStartActionResult> {
  const parsed = questionnaireIdInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, formError: manualStartRefusal('assessmentDraft', { status: 400 }).message, status: 400 };
  const result = await startAssessmentWithoutAi(parsed.data.questionnaireId);
  if (result.error) return manualStartFailure('assessmentDraft', result.error);
  revalidateJobStart(parsed.data.questionnaireId);
  revalidateAssessmentPages(result.data.documentId);
  return { ok: true, data: { documentId: result.data.documentId, href: `/app/review/assessments/${encodeURIComponent(result.data.documentId)}/risks` } };
}

function revalidateQuestionnaireGeneration(requestId: string, questionnaireId?: string): void {
  revalidatePath('/app/review/requests');
  revalidatePath(`/app/review/requests/${encodeURIComponent(requestId)}`);
  if (questionnaireId) revalidatePath(`/app/review/questionnaires/${encodeURIComponent(questionnaireId)}`);
}

export async function startQuestionnaireGenerationAction(input: unknown): Promise<AssessmentServerActionResult<QuestionnaireGenerationJob>> {
  const parsed = questionnaireGenerationInputSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error, input);
  const { requestId, replaceUnansweredQuestionnaire, instruction } = parsed.data;
  const result = instruction === undefined
    ? await startQuestionnaireGeneration(requestId, replaceUnansweredQuestionnaire)
    : await startQuestionnaireGeneration(requestId, replaceUnansweredQuestionnaire, instruction);
  if (result.error) return instructionRefusal(result.error, instruction) ?? generationFailure('questionnaireGeneration', result.error, 'record');
  revalidateQuestionnaireGeneration(parsed.data.requestId, result.data.status === 'completed' ? result.data.questionnaire.documentId : undefined);
  return { ok: true, data: result.data };
}

export async function getQuestionnaireGenerationJobAction(input: unknown): Promise<AssessmentServerActionResult<QuestionnaireGenerationJob>> {
  const parsed = jobIdInputSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error, input);
  const result = await getQuestionnaireGenerationJob(parsed.data.jobId);
  if (result.error) return generationReadFailure('questionnaireGeneration', result.error.status, 'job');
  return { ok: true, data: result.data };
}

/**
 * D-25, D-26: polls a request's current generation jobs for the analyst hub,
 * including jobs another analyst started. It only reads, so nothing is
 * revalidated; Strapi decides who may read and who may retry.
 */
export async function getRequestGenerationJobsAction(input: unknown): Promise<AssessmentServerActionResult<RequestGenerationJobs>> {
  const parsed = requestIdInputSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error, input);
  const result = await getRequestGenerationJobs(parsed.data.requestId);
  if (result.error) return generationReadFailure('generationJobs', result.error.status, 'record');
  return { ok: true, data: result.data };
}

export async function retryQuestionnaireGenerationJobAction(input: unknown): Promise<AssessmentServerActionResult<QuestionnaireGenerationJob>> {
  const parsed = jobIdInputSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error, input);
  const result = await retryQuestionnaireGenerationJob(parsed.data.jobId);
  if (result.error) return generationFailure('questionnaireGeneration', result.error, 'job');
  revalidateQuestionnaireGeneration(result.data.requestId);
  return { ok: true, data: result.data };
}

export async function searchActiveUsersAction(input: unknown): Promise<AssessmentServerActionResult<readonly ActiveUser[]>> {
  const parsed = activeUserSearchInputSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error, input);
  const result = await searchActiveUsers(parsed.data.search);
  if (result.error) return serviceFailure(result.error.status);
  return { ok: true, data: result.data };
}

/**
 * Searches the whole control library for the Control picker by number, name or framework (D-29), one page of
 * 10 through the Administration control search under the analyst's existing grant. Strapi enforces that grant;
 * a refusal reads as the request selector's permission message and returns no data (T-10-48).
 */
export async function searchControlsAction(input: unknown): Promise<AssessmentServerActionResult<readonly RelationPickerItem[]>> {
  const parsed = controlSearchInputSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error, input);
  const result = await listAdministrationControls(parseAdministrationQuery('controls', {
    q: parsed.data.search,
    page: 1,
    pageSize: controlSearchPageSize,
  }));
  if (result.error || !result.data) {
    return {
      ok: false,
      formError: result.error?.status === 403
        ? 'You do not have permission to search these records.'
        : 'The selection service is unavailable. Please try again later.',
    };
  }
  return {
    ok: true,
    data: result.data.data.flatMap((record) => 'controlNumber' in record ? [controlPickerItem(record)] : []),
  };
}

export async function saveAssessmentAction(input: unknown): Promise<AssessmentServerActionResult<AssessmentDetail>> {
  const parsed = assessmentInputSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error, input);
  const result = await updateAssessment(parsed.data.assessmentId, parsed.data.values);
  if (result.error) return serviceFailure(result.error.status, parsed.data.values, false, result.error.reason);
  revalidateAssessmentPages(parsed.data.assessmentId);
  return { ok: true, data: result.data };
}

export async function createRiskAction(input: unknown): Promise<AssessmentServerActionResult<Risk>> {
  const parsed = createRiskInputSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error, input);
  const result = await createRisk(parsed.data.assessmentId, parsed.data.values);
  if (result.error) return serviceFailure(result.error.status, parsed.data.values, false, result.error.reason);
  revalidateAssessmentPages(parsed.data.assessmentId);
  return { ok: true, data: result.data };
}

export async function updateRiskAction(input: unknown): Promise<AssessmentServerActionResult<Risk>> {
  const parsed = updateRiskInputSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error, input);
  const { bases } = parsed.data;
  const result = await (bases ? updateRisk(parsed.data.riskId, parsed.data.values, bases) : updateRisk(parsed.data.riskId, parsed.data.values));
  /* Phase 18 (18-15; D-14; X-56): a stale field refuses the whole save; the form shows each conflict under its field. */
  if (result.error?.reason === 'RISK_CHANGES_CONFLICT') {
    return {
      ok: false,
      values: parsed.data.values,
      formError: riskConflictFormError(result.error.conflicts?.length ?? 1),
      reason: 'RISK_CHANGES_CONFLICT',
      conflicts: result.error.conflicts ?? [],
    };
  }
  /* Phase 17.1 (17.1-14; V2): a refused executive approver reads V2 with the form's person and risk and the served reason. */
  if (result.error && (result.error.reason === 'EXECUTIVE_APPROVER_NOT_ELIGIBLE' || result.error.reason === 'EXECUTIVE_APPROVER_NOT_NEEDED')) {
    const { eligibility, reason, status } = result.error;
    return {
      ok: false,
      values: parsed.data.values,
      formError: executiveApproverRefusal({ ...(status === undefined ? {} : { status }), reason, ...(eligibility ? { eligibility } : {}) }, { approverName: parsed.data.approverName ?? null, riskNumber: parsed.data.riskNumber ?? null }).message,
    };
  }
  if (result.error) return serviceFailure(result.error.status, parsed.data.values, false, result.error.reason);
  revalidateAssessmentPages(parsed.data.assessmentId);
  // 18-15 (§6): the Risks route's row follows a save in its detail sheet.
  revalidatePath(`/app/review/assessments/${encodeURIComponent(parsed.data.assessmentId)}/risks`);
  return { ok: true, data: result.data };
}

export async function createControlImplementationAction(input: unknown): Promise<AssessmentServerActionResult<ControlImplementation>> {
  const parsed = createControlImplementationInputSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error, input);
  const result = await createControlImplementation(parsed.data.riskId, parsed.data.values);
  if (result.error) return serviceFailure(result.error.status, parsed.data.values, false, result.error.reason);
  revalidateAssessmentPages(parsed.data.assessmentId);
  return { ok: true, data: result.data };
}

export async function updateControlImplementationAction(input: unknown): Promise<AssessmentServerActionResult<ControlImplementation>> {
  const parsed = updateControlImplementationInputSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error, input);
  const result = await updateControlImplementation(parsed.data.implementationId, parsed.data.values);
  if (result.error) return serviceFailure(result.error.status, parsed.data.values, false, result.error.reason);
  revalidateAssessmentPages(parsed.data.assessmentId);
  return { ok: true, data: result.data };
}

export async function deleteControlImplementationAction(input: unknown): Promise<AssessmentServerActionResult<void>> {
  const parsed = deleteControlImplementationInputSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error, input);
  const result = await deleteControlImplementation(parsed.data.implementationId);
  /* CR-02 with WR-103: a removal the AI review history can't record is refused for that reason, which a reload can't fix. */
  if (result.error) return serviceFailure(result.error.status, undefined, false, result.error.reason);
  revalidateAssessmentPages(parsed.data.assessmentId);
  return { ok: true, data: undefined };
}

export async function releaseAssessmentAction(input: unknown): Promise<AssessmentServerActionResult<ReleasedAssessmentDetail>> {
  const parsed = releaseInputSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error, input);
  const { assessmentId, assignedAnalystName, roundNumber, lastDecisionId } = parsed.data;
  const result = await releaseAssessment(assessmentId, { roundNumber, lastDecisionId });
  if (result.error) {
    return serviceFailure(result.error.status, undefined, true, result.error.reason, {
      assignedAnalystName: assignedAnalystName ?? null,
      roundNumber,
      ...(result.error.waitingRisks ? { waitingRisks: result.error.waitingRisks } : {}),
      /* 17.2-UI-SPEC §12 W4: the open contest points the refusal names add their clause to V5. */
      ...(result.error.contestPoints ? { contestPoints: result.error.contestPoints } : {}),
    });
  }
  revalidateAssessmentPages(parsed.data.assessmentId);
  return { ok: true, data: result.data };
}
