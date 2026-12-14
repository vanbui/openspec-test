// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
import { createExamService } from './exam-service';
import { examScope } from './exam-schema';
import { testDefinition, testId, attemptId } from '@/features/tests/test-data';
import { completeSnapshot } from '@/features/tests/answer-snapshot';
const token = 'e'.repeat(43);
const attempt = { documentId: attemptId, attemptStatus: 'IN_PROGRESS', startedAt: '2026-11-15T09:00:00Z', elapsedSeconds: 150, answers: [] };
const session = { data: { test: testDefinition, attempt: null, expiresAt: '2026-11-16T09:00:00Z' } };
function fixture(bodies: unknown[], status = 200) {
  const requests: Request[] = [];
  const fetch = vi.fn(async (request: Request) => { requests.push(request); return Response.json(bodies.shift(), { status }); });
  return { service: createExamService(token, { baseUrl: 'http://strapi.test/prefix/api', fetch }), requests, fetch };
}
describe('exam transport', () => {
  it('reads the safe introduction without starting and rejects malformed tokens before a request', async () => {
    const { service, requests } = fixture([session]);
    const result = await service.session(); expect(result.status).toBe('available'); expect(requests.map(r => r.method)).toEqual(['GET']);
    const fetch = vi.fn();
    for (const invalid of ['', 'bad', token + '\n', token + '?other=1']) {
      const api = createExamService(invalid, { baseUrl: 'http://strapi.test/api', fetch });
      expect((await api.session()).status).toBe('not-found'); expect((await api.start()).status).toBe('not-found'); expect((await api.submit()).status).toBe('not-found');
    }
    expect(fetch).not.toHaveBeenCalled();
  });
  it('start and resume use the server elapsed time and strip every credential except the header', async () => {
    const redeemedAt = '2026-11-15T10:12:30Z';
    const { service, requests } = fixture([session, { data: attempt }, { data: { ...session.data, attempt, expiresAt: redeemedAt } }]);
    const result = await service.start(); expect(result.status).toBe('available');
    expect(requests.map(r => r.method)).toEqual(['GET', 'POST', 'GET']);
    if (result.status === 'available') expect(result.data.linkExpiresAt).toBe(redeemedAt);
    if (result.status !== 'available') throw new Error('Expected admission');
    expect(result.data.elapsedSeconds).toBe(150); expect(result.data.answers).toEqual(completeSnapshot(testDefinition, []));
    expect(await requests[1].json()).toEqual({ data: {} });
    for (const request of requests) {
      expect(request.headers.get('x-lms-exam-token')).toBe(token);
      expect(request.url).not.toContain(token); expect(request.url).not.toContain(testId); expect(request.url).not.toContain(attemptId);
      expect(request.url).toMatch(/^http:\/\/strapi.test\/prefix\/api\/v1\/lms\/exam\//);
      expect(request.cache).toBe('no-store'); expect(request.credentials).toBe('omit'); expect(request.redirect).toBe('error');
      for (const header of ['cookie', 'authorization', 'x-lms-dev-identity']) expect(request.headers.has(header)).toBe(false);
    }
  });
  it('PUT saves a complete replacement and submit carries only an empty data object', async () => {
    const answers = completeSnapshot(testDefinition, []); answers[0].selectedOptionIndices = [1];
    const accepted = answers.map(a => ({ question: { documentId: a.questionId }, selectedOptionIndices: a.selectedOptionIndices }));
    const { service, requests } = fixture([{ data: { ...session.data, attempt } }, { data: { ...attempt, answers: accepted } }, { data: { attemptStatus: 'SUBMITTED', submittedAt: '2026-11-15T09:10:00Z' } }]);
    expect(await service.save({ testId, attemptId, scope: examScope, answers, revision: 1 })).toEqual({ status: 'available', data: answers });
    expect((await service.submit()).status).toBe('available');
    expect(requests.map(r => r.method)).toEqual(['GET', 'PUT', 'POST']);
    expect(await requests[1].json()).toEqual({ data: { answers } }); expect(await requests[2].json()).toEqual({ data: {} });
  });
  it('does not acknowledge mismatched saves or metadata for a different attempt', async () => {
    const answers = completeSnapshot(testDefinition, []);
    const { service, requests } = fixture([{ data: { ...session.data, attempt } }]);
    expect((await service.save({ testId, attemptId: 'z'.repeat(24), scope: examScope, answers, revision: 1 })).status).toBe('unavailable');
    expect(requests).toHaveLength(1);
  });
  it.each([404, 429, 503])('fails closed on status %i without reflecting errors', async status => {
    const { service } = fixture([{ token, message: token }], status);
    expect(JSON.stringify(await service.session())).not.toContain(token);
  });
  it('refuses result fields even when the backend mistakenly includes them', async () => {
    const { service } = fixture([{ data: { ...session.data, test: { ...testDefinition, score: 100 } } }, { data: { attemptStatus: 'SUBMITTED', submittedAt: '2026-11-15T09:10:00Z', score: 100 } }]);
    expect((await service.session()).status).toBe('unavailable'); expect((await service.submit()).status).toBe('unavailable');
  });
  it('sends exactly one validated client address on every exam operation, and none without one', async () => {
    const answers = completeSnapshot(testDefinition, []);
    const accepted = answers.map(a => ({ question: { documentId: a.questionId }, selectedOptionIndices: a.selectedOptionIndices }));
    const requests: Request[] = [];
    const bodies: unknown[] = [session, session, { data: attempt }, { data: { ...session.data, attempt } }, { data: { ...session.data, attempt } }, { data: { ...attempt, answers: accepted } }, { data: { attemptStatus: 'SUBMITTED', submittedAt: '2026-11-15T09:10:00Z' } }];
    const fetch = vi.fn(async (request: Request) => { requests.push(request); return Response.json(bodies.shift()); });
    const service = createExamService(token, { baseUrl: 'http://strapi.test/api', fetch, clientAddress: '203.0.113.7' });
    await service.session(); await service.start(); await service.save({ testId, attemptId, scope: examScope, answers, revision: 1 }); await service.submit();
    expect(requests.map(r => r.method)).toEqual(['GET', 'GET', 'POST', 'GET', 'GET', 'PUT', 'POST']);
    for (const request of requests) {
      expect(request.headers.get('x-forwarded-for')).toBe('203.0.113.7');
      expect(request.headers.has('forwarded')).toBe(false); expect(request.headers.has('x-real-ip')).toBe(false);
    }
    for (const clientAddress of [undefined, '198.51.100.1, 203.0.113.3', 'fe80::1%eth0']) {
      const plain: Request[] = [];
      const api = createExamService(token, { baseUrl: 'http://strapi.test/api', clientAddress, fetch: async request => { plain.push(request); return Response.json(session); } });
      await api.session();
      expect(plain).toHaveLength(1); expect(plain[0].headers.has('x-forwarded-for')).toBe(false);
    }
  });
  it('start fails closed when the second session read fails or shows a different attempt', async () => {
    const other = { ...attempt, documentId: 'z'.repeat(24) };
    expect((await fixture([session, { data: attempt }, { data: { ...session.data, attempt: other } }]).service.start()).status).toBe('unavailable');
    const failing: unknown[] = [session, { data: attempt }];
    let call = 0;
    const service = createExamService(token, { baseUrl: 'http://strapi.test/api', fetch: async () => (++call <= 2 ? Response.json(failing.shift()) : Response.json({}, { status: 503 })) });
    expect(await service.start()).toEqual({ status: 'unavailable', reason: 'service' });
  });
  it('resume from a session with an attempt carries the link end', async () => {
    const { service } = fixture([{ data: { ...session.data, attempt } }]);
    const result = await service.session();
    expect(result.status === 'available' && result.data.admission?.linkExpiresAt).toBe(session.data.expiresAt);
  });
  it('sanitizes thrown transport errors containing the token', async () => {
    const service = createExamService(token, { baseUrl: 'http://strapi.test/api', fetch: async () => { throw new Error(token); } });
    expect(JSON.stringify(await service.session())).not.toContain(token); expect(JSON.stringify(await service.submit())).not.toContain(token);
  });
});

describe('token-only private exam bytes', () => {
  const fileId = 'f'.repeat(24);
  it.each(['image/png', 'image/jpeg', 'image/gif', 'image/webp'])('reads %s without session credentials or a URL token', async mime => {
    const requests: Request[] = [];
    const fetch = vi.fn(async (request: Request) => { requests.push(request); return new Response(new Uint8Array([1, 2]), { headers: { 'content-type': mime, 'content-length': '2' } }); });
    const result = await createExamService(token, { baseUrl: 'http://strapi.test/prefix/api', fetch }).image(fileId);
    expect(result).toEqual({ status: 'available', data: { bytes: new Uint8Array([1, 2]), mime } });
    const request = requests[0]!;
    expect(request.url).toBe(`http://strapi.test/prefix/api/v1/lms/exam/files/${fileId}`);
    expect(request.headers.get('x-lms-exam-token')).toBe(token);
    for (const header of ['authorization', 'cookie', 'x-lms-dev-identity']) expect(request.headers.has(header)).toBe(false);
    expect(request.cache).toBe('no-store'); expect(request.credentials).toBe('omit'); expect(request.redirect).toBe('error');
  });
  it('rejects malformed identifiers before transport', async () => {
    const fetch = vi.fn(); const service = createExamService(token, { baseUrl: 'http://strapi.test/api', fetch });
    for (const id of ['', '../session', fileId + '?token=bad', null]) expect((await service.image(id)).status).toBe('not-found');
    expect((await createExamService('bad', { baseUrl: 'http://strapi.test/api', fetch }).image(fileId)).status).toBe('not-found');
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each([
    ['image/svg+xml', '2', [1, 2]], ['text/html', '2', [1, 2]], ['image/png', '26214401', [1]],
    ['image/png', '0', []], ['image/png', '3', [1, 2]], ['image/png', 'NaN', [1]],
  ] as const)('fails closed for MIME/length %s %s', async (mime, length, bytes) => {
    const fetch = vi.fn(async () => new Response(new Uint8Array(bytes), { headers: { 'content-type': mime, 'content-length': length } }));
    expect((await createExamService(token, { baseUrl: 'http://strapi.test/api', fetch }).image(fileId)).status).toBe('unavailable');
  });
  it('bounds streamed bytes even without a content length', async () => {
    const fetch = vi.fn(async () => new Response(new Uint8Array(26_214_401), { headers: { 'content-type': 'image/png' } }));
    expect((await createExamService(token, { baseUrl: 'http://strapi.test/api', fetch }).image(fileId)).status).toBe('unavailable');
  });
  it.each([401, 403, 404, 429, 503])('keeps private error bodies private (%i)', async status => {
    const fetch = vi.fn(async () => Response.json({ token, secret: 'private-error' }, { status }));
    const result = await createExamService(token, { baseUrl: 'http://strapi.test/api', fetch }).image(fileId);
    expect(result.status).not.toBe('available'); expect(JSON.stringify(result)).not.toMatch(/private-error|eeeeeeee/);
  });
});
