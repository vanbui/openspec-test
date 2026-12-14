// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
const download = vi.hoisted(() => vi.fn());
vi.mock('./service', () => ({ createExportService: () => ({ download }) }));
import { exportMimes } from './schema';
import { prepareExport } from './actions';
const input = { requestId: '11111111-1111-4111-8111-111111111111', classId: 'a'.repeat(24), format: 'CSV' };
beforeEach(() => { download.mockReset(); download.mockResolvedValue({ status: 'refused' }); });
describe('explicit validated export action', () => {
  it('returns complete bytes and safe metadata without a browser-visible stream', async () => {
    const result = { status: 'available', metadata: { filename: `lms-roster-${input.requestId}.csv`, mime: exportMimes.CSV, contentLength: 3 }, bytes: new Uint8Array([1, 2, 3]) };
    download.mockResolvedValue(result);
    expect(await prepareExport({ kind: 'roster', input })).toEqual(result);
  });
  it('preserves a non-file outcome after upstream receipt fails', async () => {
    download.mockResolvedValue({ status: 'unavailable', reason: 'network' });
    expect(await prepareExport({ kind: 'roster', input })).toEqual({ status: 'unavailable', reason: 'network' });
  });
  for (const kind of ['roster', 'gradebook', 'results']) for (const format of ['CSV', 'XLSX']) it(`${kind} ${format} forwards only the exact validated body`, async () => {
    const data = { ...input, format, ...(kind === 'results' ? { academicPeriodId: 'b'.repeat(24) } : {}) };
    expect(await prepareExport({ kind, input: data })).toEqual({ status: 'refused' });
    expect(download).toHaveBeenCalledExactlyOnceWith(kind, data);
  });
  it.each([{}, { kind: 'results', input }, { kind: 'roster', input: { ...input, classId: '' } }, { kind: 'roster', input: { ...input, grant: true } }, { kind: 'roster', input, extra: true }])('rejects missing references and extra keys before service', async raw => {
    expect(await prepareExport(raw)).toEqual({ status: 'invalid' }); expect(download).not.toHaveBeenCalled();
  });
});
