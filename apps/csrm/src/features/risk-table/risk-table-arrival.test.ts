import { afterEach, describe, expect, it, vi } from 'vitest';

import type { DataGridApi } from '@/components/csrm/data-grid';
import { arrivalCell, changedRowIds, landOnCell } from './risk-table-arrival';
import { emptyChangeSet, type ChangeSet } from './risk-table-domain';

/*
 * The Risks route's arrival links (18-17; 18-UI-SPEC §1.2, UI-D15, UI-D16): `?cell={risk number}.{column key}` makes that
 * cell active, with focus on the grid's caption until the first arrow key enters it (orchestrator amendment 4), and
 * `changes=1` shows only the rows holding unsaved changes. The module loads only when the address keeps one of them.
 */

const rows = [
  { documentId: 'risk-1', riskNumber: 'RSK-0001' },
  { documentId: 'risk-2', riskNumber: 'RSK-0002' },
  { documentId: 'risk-3', riskNumber: 'RSK-0003' },
];
const shown = ['risk-1', 'risk-2'];
const visible = ['riskNumber', 'riskStatement', 'riskOwner'];
const edit = { value: 'x', base: null, label: null };

describe('arrivalCell (`?cell=`)', () => {
  it('names the cell of a shown row under a visible column', () => {
    expect(arrivalCell([['cell', 'RSK-0002.riskOwner']], rows, shown, visible)).toEqual({ rowId: 'risk-2', columnId: 'riskOwner' });
  });

  it('lands on the row’s Risk number when the column is not shown or not offered', () => {
    expect(arrivalCell([['cell', 'RSK-0002.treatmentPlan']], rows, shown, visible)).toEqual({ rowId: 'risk-2', columnId: 'riskNumber' });
    expect(arrivalCell([['cell', 'RSK-0001.']], rows, shown, visible)).toEqual({ rowId: 'risk-1', columnId: 'riskNumber' });
  });

  it('names no cell for a row the grid does not show, an unknown risk, a malformed value or no `cell`', () => {
    expect(arrivalCell([['cell', 'RSK-0003.riskOwner']], rows, shown, visible)).toBeNull();
    expect(arrivalCell([['cell', 'RSK-9999.riskOwner']], rows, shown, visible)).toBeNull();
    expect(arrivalCell([['cell', 'riskOwner']], rows, shown, visible)).toBeNull();
    expect(arrivalCell([['risk', 'RSK-0001']], rows, shown, visible)).toBeNull();
    expect(arrivalCell([], rows, shown, visible)).toBeNull();
  });
});

describe('changedRowIds (`changes=1`)', () => {
  const set: ChangeSet = {
    ...emptyChangeSet('assessment-1'),
    edits: { 'risk-2': { riskStatement: edit } },
    newRows: [{ key: 'new-1', fields: {} }],
    controls: [{ rowId: 'risk-3' } as NonNullable<ChangeSet['controls']>[number]],
  };

  it('holds every row with an edit, a pending control or a new row', () => {
    expect(changedRowIds([['changes', '1']], set)).toEqual(new Set(['risk-2', 'new-1', 'risk-3']));
  });

  it('filters nothing while the set holds no change, or when the address asks none', () => {
    expect(changedRowIds([['changes', '1']], emptyChangeSet('assessment-1'))).toBeNull();
    expect(changedRowIds([['cell', 'RSK-0001.riskOwner']], set)).toBeNull();
    expect(changedRowIds([['changes', '0']], set)).toBeNull();
  });
});

describe('landOnCell', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  function setUp() {
    document.body.innerHTML = `
      <button id="before" type="button">before</button>
      <div id="root">
        <p data-slot="data-grid-caption" tabindex="-1">Risks</p>
        <table><tbody><tr>
          <td data-grid-cell="" data-row-id="risk-1" data-column-id="riskNumber" tabindex="0">RSK-0001</td>
          <td data-grid-cell="" data-row-id="risk-2" data-column-id="riskOwner" tabindex="-1">Not set</td>
        </tr></tbody></table>
      </div>`;
    const root = document.getElementById('root')!;
    const caption = root.querySelector<HTMLElement>('[data-slot="data-grid-caption"]')!;
    const api = {
      rowIds: () => shown,
      columnIds: () => visible,
      setFocusedCell: vi.fn(),
      focusActiveCell: vi.fn(),
    } as unknown as DataGridApi;
    return { root, caption, api, apiRef: { current: api } };
  }

  it('makes the cell active with focus on the caption, and the first arrow key enters it, once', () => {
    const { root, caption, api, apiRef } = setUp();
    landOnCell([['cell', 'RSK-0002.riskOwner']], rows, apiRef, root);

    expect(api.setFocusedCell).toHaveBeenCalledWith('risk-2', 'riskOwner');
    expect(document.activeElement).toBe(caption);
    expect(api.focusActiveCell).not.toHaveBeenCalled();

    // A key other than an arrow leaves focus on the caption.
    caption.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
    expect(api.focusActiveCell).not.toHaveBeenCalled();

    const arrow = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true });
    caption.dispatchEvent(arrow);
    expect(arrow.defaultPrevented).toBe(true);
    expect(api.setFocusedCell).toHaveBeenLastCalledWith('risk-2', 'riskOwner');
    expect(api.focusActiveCell).toHaveBeenCalledTimes(1);

    // The arrival is spent: a later arrow key on the caption is the grid's own again.
    caption.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    expect(api.focusActiveCell).toHaveBeenCalledTimes(1);
  });

  it('spends the arrival when focus leaves the caption first', () => {
    const { root, caption, api, apiRef } = setUp();
    landOnCell([['cell', 'RSK-0002.riskOwner']], rows, apiRef, root);
    document.getElementById('before')!.focus();
    caption.focus();
    caption.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    expect(api.focusActiveCell).not.toHaveBeenCalled();
  });

  it('does nothing without a cell to land on, or before the grid is there', () => {
    const { root, api, apiRef } = setUp();
    landOnCell([['changes', '1']], rows, apiRef, root);
    landOnCell([['cell', 'RSK-0003.riskOwner']], rows, apiRef, root);
    landOnCell([['cell', 'RSK-0002.riskOwner']], rows, { current: null }, root);
    landOnCell([['cell', 'RSK-0002.riskOwner']], rows, apiRef, null);
    expect(api.setFocusedCell).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(document.body);
  });
});
