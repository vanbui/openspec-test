import 'server-only';
import { cache } from 'react';
import { createHash } from 'node:crypto';
import { renderMathMarkdown, type SafeMathHtml } from '@idambox/math-markdown/render-math-markdown';
import { getShellAccess } from '@/features/access/access-service';
import { routeRegistry, studentCapabilityEligible } from '@/features/access/route-registry';
import { readPrivateToken } from '@/lib/auth/session-adapter';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import { responseFailure, type Result } from '@/features/shell/result';
import { actionInputSchema, acknowledgementSchema, documentIdSchema, selectionInputSchema, selectionResponseSchema, setsResponseSchema, practiceQuerySchema, topicsResponseSchema, type PracticeSet, type PracticeInput, type PracticeTopic, type SelectionInput, type Acknowledgement } from './practice-schema';
import { classesResponseSchema } from '@/features/classes/classes-schema';
import { collectComplete } from '@/features/work/complete-collection';
import { subjectChoices, type ReviewMode, type SubjectChoice } from './practice-links';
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
  const malformed = { status: 'unavailable', reason: 'malformed' } as const;
  const network = { status: 'unavailable', reason: 'network' } as const;
  return {
    /** UI16-17: every enrolled class, read to completion, as subject-level choices; any failed page leaves them unknown. */
    async choices(): Promise<Result<SubjectChoice[]>> {
      const classes = await collectComplete(async page => {
        try {
          const result = await client().GET('/v1/lms/classes', { params: { query: { page, pageSize: 100 } } });
          const failure = responseFailure(result.response); if (failure) return failure;
          const parsed = classesResponseSchema.safeParse(result.data); const p = parsed.success ? parsed.data.meta?.pagination : undefined;
          if (!parsed.success || !p) return malformed;
          return { status: 'available', data: { rows: parsed.data.data, page: p.page, pageSize: p.pageSize, pageCount: p.pageCount, total: p.total } };
        } catch { return network; }
      }, (row, ) => row.documentId ?? JSON.stringify(row));
      return classes.status === 'available' ? { status: 'available', data: subjectChoices(classes.data.map(row => row.subjectLevel)) } : classes;
    },
    /** Item 2 shape A: the complete topic catalogue for one enrolled subject-level, zero-question topics included. */
    async topics(subjectId: string, levelId: string, subjectLevelId: string): Promise<Result<PracticeTopic[]>> {
      const topics = await collectComplete(async page => {
        try {
          const result = await client().GET('/v1/lms/practice/{subjectId}/topics', { params: { path: { subjectId }, query: { levelId, page, pageSize: 100 } } });
          const failure = responseFailure(result.response); if (failure) return failure;
          const parsed = topicsResponseSchema.safeParse(result.data); if (!parsed.success) return malformed;
          const p = parsed.data.meta.pagination;
          return { status: 'available', data: { rows: parsed.data.data, page: p.page, pageSize: p.pageSize, pageCount: p.pageCount, total: p.total } };
        } catch { return network; }
      }, row => row.knowledgePointId);
      if (topics.status !== 'available') return topics;
      // Every row belongs to the requested subject-level; anything else is a scope error, not a topic.
      return topics.data.every(row => row.subjectLevel.documentId === subjectLevelId && row.subjectLevel.subject.documentId === subjectId) ? topics : malformed;
    },
    /** Item 2 shape C: the caller's own selected items, due (default) or all, narrowed by level and topic, read completely. */
    async selected(subjectId: string, filters: { levelId: string; knowledgePointId?: string; review: ReviewMode }): Promise<Result<PracticeSet[]>> {
      const sets = await collectComplete(async page => {
        try {
          const result = await client().GET('/v1/lms/practice/{subjectId}', { params: { path: { subjectId }, query: { page, pageSize: 25, levelId: filters.levelId, review: filters.review, ...(filters.knowledgePointId ? { knowledgePointId: filters.knowledgePointId } : {}) } } });
          const failure = responseFailure(result.response); if (failure) return failure;
          const parsed = setsResponseSchema.safeParse(result.data); const p = parsed.success ? parsed.data.meta?.pagination : undefined;
          if (!parsed.success || !p || parsed.data.data.some(set => set.subjectLevel.subject.documentId !== subjectId)) return malformed;
          return { status: 'available', data: { rows: parsed.data.data, page: p.page, pageSize: p.pageSize, pageCount: p.pageCount, total: p.total } };
        } catch { return network; }
      }, set => set.documentId);
      if (sets.status !== 'available') return sets;
      const items = sets.data.flatMap(set => set.items.map(item => item.documentId));
      return new Set(items).size === items.length ? sets : malformed;
    },
    /** UI16-18: only Start practice selects bank questions; success is the server's acknowledgement, never assumed. */
    async select(raw: SelectionInput): Promise<Result<true>> {
      const parsed = selectionInputSchema.safeParse(raw);
      if (!parsed.success) return malformed;
      const input = parsed.data;
      const actor = await identity();
      if (!actor || actor.scope !== input.scope || !actor.operations.includes('POST:/api/v1/lms/question_sets/materialize')) return { status: 'refused' };
      try {
        const result = await client().POST('/v1/lms/question_sets/materialize', { body: { data: { subjectLevelId: input.subjectLevelId, ...(input.knowledgePointId ? { knowledgePointId: input.knowledgePointId } : {}) } } });
        const failure = result.response.ok ? undefined : responseFailure(result.response);
        if (failure) return failure;
        const ack = selectionResponseSchema.safeParse(result.data);
        return ack.success && (!ack.data.data.subjectLevel || ack.data.data.subjectLevel.documentId === input.subjectLevelId) ? { status: 'available', data: true } : malformed;
      } catch { return network; }
    },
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
        // STU-12: the explanation comes back only with the Student's own stored answer, rendered here on the server.
        const { explanation, ...acknowledged } = ack.data.data;
        return { status: 'available', data: { ...acknowledged, explanationHtml: explanation?.trim() ? renderMathMarkdown(explanation) : null } };
      } catch { return { status: 'unavailable', reason: 'network' }; }
    },
  };
}
export type PracticeAcknowledgement = Omit<Acknowledgement, 'explanation'> & { explanationHtml: SafeMathHtml | null };
export type PracticeOutcome = Result<PracticeAcknowledgement>;
export const getPracticePage = cache(async (subjectId?: string, query: unknown = {}) => {
  const actor = await practiceIdentity();
  if (!actor || (subjectId && !actor.operations.includes('GET:/api/v1/lms/practice/{subjectId}'))) return { status: 'refused' as const };
  const result = await createPracticeService({ baseUrl: process.env.LMS_API_BASE_URL }).read(subjectId, query);
  return result.status === 'available' ? { ...result, scope: actor.scope } : result;
});

/** /practice: the complete enrolled subject choices for an admitted Student. */
export const getPracticeChoices = cache(async (): Promise<Result<SubjectChoice[]> & { scope?: string }> => {
  const actor = await practiceIdentity();
  if (!actor) return { status: 'refused' };
  const result = await createPracticeService({ baseUrl: process.env.LMS_API_BASE_URL }).choices();
  return result.status === 'available' ? { ...result, scope: actor.scope } : result;
});
export const readPracticeTopics = cache((subjectId: string, levelId: string, subjectLevelId: string) => createPracticeService({ baseUrl: process.env.LMS_API_BASE_URL }).topics(subjectId, levelId, subjectLevelId));
export const readSelectedPractice = cache((subjectId: string, levelId: string, knowledgePointId: string | undefined, review: ReviewMode) =>
  createPracticeService({ baseUrl: process.env.LMS_API_BASE_URL }).selected(subjectId, { levelId, knowledgePointId, review }));
