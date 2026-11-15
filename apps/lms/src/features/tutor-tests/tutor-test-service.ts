import 'server-only';
import { createHash } from 'node:crypto';
import { readPrivateToken } from '@/lib/auth/session-adapter';
import { insightsOperations, scoreSummaryResponseSchema, cohortResponseSchema, type ScoreSummary, type CohortRow } from './tutor-test-schema';
import { cache } from 'react';
import { getShellAccess } from '@/features/access/access-service';
import { hasCapability, previewCapability } from '@/features/access/route-registry';
import { privateFileIdentity, type PrivateIdentity } from '@/features/media/private-file-service';
import { documentIdSchema } from '@/features/classes/classes-schema';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import { responseFailure, type Result } from '@/features/shell/result';
import { previewResponseSchema, type TutorPreview } from './tutor-test-schema';

export type PreviewOutcome = Result<TutorPreview> | { status: 'conflict' };
async function previewIdentity(): Promise<PrivateIdentity | undefined> {
  const shell = await getShellAccess();
  if (shell.status !== 'available' || !hasCapability(shell.access, previewCapability)) return undefined;
  return privateFileIdentity();
}
/** No Student reads or writes: the backend authorizes the current linked MODULE class. */
export function createTutorTestService(options: LmsServerClientOptions, identity: () => Promise<PrivateIdentity | undefined> = previewIdentity) {
  return async (testId: string): Promise<PreviewOutcome & { scope?: string }> => {
    if (!documentIdSchema.safeParse(testId).success) return { status: 'not-found' };
    try {
      const actor = await identity();
      if (!actor?.operations.includes(previewCapability.operation)) return { status: 'refused' };
      const { data, response } = await createLmsServerClient(options).GET('/v1/lms/online_tests/{testId}/preview', { params: { path: { testId } } });
      if (response.status === 409) return { status: 'conflict' };
      if (response.status === 400) return { status: 'refused' };
      const failure = responseFailure(response);
      if (failure) return failure;
      const parsed = previewResponseSchema.safeParse(data);
      if (!parsed.success || parsed.data.data.documentId !== testId) return { status: 'unavailable', reason: 'malformed' };
      const current = await identity();
      if (!current || current.scope !== actor.scope || !current.operations.includes(previewCapability.operation)) return { status: 'refused' };
      return { status: 'available', data: parsed.data.data, scope: actor.scope };
    } catch (error) { return { status: 'unavailable', reason: error instanceof SyntaxError ? 'malformed' : 'network' }; }
  };
}
export const getTutorPreview = cache((testId: string) => createTutorTestService({ baseUrl: process.env.LMS_API_BASE_URL })(testId));


export type InsightsOutcome<T> = Result<T> & { scope?: string };
export async function tutorInsightsIdentity(): Promise<PrivateIdentity | undefined> {
  const shell = await getShellAccess();
  if (shell.status !== 'available' || !insightsOperations.every(operation => hasCapability(shell.access, { menuPath: 'Tests:Test Insights', operation }))) return undefined;
  const token = await readPrivateToken();
  const binding = token && typeof token.sub === 'string' && typeof token.jti === 'string' ? [token.sub, token.jti] : !token && shell.session.email ? [shell.session.email, shell.session.expires] : undefined;
  return binding ? { scope: createHash('sha256').update(JSON.stringify(binding)).digest('hex'), operations: shell.access.operations } : undefined;
}
/** Each aggregate is independently read; Strapi enforces the current linked class. */
export function createTutorInsightsService(options: LmsServerClientOptions, identity: () => Promise<PrivateIdentity | undefined> = tutorInsightsIdentity) {
  async function read(section: 'score' | 'cohort', testId: string, scope: string): Promise<InsightsOutcome<ScoreSummary | CohortRow[]>> {
    if (!documentIdSchema.safeParse(testId).success) return { status: 'not-found' };
    try {
      const admitted = (actor: PrivateIdentity | undefined) => actor?.scope === scope && insightsOperations.every(operation => actor.operations.includes(operation));
      if (!admitted(await identity())) return { status: 'refused' };
      const client = createLmsServerClient(options);
      const { data, response } = section === 'score'
        ? await client.GET('/v1/lms/online_tests/{testId}/score_stats', { params: { path: { testId } } })
        : await client.GET('/v1/lms/online_tests/{testId}/kp_cohort', { params: { path: { testId } } });
      if (response.status === 400 || response.status === 409) return { status: 'refused' };
      const failure = responseFailure(response);
      if (failure) return failure;
      if (!admitted(await identity())) return { status: 'refused' };
      if (section === 'score') {
        const parsed = scoreSummaryResponseSchema.safeParse(data);
        return parsed.success ? { status: 'available', data: parsed.data.data[0], scope } : { status: 'unavailable', reason: 'malformed' };
      }
      const parsed = cohortResponseSchema.safeParse(data);
      return parsed.success ? { status: 'available', data: parsed.data.data, scope } : { status: 'unavailable', reason: 'malformed' };
    } catch (error) { return { status: 'unavailable', reason: error instanceof SyntaxError ? 'malformed' : 'network' }; }
  }
  return {
    score: (testId: string, scope: string) => read('score', testId, scope) as Promise<InsightsOutcome<ScoreSummary>>,
    cohort: (testId: string, scope: string) => read('cohort', testId, scope) as Promise<InsightsOutcome<CohortRow[]>>,
  };
}
