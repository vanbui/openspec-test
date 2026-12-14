// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('@/lib/auth/session-adapter', () => ({ readPrivateToken: async () => ({ sub: 'student', jti: 'session' }) }));
vi.mock('@/features/access/access-service', () => ({ getShellAccess: vi.fn() }));
import { getShellAccess } from '@/features/access/access-service';
import { set, subjectId } from '@/features/practice/practice-test-data';
import { createProgressService, progressIdentity, progressOperations } from './progress-service';
import type { LmsServerClientOptions } from '@/lib/api/server-client';
const operations = [...progressOperations, 'GET:/api/v1/lms/question_sets'];
const scope = 'a'.repeat(64);
const identity = async () => ({ operations, scope });
const trend = [{ date: '2026-11-12T09:00:00Z', score: 75, totalPoints: 10, test: { documentId: 'n'.repeat(24), title: 'Fractions quiz' }, subjectLevel: { documentId: 'l'.repeat(24), subject: { documentId: 's'.repeat(24), name: 'Mathematics' } } }];
const mastery = [{ knowledgePointId: 'k'.repeat(24), knowledgePoint: { title: 'Adding fractions', code: 'MA5-F1', subject: { documentId: 's'.repeat(24), name: 'Mathematics' } }, correct: 3, total: 4, mastery: 0.75 }];
const stats = { subjectId, count: 1, meanScore: 75 };
function body(request: Request) {
  const path = new URL(request.url).pathname;
  return { data: path.endsWith('question_sets') ? [set] : path.endsWith('mastery') ? mastery : path.endsWith('score_trend') ? trend : stats };
}
const options = (fetch: NonNullable<LmsServerClientOptions['fetch']>, token = 'one'): LmsServerClientOptions => ({ baseUrl: 'https://strapi.test/api', getCredentials: async () => ({ authorization: `Bearer ${token}` }), fetch });
describe('own progress reads', () => {
  it('uses caller credentials, no-store typed reads and unfiltered own history by default', async () => {
    const requests: Request[] = [];
    const result = await createProgressService(options(async request => { requests.push(request); return Response.json(body(request)); }), identity).read();
    expect(result.status).toBe('available');
    if (result.status === 'available') { expect(result.data.trend).toEqual({ status: 'available', data: trend }); expect(result.data.mastery).toEqual({ status: 'available', data: mastery }); }
    expect(requests).toHaveLength(4);
    for (const request of requests) { expect(request.headers.get('authorization')).toBe('Bearer one'); expect(request.cache).toBe('no-store'); expect(request.headers.get('cache-control')).toBe('private, no-store'); if (!request.url.includes('question_sets')) expect(new URL(request.url).search).toBe(''); }
  });
  it('sends only validated filters with inclusive whole-day UTC instants', async () => {
    const requests: Request[] = [];
    await createProgressService(options(async request => { requests.push(request); return Response.json(body(request)); }), identity).read({ subjectId, from: '2026-11-01', to: '2026-11-12' });
    for (const request of requests.slice(1)) expect(Object.fromEntries(new URL(request.url).searchParams)).toEqual({ subjectId, from: '2026-11-01T00:00:00.000Z', to: '2026-11-12T23:59:59.999Z' });
  });
  it('rejects invalid filters before any request, and unnamed or foreign metadata ids before aggregate reads', async () => {
    const fetch = vi.fn(async (request: Request) => Response.json(body(request)));
    const service = createProgressService(options(fetch), identity);
    for (const query of [{ studentId: 'foreign' }, { from: 'bad' }, { from: '2026-11-12', to: '2026-11-11' }, { subjectId: [subjectId] }]) expect((await service.read(query)).status).toBe('not-found');
    expect(fetch).not.toHaveBeenCalled();
    expect((await service.read({ subjectId: 'z'.repeat(24) })).status).toBe('refused'); expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('requires current membership and all three operation grants before any API call', async () => {
    const fetch = vi.fn();
    for (const actor of [undefined, { operations: [], scope }, { operations: [progressOperations[0]], scope }]) expect((await createProgressService(options(fetch), async () => actor).read()).status).toBe('refused');
    expect(fetch).not.toHaveBeenCalled();
  });
  it('checks actual Student eligibility, refusing missing, failed and revoked membership', async () => {
    const access = { functions: [{ name: 'Progress', menuPath: 'Progress:Progress' }], operations, displayName: 'Student' };
    for (const membership of [{ status: 'unavailable' }, { status: 'refused' }, { status: 'available', hasStudentEnrolment: false }]) {
      vi.mocked(getShellAccess).mockResolvedValue({ status: 'available', access, membership } as Awaited<ReturnType<typeof getShellAccess>>);
      expect(await progressIdentity()).toBeUndefined();
    }
    vi.mocked(getShellAccess).mockResolvedValue({ status: 'available', access, membership: { status: 'available', hasStudentEnrolment: true } } as Awaited<ReturnType<typeof getShellAccess>>);
    expect(await progressIdentity()).toMatchObject({ operations, scope: expect.stringMatching(/^[a-f0-9]{64}$/) });
  });
  it.each([401, 403, 404])('suppresses successful siblings when any section returns %s', async status => {
    const result = await createProgressService(options(async request => request.url.endsWith('mastery') ? Response.json({ data: mastery }, { status }) : Response.json(body(request))), identity).read();
    expect(result.status).toBe(status === 401 ? 'expired' : status === 403 ? 'refused' : 'not-found'); expect(result).not.toHaveProperty('data');
  });
  it.each([429, 503, 'network'] as const)('retains validated sibling sections on independent %s failure', async status => {
    const result = await createProgressService(options(async request => {
      if (request.url.endsWith('score_trend')) { if (status === 'network') throw Error('offline'); return Response.json({}, { status }); }
      return Response.json(body(request));
    }), identity).read();
    expect(result.status).toBe('available');
    if (result.status === 'available') { expect(result.data.trend.status).toBe(status === 429 ? 'rate-limited' : 'unavailable'); expect(result.data.mastery.status).toBe('available'); expect(result.data.stats.status).toBe('available'); }
  });
  it.each(['mastery', 'score_trend', 'subject_level_stats', 'question_sets'])('suppresses all data on malformed or excessive %s shapes', async path => {
    for (const value of [{ data: null }, {}, { data: [], studentId: 'foreign' }]) {
      const result = await createProgressService(options(async request => Response.json(request.url.includes(path) ? value : body(request))), identity).read();
      expect(result).toEqual({ status: 'unavailable', reason: 'malformed' });
    }
  });
  it('rejects mismatched filter aggregates and observations outside the requested dates', async () => {
    for (const value of [{ ...stats, subjectId: 'z'.repeat(24) }, stats]) {
      const result = await createProgressService(options(async request => Response.json(request.url.includes('subject_level_stats') ? { data: value } : body(request))), identity).read({ subjectId, to: '2026-11-11' });
      expect(result).toEqual({ status: 'unavailable', reason: 'malformed' });
    }
  });
  it('keeps two caller services isolated and distinguishes valid empty history from errors', async () => {
    const fetch = async (request: Request) => request.headers.get('authorization') === 'Bearer two' ? Response.json({ data: request.url.includes('subject_level_stats') ? { count: 0, meanScore: null } : [] }) : Response.json(body(request));
    const [one, two] = await Promise.all([createProgressService(options(fetch), identity).read(), createProgressService(options(fetch, 'two'), identity).read()]);
    expect(one.status === 'available' && one.data.trend).toEqual({ status: 'available', data: trend });
    expect(two.status === 'available' && two.data.trend).toEqual({ status: 'available', data: [] });
    expect(two.status === 'available' && two.data.stats).toEqual({ status: 'available', data: { count: 0, meanScore: null } });
  });
});

it('retries only the failed aggregate after rechecking metadata and identity binding', async () => {
  const requests: Request[] = [];
  const fetch = async (request: Request) => { requests.push(request); return Response.json(body(request)); };
  const service = createProgressService(options(fetch), identity);
  expect((await service.read({}, 'trend', 'b'.repeat(64))).status).toBe('refused'); expect(requests).toHaveLength(0);
  expect((await service.read({}, 'trend', scope)).status).toBe('available');
  expect(requests.map(request => new URL(request.url).pathname)).toEqual(['/api/v1/lms/question_sets', '/api/v1/lms/progress/score_trend']);
});
it('fails closed on invalid JSON and backend-rejected filters', async () => {
  for (const response of [() => new Response('invalid json', { headers: { 'content-type': 'application/json' } }), () => Response.json({}, { status: 400 })]) {
    const result = await createProgressService(options(async request => request.url.endsWith('mastery') ? response() : Response.json(body(request))), identity).read();
    expect(result.status).not.toBe('available');
  }
});
