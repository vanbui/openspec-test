import '@testing-library/jest-dom/vitest';

import { render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { AssessmentRiskListItem } from '@/features/assessments/assessment-schema';
import { riskCardId } from '@/features/risk-curation/risk-curation-domain';
import { ParticipantRiskTable, PARTICIPANT_COLUMN_KEYS } from './participant-risk-table';

/*
 * 18-18 (18-UI-SPEC §8, pilot amendments 5 and 14; D-05, D-07; ruling 16): the participant's read-only grid, which the
 * participant page loads on `Show as table`. It shows exactly the participant projection's columns, `Your risk` after the
 * viewer's own numbers, each risk's contest roll-up after its number, and links each number to the risk's card.
 */

/* The app bundles the App Router's next/dynamic (React.lazy in a Suspense boundary), as the grid's other tests pin. */
vi.mock('next/dynamic', async () => {
  const appDynamic = await import('next/dist/shared/lib/app-dynamic') as unknown as { default: { default?: unknown } | unknown };
  const loadable = appDynamic.default as { default?: unknown };
  return { default: loadable.default ?? loadable };
});
vi.mock('./risk-table-actions', () => ({ saveRiskChangesAction: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname: () => '/app/assessments/assessment-1', useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }) }));
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= function scrollIntoView() {};

function participantRisk(index: number, overrides: Partial<AssessmentRiskListItem> = {}): AssessmentRiskListItem {
  return {
    documentId: `risk-${index}`,
    riskNumber: `RSK-000${index}`,
    riskStatement: `Statement ${index}`,
    informationSystemImpacted: { documentId: 'system-1', name: 'Payroll' },
    informationAssetImpacted: null,
    inherentLikelihood: 'Likely',
    highestInherentConsequence: 'Major',
    inherentRating: 'High',
    residualLikelihood: 'Possible',
    highestResidualConsequence: 'Moderate',
    residualRating: 'Moderate',
    treatmentAction: 'Treat',
    treatmentPlan: 'Sign payment files.',
    treatmentStatus: 'In Progress',
    riskOwner: { documentId: 'jane', displayName: 'Jane Doe' },
    treatmentOwner: null,
    targetDate: '2026-12-01',
    ...overrides,
  } as AssessmentRiskListItem;
}

const risks = [participantRisk(1), participantRisk(2, { riskOwner: { documentId: 'sam', displayName: 'Sam Analyst' } })];
const contestFacts = { byTarget: [], byRisk: [{ riskId: 'risk-1', open: 2, answered: 1, closed: 0 }] };

function renderGrid() {
  return render(
    <ParticipantRiskTable
      assessment={{ documentId: 'assessment-1', assessmentNumber: 'ASM-2026-0001', released: false }}
      contestFacts={contestFacts}
      controlsByRisk={{}}
      memoryKey={null}
      ownRiskIds={['risk-1']}
      risks={risks}
    />,
  );
}

const numberCell = (riskNumber: string) => screen.getByRole('link', { name: riskNumber }).closest('[data-grid-cell]') as HTMLElement;

describe('the participant risk table (18-18; §8, pilot amendments 5 and 14)', () => {
  it('is the read-only grid of exactly the participant projection’s columns, with no AI value awaiting confirmation', async () => {
    renderGrid();
    const grid = await screen.findByRole('grid', { name: 'Risks' });
    expect(grid).toHaveAttribute('aria-readonly', 'true');
    const headers = within(grid).getAllByRole('columnheader').map((header) => header.textContent ?? '');
    expect(headers[0]).toContain('Risk number');
    expect(headers.some((header) => header.includes('AI proposed'))).toBe(false);
    expect(PARTICIPANT_COLUMN_KEYS).not.toContain('aiValuesToConfirm');
    expect(PARTICIPANT_COLUMN_KEYS).not.toContain('riskType');
    expect(PARTICIPANT_COLUMN_KEYS).not.toContain('comments');
    expect(PARTICIPANT_COLUMN_KEYS).toEqual(expect.arrayContaining(['riskNumber', 'riskStatement', 'residualRating', 'riskOwner', 'treatmentPlan']));
    // No edit, save, views or Show control: the page's own `Show` filter narrows the rows.
    for (const name of ['Add row', 'More risk actions', 'Save changes', /^View:/, 'Active', 'Withdrawn']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it('links each Risk number to its card, with `Your risk` after the viewer’s own', async () => {
    renderGrid();
    await screen.findByRole('grid', { name: 'Risks' });
    expect(screen.getByRole('link', { name: 'RSK-0001' })).toHaveAttribute('href', `/app/assessments/assessment-1#${riskCardId('risk-1')}`);
    expect(within(numberCell('RSK-0001')).getByText('Your risk')).toBeInTheDocument();
    expect(within(numberCell('RSK-0002')).queryByText('Your risk')).not.toBeInTheDocument();
    expect(screen.getAllByText('Jane Doe').length).toBeGreaterThan(0);
  });

  it('shows a risk’s contest roll-up in its Risk number cell, and none on a risk without points (pilot amendment 14)', async () => {
    renderGrid();
    await screen.findByRole('grid', { name: 'Risks' });
    await waitFor(() => expect(within(numberCell('RSK-0001')).getByRole('button', { name: '3 contest points on RSK-0001: 2 open, 1 answered' })).toBeInTheDocument());
    expect(within(numberCell('RSK-0002')).queryByRole('button', { name: /contest point/ })).not.toBeInTheDocument();
  });

  it('keeps the columns and sort the participant chose in this browser, under the opaque owner key', async () => {
    window.localStorage.setItem('csrm:participant-risk-table:owner-1', JSON.stringify({ schemaVersion: 1, columns: [{ key: 'riskNumber' }, { key: 'riskStatement' }], sort: [{ key: 'riskNumber', direction: 'desc' }], filters: [] }));
    render(
      <ParticipantRiskTable
        assessment={{ documentId: 'assessment-1', assessmentNumber: 'ASM-2026-0001', released: false }}
        contestFacts={null}
        controlsByRisk={{}}
        memoryKey="csrm:participant-risk-table:owner-1"
        ownRiskIds={[]}
        risks={risks}
      />,
    );
    const grid = await screen.findByRole('grid', { name: 'Risks' });
    expect(within(grid).getAllByRole('columnheader')).toHaveLength(2);
    const numbers = within(grid).getAllByRole('link').map((link) => link.textContent);
    expect(numbers).toEqual(['RSK-0002', 'RSK-0001']);
    window.localStorage.clear();
  });
});
