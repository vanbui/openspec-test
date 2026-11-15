// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('@/features/access/access-service', () => ({ getShellAccess: vi.fn() }));
vi.mock('@/lib/auth/session-adapter', () => ({ readPrivateToken: vi.fn() }));
import { getShellAccess } from '@/features/access/access-service';
import { readPrivateToken } from '@/lib/auth/session-adapter';
import { previewCapability } from '@/features/access/route-registry';
import { createPrivateFileService, privateFileIdentity, FILE_BYTE_CAP } from './private-file-service';
const id = 'f'.repeat(24), scope = 'c'.repeat(64);
const identity = async () => ({ scope, operations: ['GET:/api/v1/lms/files/{fileId}'] });
const input = { fileId: id, scope };
const options = (fetch: (request: Request) => Promise<Response>) => ({ baseUrl: 'https://strapi.test/api', getCredentials: async () => ({ authorization: 'Bearer current' }), fetch });
describe('default private file admission', () => {
  const shell = (enrolled: boolean, functions: { name: string; menuPath: string }[], operations: string[]) => ({
    status: 'available' as const, session: { displayName: 'Tutor' }, navigation: [],
    membership: { status: 'available' as const, hasStudentEnrolment: enrolled },
    access: { displayName: 'Current person', functions, operations },
  });
  const fileOperation = 'GET:/api/v1/lms/files/{fileId}';
  it('admits a non-enrolled Tutor with both preview capability and the separate file grant', async () => {
    vi.mocked(readPrivateToken).mockResolvedValue({ sub: 'current-tutor', jti: 'current-session' });
    vi.mocked(getShellAccess).mockResolvedValue(shell(false, [{ name: 'Preview', menuPath: previewCapability.menuPath }], [previewCapability.operation, fileOperation]));
    const actor = await privateFileIdentity();
    expect(actor?.scope).toMatch(/^[a-f0-9]{64}$/);
    const fetch = vi.fn(async (_request: Request) => new Response('bytes', { headers: { 'Content-Type': 'image/png' } }));
    expect((await createPrivateFileService(options(fetch))({ fileId: id, scope: actor?.scope })).status).toBe('available');
    expect(fetch.mock.calls[0][0].headers.get('authorization')).toBe('Bearer current');
  });
  it('preserves Student admission and refuses incomplete Tutor capabilities or missing file grant', async () => {
    vi.mocked(readPrivateToken).mockResolvedValue({ sub: 'current-person', jti: 'current-session' });
    vi.mocked(getShellAccess).mockResolvedValue(shell(true, [], [fileOperation]));
    expect(await privateFileIdentity()).toMatchObject({ operations: [fileOperation] });
    for (const [functions, operations] of [
      [[], [previewCapability.operation, fileOperation]],
      [[{ name: 'Preview', menuPath: previewCapability.menuPath }], [fileOperation]],
      [[], [fileOperation]],
    ] as const) {
      vi.mocked(getShellAccess).mockResolvedValue(shell(false, [...functions], [...operations]));
      expect(await privateFileIdentity()).toBeUndefined();
    }
    vi.mocked(getShellAccess).mockResolvedValue(shell(false, [{ name: 'Preview', menuPath: previewCapability.menuPath }], [previewCapability.operation]));
    const actor = await privateFileIdentity();
    const fetch = vi.fn();
    expect(await createPrivateFileService(options(fetch))({ fileId: id, scope: actor?.scope })).toEqual({ status: 'refused' });
    expect(fetch).not.toHaveBeenCalled();
  });
});
describe('bounded private bytes', () => {
  it('discards bytes when scope or file permission changes during the read', async () => {
    for (const current of [undefined, { scope: 'd'.repeat(64), operations: ['GET:/api/v1/lms/files/{fileId}'] }, { scope, operations: [] }]) {
      const actor = vi.fn().mockResolvedValueOnce(await identity()).mockResolvedValueOnce(current);
      const result = await createPrivateFileService(options(async () => new Response('bytes', { headers: { 'Content-Type': 'image/png' } })), actor)(input);
      expect(result).toEqual({ status: 'refused' });
    }
  });
  it('hands off exact bytes without a URL or token and never shares a byte cache', async () => {
    const fetch = vi.fn(async (_r: Request) => new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/png' } }));
    const service = createPrivateFileService(options(fetch), identity);
    for (let i = 0; i < 2; i++) expect(await service(input)).toEqual({ status: 'available', data: { bytes: new Uint8Array([1, 2, 3]), mime: 'image/png' } });
    expect(fetch).toHaveBeenCalledTimes(2); expect(fetch.mock.calls[0][0].cache).toBe('no-store'); expect(fetch.mock.calls[0][0].headers.get('authorization')).toBe('Bearer current');
  });
  it('refuses malformed ids, replaced sessions and missing membership or grants before transport', async () => {
    const fetch = vi.fn();
    for (const actor of [undefined, { scope: 'd'.repeat(64), operations: [] }, { scope, operations: [] }]) expect((await createPrivateFileService(options(fetch), async () => actor)(input)).status).toBe('refused');
    expect((await createPrivateFileService(options(fetch), identity)({ ...input, fileId: '../file' })).status).toBe('refused'); expect(fetch).not.toHaveBeenCalled();
  });
  it.each([401, 403, 404, 429, 503, 206])('discards failed status %s', async status => {
    const result = await createPrivateFileService(options(async () => new Response('private', { status, headers: { 'Content-Type': 'image/png' } })), identity)(input);
    expect(result.status).not.toBe('available'); expect(result).not.toHaveProperty('data');
  });
  it.each(['image/svg+xml', 'text/html', 'application/octet-stream', 'image/gif', ''])('refuses unsafe or missing MIME %s', async mime => {
    expect((await createPrivateFileService(options(async () => new Response('bytes', { headers: { 'Content-Type': mime } })), identity)(input)).status).toBe('unavailable');
  });
  it('enforces declared and actual length, zero, and the inclusive byte cap', async () => {
    for (const [size, declared, valid] of [[FILE_BYTE_CAP, FILE_BYTE_CAP, true], [FILE_BYTE_CAP + 1, undefined, false], [1, FILE_BYTE_CAP + 1, false], [1, 3, false], [0, 0, false]] as const) {
      const result = await createPrivateFileService(options(async () => new Response(new Uint8Array(size), { headers: { 'Content-Type': 'image/png', ...(declared === undefined ? {} : { 'Content-Length': String(declared) }) } })), identity)(input);
      expect(result.status === 'available').toBe(valid);
    }
  });
});

it('cancels an overflowing stream before consuming its remaining chunks', async () => {
  const cancel = vi.fn(); let part = 0;
  const stream = new ReadableStream<Uint8Array>({ pull(controller) { part++; controller.enqueue(new Uint8Array(part === 1 ? FILE_BYTE_CAP : 1)); }, cancel });
  const result = await createPrivateFileService(options(async () => new Response(stream, { headers: { 'Content-Type': 'image/png' } })), identity)(input);
  expect(result).toEqual({ status: 'unavailable', reason: 'malformed' }); expect(cancel).toHaveBeenCalled();
});

import { pdfHasText, pdfPage, pdfReadingText, pdfZoom } from './pdf-model';
import { createMaterialService } from './material-service';
describe('PDF-only admission and controls', () => {
  it('requires explicit PDF allowance and never extends the default raster reader', async () => {
    const fetch = async () => new Response(new Uint8Array([37, 80, 68, 70]), { headers: { 'Content-Type': 'application/pdf' } });
    expect((await createPrivateFileService(options(fetch), identity)(input)).status).toBe('unavailable');
    expect(await createPrivateFileService(options(fetch), identity, ['application/pdf'])(input)).toEqual({ status: 'available', data: { bytes: new Uint8Array([37, 80, 68, 70]), mime: 'application/pdf' } });
    const raster = async () => new Response('png', { headers: { 'Content-Type': 'image/png' } });
    expect((await createPrivateFileService(options(raster), identity, ['application/pdf'])(input)).status).toBe('unavailable');
  });
  it.each(['0', '-1', '1.5', '1e1', '2x', '9007199254740992', '4', ''])('rejects invalid page %s', value => expect(pdfPage(value, 3)).toBeUndefined());
  it('accepts first/last pages and bounds 25-point zoom steps', () => {
    expect(pdfPage('1', 3)).toBe(1); expect(pdfPage('3', 3)).toBe(3);
    expect(pdfZoom(100, 1)).toBe(125); expect(pdfZoom(100, -1)).toBe(75);
    expect(pdfZoom(50, -1)).toBe(50); expect(pdfZoom(200, 1)).toBe(200);
  });
  it('treats scans and whitespace-only pages as accessibility failures', () => {
    for (const items of [[], [{ str: ' ' }], [{ type: 'beginMarkedContent' }]]) expect(pdfHasText(items)).toBe(false);
    expect(pdfHasText([{ str: 'Accessible instructions' }])).toBe(true);
  });
  it('follows tagged reading order without dropping untagged content', () => {
    const items = [{ type: 'beginMarkedContentProps', id: 'second' }, { str: 'Second' }, { type: 'endMarkedContent' }, { type: 'beginMarkedContentProps', id: 'first' }, { str: 'First' }, { type: 'endMarkedContent' }, { str: 'Untagged' }];
    expect(pdfReadingText(items, { children: [{ id: 'first' }, { children: [{ id: 'second' }] }] })).toEqual(['First', 'Second', 'Untagged']);
    expect(pdfReadingText(items)).toEqual(['Second', 'First', 'Untagged']);
  });
});
describe('scoped material metadata', () => {
  const materialId = 'm'.repeat(24), classId = 'c'.repeat(24);
  const actor = async () => ({ scope, operations: ['GET:/api/v1/lms/materials', 'GET:/api/v1/lms/materials/{materialId}'] });
  it('projects authorized metadata without private URLs and reauthorizes every load', async () => {
    const fetch = vi.fn(async () => Response.json({ data: { documentId: materialId, title: 'Study', pdf: { documentId: id, downloadUrl: 'https://private.invalid', mime: 'application/pdf' } } }));
    const service = createMaterialService(options(fetch), actor);
    for (let n = 0; n < 2; n++) {
      const result = await service.detail(materialId);
      expect(result.status).toBe('available'); expect(JSON.stringify(result)).not.toContain('private.invalid');
    }
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('refuses invalid ids, missing grants, malformed rows and mismatched identity', async () => {
    const fetch = vi.fn(async () => Response.json({ data: { documentId: id } }));
    expect((await createMaterialService(options(fetch), actor).detail('../bad')).status).toBe('refused');
    expect((await createMaterialService(options(fetch), async () => undefined).detail(materialId)).status).toBe('refused');
    expect(fetch).not.toHaveBeenCalled();
    expect((await createMaterialService(options(fetch), actor).detail(materialId)).status).toBe('unavailable');
  });
  it.each([401, 403, 404, 503])('preserves metadata refusal %s with no stale data', async status => {
    const result = await createMaterialService(options(async () => new Response('secret', { status })), actor).detail(materialId);
    expect(result.status).not.toBe('available'); expect(result).not.toHaveProperty('data');
  });
  it('validates bounded pages and retains server list order', async () => {
    const service = createMaterialService(options(async () => Response.json({ data: [{ documentId: materialId }, { documentId: id }], meta: { pagination: { page: 1, pageSize: 25, total: 2, pageCount: 1 } } })), actor);
    expect(await service.list(classId)).toEqual({ status: 'available', data: { rows: [{ documentId: materialId }, { documentId: id }], page: 1, pageCount: 1 } });
    expect((await service.list(classId, 1.5)).status).toBe('refused');
  });
});

it('preserves every patterned PDF byte at the inclusive 25 MiB boundary', async () => {
  const bytes = Uint8Array.from({ length: FILE_BYTE_CAP }, (_, index) => index % 251);
  const service = createPrivateFileService(options(async () => new Response(bytes, { headers: { 'Content-Type': 'application/pdf', 'Content-Length': String(FILE_BYTE_CAP) } })), identity, ['application/pdf']);
  const result = await service(input);
  expect(result.status).toBe('available');
  if (result.status === 'available') expect(Buffer.compare(Buffer.from(result.data.bytes), Buffer.from(bytes))).toBe(0);
}, 30_000);

import { imageAdmission } from './image-admission';
it('bounds concurrent private image reads and drops cancelled queued loads', async () => {
  const slots = await Promise.all([1, 2, 3].map(() => imageAdmission(new AbortController().signal)));
  const controller = new AbortController();
  const rejected = imageAdmission(controller.signal).catch(error => error.message);
  let admitted = false;
  const queued = imageAdmission(new AbortController().signal).then(release => { admitted = true; return release; });
  await Promise.resolve(); expect(admitted).toBe(false);
  controller.abort(); expect(await rejected).toContain('cancelled');
  slots[0](); const release = await queued; expect(admitted).toBe(true);
  slots[1](); slots[2](); release();
});
