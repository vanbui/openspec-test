import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  uploadEvidence: vi.fn(),
  setEvidenceRemoval: vi.fn(),
  downloadEvidence: vi.fn(),
  revalidateTreatmentSurfaces: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('./evidence-service', () => mocks);
vi.mock('./treatment-revalidation', () => ({ revalidateTreatmentSurfaces: mocks.revalidateTreatmentSurfaces }));

import { uploadEvidenceAction } from './evidence-actions';

/*
 * 20-review WT-11 (20-UI-SPEC §3.4; 20-17's recorded decision "files through 14's composer files"): a file added with a
 * progress note names the note (the specification's TreatmentEvidenceUploadRequest `noteId`), so the evidence list links
 * the file to it; a file added directly names none.
 */
const stored = { id: 'ev-1' };
const form = (fields: Record<string, string | File>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};

afterEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
});

describe('uploadEvidenceAction', () => {
  it('sends the note a file is added with, and none for a file added directly (WT-11)', async () => {
    mocks.uploadEvidence.mockResolvedValue({ data: stored, error: null });
    const file = new File(['x'], 'proof.txt', { type: 'text/plain' });
    await expect(uploadEvidenceAction(form({ riskId: 'risk-1', file, noteId: 'note-7' }))).resolves.toEqual({ ok: true, data: stored });
    expect(mocks.uploadEvidence).toHaveBeenLastCalledWith('risk-1', expect.any(File), 'note-7');
    await uploadEvidenceAction(form({ riskId: 'risk-1', file }));
    expect(mocks.uploadEvidence).toHaveBeenLastCalledWith('risk-1', expect.any(File));
    expect(mocks.revalidateTreatmentSurfaces).toHaveBeenCalledTimes(2);
  });

  it('refuses a note id that is not one, sending nothing', async () => {
    const result = await uploadEvidenceAction(form({ riskId: 'risk-1', file: new File(['x'], 'proof.txt'), noteId: '   ' }));
    expect(result.ok).toBe(false);
    expect(mocks.uploadEvidence).not.toHaveBeenCalled();
  });
});
