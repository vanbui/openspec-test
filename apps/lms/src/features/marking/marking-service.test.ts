// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('@/features/access/access-service', () => ({ getShellAccess: vi.fn() }));
import { createMarkingService } from './marking-service';
import { markingCapability } from '@/features/access/route-registry';
const access = { displayName: 'Synthetic Tutor', functions: [{ name: 'Marking', menuPath: markingCapability.menuPath }], operations: [markingCapability.operation] };
const admitted = async () => ({ status: 'available' as const, access });
const counts = { submitted: 1001, unreleased: 1000, released: 1, toMark: 990, readyToPublish: 10 };
const options = { baseUrl: 'https://strapi.test/api', getCredentials: async () => ({ authorization: 'Bearer fixture' }) };
describe('Tutor submission counts', () => {
  it('keeps full totals and zero, sharing reads only within one caller-owned service', async () => {
    const requests: Request[] = [];
    const service = createMarkingService({ ...options, fetch: async request => { requests.push(request); return Response.json({ data: counts }); } }, admitted);
    const [one, two] = await Promise.all([service(), service()]);
    expect(one).toEqual({ status: 'available', data: counts }); expect(two).toBe(one);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe('https://strapi.test/api/v1/lms/writing_submissions/counts');
    expect(requests[0].cache).toBe('no-store');
    expect(requests[0].headers.get('cache-control')).toBe('private, no-store');
    expect(requests[0].headers.get('authorization')).toBe('Bearer fixture');
    expect(await createMarkingService({ ...options, fetch: async () => Response.json({ data: { submitted: 0, unreleased: 0, released: 0, toMark: 0, readyToPublish: 0 } }) }, admitted)()).toEqual({ status: 'available', data: { submitted: 0, unreleased: 0, released: 0, toMark: 0, readyToPublish: 0 } });
  });
  it('passes only an opaque class scope and never reads the mixed list', async () => {
    const fetch = vi.fn(async (request: Request) => { expect(request.url).toBe(`https://strapi.test/api/v1/lms/writing_submissions/counts?classId=${'a'.repeat(24)}`); return Response.json({ data: counts }); });
    expect((await createMarkingService({ ...options, fetch }, admitted)({ classId: 'a'.repeat(24) })).status).toBe('available');
    expect(fetch).toHaveBeenCalledOnce();
  });
  it.each([{}, { operations: [] }, { functions: [] }])('refuses missing Function or operation without transport', async patch => {
    const fetch = vi.fn();
    const actor = Object.keys(patch).length ? { ...access, ...patch } : { displayName: 'Synthetic Student', functions: [{ name: 'Student', menuPath: 'Homework:Homework' }], operations: [] };
    expect(await createMarkingService({ ...options, fetch }, async () => ({ status: 'available', access: actor }))()).toEqual({ status: 'refused' });
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each([401, 403, 404, 429, 503])('never converts status %s to a count', async status => {
    const result = await createMarkingService({ ...options, fetch: async () => Response.json({ data: counts }, { status }) }, admitted)();
    expect(result.status).toBe(status === 401 ? 'expired' : status === 403 ? 'refused' : status === 404 ? 'not-found' : status === 429 ? 'rate-limited' : 'unavailable');
    expect(result).not.toHaveProperty('data');
  });
  it.each([{}, { submitted: 1 }, { ...counts, submitted: -1 }, { ...counts, released: 0.5 }, { ...counts, submitted: Number.MAX_SAFE_INTEGER + 1 }, { ...counts, private: 'secret' }, { submitted: 2, unreleased: 1, released: 0 }])('rejects malformed or inconsistent aggregates', async data => {
    expect(await createMarkingService({ ...options, fetch: async () => Response.json({ data }) }, admitted)()).toEqual({ status: 'unavailable', reason: 'malformed' });
  });
  it.each([{ classId: 'foreign' }, { classId: ['a'.repeat(24)] }, { page: '1' }, { status: 'SUBMITTED' }])('rejects unsupported count queries before transport', async query => {
    const fetch = vi.fn();
    expect((await createMarkingService({ ...options, fetch }, admitted)(query)).status).toBe('refused'); expect(fetch).not.toHaveBeenCalled();
  });
  it.each(['refused', 'expired', 'unavailable'] as const)('keeps shell admission %s closed without transport', async status => {
    const fetch = vi.fn();
    const result = await createMarkingService({ ...options, fetch }, async () => ({ status }))();
    expect(result.status).toBe(status); expect(fetch).not.toHaveBeenCalled();
  });
  it('isolates counts and credentials across two request-owned services', async () => {
    const fetch = async (request: Request) => Response.json({ data: request.headers.get('authorization') === 'Bearer one' ? counts : { submitted: 5, unreleased: 0, released: 5, toMark: 0, readyToPublish: 0 } });
    const one = createMarkingService({ ...options, fetch, getCredentials: async () => ({ authorization: 'Bearer one' }) }, admitted);
    const two = createMarkingService({ ...options, fetch, getCredentials: async () => ({ authorization: 'Bearer two' }) }, admitted);
    const [first, second] = await Promise.all([one(), two()]);
    expect(first).toEqual({ status: 'available', data: counts });
    expect(second).toEqual({ status: 'available', data: { submitted: 5, unreleased: 0, released: 5, toMark: 0, readyToPublish: 0 } });
  });
  it('rejects prototype query keys and private response envelopes', async () => {
    const fetch = vi.fn(async () => Response.json({ data: counts, private: 'secret' }));
    const service = createMarkingService({ ...options, fetch }, admitted);
    expect(await service(JSON.parse('{"__proto__":"private"}'))).toEqual({ status: 'refused' });
    expect(fetch).not.toHaveBeenCalled();
    expect(await service()).toEqual({ status: 'unavailable', reason: 'malformed' });
  });
  it('sanitises network and JSON failures', async () => {
    for (const fetch of [async () => { throw new Error('private'); }, async () => new Response('invalid json')]) {
      const result = await createMarkingService({ ...options, fetch }, admitted)();
      expect(result.status).toBe('unavailable'); expect(JSON.stringify(result)).not.toContain('private');
    }
  });
});

import { createMarkingQueueService } from './marking-service';
const queueAccess = { ...access, operations: [...access.operations, 'GET:/api/v1/lms/writing_submissions'] };
const queueAdmission = async () => ({ status: 'available' as const, access: queueAccess });
const queueRow = { documentId: 's'.repeat(24), student: { documentId: 'p'.repeat(24), displayName: 'Learner' }, writingHomework: { documentId: 'h'.repeat(24), title: 'Story' }, submissionStatus: 'SUBMITTED', lmsClass: { documentId: 'a'.repeat(24), name: 'Class A' } };
const queueBody = (data: unknown[] = [queueRow], total = 1, page = 1, pageSize = 25) => ({ data, meta: { pagination: { page, pageSize, total, pageCount: Math.ceil(total / pageSize) } } });
describe('approved Tutor queue', () => {
  it('sends the literal opt-in and bounded server page, independently of counts', async () => {
    const fetch = vi.fn(async (request: Request) => {
      const url = new URL(request.url);
      expect(Object.fromEntries(url.searchParams)).toEqual({ queue: 'to-mark', sort: 'submitted-asc', page: '1', pageSize: '25', classId: 'a'.repeat(24) });
      expect(request.cache).toBe('no-store');
      return Response.json(queueBody());
    });
    const result = await createMarkingQueueService({ ...options, fetch }, queueAdmission)({ classId: 'a'.repeat(24) });
    expect(result).toMatchObject({ status: 'available', data: { rows: [queueRow], pagination: { total: 1 }, classId: 'a'.repeat(24) } });
    expect(fetch).toHaveBeenCalledOnce();
  });
  it.each([{ page: ['1', '2'] }, { pageSize: '101' }, { queue: 'awaiting-marking' }, { status: 'SUBMITTED' }, { classId: 'foreign' }, { page: '0' }])('refuses ambiguous intent before transport: %j', async query => {
    const fetch = vi.fn();
    expect(await createMarkingQueueService({ ...options, fetch }, queueAdmission)(query)).toEqual({ status: 'refused' });
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each([
    { data: [queueRow] }, queueBody([], 1), queueBody([queueRow], 2), queueBody([queueRow], 1, 2),
    queueBody([{ ...queueRow, student: undefined }]), queueBody([{ ...queueRow, submissionStatus: 'DRAFT' }]),
    queueBody([{ ...queueRow, published: true, releasedAt: '2026-11-13T00:00:00Z' }]),
    queueBody([queueRow, queueRow], 2), queueBody([{ ...queueRow, markedAt: '2026-11-13T00:00:00Z' }]), queueBody([{ ...queueRow, lmsClass: undefined }]),
    { ...queueBody(), private: 'secret' },
  ])('rejects the whole malformed page without filtering: %j', async body => {
    expect(await createMarkingQueueService({ ...options, fetch: async () => Response.json(body) }, queueAdmission)()).toEqual({ status: 'unavailable', reason: 'malformed' });
  });
  it('preserves admitted zero and server out-of-range totals for reconciliation', async () => {
    for (const total of [0, 26]) {
      const result = await createMarkingQueueService({ ...options, fetch: async () => Response.json(queueBody([], total, 9)) }, queueAdmission)({ page: '9' });
      expect(result).toMatchObject({ status: 'available', data: { rows: [], pagination: { page: 9, total } } });
    }
  });
  it.each([400, 401, 403, 404, 429, 503])('keeps status %s separate from zero', async status => {
    const result = await createMarkingQueueService({ ...options, fetch: async () => Response.json(queueBody(), { status }) }, queueAdmission)();
    expect(result.status).toBe(status === 400 || status === 403 ? 'refused' : status === 401 ? 'expired' : status === 404 ? 'not-found' : status === 429 ? 'rate-limited' : 'unavailable');
    expect(result).not.toHaveProperty('data');
  });
  it('requires both explicit queue and marking capabilities', async () => {
    const fetch = vi.fn();
    expect(await createMarkingQueueService({ ...options, fetch }, admitted)()).toEqual({ status: 'refused' });
    expect(fetch).not.toHaveBeenCalled();
  });
  it('rechecks admission after transport, masking revoked scope', async () => {
    const admission = vi.fn().mockResolvedValueOnce({ status: 'available', access: queueAccess }).mockResolvedValueOnce({ status: 'refused' });
    expect(await createMarkingQueueService({ ...options, fetch: async () => Response.json(queueBody()) }, admission)()).toEqual({ status: 'refused' });
  });
});

it('returns only queue summaries, without transporting essay or reviewed/advisory fields into the queue view', async () => {
  const body = queueBody([{ ...queueRow, submissionText: 'Essay sentinel', tutorFeedback: 'Reviewed sentinel', aiDraftFeedback: 'Suggestion sentinel' }]);
  const result = await createMarkingQueueService({ ...options, fetch: async () => Response.json(body) }, queueAdmission)();
  expect(result.status).toBe('available');
  for (const field of ['submissionText', 'tutorFeedback', 'aiDraftFeedback']) expect(JSON.stringify(result)).not.toContain(field);
});
