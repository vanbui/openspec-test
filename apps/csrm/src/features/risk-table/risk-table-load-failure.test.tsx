import '@testing-library/jest-dom/vitest';

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { AnalystRiskDetail } from '@/features/assessments/assessment-schema';
import type { RiskSheetContext } from './risk-detail-sheet';
import { RiskTable, type RiskTableProps } from './risk-table';
import { riskTableColumns } from './risk-table-columns';

/*
 * 18-REVIEW WG-08 (§13: "Loaded on demand; a skeleton of the surface after 300ms"; X1): the table's on-demand surfaces
 * while their code is slow or fails. The save module fails to load here (a chunk the network lost), and the detail
 * sheet and the paste preview never finish loading, so their loading states can be seen.
 */
vi.mock('next/dynamic', async () => {
  const appDynamic = await import('next/dist/shared/lib/app-dynamic') as unknown as { default: { default?: unknown } | unknown };
  const loadable = appDynamic.default as { default?: unknown };
  return { default: loadable.default ?? loadable };
});
vi.mock('./risk-table-save', () => {
  throw new Error('Failed to fetch dynamically imported module');
});
/* A surface that never finishes loading: its component suspends for good (the table also prefetches the sheet's module). */
const neverLoaded = vi.hoisted(() => () => {
  throw new Promise(() => {});
});
vi.mock('./risk-detail-sheet', () => ({ RiskDetailSheet: neverLoaded }));
vi.mock('./paste-preview-dialog', () => new Promise(() => {}));
const saveRiskChangesAction = vi.hoisted(() => vi.fn());
vi.mock('./risk-table-actions', () => ({ saveRiskChangesAction }));
const toastError = vi.hoisted(() => vi.fn());
vi.mock('sonner', () => ({ toast: { error: toastError, warning: vi.fn(), success: vi.fn(), dismiss: vi.fn() } }));
vi.mock('@/components/ui/success-toast', () => ({ successToast: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }) }));
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

afterEach(() => {
  toastError.mockReset();
  saveRiskChangesAction.mockReset();
});

function analystRisk(index: number): AnalystRiskDetail {
  return {
    documentId: `risk-${index}`, riskNumber: `RSK-000${index}`, issueStatement: null, riskStatement: `Original statement ${index}`,
    riskCategory: 'Access control', riskSubCategory: null, riskCause: null, potentialImpact: null, riskType: null, riskOwner: null,
    informationSystemImpacted: null, informationAssetImpacted: null, dataClassification: 'Internal', inherentLikelihood: 'Unlikely',
    highestInherentConsequence: 'Major', inherentRating: 'Moderate', inherentRatingRationale: null, residualLikelihood: 'Rare',
    highestResidualConsequence: 'Moderate', residualRating: 'Low', residualRatingRationale: null, controlEffectiveness: null,
    riskVelocity: null, identifiedDate: null, targetDate: '2026-11-30', closureDate: null, isExempted: null, exemptionReviewDate: null,
    escalationDetails: null, comments: null, riskCommunicationDate: null, treatmentAction: 'Treat', treatmentPlan: null,
    treatmentOwner: null, treatmentResolveDate: null, treatmentStatus: 'Not Started', aiProvenance: null, withdrawal: null,
  };
}

function renderTable(props: Partial<RiskTableProps> = {}) {
  return render(
    <RiskTable
      assessment={{ documentId: 'assessment-1', assessmentNumber: 'RA-2026-0042' }}
      columns={riskTableColumns({ actor: 'analyst', released: false })}
      densityUserId="risk-table"
      mode={{ editable: true, reason: null }}
      rows={[analystRisk(1), analystRisk(2), analystRisk(3)]}
      {...props}
    />,
  );
}

const grid = () => screen.getByRole('grid');
const skeleton = () => document.querySelector('[data-slot="risk-table-editor-skeleton"]');
const bar = () => screen.getByRole('region', { name: 'Unsaved changes' });

function cellOf(riskNumber: string, header: string): HTMLElement {
  const headers = within(grid()).getAllByRole('columnheader');
  const index = headers.findIndex((candidate) => candidate.textContent?.includes(header));
  const row = within(grid()).getByRole('rowheader', { name: new RegExp(riskNumber) }).closest('tr')!;
  return Array.from(row.children)[index] as HTMLElement;
}

async function enterGrid(user: ReturnType<typeof userEvent.setup>) {
  const caption = document.getElementById(grid().getAttribute('aria-labelledby')!)!;
  act(() => caption.focus());
  await user.keyboard('{ArrowDown}');
}

describe('a save whose code fails to load (WG-08)', () => {
  it('ends with X1’s retryable line, leaves Saving…, and a second Save sends again', async () => {
    const user = userEvent.setup();
    renderTable();
    await enterGrid(user);
    await user.click(cellOf('RSK-0001', 'Risk statement'));
    await user.keyboard('{Enter}');
    const editor = await screen.findByRole('textbox');
    await user.clear(editor);
    await user.type(editor, 'A sharper statement{Enter}');
    await user.click(within(bar()).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('We couldn’t save your changes. They’re kept. Try again.', expect.objectContaining({ duration: Infinity })));
    expect(toastError.mock.calls[0]![1].action.label).toBe('Try again');
    expect(within(bar()).getByRole('button', { name: 'Save changes' })).toBeInTheDocument();
    expect(within(bar()).getByText('1 unsaved change to 1 risk')).toBeInTheDocument();

    await user.click(within(bar()).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(toastError).toHaveBeenCalledTimes(2));
    expect(saveRiskChangesAction).not.toHaveBeenCalled();
  });
});

describe('surfaces still loading show their skeleton after 300ms (WG-08)', () => {
  it('the detail sheet', async () => {
    const user = userEvent.setup();
    renderTable({ sheet: {} as RiskSheetContext });
    await enterGrid(user);
    await user.keyboard('{Enter}');
    expect(skeleton()).toBeNull();
    await waitFor(() => expect(skeleton()).not.toBeNull(), { timeout: 2_000 });
  });

  it('the paste preview', async () => {
    const user = userEvent.setup();
    const matchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: query.includes('min-width'), media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    try {
      renderTable();
      await enterGrid(user);
      const cell = cellOf('RSK-0001', 'Risk number');
      fireEvent.paste(cell, { clipboardData: { getData: (type: string) => (type === 'text/plain' ? 'One\tTwo' : '') } });
      await waitFor(() => expect(skeleton()).not.toBeNull(), { timeout: 2_000 });
    } finally {
      window.matchMedia = matchMedia;
    }
  });
});
