import 'server-only';
import { getShellAccess } from '@/features/access/access-service';
import type { AccessResult } from '@/features/access/access-schema';
import { hasCapability } from '@/features/access/route-registry';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import { responseFailure, type Failure, type Result } from '@/features/shell/result';
import { adminEnrolmentActionSchema, type AdminEnrolmentAction } from '../enrolments/schema';
import { assignmentSchema, assignmentPageSchema, testPageSchema, assignmentQuerySchema, testQuerySchema, assignSchema, sendSchema, revokeSchema, completeSchema, deliverySchema, placementCapabilities, type Assignment, type AssignmentPage, type TestPage, type AssignmentQuery, type TestQuery } from './schema';
export type PlacementWriteResult = { status: 'saved'; data: Assignment | AdminEnrolmentAction } | { status: 'sent'; data: { assignmentId: string; delivery: 'sent' | 'failed' | 'not-configured' } }
  | { status: 'invalid'; fields: Record<string, string> } | { status: 'conflict'; code: 'STALE_STATE' | 'REQUEST_ID_REUSED' | 'SELF_ADMINISTRATION_REFUSED' | 'CONTACT_BACKLOG_FULL' }
  | { status: 'uncertain' } | Exclude<Failure, { status: 'unavailable' }>;
const malformed = { status: 'unavailable', reason: 'malformed' } as const;
export function createPlacementService(options: LmsServerClientOptions, admission: () => Promise<AccessResult> = getShellAccess) {
  const client = () => createLmsServerClient(options);
  async function admitted(kind: keyof typeof placementCapabilities): Promise<Failure | undefined> {
    const actor = await admission();
    if (actor.status !== 'available') return actor.status === 'expired' || actor.status === 'refused' || actor.status === 'rate-limited' ? actor : { status: 'unavailable', reason: 'service' };
    return hasCapability(actor.access, placementCapabilities[kind]) ? undefined : { status: 'refused' };
  }
  async function write(kind: 'assign' | 'send' | 'revoke' | 'complete', input: unknown): Promise<PlacementWriteResult> {
    const schema = { assign: assignSchema, send: sendSchema, revoke: revokeSchema, complete: completeSchema }[kind];
    const parsed = schema.safeParse(input);
    if (!parsed.success) return { status: 'invalid', fields: Object.fromEntries(parsed.error.issues.map(issue => [issue.path.join('.') || 'form', issue.message])) };
    try {
      const denied = await admitted(kind); if (denied) return denied.status === 'unavailable' ? { status: 'uncertain' } : denied;
      // Parse the exact operation shape again for TypeScript's generated-client discrimination.
      const sent = kind === 'assign' ? await (() => { const { enrolmentId, ...data } = assignSchema.parse(input); return client().POST('/v1/lms/admin/enrolments/{enrolmentId}/placement_assignments', { params: { path: { enrolmentId } }, body: { data } }); })()
        : kind === 'send' ? await (() => { const { assignmentId, ...data } = sendSchema.parse(input); return client().POST('/v1/lms/admin/placement_assignments/{assignmentId}/exam_link', { params: { path: { assignmentId } }, body: { data } }); })()
        : kind === 'revoke' ? await (() => { const { assignmentId, ...data } = revokeSchema.parse(input); return client().POST('/v1/lms/admin/placement_assignments/{assignmentId}/revoke', { params: { path: { assignmentId } }, body: { data } }); })()
        : await (() => { const { enrolmentId, ...data } = completeSchema.parse(input); return client().POST('/v1/lms/admin/enrolments/{enrolmentId}/placement_complete', { params: { path: { enrolmentId } }, body: { data } }); })();
      if ([400, 409].includes(sent.response.status)) {
        const code = (sent.error as { error?: { details?: { code?: string } } })?.error?.details?.code;
        if (code === 'SELF_ADMINISTRATION_REFUSED' || code === 'REQUEST_ID_REUSED' || code === 'CONTACT_BACKLOG_FULL' || code === 'STALE_STATE') return { status: 'conflict', code };
        return sent.response.status === 409 ? { status: 'conflict', code: 'STALE_STATE' } : { status: 'invalid', fields: { form: 'Check the highlighted fields.' } };
      }
      const failure = responseFailure(sent.response); if (failure) return failure.status === 'unavailable' ? { status: 'uncertain' } : failure;
      const raw = sent.data?.data;
      if (kind === 'send') { const body = deliverySchema.safeParse(raw); return body.success && body.data.assignmentId === sendSchema.parse(input).assignmentId ? { status: 'sent', data: body.data } : { status: 'uncertain' }; }
      if (kind === 'complete') { const body = adminEnrolmentActionSchema.safeParse(raw); return body.success && body.data.enrolment.documentId === completeSchema.parse(input).enrolmentId ? { status: 'saved', data: body.data } : { status: 'uncertain' }; }
      const body = assignmentSchema.safeParse(raw);
      return body.success && (kind === 'assign' ? body.data.enrolmentId === assignSchema.parse(input).enrolmentId && body.data.test.documentId === assignSchema.parse(input).testId : body.data.documentId === revokeSchema.parse(input).assignmentId)
        ? { status: 'saved', data: body.data } : { status: 'uncertain' };
    } catch { return { status: 'uncertain' }; }
  }
  return {
    assign: (input: unknown) => write('assign', input), send: (input: unknown) => write('send', input), revoke: (input: unknown) => write('revoke', input), complete: (input: unknown) => write('complete', input),
    async list(input: AssignmentQuery): Promise<Result<AssignmentPage>> {
      const query = assignmentQuerySchema.safeParse(input); if (!query.success) return { status: 'not-found' };
      try {
        const denied = await admitted('list'); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/admin/placement_assignments', { params: { query: query.data } });
        const failure = responseFailure(response); if (failure) return failure;
        const body = assignmentPageSchema.safeParse(data);
        return body.success && body.data.pagination.page === query.data.page && body.data.pagination.pageSize === query.data.pageSize
          && new Set(body.data.data.map(row => row.documentId)).size === body.data.data.length && (!body.data.pagination.hasMore || body.data.data.length > 0)
          && body.data.data.every(row => (!query.data.enrolmentId || row.enrolmentId === query.data.enrolmentId) && (!query.data.testId || row.test.documentId === query.data.testId))
          ? { status: 'available', data: body.data } : malformed;
      } catch { return { status: 'unavailable', reason: 'network' }; }
    },
    async tests(input: TestQuery): Promise<Result<TestPage>> {
      const query = testQuerySchema.safeParse(input); if (!query.success) return { status: 'not-found' };
      try {
        const denied = await admitted('tests'); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/admin/placement_tests', { params: { query: query.data } });
        const failure = responseFailure(response); if (failure) return failure;
        const body = testPageSchema.safeParse(data);
        return body.success && body.data.pagination.page === query.data.page && body.data.pagination.pageSize === query.data.pageSize
          && new Set(body.data.data.map(row => row.documentId)).size === body.data.data.length && (!body.data.pagination.hasMore || body.data.data.length > 0)
          && body.data.data.every(row => !query.data.subjectLevelId || row.subjectLevel.documentId === query.data.subjectLevelId) ? { status: 'available', data: body.data } : malformed;
      } catch { return { status: 'unavailable', reason: 'network' }; }
    },
  };
}
