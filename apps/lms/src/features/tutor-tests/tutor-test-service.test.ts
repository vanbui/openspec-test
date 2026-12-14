// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('@/features/access/access-service', () => ({ getShellAccess: vi.fn() }));
vi.mock('@/lib/auth/session-adapter', () => ({ readPrivateToken: vi.fn(async () => ({ sub: 'current-tutor', jti: 'current-session' })) }));
import { getShellAccess } from '@/features/access/access-service';
import { createTutorTestService } from './tutor-test-service';
import { previewResponseSchema } from './tutor-test-schema';
import { previewCapability } from '@/features/access/route-registry';
const testId = 't'.repeat(24), scope = 'b'.repeat(64);
const actor = async () => ({ scope, operations: [previewCapability.operation] });
const fixture = () => ({ documentId: testId, testType: 'MODULE', deliveryMode: 'ONLINE', passages: [], questions: [{ documentId: 'q'.repeat(24), body: 'Synthetic question', answerMode: 'SINGLE', options: [{ text: 'One', isCorrect: true }, { text: 'Two', isCorrect: false }], explanation: 'Synthetic explanation' }] });
const options = (fetch: (request: Request) => Promise<Response>) => ({ baseUrl: 'https://strapi.test/api', getCredentials: async () => ({ authorization: 'Bearer current' }), fetch });
describe('scoped Tutor preview', () => {
  it('requires the default current Function and preview operation without Student enrolment', async () => {
    const fetch = vi.fn(async () => Response.json({ data: fixture() }));
    for (const functionGranted of [false, true]) for (const operationGranted of [false, true]) {
      vi.mocked(getShellAccess).mockResolvedValue({
        status: 'available', session: { displayName: 'Tutor' }, navigation: [], membership: { status: 'available', hasStudentEnrolment: false },
        access: { displayName: 'Tutor', functions: functionGranted ? [{ name: 'Preview', menuPath: previewCapability.menuPath }] : [], operations: operationGranted ? [previewCapability.operation] : [] },
      });
      const result = await createTutorTestService(options(fetch))(testId);
      expect(result.status).toBe(functionGranted && operationGranted ? 'available' : 'refused');
    }
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('reads only preview with current bearer and private no-store, without Student enrolment or writes', async () => {
    const fetch = vi.fn(async (_request: Request) => Response.json({ data: fixture() }));
    const result = await createTutorTestService(options(fetch), actor)(testId);
    expect(result).toMatchObject({ status: 'available', scope, data: { documentId: testId } });
    expect(fetch).toHaveBeenCalledTimes(1);
    const request = fetch.mock.calls[0][0];
    expect(request.url).toBe(`https://strapi.test/api/v1/lms/online_tests/${testId}/preview`);
    expect(request.method).toBe('GET'); expect(request.cache).toBe('no-store');
    expect(request.headers.get('authorization')).toBe('Bearer current');
    expect(request.headers.get('cache-control')).toBe('private, no-store');
  });
  it('refuses invalid ids and missing operation before transport', async () => {
    const fetch = vi.fn();
    for (const id of ['bad', '../private', 'A'.repeat(24)]) expect((await createTutorTestService(options(fetch), actor)(id)).status).toBe('not-found');
    for (const identity of [async () => undefined, async () => ({ scope, operations: ['GET:/api/v1/lms/online_tests/{testId}'] })]) expect((await createTutorTestService(options(fetch), identity)(testId)).status).toBe('refused');
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each([400, 401, 403, 404, 409, 429, 503])('discards even a positive body on HTTP %s', async status => {
    const result = await createTutorTestService(options(async () => Response.json({ data: fixture() }, { status })), actor)(testId);
    expect(result.status).toBe(({ 400: 'refused', 401: 'expired', 403: 'refused', 404: 'not-found', 409: 'conflict', 429: 'rate-limited', 503: 'unavailable' })[status]);
    expect(result).not.toHaveProperty('data');
  });
  it('rejects entrance, foreign, duplicate, unknown and incomplete projections', async () => {
    for (const data of [{ ...fixture(), testType: 'ENTRANCE' }, { ...fixture(), documentId: 'f'.repeat(24) }, { ...fixture(), questions: undefined }, { ...fixture(), questions: [...fixture().questions, ...fixture().questions] }, { ...fixture(), attemptId: 'a'.repeat(24) }, { ...fixture(), questions: [{ ...fixture().questions[0], body: undefined }] }]) {
      expect(await createTutorTestService(options(async () => Response.json({ data })), actor)(testId)).toEqual({ status: 'unavailable', reason: 'malformed' });
    }
  });
  it('admits explicit empty questions and absent optional explanations without inventing content', () => {
    expect(previewResponseSchema.safeParse({ data: { ...fixture(), questions: [] } }).success).toBe(true);
    expect(previewResponseSchema.safeParse({ data: { ...fixture(), questions: [{ ...fixture().questions[0], explanation: undefined }] } }).success).toBe(true);
  });
  it('rejects whitespace-only required prompts and options', () => {
    for (const question of [
      { ...fixture().questions[0], body: '   ' },
      { ...fixture().questions[0], options: [{ text: ' ', isCorrect: true }, { text: 'Two', isCorrect: false }] },
    ]) expect(previewResponseSchema.safeParse({ data: { ...fixture(), questions: [question] } }).success).toBe(false);
  });
  it('accepts supplied multiple correct options and strips file delivery locations', async () => {
    const data = { ...fixture(), questions: [{ ...fixture().questions[0], answerMode: 'MULTIPLE', images: [{ documentId: 'f'.repeat(24), downloadUrl: 'https://private.invalid/file' }], options: [{ text: 'One', isCorrect: true }, { text: 'Two', isCorrect: true }] }] };
    const result = await createTutorTestService(options(async () => Response.json({ data })), actor)(testId);
    expect(result.status).toBe('available'); expect(JSON.stringify(result)).not.toContain('private.invalid');
  });
  it('drops in-flight answers on grant revocation or a replaced session', async () => {
    for (const current of [undefined, { scope: 'c'.repeat(64), operations: [previewCapability.operation] }, { scope, operations: [] }]) {
      const identity = vi.fn().mockResolvedValueOnce(await actor()).mockResolvedValueOnce(current);
      expect(await createTutorTestService(options(async () => Response.json({ data: fixture() })), identity)(testId)).toEqual({ status: 'refused' });
    }
  });
  it('distinguishes malformed JSON and failed transport', async () => {
    expect(await createTutorTestService(options(async () => new Response('{bad', { headers: { 'Content-Type': 'application/json' } })), actor)(testId)).toEqual({ status: 'unavailable', reason: 'malformed' });
    expect(await createTutorTestService(options(async () => { throw new Error('private'); }), actor)(testId)).toEqual({ status: 'unavailable', reason: 'network' });
  });
});

import { createTutorInsightsService } from './tutor-test-service';
import { insightsOperations, scoreSummaryResponseSchema, cohortResponseSchema } from './tutor-test-schema';
const insightsActor = async () => ({ scope, operations: [...insightsOperations] });
const summary = { count: 1, meanScore: 0, minScore: 0, maxScore: 0 };
const cohort = [{ knowledgePointId: 'k'.repeat(24), knowledgePoint: { title: 'Adding fractions', code: 'MA5-F1', subject: null }, correct: 1, total: 4, mastery: 0.25 }];
describe('scoped Tutor aggregate evidence', () => {
  it('reads separate typed aggregate operations without filters or writes and keeps exact units and denominator', async () => {
    const fetch = vi.fn(async (request: Request) => Response.json({ data: request.url.endsWith('/score_stats') ? [summary] : cohort }));
    const service = createTutorInsightsService(options(fetch), insightsActor);
    expect(await service.score(testId, scope)).toEqual({ status: 'available', scope, data: summary });
    expect(await service.cohort(testId, scope)).toEqual({ status: 'available', scope, data: cohort });
    expect(fetch.mock.calls.map(([request]) => new URL(request.url).pathname)).toEqual([`/api/v1/lms/online_tests/${testId}/score_stats`, `/api/v1/lms/online_tests/${testId}/kp_cohort`]);
    for (const [request] of fetch.mock.calls) {
      expect(request.method).toBe('GET'); expect(request.cache).toBe('no-store');
      expect(new URL(request.url).search).toBe(''); expect(request.headers.get('authorization')).toBe('Bearer current');
    }
  });
  it('requires both current operations, valid opaque test and the bound session before transport', async () => {
    const fetch = vi.fn();
    for (const operations of [[], [insightsOperations[0]], [insightsOperations[1]]]) {
      expect((await createTutorInsightsService(options(fetch), async () => ({ scope, operations })).score(testId, scope)).status).toBe('refused');
    }
    expect((await createTutorInsightsService(options(fetch), insightsActor).score(testId, 'other')).status).toBe('refused');
    expect((await createTutorInsightsService(options(fetch), insightsActor).score('bad', scope)).status).toBe('not-found');
    expect(fetch).not.toHaveBeenCalled();
  });
  it('requires the current Function and both aggregate grants without requiring preview or enrolment', async () => {
    for (const functionGranted of [false, true]) for (const grants of [[], [insightsOperations[0]], [...insightsOperations]]) {
      vi.mocked(getShellAccess).mockResolvedValue({ status: 'available', session: { displayName: 'Tutor' }, navigation: [], membership: { status: 'available', hasStudentEnrolment: false }, access: { displayName: 'Tutor', functions: functionGranted ? [{ name: 'Insights', menuPath: 'Tests:Test Insights' }] : [], operations: grants } });
      const { tutorInsightsIdentity } = await import('./tutor-test-service');
      expect(!!await tutorInsightsIdentity()).toBe(functionGranted && grants.length === 2);
    }
  });
  it('preserves empty, null and zero and refuses inconsistent or unknown aggregate shapes', () => {
    for (const row of [summary, { count: 1, meanScore: 33.33, minScore: 100 / 3, maxScore: 100 / 3 }, { count: 0, meanScore: null, minScore: null, maxScore: null }, { ...summary, meanScore: null }]) expect(scoreSummaryResponseSchema.safeParse({ data: [row] }).success).toBe(true);
    for (const data of [[], [summary, summary], [{ ...summary, count: 0 }], [{ ...summary, minScore: 10 }], [{ ...summary, maxScore: 101 }], [{ ...summary, meanScore: undefined }], [{ ...summary, studentCount: 1 }]]) expect(scoreSummaryResponseSchema.safeParse({ data }).success).toBe(false);
    for (const data of [[], cohort, [{ knowledgePointId: 'k'.repeat(24), knowledgePoint: { title: 'Adding fractions', code: 'MA5-F1', subject: null }, correct: 0, total: 0, mastery: null }]]) expect(cohortResponseSchema.safeParse({ data }).success).toBe(true);
    for (const data of [[...cohort, ...cohort], [{ ...cohort[0], total: 0 }], [{ ...cohort[0], mastery: 25 }], [{ ...cohort[0], total: 3 }], [{ ...cohort[0], correct: 5 }], [{ ...cohort[0], name: 'Invented' }]]) expect(cohortResponseSchema.safeParse({ data }).success).toBe(false);
  });
  it.each([400, 401, 403, 404, 409, 429, 503])('discards positive aggregate bodies on HTTP %s', async status => {
    const service = createTutorInsightsService(options(async () => Response.json({ data: [summary] }, { status })), insightsActor);
    const result = await service.score(testId, scope);
    expect(result.status).toBe(({ 400: 'refused', 401: 'expired', 403: 'refused', 404: 'not-found', 409: 'refused', 429: 'rate-limited', 503: 'unavailable' })[status]);
    expect(result).not.toHaveProperty('data');
  });
  it('drops responses after session or operation changes and rejects malformed evidence', async () => {
    for (const current of [undefined, { scope: 'other', operations: insightsOperations }, { scope, operations: [] }]) {
      const identity = vi.fn().mockResolvedValueOnce(await insightsActor()).mockResolvedValueOnce(current);
      expect((await createTutorInsightsService(options(async () => Response.json({ data: [summary] })), identity).score(testId, scope)).status).toBe('refused');
    }
    expect(await createTutorInsightsService(options(async () => Response.json({ data: [] })), insightsActor).score(testId, scope)).toEqual({ status: 'unavailable', reason: 'malformed' });
    expect(await createTutorInsightsService(options(async () => { throw new Error('Offline'); }), insightsActor).cohort(testId, scope)).toEqual({ status: 'unavailable', reason: 'network' });
  });
});
