import 'server-only';
import { cache } from 'react';
import { createHash } from 'node:crypto';
import { usableAccessToken } from '@idambox/web-auth/session-token';
import { currentSession, readPrivateToken } from '@/lib/auth/session-adapter';
import { markingDetailCapability, markingSaveCapability } from '@/features/access/route-registry';
import { ownWritingResponseSchema } from '@/features/writing/released-feedback';
import { documentIdSchema } from '@/features/classes/classes-schema';
import { markingAmendInputSchema } from './marking-schema';
import { feedbackLatestResponseSchema, feedbackRequestInputSchema, feedbackRequestResponseSchema, type FeedbackJob, type FeedbackLatest, markingQueueQuerySchema, markingQueueResponseSchema, type MarkingQueueData, markingReadInputSchema, markingSaveInputSchema, tutorMarkingResponseSchema } from './marking-schema';
import { markingTransitionInputSchema, initialMarkingState, publishReady, transitionAcknowledged, type MarkingTransition, markingAcknowledged, rubricScore, type MarkingOutcome } from './marking-state';
import { createAccessService, getShellAccess } from '@/features/access/access-service';
import type { EffectiveAccess } from '@/features/access/access-schema';
import { hasCapability, markingCapability } from '@/features/access/route-registry';
import { responseFailure, type Result, type Failure } from '@/features/shell/result';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import { markingCountsQuerySchema, markingCountsSchema, type MarkingCounts, type TutorMarking } from './marking-schema';
type Admission = () => Promise<{ status: 'available'; access: EffectiveAccess } | { status: Exclude<Failure['status'], 'available'> }>;
/** Caller-owned instance; only identical count scopes share a promise within this request. */
export function createMarkingService(options: LmsServerClientOptions, admission: Admission = getShellAccess) {
  const pending = new Map<string, Promise<Result<MarkingCounts>>>();
  return (query: unknown = {}): Promise<Result<MarkingCounts>> => {
    const parsed = markingCountsQuerySchema.safeParse(query);
    if (!parsed.success) return Promise.resolve({ status: 'refused' });
    const key = parsed.data.classId ?? '';
    const read = async (): Promise<Result<MarkingCounts>> => {
      try {
        const actor = await admission();
        if (actor.status !== 'available') return actor.status === 'expired' ? { status: 'expired' } : actor.status === 'refused' ? { status: 'refused' } : { status: 'unavailable', reason: 'service' };
        if (!hasCapability(actor.access, markingCapability)) return { status: 'refused' };
        const { response, data } = await createLmsServerClient(options).GET('/v1/lms/writing_submissions/counts', { params: { query: parsed.data } });
        if (response.status === 400) return { status: 'refused' };
        const failure = responseFailure(response);
        if (failure) return failure;
        const body = markingCountsSchema.safeParse(data);
        return body.success ? { status: 'available', data: body.data.data } : { status: 'unavailable', reason: 'malformed' };
      } catch (error) { return { status: 'unavailable', reason: error instanceof SyntaxError ? 'malformed' : 'network' }; }
    };
    let result = pending.get(key);
    if (!result) { result = read(); pending.set(key, result); }
    return result;
  };
}
export const getMarkingCounts = cache((query: unknown) => createMarkingService({ baseUrl: process.env.LMS_API_BASE_URL })(query));

export type MarkingIdentity = { scope: string; access: EffectiveAccess };
export type MarkingAdmission = () => Promise<{ status: 'available'; data: MarkingIdentity } | Failure>;
export async function markingIdentity(): ReturnType<MarkingAdmission> {
  const token = await readPrivateToken();
  if (token && !usableAccessToken(token)) return { status: 'expired' };
  const session = await currentSession();
  if (!session) return { status: 'expired' };
  const shell = await createAccessService({ baseUrl: process.env.LMS_API_BASE_URL })();
  if (shell.status !== 'available') return shell.status === 'expired' ? { status: 'expired' } : shell.status === 'refused' ? { status: 'refused' } : { status: 'unavailable', reason: 'service' };
  if (!hasCapability(shell.access, markingDetailCapability)) return { status: 'refused' };
  const binding = token && typeof token.sub === 'string' && typeof token.jti === 'string' ? [token.sub, token.jti]
    : !token && session.email ? [session.email, session.expires] : undefined;
  if (!binding) return { status: 'refused' };
  return { status: 'available', data: { scope: createHash('sha256').update(JSON.stringify(binding)).digest('hex'), access: shell.access } };
}
const malformedMarking = { status: 'unavailable', reason: 'malformed' } as const;
export type MarkingControls = { publish: boolean; reset: boolean; suggest: boolean };
export type FeedbackOutcome<T> = Result<T> | { status: 'conflict' } | { status: 'consent-required' };
export function createMarkingWorkspaceService(options: LmsServerClientOptions, identity: MarkingAdmission = markingIdentity) {
  const client = () => createLmsServerClient(options);
  async function admitted(scope?: string, save = false) {
    const result = await identity();
    if (result.status !== 'available') return result;
    if ((scope && scope !== result.data.scope) || !hasCapability(result.data.access, markingDetailCapability)
      || (save && !hasCapability(result.data.access, markingSaveCapability))) return { status: 'refused' } as const;
    return result;
  }
  function project(data: unknown, id: string): MarkingOutcome {
    const tutor = tutorMarkingResponseSchema.safeParse(data);
    if (!tutor.success) return ownWritingResponseSchema.safeParse(data).success ? { status: 'refused' } : malformedMarking;
    return tutor.data.data.documentId === id ? { status: 'available', data: tutor.data.data } : malformedMarking;
  }
  async function load(id: string, scope?: string): Promise<MarkingOutcome> {
    if (!documentIdSchema.safeParse(id).success) return { status: 'refused' };
    const actor = await admitted(scope); if (actor.status !== 'available') return actor;
    try {
      const result = await client().GET('/v1/lms/writing_submissions/{submissionId}', { params: { path: { submissionId: id } } });
      const current = await admitted(actor.data.scope); if (current.status !== 'available') return current;
      return responseFailure(result.response) ?? project(result.data, id);
    } catch (error) { return { status: 'unavailable', reason: error instanceof SyntaxError ? 'malformed' : 'network' }; }
  }
  async function controls(raw: unknown): Promise<Result<MarkingControls>> {
    const parsed = markingReadInputSchema.safeParse(raw);
    if (!parsed.success) return { status: 'refused' };
    const actor = await admitted(parsed.data.scope); if (actor.status !== 'available') return actor;
    const row = await load(parsed.data.submissionId, parsed.data.scope); if (row.status !== 'available') return row.status === 'conflict' ? malformedMarking : row;
    const fresh = await admitted(parsed.data.scope); if (fresh.status !== 'available') return fresh;
    return { status: 'available', data: { publish: permitted(fresh.data.access, 'publish'), reset: permitted(fresh.data.access, 'reset'),
      suggest: permitted(fresh.data.access, 'ai_feedback_jobs') && permitted(fresh.data.access, 'ai_feedback_jobs/latest') } };
  }
  function permitted(access: EffectiveAccess, action: MarkingTransition | 'amend' | 'ai_feedback_jobs' | 'ai_feedback_jobs/latest') {
    return hasCapability(access, { menuPath: markingDetailCapability.menuPath,
      operation: `${action === 'ai_feedback_jobs/latest' ? 'GET' : 'POST'}:/api/v1/lms/writing_submissions/{submissionId}/${action}` });
  }
  /** Explicit request or retry. 202 is a new committed intent, 200 a reconciled one; neither reaches responseFailure. */
  async function requestFeedback(raw: unknown): Promise<FeedbackOutcome<{ job: FeedbackJob; created: boolean }>> {
    const parsed = feedbackRequestInputSchema.safeParse(raw);
    if (!parsed.success) return { status: 'refused' };
    const input = parsed.data;
    const actor = await admitted(input.scope); if (actor.status !== 'available') return actor;
    if (!permitted(actor.data.access, 'ai_feedback_jobs')) return { status: 'refused' };
    try {
      const body = { data: input.retryOfJobId ? { retryOfJobId: input.retryOfJobId } : {} };
      const result = await client().POST('/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs', { params: { path: { submissionId: input.submissionId } }, body });
      const after = await admitted(input.scope); if (after.status !== 'available') return after;
      if (result.response.status === 409) {
        const code = (result.error as { error?: { details?: { code?: unknown } } } | undefined)?.error?.details?.code;
        return code === 'AI_CONSENT_REQUIRED' ? { status: 'consent-required' } : { status: 'conflict' };
      }
      if (result.response.status !== 202 && result.response.status !== 200) return responseFailure(result.response) ?? malformedMarking;
      const job = feedbackRequestResponseSchema.safeParse(result.data);
      return job.success ? { status: 'available', data: { job: job.data.data, created: result.response.status === 202 } } : malformedMarking;
    } catch (error) { return { status: 'unavailable', reason: error instanceof SyntaxError ? 'malformed' : 'network' }; }
  }
  /** Safe latest status only; a read never enqueues. */
  async function feedbackStatus(raw: unknown): Promise<FeedbackOutcome<FeedbackLatest>> {
    const parsed = markingReadInputSchema.safeParse(raw);
    if (!parsed.success) return { status: 'refused' };
    const actor = await admitted(parsed.data.scope); if (actor.status !== 'available') return actor;
    if (!permitted(actor.data.access, 'ai_feedback_jobs/latest')) return { status: 'refused' };
    try {
      const result = await client().GET('/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs/latest', { params: { path: { submissionId: parsed.data.submissionId } } });
      const after = await admitted(parsed.data.scope); if (after.status !== 'available') return after;
      const failure = responseFailure(result.response); if (failure) return failure;
      const body = feedbackLatestResponseSchema.safeParse(result.data);
      return body.success ? { status: 'available', data: body.data.data } : malformedMarking;
    } catch (error) { return { status: 'unavailable', reason: error instanceof SyntaxError ? 'malformed' : 'network' }; }
  }
  async function transition(action: MarkingTransition, raw: unknown): Promise<MarkingOutcome> {
    const parsed = markingTransitionInputSchema.safeParse(raw);
    if (!parsed.success) return { status: 'refused' };
    const input = parsed.data;
    const actor = await admitted(input.scope); if (actor.status !== 'available') return actor;
    if (!permitted(actor.data.access, action)) return { status: 'refused' };
    const current = await load(input.submissionId, input.scope); if (current.status !== 'available') return current;
    if (current.data.updatedAt !== input.expectedUpdatedAt || current.data.submissionStatus !== 'SUBMITTED') return { status: 'conflict' };
    if (action === 'publish' && !publishReady(initialMarkingState(current.data))) return { status: 'conflict' };
    const fresh = await admitted(input.scope); if (fresh.status !== 'available') return fresh;
    if (!permitted(fresh.data.access, action)) return { status: 'refused' };
    try {
      const path = action === 'publish' ? '/v1/lms/writing_submissions/{submissionId}/publish' : '/v1/lms/writing_submissions/{submissionId}/reset';
      const result = await client().POST(path, { params: { path: { submissionId: input.submissionId } }, body: { data: { expectedUpdatedAt: input.expectedUpdatedAt } } });
      const after = await admitted(input.scope); if (after.status !== 'available') return after;
      if (!permitted(after.data.access, action)) return { status: 'refused' };
      if (result.response.status === 409) return { status: 'conflict' };
      const failure = responseFailure(result.response); if (failure) return failure;
      const projected = project(result.data, input.submissionId);
      return projected.status !== 'available' ? projected : transitionAcknowledged(action, current.data, projected.data) ? projected : malformedMarking;
    } catch (error) { return { status: 'unavailable', reason: error instanceof SyntaxError ? 'malformed' : 'network' }; }
  }
  return {
    load, controls, requestFeedback, feedbackStatus,
    async reauthorize(raw: unknown): Promise<Result<{ row: TutorMarking; scope: string; controls: MarkingControls }>> {
      const parsed = markingReadInputSchema.safeParse(raw); if (!parsed.success) return { status: 'refused' };
      const actor = await admitted(); if (actor.status !== 'available') return actor;
      const row = await load(parsed.data.submissionId, actor.data.scope);
      if (row.status !== 'available') return row.status === 'conflict' ? malformedMarking : row;
      const fresh = await admitted(actor.data.scope); if (fresh.status !== 'available') return fresh;
      return { status: 'available', data: { row: row.data, scope: fresh.data.scope,
        controls: { publish: permitted(fresh.data.access, 'publish'), reset: permitted(fresh.data.access, 'reset'),
          suggest: permitted(fresh.data.access, 'ai_feedback_jobs') && permitted(fresh.data.access, 'ai_feedback_jobs/latest') } } };
    },
    publish: (raw: unknown) => transition('publish', raw),
    /** TUT-12: replace a published mark in one transition; the mark stays released throughout. */
    async amend(raw: unknown): Promise<MarkingOutcome> {
      const parsed = markingAmendInputSchema.safeParse(raw);
      if (!parsed.success) return malformedMarking;
      const input = parsed.data;
      const actor = await admitted(input.scope); if (actor.status !== 'available') return actor;
      if (!permitted(actor.data.access, 'amend')) return { status: 'refused' };
      const current = await load(input.submissionId, input.scope); if (current.status !== 'available') return current;
      const row = current.data;
      if (row.submissionStatus !== 'SUBMITTED' || !row.published || !row.releasedAt || row.updatedAt !== input.expectedUpdatedAt) return { status: 'conflict' };
      const score = rubricScore(row.writingHomework.criteria, input.tutorRubric);
      if (!score.valid || !score.complete || score.total !== input.finalScore) return malformedMarking;
      try {
        const { submissionId, scope: _scope, ...data } = input;
        const result = await client().POST('/v1/lms/writing_submissions/{submissionId}/amend', { params: { path: { submissionId } }, body: { data } });
        const after = await admitted(input.scope); if (after.status !== 'available') return after;
        if (result.response.status === 409) return { status: 'conflict' };
        const failure = responseFailure(result.response); if (failure) return failure;
        const projected = project(result.data, submissionId);
        if (projected.status !== 'available') return projected;
        const next = projected.data;
        // Acknowledged only when the released mark is exactly the amendment, at a higher version.
        return next.published && next.releasedAt && (next.markVersion ?? 1) > (row.markVersion ?? 1) && next.tutorFeedback === data.tutorFeedback
          && next.finalScore === data.finalScore && next.amendmentNote === data.amendmentNote ? projected : malformedMarking;
      } catch (error) { return { status: 'unavailable', reason: error instanceof SyntaxError ? 'malformed' : 'network' }; }
    },
    reset: (raw: unknown) => transition('reset', raw),
    async refresh(raw: unknown): Promise<MarkingOutcome> {
      const parsed = markingReadInputSchema.safeParse(raw);
      return parsed.success ? load(parsed.data.submissionId, parsed.data.scope) : { status: 'refused' };
    },
    async save(raw: unknown): Promise<MarkingOutcome> {
      const parsed = markingSaveInputSchema.safeParse(raw);
      if (!parsed.success) return malformedMarking;
      const input = parsed.data;
      const actor = await admitted(input.scope, true); if (actor.status !== 'available') return actor;
      const current = await load(input.submissionId, input.scope); if (current.status !== 'available') return current;
      const row = current.data;
      if (row.submissionStatus !== 'SUBMITTED' || row.published || row.releasedAt || row.updatedAt !== input.expectedUpdatedAt) return { status: 'conflict' };
      const score = rubricScore(row.writingHomework.criteria, input.tutorRubric);
      if ((!score.valid && input.tutorRubric.length) || (input.finalScore !== undefined && (!score.valid || !score.complete || score.total !== input.finalScore))
        || (score.valid && score.complete && input.finalScore !== score.total)) return malformedMarking;
      const fresh = await admitted(input.scope, true); if (fresh.status !== 'available') return fresh;
      try {
        const { submissionId, scope: _scope, ...data } = input;
        const result = await client().PUT('/v1/lms/writing_submissions/{submissionId}/marking', { params: { path: { submissionId } }, body: { data } });
        const after = await admitted(input.scope, true); if (after.status !== 'available') return after;
        if (result.response.status === 409) return { status: 'conflict' };
        const failure = responseFailure(result.response); if (failure) return failure;
        const projected = project(result.data, submissionId);
        return projected.status !== 'available' ? projected : markingAcknowledged(input, projected.data) ? projected : malformedMarking;
      } catch (error) { return { status: 'unavailable', reason: error instanceof SyntaxError ? 'malformed' : 'network' }; }
    },
  };
}
export async function getMarkingWorkspace(submissionId: string) {
  const actor = await markingIdentity(); if (actor.status !== 'available') return actor;
  const result = await createMarkingWorkspaceService({ baseUrl: process.env.LMS_API_BASE_URL }).load(submissionId, actor.data.scope);
  return result.status === 'available' ? { ...result, scope: actor.data.scope, canSave: hasCapability(actor.data.access, markingSaveCapability) } : result;
}


/** One admitted server page, with no scan, postfilter or page-derived counts. */
export function createMarkingQueueService(options: LmsServerClientOptions, admission: Admission = getShellAccess) {
  return async (query: unknown = {}): Promise<Result<MarkingQueueData>> => {
    const parsed = markingQueueQuerySchema.safeParse(query);
    if (!parsed.success) return { status: 'refused' };
    async function admittedQueue(): Promise<Failure | undefined> {
      const actor = await admission();
      if (actor.status !== 'available') return actor.status === 'expired' || actor.status === 'refused' ? { status: actor.status } : { status: 'unavailable', reason: 'service' };
      return hasCapability(actor.access, markingCapability) && hasCapability(actor.access, { menuPath: markingCapability.menuPath, operation: 'GET:/api/v1/lms/writing_submissions' }) ? undefined : { status: 'refused' };
    }
    try {
      const denied = await admittedQueue(); if (denied) return denied;
      const { state, ...rest } = parsed.data;
      const { data, response } = await createLmsServerClient(options).GET('/v1/lms/writing_submissions', { params: { query: { ...rest, queue: state } } });
      const revoked = await admittedQueue(); if (revoked) return revoked;
      if (response.status === 400) return { status: 'refused' };
      const failure = responseFailure(response); if (failure) return failure;
      const body = markingQueueResponseSchema.safeParse(data);
      if (!body.success) return malformedMarking;
      const { page, pageSize } = parsed.data;
      const pagination = body.data.meta.pagination;
      const rows = body.data.data;
      if (pagination.page !== page || pagination.pageSize !== pageSize || pagination.pageCount !== Math.ceil(pagination.total / pageSize)
        || rows.length !== Math.min(pageSize, Math.max(0, pagination.total - (page - 1) * pageSize))
        || new Set(rows.map(row => row.documentId)).size !== rows.length
        // Each row belongs to the requested view and narrowing (the server already filtered; a mismatch is malformed).
        || rows.some(row => (state === 'published') !== (row.published === true && !!row.releasedAt)
          || (state === 'to-mark' && !!row.markedAt) || (state === 'ready-to-publish' && !row.markedAt)
          || (parsed.data.classId !== undefined && row.lmsClass.documentId !== parsed.data.classId)
          || (parsed.data.homeworkId !== undefined && row.writingHomework?.documentId !== parsed.data.homeworkId)
          || (parsed.data.studentId !== undefined && row.student.documentId !== parsed.data.studentId))) return malformedMarking;
      const summaries = rows.map(row => ({ documentId: row.documentId, student: row.student,
        ...(row.writingHomework ? { writingHomework: { documentId: row.writingHomework.documentId, title: row.writingHomework.title } } : {}),
        ...(row.submissionStatus !== undefined ? { submissionStatus: row.submissionStatus } : {}),
        ...(row.submittedAt ? { submittedAt: row.submittedAt } : {}), ...(row.markedAt ? { markedAt: row.markedAt } : {}),
        ...(row.published !== undefined ? { published: row.published } : {}), ...(row.releasedAt ? { releasedAt: row.releasedAt } : {}),
        lmsClass: row.lmsClass,
      }));
      return { status: 'available', data: { rows: summaries, pagination, classId: parsed.data.classId } };
    } catch (error) { return { status: 'unavailable', reason: error instanceof SyntaxError ? 'malformed' : 'network' }; }
  };
}
export const getMarkingQueue = cache((query: unknown) => createMarkingQueueService({ baseUrl: process.env.LMS_API_BASE_URL })(query));
