// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('@/features/access/access-service', () => ({ getShellAccess: vi.fn() }));
import { createPracticeService } from './practice-service';
import { set, input, scope, acknowledgement, settledAcknowledgement, subjectId } from './practice-test-data';
import { setsResponseSchema } from './practice-schema';
const options = (fetch: (request: Request) => Promise<Response>) => ({ baseUrl: 'https://strapi.test/api', getCredentials: async () => ({ authorization: 'Bearer student' }), fetch });
const identity = async () => ({ scope, operations: ['POST:/api/v1/lms/practice/{subjectId}/attempts'] });
const payload = () => ({ data: [structuredClone(set)], meta: { pagination: { page: 1, pageSize: 25, total: 1, pageCount: 1 } } });
describe('typed owned practice', () => {
  it('uses token-authenticated no-store GETs only, preserves supplied order and bounds pagination', async () => {
    const requests: Request[] = [];
    const service = createPracticeService(options(async request => { requests.push(request); return Response.json(payload()); }), identity);
    const result = await service.read(subjectId);
    expect(result.status === 'available' && result.data.sets[0].items).toEqual(set.items);
    await service.read();
    expect(requests).toHaveLength(2);
    for (const request of requests) { expect(request.method).toBe('GET'); expect(request.cache).toBe('no-store'); expect(request.headers.get('authorization')).toBe('Bearer student'); expect(request.url).toContain('pageSize=25'); }
  });
  it.each(['isCorrect', 'explanation', 'correctOptionIndices', 'correctAnswer'])('fails closed on prerelease %s at every nested object', field => {
    for (const locate of [(p: ReturnType<typeof payload>) => p, (p: ReturnType<typeof payload>) => p.data[0], (p: ReturnType<typeof payload>) => p.data[0].subjectLevel, (p: ReturnType<typeof payload>) => p.data[0].items[0], (p: ReturnType<typeof payload>) => p.data[0].items[0].question, (p: ReturnType<typeof payload>) => p.data[0].items[0].question.options[0]]) {
      const value = payload(); Object.assign(locate(value), { [field]: 'private' });
      expect(setsResponseSchema.safeParse(value).success).toBe(false);
    }
  });
  it('rejects foreign subject, duplicates, bad pagination and malformed successful responses', async () => {
    const foreign = payload(); foreign.data[0].subjectLevel.subject.documentId = 'z'.repeat(24);
    const duplicate = payload(); duplicate.data[0].items.push(duplicate.data[0].items[0]);
    const pagination = payload(); pagination.meta.pagination.total = 99;
    const missingDue = payload(); missingDue.data[0].items = [];
    for (const body of [foreign, duplicate, pagination, missingDue, {}, { data: null }]) {
      const result = await createPracticeService(options(async () => Response.json(body)), identity).read(subjectId);
      expect(result).toEqual({ status: 'unavailable', reason: 'malformed' });
    }
  });
  it('validates external input before making a request', async () => {
    const fetch = vi.fn(); const service = createPracticeService(options(fetch), identity);
    expect((await service.read('foreign')).status).toBe('not-found');
    for (const query of [{ page: 0 }, { page: ['1', '2'] }, { page: ['1'] }, { page: 10000 }, { unknown: 'secret' }]) expect((await service.read(subjectId, query)).status).toBe('not-found');
    expect((await service.answer({ ...input, answer: { ...input.answer, selectedOptionIndices: [-1] } })).status).toBe('unavailable');
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each([401, 403, 404, 409, 429, 503])('does not reveal data in failed %s responses', async status => {
    const service = createPracticeService(options(async () => Response.json({ data: acknowledgement }, { status, headers: { 'Retry-After': '120' } })), identity);
    const result = await service.answer(input);
    expect(result.status).toBe(status === 401 ? 'expired' : status === 403 ? 'refused' : status === 404 ? 'not-found' : status === 429 ? 'rate-limited' : 'unavailable');
    expect(result).not.toHaveProperty('data');
  });
  it('replays exactly the same typed answer after transport loss', async () => {
    const bodies: unknown[] = [];
    const service = createPracticeService(options(async request => { bodies.push(await request.json()); if (bodies.length === 1) throw Error('lost'); return Response.json({ data: acknowledgement }, { status: 201 }); }), identity);
    expect((await service.answer(input)).status).toBe('unavailable');
    expect(await service.answer(input)).toEqual({ status: 'available', data: settledAcknowledgement });
    expect(bodies).toEqual([{ data: input.answer }, { data: input.answer }]);
  });
  it('refuses replaced identity, missing membership and missing operation before mutation', async () => {
    const fetch = vi.fn();
    for (const actor of [undefined, { scope: 'b'.repeat(64), operations: ['POST:/api/v1/lms/practice/{subjectId}/attempts'] }, { scope, operations: [] }]) {
      const result = await createPracticeService(options(fetch), async () => actor).answer(input);
      expect(result.status).toBe('refused');
    }
    expect(fetch).not.toHaveBeenCalled();
  });
  it('rejects unacknowledged, conflicting and excessive mutation response fields', async () => {
    for (const data of [{}, { ...acknowledgement, selectedOptionIndices: [1] }, (({ explanation: _explanation, ...rest }) => rest)(acknowledgement), { ...acknowledgement, explanation: 7 }]) {
      expect((await createPracticeService(options(async () => Response.json({ data })), identity).answer(input)).status).toBe('unavailable');
    }
  });
});

it('distinguishes acknowledged no subjects and no due items from absent data', async () => {
  const service = createPracticeService(options(async () => Response.json({ data: [], meta: { pagination: { page: 1, pageSize: 25, pageCount: 0, total: 0 } } })), identity);
  expect(await service.read()).toEqual({ status: 'available', data: { sets: [], page: 1, pageCount: 0 } });
  expect((await service.read(subjectId)).status).toBe('available');
});
it('strictly validates passage, media, option media and subject labels', () => {
  for (const field of ['isCorrect', 'explanation', 'correctOptionTexts']) {
    for (const part of ['passage', 'images', 'option-image', 'subject'] as const) {
      const value = payload(); const question = value.data[0].items[0].question;
      const extra = { documentId: 'f'.repeat(24), [field]: 'private' };
      if (part === 'passage') question.passage = extra;
      if (part === 'images') question.images = [extra];
      if (part === 'option-image') question.options[0].image = extra;
      if (part === 'subject') Object.assign(value.data[0].subjectLevel.subject, { [field]: 'private' });
      expect(setsResponseSchema.safeParse(value).success).toBe(false);
    }
  }
});
