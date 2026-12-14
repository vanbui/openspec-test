import '@testing-library/jest-dom/vitest';

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { AnalystRiskDetail } from '@/features/assessments/assessment-schema';
import { RiskAddSheet, RiskCardList, RiskFiltersSheet, RiskPhoneMore } from './risk-card-list';
import type { RiskSheetContext } from './risk-detail-sheet';
import { riskTableColumns } from './risk-table-columns';
import * as viewModule from './risk-table-view';

/*
 * 18-18 (18-UI-SPEC §11; D-26): below 768px the Risks route lists its risks as cards, filters and sorts them in a
 * full-screen sheet, and opens each in the detail sheet; there is no grid editing, range, fill or paste on phones.
 */

vi.mock('next/dynamic', async () => {
  const appDynamic = await import('next/dist/shared/lib/app-dynamic') as unknown as { default: { default?: unknown } | unknown };
  const loadable = appDynamic.default as { default?: unknown };
  return { default: loadable.default ?? loadable };
});
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }), usePathname: () => '/app/review/assessments/a1/risks' }));
/* The Risk form reaches Server Actions, which load server-only code; these tests never create a risk. */
vi.mock('@/features/assessments/risk-editor', () => ({
  /* WR-11: the stub's button stands for typing a new risk, which the create form reports as holding input. */
  RiskEditor: ({ onHoldsInput }: { onHoldsInput?: (holds: boolean) => void }) => (
    <form aria-label="Risk form"><button onClick={() => onHoldsInput?.(true)} type="button">type a new risk</button></form>
  ),
}));
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= function scrollIntoView() {};

function row(index: number, overrides: Record<string, unknown> = {}): AnalystRiskDetail {
  return {
    documentId: `risk-${index}`,
    riskNumber: `RSK-000${index}`,
    riskStatement: `Unsigned payment files could be altered before the bank receives them (${index}).`,
    residualRating: 'High',
    riskOwner: 'jane',
    treatmentStatus: 'In Progress',
    withdrawal: null,
    aiProvenance: null,
    ...overrides,
  } as unknown as AnalystRiskDetail;
}

const lookups = { people: { jane: 'Jane Citizen' } };
const columns = riskTableColumns({ actor: 'analyst', released: true, lookups });

describe('the phone card list (§11)', () => {
  it('reads the number with the residual badge, the statement in three lines, the owner and status, and the roll-ups', async () => {
    const onOpen = vi.fn();
    render(<RiskCardList columns={columns} onOpen={onOpen} rows={[row(1, { aiProvenance: { outstanding: 3 } }), row(2, { riskOwner: null, treatmentStatus: null, residualRating: null })]} />);
    const cards = within(screen.getByRole('list', { name: 'Risks' })).getAllByRole('listitem');
    expect(cards).toHaveLength(2);
    const first = within(cards[0]!);
    expect(first.getByRole('button', { name: 'RSK-0001' })).toBeInTheDocument();
    expect(first.getByText('High')).toBeInTheDocument();
    expect(first.getByText(/Unsigned payment files/)).toHaveClass('line-clamp-3');
    expect(first.getByText('Owner: Jane Citizen · In Progress')).toBeInTheDocument();
    // WR-13: lines 3 and 4 read at the caption size this theme defines (text-xs); `text-caption` is not a utility here.
    expect(first.getByText('Owner: Jane Citizen · In Progress').closest('.text-caption'), 'line 3 uses the undefined text-caption').toBeNull();
    expect(first.getByText('Owner: Jane Citizen · In Progress').closest('.text-xs')).not.toBeNull();
    expect(first.getByText('AI values to confirm')).toBeInTheDocument();
    expect(first.getByText('3')).toBeInTheDocument();
    expect(within(cards[1]!).getByText('Owner: Not set')).toBeInTheDocument();
    expect(within(cards[1]!).queryByText('AI values to confirm')).not.toBeInTheDocument();
    await userEvent.setup().click(first.getByRole('button', { name: 'RSK-0001' }));
    expect(onOpen).toHaveBeenCalledWith('risk-1');
  });

  it('reads a withdrawn card with X-27’s facts', () => {
    render(<RiskCardList columns={columns} onOpen={vi.fn()} rows={[row(3, { withdrawal: { reason: 'Duplicate of RSK-0001', by: { documentId: 'bob', displayName: 'Bob Doe' }, at: '2026-11-20T01:00:00.000Z' } })]} />);
    expect(screen.getByText(/^Reason: “Duplicate of RSK-0001” · Withdrawn by Bob Doe · /)).toBeInTheDocument();
  });
});

describe('Filters and sort (§11)', () => {
  // Treatment status has a closed vocabulary; a rating with no served scale reads `Not on the scale` (D-21).
  const rows = [row(1), row(2), row(3, { treatmentStatus: 'Complete' })];
  const offered = columns.map((column) => column.key);
  const opened = viewModule.stateFromAddress(viewModule.viewFromSearchParams(new URLSearchParams(), offered), [], offered);

  it('opens full screen with the view choice as a radio list, and Show {n} risks applies the choice', async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(
      <RiskFiltersSheet
        columns={columns}
        module={viewModule}
        onApply={onApply}
        onClose={vi.fn()}
        rows={rows.map((entry) => viewModule.riskTableRowFromRisk(entry, { scale: null, lookups }))}
        state={opened.state}
        views={[]}
        withdrawn={0}
      />,
    );
    const sheet = await screen.findByRole('dialog', { name: 'Filters and sort' });
    expect(sheet).toHaveAttribute('data-slot', 'risk-filters-sheet');
    const views = within(sheet).getByRole('radiogroup', { name: 'View' });
    expect(within(views).getByRole('radio', { name: 'Standard' })).toBeChecked();
    expect(within(sheet).getByRole('button', { name: 'Show 3 risks' })).toBeInTheDocument();

    await user.click(within(sheet).getByRole('button', { name: 'Treatment status' }));
    await user.click(within(sheet).getByRole('checkbox', { name: 'In Progress' }));
    const apply = within(sheet).getByRole('button', { name: 'Show 2 risks' });
    await user.click(apply);
    expect(onApply).toHaveBeenCalledTimes(1);
    const [state] = onApply.mock.calls[0]!;
    expect(state.definition.filters).toEqual([{ key: 'treatmentStatus', kind: 'oneOf', value: ['In Progress'] }]);
  });
});

/* WR-02 (E-10; §7.1 :442; R15: 18-18 decision 5 reversed): while a round is open, the phone's Standard keeps Decision. */
describe('Filters and sort during a round (WR-02)', () => {
  const rows = [row(1), row(2)];
  const offered = columns.map((column) => column.key);
  const owned = { id: 'view-own', name: 'Mine', visibility: 'personal' as const, owner: { documentId: 'bob', displayName: 'Bob Doe' }, mine: true, definition: { schemaVersion: 1 as const, columns: [{ key: 'riskNumber' }], sort: [], filters: [] } };
  const opened = viewModule.stateFromAddress(viewModule.viewFromSearchParams(new URLSearchParams('view=view-own'), offered), [owned], offered);

  it('chooses Standard with the Decision column while a round is open', async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(
      <RiskFiltersSheet
        columns={columns}
        module={viewModule}
        onApply={onApply}
        onClose={vi.fn()}
        roundOpen
        rows={rows.map((entry) => viewModule.riskTableRowFromRisk(entry, { scale: null, lookups }))}
        state={opened.state}
        views={[owned]}
        withdrawn={0}
      />,
    );
    const sheet = await screen.findByRole('dialog', { name: 'Filters and sort' });
    await user.click(within(within(sheet).getByRole('radiogroup', { name: 'View' })).getByRole('radio', { name: 'Standard' }));
    await user.click(within(sheet).getByRole('button', { name: /^Show \d+ risks?$/ }));
    const [state, view] = onApply.mock.calls[0]!;
    expect(state.definition.columns.map((column: { key: string }) => column.key), 'Standard dropped Decision during a round').toContain('decision');
    expect(view.definition.columns.map((column: { key: string }) => column.key)).toContain('decision');
  });
});

/* WR-10 (WCAG 2.4.3): a phone sheet returns focus to the control that opened it, never to the page body. */
describe('the phone sheets return focus (WR-10)', () => {
  const rows = [row(1), row(2)];
  const offered = columns.map((column) => column.key);
  const opened = viewModule.stateFromAddress(viewModule.viewFromSearchParams(new URLSearchParams(), offered), [], offered);
  function Harness() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button onClick={() => setOpen(true)} type="button">Filters and sort</button>
        {open ? (
          <RiskFiltersSheet
            columns={columns}
            module={viewModule}
            onApply={vi.fn()}
            onClose={() => setOpen(false)}
            rows={rows.map((entry) => viewModule.riskTableRowFromRisk(entry, { scale: null, lookups }))}
            state={opened.state}
            views={[]}
            withdrawn={0}
          />
        ) : null}
      </>
    );
  }

  it('applying Show {n} risks returns focus to Filters and sort (WR-10)', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'Filters and sort' });
    await user.click(opener);
    const sheet = await screen.findByRole('dialog', { name: 'Filters and sort' });
    await user.click(within(sheet).getByRole('button', { name: 'Show 2 risks' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(opener, 'the sheet left focus on the page body').toHaveFocus();
  });

  it('Close returns focus to Filters and sort (WR-10)', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'Filters and sort' });
    await user.click(opener);
    await user.click(within(await screen.findByRole('dialog', { name: 'Filters and sort' })).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(opener).toHaveFocus();
  });
});

/* WR-11 (D-17; 16 §7): closing the phone Add risk sheet with a typed new risk asks with Phase 16's leave words first. */
describe('the phone Add risk sheet (WR-11)', () => {
  const context = {
    assessment: { documentId: 'a1', assessmentRequest: { documentId: 'req-1' }, ownerLabels: [], releaseForResponse: { assignedAnalyst: null }, riskScale: null },
    riskTypes: [], requestSystems: [], requestAssets: [], relationLabels: {}, searchOwners: vi.fn(),
  } as unknown as RiskSheetContext;

  it('asks before Close drops a typed new risk: Keep editing keeps the sheet, Leave page closes it', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<RiskAddSheet context={context} onClose={onClose} onCreated={vi.fn()} onReopen={vi.fn()} />);
    const sheet = await screen.findByRole('dialog', { name: 'Add risk' });
    await user.click(within(sheet).getByRole('button', { name: 'type a new risk' }));
    await user.click(within(sheet).getByRole('button', { name: 'Close' }));
    expect(onClose, 'Close dropped the typed new risk with no choice').not.toHaveBeenCalled();
    const ask = await screen.findByRole('alertdialog', { name: 'Leave with a new risk not added?' });
    expect(ask).toHaveTextContent('Your new risk hasn’t been added to this assessment. If you leave now, what you typed will be lost.');
    await user.click(within(ask).getByRole('button', { name: 'Keep editing' }));
    expect(screen.getByRole('dialog', { name: 'Add risk' })).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole('dialog', { name: 'Add risk' })).getByRole('button', { name: 'Close' }));
    await user.click(within(await screen.findByRole('alertdialog', { name: 'Leave with a new risk not added?' })).getByRole('button', { name: 'Leave page' }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it('closes at once when the form holds nothing', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<RiskAddSheet context={context} onClose={onClose} onCreated={vi.fn()} onReopen={vi.fn()} />);
    await user.click(within(await screen.findByRole('dialog', { name: 'Add risk' })).getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});

describe('More on phones (§11)', () => {
  it('holds Add risk for an analyst in editable mode', async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    render(<RiskPhoneMore onAdd={onAdd} />);
    await user.click(screen.getByRole('button', { name: 'More' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Add risk' }));
    await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(1));
  });
});
