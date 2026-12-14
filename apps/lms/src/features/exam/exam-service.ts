import 'server-only';
import { z } from 'zod';
import { createStrapiClient } from '@idambox/strapi-client';
import type { paths } from '@/lib/api/generated/schema';
import { forwardClientAddress } from '@/lib/api/client-address';
import { responseFailure, type Result } from '@/features/shell/result';
import { completeSnapshot, sameSnapshot, snapshotSchema, validSnapshot } from '@/features/tests/answer-snapshot';
import { startResponseSchema, type PlayerAdmission } from '@/features/tests/test-schema';
import type { SaveInput } from '@/features/tests/test-service';
import type { SaveOutcome } from '@/features/tests/autosave-queue';
import { examScope, examSessionSchema, examSubmitSchema, examTokenSchema } from './exam-schema';

import { boundedExamImage, validExamImage, type ExamImageBytes } from './exam-image-data';

type Options = { baseUrl: string | undefined; fetch?: (request: Request) => Promise<Response>; clientAddress?: string };
type Session = z.infer<typeof examSessionSchema>['data'];
const malformed = { status: 'unavailable', reason: 'malformed' } as const;
const saveSchema = z.strictObject({ testId: z.string(), attemptId: z.string(), scope: z.literal(examScope), answers: snapshotSchema, revision: z.number().int().nonnegative().safe() });
/** Token-only transport. Never imports a session adapter or forwards incoming credentials. */
export function createExamService(token: string, options: Options) {
  const params = { header: { 'x-lms-exam-token': token } };
  function client() {
    const api = createStrapiClient<paths>({ baseUrl: options.baseUrl, fetch: options.fetch, getHeaders: async () => undefined });
    api.use({ onRequest({ request }) {
      const path = new URL(request.url).pathname;
      if (!/\/v1\/lms\/exam\/(session|attempt|attempt\/submit|files\/[a-z0-9]{24})$/.test(path) || new URL(request.url).search) throw new Error('Exam operation unavailable.');
      const headers = new Headers(request.headers);
      for (const name of ['authorization', 'cookie', 'x-lms-dev-identity']) headers.delete(name);
      forwardClientAddress(headers, options.clientAddress);
      headers.set('Cache-Control', 'no-store');
      return new Request(request, { headers, cache: 'no-store', credentials: 'omit', redirect: 'error' });
    } });
    return api;
  }
  function admission(session: Session, receivedAt: number): PlayerAdmission | undefined {
    const attempt = session.attempt;
    if (!attempt) return undefined;
    const answers = attempt.answers.map(answer => ({ questionId: answer.question.documentId, selectedOptionIndices: answer.selectedOptionIndices }));
    if (!validSnapshot(session.test, answers, false)) return undefined;
    return { definition: session.test, attemptId: attempt.documentId, answers: completeSnapshot(session.test, answers), startedAt: attempt.startedAt, elapsedSeconds: attempt.elapsedSeconds, receivedAt, linkExpiresAt: session.expiresAt };
  }
  async function session(): Promise<Result<{ session: Session; admission?: PlayerAdmission }>> {
    if (!examTokenSchema.safeParse(token).success) return { status: 'not-found' };
    try {
      const result = await client().GET('/v1/lms/exam/session', { params });
      const failure = responseFailure(result.response); if (failure) return failure;
      const parsed = examSessionSchema.safeParse(result.data); if (!parsed.success) return malformed;
      const player = admission(parsed.data.data, Date.now());
      if (parsed.data.data.attempt && !player) return malformed;
      return { status: 'available', data: { session: parsed.data.data, admission: player } };
    } catch { return { status: 'unavailable', reason: 'network' }; }
  }
  return {
    session,
    async image(fileId: unknown): Promise<Result<ExamImageBytes>> {
      if (!examTokenSchema.safeParse(token).success || typeof fileId !== 'string' || !/^[a-z0-9]{24}$/.test(fileId)) return { status: 'not-found' };
      try {
        const api = client();
        api.use({ onResponse: ({ response }) => boundedExamImage(response) });
        const result = await api.GET('/v1/lms/exam/files/{fileId}', { params: { path: { fileId }, header: params.header }, parseAs: 'arrayBuffer' });
        const failure = responseFailure(result.response); if (failure) return failure;
        if (!(result.data instanceof ArrayBuffer)) return malformed;
        const data = { bytes: new Uint8Array(result.data), mime: result.response.headers.get('content-type')?.trim().toLowerCase() ?? '' };
        return validExamImage(data) ? { status: 'available', data } : malformed;
      } catch { return malformed; }
    },
    async start(): Promise<Result<PlayerAdmission>> {
      const current = await session(); if (current.status !== 'available') return current;
      try {
        const result = await client().POST('/v1/lms/exam/attempt', { params, body: { data: {} } });
        const failure = responseFailure(result.response); if (failure) return failure;
        const parsed = startResponseSchema.safeParse(result.data);
        if (!parsed.success || parsed.data.data.attemptStatus !== 'IN_PROGRESS' || !parsed.data.data.answers) return malformed;
        // Redemption shortens the link to its window; read the session again so the player counts down to that end.
        const redeemed = await session(); if (redeemed.status !== 'available') return redeemed;
        if (redeemed.data.session.attempt?.documentId !== parsed.data.data.documentId || !redeemed.data.admission) return malformed;
        return { status: 'available', data: redeemed.data.admission };
      } catch { return { status: 'unavailable', reason: 'network' }; }
    },
    async save(raw: SaveInput): Promise<SaveOutcome> {
      const input = saveSchema.safeParse(raw); if (!input.success) return malformed;
      const current = await session(); if (current.status !== 'available') return current;
      const { test, attempt } = current.data.session;
      if (test.documentId !== input.data.testId || attempt?.documentId !== input.data.attemptId || !validSnapshot(test, input.data.answers)) return malformed;
      try {
        const result = await client().PUT('/v1/lms/exam/attempt', { params, body: { data: { answers: input.data.answers } } });
        if (result.response.status === 409) return { status: 'conflict' };
        const failure = responseFailure(result.response); if (failure) return failure;
        const parsed = startResponseSchema.safeParse(result.data);
        if (!parsed.success || parsed.data.data.documentId !== attempt.documentId || parsed.data.data.attemptStatus !== 'IN_PROGRESS' || !parsed.data.data.answers) return malformed;
        const accepted = parsed.data.data.answers.map(answer => ({ questionId: answer.question.documentId, selectedOptionIndices: answer.selectedOptionIndices }));
        if (!validSnapshot(test, accepted, false)) return malformed;
        const snapshot = completeSnapshot(test, accepted);
        return sameSnapshot(snapshot, input.data.answers) ? { status: 'available', data: snapshot } : malformed;
      } catch { return { status: 'unavailable', reason: 'network' }; }
    },
    async submit(): Promise<Result<{ documentId: string }>> {
      if (!examTokenSchema.safeParse(token).success) return { status: 'not-found' };
      try {
        const result = await client().POST('/v1/lms/exam/attempt/submit', { params, body: { data: {} } });
        const failure = responseFailure(result.response); if (failure) return failure;
        return examSubmitSchema.safeParse(result.data).success ? { status: 'available', data: { documentId: '' } } : malformed;
      } catch { return { status: 'unavailable', reason: 'network' }; }
    },
  };
}
