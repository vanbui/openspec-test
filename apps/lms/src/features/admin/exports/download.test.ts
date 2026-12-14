// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
const list = vi.hoisted(() => vi.fn());
vi.mock('../classes/service', () => ({ createClassService: () => ({ list }) }));
import { exportOptions } from './service';
import { receiveExport } from './download';
import { exportMimes, type ExportRequest } from './schema';
const request: ExportRequest = { kind: 'roster', input: { requestId: '11111111-1111-4111-8111-111111111111', classId: 'a'.repeat(24), format: 'CSV' } };
const metadata = { filename: `lms-roster-${request.input.requestId}.csv`, mime: exportMimes.CSV, contentLength: 3 };
describe('checked browser byte receipt', () => {
  it('builds a Blob from complete length-checked action bytes', async () => {
    const blob = await receiveExport({ status: 'available', metadata, bytes: new Uint8Array([1, 2, 3]) }, request);
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
  });
  it.each(['empty', 'short', 'long', 'abort', 'mime', 'filename', 'null', 'non-byte'])('discards %s output without a file', async mode => {
    const abort = new AbortController(); if (mode === 'abort') abort.abort();
    const bytes = mode === 'null' ? null : mode === 'non-byte' ? [1, 2, 3] : new Uint8Array(mode === 'empty' ? [] : mode === 'short' ? [1] : mode === 'long' ? [1, 2, 3, 4] : [1, 2, 3]);
    await expect(receiveExport({ status: 'available', metadata: { ...metadata, ...(mode === 'mime' ? { mime: exportMimes.XLSX } : {}), ...(mode === 'filename' ? { filename: '../unsafe.csv' } : {}) }, bytes: bytes as Uint8Array<ArrayBuffer> }, request, abort.signal)).rejects.toBeDefined();
  });
  it('accepts complete bytes without an optional declared length', async () => {
    const blob = await receiveExport({ status: 'available', metadata: { filename: metadata.filename, mime: metadata.mime }, bytes: new Uint8Array([1]) }, request);
    expect(blob.size).toBe(1);
  });
});

describe('operational export options', () => {
  it('keeps later-page classes and the requested class context', async () => {
    const first = { documentId: 'a'.repeat(24) }, second = { documentId: 'b'.repeat(24) };
    list.mockReset().mockResolvedValueOnce({ status: 'available', data: { data: [first], pagination: { hasMore: true } } }).mockResolvedValueOnce({ status: 'available', data: { data: [second], pagination: { hasMore: false } } });
    expect(await exportOptions({ baseUrl: 'https://example.test/api' }, second.documentId)).toEqual({ status: 'available', data: [first, second] });
    expect(list.mock.calls).toEqual([[{ page: 1, pageSize: 100 }], [{ page: 2, pageSize: 100 }]]);
  });
  it.each(['refused', 'not-found', 'expired', 'unavailable'])('preserves %s reference refusal', async status => {
    list.mockReset().mockResolvedValue({ status }); expect(await exportOptions({ baseUrl: 'https://example.test/api' })).toEqual({ status });
  });
  it('refuses a missing class and does not select a different class', async () => {
    list.mockReset().mockResolvedValue({ status: 'available', data: { data: [], pagination: { hasMore: false } } });
    expect(await exportOptions({ baseUrl: 'https://example.test/api' }, 'z'.repeat(24))).toEqual({ status: 'not-found' });
    expect(await exportOptions({ baseUrl: 'https://example.test/api' })).toEqual({ status: 'available', data: [] });
  });
  it('refuses duplicate and stalled option pages', async () => {
    list.mockReset().mockResolvedValue({ status: 'available', data: { data: [{ documentId: 'a' }, { documentId: 'a' }], pagination: { hasMore: false } } });
    expect((await exportOptions({ baseUrl: 'https://example.test/api' })).status).toBe('unavailable');
    list.mockResolvedValue({ status: 'available', data: { data: [], pagination: { hasMore: true } } });
    expect((await exportOptions({ baseUrl: 'https://example.test/api' })).status).toBe('unavailable');
  });
  it('accepts a nonempty header-only file as a valid zero-row export', async () => {
    const bytes = new TextEncoder().encode('\ufeffstudentId,studentName\r\n');
    const blob = await receiveExport({ status: 'available', metadata: { ...metadata, contentLength: bytes.length }, bytes }, request);
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(bytes);
  });
});
