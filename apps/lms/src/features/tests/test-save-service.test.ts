// @vitest-environment node
import { expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('@/features/access/access-service', () => ({ getShellAccess: vi.fn() }));
import { createTestService } from './test-service';
import { testDefinition, testId, attemptId, scope } from './test-data';
import { completeSnapshot, selectOption } from './answer-snapshot';
const operations = ['GET:/api/v1/lms/online_tests/{testId}', 'POST:/api/v1/lms/online_tests/{testId}/attempts', 'PUT:/api/v1/lms/online_tests/{testId}/attempts/{attemptId}'];
const actor = async () => ({ scope, operations });
const answers = selectOption(completeSnapshot(testDefinition, []), testDefinition.questions[0].documentId, 1, false);
const input = { testId, attemptId, scope, revision: 1, answers };
const receipt = { documentId: attemptId, attemptStatus: 'IN_PROGRESS', startedAt: '2026-11-13T09:00:00Z', elapsedSeconds: 10, answers: answers.map(answer => ({ question: { documentId: answer.questionId }, selectedOptionIndices: answer.selectedOptionIndices })) };
const options = (fetch: (request: Request) => Promise<Response>) => ({ baseUrl: 'https://strapi.test/api', getCredentials: async () => ({ authorization: 'Bearer student' }), fetch });
it('rechecks binding, each operation and current definition before a no-store full replacement', async () => {
  const requests: Request[] = [];
  const service = createTestService(options(async request => { requests.push(request); return Response.json({ data: request.method === 'GET' ? testDefinition : receipt }); }), actor);
  expect(await service.save(input)).toEqual({ status: 'available', data: answers });
  expect(requests.map(request => request.method)).toEqual(['GET', 'PUT']);
  expect(requests[1].url).toBe(`https://strapi.test/api/v1/lms/online_tests/${testId}/attempts/${attemptId}`);
  expect(await requests[1].json()).toEqual({ data: { answers } });
  expect(requests[1].cache).toBe('no-store'); expect(requests[1].headers.get('authorization')).toBe('Bearer student');
});
it('checks caller binding and all three operation grants on every retry', async () => {
  const fetch = vi.fn();
  for (const identity of [undefined, { scope: 'c'.repeat(64), operations }, ...operations.map(operation => ({ scope, operations: operations.filter(value => value !== operation) }))]) {
    expect(await createTestService(options(fetch), async () => identity).save(input)).toEqual({ status: 'refused' });
  }
  expect(fetch).not.toHaveBeenCalled();
});
it('validates ids, revision, exact body and admitted options without sending an invalid write', async () => {
  const fetch = vi.fn(async (_request: Request) => Response.json({ data: testDefinition })); const service = createTestService(options(fetch), actor);
  for (const raw of [{ ...input, attemptId: 'bad' }, { ...input, revision: -1 }, { ...input, token: 'unexpected' }, { ...input, answers: [{ questionId: testDefinition.questions[0].documentId, selectedOptionIndices: [0, 0] }] }]) expect(await service.save(raw)).toEqual({ status: 'unavailable', reason: 'malformed' });
  expect(fetch).not.toHaveBeenCalled();
  for (const rows of [answers.slice(0, 1), [answers[0], answers[0]], [{ ...answers[0], questionId: 'z'.repeat(24) }, answers[1]], [{ ...answers[0], selectedOptionIndices: [0, 1] }, answers[1]], [{ ...answers[0], selectedOptionIndices: [99] }, answers[1]]]) expect(await service.save({ ...input, answers: rows })).toEqual({ status: 'unavailable', reason: 'malformed' });
  expect(fetch.mock.calls.every(([request]) => request.method === 'GET')).toBe(true);
});
it.each([401, 403, 404, 409, 429, 500, 202])('maps save HTTP %s distinctly and never accepts a positive-looking failure body', async status => {
  const service = createTestService(options(async request => Response.json({ data: request.method === 'GET' ? testDefinition : receipt }, { status: request.method === 'GET' ? 200 : status, headers: { 'Retry-After': '1' } })), actor);
  const expected = status === 401 ? 'expired' : status === 403 ? 'refused' : status === 404 ? 'not-found' : status === 409 ? 'conflict' : status === 429 ? 'rate-limited' : 'unavailable';
  expect((await service.save(input)).status).toBe(expected);
});
it('rejects malformed, mismatched, submitted and private acknowledgments and never echoes them', async () => {
  for (const data of [{ ...receipt, documentId: 'z'.repeat(24) }, { ...receipt, attemptStatus: 'SUBMITTED' }, { ...receipt, attemptStatus: 'UNKNOWN' }, { ...receipt, answers: [] }, { ...receipt, answers: undefined }, { ...receipt, score: 1 }, { ...receipt, answers: [{ ...receipt.answers[0], isCorrect: true }] }, { ...receipt, answers: [{ ...receipt.answers[0], selectedOptionIndices: [0, 0] }] }]) {
    const service = createTestService(options(async request => Response.json({ data: request.method === 'GET' ? testDefinition : data })), actor);
    expect(await service.save(input)).toEqual({ status: 'unavailable', reason: 'malformed' });
  }
});
it('keeps malformed JSON, network loss and current-definition refusal distinct', async () => {
  for (const [response, reason] of [[() => new Response('{bad', { headers: { 'Content-Type': 'application/json' } }), 'malformed'], [() => { throw new Error('lost'); }, 'network']] as const) {
    const service = createTestService(options(async request => request.method === 'GET' ? Response.json({ data: testDefinition }) : response()), actor);
    expect(await service.save(input)).toEqual({ status: 'unavailable', reason });
  }
  const fetch = vi.fn(async () => Response.json({}, { status: 403 })); expect(await createTestService(options(fetch), actor).save(input)).toEqual({ status: 'refused' }); expect(fetch).toHaveBeenCalledTimes(1);
});
