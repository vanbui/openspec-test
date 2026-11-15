// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('@/features/access/access-service', () => ({ getShellAccess: vi.fn() }));
import { getShellAccess } from '@/features/access/access-service';
import { createWritingService, getHomeworkListPage, getHomeworkPage, homeworkPagination } from './writing-service';
const id = 'a'.repeat(24);
const row = { documentId: id, title: 'Own homework', promptText: 'The complete prompt' };
const options = { baseUrl: 'https://strapi.test/api', getCredentials: async () => ({ authorization: 'Bearer one' }) };
function list(data: unknown[] = [row], page = 1, pageSize = 25, total = data.length) {
  return { data, meta: { pagination: { page, pageSize, pageCount: Math.ceil(total / pageSize), total } } };
}
describe('bounded writing reads', () => {
  it('keeps missing service configuration inside the scoped failure result', async () => {
    const service = createWritingService({ baseUrl: undefined });
    expect(await service.list()).toEqual({ status: 'unavailable', reason: 'network' });
    expect(await service.detail(id)).toEqual({ status: 'unavailable', reason: 'network' });
  });
  it('reads one page, shares only identical request-local reads and never writes', async () => {
    const requests: Request[] = [];
    const service = createWritingService({ ...options, fetch: async request => { requests.push(request); return Response.json(new URL(request.url).pathname.endsWith(id) ? { data: row } : list()); } });
    const [a, b] = await Promise.all([service.list({ classId: id }), service.list({ classId: id })]);
    expect(a).toBe(b);
    expect(a.status === 'available' && a.data.classId).toBe(id);
    await Promise.all([service.detail(id), service.detail(id)]);
    expect(requests).toHaveLength(2);
    expect(requests[0].url).toBe(`https://strapi.test/api/v1/lms/writing_homeworks?page=1&pageSize=25&classId=${id}`);
    for (const request of requests) {
      expect(request.method).toBe('GET'); expect(request.cache).toBe('no-store');
      expect(request.headers.get('authorization')).toBe('Bearer one');
      expect(request.headers.get('cache-control')).toBe('private, no-store');
    }
  });
  it('uses fresh credentials and distinct service closures for two people', async () => {
    let token = 'one'; const requests: Request[] = [];
    const fetch = async (request: Request) => { requests.push(request); return Response.json({ data: { ...row, title: request.headers.get('authorization') } }); };
    const one = createWritingService({ ...options, getCredentials: async () => ({ authorization: `Bearer ${token}` }), fetch });
    const first = await one.detail(id); token = 'two';
    await one.detail('b'.repeat(24));
    const second = await createWritingService({ ...options, getCredentials: async () => ({ authorization: `Bearer ${token}` }), fetch }).detail(id);
    expect(first.status === 'available' && first.data.title).toBe('Bearer one');
    expect(second.status === 'available' && second.data.title).toBe('Bearer two');
    expect(requests.map(request => request.headers.get('authorization'))).toEqual(['Bearer one', 'Bearer two', 'Bearer two']);
  });
  it('preserves server ordering/counts and class filter in pagination without scanning', async () => {
    const fetch = vi.fn(async () => Response.json(list([{ ...row, documentId: 'b'.repeat(24) }, row], 2, 2, 6)));
    const result = await createWritingService({ ...options, fetch }).list({ page: 2, pageSize: 2, classId: id });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(result.status === 'available' && result.data.homeworks.map(row => row.documentId)).toEqual(['b'.repeat(24), id]);
    if (result.status !== 'available') throw new Error('Expected page');
    expect(homeworkPagination(result.data)).toEqual({ label: 'Page 2 of 3', previous: `/homework?page=1&pageSize=2&classId=${id}`, next: `/homework?page=3&pageSize=2&classId=${id}` });
  });
  it('keeps valid empty distinct from out-of-range and does not invent totals', async () => {
    const empty = await createWritingService({ ...options, fetch: async () => Response.json(list([])) }).list();
    const stale = await createWritingService({ ...options, fetch: async () => Response.json(list([], 9, 25, 3)) }).list({ page: 9 });
    const uncounted = await createWritingService({ ...options, fetch: async () => Response.json({ data: [row] }) }).list();
    expect(empty.status === 'available' && empty.data.stale).toBe(false);
    expect(stale.status === 'available' && stale.data.stale).toBe(true);
    expect(uncounted.status === 'available' && uncounted.data.pagination).toBeUndefined();
  });
  it.each([401, 403, 404, 429, 503])('preserves status %s and strips the failed body', async status => {
    const service = createWritingService({ ...options, fetch: async () => Response.json({ private: 'foreign prompt secret' }, { status, headers: { 'Retry-After': '10' } }) });
    const expected = status === 401 ? 'expired' : status === 403 ? 'refused' : status === 404 ? 'not-found' : status === 429 ? 'rate-limited' : 'unavailable';
    const before = Date.now();
    for (const result of [await service.list(), await service.detail(id)]) {
      expect(result.status).toBe(expected); expect(result).not.toHaveProperty('data');
      if (result.status === 'rate-limited') expect(result.retryAt).toBeGreaterThanOrEqual(before + 10000);
    }
  });
  it('does not issue requests for invalid identifiers or bounds', async () => {
    const fetch = vi.fn(); const service = createWritingService({ ...options, fetch });
    expect(await service.detail('../private')).toEqual({ status: 'not-found' });
    for (const query of [{ pageSize: 101 }, { page: 0 }, { classId: 'bad' }]) expect(await service.list(query)).toEqual({ status: 'unavailable', reason: 'malformed' });
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each([{ data: [{ documentId: 5 }] }, list([row, row]), list([row], 2), list([row], 1, 25, 26), { data: [row], meta: { pagination: { page: 1, pageSize: 25, total: 1, pageCount: 7 } } }])('refuses malformed collections and fabricated pagination', async data => {
    expect(await createWritingService({ ...options, fetch: async () => Response.json(data) }).list()).toEqual({ status: 'unavailable', reason: 'malformed' });
  });
  it('refuses mismatched detail ids and malformed JSON; isolates service failure', async () => {
    for (const fetch of [async () => Response.json({ data: { ...row, documentId: 'b'.repeat(24) } }), async () => new Response('not json')]) expect(await createWritingService({ ...options, fetch }).detail(id)).toEqual({ status: 'unavailable', reason: 'malformed' });
    expect(await createWritingService({ ...options, fetch: async () => { throw new Error('private diagnostic'); } }).list()).toEqual({ status: 'unavailable', reason: 'network' });
  });
  it('gates direct pages with current capability and membership before any read', async () => {
    const shell = { status: 'available' as const, access: { functions: [{ name: 'Homework', menuPath: 'Homework:Homework' }], operations: ['GET:/api/v1/lms/writing_homeworks'] }, membership: { status: 'unavailable' as const } };
    // Only fields used by the page admission seam are relevant to these refused reads.
    vi.mocked(getShellAccess).mockResolvedValue(shell as Awaited<ReturnType<typeof getShellAccess>>);
    expect(await getHomeworkListPage({})).toEqual({ status: 'membership-unavailable' });
    vi.mocked(getShellAccess).mockResolvedValue({ ...shell, membership: { status: 'available', hasStudentEnrolment: false } } as Awaited<ReturnType<typeof getShellAccess>>);
    expect(await getHomeworkPage(id)).toEqual({ status: 'unenrolled' });
    vi.mocked(getShellAccess).mockResolvedValue({ ...shell, membership: { status: 'available', hasStudentEnrolment: true } } as Awaited<ReturnType<typeof getShellAccess>>);
    expect(await getHomeworkPage(id)).toEqual({ status: 'refused' });
    vi.mocked(getShellAccess).mockResolvedValue({ status: 'refused' });
    expect(await getHomeworkListPage({})).toEqual({ status: 'refused' });
  });
});
