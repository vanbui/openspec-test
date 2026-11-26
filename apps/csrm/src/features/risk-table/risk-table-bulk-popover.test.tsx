import '@testing-library/jest-dom/vitest';

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect, useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

/*
 * 18-REVIEW WG-20 (WCAG 2.4.3): the bar's reason popover never leaves focus on the page. Escape returns it as `Keep risks`
 * does, and a popover reopened after a refusal, whose opener (`Withdraw {k}`) is gone with the collapsed selection,
 * returns focus to the grid's active cell.
 */
vi.mock('@/features/ai-assistance/ai-assistance-actions', () => ({ decideAiProposalsAction: vi.fn() }));
vi.mock('@/features/risk-curation/risk-curation-actions', () => ({
  withdrawRisksAction: vi.fn(), reinstateRisksAction: vi.fn(), undoWithdrawalAction: vi.fn(), undoReinstatementAction: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), warning: vi.fn(), success: vi.fn(), dismiss: vi.fn() } }));
vi.mock('@/components/ui/success-toast', () => ({ successToast: vi.fn() }));
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

const { BulkCurationPopover } = await import('./risk-table-bulk');

const risks = [{ documentId: 'risk-1', riskNumber: 'RSK-0001' }, { documentId: 'risk-2', riskNumber: 'RSK-0002' }];

/*
 * The table's root as the popover sees it: the grid's active cell, and the bar the popover is anchored to. Keeping the
 * risks unmounts the popover, as the table's `setCuration(null)` does.
 */
function Harness({ opener, onKeep }: { opener: HTMLElement | null; onKeep: () => void }) {
  // The popover opens once the bar is in, as the table's does (the bar's Withdraw opens it).
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(true), []);
  const bar = useRef<HTMLDivElement>(null);
  return (
    <div>
      <table><tbody><tr><td data-grid-cell="" tabIndex={0}>RSK-0001</td></tr></tbody></table>
      <div ref={bar}>bar</div>
      {open ? <BulkCurationPopover act="withdraw" anchor={bar} draftId="assessment-1" draftOwnerKey={null} onKeep={() => { onKeep(); setOpen(false); }} onSubmit={vi.fn()} openChanges={null} returnFocusTo={opener} risks={risks} /> : null}
    </div>
  );
}

function renderPopover(opener: HTMLElement | null, onKeep = vi.fn()) {
  render(<Harness onKeep={onKeep} opener={opener} />);
  return { onKeep, cell: screen.getByRole('cell', { name: 'RSK-0001' }) };
}

describe('the bulk reason popover returns focus (WG-20)', () => {
  it('Escape returns focus to the control that opened it', async () => {
    const user = userEvent.setup();
    const opener = document.createElement('button');
    opener.textContent = 'Withdraw 2 risks';
    document.body.append(opener);
    const { onKeep } = renderPopover(opener);
    await waitFor(() => expect(screen.getByRole('textbox')).toHaveFocus());
    await user.keyboard('{Escape}');
    expect(onKeep).toHaveBeenCalled();
    await waitFor(() => expect(opener).toHaveFocus());
    opener.remove();
  });

  it('reopened after a refusal with its opener gone, Keep risks returns focus to the grid’s active cell', async () => {
    const user = userEvent.setup();
    const gone = document.createElement('button');
    const { cell } = renderPopover(gone);
    await user.click(await screen.findByRole('button', { name: 'Keep risks' }));
    await waitFor(() => expect(cell).toHaveFocus());
  });
});
