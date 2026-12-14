// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('@/features/access/access-service', () => ({ getShellAccess: vi.fn() }));
import { createTestService, type TestIdentity } from './test-service';
import { detailResponseSchema, introMetadata } from './test-schema';
import { resultDefinition, resultSubjectLevel } from './test-data';
const testId = 't'.repeat(24), questionId = 'q'.repeat(24), attemptId = 'a'.repeat(24), scope = 'b'.repeat(64);
const operations = ['GET:/api/v1/lms/online_tests/{testId}', 'POST:/api/v1/lms/online_tests/{testId}/attempts', 'GET:/api/v1/lms/online_tests/{testId}/result'];
const actor = async () => ({ scope, operations });
const input = { testId, scope };
const definition = () => ({ documentId: testId, title: 'Assigned test', testType: 'MODULE', deliveryMode: 'ONLINE', durationSeconds: 600, passages: [], questions: [{ documentId: questionId, body: 'Private question body', answerMode: 'SINGLE', options: [{ text: 'One' }, { text: 'Two' }] }] });
const receipt = { documentId: attemptId, attemptStatus: 'IN_PROGRESS', startedAt: '2026-11-13T09:00:00Z', elapsedSeconds: 0, answers: [] };
const options = (fetch: (request: Request) => Promise<Response>) => ({ baseUrl: 'https://strapi.test/api', getCredentials: async () => ({ authorization: 'Bearer student' }), fetch });
const list = () => ({ data: [{ ...definition(), ownAttempt: { state: 'NOT_STARTED' } }], meta: { pagination: { page: 1, pageSize: 25, total: 1, pageCount: 1 } } });
describe('assigned tests and explicit attempts', () => {
  it('uses bounded authenticated no-store list and direct cold id GETs without a mutation or catalogue scan', async () => {
    const requests: Request[] = [];
    const service = createTestService(options(async request => { requests.push(request); return Response.json(request.url.includes('?') ? list() : { data: definition() }); }), actor);
    expect((await service.list()).status).toBe('available');
    expect((await service.detail(testId)).status).toBe('available');
    expect(requests.map(r => r.url)).toEqual(['https://strapi.test/api/v1/lms/online_tests?page=1&pageSize=25', `https://strapi.test/api/v1/lms/online_tests/${testId}`]);
    for (const request of requests) { expect(request.method).toBe('GET'); expect(request.cache).toBe('no-store'); expect(request.headers.get('authorization')).toBe('Bearer student'); }
  });
  it('never requests invalid ids, repeated or hostile queries, or invalid action bodies', async () => {
    const fetch = vi.fn(); const service = createTestService(options(fetch), actor);
    for (const id of ['bad', '../private', 'A'.repeat(24), testId + '/result']) expect((await service.detail(id)).status).toBe('not-found');
    for (const query of [{ page: 0 }, { page: ['1'] }, { page: 10000 }, { classId: testId }, { pageSize: 100 }]) expect((await service.list(query)).status).toBe('not-found');
    for (const value of [{ ...input, testId: 'bad' }, { ...input, scope: '' }, { ...input, answers: [] }]) expect((await service.start(value)).status).toBe('unavailable');
    expect(fetch).not.toHaveBeenCalled();
  });
  it('distinguishes acknowledged empty from missing data, incomplete definitions and mismatched pagination', async () => {
    const empty = createTestService(options(async () => Response.json({ data: [], meta: { pagination: { page: 1, pageSize: 25, total: 0, pageCount: 0 } } })), actor);
    expect(await empty.list()).toEqual({ status: 'available', data: { tests: [], page: 1, pageCount: 0 } });
    for (const data of [{}, { ...definition(), questions: [] }, { ...definition(), questions: undefined }, { ...definition(), documentId: 'z'.repeat(24) }, { ...definition(), deliveryMode: 'OFFLINE' }]) {
      expect(await createTestService(options(async () => Response.json({ data })), actor).detail(testId)).toEqual({ status: 'unavailable', reason: 'malformed' });
    }
    for (const body of [{}, { data: null }, { ...list(), data: [definition(), definition()] }, { ...list(), meta: { pagination: { page: 2, pageSize: 25, total: 1, pageCount: 1 } } }]) expect((await createTestService(options(async () => Response.json(body)), actor).list()).status).toBe('unavailable');
  });
  it('needs the authoritative own state on every row and reads all pages before claiming a complete inventory (item 1)', async () => {
    const row = (id: string, ownAttempt: unknown = { state: 'NOT_STARTED' }) => ({ ...definition(), documentId: id, ownAttempt });
    expect((await createTestService(options(async () => Response.json({ ...list(), data: [{ ...definition() }] })), actor).list()).status).toBe('unavailable');
    expect((await createTestService(options(async () => Response.json({ ...list(), data: [row(testId, { state: 'SUBMITTED', attemptId: 'a'.repeat(24) })] })), actor).list()).status).toBe('unavailable');
    const ids = Array.from({ length: 101 }, (_, index) => String(index).padStart(24, 'x'));
    const pages: string[] = [];
    const paged = createTestService(options(async request => { const url = new URL(request.url); const page = Number(url.searchParams.get('page')); pages.push(url.search);
      return Response.json({ data: ids.slice((page - 1) * 100, page * 100).map(id => row(id)), meta: { pagination: { page, pageSize: 100, total: 101, pageCount: 2 } } }); }), actor);
    const all = await paged.all();
    expect(all.status).toBe('available'); expect(all.status === 'available' && all.data.map(test => test.documentId)).toEqual(ids);
    expect(pages).toEqual(['?page=1&pageSize=100', '?page=2&pageSize=100']);
    let calls = 0;
    const broken = createTestService(options(async () => ++calls === 1 ? Response.json({ data: ids.slice(0, 100).map(id => row(id)), meta: { pagination: { page: 1, pageSize: 100, total: 101, pageCount: 2 } } }) : new Response(null, { status: 503 })), actor);
    expect((await broken.all()).status).toBe('unavailable');
  });
  it.each(['isCorrect', 'explanation', 'score', 'correctOptionIndices', 'tutorFeedback', 'privateDraft'])('refuses %s anywhere in the pre-answer definition', field => {
    for (const locate of [(d: ReturnType<typeof definition>) => d, (d: ReturnType<typeof definition>) => d.questions[0], (d: ReturnType<typeof definition>) => d.questions[0].options[0]]) {
      const data = definition(); Object.assign(locate(data), { [field]: 'secret' }); expect(detailResponseSchema.safeParse({ data }).success).toBe(false);
    }
  });
  it.each([401, 403, 404, 429, 503])('keeps %s failures distinct for reads and starts without using a positive body', async status => {
    const expected = status === 401 ? 'expired' : status === 403 ? 'refused' : status === 404 ? 'not-found' : status === 429 ? 'rate-limited' : 'unavailable';
    const service = createTestService(options(async request => Response.json({ data: request.method === 'POST' ? receipt : definition() }, { status: request.method === 'POST' ? status : 200, headers: { 'Retry-After': '1' } })), actor);
    expect((await service.start(input)).status).toBe(expected);
    const reads = createTestService(options(async () => Response.json(list(), { status })), actor);
    expect((await reads.list()).status).toBe(expected); expect((await reads.detail(testId)).status).toBe(expected);
  });
  it('reconciles response loss and duplicate starts through the same idempotent body and preserves timing', async () => {
    const bodies: unknown[] = []; let writes = 0;
    const service = createTestService(options(async request => {
      if (request.method === 'GET') return Response.json({ data: definition() });
      writes++; bodies.push(await request.json()); if (writes === 1) throw new Error('lost response');
      return Response.json({ data: { ...receipt, elapsedSeconds: 90 } });
    }), actor);
    expect(await service.start(input)).toEqual({ status: 'unavailable', reason: 'network' });
    const recovered = await service.start(input); expect(recovered).toMatchObject({ status: 'available', data: { documentId: attemptId, attemptStatus: 'IN_PROGRESS', startedAt: receipt.startedAt, elapsedSeconds: 90 } });
    expect(await service.start({ ...input, attemptId })).toMatchObject({ status: 'available', data: { documentId: attemptId, admission: { elapsedSeconds: 90 } } });
    expect(bodies).toEqual([{ data: {} }, { data: {} }, { data: {} }]);
  });
  it('does not accept a replacement attempt, unknown status, wrong question, malformed or private receipt', async () => {
    for (const data of [{ ...receipt, documentId: 'z'.repeat(24) }, { ...receipt, attemptStatus: 'UNKNOWN' }, { ...receipt, startedAt: 'bad' }, { ...receipt, privateDraft: 'secret' }, { ...receipt, answers: [{ question: { documentId: 'z'.repeat(24) }, selectedOptionIndices: [] }] }]) {
      const service = createTestService(options(async request => Response.json({ data: request.method === 'GET' ? definition() : data })), actor);
      expect(await service.start({ ...input, attemptId })).toEqual({ status: 'unavailable', reason: 'malformed' });
    }
  });
  it('checks current identity and operations, then current definition before every start', async () => {
    const fetch = vi.fn();
    for (const value of [undefined, { scope: 'c'.repeat(64), operations }, { scope, operations: [] }] as (TestIdentity | undefined)[]) expect((await createTestService(options(fetch), async () => value).start(input)).status).toBe('refused');
    expect(fetch).not.toHaveBeenCalled();
    const requests: string[] = [];
    const service = createTestService(options(async request => { requests.push(request.method); return Response.json({}, { status: 403 }); }), actor);
    expect((await service.start(input)).status).toBe('refused'); expect(requests).toEqual(['GET']);
  });
  it('requires a validated owned submitted result after conflict and discards result content', async () => {
    const requests: string[] = [];
    const service = createTestService(options(async request => {
      requests.push(request.method + ' ' + new URL(request.url).pathname);
      if (request.method === 'POST') return Response.json({}, { status: 409 });
      return Response.json({ data: request.url.endsWith('/result') ? { ...receipt, attemptStatus: 'SUBMITTED', submittedAt: receipt.startedAt, score: 0, answers: [], definition: resultDefinition, subjectLevel: resultSubjectLevel, submissionOrigin: 'UNKNOWN' } : definition() });
    }), actor);
    expect(await service.start(input)).toEqual({ status: 'available', data: { documentId: attemptId, attemptStatus: 'SUBMITTED' } });
    expect(requests).toHaveLength(3);
    for (const body of [{ data: receipt }, {}, { data: { ...receipt, attemptStatus: 'UNKNOWN' } }]) {
      const invalid = createTestService(options(async request => request.method === 'POST' ? Response.json({}, { status: 409 }) : Response.json(request.url.endsWith('/result') ? body : { data: definition() })), actor);
      expect(await invalid.start(input)).toEqual({ status: 'unavailable', reason: 'malformed' });
    }
  });
  it('fails closed on a refused result, missing result grant and failed transport', async () => {
    const fetch = async (request: Request) => request.method === 'POST' ? Response.json({}, { status: 409 }) : request.url.endsWith('/result') ? Response.json({}, { status: 403 }) : Response.json({ data: definition() });
    expect((await createTestService(options(fetch), actor).start(input)).status).toBe('refused');
    expect((await createTestService(options(fetch), async () => ({ scope, operations: operations.slice(0, 2) })).start(input)).status).toBe('refused');
    expect(await createTestService(options(async () => { throw new Error('private'); }), actor).detail(testId)).toEqual({ status: 'unavailable', reason: 'network' });
  });
  it('formats supplied metadata in centre time with missing duration distinct', () => {
    const parsed = detailResponseSchema.parse({ data: definition() }).data;
    expect(introMetadata(parsed)).toContainEqual(['Duration', '10 min']);
    expect(introMetadata({ ...parsed, durationSeconds: undefined, dueDate: '2026-11-13T09:00:00Z' })).toContainEqual(['Due', '13 Nov 2026, 8:00 pm']);
  });
});

it('malformed JSON is distinct from unreachable service and definition failure cannot start', async () => {
  const requests: string[] = [];
  const service = createTestService(options(async request => { requests.push(request.method); return new Response('{invalid', { headers: { 'Content-Type': 'application/json' } }); }), actor);
  expect(await service.detail(testId)).toEqual({ status: 'unavailable', reason: 'malformed' });
  expect(await service.start(input)).toEqual({ status: 'unavailable', reason: 'malformed' });
  expect(requests).toEqual(['GET', 'GET']);
});

it('validates safe passage/file metadata, question identities and option arrays before explicit start', () => {
  const base = definition();
  const passage = { documentId: 'p'.repeat(24), body: 'Passage', images: [{ documentId: 'f'.repeat(24), name: 'Figure', mime: 'image/png', size: 1 }] };
  const complete = { ...base, passages: [passage], questions: [{ ...base.questions[0], passage, images: passage.images, options: [{ text: 'One', image: passage.images[0] }, { text: 'Two' }] }] };
  expect(detailResponseSchema.safeParse({ data: complete }).success).toBe(true);
  for (const data of [{ ...complete, questions: [complete.questions[0], complete.questions[0]] }, { ...complete, passages: [passage, passage] }, { ...complete, questions: [{ ...complete.questions[0], options: [] }] }, { ...complete, passages: [{ ...passage, explanation: 'secret' }] }, { ...complete, passages: [{ ...passage, images: [{ ...passage.images[0], isCorrect: true }] }] }]) expect(detailResponseSchema.safeParse({ data }).success).toBe(false);
});

it('does not acknowledge an unexpected accepted HTTP status as a completed start', async () => {
  const service = createTestService(options(async request => Response.json({ data: request.method === 'GET' ? definition() : receipt }, { status: request.method === 'GET' ? 200 : 202 })), actor);
  expect(await service.start(input)).toEqual({ status: 'unavailable', reason: 'service' });
});

it('a definition without a duration starts an untimed attempt', async () => {
  const untimed = { ...definition(), durationSeconds: undefined };
  const fetch = vi.fn(async (request: Request) => Response.json({ data: request.method === 'GET' ? untimed : receipt }));
  const result = await createTestService(options(fetch), actor).start(input);
  expect(result.status).toBe('available');
  expect(result.status === 'available' && result.data.admission?.definition.durationSeconds).toBeUndefined();
  expect(fetch.mock.calls.map(call => call[0].method)).toEqual(['GET', 'POST']);
});
