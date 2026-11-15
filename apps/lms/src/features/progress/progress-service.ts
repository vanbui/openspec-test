import 'server-only';
import { cache } from 'react';
import { createHash } from 'node:crypto';
import { readPrivateToken } from '@/lib/auth/session-adapter';
import { z } from 'zod';
import { getShellAccess } from '@/features/access/access-service';
import { routeRegistry, studentCapabilityEligible } from '@/features/access/route-registry';
import { setsResponseSchema } from '@/features/practice/practice-schema';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import { responseFailure, type Result } from '@/features/shell/result';
import { aggregateQuery, progressQuerySchema, masteryResponseSchema, trendResponseSchema, statsResponseSchema, type MasteryRow, type TrendPoint, type SubjectStats, type ProgressQuery } from './progress-schema';
import { filterOptions } from './progress-model';
const capability = routeRegistry.find(route => route.href === '/progress')!;
export const progressOperations = ['GET:/api/v1/lms/progress/mastery', 'GET:/api/v1/lms/progress/score_trend', 'GET:/api/v1/lms/progress/subject_level_stats'] as const;
export async function progressIdentity() {
  const shell = await getShellAccess();
  if (shell.status !== 'available' || !studentCapabilityEligible(shell.access, shell.membership, capability) || !progressOperations.every(operation => shell.access.operations.includes(operation))) return undefined;
  const token = await readPrivateToken();
  const binding = token && typeof token.sub === 'string' && typeof token.jti === 'string' ? [token.sub, token.jti] : !token && shell.session.email ? [shell.session.email, shell.session.expires] : undefined;
  return binding ? { operations: shell.access.operations, scope: createHash('sha256').update(JSON.stringify(binding)).digest('hex') } : undefined;
}
export type ProgressData = {
  scope: string; query: ProgressQuery; metadata: Result<ReturnType<typeof filterOptions>>;
  trend: Result<TrendPoint[]>; mastery: Result<MasteryRow[]>; stats: Result<SubjectStats>;
};
export function createProgressService(options: LmsServerClientOptions, identity = progressIdentity) {
  return {
    async read(rawQuery: unknown = {}, section?: 'trend' | 'mastery' | 'stats', expectedScope?: string): Promise<Result<ProgressData>> {
      const parsed = progressQuerySchema.safeParse(rawQuery);
      if (!parsed.success) return { status: 'not-found' };
      try {
        const actor = await identity();
        if (!actor || (expectedScope !== undefined && actor.scope !== expectedScope) || !progressOperations.every(operation => actor.operations.includes(operation))) return { status: 'refused' };
        const client = createLmsServerClient(options);
        async function read<T>(request: Promise<{ response: Response; data?: unknown }>, schema: z.ZodType<{ data: T }>): Promise<Result<T>> {
          try {
            const result = await request;
            if (result.response.status === 400) return { status: 'refused' };
            if (result.response.ok && result.response.status !== 200) return { status: 'unavailable', reason: 'malformed' };
            const failure = responseFailure(result.response);
            if (failure) return failure;
            const value = schema.safeParse(result.data);
            return value.success ? { status: 'available', data: value.data.data } : { status: 'unavailable', reason: 'malformed' };
          } catch (error) { return { status: 'unavailable', reason: error instanceof SyntaxError ? 'malformed' : 'network' }; }
        }
        const metadataRead = actor.operations.includes('GET:/api/v1/lms/question_sets')
          ? await read(client.GET('/v1/lms/question_sets', { params: { query: { page: 1, pageSize: 25 } } }), setsResponseSchema.refine(value => {
            const page = value.meta?.pagination;
            return new Set(value.data.map(set => set.documentId)).size === value.data.length && (!page || (page.page === 1 && page.pageSize === 25 && page.pageCount === Math.ceil(page.total / 25) && value.data.length === Math.min(25, page.total)));
          }))
          : { status: 'unavailable' as const, reason: 'service' as const };
        const metadata = metadataRead.status === 'available' ? { status: 'available' as const, data: filterOptions(metadataRead.data) } : metadataRead;
        if (metadata.status === 'refused' || metadata.status === 'expired' || metadata.status === 'not-found' || (metadata.status === 'unavailable' && metadata.reason === 'malformed')) return metadata;
        const query = parsed.data;
        if ((query.subjectId && (metadata.status !== 'available' || !metadata.data.subjects.some(option => option.id === query.subjectId)))
          || (query.levelId && (metadata.status !== 'available' || !metadata.data.levels.some(option => option.id === query.levelId)))) return { status: 'refused' };
        const params = { query: aggregateQuery(query) };
        const omitted = Promise.resolve({ status: 'unavailable' as const, reason: 'service' as const });
        const [trend, mastery, stats] = await Promise.all([
          section && section !== 'trend' ? omitted : read(client.GET('/v1/lms/progress/score_trend', { params }), trendResponseSchema),
          section && section !== 'mastery' ? omitted : read(client.GET('/v1/lms/progress/mastery', { params }), masteryResponseSchema),
          section && section !== 'stats' ? omitted : read(client.GET('/v1/lms/progress/subject_level_stats', { params }), statsResponseSchema),
        ]);
        const sections = [metadata, trend, mastery, stats];
        // A refusal or unknown projection invalidates the whole result, including successful siblings.
        const unsafe = sections.find(section => section.status === 'refused' || section.status === 'expired' || section.status === 'not-found' || (section.status === 'unavailable' && section.reason === 'malformed'));
        if (unsafe && unsafe.status !== 'available') return unsafe;
        if (stats.status === 'available' && ((query.subjectId && stats.data.subjectId !== query.subjectId) || (query.levelId && stats.data.levelId !== query.levelId))) return { status: 'unavailable', reason: 'malformed' };
        if (trend.status === 'available' && trend.data.some(row => (params.query.from && Date.parse(row.date) < Date.parse(params.query.from)) || (params.query.to && Date.parse(row.date) > Date.parse(params.query.to)))) return { status: 'unavailable', reason: 'malformed' };
        return { status: 'available', data: { scope: actor.scope, query, metadata, trend, mastery, stats } };
      } catch { return { status: 'unavailable', reason: 'network' }; }
    },
  };
}
export const getProgressPage = cache((query: unknown) => createProgressService({ baseUrl: process.env.LMS_API_BASE_URL }).read(query));
