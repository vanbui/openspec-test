import { afterEach, describe, expect, it, vi } from 'vitest';

import { confirmAiToast, curationRefusalMessage, curationToast, curationUndoneToast } from './risk-table-bulk-copy';
import { persistChangeSet, restoreChangeSet } from './risk-table-session';
import {
  addNewRow,
  aiProposedCells,
  duplicateRow,
  removeNewRow,
  riskTableLeaveCopy,
  rowsWithUnsavedChanges,
  selectedRowIds,
  selectionCells,
  undoLabels,
  unsavedSelectionLine,
  announcement,
  applyCellEdits,
  applyCellErrors,
  applyConflicts,
  changeSetToRequest,
  conflictCount,
  deriveStageRating,
  errorCount,
  keepAllMine,
  keepMine,
  takeAllTheirs,
  takeTheirs,
  type ChangeSet,
  changedCellCount,
  changedRowCount,
  clearCells,
  emptyChangeSet,
  fillSelection,
  gridKeyAction,
  pushUndo,
  redoChange,
  undoChange,
  type GridKeyAction,
  type GridKeyInput,
} from './risk-table-domain';
import { inverseOfSavedBatch, saveToastText, withoutSavedEdits } from './risk-table-save-outcome';

const key = (name: string, modifiers: Partial<Omit<GridKeyInput, 'key'>> = {}): GridKeyInput => ({
  key: name,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...modifiers,
});

const browsing = { editing: false, editable: true };
const editing = { editing: true, editable: true };
const readOnly = { editing: false, editable: false };

/*
 * 18-UI-SPEC §2.5's keymap, one case per row: what each key does while not editing and while editing. `metaKey` stands
 * for Ctrl on Apple devices (X-7).
 */
const KEY_ROWS: readonly { row: string; input: GridKeyInput; notEditing: GridKeyAction; whileEditing: GridKeyAction }[] = [
  { row: 'ArrowUp', input: key('ArrowUp'), notEditing: 'move-up', whileEditing: 'none' },
  { row: 'ArrowDown', input: key('ArrowDown'), notEditing: 'move-down', whileEditing: 'none' },
  { row: 'ArrowLeft', input: key('ArrowLeft'), notEditing: 'move-left', whileEditing: 'none' },
  { row: 'ArrowRight', input: key('ArrowRight'), notEditing: 'move-right', whileEditing: 'none' },
  { row: 'Home', input: key('Home'), notEditing: 'row-start', whileEditing: 'none' },
  { row: 'End', input: key('End'), notEditing: 'row-end', whileEditing: 'none' },
  { row: 'Ctrl+Home', input: key('Home', { ctrlKey: true }), notEditing: 'grid-start', whileEditing: 'none' },
  { row: 'Ctrl+End', input: key('End', { ctrlKey: true }), notEditing: 'grid-end', whileEditing: 'none' },
  { row: 'Page Up', input: key('PageUp'), notEditing: 'page-up', whileEditing: 'none' },
  { row: 'Page Down', input: key('PageDown'), notEditing: 'page-down', whileEditing: 'none' },
  { row: 'Enter', input: key('Enter'), notEditing: 'edit', whileEditing: 'commit-down' },
  { row: 'F2', input: key('F2'), notEditing: 'edit', whileEditing: 'none' },
  { row: 'Shift+Enter (a line break in long text)', input: key('Enter', { shiftKey: true }), notEditing: 'none', whileEditing: 'none' },
  { row: 'a printable character', input: key('k'), notEditing: 'edit-replace', whileEditing: 'none' },
  { row: 'Escape', input: key('Escape'), notEditing: 'cancel', whileEditing: 'cancel' },
  { row: 'Tab', input: key('Tab'), notEditing: 'leave', whileEditing: 'commit-right' },
  { row: 'Shift+Tab', input: key('Tab', { shiftKey: true }), notEditing: 'leave', whileEditing: 'commit-left' },
  { row: 'Ctrl+Enter', input: key('Enter', { ctrlKey: true }), notEditing: 'none', whileEditing: 'commit-fill' },
  { row: 'Shift+ArrowUp', input: key('ArrowUp', { shiftKey: true }), notEditing: 'extend-up', whileEditing: 'none' },
  { row: 'Shift+ArrowDown', input: key('ArrowDown', { shiftKey: true }), notEditing: 'extend-down', whileEditing: 'none' },
  { row: 'Shift+ArrowLeft', input: key('ArrowLeft', { shiftKey: true }), notEditing: 'extend-left', whileEditing: 'none' },
  { row: 'Shift+ArrowRight', input: key('ArrowRight', { shiftKey: true }), notEditing: 'extend-right', whileEditing: 'none' },
  { row: 'Shift+Space', input: key(' ', { shiftKey: true }), notEditing: 'select-row', whileEditing: 'none' },
  { row: 'Ctrl+Space', input: key(' ', { ctrlKey: true }), notEditing: 'select-column', whileEditing: 'none' },
  { row: 'Ctrl+A', input: key('a', { ctrlKey: true }), notEditing: 'select-all', whileEditing: 'none' },
  { row: 'Ctrl+C', input: key('c', { ctrlKey: true }), notEditing: 'copy', whileEditing: 'none' },
  { row: 'Ctrl+X', input: key('x', { ctrlKey: true }), notEditing: 'cut', whileEditing: 'none' },
  { row: 'Ctrl+V', input: key('v', { ctrlKey: true }), notEditing: 'paste', whileEditing: 'none' },
  { row: 'Delete', input: key('Delete'), notEditing: 'clear', whileEditing: 'none' },
  { row: 'Backspace', input: key('Backspace'), notEditing: 'clear', whileEditing: 'none' },
  { row: 'Ctrl+Z', input: key('z', { ctrlKey: true }), notEditing: 'undo', whileEditing: 'none' },
  { row: 'Ctrl+Y', input: key('y', { ctrlKey: true }), notEditing: 'redo', whileEditing: 'none' },
  { row: 'Ctrl+Shift+Z', input: key('Z', { ctrlKey: true, shiftKey: true }), notEditing: 'redo', whileEditing: 'none' },
  { row: 'Ctrl+S', input: key('s', { ctrlKey: true }), notEditing: 'save', whileEditing: 'save' },
  { row: 'Shift+F10', input: key('F10', { shiftKey: true }), notEditing: 'cell-menu', whileEditing: 'none' },
  { row: 'the context-menu key', input: key('ContextMenu'), notEditing: 'cell-menu', whileEditing: 'none' },
  { row: 'Alt+ArrowDown', input: key('ArrowDown', { altKey: true }), notEditing: 'column-menu', whileEditing: 'none' },
  { row: '?', input: key('?', { shiftKey: true }), notEditing: 'shortcuts', whileEditing: 'none' },
];

describe('gridKeyAction: UI-SPEC §2.5, row by row', () => {
  for (const { row, input, notEditing, whileEditing } of KEY_ROWS) {
    it(`maps ${row} to ${notEditing} when not editing and ${whileEditing} while editing`, () => {
      expect(gridKeyAction(input, browsing)).toBe(notEditing);
      expect(gridKeyAction(input, editing)).toBe(whileEditing);
    });
  }

  it('reads Meta as Ctrl on Apple devices (X-7)', () => {
    expect(gridKeyAction(key('Home', { metaKey: true }), browsing)).toBe('grid-start');
    expect(gridKeyAction(key('a', { metaKey: true }), browsing)).toBe('select-all');
    expect(gridKeyAction(key('z', { metaKey: true }), browsing)).toBe('undo');
    expect(gridKeyAction(key('Z', { metaKey: true, shiftKey: true }), browsing)).toBe('redo');
    expect(gridKeyAction(key('Enter', { metaKey: true }), editing)).toBe('commit-fill');
  });

  it('refuses the edit, clear, cut and paste keys with the read-only line, and keeps navigation, selection and copy', () => {
    for (const input of [key('Enter'), key('F2'), key('k'), key('Delete'), key('Backspace'), key('x', { ctrlKey: true }), key('v', { ctrlKey: true })]) {
      expect(gridKeyAction(input, readOnly)).toBe('read-only');
    }
    expect(gridKeyAction(key('ArrowDown'), readOnly)).toBe('move-down');
    expect(gridKeyAction(key('End', { ctrlKey: true }), readOnly)).toBe('grid-end');
    expect(gridKeyAction(key('ArrowDown', { shiftKey: true }), readOnly)).toBe('extend-down');
    expect(gridKeyAction(key('a', { ctrlKey: true }), readOnly)).toBe('select-all');
    expect(gridKeyAction(key('c', { ctrlKey: true }), readOnly)).toBe('copy');
    expect(gridKeyAction(key('Tab'), readOnly)).toBe('leave');
  });
});

const cells = [
  { rowId: 'r1', field: 'treatmentStatus', current: 'Not Started' },
  { rowId: 'r2', field: 'treatmentStatus', current: 'Not Started' },
  { rowId: 'r3', field: 'treatmentStatus', current: 'Complete' },
];

describe('fill and clear (D-16)', () => {
  it('fills every editable selected cell of the column and skips the read-only ones', () => {
    const { set, filled, skipped } = fillSelection(emptyChangeSet('a1'), {
      field: 'treatmentStatus',
      value: 'In Progress',
      label: 'In Progress',
      cells,
      isEditable: (cell) => cell.rowId !== 'r3',
    });
    expect(filled).toBe(2);
    expect(skipped).toBe(1);
    expect(set.edits).toEqual({
      r1: { treatmentStatus: { value: 'In Progress', base: 'Not Started', label: 'In Progress' } },
      r2: { treatmentStatus: { value: 'In Progress', base: 'Not Started', label: 'In Progress' } },
    });
    expect(changedCellCount(set)).toBe(2);
    expect(changedRowCount(set)).toBe(2);
  });

  it('clears the editable cells, reporting the read-only ones it skipped', () => {
    const { set, cleared, skipped } = clearCells(emptyChangeSet('a1'), {
      cells: [...cells, { rowId: 'r1', field: 'riskStatement', current: 'Statement' }],
      isEditable: (cell) => cell.rowId !== 'r3',
    });
    expect(cleared).toBe(3);
    expect(skipped).toBe(1);
    expect(set.edits.r1).toEqual({
      treatmentStatus: { value: null, base: 'Not Started', label: null },
      riskStatement: { value: null, base: 'Statement', label: null },
    });
    expect(set.edits.r3).toBeUndefined();
  });

  it('removes a cell from the change set when a fill sets it back to its stored value', () => {
    const edited = applyCellEdits(emptyChangeSet('a1'), [{ rowId: 'r3', field: 'treatmentStatus', value: 'Overdue', current: 'Complete', label: 'Overdue' }]);
    const { set } = fillSelection(edited, { field: 'treatmentStatus', value: 'Complete', label: 'Complete', cells: [cells[2]!], isEditable: () => true });
    expect(set.edits).toEqual({});
  });
});

describe('undo and redo (§3.3)', () => {
  it('undoes and redoes each step by its name, and a new step empties the redo list', () => {
    const empty = emptyChangeSet('a1');
    const filled = fillSelection(empty, { field: 'treatmentStatus', value: 'In Progress', label: 'In Progress', cells, isEditable: () => true }).set;
    let stack = pushUndo({ past: [], future: [] }, { label: 'the fill of Treatment status', before: empty, after: filled });

    const undone = undoChange(stack)!;
    expect(undone.step.label).toBe('the fill of Treatment status');
    expect(undone.set).toBe(empty);
    stack = undone.stack;
    expect(stack.past).toHaveLength(0);
    expect(stack.future).toHaveLength(1);

    const redone = redoChange(stack)!;
    expect(redone.set).toBe(filled);
    expect(redone.stack.past).toHaveLength(1);
    expect(redone.stack.future).toHaveLength(0);

    const pushed = pushUndo(undone.stack, { label: 'the clear of 2 cells', before: empty, after: filled });
    expect(pushed.future).toHaveLength(0);
    expect(undoChange({ past: [], future: [] })).toBeNull();
    expect(redoChange({ past: [], future: [] })).toBeNull();
  });
});

describe('announcements (§2.5, written plurals)', () => {
  it('reads each event exactly as §2.5 writes it', () => {
    expect(announcement({ kind: 'edit-committed', column: 'Risk statement', riskNumber: 'RSK-0001', value: 'New statement', unsaved: 1 }))
      .toBe('Risk statement for RSK-0001 set to New statement. 1 unsaved change.');
    expect(announcement({ kind: 'edit-committed', column: 'Risk statement', riskNumber: 'RSK-0001', value: 'New statement', unsaved: 3 }))
      .toBe('Risk statement for RSK-0001 set to New statement. 3 unsaved changes.');
    expect(announcement({ kind: 'fill', column: 'Treatment status', cells: 2 })).toBe('Filled 2 cells in Treatment status.');
    expect(announcement({ kind: 'fill', column: 'Treatment status', cells: 1 })).toBe('Filled 1 cell in Treatment status.');
    expect(announcement({ kind: 'clear', cells: 3, skipped: 0 })).toBe('Cleared 3 cells.');
    expect(announcement({ kind: 'clear', cells: 2, skipped: 1 })).toBe('Cleared 2 cells. 1 read-only cell skipped.');
    expect(announcement({ kind: 'clear', cells: 1, skipped: 2 })).toBe('Cleared 1 cell. 2 read-only cells skipped.');
    expect(announcement({ kind: 'range', rows: 3, columns: 1 })).toBe('3 rows by 1 column selected.');
    expect(announcement({ kind: 'range', rows: 1, columns: 4 })).toBe('1 row by 4 columns selected.');
    expect(announcement({ kind: 'copy', rows: 10, columns: 2 })).toBe('Copied 10 rows by 2 columns.');
    expect(announcement({ kind: 'cut', cells: 4 })).toBe('Cut 4 cells.');
    expect(announcement({ kind: 'undo', what: 'the fill of Treatment status' })).toBe('Undid the fill of Treatment status.');
    expect(announcement({ kind: 'redo', what: 'the fill of Treatment status' })).toBe('Redid the fill of Treatment status.');
    expect(announcement({ kind: 'saving', changes: 30 })).toBe('Saving 30 changes…');
    expect(announcement({ kind: 'saved', changes: 30 })).toBe('Saved 30 changes.');
    expect(announcement({ kind: 'attention', cells: 1 })).toBe('1 cell needs attention.');
    expect(announcement({ kind: 'attention', cells: 2 })).toBe('2 cells need attention.');
    expect(announcement({ kind: 'conflicts', changes: 1 })).toBe('1 change conflicts with newer saves.');
    expect(announcement({ kind: 'conflicts', changes: 2 })).toBe('2 changes conflict with newer saves.');
    expect(announcement({ kind: 'read-only' })).toBe('These risks are read-only, so nothing changed.');
  });
});

/* ---- 18-11: the save, conflicts and invalid cells (§3.4, §3.5; D-13 to D-15) ---- */

const stored = (fields: Record<string, unknown> = {}) => ({
  documentId: 'risk-1',
  riskNumber: 'RSK-0001',
  riskStatement: 'Original statement',
  inherentLikelihood: 'Likely',
  highestInherentConsequence: 'Major',
  inherentRating: 'Critical',
  inherentRatingOverrideReason: 'Board accepted the exposure',
  residualRating: 'Moderate',
  residualRatingOverrideReason: null,
  ...fields,
});

function edited(): ChangeSet {
  return applyCellEdits(emptyChangeSet('a1'), [
    { rowId: 'risk-1', field: 'inherentLikelihood', value: 'Possible', current: 'Likely', label: 'Possible' },
    { rowId: 'risk-1', field: 'riskStatement', value: 'A sharper statement', current: 'Original statement', label: null },
  ]);
}

const conflict = (fields: Partial<{ field: string; base: string | null; current: string | null }> = {}) => ({
  riskId: 'risk-1',
  field: 'inherentLikelihood',
  base: 'Likely',
  current: 'Unlikely',
  changedBy: { documentId: 'user-bob', displayName: 'Bob Doe' },
  changedAt: '2026-11-21T03:15:00.000Z',
  ...fields,
});

describe('changeSetToRequest and the save’s Undo (D-13, D-15)', () => {
  it('sends each edited field with its base, and an edited stage’s rating and override reason bases when the reason is set', () => {
    expect(changeSetToRequest(edited(), [stored()])).toEqual({
      updates: [{
        riskId: 'risk-1',
        fields: { inherentLikelihood: 'Possible', riskStatement: 'A sharper statement' },
        bases: { inherentLikelihood: 'Likely', riskStatement: 'Original statement', inherentRating: 'Critical', inherentRatingOverrideReason: 'Board accepted the exposure' },
      }],
      creates: [],
      controls: [],
    });
    // No reason on the stage: only the edited field's base.
    const statementOnly = applyCellEdits(emptyChangeSet('a1'), [{ rowId: 'risk-1', field: 'residualRating', value: 'High', current: 'Moderate', label: 'High' }]);
    expect(changeSetToRequest(statementOnly, [stored()]).updates[0]?.bases).toEqual({ residualRating: 'Moderate' });
  });

  it('inverts a saved batch’s updates with the saved values as bases, and leaves created risks alone', () => {
    const result = {
      changed: true,
      updated: [{ riskId: 'risk-1', fields: ['riskStatement', 'inherentRatingOverrideReason'] }],
      created: [{ key: 'new-1', riskId: 'risk-9', riskNumber: 'RSK-0009' }],
      controls: [],
      risks: [stored({ riskStatement: 'A sharper statement', inherentRatingOverrideReason: null })],
    };
    expect(inverseOfSavedBatch(result, [stored()])).toEqual({
      updates: [{
        riskId: 'risk-1',
        fields: { riskStatement: 'Original statement', inherentRatingOverrideReason: 'Board accepted the exposure' },
        bases: { riskStatement: 'A sharper statement', inherentRatingOverrideReason: null },
      }],
      creates: [],
      controls: [],
    });
    expect(inverseOfSavedBatch({ ...result, updated: [] }, [stored()])).toBeNull();
  });

  it('counts the toast from the cells the save changed of those sent, with the created risks line', () => {
    const body = changeSetToRequest(edited(), [stored()]);
    const result = { changed: true, updated: [{ riskId: 'risk-1', fields: ['riskStatement', 'inherentRating'] }], created: [], controls: [], risks: [] };
    expect(saveToastText(result, body)).toEqual({ text: 'Saved 1 change to 1 risk.', detail: null, controlsDetail: null, changes: 1 });
    const created = [{ key: 'a', riskId: 'r-a', riskNumber: 'RSK-0010' }, { key: 'b', riskId: 'r-b', riskNumber: 'RSK-0011' }];
    expect(saveToastText({ ...result, created }, body)).toEqual({
      text: 'Saved 3 changes to 3 risks.',
      detail: '2 new risks stay if you undo. Withdraw them from their detail sheet if needed.',
      controlsDetail: null,
      changes: 3,
    });
    expect(saveToastText({ ...result, created: created.slice(0, 1) }, body).detail).toBe('1 new risk stays if you undo. Withdraw it from its detail sheet if needed.');
  });

  it('keeps an edit made while the save was in flight, and drops what the save carried', () => {
    const sent = edited();
    const later = applyCellEdits(sent, [{ rowId: 'risk-1', field: 'comments', value: 'Typed during the save', current: null, label: null }]);
    expect(withoutSavedEdits(later, sent, { created: [], risks: [] }).edits).toEqual({ 'risk-1': { comments: { value: 'Typed during the save', base: null, label: null } } });
  });
});

describe('conflicts: Keep mine and Take theirs (§3.5; D-14; X-56)', () => {
  it('marks each conflicting cell and keeps every change', () => {
    const set = applyConflicts(edited(), [conflict()]);
    expect(conflictCount(set)).toBe(1);
    expect(set.conflicts?.['risk-1']?.inherentLikelihood).toEqual({ base: 'Likely', current: 'Unlikely', changedBy: 'Bob Doe', changedAt: '2026-11-21T03:15:00.000Z' });
    expect(changedCellCount(set)).toBe(2);
  });

  it('Keep mine rebases the edit on the current value and keeps it unsaved; Take theirs drops it and shows theirs', () => {
    const set = applyConflicts(edited(), [conflict()]);
    const mine = keepMine(set, { rowId: 'risk-1', field: 'inherentLikelihood' });
    expect(mine.edits['risk-1']?.inherentLikelihood).toEqual({ value: 'Possible', base: 'Unlikely', label: 'Possible' });
    expect(conflictCount(mine)).toBe(0);
    expect(changeSetToRequest(mine, [stored()]).updates[0]?.bases.inherentLikelihood).toBe('Unlikely');

    const theirs = takeTheirs(set, { rowId: 'risk-1', field: 'inherentLikelihood' });
    expect(theirs.edits['risk-1']?.inherentLikelihood).toBeUndefined();
    expect(theirs.rebased?.['risk-1']?.inherentLikelihood).toBe('Unlikely');
    expect(conflictCount(theirs)).toBe(0);
    expect(changedCellCount(theirs)).toBe(1);
  });

  it('Keep mine on a value equal to theirs leaves nothing to save; a base-only conflict rebases that base', () => {
    const same = keepMine(applyConflicts(edited(), [conflict({ current: 'Possible' })]), { rowId: 'risk-1', field: 'inherentLikelihood' });
    expect(same.edits['risk-1']?.inherentLikelihood).toBeUndefined();
    const baseOnly = applyConflicts(edited(), [conflict({ field: 'inherentRatingOverrideReason', base: 'Board accepted the exposure', current: 'Board accepted it again' })]);
    const rebased = takeTheirs(baseOnly, { rowId: 'risk-1', field: 'inherentRatingOverrideReason' });
    expect(changeSetToRequest(rebased, [stored()]).updates[0]?.bases.inherentRatingOverrideReason).toBe('Board accepted it again');
  });

  it('Keep all mine and Take all theirs settle every conflict at once', () => {
    const set = applyConflicts(edited(), [conflict(), conflict({ field: 'riskStatement', base: 'Original statement', current: 'Their statement' })]);
    expect(conflictCount(set)).toBe(2);
    const mine = keepAllMine(set);
    expect(conflictCount(mine)).toBe(0);
    expect(changedCellCount(mine)).toBe(2);
    const theirs = takeAllTheirs(set);
    expect(conflictCount(theirs)).toBe(0);
    expect(changedCellCount(theirs)).toBe(0);
  });
});

describe('invalid cells (§3.4; X1)', () => {
  it('marks each invalid cell with its reason, a new row by its key, and clears a cell’s mark when it is edited again', () => {
    const set = applyCellErrors(edited(), [
      { riskId: 'risk-1', field: 'riskStatement', reason: 'VALUE_REQUIRED' },
      { riskId: 'risk-1', field: 'inherentLikelihood', reason: 'SCALE_VALUE_INVALID' },
      { newRowKey: 'new-1', field: 'riskStatement', reason: 'VALUE_REQUIRED' },
    ]);
    expect(errorCount(set)).toBe(3);
    expect(set.errors?.['risk-1']?.riskStatement).toBe('VALUE_REQUIRED');
    expect(changedCellCount(set)).toBe(2);
    const fixed = applyCellEdits(set, [{ rowId: 'risk-1', field: 'riskStatement', value: 'Fixed', current: 'Original statement', label: null }]);
    expect(errorCount(fixed)).toBe(2);
    expect(fixed.errors?.['risk-1']?.riskStatement).toBeUndefined();
  });
});

describe('deriveStageRating (D-20; the served scale)', () => {
  const scale = {
    likelihoods: [{ label: 'Unlikely', score: 2 }, { label: 'Likely', score: 4 }],
    consequences: [{ label: 'Major', score: 4 }],
    bands: [{ rating: 'Moderate', minScore: 1, maxScore: 9 }, { rating: 'High', minScore: 10, maxScore: 19 }],
  };
  it('derives the band of likelihood times consequence, or null off the scale', () => {
    expect(deriveStageRating(scale, 'Likely', 'Major')).toBe('High');
    expect(deriveStageRating(scale, 'Unlikely', 'Major')).toBe('Moderate');
    expect(deriveStageRating(scale, 'Rare', 'Major')).toBeNull();
    expect(deriveStageRating(null, 'Likely', 'Major')).toBeNull();
  });
});

describe('rows: Add row, Duplicate and Remove new row (§3.7; D-16)', () => {
  it('adds an empty row keyed new-{n}, counted as one change and one risk however many of its cells are typed', () => {
    const first = addNewRow(emptyChangeSet('a1'));
    expect(first.key).toBe('new-1');
    const second = addNewRow(first.set);
    expect(second.key).toBe('new-2');
    const typed = applyCellEdits(second.set, [
      { rowId: 'new-1', field: 'riskStatement', value: 'A new statement', current: null, label: null },
      { rowId: 'new-1', field: 'riskCategory', value: 'Operational', current: null, label: null },
    ]);
    expect(changedCellCount(typed)).toBe(2);
    expect(changedRowCount(typed)).toBe(2);
  });

  it('saves a new row’s typed cells as its create, never as an update', () => {
    const { set } = addNewRow(emptyChangeSet('a1'));
    const typed = applyCellEdits(set, [{ rowId: 'new-1', field: 'riskStatement', value: 'A new statement', current: null, label: null }]);
    expect(changeSetToRequest(typed, [stored()])).toEqual({
      updates: [],
      creates: [{ key: 'new-1', fields: { riskStatement: 'A new statement' } }],
      controls: [],
    });
  });

  it('duplicates one row’s fields into a new row, never its number, controls or AI provenance, an unsaved edit winning', () => {
    const source = stored({ controlImplementations: [{ documentId: 'ci-1' }], aiProvenance: { runId: 'run-1' }, riskCategory: 'Operational' });
    const withEdit = applyCellEdits(emptyChangeSet('a1'), [{ rowId: 'risk-1', field: 'riskCategory', value: 'Technology', current: 'Operational', label: null }]);
    const { set, key } = duplicateRow(withEdit, source, ['riskStatement', 'riskCategory', 'inherentLikelihood']);
    expect(key).toBe('new-1');
    expect(set.newRows).toEqual([{ key: 'new-1', fields: { riskStatement: 'Original statement', riskCategory: 'Technology', inherentLikelihood: 'Likely' } }]);
    expect(JSON.stringify(set.newRows)).not.toMatch(/RSK-0001|ci-1|run-1/);
  });

  it('removes an unsaved new row with its typed cells, its controls and its marks', () => {
    const { set } = addNewRow(emptyChangeSet('a1'));
    const typed = applyCellErrors(applyCellEdits(set, [{ rowId: 'new-1', field: 'riskStatement', value: 'Typed', current: null, label: null }]), [{ newRowKey: 'new-1', field: 'riskStatement', reason: 'VALUE_REQUIRED' }]);
    const removed = removeNewRow({ ...typed, controls: [{ rowId: 'new-1', controlId: 'c-1', label: 'CTL-1' }] }, 'new-1');
    expect(removed.newRows).toEqual([]);
    expect(removed.edits).toEqual({});
    expect(removed.controls ?? []).toEqual([]);
    expect(errorCount(removed)).toBe(0);
    expect(changedCellCount(removed)).toBe(0);
  });

  it('names each row step for the announcements (§3.3)', () => {
    expect(undoLabels.addRow()).toBe('the new row');
    expect(undoLabels.duplicate('RSK-0001')).toBe('the duplicate of RSK-0001');
    expect(undoLabels.removeRow()).toBe('the removal of the new row');
  });
});

describe('the selection group (§3.2)', () => {
  const rowIds = ['r1', 'r2', 'r3', 'r4'];
  const columnIds = ['riskNumber', 'riskStatement', 'treatmentStatus'];
  const range = (anchorRowId: string, anchorColumnId: string, focusRowId: string, focusColumnId: string, operation?: 'exclude') => ({ anchorRowId, anchorColumnId, focusRowId, focusColumnId, ...(operation ? { operation } : {}) });

  it('reads the cells and rows a selection covers, in display order, less its excluded ranges', () => {
    const cells = selectionCells([range('r3', 'riskStatement', 'r1', 'treatmentStatus'), range('r2', 'treatmentStatus', 'r2', 'treatmentStatus', 'exclude')], rowIds, columnIds);
    expect(cells).toEqual([
      { rowId: 'r1', columnId: 'riskStatement' }, { rowId: 'r1', columnId: 'treatmentStatus' },
      { rowId: 'r2', columnId: 'riskStatement' },
      { rowId: 'r3', columnId: 'riskStatement' }, { rowId: 'r3', columnId: 'treatmentStatus' },
    ]);
    expect(selectedRowIds(cells)).toEqual(['r1', 'r2', 'r3']);
    expect(selectionCells([range('gone', 'riskStatement', 'r1', 'riskStatement')], rowIds, columnIds)).toEqual([]);
  });

  it('names the selected risks with unsaved changes, so withdrawing is replaced by its line', () => {
    const set = { ...applyCellEdits(emptyChangeSet('a1'), [{ rowId: 'r1', field: 'riskStatement', value: 'New', current: 'Old', label: null }]), controls: [{ rowId: 'r3', controlId: 'c-1', label: 'CTL-1' }] };
    expect(rowsWithUnsavedChanges(set, ['r1', 'r2', 'r3'])).toEqual(['r1', 'r3']);
    expect(unsavedSelectionLine(['RSK-0001'])).toBe('Save or discard the changes to RSK-0001 first.');
    expect(unsavedSelectionLine(['RSK-0001', 'RSK-0003'])).toBe('Save or discard the changes to RSK-0001 and RSK-0003 first.');
    expect(unsavedSelectionLine(['RSK-0001', 'RSK-0002', 'RSK-0003'])).toBe('Save or discard the changes to RSK-0001, RSK-0002 and RSK-0003 first.');
  });

  it('counts the selected AI-proposed cells by risk, never one already confirmed, edited or holding an unsaved change', () => {
    const provenance = (fields: { field: string; state: 'proposed' | 'accepted' | 'edited' }[]) => ({ fields });
    const rows = [
      { documentId: 'r1', aiProvenance: provenance([{ field: 'riskStatement', state: 'proposed' }, { field: 'treatmentStatus', state: 'accepted' }]) },
      { documentId: 'r2', aiProvenance: provenance([{ field: 'riskStatement', state: 'proposed' }, { field: 'treatmentStatus', state: 'proposed' }]) },
      { documentId: 'r3', aiProvenance: null },
    ];
    const set = applyCellEdits(emptyChangeSet('a1'), [{ rowId: 'r2', field: 'treatmentStatus', value: 'Complete', current: null, label: null }]);
    const cells = ['r1', 'r2', 'r3'].flatMap((rowId) => ['riskStatement', 'treatmentStatus'].map((field) => ({ rowId, field })));
    expect(aiProposedCells(rows, cells, set)).toEqual([{ riskId: 'r1', fields: ['riskStatement'] }, { riskId: 'r2', fields: ['riskStatement'] }]);
  });
});

describe('kept changes: session storage and the leave warning (§1.1, §3.1; D-12)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.sessionStorage.clear();
  });

  const typed = () => {
    const { set } = addNewRow(applyCellEdits(emptyChangeSet('a1'), [
      { rowId: 'r1', field: 'riskStatement', value: 'Kept', current: 'Old', label: null },
      { rowId: 'gone', field: 'riskStatement', value: 'Lost', current: 'Old', label: null },
      { rowId: 'gone', field: 'comments', value: 'Lost too', current: null, label: null },
    ]));
    return { ...set, controls: [{ rowId: 'r1', controlId: 'c-1', label: 'CTL-1' }] };
  };

  it('keeps the change set for this person and assessment, and restores it with the rows that still exist', () => {
    persistChangeSet(typed(), 'owner-a');
    expect(window.sessionStorage.getItem('csrm-draft:risk-table-changes:owner-a:a1')).not.toBeNull();
    const restored = restoreChangeSet('owner-a', { assessmentId: 'a1', rowIds: ['r1', 'r2'] });
    expect(restored?.set.edits).toEqual({ r1: { riskStatement: { value: 'Kept', base: 'Old', label: null } } });
    expect(restored?.set.newRows).toEqual([{ key: 'new-1', fields: {} }]);
    expect(restored?.set.controls).toEqual([{ rowId: 'r1', controlId: 'c-1', label: 'CTL-1' }]);
    expect(restored?.dropped).toBe(2);
    expect(restored?.message).toBe('2 unsaved changes weren’t restored, because their risks are no longer in this assessment.');
    expect(restoreChangeSet('owner-b', { assessmentId: 'a1', rowIds: ['r1'] })).toBeNull();
  });

  it('announces one dropped change in the singular, and nothing when every row still exists', () => {
    const one = applyCellEdits(emptyChangeSet('a1'), [{ rowId: 'gone', field: 'riskStatement', value: 'Lost', current: 'Old', label: null }]);
    persistChangeSet(one, 'owner-a');
    expect(restoreChangeSet('owner-a', { assessmentId: 'a1', rowIds: ['r1'] })?.message).toBe('1 unsaved change wasn’t restored, because its risk is no longer in this assessment.');
    persistChangeSet(typed(), 'owner-a');
    expect(restoreChangeSet('owner-a', { assessmentId: 'a1', rowIds: ['r1', 'gone'] })?.message).toBeNull();
  });

  it('clears the kept set once it is empty, and restores nothing from another assessment or a malformed value', () => {
    persistChangeSet(typed(), 'owner-a');
    persistChangeSet(emptyChangeSet('a1'), 'owner-a');
    expect(window.sessionStorage.getItem('csrm-draft:risk-table-changes:owner-a:a1')).toBeNull();
    window.sessionStorage.setItem('csrm-draft:risk-table-changes:owner-a:a1', JSON.stringify({ ...typed(), assessmentId: 'a2' }));
    expect(restoreChangeSet('owner-a', { assessmentId: 'a1', rowIds: ['r1'] })).toBeNull();
    window.sessionStorage.setItem('csrm-draft:risk-table-changes:owner-a:a1', '{not json');
    expect(restoreChangeSet('owner-a', { assessmentId: 'a1', rowIds: ['r1'] })).toBeNull();
    window.sessionStorage.setItem('csrm-draft:risk-table-changes:owner-a:a1', JSON.stringify({ schemaVersion: 1, assessmentId: 'a1', edits: { r1: { riskStatement: { value: 4, base: 'Old' } } }, newRows: [] }));
    expect(restoreChangeSet('owner-a', { assessmentId: 'a1', rowIds: ['r1'] })).toBeNull();
  });

  it('falls back to memory when the storage throws: nothing fails and nothing is restored', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError'); });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('SecurityError'); });
    expect(() => persistChangeSet(typed(), 'owner-a')).not.toThrow();
    expect(restoreChangeSet('owner-a', { assessmentId: 'a1', rowIds: ['r1'] })).toBeNull();
  });

  it('warns on leaving the record in 10 §6.3’s dialog, in §1.1’s words', () => {
    expect(riskTableLeaveCopy(1)).toEqual({
      title: 'Leave this assessment?',
      description: 'You have 1 unsaved change to risks. If you leave now, they’ll be lost.',
      cancelLabel: 'Keep editing',
      confirmLabel: 'Leave assessment',
      pendingLabel: 'Leaving page…',
    });
    expect(riskTableLeaveCopy(3).description).toBe('You have 3 unsaved changes to risks. If you leave now, they’ll be lost.');
  });
});

describe('the bar’s bulk acts’ toasts (18-UI-SPEC pilot amendment 18)', () => {
  it('reads one selected risk exactly as Phase 16’s single-risk copy', () => {
    expect(curationToast({ act: 'withdraw', selected: [{ documentId: 'r1', riskNumber: 'RSK-0001' }], applied: ['r1'] })).toEqual({ text: 'RSK-0001 withdrawn.', detail: null, undoable: true });
    expect(curationToast({ act: 'reinstate', selected: [{ documentId: 'r1', riskNumber: 'RSK-0001' }], applied: ['r1'] }).text).toBe('RSK-0001 reinstated.');
    expect(curationToast({ act: 'withdraw', selected: [{ documentId: 'r1', riskNumber: 'RSK-0001' }], applied: [] })).toEqual({ text: 'RSK-0001 was already withdrawn. Your reason wasn’t recorded.', detail: null, undoable: false });
    expect(curationUndoneToast('withdraw', ['RSK-0001'])).toBe('Withdrawal undone. RSK-0001 is back in the assessment.');
    expect(curationUndoneToast('reinstate', ['RSK-0001'])).toBe('Reinstatement undone. RSK-0001 is withdrawn again.');
  });

  const three = [{ documentId: 'r1', riskNumber: 'RSK-0001' }, { documentId: 'r2', riskNumber: 'RSK-0002' }, { documentId: 'r3', riskNumber: 'RSK-0003' }];

  it('reads two or more in amendment 18’s plural forms, with Undo', () => {
    expect(curationToast({ act: 'withdraw', selected: three, applied: ['r1', 'r2', 'r3'] })).toEqual({ text: '3 risks withdrawn.', detail: null, undoable: true });
    expect(curationToast({ act: 'reinstate', selected: three, applied: ['r1', 'r2', 'r3'] }).text).toBe('3 risks reinstated.');
    expect(curationUndoneToast('withdraw', ['RSK-0001', 'RSK-0002', 'RSK-0003'])).toBe('Withdrawal undone. 3 risks are back in the assessment.');
    expect(curationUndoneToast('reinstate', ['RSK-0001', 'RSK-0002'])).toBe('Reinstatement undone. 2 risks are withdrawn again.');
  });

  it('names the risks that changed when part of the batch was already in the target state, and offers no Undo when all were', () => {
    expect(curationToast({ act: 'withdraw', selected: three, applied: ['r1', 'r2'] })).toEqual({ text: '2 risks withdrawn.', detail: '1 was already withdrawn, so your reason wasn’t recorded for it.', undoable: true });
    expect(curationToast({ act: 'reinstate', selected: three, applied: ['r1'] })).toEqual({ text: '1 risk reinstated.', detail: '2 were already reinstated, so your reason wasn’t recorded for them.', undoable: true });
    expect(curationToast({ act: 'withdraw', selected: three, applied: [] })).toEqual({ text: 'The 3 risks were already withdrawn. Your reason wasn’t recorded.', detail: null, undoable: false });
  });

  it('reads a refusal of several risks as family R only where its sentence names no single risk, else 16 :798’s fallback', () => {
    const fallback = 'This change can’t be made in the assessment’s current state.';
    expect(curationRefusalMessage({ kind: 'blocked', status: 409, reason: 'ASSESSMENT_NOT_MUTABLE', message: 'This assessment can no longer be changed, so the risk wasn’t withdrawn. Refresh the page to see its current state.' }, 3)).toBe(fallback);
    expect(curationRefusalMessage({ kind: 'blocked', status: 403, message: 'You can’t withdraw or reinstate risks on this assessment.' }, 3)).toBe('You can’t withdraw or reinstate risks on this assessment.');
    expect(curationRefusalMessage({ kind: 'field', status: 400, message: 'Keep the reason to 500 characters or fewer. It has 501.' }, 3)).toBe('Keep the reason to 500 characters or fewer. It has 501.');
    expect(curationRefusalMessage({ kind: 'blocked', status: 409, reason: 'ASSESSMENT_NOT_MUTABLE', message: 'One risk’s sentence.' }, 1)).toBe('One risk’s sentence.');
  });

  it('says how many AI values were confirmed', () => {
    expect(confirmAiToast(1)).toBe('1 AI value confirmed.');
    expect(confirmAiToast(2)).toBe('2 AI values confirmed.');
  });
});
