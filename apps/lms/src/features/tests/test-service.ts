import 'server-only';
import { z } from 'zod';
import { completeSnapshot, sameSnapshot, snapshotSchema, validSnapshot } from './answer-snapshot';
import type { SaveOutcome } from './autosave-queue';
import { cache } from 'react';
import { createHash } from 'node:crypto';
import { getShellAccess } from '@/features/access/access-service';
import { routeRegistry, studentCapabilityEligible } from '@/features/access/route-registry';
import { readPrivateToken } from '@/lib/auth/session-adapter';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import { responseFailure, type Result } from '@/features/shell/result';
import { detailResponseSchema, documentIdSchema, listResponseSchema, startBodySchema, startInputSchema, startResponseSchema, submittedResponseSchema, testQuerySchema, type AttemptReceipt, type ListedTest, type StartInput, type TestDefinition } from './test-schema';
import { collectComplete, type CollectionPage } from '@/features/work/complete-collection';
const detailOperation = 'GET:/api/v1/lms/online_tests/{testId}';
const startOperation = 'POST:/api/v1/lms/online_tests/{testId}/attempts';
const saveOperation = 'PUT:/api/v1/lms/online_tests/{testId}/attempts/{attemptId}';
const saveInputSchema = startInputSchema.required({ attemptId: true }).extend({ answers: snapshotSchema, revision: z.number().int().nonnegative().safe() });
const saveBodySchema = z.strictObject({ data: z.strictObject({ answers: snapshotSchema }) });
export type SaveInput = z.infer<typeof saveInputSchema>;
const resultOperation = 'GET:/api/v1/lms/online_tests/{testId}/result';
export type TestIdentity = { scope: string; operations: readonly string[] };
export async function testIdentity(): Promise<TestIdentity | undefined> {
  const shell = await getShellAccess();
  const capability = routeRegistry.find(route => route.href === '/tests')!;
  if (shell.status !== 'available' || !studentCapabilityEligible(shell.access, shell.membership, capability)) return undefined;
  const token = await readPrivateToken();
  const binding = token && typeof token.sub === 'string' && typeof token.jti === 'string' ? [token.sub, token.jti] : !token && shell.session.email ? [shell.session.email, shell.session.expires] : undefined;
  return binding ? { scope: createHash('sha256').update(JSON.stringify(binding)).digest('hex'), operations: shell.access.operations } : undefined;
}
export type TestList = { tests: ListedTest[]; page: number; pageCount?: number };
export function createTestService(options: LmsServerClientOptions, identity: () => Promise<TestIdentity | undefined> = testIdentity) {
  const client = () => createLmsServerClient(options);
  const malformed = { status: 'unavailable', reason: 'malformed' } as const;
  async function detail(testId: string): Promise<Result<TestDefinition>> {
    if (!documentIdSchema.safeParse(testId).success) return { status: 'not-found' };
    try {
      const result = await client().GET('/v1/lms/online_tests/{testId}', { params: { path: { testId } } });
      const failure = responseFailure(result.response); if (failure) return failure;
      const parsed = detailResponseSchema.safeParse(result.data);
      return parsed.success && parsed.data.data.documentId === testId ? { status: 'available', data: parsed.data.data } : malformed;
    } catch (error) { return error instanceof SyntaxError ? malformed : { status: 'unavailable', reason: 'network' }; }
  }
  async function readPage(page: number, pageSize: number): Promise<Result<CollectionPage<ListedTest>>> {
    try {
      const result = await client().GET('/v1/lms/online_tests', { params: { query: { page, pageSize } } });
      const failure = responseFailure(result.response); if (failure) return failure;
      const parsed = listResponseSchema.safeParse(result.data); if (!parsed.success) return malformed;
      const { data: tests, meta } = parsed.data;
      const p = meta?.pagination;
      if (!p || new Set(tests.map(test => test.documentId)).size !== tests.length || p.page !== page || p.pageSize !== pageSize || p.pageCount !== Math.ceil(p.total / pageSize)
        || tests.length !== Math.min(pageSize, Math.max(0, p.total - (page - 1) * pageSize))) return malformed;
      return { status: 'available', data: { rows: tests, page, pageSize, pageCount: p.pageCount, total: p.total } };
    } catch (error) { return error instanceof SyntaxError ? malformed : { status: 'unavailable', reason: 'network' }; }
  }
  return {
    detail,
    async save(raw: SaveInput): Promise<SaveOutcome> {
      const input = saveInputSchema.safeParse(raw); if (!input.success) return malformed;
      const { testId, scope, attemptId, answers } = input.data;
      const actor = await identity();
      if (!actor || actor.scope !== scope || ![detailOperation, startOperation, saveOperation].every(operation => actor.operations.includes(operation))) return { status: 'refused' };
      const definition = await detail(testId); if (definition.status !== 'available') return definition;
      if (!validSnapshot(definition.data, answers)) return malformed;
      try {
        const result = await client().PUT('/v1/lms/online_tests/{testId}/attempts/{attemptId}', { params: { path: { testId, attemptId } }, body: saveBodySchema.parse({ data: { answers } }) });
        if (result.response.status === 409) return { status: 'conflict' };
        const failure = responseFailure(result.response); if (failure) return failure;
        const parsed = startResponseSchema.safeParse(result.data);
        if (!parsed.success || parsed.data.data.documentId !== attemptId || parsed.data.data.attemptStatus !== 'IN_PROGRESS' || !parsed.data.data.answers) return malformed;
        const accepted = parsed.data.data.answers.map(answer => ({ questionId: answer.question.documentId, selectedOptionIndices: answer.selectedOptionIndices }));
        if (!validSnapshot(definition.data, accepted, false)) return malformed;
        const snapshot = completeSnapshot(definition.data, accepted);
        return sameSnapshot(snapshot, answers) ? { status: 'available', data: snapshot } : malformed;
      } catch (error) { return error instanceof SyntaxError ? malformed : { status: 'unavailable', reason: 'network' }; }
    },
    async list(rawQuery: unknown = {}): Promise<Result<TestList>> {
      const query = testQuerySchema.safeParse(rawQuery);
      if (!query.success) return { status: 'not-found' };
      const result = await readPage(query.data.page, 25);
      return result.status === 'available' ? { status: 'available', data: { tests: result.data.rows, page: result.data.page, pageCount: result.data.pageCount } } : result;
    },
    /** Every admitted test with the caller's own state (lms-phase-16-student-clarity item 1), read to completion. */
    all(): Promise<Result<ListedTest[]>> {
      return collectComplete(page => readPage(page, 100), test => test.documentId);
    },
    async start(raw: StartInput): Promise<Result<AttemptReceipt>> {
      const input = startInputSchema.safeParse(raw);
      if (!input.success) return malformed;
      const { testId, scope, attemptId } = input.data;
      const actor = await identity();
      if (!actor || actor.scope !== scope || ![detailOperation, startOperation].every(operation => actor.operations.includes(operation))) return { status: 'refused' };
      // Re-read the complete admitted definition before an explicit mutation, including retries.
      const definition = await detail(testId); if (definition.status !== 'available') return definition;
      try {
        const result = await client().POST('/v1/lms/online_tests/{testId}/attempts', { params: { path: { testId } }, body: startBodySchema.parse({ data: {} }) });
        if (result.response.status === 409) {
          // A conflict alone is not proof of submission. Confirm the owned submitted record.
          if (!actor.operations.includes(resultOperation)) return { status: 'refused' };
          const submitted = await client().GET('/v1/lms/online_tests/{testId}/result', { params: { path: { testId } } });
          const failure = responseFailure(submitted.response); if (failure) return failure;
          const parsed = submittedResponseSchema.safeParse(submitted.data);
          if (!parsed.success || (attemptId && parsed.data.documentId !== attemptId)) return malformed;
          return { status: 'available', data: parsed.data };
        }
        const failure = responseFailure(result.response); if (failure) return failure;
        const parsed = startResponseSchema.safeParse(result.data);
        if (!parsed.success || (attemptId && parsed.data.data.documentId !== attemptId)) return malformed;
        const receipt = parsed.data.data;
        const accepted = (receipt.answers ?? []).map(answer => ({ questionId: answer.question.documentId, selectedOptionIndices: answer.selectedOptionIndices }));
        if (!validSnapshot(definition.data, accepted, false)) return malformed;
        if (receipt.attemptStatus === 'SUBMITTED') return { status: 'available', data: { documentId: receipt.documentId, attemptStatus: receipt.attemptStatus } };
        if (!receipt.answers) return malformed;
        return { status: 'available', data: { documentId: receipt.documentId, attemptStatus: receipt.attemptStatus, startedAt: receipt.startedAt, elapsedSeconds: receipt.elapsedSeconds,
          admission: { definition: definition.data, attemptId: receipt.documentId, answers: completeSnapshot(definition.data, accepted), startedAt: receipt.startedAt, elapsedSeconds: receipt.elapsedSeconds, receivedAt: Date.now() } } };
      } catch (error) { return error instanceof SyntaxError ? malformed : { status: 'unavailable', reason: 'network' }; }
    },
  };
}
export const getTestList = cache(async (query: unknown) => {
  if (!await testIdentity()) return { status: 'refused' as const };
  return createTestService({ baseUrl: process.env.LMS_API_BASE_URL }).list(query);
});
/** The complete own-state test inventory for this request; joins and To do read it, never a browser guess. */
export const getAllTests = cache(async (): Promise<Result<ListedTest[]>> => {
  if (!await testIdentity()) return { status: 'refused' as const };
  return readAllTests();
});
/** The same request-local complete read for a caller that has already checked the Student tests capability. */
export const readAllTests = cache((): Promise<Result<ListedTest[]>> => createTestService({ baseUrl: process.env.LMS_API_BASE_URL }).all());
export const getTestIntroduction = cache(async (testId: string, query: unknown = {}) => {
  if (!documentIdSchema.safeParse(testId).success || !testQuerySchema.omit({ page: true }).safeParse(query).success) return { status: 'not-found' as const };
  const actor = await testIdentity();
  if (!actor || !actor.operations.includes(detailOperation)) return { status: 'refused' as const };
  const result = await createTestService({ baseUrl: process.env.LMS_API_BASE_URL }).detail(testId);
  return result.status === 'available' ? { ...result, scope: actor.scope, canStart: actor.operations.includes(startOperation) } : result;
});
