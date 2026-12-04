import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ getMyRisk: vi.fn(), refresh: vi.fn(), notFound: vi.fn(() => { throw new Error('NEXT_NOT_FOUND'); }) }));

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ notFound: mocks.notFound, useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock('@/features/treatment/treatment-service', () => ({ getMyRisk: mocks.getMyRisk }));
vi.mock('@/features/treatment/evidence-service', () => ({ listEvidence: vi.fn().mockResolvedValue({ data: null, error: { message: 'x' } }) }));
vi.mock('@/features/treatment/owner-risk-view', () => ({ OwnerRiskView: ({ detail }: { detail: { riskNumber: string } }) => <p>owner view {detail.riskNumber}</p> }));

import OwnerRiskPage, { generateMetadata } from '../../../app/(app)/app/my-risks/[documentId]/page';

/* Phase 20 (20-16; D-21; 20-UI-SPEC §16 and pilot amendment 11): the owner page's refusal states and its title. */
const params = (documentId: string) => ({ params: Promise.resolve({ documentId }) });

afterEach(() => {
  cleanup();
  mocks.getMyRisk.mockReset();
  mocks.notFound.mockClear();
});

describe('the owner risk page', () => {
  it('is the in-shell not-found page for a 404, as Maya gets for another person’s risk', async () => {
    mocks.getMyRisk.mockResolvedValue({ data: null, error: { message: 'Not found', status: 404 } });
    await expect(OwnerRiskPage(params('risk-1'))).rejects.toThrow('NEXT_NOT_FOUND');
    expect(mocks.notFound).toHaveBeenCalledTimes(1);
  });

  it('is the permission state with Y1’s NOT_RISK_PERSON sentence for a 403', async () => {
    mocks.getMyRisk.mockResolvedValue({ data: null, error: { message: 'Forbidden', status: 403, reason: 'NOT_RISK_PERSON' } });
    render(await OwnerRiskPage(params('risk-2')));
    expect(screen.getByRole('heading', { level: 1, name: 'You don’t have access to this risk' })).toBeTruthy();
    expect(screen.getByText('You don’t have a part on this risk, so you can’t track it.')).toBeTruthy();
  });

  it('is the error state for a failed read', async () => {
    mocks.getMyRisk.mockResolvedValue({ data: null, error: { message: 'Down', status: 503 } });
    render(await OwnerRiskPage(params('risk-3')));
    expect(screen.getByRole('heading', { level: 1, name: 'We couldn’t load this risk' })).toBeTruthy();
    // WC-04 (§16): the read's own failure offers Try again, which reads the page again, as error.tsx's does.
    screen.getByRole('button', { name: 'Try again' }).click();
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  it('renders the owner view, titled `{risk number} | IdamBox CSRM`', async () => {
    mocks.getMyRisk.mockResolvedValue({ data: { id: 'risk-4', riskNumber: 'RSK-2026-001', risk: { riskNumber: 'RSK-2026-001', treatmentAction: 'Treat' }, tracking: { applicable: true } }, error: null });
    render(await OwnerRiskPage(params('risk-4')));
    expect(screen.getByText('owner view RSK-2026-001')).toBeTruthy();
    expect(await generateMetadata(params('risk-4'))).toEqual({ title: 'RSK-2026-001 | IdamBox CSRM' });
  });
});
