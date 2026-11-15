import 'server-only';
import { cache } from 'react';
import { createHash } from 'node:crypto';
import { getShellAccess } from '@/features/access/access-service';
import { routeRegistry, studentCapabilityEligible } from '@/features/access/route-registry';
import { readPrivateToken } from '@/lib/auth/session-adapter';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import { responseFailure, type Result } from '@/features/shell/result';
import { actionInputSchema, acknowledgementSchema, documentIdSchema, setsResponseSchema, practiceQuerySchema, type PracticeSet, type PracticeInput, type Acknowledgement } from './practice-schema';
export const practiceCapability = routeRegistry.find(route => route.href === '/practice')!;
export async function practiceIdentity() {
  const shell = await getShellAccess();
  if (shell.status !== 'available' || !studentCapabilityEligible(shell.access, shell.membership, practiceCapability)) return undefined;
  const token = await readPrivateToken();
  const binding = token && typeof token.sub === 'string' && typeof token.jti === 'string' ? [token.sub, token.jti] : !token && shell.session.email ? [shell.session.email, shell.session.expires] : undefined;
  return binding ? { scope: createHash('sha256').update(JSON.stringify(binding)).digest('hex'), operations: shell.access.operations } : undefined;
}
export type PracticeIdentity = NonNullable<Awaited<ReturnType<typeof practiceIdentity>>>;
export function createPracticeService(options: LmsServerClientOptions, identity: () => Promise<PracticeIdentity | undefined> = practiceIdentity) {
  const client = () => createLmsServerClient(options);
  return {
    async read(subjectId?: string, rawQuery: unknown = {}): Promise<Result<{ sets: PracticeSet[]; page: number; pageCount?: number }>> {
      const query = practiceQuerySchema.safeParse(rawQuery);
      if (!query.success || (subjectId !== undefined && !documentIdSchema.safeParse(subjectId).success)) return { status: 'not-found' };
      try {
        const params = { page: query.data.page, pageSize: 25 };
        const result = subjectId === undefined ? await client().GET('/v1/lms/question_sets', { params: { query: params } })
          : await client().GET('/v1/lms/practice/{subjectId}', { params: { path: { subjectId }, query: params } });
        const failure = responseFailure(result.response);
        if (failure) return failure;
        const parsed = setsResponseSchema.safeParse(result.data);
        if (!parsed.success) return { status: 'unavailable', reason: 'malformed' };
        const { data: sets, meta } = parsed.data;
        const pagination = meta?.pagination;
        if ((subjectId && sets.some(set => set.subjectLevel.subject.documentId !== subjectId || set.items.length === 0))
          || new Set(sets.map(set => set.documentId)).size !== sets.length
          || new Set(sets.flatMap(set => set.items.map(item => item.documentId))).size !== sets.reduce((n, set) => n + set.items.length, 0)
          || (pagination && (pagination.page !== params.page || pagination.pageSize !== 25 || pagination.pageCount !== Math.ceil(pagination.total / 25)
            || sets.length !== Math.min(25, Math.max(0, pagination.total - (params.page - 1) * 25))))) return { status: 'unavailable', reason: 'malformed' };
        return { status: 'available', data: { sets, page: params.page, pageCount: pagination?.pageCount } };
      } catch { return { status: 'unavailable', reason: 'network' }; }
    },
    async answer(raw: PracticeInput): Promise<PracticeOutcome> {
      const parsed = actionInputSchema.safeParse(raw);
      if (!parsed.success) return { status: 'unavailable', reason: 'malformed' };
      const { scope, subjectId, answer } = parsed.data;
      const actor = await identity();
      if (!actor || actor.scope !== scope || !actor.operations.includes('POST:/api/v1/lms/practice/{subjectId}/attempts')) return { status: 'refused' };
      try {
        // Strapi reauthorizes every write, including replays after membership changes.
        const result = await client().POST('/v1/lms/practice/{subjectId}/attempts', { params: { path: { subjectId } }, body: { data: answer } });
        const failure = result.response.ok ? undefined : responseFailure(result.response);
        if (failure) return failure;
        const ack = acknowledgementSchema.safeParse(result.data);
        if (!ack.success || JSON.stringify([...ack.data.data.selectedOptionIndices].sort((a, b) => a - b)) !== JSON.stringify([...answer.selectedOptionIndices].sort((a, b) => a - b))) return { status: 'unavailable', reason: 'malformed' };
        return { status: 'available', data: ack.data.data };
      } catch { return { status: 'unavailable', reason: 'network' }; }
    },
  };
}
export type PracticeOutcome = Result<Acknowledgement>;
export const getPracticePage = cache(async (subjectId?: string, query: unknown = {}) => {
  const actor = await practiceIdentity();
  if (!actor || (subjectId && !actor.operations.includes('GET:/api/v1/lms/practice/{subjectId}'))) return { status: 'refused' as const };
  const result = await createPracticeService({ baseUrl: process.env.LMS_API_BASE_URL }).read(subjectId, query);
  return result.status === 'available' ? { ...result, scope: actor.scope } : result;
});
