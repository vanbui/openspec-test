import 'server-only';
import { cache } from 'react';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import { responseFailure, type Result } from '@/features/shell/result';
import { testIdentity, type TestIdentity } from './test-service';
import { documentIdSchema, resultResponseSchema, startBodySchema, submissionOriginSchema, submitBodySchema, submitResponseSchema, type SubmissionOrigin } from './test-schema';
import { materializeBodySchema, materializeResponseSchema, resultInputSchema, testResult, validResult, type ResultInput, type TestResult } from './result-schema';
export const resultOperations = {
  result: 'GET:/api/v1/lms/online_tests/{testId}/result',
  submit: 'POST:/api/v1/lms/online_tests/{testId}/attempts/{attemptId}/submit', materialize: 'POST:/api/v1/lms/question_sets/materialize',
};
export type Outcome<T> = Result<T> | { status: 'conflict' };
const malformed = { status: 'unavailable', reason: 'malformed' } as const;
const failure = (response: Response) => response.status === 409 ? { status: 'conflict' as const } : responseFailure(response);
const caught = (error: unknown) => error instanceof SyntaxError ? malformed : { status: 'unavailable', reason: 'network' } as const;
export function createResultService(options: LmsServerClientOptions, identity: () => Promise<TestIdentity | undefined> = testIdentity) {
  const client = () => createLmsServerClient(options);
  async function permitted(scope: string | undefined, operations: string[]) {
    const actor = await identity();
    return actor && (!scope || actor.scope === scope) && operations.every(operation => actor.operations.includes(operation)) ? actor : undefined;
  }
  /** P16-10: the own submitted result is self-contained; no player definition or Tutor preview is read with it. */
  async function read(testId: string, attemptId?: string, scope?: string): Promise<Outcome<TestResult>> {
    if (!documentIdSchema.safeParse(testId).success || (attemptId !== undefined && !documentIdSchema.safeParse(attemptId).success)) return { status: 'not-found' };
    const actor = await permitted(scope, [resultOperations.result]);
    if (!actor) return { status: 'refused' };
    try {
      const response = await client().GET('/v1/lms/online_tests/{testId}/result', { params: { path: { testId } } });
      const refused = failure(response.response); if (refused) return refused;
      const parsed = resultResponseSchema.safeParse(response.data);
      if (!parsed.success || parsed.data.data.definition.documentId !== testId || (attemptId && parsed.data.data.documentId !== attemptId) || !validResult(parsed.data.data.definition, parsed.data.data)) return malformed;
      if (!await permitted(actor.scope, [resultOperations.result])) return { status: 'refused' };
      return { status: 'available', data: testResult(parsed.data.data) };
    } catch (error) { return caught(error); }
  }
  async function bound(raw: ResultInput, operation: string) {
    const input = resultInputSchema.safeParse(raw);
    if (!input.success) return undefined;
    return await permitted(input.data.scope, [resultOperations.result, operation]) ? input.data : undefined;
  }
  return {
    read,
    /**
     * Submits once with its origin: EXPLICIT for the Student's own submit, TIMER_EXPIRED only from the timer path. The
     * server decides whether the timer claim is true and keeps the first stored origin; this layer never claims it.
     */
    async submit(raw: ResultInput, rawOrigin: SubmissionOrigin = 'EXPLICIT'): Promise<Outcome<{ documentId: string }>> {
      const origin = submissionOriginSchema.safeParse(rawOrigin);
      if (!resultInputSchema.safeParse(raw).success || !origin.success) return malformed;
      const input = await bound(raw, resultOperations.submit); if (!input) return { status: 'refused' };
      const existing = await read(input.testId, input.attemptId, input.scope);
      if (existing.status === 'available') return { status: 'available', data: { documentId: existing.data.result.documentId } };
      if (existing.status !== 'refused') return existing;
      if (!await bound(input, resultOperations.submit)) return { status: 'refused' };
      let outcome: Outcome<{ documentId: string }>;
      try {
        const response = await client().POST('/v1/lms/online_tests/{testId}/attempts/{attemptId}/submit', { params: { path: { testId: input.testId, attemptId: input.attemptId } }, body: submitBodySchema.parse({ data: { submissionOrigin: origin.data } }) });
        const refused = failure(response.response);
        const parsed = submitResponseSchema.safeParse(response.data);
        outcome = refused ?? (parsed.success && parsed.data.data.documentId === input.attemptId ? { status: 'available', data: { documentId: input.attemptId } } : malformed);
      } catch (error) { outcome = caught(error); }
      if (!await bound(input, resultOperations.submit)) return { status: 'refused' };
      if (outcome.status === 'available') return outcome;
      // Response loss, a stale tab or an ended session is not evidence of success.
      if (['unavailable', 'expired', 'conflict'].includes(outcome.status)) {
        if (!await bound(input, resultOperations.submit)) return { status: 'refused' };
        const confirmed = await read(input.testId, input.attemptId, input.scope);
        if (confirmed.status === 'available') return { status: 'available', data: { documentId: confirmed.data.result.documentId } };
      }
      return outcome;
    },
    /** The optional historical repair (UI16-20): explicit, never on a result read, and confirmed only by its response. */
    async materialize(raw: ResultInput): Promise<Outcome<{ documentId: string }>> {
      if (!resultInputSchema.safeParse(raw).success) return malformed;
      const input = await bound(raw, resultOperations.materialize); if (!input) return { status: 'refused' };
      const owned = await read(input.testId, input.attemptId, input.scope); if (owned.status !== 'available') return owned;
      if (!await bound(input, resultOperations.materialize)) return { status: 'refused' };
      try {
        const response = await client().POST('/v1/lms/question_sets/materialize', { body: materializeBodySchema.parse({ data: { attemptId: input.attemptId } }) });
        const refused = failure(response.response); if (refused) return refused;
        const parsed = materializeResponseSchema.safeParse(response.data);
        if (!parsed.success || new Set(parsed.data.data.items.map(item => item.documentId)).size !== parsed.data.data.items.length || new Set(parsed.data.data.items.map(item => item.question.documentId)).size !== parsed.data.data.items.length) return malformed;
        if (!await bound(input, resultOperations.materialize)) return { status: 'refused' };
        return { status: 'available', data: { documentId: parsed.data.data.documentId } };
      } catch (error) { return caught(error); }
    },
  };
}
export const getTestResult = cache(async (testId: string, query: unknown) => {
  if (!startBodySchema.shape.data.safeParse(query).success) return { status: 'not-found' as const };
  const actor = await testIdentity(); if (!actor) return { status: 'refused' as const };
  const result = await createResultService({ baseUrl: process.env.LMS_API_BASE_URL }).read(testId, undefined, actor.scope);
  return result.status === 'available' ? { ...result, scope: actor.scope, canMaterialize: actor.operations.includes(resultOperations.materialize) } : result;
});
