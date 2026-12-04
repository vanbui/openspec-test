import '@testing-library/jest-dom/vitest';

import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { AnalystRiskDetail } from '@/features/assessments/assessment-schema';
import { RiskTable } from './risk-table';
import { riskTableColumns } from './risk-table-columns';

/*
 * The app bundles the App Router's next/dynamic (React.lazy in a Suspense boundary); vitest otherwise resolves the Pages
 * Router's. The grid's editors load through it, so the keyboard path is pinned against the one the app ships.
 */
vi.mock('next/dynamic', async () => {
  const appDynamic = await import('next/dist/shared/lib/app-dynamic') as unknown as { default: { default?: unknown } | unknown };
  const loadable = appDynamic.default as { default?: unknown };
  return { default: loadable.default ?? loadable };
});

/* 18-11: the table's save goes through its Server Action, which loads server-only code; these tests never save. */
vi.mock('./risk-table-actions', () => ({ saveRiskChangesAction: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
/* The unsaved-changes bar's tooltips (Radix) measure their trigger; jsdom has no ResizeObserver. */
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
/* The pick list (cmdk) scrolls its highlighted option into view; jsdom has no scrollIntoView. */
Element.prototype.scrollIntoView ??= function scrollIntoView() {};

/** One analyst risk item as the analyst detail serves it (assessment-schema's AnalystRiskDetail). */
function analystRisk(index: number): AnalystRiskDetail {
  return {
    documentId: `risk-${index}`,
    riskNumber: `RSK-000${index}`,
    issueStatement: null,
    riskStatement: `Original statement ${index}`,
    riskCategory: 'Access control',
    riskSubCategory: null,
    riskCause: null,
    potentialImpact: null,
    riskType: null,
    riskOwner: null,
    informationSystemImpacted: null,
    informationAssetImpacted: null,
    dataClassification: 'Internal',
    inherentLikelihood: 'Likely',
    highestInherentConsequence: 'Major',
    inherentRating: 'High',
    inherentRatingRationale: null,
    residualLikelihood: 'Possible',
    highestResidualConsequence: 'Moderate',
    residualRating: 'Moderate',
    residualRatingRationale: null,
    controlEffectiveness: null,
    riskVelocity: null,
    identifiedDate: null,
    targetDate: '2026-11-30',
    closureDate: null,
    isExempted: null,
    exemptionReviewDate: null,
    escalationDetails: null,
    comments: null,
    riskCommunicationDate: null,
    treatmentAction: 'Treat',
    treatmentPlan: null,
    treatmentOwner: null,
    treatmentResolveDate: null,
    treatmentStatus: 'Not Started',
    aiProvenance: null,
    withdrawal: null,
  };
}

const rows = [analystRisk(1), analystRisk(2), analystRisk(3)];

function renderTable(editable = true) {
  return render(
    <RiskTable
      assessment={{ documentId: 'assessment-1', assessmentNumber: 'RA-0001' }}
      columns={riskTableColumns({ actor: 'analyst', released: false })}
      densityUserId="risk-table"
      mode={{ editable, reason: null }}
      rows={rows}
    />,
  );
}

function grid() {
  return screen.getByRole('grid');
}

function tabStops(): HTMLElement[] {
  return Array.from(grid().querySelectorAll<HTMLElement>('[tabindex="0"]'));
}

function announcer(): HTMLElement {
  return document.querySelector<HTMLElement>('[data-slot="risk-table-announcer"]')!;
}

function cellLine(): HTMLElement {
  return document.querySelector<HTMLElement>('[data-slot="risk-table-cell-line"]')!;
}

/** The active row's cell under a column header, by the header's position. */
function cellOf(riskNumber: string, header: string): HTMLElement {
  const headers = within(grid()).getAllByRole('columnheader');
  const index = headers.findIndex((candidate) => candidate.textContent?.includes(header));
  const row = within(grid()).getByRole('rowheader', { name: new RegExp(riskNumber) }).closest('tr')!;
  return Array.from(row.children)[index] as HTMLElement;
}

async function enterGrid(user: ReturnType<typeof userEvent.setup>) {
  // The caption sits just before the grid's table (18-05: a focusable <caption> is not an allowed child of role="grid").
  const caption = document.getElementById(grid().getAttribute('aria-labelledby')!)!;
  act(() => caption.focus());
  await user.keyboard('{ArrowDown}');
}

describe('one keyboard path through the risk grid (D-17; UI-SPEC §2.5; orchestrator amendment 4)', () => {
  it('renders one grid with its column and row headers and exactly one tab stop', () => {
    renderTable();

    expect(grid()).toHaveAttribute('aria-rowcount', '4');
    expect(Number(grid().getAttribute('aria-colcount'))).toBe(within(grid()).getAllByRole('columnheader').length);
    expect(within(grid()).getByRole('columnheader', { name: 'Risk number' })).toBeInTheDocument();
    expect(within(grid()).getByRole('columnheader', { name: 'Risk statement' })).toBeInTheDocument();
    expect(within(grid()).getAllByRole('rowheader')).toHaveLength(3);
    expect(tabStops()).toHaveLength(1);
  });

  it('enters the first row from the caption and moves by arrow, naming the active cell in the cell line', async () => {
    const user = userEvent.setup();
    renderTable();

    await enterGrid(user);
    const numberCell = within(grid()).getByRole('rowheader', { name: /RSK-0001/ });
    expect(numberCell).toHaveFocus();
    expect(tabStops()).toEqual([numberCell]);

    await user.keyboard('{ArrowRight}');
    const statementCell = cellOf('RSK-0001', 'Risk statement');
    expect(statementCell).toHaveFocus();
    expect(tabStops()).toEqual([statementCell]);
    expect(cellLine()).toHaveTextContent('RSK-0001 · Risk statement');
    expect(cellLine()).toHaveTextContent('Original statement 1');
    expect(statementCell.getAttribute('aria-describedby')).toBe(cellLine().id);
  });

  it('edits a statement, commits with Enter, moves down and marks the cell as an unsaved change', async () => {
    const user = userEvent.setup();
    renderTable();

    await enterGrid(user);
    await user.keyboard('{ArrowRight}{Enter}');
    const editor = await screen.findByRole('textbox');
    expect(editor).toHaveValue('Original statement 1');
    await user.clear(editor);
    await user.type(editor, 'New statement');
    await user.keyboard('{Enter}');

    await waitFor(() => expect(cellOf('RSK-0002', 'Risk statement')).toHaveFocus());
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    const changed = cellOf('RSK-0001', 'Risk statement');
    expect(changed).toHaveTextContent('New statement');
    expect(within(changed).getByRole('img', { name: 'Unsaved change' })).toBeInTheDocument();
    expect(announcer()).toHaveTextContent('Risk statement for RSK-0001 set to New statement. 1 unsaved change.');
    expect(tabStops()).toHaveLength(1);

    await user.keyboard('{ArrowUp}');
    expect(cellLine()).toHaveTextContent('Unsaved change. Was: Original statement 1.');
  });

  it('removes the marker when the original value is typed back, and counts no unsaved change', async () => {
    const user = userEvent.setup();
    renderTable();

    await enterGrid(user);
    await user.keyboard('{ArrowRight}{Enter}');
    let editor = await screen.findByRole('textbox');
    await user.clear(editor);
    await user.type(editor, 'New statement');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(cellOf('RSK-0002', 'Risk statement')).toHaveFocus());

    await user.keyboard('{ArrowUp}{Enter}');
    editor = await screen.findByRole('textbox');
    await user.clear(editor);
    await user.type(editor, 'Original statement 1');
    await user.keyboard('{Enter}');

    await waitFor(() => expect(cellOf('RSK-0002', 'Risk statement')).toHaveFocus());
    const reverted = cellOf('RSK-0001', 'Risk statement');
    expect(within(reverted).queryByRole('img', { name: 'Unsaved change' })).not.toBeInTheDocument();
    expect(announcer()).toHaveTextContent('Risk statement for RSK-0001 set to Original statement 1. 0 unsaved changes.');
  });

  it('announces the read-only line and opens no editor when the table is read-only', async () => {
    const user = userEvent.setup();
    renderTable(false);

    expect(grid()).toHaveAttribute('aria-readonly', 'true');
    await enterGrid(user);
    await user.keyboard('{ArrowRight}{Enter}');

    expect(announcer()).toHaveTextContent('These risks are read-only, so nothing changed.');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(cellOf('RSK-0001', 'Risk statement')).toHaveFocus();
  });
});

/* Task 2: RSK-0003 is withdrawn, so its cells are read-only inside an editable table. */
const withdrawnRows = [analystRisk(1), analystRisk(2), {
  ...analystRisk(3),
  withdrawal: { at: '2026-11-01T00:00:00.000Z', by: null, reason: 'Duplicate of RSK-0001' },
}];

function renderWithAfter(tableRows = withdrawnRows) {
  return render(
    <>
      <RiskTable
        assessment={{ documentId: 'assessment-1', assessmentNumber: 'RA-0001' }}
        columns={riskTableColumns({ actor: 'analyst', released: false })}
        densityUserId="risk-table"
        mode={{ editable: true, reason: null }}
        rows={tableRows}
      />
      <button type="button">After the grid</button>
    </>,
  );
}

function selectedCells(): HTMLElement[] {
  return Array.from(grid().querySelectorAll<HTMLElement>('[aria-selected="true"]'));
}

describe('the full keymap, ranges, fill, clear, undo and redo (D-12, D-16, D-17; UI-SPEC §2.5, §3.3)', () => {
  it('moves by Home and End, Ctrl+Home and Ctrl+End, Page Up and Page Down, with one tab stop after each step', async () => {
    const user = userEvent.setup();
    renderWithAfter(rows);
    const scroller = document.querySelector<HTMLElement>('[data-slot="data-grid-scroller"]')!;
    Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 88 });
    const headers = within(grid()).getAllByRole('columnheader');
    const lastHeader = headers[headers.length - 1]!.textContent!;

    await enterGrid(user);
    await user.keyboard('{ArrowRight}{End}');
    expect(cellOf('RSK-0001', lastHeader)).toHaveFocus();
    expect(tabStops()).toEqual([cellOf('RSK-0001', lastHeader)]);

    await user.keyboard('{Home}');
    expect(within(grid()).getByRole('rowheader', { name: /RSK-0001/ })).toHaveFocus();
    expect(tabStops()).toHaveLength(1);

    await user.keyboard('{Control>}{End}{/Control}');
    expect(cellOf('RSK-0003', lastHeader)).toHaveFocus();
    expect(tabStops()).toHaveLength(1);

    await user.keyboard('{Control>}{Home}{/Control}');
    expect(within(grid()).getByRole('rowheader', { name: /RSK-0001/ })).toHaveFocus();
    expect(tabStops()).toHaveLength(1);

    // The container shows two rows, so a page is two rows.
    await user.keyboard('{PageDown}');
    expect(within(grid()).getByRole('rowheader', { name: /RSK-0003/ })).toHaveFocus();
    expect(tabStops()).toHaveLength(1);

    await user.keyboard('{PageUp}');
    expect(within(grid()).getByRole('rowheader', { name: /RSK-0001/ })).toHaveFocus();
    expect(tabStops()).toHaveLength(1);
  });

  it('leaves the grid on Tab when not editing, and commits and moves right on Tab while editing', async () => {
    const user = userEvent.setup();
    renderWithAfter(rows);

    await enterGrid(user);
    await user.keyboard('{ArrowRight}{Enter}');
    const editor = await screen.findByRole('textbox');
    await user.clear(editor);
    await user.type(editor, 'Tabbed statement');
    await user.keyboard('{Tab}');
    await waitFor(() => expect(cellOf('RSK-0001', 'Risk type')).toHaveFocus());
    expect(cellOf('RSK-0001', 'Risk statement')).toHaveTextContent('Tabbed statement');

    // 18-11: with an unsaved change, the next control after the grid is the unsaved-changes bar's first (X-54).
    await user.keyboard('{Tab}');
    expect(screen.getByRole('region', { name: 'Unsaved changes' })).toContainElement(document.activeElement as HTMLElement);
    expect(screen.getByRole('button', { name: 'Undo' })).toHaveFocus();
    expect(tabStops()).toEqual([cellOf('RSK-0001', 'Risk type')]);
  });

  it('extends a range with Shift+ArrowDown and announces it; Ctrl+A selects every cell', async () => {
    const user = userEvent.setup();
    renderWithAfter(rows);

    await enterGrid(user);
    await user.keyboard('{ArrowRight}{Shift>}{ArrowDown}{ArrowDown}{/Shift}');
    expect(selectedCells()).toEqual([cellOf('RSK-0001', 'Risk statement'), cellOf('RSK-0002', 'Risk statement'), cellOf('RSK-0003', 'Risk statement')]);
    await waitFor(() => expect(announcer()).toHaveTextContent('3 rows by 1 column selected.'));
    expect(tabStops()).toHaveLength(1);

    await user.keyboard('{Control>}a{/Control}');
    const columns = within(grid()).getAllByRole('columnheader').length;
    expect(selectedCells()).toHaveLength(3 * columns);
    expect(tabStops()).toHaveLength(1);
  });

  it('drops a range announcement still waiting when a later act speaks: Ctrl+Z inside the 250 ms keeps its Undid sentence', async () => {
    const user = userEvent.setup();
    renderWithAfter(rows);

    await enterGrid(user);
    await user.keyboard('{ArrowRight}{Enter}');
    const editor = await screen.findByRole('textbox');
    await user.clear(editor);
    await user.type(editor, 'Edited statement');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(cellOf('RSK-0002', 'Risk statement')).toHaveFocus());

    // The range and the undo in one burst, as a fast keyboard sends them (2026-12-04: the risk-table-performance spec's
    // Ctrl+Z and Ctrl+Y were overwritten by the count debounced from the Shift+ArrowDown before them).
    await user.keyboard('{Shift>}{ArrowUp}{/Shift}{Control>}z{/Control}');
    expect(announcer()).toHaveTextContent(/^Undid the edit of Risk statement for RSK-0001/);
    await act(() => new Promise((resolve) => { setTimeout(resolve, 400); }));
    expect(announcer()).toHaveTextContent(/^Undid the edit of Risk statement for RSK-0001/);
  });

  it('fills every selected editable cell of Treatment status on Ctrl+Enter, skipping the read-only one, then undoes and redoes the fill', async () => {
    const user = userEvent.setup();
    renderWithAfter();

    await user.click(cellOf('RSK-0001', 'Treatment status'));
    await user.keyboard('{Shift>}{ArrowDown}{ArrowDown}{/Shift}{Enter}');
    // 18-12: the closed vocabulary's pick list (§2.4): type to filter, then Ctrl+Enter chooses and fills.
    const list = await screen.findByRole('combobox', { name: 'RSK-0001 · Treatment status' });
    await waitFor(() => expect(list).toHaveFocus());
    await user.type(list, 'In Pro');
    await user.keyboard('{Control>}{Enter}{/Control}');

    await waitFor(() => expect(announcer()).toHaveTextContent('Filled 2 cells in Treatment status.'));
    expect(cellOf('RSK-0001', 'Treatment status')).toHaveTextContent('In Progress');
    expect(cellOf('RSK-0002', 'Treatment status')).toHaveTextContent('In Progress');
    expect(within(cellOf('RSK-0002', 'Treatment status')).getByRole('img', { name: 'Unsaved change' })).toBeInTheDocument();
    expect(cellOf('RSK-0003', 'Treatment status')).toHaveTextContent('Not Started');
    await waitFor(() => expect(cellOf('RSK-0001', 'Treatment status')).toHaveFocus());

    await user.keyboard('{Control>}z{/Control}');
    expect(announcer()).toHaveTextContent('Undid the fill of Treatment status.');
    expect(cellOf('RSK-0001', 'Treatment status')).toHaveTextContent('Not Started');
    expect(cellOf('RSK-0002', 'Treatment status')).toHaveTextContent('Not Started');

    await user.keyboard('{Control>}y{/Control}');
    expect(announcer()).toHaveTextContent('Redid the fill of Treatment status.');
    expect(cellOf('RSK-0002', 'Treatment status')).toHaveTextContent('In Progress');
  });

  it('clears the editable cells of a range on Delete and counts the read-only ones it skipped', async () => {
    const user = userEvent.setup();
    renderWithAfter();

    await user.click(cellOf('RSK-0001', 'Treatment status'));
    await user.keyboard('{Shift>}{ArrowDown}{ArrowDown}{/Shift}{Delete}');

    expect(announcer()).toHaveTextContent('Cleared 2 cells. 1 read-only cell skipped.');
    expect(cellOf('RSK-0001', 'Treatment status')).toHaveTextContent('Not set');
    expect(cellOf('RSK-0002', 'Treatment status')).toHaveTextContent('Not set');
    expect(cellOf('RSK-0003', 'Treatment status')).toHaveTextContent('Not Started');

    await user.keyboard('{Control>}z{/Control}');
    expect(announcer()).toHaveTextContent('Undid the clear of 2 cells.');
    expect(cellOf('RSK-0001', 'Treatment status')).toHaveTextContent('Not Started');
  });
});

/*
 * 18-REVIEW WG-14 (§2.5: `Shift+Space`, `Ctrl+Space` select the row or the column): the selection grows around the
 * active cell, which keeps focus where it was, rather than jumping to the row's start or the column's first row.
 */
describe('Shift+Space and Ctrl+Space keep the active cell (WG-14)', () => {
  it('selects the row and then the column around the focused cell, which keeps focus', async () => {
    const user = userEvent.setup();
    renderWithAfter(rows);
    await user.click(cellOf('RSK-0002', 'Treatment status'));
    const visible = within(grid()).getAllByRole('columnheader').length;

    await user.keyboard('{Shift>} {/Shift}');
    expect(cellOf('RSK-0002', 'Treatment status')).toHaveFocus();
    expect(selectedCells()).toHaveLength(visible);
    expect(selectedCells().every((cell) => cell.closest('tr') === cellOf('RSK-0002', 'Risk number').closest('tr'))).toBe(true);

    await user.keyboard('{Control>} {/Control}');
    expect(cellOf('RSK-0002', 'Treatment status')).toHaveFocus();
    expect(selectedCells().map((cell) => cell.dataset.rowId)).toEqual(['risk-1', 'risk-2', 'risk-3']);
    expect(selectedCells().every((cell) => cell.dataset.columnId === 'treatmentStatus')).toBe(true);
  });
});

/*
 * 18-REVIEW WG-07 (WCAG 4.1.3; §2.5's "one polite live region"): a repeated sentence is announced again, as a new node in
 * the region, and the footer's counts are outputs that never speak for themselves (`aria-live="off"`, as the cell line).
 */
describe('the live region (WG-07)', () => {
  it('announces the same sentence twice for two acts, and the footer’s outputs are not live', async () => {
    const user = userEvent.setup();
    renderWithAfter(rows);
    const added: string[] = [];
    const observer = new MutationObserver((records) => {
      for (const record of records) for (const node of record.addedNodes) added.push(node.textContent ?? '');
    });
    observer.observe(announcer(), { childList: true, subtree: true, characterData: true });

    await user.click(cellOf('RSK-0001', 'Treatment status'));
    await user.keyboard('{Delete}');
    await user.keyboard('{ArrowDown}{Delete}');
    await waitFor(() => expect(added.filter((text) => text === 'Cleared 1 cell.')).toHaveLength(2));
    observer.disconnect();

    const footer = Array.from(document.querySelectorAll<HTMLElement>('output')).filter((output) => output.dataset.slot !== 'risk-table-cell-line');
    expect(footer.map((output) => output.textContent)).toEqual(['3 risks', '2 unsaved changes']);
    for (const output of footer) expect(output).toHaveAttribute('aria-live', 'off');
  });
});

/*
 * 18-REVIEW WG-10 (Accessibility contract 1.3.1: "`aria-readonly` on a read-only grid or cell"): in an editable grid, a
 * cell no editor writes says so to assistive technology; a read-only grid says it once, on the grid.
 */
describe('read-only cells in an editable grid (WG-10)', () => {
  it('marks the Risk number and a withdrawn row’s cells aria-readonly, and no cell an editor writes', () => {
    renderWithAfter();
    expect(grid()).not.toHaveAttribute('aria-readonly');
    expect(cellOf('RSK-0001', 'Risk number')).toHaveAttribute('aria-readonly', 'true');
    expect(cellOf('RSK-0003', 'Risk statement')).toHaveAttribute('aria-readonly', 'true');
    expect(cellOf('RSK-0001', 'Risk statement')).not.toHaveAttribute('aria-readonly');
    expect(cellOf('RSK-0001', 'Mitigation controls')).not.toHaveAttribute('aria-readonly');
  });

  /* 18-REVIEW WG-16 (§2.4; pilot amendment 20): Enter on such a cell shows the reason in the cell line and says it. */
  it('Enter on a withdrawn row’s cell gives the cell’s reason, never the read-only grid’s sentence', async () => {
    const user = userEvent.setup();
    renderWithAfter();
    await user.click(cellOf('RSK-0003', 'Risk statement'));
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(announcer()).toHaveTextContent('You can’t edit Risk statement in the table.');
    expect(announcer()).not.toHaveTextContent('These risks are read-only');
    expect(cellLine()).toHaveTextContent('You can’t edit Risk statement in the table.');
    // Moving on clears the reason from the cell line.
    await user.keyboard('{ArrowUp}');
    expect(cellLine()).not.toHaveTextContent('You can’t edit');
  });

  it('marks no single cell in a read-only grid, which carries aria-readonly itself', () => {
    renderTable(false);
    expect(grid()).toHaveAttribute('aria-readonly', 'true');
    expect(grid().querySelectorAll('[data-grid-cell][aria-readonly]')).toHaveLength(0);
  });
});

/*
 * 18-19 (D-17; 18-UI-SPEC §2.2, §2.5; X-7): the toolbar's `Keyboard shortcuts` and `?` in the grid open the 480px dialog
 * listing §2.5's keymap, one row header per key, with `⌘` for `Ctrl` on Apple devices; the dialog loads on demand.
 */
const KEYMAP_KEYS = [
  'Arrows', 'Home, End', 'Ctrl+Home, Ctrl+End', 'Page Up, Page Down', 'Enter, F2', 'Any printable character', 'Escape', 'Tab, Shift+Tab',
  'Ctrl+Enter', 'Shift+Arrow, Shift+click', 'Shift+Space, Ctrl+Space, Ctrl+A', 'Ctrl+C, Ctrl+X, Ctrl+V', 'Delete, Backspace',
  'Ctrl+Z, Ctrl+Y (and Ctrl+Shift+Z)', 'Ctrl+S', 'Shift+F10, the context-menu key, right-click', 'Alt+ArrowDown on a header', '?',
];

describe('the Keyboard shortcuts dialog (D-17; 18-UI-SPEC §2.5; X-7)', () => {
  it('opens from the toolbar’s Keyboard shortcuts with every §2.5 row, and returns focus to it on close', async () => {
    const user = userEvent.setup();
    renderTable();
    const pill = screen.getByRole('button', { name: 'Keyboard shortcuts' });
    expect(pill).toHaveAttribute('aria-keyshortcuts', '?');
    await user.click(pill);
    const dialog = await screen.findByRole('dialog', { name: 'Keyboard shortcuts' });
    const table = within(dialog).getByRole('table');
    expect(within(table).getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Keys', 'Not editing', 'Editing']);
    expect(within(table).getAllByRole('rowheader').map((header) => header.textContent)).toEqual(KEYMAP_KEYS);
    expect(within(table).getByRole('row', { name: /^Ctrl\+S / })).toHaveTextContent('Save changes (in the grid and the bar only)');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).not.toBeInTheDocument());
    expect(pill).toHaveFocus();
  });

  it('opens from ? in the grid without editing the cell, and reads ⌘ for Ctrl on an Apple device', async () => {
    const agent = vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15');
    try {
      const user = userEvent.setup();
      renderTable();
      await enterGrid(user);
      await user.keyboard('?');
      const dialog = await screen.findByRole('dialog', { name: 'Keyboard shortcuts' });
      expect(within(dialog).getAllByRole('rowheader').map((header) => header.textContent)).toContain('⌘+Home, ⌘+End');
      expect(within(dialog).queryByText('Ctrl+S')).not.toBeInTheDocument();
      // The open dialog hides the page from assistive technology, so the grid is read with hidden elements included.
      expect(within(screen.getByRole('grid', { hidden: true })).queryByRole('textbox', { hidden: true })).not.toBeInTheDocument();
    } finally {
      agent.mockRestore();
    }
  });
});
