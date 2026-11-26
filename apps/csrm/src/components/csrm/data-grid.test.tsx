import '@testing-library/jest-dom/vitest';

import type { CellSelectionState, Updater } from '@tanstack/react-table';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { useRef, useState, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DataGrid, type DataGridApi } from './data-grid';

type Row = { id: string; number: string };

const columns = [{ id: 'number', header: 'Risk number', pinned: true }] as const;

/*
 * A grid beside a control outside it, as the Risks route's `Show` sits beside its table. The control hands the test the
 * grid's API, through which it asks the grid to focus a row's cell, as the table does when the detail sheet closes. An
 * empty list renders the grid's empty state, as the table does (`Withdrawn (0)`).
 */
function Harness({ rows, onApi, footer }: { rows: readonly Row[]; onApi: (api: DataGridApi) => void; footer?: ReactNode }) {
  const apiRef = useRef<DataGridApi | null>(null);
  const [cellSelection, setCellSelection] = useState<CellSelectionState>([]);
  const onCellSelectionChange = (updater: Updater<CellSelectionState>) => setCellSelection((current) => (typeof updater === 'function' ? updater(current) : updater));
  return (
    <>
      <button type="button" onClick={() => { if (apiRef.current) onApi(apiRef.current); }}>Active</button>
      <DataGrid<Row>
        apiRef={apiRef}
        ariaLabel="Risks"
        caption="Risks"
        cellSelection={cellSelection}
        columns={columns}
        densityUserId="user-1"
        editable={false}
        footer={footer}
        getRowId={(row) => row.id}
        onCellSelectionChange={onCellSelectionChange}
        onGridKeyDown={() => {}}
        renderCell={(row) => row.number}
        renderMobileCard={(row) => row.number}
        rows={rows}
        state={rows.length === 0 ? 'empty' : 'populated'}
        stateSlots={{ empty: <p>None</p>, error: null, permission: null }}
      />
    </>
  );
}

const restored = [{ id: 'risk-2', number: 'RSK-0002' }];
const cellOf = (rowId: string) => document.querySelector(`[data-grid-cell][data-row-id="${rowId}"]`);

describe('DataGrid focus requests (16-UI-SPEC §6.3)', () => {
  it('leaves focus on a control a person chose after asking for a cell the grid did not show', async () => {
    const user = userEvent.setup();
    let api: DataGridApi | null = null;
    // `Withdrawn (0)`: the risk whose sheet closed was reinstated, so the list is empty.
    const { rerender } = render(<Harness onApi={(next) => { api = next; }} rows={[]} />);
    const option = screen.getByRole('button', { name: 'Active' });
    await user.click(option);
    expect(api).not.toBeNull();
    // The closed sheet leaves focus on the page's body, and the table asks for the closed risk's Risk number cell.
    option.blur();
    act(() => {
      api?.setFocusedCell('risk-2', 'number');
      api?.focusActiveCell();
    });
    expect(document.body).toHaveFocus();

    // The person chooses `Active` (focus on the option), and the list that shows the risk renders.
    option.focus();
    rerender(<Harness onApi={(next) => { api = next; }} rows={restored} />);

    expect(cellOf('risk-2')).not.toBeNull();
    expect(option, 'choosing an option keeps focus on it').toHaveFocus();
  });

  it('still moves focus to a requested cell that renders later while focus has not moved elsewhere', async () => {
    const user = userEvent.setup();
    let api: DataGridApi | null = null;
    const { rerender } = render(<Harness onApi={(next) => { api = next; }} rows={[]} />);
    const option = screen.getByRole('button', { name: 'Active' });
    await user.click(option);
    option.blur();
    act(() => {
      api?.setFocusedCell('risk-2', 'number');
      api?.focusActiveCell();
    });

    rerender(<Harness onApi={(next) => { api = next; }} rows={restored} />);

    expect(cellOf('risk-2')).toHaveFocus();
  });
});

/*
 * 18-REVIEW WG-05 (Accessibility contract 2.4.3, 2.4.11): the grid's own scroller keeps the active cell clear of its sticky
 * header row (scroll padding at the row's 40px) and of its sticky Risk number column. The column's width is the one the
 * DataTable's overflow hook (WG-17) measures into `--table-sticky-inline-start`, which globals.css's base rule reads as an
 * overflowing scroller's inline-start scroll padding. globals.css is one of lms's frozen visual inputs, so it holds no
 * rule of the grid's own (18-SECURITY T-18-81, S-01).
 */
describe('the grid scroller keeps the active cell clear of its sticky header and column (WG-05)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('pads its scrollport by the header row and, while it overflows, by the pinned column the hook measures', () => {
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(2000);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
    vi.spyOn(HTMLTableCellElement.prototype, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, top: 0, left: 0, right: 152, bottom: 40, width: 152, height: 40, toJSON: () => ({}) });
    const computed = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element: Element, pseudo?: string | null) => (
      element.classList.contains('sticky') ? ({ position: 'sticky' } as CSSStyleDeclaration) : computed(element, pseudo)
    ));
    render(<Harness onApi={() => {}} rows={restored} />);
    const scroller = document.querySelector<HTMLElement>('[data-slot="data-grid-scroller"]')!;
    expect(scroller).toHaveClass('scroll-pt-10');
    expect(scroller).toHaveAttribute('data-overflow', 'true');
    expect(scroller.style.getPropertyValue('--table-sticky-inline-start'), 'the pinned column’s measured width').toBe('152px');
    const css = readFileSync(resolve(__dirname, '../../../app/globals.css'), 'utf8');
    expect(css, 'an overflowing scroller pads its inline start by that width').toMatch(/\[data-overflow="true"\]\s*\{[^}]*scroll-padding-inline-start:\s*var\(--table-sticky-inline-start, 0px\)/);
    expect(css, 'globals.css, an lms frozen input, holds no rule of the grid’s own').not.toContain('data-grid-scroller');
  });

  /*
   * In Chromium, focus() leaves a cell that is still partly in view where it is, so a cell partly behind the pinned column
   * or the header row stayed covered (E-green-1: ArrowLeft left a cell 16px under Risk number). The cell the grid moves
   * focus to is brought in by its nearest edges, which the scroll padding above bounds.
   */
  it('brings the cell it moves focus to into view by its nearest edges, inside that padding', async () => {
    const scrolled: { cell: Element; options: unknown }[] = [];
    const scrollIntoView = vi.fn(function (this: Element, options?: unknown) { scrolled.push({ cell: this, options }); });
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrollIntoView;
    try {
      const user = userEvent.setup();
      let api: DataGridApi | null = null;
      const { rerender } = render(<Harness onApi={(next) => { api = next; }} rows={[]} />);
      const option = screen.getByRole('button', { name: 'Active' });
      await user.click(option);
      option.blur();
      act(() => {
        api?.setFocusedCell('risk-2', 'number');
        api?.focusActiveCell();
      });
      rerender(<Harness onApi={(next) => { api = next; }} rows={restored} />);

      expect(cellOf('risk-2')).toHaveFocus();
      expect(scrolled.at(-1), 'the focused cell scrolls clear by its nearest edges').toEqual({ cell: cellOf('risk-2'), options: { block: 'nearest', inline: 'nearest' } });
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });
});

/*
 * 18-UI-REVIEW U-06 (§2.1 keeps §4 DataTable's "no vertical rules"): the sticky Risk number column stays sticky, with
 * the row's hairline only, and draws no rule at its end edge.
 */
describe('the sticky Risk number column draws no vertical rule (U-06)', () => {
  it('pins the header and the row header without an end-edge border', () => {
    render(<Harness onApi={() => {}} rows={restored} />);
    const header = screen.getByRole('columnheader', { name: 'Risk number' });
    const rowHeader = cellOf('risk-2');
    for (const cell of [header, rowHeader]) {
      expect(cell).toHaveClass('sticky', 'left-0');
      expect(cell, 'no vertical rule on the pinned column').not.toHaveClass('border-r');
    }
  });
});

/*
 * 18-UI-REVIEW U-02 (18-UI-SPEC Spacing Scale: `sm 8px`, toolbar gaps): the control row and the footer space their
 * controls 8px apart.
 */
describe('the toolbar and the footer space their controls by 8px (U-02)', () => {
  it('uses gap-2 in the control row and in the footer', () => {
    render(<Harness footer={<output>1 risk</output>} onApi={() => {}} rows={restored} />);
    const controlRow = screen.getByRole('button', { name: /^Use (compact|default) density$/ }).parentElement!;
    const footer = screen.getByText('1 risk').parentElement!;
    for (const row of [controlRow, footer]) {
      expect(row).toHaveClass('gap-2');
      expect(row).not.toHaveClass('gap-3');
    }
  });
});

/*
 * 18-REVIEW WG-17 (§2.1 at 1440: "The end-edge fade (§4 DataTable scroll cues) applies"): the grid's scroller measures its
 * overflow as the DataTable's does and carries the attributes globals.css keys the fade on, as a one-cell grid so the
 * fade shares the caption's and the table's cell.
 */
describe('the grid scroller shows the end-edge fade while columns are hidden beyond it (WG-17)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('reads overflowing and not at its end, as a one-cell grid', () => {
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(2000);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
    render(<Harness onApi={() => {}} rows={restored} />);
    const scroller = document.querySelector<HTMLElement>('[data-slot="data-grid-scroller"]')!;
    expect(scroller).toHaveAttribute('data-overflow', 'true');
    expect(scroller).toHaveAttribute('data-overflow-end', 'false');
    expect(scroller).toHaveClass('md:grid');
    expect(scroller.children).toHaveLength(1);
  });
});
