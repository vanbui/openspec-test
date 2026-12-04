import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createStrapiClient: vi.fn(),
  normalizeTransportError: vi.fn((_error: unknown, status?: number) => ({ data: null, error: { message: 'Safe failure', status: status ?? 503 } })),
}));
vi.mock('server-only', () => ({}));
vi.mock('../../lib/api/transport/server-client', () => mocks);

import { listEvidence, setEvidenceRemoval, uploadEvidence } from './evidence-service';

/*
 * 20-REVIEW WT-23: a session that can't make the Strapi client (an expired or missing session) is a normalized failure,
 * as any transport failure is, so the owner page shows its error state rather than its error boundary.
 */
afterEach(() => {
  mocks.createStrapiClient.mockReset();
  mocks.normalizeTransportError.mockClear();
});

describe('the evidence service when the client can’t be made (WT-23)', () => {
  it('answers each read and act with a normalized failure, never a rejection', async () => {
    mocks.createStrapiClient.mockRejectedValue(new Error('session secret'));
    await expect(listEvidence('risk-1')).resolves.toEqual({ data: null, error: { message: 'Safe failure', status: 503 } });
    await expect(uploadEvidence('risk-1', new File(['x'], 'proof.txt', { type: 'text/plain' }))).resolves.toMatchObject({ data: null });
    await expect(setEvidenceRemoval('risk-1', 'ev-1', true)).resolves.toMatchObject({ data: null });
    expect(mocks.normalizeTransportError).toHaveBeenCalledTimes(3);
  });
});
