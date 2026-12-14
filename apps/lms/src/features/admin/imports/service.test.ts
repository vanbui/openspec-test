// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { previewPage } from './test-data';
import type { EffectiveAccess } from '@/features/access/access-schema';
import { createImportService } from './service';
import { adminImportCapability, adminExportCapabilities, dataPermissions, exportGranted, navigationFor, currentHref } from '@/features/access/route-registry';
import { importPreviewSchema, importHref } from './schema';
import { validatedReturnTo } from '@/lib/auth/return-to';
import { IMPORT_TEMPLATES, IMPORT_MAX_BYTES, templateCsv } from './templates';
const id = 'a'.repeat(24), stamp = '2026-12-11T01:00:00.000Z', requestId = '11111111-1111-4111-8111-111111111111';
const access = { displayName: 'Admin', functions: [{ name: 'Import', menuPath: adminImportCapability.menuPath }], operations: [adminImportCapability.operation] };
const preview = { documentId: id, kind: 'STUDENTS', digest: 'b'.repeat(64), status: 'READY', expiresAt: stamp, updatedAt: stamp,
  counts: { rows: 1, creates: 1, errors: 0 }, rows: [{ rowNumber: 1, key: 'one', action: 'CREATE', values: { studentKey: 'one', firstName: 'Synthetic' }, errors: [] }] };
function form(kind = 'STUDENTS', file: File | string = new File(['studentKey,firstName\r\none,Synthetic\r\n'], 'students.csv', { type: 'text/csv' })) {
  const result = new FormData(); result.set('kind', kind); result.set('requestId', requestId); result.set('file', file); return result;
}
let requests: Request[], respond: () => Response;
function service(grants: EffectiveAccess = access, getCredentials = async () => ({ authorization: 'Bearer actor' })) {
  return createImportService({ baseUrl: 'https://strapi.test/proxy/api', getCredentials, fetch: async request => { requests.push(request); return respond(); } }, async () => ({ status: 'available', access: grants }));
}
beforeEach(() => { requests = []; respond = () => Response.json({ data: preview }, { status: 201 }); });
describe('typed authenticated import upload', () => {
  it.each(['STUDENTS', 'FAMILIES', 'CLASSES'])('serializes only file and JSON data for %s using the generated operation', async kind => {
    respond = () => Response.json({ data: { ...preview, kind } }, { status: 201 });
    const body = form(kind);
    expect(await service().upload(body)).toEqual({ status: 'created', previewId: id });
    const request = requests[0]!;
    expect(request.url).toBe('https://strapi.test/proxy/api/v1/lms/admin/imports/preview');
    expect(request.headers.get('authorization')).toBe('Bearer actor');
    expect(request.headers.get('content-type')).toMatch(/^multipart\/form-data; boundary=.+/);
    expect(request.headers.get('cache-control')).toBe('private, no-store');
    const multipart = await request.formData();
    expect([...multipart.keys()].sort()).toEqual(['data', 'file']);
    expect(JSON.parse(String(multipart.get('data')))).toEqual({ kind, requestId });
    const file = multipart.get('file') as File;
    expect(file.name).toBe('students.csv'); expect(await file.text()).toBe(await (body.get('file') as File).text());
  });
  it('resolves credentials for each request and preserves identical retry parts', async () => {
    let count = 0; const api = service(access, async () => ({ authorization: `Bearer actor${++count}` }));
    const input = form(); await api.upload(input); await api.upload(input);
    expect(requests.map(request => request.headers.get('authorization'))).toEqual(['Bearer actor1', 'Bearer actor2']);
    const first = await requests[0]!.formData(), second = await requests[1]!.formData();
    expect(second.get('data')).toBe(first.get('data'));
    expect(await (second.get('file') as File).text()).toBe(await (first.get('file') as File).text());
  });
  it.each(['WRONG', '', 'students'])('refuses invalid kind %s without transport', async kind => { expect((await service().upload(form(kind))).status).toBe('invalid'); expect(requests).toHaveLength(0); });
  it.each(['missing', 'text', 'empty', 'large', 'uuid', 'extra', 'duplicate'])('refuses %s file/envelope before transport', async problem => {
    const input = form();
    if (problem === 'missing') input.delete('file');
    if (problem === 'text') input.set('file', 'not a file');
    if (problem === 'empty') input.set('file', new File([], 'empty.csv'));
    if (problem === 'large') input.set('file', new File([new Uint8Array(IMPORT_MAX_BYTES + 1)], 'large.csv'));
    if (problem === 'uuid') input.set('requestId', 'bad');
    if (problem === 'extra') input.set('token', 'bad');
    if (problem === 'duplicate') input.append('kind', 'CLASSES');
    expect((await service().upload(input)).status).toBe('invalid'); expect(requests).toHaveLength(0);
  });
  it('admits an exact 2 MiB file for server parsing', async () => { await service().upload(form('STUDENTS', new File([new Uint8Array(IMPORT_MAX_BYTES)], 'limit.csv'))); expect(requests).toHaveLength(1); });
  it.each([401, 403, 404, 429, 400, 413, 409, 500, 503])('maps HTTP %s without exposing server details', async status => {
    respond = () => Response.json({ error: { message: 'private source fragment' } }, { status });
    const result = await service().upload(form());
    expect(result.status).toBe(({ 401: 'expired', 403: 'refused', 404: 'not-found', 429: 'rate-limited', 400: 'invalid', 413: 'invalid', 409: 'conflict' } as Record<number, string>)[status] ?? 'uncertain');
    expect(JSON.stringify(result)).not.toContain('private source fragment');
  });
  it.each([200, 201])('fails closed for malformed or mismatched %s acknowledgements', async status => {
    for (const body of [null, { data: {} }, { data: { ...preview, documentId: '../other' } }, { data: { ...preview, kind: 'CLASSES' } }, { data: { ...preview, rows: [{ ...preview.rows[0], values: { password: 'private' } }] } }]) {
      respond = () => Response.json(body, { status }); expect(await service().upload(form())).toEqual({ status: 'uncertain' });
    }
  });
  it('requires a 201 even for an otherwise valid response', async () => { respond = () => Response.json({ data: preview }); expect((await service().upload(form())).status).toBe('uncertain'); });
  it('preserves session recovery control flow outside the upload transport catch', async () => {
    const recovery = new Error('session recovery');
    const api = createImportService({ baseUrl: 'https://strapi.test/api' }, async () => { throw recovery; });
    await expect(api.upload(form())).rejects.toBe(recovery);
  });
  it('refuses unavailable credentials before transport without exposing them', async () => {
    const api = createImportService({ baseUrl: 'https://strapi.test/api', getCredentials: async () => undefined, fetch: async request => { requests.push(request); return respond(); } }, async () => ({ status: 'available', access }));
    expect(await api.upload(form())).toEqual({ status: 'uncertain' }); expect(requests).toHaveLength(0);
  });
  it('keeps a network failure unknown', async () => { respond = () => { throw Error('private'); }; expect(await service().upload(form())).toEqual({ status: 'uncertain' }); });
  it('accepts an invalid preview as a successful review creation', async () => {
    respond = () => Response.json({ data: { ...preview, status: 'INVALID', counts: { rows: 1, creates: 0, errors: 1 }, rows: [{ ...preview.rows[0], action: 'ERROR', errors: [{ column: 'email', code: 'EMAIL', message: 'Check email.' }] }] } }, { status: 201 });
    expect(await service().upload(form())).toEqual({ status: 'created', previewId: id });
  });
  it.each([{ ...access, operations: [] }, { ...access, functions: [] }])('requires exact Function and operation', async grants => { expect(await service(grants).upload(form())).toEqual({ status: 'refused' }); expect(requests).toHaveLength(0); });
  it.each(['expired', 'refused', 'unavailable', 'rate-limited'] as const)('preserves access %s without an upload', async status => {
    const api = createImportService({ baseUrl: 'https://strapi.test/api', fetch: async request => { requests.push(request); return respond(); } }, async () => ({ status }));
    expect((await api.upload(form())).status).toBe(status === 'unavailable' ? 'uncertain' : status); expect(requests).toHaveLength(0);
  });
});
describe('Data capability union and exact static templates', () => {
  it('needs each exact import/export grant and owns only its Data routes', () => {
    const empty = { ...access, functions: [], operations: [] };
    expect(dataPermissions(empty)).toEqual({ imports: false, exports: false });
    expect(dataPermissions(access)).toEqual({ imports: true, exports: false });
    for (const cap of adminExportCapabilities) {
      const grants = { ...access, functions: [{ name: 'Export', menuPath: cap.menuPath }], operations: [cap.operation] };
      expect(exportGranted(grants)).toBe(true);
      // The export destination requires the exact export grant.
      expect(dataPermissions(grants)).toEqual({ imports: false, exports: true });
      expect(navigationFor(grants).filter(entry => entry.href === '/admin/data')).toHaveLength(1);
      expect(exportGranted({ ...grants, functions: access.functions })).toBe(false);
    }
    expect(navigationFor(empty).some(entry => entry.href === '/admin/data')).toBe(false);
    expect(currentHref('/admin/data/import', navigationFor(access))).toBe('/admin/data');
    expect(currentHref('/admin/data-other', navigationFor(access))).toBeUndefined();
  });
  it.each([
    ['STUDENTS', 'studentKey,firstName,lastName,email,campusId,dateOfBirth,yearLevel,daySchool,contactPhone,guardianName,guardianEmail,guardianPhone,subjectIds'],
    ['FAMILIES', 'familyKey,childKey,guardianFirstName,guardianLastName,guardianEmail,relationship,campusId,privacyNoticeVersion,childFirstName,childLastName,dateOfBirth,yearLevel,AI_MARKING,MEDIA,COMMUNICATION,guardianPhone,childEmail,daySchool,subjectIds'],
    ['CLASSES', 'classKey,className,subjectLevelId,academicPeriodId,campusId,description,startDate,endDate,classDayTime,zoomLink,tutorIds'],
  ] as const)('provides exact header-only %s CSV', (kind, headers) => {
    expect(templateCsv(kind)).toBe(headers + '\r\n');
    expect([...IMPORT_TEMPLATES[kind].required, ...IMPORT_TEMPLATES[kind].optional]).toEqual(headers.split(','));
  });
  it('validates response schema, preview destination and clean sign-in return paths', () => {
    expect(importPreviewSchema.safeParse(preview).success).toBe(true);
    expect(importHref(id)).toBe(`/admin/data/import/${id}`);
    expect(() => importHref('../bad')).toThrow();
    for (const path of ['/admin/data', '/admin/data/import']) {
      expect(validatedReturnTo(path)).toBe(path); expect(validatedReturnTo(`${path}?email=private`)).toBe('/dashboard');
    }
  });
});

describe('owner-scoped paginated import read', () => {
  const query = { page: 1, pageSize: 25 } as const;
  const readAccess = { ...access, operations: ['GET:/api/v1/lms/admin/imports/{previewId}'] };
  it.each([1, 50, 500])('reads all %s rows through the generated operation with stable source numbers', async total => {
    respond = () => {
      const url = new URL(requests.at(-1)!.url);
      return Response.json({ data: previewPage(total, { page: Number(url.searchParams.get('page')), pageSize: 100 }) });
    };
    const api = service(readAccess);
    const numbers: number[] = [];
    for (let page = 1; page <= Math.ceil(total / 100); page++) {
      const result = await api.preview(id, { page, pageSize: 100 });
      expect(result.status).toBe('available');
      if (result.status !== 'available') throw Error('Expected valid page');
      numbers.push(...result.data.rows.map(row => row.rowNumber));
      expect(result.data.counts).toEqual({ rows: total, creates: total, errors: 0 });
      expect(result.data.pagination.hasMore).toBe(page * 100 < total);
    }
    expect(numbers).toEqual(Array.from({ length: total }, (_, index) => index + 1));
    expect(requests[0]!.url).toBe(`https://strapi.test/proxy/api/v1/lms/admin/imports/${id}?page=1&pageSize=100`);
    expect(requests[0]!.headers.get('authorization')).toBe('Bearer actor');
    expect(requests[0]!.headers.get('cache-control')).toBe('private, no-store');
  });
  it('keeps a global row-450 error visible on a clean first page', async () => {
    respond = () => Response.json({ data: previewPage(500, query, 450) });
    const result = await service(readAccess).preview(id, query);
    expect(result.status).toBe('available');
    if (result.status === 'available') { expect(result.data.counts.errors).toBe(1); expect(result.data.rows.every(row => row.action === 'CREATE')).toBe(true); }
  });
  it.each([401, 403, 404, 429, 500])('preserves HTTP %s without returning private fragments', async status => {
    respond = () => Response.json({ error: { message: 'private source' } }, { status, headers: { 'Retry-After': '10' } });
    const result = await service(readAccess).preview(id, query);
    expect(result.status).toBe(({ 401: 'expired', 403: 'refused', 404: 'not-found', 429: 'rate-limited' } as Record<number, string>)[status] ?? 'unavailable');
    expect(JSON.stringify(result)).not.toContain('private source');
  });
  it.each(['foreign', 'deleted', 'expired', 'committed'])('treats %s backend 404 as uniform unavailable preview', async () => {
    respond = () => Response.json({ error: { code: 'NOT_FOUND' } }, { status: 404 });
    expect(await service(readAccess).preview(id, query)).toEqual({ status: 'not-found' });
  });
  it('requires the exact read grant independently of upload and never transports invalid input', async () => {
    expect(await service().preview(id, query)).toEqual({ status: 'refused' });
    expect(await service({ ...readAccess, functions: [] }).preview(id, query)).toEqual({ status: 'refused' });
    expect(await service(readAccess).preview('../foreign', query)).toEqual({ status: 'not-found' });
    expect((await service(readAccess).preview(id, { ...query, page: 0 })).status).toBe('unavailable');
    expect(requests).toHaveLength(0);
  });
  it.each([
    (page: ReturnType<typeof previewPage>) => ({ ...page, documentId: 'c'.repeat(24) }),
    (page: ReturnType<typeof previewPage>) => ({ ...page, pagination: { ...page.pagination, page: 2 } }),
    (page: ReturnType<typeof previewPage>) => ({ ...page, pagination: { ...page.pagination, pageSize: 50 } }),
    (page: ReturnType<typeof previewPage>) => ({ ...page, pagination: { ...page.pagination, total: 2 } }),
    (page: ReturnType<typeof previewPage>) => ({ ...page, counts: { ...page.counts, rows: 0 }, rows: [] }),
    (page: ReturnType<typeof previewPage>) => ({ ...page, rows: [] }),
    (page: ReturnType<typeof previewPage>) => ({ ...page, rows: [page.rows[0], page.rows[0]] }),
    (page: ReturnType<typeof previewPage>) => ({ ...page, rows: [{ ...page.rows[0], values: { password: 'private' } }] }),
    (page: ReturnType<typeof previewPage>) => ({ ...page, status: 'READY', counts: { ...page.counts, errors: 1 } }),
    (page: ReturnType<typeof previewPage>) => ({ ...page, expiresAt: 'yesterday' }),
  ])('fails closed on malformed or inconsistent read responses %#', async mutate => {
    respond = () => Response.json({ data: mutate(previewPage()) });
    expect(await service(readAccess).preview(id, query)).toEqual({ status: 'unavailable', reason: 'malformed' });
  });
  it('admits an empty later page without treating the file as empty', async () => {
    respond = () => Response.json({ data: previewPage(1, { page: 2, pageSize: 25 }) });
    expect((await service(readAccess).preview(id, { page: 2, pageSize: 25 })).status).toBe('available');
  });
  it('keeps session recovery outside transport catch and transport failures safe', async () => {
    const recover = Error('session recovery');
    const api = createImportService({ baseUrl: 'https://strapi.test/api' }, async () => { throw recover; });
    await expect(api.preview(id, query)).rejects.toBe(recover);
    respond = () => { throw Error('private'); };
    expect(await service(readAccess).preview(id, query)).toEqual({ status: 'unavailable', reason: 'network' });
  });
});

describe('explicit import commit', () => {
  const cap = 'POST:/api/v1/lms/admin/imports/{previewId}/commit';
  const grants = { ...access, operations: [cap, 'GET:/api/v1/lms/admin/imports/{previewId}'] };
  const input = { previewId: id, expectedUpdatedAt: stamp, digest: 'b'.repeat(64), requestId, confirmed: true, consentEvidence: false };
  const outcome = { previewId: id, kind: 'STUDENTS', created: 1, documentIds: ['c'.repeat(24)], eventId: 'e'.repeat(24) };
  beforeEach(() => { respond = () => Response.json({ data: requests.at(-1)!.method === 'POST' ? outcome : previewPage() }); });
  it('posts only the approved W envelope and digest, with fresh credentials and no consent fields', async () => {
    const result = await service(grants).commit(input);
    expect(result).toEqual({ status: 'created', data: outcome, canEnrolments: false, canClasses: false });
    const post = requests.at(-1)!;
    expect(post.url).toBe(`https://strapi.test/proxy/api/v1/lms/admin/imports/${id}/commit`);
    expect(await post.json()).toEqual({ data: { expectedUpdatedAt: stamp, digest: input.digest, requestId } });
    expect(post.headers.get('authorization')).toBe('Bearer actor');
    expect(post.headers.get('cache-control')).toBe('private, no-store');
  });
  it.each([{ confirmed: false }, { previewId: '../bad' }, { digest: 'bad' }, { requestId: 'bad' }, { extra: true }])('rejects invalid input before transport %j', async patch => {
    expect(await service(grants).commit({ ...input, ...patch })).toEqual({ status: 'invalid' }); expect(requests).toHaveLength(0);
  });
  it.each([[], [cap], ['GET:/api/v1/lms/admin/imports/{previewId}']].map(operations => ({ operations })))('requires exact read and commit grants $operations', async ({ operations }) => {
    expect(await service({ ...grants, operations }).commit(input)).toEqual({ status: 'refused' });
    expect(requests.filter(row => row.method === 'POST')).toHaveLength(0);
  });
  it('requires the Import Function too', async () => { expect(await service({ ...grants, functions: [] }).commit(input)).toEqual({ status: 'refused' }); expect(requests).toHaveLength(0); });
  it.each(['invalid-later-page', 'expired', 'committed', 'digest', 'version'])('blocks %s without a POST', async problem => {
    const page = problem === 'invalid-later-page' ? previewPage(500, { page: 1, pageSize: 25 }, 450) : previewPage();
    if (problem === 'expired') page.expiresAt = stamp;
    if (problem === 'committed') page.status = 'COMMITTED';
    if (problem === 'digest') page.digest = 'c'.repeat(64);
    if (problem === 'version') page.updatedAt = '2026-12-11T02:00:00.000Z';
    respond = () => Response.json({ data: page });
    expect(await service(grants).commit(input)).toEqual({ status: problem === 'expired' ? 'preview-expired' : 'stale' });
    expect(requests.every(row => row.method === 'GET')).toBe(true);
  });
  it.each([403, 404])('keeps foreign/denied read %s private and never writes', async status => {
    respond = () => Response.json({ error: { message: 'private source' } }, { status });
    expect((await service(grants).commit(input)).status).toBe(status === 403 ? 'refused' : 'not-found');
    expect(requests.every(row => row.method === 'GET')).toBe(true);
  });
  it('requires family evidence and derives group-inclusive creates across all pages', async () => {
    respond = () => {
      const request = requests.at(-1)!;
      if (request.method === 'POST') return Response.json({ data: { ...outcome, kind: 'FAMILIES', created: 103, documentIds: Array.from({ length: 103 }, (_, n) => n.toString(36).padStart(24, '0')) } });
      const url = new URL(request.url), page = previewPage(101, { page: Number(url.searchParams.get('page')), pageSize: Number(url.searchParams.get('pageSize')) as 25 | 100 });
      page.kind = 'FAMILIES'; page.rows.forEach(row => { row.values.familyKey = row.rowNumber <= 100 ? 'first' : 'second'; });
      return Response.json({ data: page });
    };
    expect(await service(grants).commit(input)).toEqual({ status: 'invalid' });
    expect(requests.every(row => row.method === 'GET')).toBe(true); requests = [];
    const result = await service(grants).commit({ ...input, consentEvidence: true });
    expect(result.status).toBe('created');
    if (result.status === 'created') expect(result.data.created).toBe(103);
    expect(requests.some(row => row.url.endsWith('page=2&pageSize=100'))).toBe(true);
    expect(await requests.at(-1)!.json()).toEqual({ data: { expectedUpdatedAt: stamp, requestId, digest: input.digest } });
  });
  it.each(['count', 'kind', 'preview', 'duplicate', 'event', 'extra'])('never reports malformed %s as created', async problem => {
    const data = { ...outcome, ...(problem === 'count' ? { created: 2 } : problem === 'kind' ? { kind: 'CLASSES' } : problem === 'preview' ? { previewId: 'z'.repeat(24) } : problem === 'duplicate' ? { created: 2, documentIds: ['c'.repeat(24), 'c'.repeat(24)] } : problem === 'event' ? { eventId: '../bad' } : { secret: 'private' }) };
    respond = () => Response.json({ data: requests.at(-1)!.method === 'POST' ? data : previewPage() });
    expect(await service(grants).commit(input)).toMatchObject({ status: 'uncertain', reason: 'malformed' });
  });
  it('does not accept an internally consistent but unexpected created count', async () => {
    respond = () => Response.json({ data: requests.at(-1)!.method === 'POST' ? { ...outcome, created: 2, documentIds: ['c'.repeat(24), 'd'.repeat(24)] } : previewPage() });
    expect(await service(grants).commit(input)).toMatchObject({ status: 'uncertain', reason: 'malformed' });
  });
  it('maps the self-Tutor refusal without server details', async () => {
    respond = () => requests.at(-1)!.method === 'POST' ? Response.json({ error: { details: { code: 'SELF_ADMINISTRATION_REFUSED' }, message: 'private' } }, { status: 409 }) : Response.json({ data: previewPage() });
    expect(await service(grants).commit(input)).toEqual({ status: 'self-refused' });
  });
  it('returns only granted result destinations', async () => {
    const allowed = { ...grants, functions: [...grants.functions, { name: 'Enrolments', menuPath: 'Admin:Enrolments' }, { name: 'Classes', menuPath: 'Admin:Classes' }], operations: [...grants.operations, 'GET:/api/v1/lms/admin/enrolments', 'GET:/api/v1/lms/admin/classes'] };
    expect(await service(allowed).commit(input)).toMatchObject({ status: 'created', canEnrolments: true, canClasses: true });
  });
});

describe('unknown commit recovery reaches atomic server replay', () => {
  const cap = 'POST:/api/v1/lms/admin/imports/{previewId}/commit';
  const grants = { ...access, operations: [cap, 'GET:/api/v1/lms/admin/imports/{previewId}'] };
  const input = { previewId: id, expectedUpdatedAt: stamp, digest: 'b'.repeat(64), requestId, confirmed: true, consentEvidence: false };
  const review = { kind: 'STUDENTS', creates: 1 };
  const outcome = { previewId: id, kind: 'STUDENTS', created: 1, documentIds: ['c'.repeat(24)], eventId: 'e'.repeat(24) };
  it.each(['before', 'after', 'malformed'])('resends the identical wire request after loss %s commit, even when GET hides it', async loss => {
    let posts = 0, committed = false, writes = 0;
    respond = () => {
      const request = requests.at(-1)!;
      if (request.method === 'GET') return committed ? Response.json({}, { status: 404 }) : Response.json({ data: previewPage() });
      posts++;
      if (posts === 1 && loss === 'before') throw Error('connection');
      if (!committed) { writes++; committed = true; }
      if (posts === 1 && loss === 'after') throw Error('connection');
      return Response.json({ data: posts === 1 && loss === 'malformed' ? {} : outcome });
    };
    expect(await service(grants).commit(input)).toMatchObject({ status: 'uncertain' });
    const first = requests.find(row => row.method === 'POST')!;
    const count = requests.length;
    expect(await service(grants).commit(input, review)).toMatchObject({ status: 'created', data: outcome });
    expect(requests.slice(count).map(row => row.method)).toEqual(['POST']);
    expect(await requests.at(-1)!.text()).toBe(await first.text());
    expect(writes).toBe(1);
  });
  it.each(['IMPORT_PREVIEW_STALE', 'REQUEST_REPLAY_CONFLICT'] as const)('distinguishes explicit %s without a preview read', async code => {
    respond = () => Response.json({ error: { details: { code } } }, { status: 409 });
    expect(await service(grants).commit(input, review)).toEqual({ status: code === 'IMPORT_PREVIEW_STALE' ? 'stale' : 'conflict' });
    expect(requests.map(row => row.method)).toEqual(['POST']);
  });
  it('sends a changed-body retry to the server conflict guard instead of hiding it behind GET', async () => {
    respond = () => Response.json({ error: { details: { code: 'REQUEST_REPLAY_CONFLICT' } } }, { status: 409 });
    expect(await service(grants).commit({ ...input, digest: 'c'.repeat(64) }, review)).toEqual({ status: 'conflict' });
    expect(await requests[0].json()).toEqual({ data: { requestId, expectedUpdatedAt: stamp, digest: 'c'.repeat(64) } });
  });
  it('rechecks revoked grants before replay and never trusts recovery metadata for admission', async () => {
    expect(await service({ ...grants, operations: [] }).commit(input, review)).toEqual({ status: 'refused' });
    expect(requests).toHaveLength(0);
    expect(await service(grants).commit(input, { ...review, creates: 0 })).toEqual({ status: 'invalid' });
    expect(requests).toHaveLength(0);
  });
  it.each([404, 403, 401, 500])('preserves safe replay refusal %s', async status => {
    respond = () => Response.json({}, { status });
    expect((await service(grants).commit(input, review)).status).toBe(({ 404: 'not-found', 403: 'refused', 401: 'expired', 500: 'uncertain' } as Record<number, string>)[status]);
  });
  it('validates replay summary counts against the retained confirmation', async () => {
    respond = () => Response.json({ data: outcome });
    expect(await service(grants).commit(input, { ...review, creates: 2 })).toEqual({ status: 'uncertain', reason: 'malformed' });
  });
});
