import '@testing-library/jest-dom/vitest';

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

/*
 * The toolbar's `More risk actions` (18-UI-SPEC §2.2, §11; D-06). WR-10 (WCAG 2.4.3): a sheet it opens from a menu item
 * returns focus to the pill when it closes, never to the page body. WR-16 (R10): phones offer no assessment-wide AI acts,
 * so the loaded menu's pill is hidden below 768px, as its placeholder is.
 */
vi.mock('next/dynamic', async () => {
  const appDynamic = await import('next/dist/shared/lib/app-dynamic') as unknown as { default: { default?: unknown } | unknown };
  const loadable = appDynamic.default as { default?: unknown };
  return { default: loadable.default ?? loadable };
});
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), replace: vi.fn(), push: vi.fn() }) }));
vi.mock('@/features/responses/participants-section', () => ({
  useRiskOwnerNomination: () => ({ apply: vi.fn(async () => {}) }),
  useExecutiveApproverNaming: () => ({ apply: vi.fn(async () => {}) }),
}));
vi.mock('@/features/risk-curation/ai-proposals-section-client', () => ({ ProposalsStartForm: () => <form aria-label="Suggest form" /> }));

import { RiskTableActionsMenu } from './risk-table-actions-menu';
import type { RiskSheetContext } from './risk-detail-sheet';

const context = {
  assessment: {
    documentId: 'assessment-1',
    assessmentStatus: 'draft',
    assessmentDate: null,
    approvalDate: null,
    approvedBy: null,
    assessmentRequest: { documentId: 'request-1' },
    risks: [],
    ownerLabels: [],
    participants: [],
    responseRounds: { current: null, latest: null },
    releaseForResponse: { assignedAnalyst: null },
    review: { reviewedBy: null, peerApproval: { approver: null } },
  },
  ownerKey: 'owner-a',
  searchOwners: vi.fn(),
  aiActions: { suggest: true, reassess: false },
} as unknown as RiskSheetContext;

describe('More risk actions (§2.2; WR-10, WR-16)', () => {
  it('returns focus to More risk actions when the Suggest more risks sheet closes (WR-10)', async () => {
    const user = userEvent.setup();
    render(<RiskTableActionsMenu context={context} defaultOpen />);
    await user.click(await screen.findByRole('menuitem', { name: 'Suggest more risks' }));
    const sheet = await screen.findByRole('dialog', { name: 'Suggest more risks' });
    await user.click(within(sheet).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('button', { name: 'More risk actions' }), 'the sheet left focus on the page body').toHaveFocus();
  });

  it('hides its loaded pill below 768px, as phones offer no assessment-wide AI acts (WR-16; R10)', () => {
    render(<RiskTableActionsMenu context={context} />);
    expect(screen.getByRole('button', { name: 'More risk actions' })).toHaveClass('max-md:hidden');
  });
});
