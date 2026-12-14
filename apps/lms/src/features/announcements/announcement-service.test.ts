// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('@/features/access/access-service', () => ({ getShellAccess: vi.fn() }));
import { createAnnouncementService } from './announcement-service';
const classId = 'a'.repeat(24), id = 'b'.repeat(24), scope = 'c'.repeat(64);
const actor = async () => ({ scope, operations: ['GET:/api/v1/lms/announcements', 'GET:/api/v1/lms/announcements/{announcementId}'] });
const row = { documentId: id, title: 'Class notice', body: '<script>escaped</script> [unsafe](javascript:alert(1))', targetAudience: 'STUDENTS', startDate: '2026-01-01T00:00:00Z' };
const payload = () => ({ data: [row], meta: { pagination: { page: 1, pageSize: 25, pageCount: 1, total: 1 } } });
const options = (fetch: (request: Request) => Promise<Response>) => ({ baseUrl: 'https://strapi.test/api', getCredentials: async () => ({ authorization: 'Bearer student' }), fetch });
describe('class announcements', () => {
  it('uses bounded caller-authenticated no-store class reads and preserves text and dates', async () => {
    const fetch = vi.fn(async (_r: Request) => Response.json(payload()));
    const result = await createAnnouncementService(options(fetch), actor).list(classId);
    expect(result).toMatchObject({ status: 'available', data: { rows: [row], pageCount: 1 } });
    const request = fetch.mock.calls[0][0];
    expect(request.url).toContain(`classId=${classId}`); expect(request.url).toContain('pageSize=25');
    expect(request.cache).toBe('no-store'); expect(request.headers.get('authorization')).toBe('Bearer student');
  });
  it('rejects invalid filters and absent admission before transport', async () => {
    const fetch = vi.fn(); const service = createAnnouncementService(options(fetch), actor);
    for (const query of [{ page: ['1'] }, { page: '10000' }, { studentId: id }, { page: '0' }]) expect((await service.list(classId, query)).status).toBe('refused');
    expect((await service.list('../other')).status).toBe('refused');
    expect((await createAnnouncementService(options(fetch), async () => undefined).list(classId)).status).toBe('refused');
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each([401, 403, 404, 429, 503])('does not expose failed %s bodies', async status => {
    const result = await createAnnouncementService(options(async () => Response.json(payload(), { status })), actor).detail(id, classId);
    expect(result.status).toBe(({ 401: 'expired', 403: 'refused', 404: 'not-found', 429: 'rate-limited', 503: 'unavailable' })[status]); expect(result).not.toHaveProperty('data');
  });
  it('rejects whole malformed pages, duplicates, wrong counts and unknown projections', async () => {
    for (const body of [{}, { data: [row, { ...row, private: 'foreign' }] }, { ...payload(), data: [row, row] }, { ...payload(), meta: { pagination: { page: 1, pageSize: 25, pageCount: 2, total: 1 } } }]) {
      expect((await createAnnouncementService(options(async () => Response.json(body)), actor).list(classId)).status).toBe('unavailable');
    }
  });
  it('never admits a different detail id or Tutor-only projection', async () => {
    for (const data of [{ ...row, documentId: 'z'.repeat(24) }, { ...row, targetAudience: 'TUTORS' }]) expect((await createAnnouncementService(options(async () => Response.json({ data })), actor).detail(id, classId)).status).toBe('unavailable');
  });
  it('does not infer a total from a page without pagination or make an empty claim for a stale page', async () => {
    expect(await createAnnouncementService(options(async () => Response.json({ data: [row] })), actor).list(classId)).toMatchObject({ data: { rows: [row] } });
    expect((await createAnnouncementService(options(async () => Response.json({ data: [] })), actor).list(classId, { page: '2' })).status).toBe('unavailable');
  });
});

it('preserves server order across bounded pages and does not infer dates', async () => {
  const rows = Array.from({ length: 27 }, (_, index) => ({ documentId: String(index + 1).padStart(24, 'r'), title: `Notice ${27 - index}`, targetAudience: 'ALL' }));
  const service = createAnnouncementService(options(async request => {
    const page = Number(new URL(request.url).searchParams.get('page'));
    return Response.json({ data: rows.slice((page - 1) * 25, page * 25), meta: { pagination: { page, pageSize: 25, total: 27, pageCount: 2 } } });
  }), actor);
  expect(await service.list(classId)).toMatchObject({ data: { rows: rows.slice(0, 25), page: 1, pageCount: 2 } });
  expect(await service.list(classId, { page: '2' })).toMatchObject({ data: { rows: rows.slice(25), page: 2, pageCount: 2 } });
});
it('strips delivery URLs and rejects a malformed attachment without keeping a partial body', async () => {
  const fileId = 'f'.repeat(24);
  const service = (image: unknown) => createAnnouncementService(options(async () => Response.json({ data: { ...row, image } })), actor);
  const result = await service({ documentId: fileId, name: 'Attachment', downloadUrl: 'https://private.invalid/token' }).detail(id, classId);
  expect(result).toMatchObject({ data: { announcement: { image: { documentId: fileId, name: 'Attachment' } } } });
  expect(JSON.stringify(result)).not.toMatch(/downloadUrl|private.invalid/);
  expect(await service({ documentId: '../file' }).detail(id, classId)).toEqual({ status: 'unavailable', reason: 'malformed' });
});

describe('all your classes (R9)', () => {
  const choiceA = { classId: 'a'.repeat(24), title: 'Class A' }, choiceB = { classId: 'd'.repeat(24), title: 'Class B' };
  const notice = (key: string, startDate?: string, title = `Notice ${key}`) => ({ documentId: key.repeat(24), title, targetAudience: 'STUDENTS' as const, ...(startDate ? { startDate } : {}) });
  it('merges per-class inventories with the admitted class, newest window first, a shared notice under its first class', async () => {
    const { mergeClassInventories } = await import('./announcement-service');
    const merged = mergeClassInventories([
      { choice: choiceA, rows: [notice('e', '2026-01-01T00:00:00Z'), notice('f')] },
      { choice: choiceB, rows: [notice('g', '2026-03-01T00:00:00Z'), notice('e', '2026-01-01T00:00:00Z')] },
    ]);
    expect(merged.map(row => [row.announcement.documentId[0], row.className])).toEqual([['g', 'Class B'], ['e', 'Class A'], ['f', 'Class A']]);
  });
  it('pages locally without a page-one total claim and refuses a page beyond the end', async () => {
    const { pageOf } = await import('./announcement-service');
    const rows = Array.from({ length: 27 }, (_, index) => index);
    expect(pageOf(rows, 1)).toMatchObject({ page: 1, pageCount: 2 }); expect(pageOf(rows, 2)?.rows).toEqual([25, 26]);
    expect(pageOf(rows, 3)).toBeUndefined(); expect(pageOf([], 1)).toEqual({ rows: [], page: 1, pageCount: 1 });
  });
  it('accepts only an optional class id and a page', async () => {
    const { announcementsPageQuerySchema } = await import('./announcement-service');
    expect(announcementsPageQuerySchema.safeParse({}).success).toBe(true);
    expect(announcementsPageQuerySchema.safeParse({ classId: 'a'.repeat(24), page: '2' }).success).toBe(true);
    for (const query of [{ classId: 'bad' }, { classId: ['a'.repeat(24)] }, { className: 'Injected' }, { page: '0' }]) expect(announcementsPageQuerySchema.safeParse(query).success).toBe(false);
  });
  it('returns the list total so every page can be read to completion', async () => {
    const fetch = vi.fn(async (_r: Request) => Response.json(payload()));
    expect(await createAnnouncementService(options(fetch), actor).list(classId)).toMatchObject({ status: 'available', data: { total: 1, pageCount: 1 } });
  });
});
