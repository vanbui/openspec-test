// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { createExportService } from './service';
import { exportMimes, type ExportKind } from './schema';
import { FILE_BYTE_CAP } from '@/features/media/private-file-service';

const input = { requestId: '00000000-0000-4000-8000-000000000001', classId: 'a'.repeat(24), format: 'CSV' as const };
const access = { displayName: 'Admin', functions: [{ name: 'Export', menuPath: 'Admin:Data:Export' }],
  operations: ['roster', 'gradebook', 'results'].map(kind => `POST:/api/v1/lms/admin/exports/${kind}`) };
function headers(kind: ExportKind = 'roster', format: 'CSV' | 'XLSX' = 'CSV') {
  return { 'Content-Type': exportMimes[format], 'Cache-Control': 'private, no-store',
    'Content-Disposition': `attachment; filename="lms-${kind}-${input.requestId}.${format.toLowerCase()}"` };
}
function setup(respond: (request: Request) => Response | Promise<Response> = () => new Response(new Uint8Array([1, 2, 3]), { headers: headers() }), grants = access) {
  const fetch = vi.fn(async (request: Request) => respond(request)), credentials = vi.fn(async () => ({ authorization: 'Bearer request-person' }));
  return { fetch, credentials, service: createExportService({ baseUrl: 'https://strapi.test/proxy/api', getCredentials: credentials, fetch },
    async () => ({ status: 'available', access: grants })) };
}
describe('typed administrative export service', () => {
  it.each(['roster', 'gradebook', 'results'] as const)('sends the exact typed %s POST and returns only safe metadata and bytes', async kind => {
    const { service, fetch } = setup(() => new Response(new Uint8Array([1, 2, 3]), { headers: { ...headers(kind), 'Content-Length': '3', 'X-Private': 'private' } }));
    const data = { ...input, academicPeriodId: 'b'.repeat(24) };
    const result = await service.download(kind, data);
    const request = fetch.mock.calls[0]![0];
    expect(request.url).toBe(`https://strapi.test/proxy/api/v1/lms/admin/exports/${kind}`);
    expect(request.method).toBe('POST'); expect(await request.json()).toEqual({ data });
    expect(request.cache).toBe('no-store');
    expect(request.headers.get('cache-control')).toBe('private, no-store');
    expect(request.headers.get('authorization')).toBe('Bearer request-person');
    expect(result.status).toBe('available');
    if (result.status !== 'available') throw new Error('Missing transport');
    expect(Object.keys(result).sort()).toEqual(['bytes', 'metadata', 'status']);
    expect(result.metadata).toEqual({ filename: `lms-${kind}-${input.requestId}.csv`, mime: exportMimes.CSV, contentLength: 3 });
    expect(result.bytes).toEqual(new Uint8Array([1, 2, 3]));
  });

  it('accepts XLSX without inventing a length', async () => {
    const { service } = setup(() => new Response(new Uint8Array([80, 75]), { headers: headers('roster', 'XLSX') }));
    const result = await service.download('roster', { ...input, format: 'XLSX' });
    expect(result.status).toBe('available');
    if (result.status === 'available') { expect(result.metadata.mime).toBe(exportMimes.XLSX); }
  });

  it('matches the backend lowercase filename while preserving the request identity in the body', async () => {
    const requestId = 'ABCDEFAB-0000-4000-8000-000000000001';
    const filename = `lms-roster-${requestId.toLowerCase()}.csv`;
    const { service, fetch } = setup(() => new Response('bytes', { headers: { ...headers(), 'Content-Disposition': `attachment; filename="${filename}"` } }));
    const result = await service.download('roster', { ...input, requestId });
    expect(result.status).toBe('available');
    expect(await fetch.mock.calls[0]![0].json()).toEqual({ data: { ...input, requestId } });
    if (result.status === 'available') { expect(result.metadata.filename).toBe(filename); }
  });

  it.each<Record<string, string>>([
    { 'Content-Type': 'application/json' }, { 'Content-Type': 'text/csv' },
    { 'Content-Type': exportMimes.XLSX }, { 'Content-Disposition': 'attachment; filename="../../private.csv"' },
    { 'Content-Disposition': `attachment; filename="lms-results-${input.requestId}.csv"` },
    { 'Content-Disposition': `attachment; filename="lms-roster-${input.requestId}.csv"; x-secret=private` },
    { 'Content-Disposition': 'attachment; filename="bad%0d%0aX-Private.csv"' },
    { 'Cache-Control': 'private' }, { 'Cache-Control': 'no-store' }, { 'Cache-Control': 'private, no-store, public' },
    { 'Content-Length': '0' }, { 'Content-Length': '-1' }, { 'Content-Length': '1.5' }, { 'Content-Length': '1e3' },
    { 'Content-Length': '9007199254740992' }, { 'Content-Length': '1, 1' },
  ])('rejects malformed metadata before exposing bytes (%#)', async changed => {
    const cancel = vi.fn();
    const { service } = setup(() => new Response(new ReadableStream({ cancel }), { headers: { ...headers(), ...changed } }));
    expect(await service.download('roster', input)).toEqual({ status: 'unavailable', reason: 'malformed' });
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('rejects missing headers and a null body', async () => {
    for (const response of [new Response(null, { headers: headers() }), new Response('bytes')]) {
      expect(await setup(() => response).service.download('roster', input)).toEqual({ status: 'unavailable', reason: 'malformed' });
    }
  });
  it('refuses raw header injection and unsafe request names without exposing details', async () => {
    const { service } = setup(() => new Response('bytes', { headers: { ...headers(), 'Content-Disposition': 'attachment; filename="ok.csv"\r\nX-Private: secret' } }));
    expect(await service.download('roster', input)).toEqual({ status: 'unavailable', reason: 'network' });
    expect(await service.download('roster', { ...input, requestId: 'id\r\nsecret' })).toEqual({ status: 'invalid' });
  });
  it.each([201, 202, 206])('requires 200 even for a binary %s response', async status => {
    const cancel = vi.fn();
    const { service } = setup(() => new Response(new ReadableStream({ cancel }), { status, headers: headers() }));
    expect((await service.download('roster', input)).status).toBe('unavailable'); expect(cancel).toHaveBeenCalledOnce();
  });
  it.each([
    [400, 'INVALID_INPUT', 'unavailable'], [401, 'AUTH_REQUIRED', 'expired'], [403, 'DENIED', 'refused'],
    [404, 'NOT_FOUND', 'not-found'], [409, 'REQUEST_REPLAY_CONFLICT', 'conflict'],
    [413, 'EXPORT_TOO_LARGE', 'too-large'], [429, 'RATE_LIMITED', 'rate-limited'], [503, 'AUDIT_FAILED', 'unavailable'],
  ])('maps typed JSON errors safely (%s)', async (status, code, expected) => {
    const { service } = setup(() => Response.json({ error: { status, name: 'Error', message: 'private details', details: { code, token: 'private' } } }, { status: Number(status) }));
    const result = await service.download('roster', input);
    expect(result.status).toBe(expected); expect(JSON.stringify(result)).not.toMatch(/private|token|stream|headers/);
  });
  it('validates closed inputs and exact capability before credentials or transport', async () => {
    const { service, fetch, credentials } = setup();
    for (const raw of [{ ...input, extra: true }, { ...input, classId: 'bad' }, { ...input, format: 'PDF' }]) {
      expect(await service.download('roster', raw)).toEqual({ status: 'invalid' });
    }
    expect(await service.download('../results', input)).toEqual({ status: 'invalid' });
    expect(fetch).not.toHaveBeenCalled(); expect(credentials).not.toHaveBeenCalled();
    for (const grants of [{ ...access, operations: [] }, { ...access, functions: [] }]) {
      const denied = setup(undefined, grants);
      expect(await denied.service.download('roster', input)).toEqual({ status: 'refused' });
      expect(denied.fetch).not.toHaveBeenCalled();
    }
  });
  it.each(['empty', 'short', 'long', 'error', 'cap', 'declared-cap'])('returns a non-file outcome for %s bodies', async mode => {
    const cancel = vi.fn(); let index = 0;
    const { service } = setup(() => new Response(new ReadableStream<Uint8Array>({
      pull(c) {
        if (index++ === 0) {
          if (mode === 'empty') c.close();
          else c.enqueue(new Uint8Array(mode === 'cap' ? FILE_BYTE_CAP : mode === 'long' ? 3 : 1));
        } else if (mode === 'error') c.error(new Error('private details'));
        else if (mode === 'cap') c.enqueue(new Uint8Array([2]));
        else c.close();
      }, cancel,
    }, { highWaterMark: 0 }), { headers: { ...headers(), ...(['short', 'long'].includes(mode) ? { 'Content-Length': '2' } : mode === 'declared-cap' ? { 'Content-Length': String(FILE_BYTE_CAP + 1) } : {}) } }));
    const result = await service.download('roster', input);
    expect(result.status).toBe('unavailable'); expect(result).not.toHaveProperty('bytes');
    if (['long', 'cap', 'declared-cap'].includes(mode)) expect(cancel).toHaveBeenCalledOnce();
  });
  it('waits for multiple chunks and EOF before returning bounded bytes', async () => {
    let release = () => {}; const gate = new Promise<void>(resolve => { release = resolve; }); let index = 0;
    const { service } = setup(() => new Response(new ReadableStream<Uint8Array>({
      async pull(c) {
        if (index++ === 0) c.enqueue(new Uint8Array([1]));
        else if (index === 2) { await gate; c.enqueue(new Uint8Array([2])); }
        else if (index === 3) c.enqueue(new Uint8Array([3]));
        else c.close();
      },
    }, { highWaterMark: 0 }), { headers: { ...headers(), 'Content-Length': '3' } }));
    let settled = false;
    const pending = service.download('roster', input).then(result => { settled = true; return result; });
    await vi.waitFor(() => expect(index).toBe(2)); expect(settled).toBe(false);
    release(); expect(await pending).toMatchObject({ status: 'available', bytes: new Uint8Array([1, 2, 3]) });
  });
  it('accepts exactly the byte cap', async () => {
    const result = await setup(() => new Response(new Uint8Array(FILE_BYTE_CAP), { headers: { ...headers(), 'Content-Length': String(FILE_BYTE_CAP) } })).service.download('roster', input);
    expect(result.status).toBe('available');
    if (result.status === 'available') expect(result.bytes.byteLength).toBe(FILE_BYTE_CAP);
  });
  it('aborts before fetch, during fetch and after receiving the first chunk', async () => {
    const before = new AbortController(); before.abort(); const initial = setup();
    expect(await initial.service.download('roster', input, before.signal)).toEqual({ status: 'cancelled' });
    expect(initial.fetch).not.toHaveBeenCalled();
    const during = new AbortController();
    const pending = setup(request => new Promise<Response>((_resolve, reject) => {
      request.signal.addEventListener('abort', () => reject(new Error('private abort')), { once: true }); during.abort();
    }));
    expect(await pending.service.download('roster', input, during.signal)).toEqual({ status: 'cancelled' });
    const after = new AbortController(), cancel = vi.fn(); let index = 0;
    const active = setup(() => new Response(new ReadableStream<Uint8Array>({
      pull(c) { if (index++ === 0) c.enqueue(new Uint8Array([1])); }, cancel,
    }, { highWaterMark: 0 }), { headers: headers() }));
    const result = active.service.download('roster', input, after.signal);
    await vi.waitFor(() => expect(index).toBe(2)); after.abort();
    expect(await result).toEqual({ status: 'cancelled' });
    expect(cancel).toHaveBeenCalledOnce(); expect(active.fetch.mock.calls[0]![0].signal.aborted).toBe(true);
  });
});
