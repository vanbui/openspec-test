// @vitest-environment node
import { expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('@/features/access/access-service', () => ({ getShellAccess: vi.fn() }));
import { createResultService, resultOperations } from './result-service';
import { resultResponseSchema } from './test-schema';
import { validResult, resultRows } from './result-schema';
import { testDefinition, resultDefinition, resultSubjectLevel, attemptId, scope } from './test-data';
const testId = testDefinition.documentId, questionId = testDefinition.questions[0].documentId;
const operations = Object.values(resultOperations);
const actor = async () => ({ scope, operations });
const input = { testId, attemptId, scope };
const attempt = () => ({ documentId: attemptId, attemptStatus: 'SUBMITTED', startedAt: '2026-11-13T09:00:00Z', submittedAt: '2026-11-13T09:01:00Z', elapsedSeconds: 60, score: 0,
  answers: [{ question: { documentId: questionId }, selectedOptionIndices: [1], correctOptionIndices: [0], isCorrect: false, pointsAwarded: 0 }],
  analysis: [{ questionId, selectedOptionIndices: [1], correctOptionIndices: [0], isCorrect: false, pointsAwarded: 0, explanation: 'Server explanation', knowledgePoints: [{ code: 'KP1', title: 'Server knowledge point' }] }],
});
/** The own result: the attempt with its own definition, subject-level and stored origin. */
const result = () => ({ ...attempt(), definition: resultDefinition, subjectLevel: resultSubjectLevel, submissionOrigin: 'EXPLICIT' });
const options = (fetch: (request: Request) => Promise<Response>) => ({ baseUrl: 'https://strapi.test/api', getCredentials: async () => ({ authorization: 'Bearer student' }), fetch });
function make(body: unknown = result(), status = 200) {
  const requests: Request[] = [];
  const fetch = async (request: Request) => { requests.push(request); return Response.json({ data: request.url.endsWith(testId) ? testDefinition : body }, { status: request.url.endsWith(testId) ? 200 : status, headers: { 'Retry-After': '2' } }); };
  return { service: createResultService(options(fetch), actor), requests };
}
it('cold own-result read is one typed authenticated no-store GET with no player definition, preserving zero and server grading', async () => {
  const { service, requests } = make(); const read = await service.read(testId);
  expect(read).toMatchObject({ status: 'available', data: { result: { score: 0 } } });
  if (read.status !== 'available') throw new Error('Expected own result');
  expect(resultRows(read.data)[0]).toMatchObject({ isCorrect: false, points: 0, correct: [0], selected: [1] });
  expect(resultRows(read.data)[1].points).toBeUndefined();
  expect(requests.map(r => r.method)).toEqual(['GET']);
  expect(requests.map(r => r.url)).toEqual([`https://strapi.test/api/v1/lms/online_tests/${testId}/result`]);
  for (const r of requests) { expect(r.headers.get('authorization')).toBe('Bearer student'); expect(r.cache).toBe('no-store'); }
});
it.each([401, 403, 404, 409, 429, 503])('maps %s distinctly and never trusts a successful-looking failure body', async status => {
  const expected = ({ 401: 'expired', 403: 'refused', 404: 'not-found', 409: 'conflict', 429: 'rate-limited', 503: 'unavailable' })[status];
  expect((await make(result(), status).service.read(testId)).status).toBe(expected);
});
it('fails closed for in-progress, foreign attempt, duplicate/unknown question, invalid options, conflicting grading and malformed payload', async () => {
  for (const body of [{}, { ...result(), attemptStatus: 'IN_PROGRESS' }, { ...result(), score: null }, { ...result(), student: 'private' }, { ...result(), answers: [...result().answers, ...result().answers] }, { ...result(), analysis: [...result().analysis, ...result().analysis] }, { ...result(), analysis: [{ ...result().analysis[0], questionId: 'z'.repeat(24) }] }, { ...result(), analysis: [{ ...result().analysis[0], correctOptionIndices: [100] }] }, { ...result(), analysis: [{ ...result().analysis[0], isCorrect: true }] }, { ...result(), answers: [{ ...result().answers[0], selectedOptionIndices: [0, 1] }] },
    // Item 5: the definition, subject-level and origin are required, and the definition must be this test's.
    attempt(), { ...result(), definition: undefined }, { ...result(), subjectLevel: undefined }, { ...result(), submissionOrigin: undefined }, { ...result(), submissionOrigin: 'FORGED' },
    { ...result(), definition: { ...resultDefinition, documentId: 'z'.repeat(24) } }, { ...result(), definition: { ...resultDefinition, questions: [] } }]) {
    expect(await make(body).service.read(testId)).toEqual({ status: 'unavailable', reason: 'malformed' });
  }
  expect(await make(result()).service.read(testId, 'z'.repeat(24))).toEqual({ status: 'unavailable', reason: 'malformed' });
});
it('partial optional grading remains missing rather than zero or inferred correctness', async () => {
  const partial = { ...result(), score: undefined, answers: undefined, analysis: undefined };
  const read = await make(partial).service.read(testId); expect(read.status).toBe('available');
  if (read.status === 'available') for (const row of resultRows(read.data)) { expect(row.isCorrect).toBeUndefined(); expect(row.points).toBeUndefined(); expect(row.correct).toBeUndefined(); }
});
it('validates passage joins, supplied texts and duplicate option indices without regrading', () => {
  const parsed = resultResponseSchema.parse({ data: result() }).data;
  expect(validResult(resultDefinition, parsed)).toBe(true);
  expect(validResult(resultDefinition, { ...parsed, answers: [{ ...parsed.answers![0], selectedOptionTexts: ['Foreign text'] }] })).toBe(false);
  expect(validResult(resultDefinition, { ...parsed, analysis: [{ ...parsed.analysis![0], selectedOptionIndices: [0, 0] }] })).toBe(false);
  expect(validResult({ ...resultDefinition, questions: [{ ...testDefinition.questions[0], passage: { documentId: 'z'.repeat(24) } }] }, parsed)).toBe(false);
});
it('invalid input, changed caller binding and missing operations never mutate or request', async () => {
  const fetch = vi.fn();
  for (const identity of [async () => undefined, async () => ({ scope: 'c'.repeat(64), operations }), async () => ({ scope, operations: operations.slice(1) })]) {
    const service = createResultService(options(fetch), identity);
    expect((await service.submit(input)).status).toBe('refused'); expect((await service.materialize(input)).status).toBe('refused');
  }
  const service = createResultService(options(fetch), actor);
  for (const value of [{ ...input, attemptId: 'bad' }, { ...input, answers: [] }]) { expect((await service.submit(value)).status).toBe('unavailable'); expect((await service.materialize(value)).status).toBe('unavailable'); }
  expect((await service.read('bad')).status).toBe('not-found'); expect(fetch).not.toHaveBeenCalled();
});
it('submit sends only its origin and reconciles lost or duplicate responses against the exact owned result', async () => {
  for (const origin of ['EXPLICIT', 'TIMER_EXPIRED'] as const) for (const mode of ['ok', 'lost', 'conflict', 'expired'] as const) {
    const bodies: unknown[] = []; const urls: string[] = [];
    let posted = false;
    const service = createResultService(options(async request => {
      urls.push(request.url);
      if (request.method === 'POST') { posted = true; bodies.push(await request.json()); if (mode === 'lost') throw new Error('lost'); return Response.json({ data: attempt() }, { status: mode === 'conflict' ? 409 : mode === 'expired' ? 401 : 200 }); }
      if (request.url.endsWith('/result') && !posted) return Response.json({}, { status: 403 });
      return Response.json({ data: result() });
    }), actor);
    expect(await service.submit(input, origin)).toEqual({ status: 'available', data: { documentId: attemptId } }); expect(bodies).toEqual([{ data: { submissionOrigin: origin } }]);
    // No player definition is read to submit or to confirm a submit.
    expect(urls.every(url => url.endsWith('/result') || url.endsWith('/submit'))).toBe(true);
  }
});
it('an unknown origin is refused before any request', async () => {
  const fetch = vi.fn(); const service = createResultService(options(fetch), actor);
  expect(await service.submit(input, 'UNKNOWN' as never)).toEqual({ status: 'unavailable', reason: 'malformed' }); expect(fetch).not.toHaveBeenCalled();
});
it('ambiguous submit with denied or malformed reconciliation never claims success', async () => {
  for (const body of [{}, { ...result(), attemptStatus: 'IN_PROGRESS' }, { ...result(), documentId: 'z'.repeat(24) }, attempt()]) {
    let posted = false;
    const service = createResultService(options(async request => {
      if (request.method === 'POST') { posted = true; throw new Error('lost'); }
      if (request.url.endsWith('/result') && !posted) return Response.json({}, { status: 403 });
      return Response.json({ data: body });
    }), actor);
    expect(await service.submit(input)).toEqual({ status: 'unavailable', reason: 'network' });
  }
});
it('explicit materialization validates own submitted state on every retry and uses attemptId, acknowledging an idempotent set', async () => {
  const bodies: unknown[] = [];
  const set = { documentId: 's'.repeat(24), subjectLevel: { documentId: 'l'.repeat(24), subject: { documentId: 'j'.repeat(24) } }, items: [] };
  const service = createResultService(options(async request => {
    if (request.method === 'POST') { bodies.push(await request.json()); return Response.json({ data: set }); }
    return Response.json({ data: request.url.endsWith('/result') ? result() : testDefinition });
  }), actor);
  await service.read(testId); expect(bodies).toEqual([]);
  for (let i = 0; i < 2; i++) expect(await service.materialize(input)).toEqual({ status: 'available', data: { documentId: set.documentId } });
  expect(bodies).toEqual([{ data: { attemptId } }, { data: { attemptId } }]);
});
it.each([401, 403, 404, 409, 429, 503])('materialize maps %s distinctly after reauthorizing own result', async status => {
  const service = createResultService(options(async request => Response.json({ data: request.method === 'POST' ? {} : request.url.endsWith('/result') ? result() : testDefinition }, { status: request.method === 'POST' ? status : 200 })), actor);
  expect((await service.materialize(input)).status).toBe(({ 401: 'expired', 403: 'refused', 404: 'not-found', 409: 'conflict', 429: 'rate-limited', 503: 'unavailable' })[status]);
});
it('malformed JSON and unavailable transport are distinct for result reads', async () => {
  for (const reason of ['malformed', 'network'] as const) {
    const service = createResultService(options(async request => { if (!request.url.endsWith('/result')) return Response.json({ data: testDefinition }); if (reason === 'network') throw new Error('lost'); return new Response('{broken', { headers: { 'Content-Type': 'application/json' } }); }), actor);
    expect(await service.read(testId)).toEqual({ status: 'unavailable', reason });
  }
});

it('acknowledges a subject-level set containing questions from earlier submitted tests', async () => {
  const set = { documentId: 's'.repeat(24), subjectLevel: { documentId: 'l'.repeat(24), subject: { documentId: 'j'.repeat(24) } }, items: [{ documentId: 'i'.repeat(24), question: { ...testDefinition.questions[0], documentId: 'z'.repeat(24) } }] };
  const service = createResultService(options(async request => Response.json({ data: request.method === 'POST' ? set : request.url.endsWith('/result') ? result() : testDefinition })), actor);
  expect(await service.materialize(input)).toEqual({ status: 'available', data: { documentId: set.documentId } });
});
it('does not materialize an unsubmitted result or acknowledge malformed sets', async () => {
  let posts = 0;
  const service = createResultService(options(async request => { if (request.method === 'POST') posts++; return Response.json({ data: request.url.endsWith('/result') ? { ...result(), attemptStatus: 'IN_PROGRESS' } : testDefinition }); }), actor);
  expect(await service.materialize(input)).toEqual({ status: 'unavailable', reason: 'malformed' }); expect(posts).toBe(0);
  for (const body of [{}, { documentId: 's'.repeat(24), items: [] }, { documentId: 'invalid', subjectLevel: {}, items: [] }]) {
    const invalid = createResultService(options(async request => Response.json({ data: request.method === 'POST' ? body : request.url.endsWith('/result') ? result() : testDefinition })), actor);
    expect(await invalid.materialize(input)).toEqual({ status: 'unavailable', reason: 'malformed' });
  }
});
it('a session change during a result read or explicit mutation fails closed', async () => {
  for (const action of ['read', 'submit', 'materialize'] as const) {
    let changed = false;
    const service = createResultService(options(async request => {
      if (request.method === 'POST' || action === 'read' && request.url.endsWith('/result')) changed = true;
      if (action === 'submit' && request.method === 'GET' && request.url.endsWith('/result')) return Response.json({}, { status: 403 });
      return Response.json({ data: request.method === 'POST' ? attempt() : result() });
    }), async () => ({ scope: changed ? 'c'.repeat(64) : scope, operations }));
    expect((await (action === 'read' ? service.read(testId) : service[action](input))).status).not.toBe('available');
  }
});
it('an already submitted stale tab reconciles by GET and sends no additional mutation', async () => {
  const { service, requests } = make(); expect(await service.submit(input)).toEqual({ status: 'available', data: { documentId: attemptId } }); expect(requests.every(r => r.method === 'GET')).toBe(true);
});
