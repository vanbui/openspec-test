import { beforeEach, expect, it, vi } from 'vitest';
const upload = vi.fn(), commit = vi.fn(), create = vi.fn();
vi.mock('./service', () => ({ createImportService: (...args: unknown[]) => { create(...args); return { upload, commit }; } }));
import { uploadImport, commitImport } from './actions';
beforeEach(() => vi.clearAllMocks());
it.each(['created', 'invalid', 'uncertain', 'conflict', 'refused', 'expired', 'rate-limited'])('delegates the unchanged FormData and preserves %s', async status => {
  const input = new FormData(); input.set('kind', 'STUDENTS'); input.set('requestId', 'reviewed');
  const result = { status, ...(status === 'created' ? { previewId: 'a'.repeat(24) } : {}) }; upload.mockResolvedValue(result);
  expect(await uploadImport(input)).toEqual(result); expect(upload).toHaveBeenCalledExactlyOnceWith(input);
  expect(create).toHaveBeenCalledWith({ baseUrl: process.env.LMS_API_BASE_URL });
});

it('delegates the validated commit through the service without adding fields', async () => {
  const input = { previewId: 'a'.repeat(24), digest: 'b'.repeat(64), confirmed: true };
  commit.mockResolvedValue({ status: 'blocked' });
  expect(await commitImport(input)).toEqual({ status: 'blocked' });
  expect(commit).toHaveBeenCalledExactlyOnceWith(input, undefined);
});

it('forwards retry identity and retained review unchanged to the replay service', async () => {
  const input = { requestId: 'same', digest: 'same', expectedUpdatedAt: 'same' }, review = { kind: 'STUDENTS', creates: 1 };
  commit.mockResolvedValue({ status: 'uncertain' });
  expect(await commitImport(input, review)).toEqual({ status: 'uncertain' });
  expect(commit).toHaveBeenCalledExactlyOnceWith(input, review);
});
