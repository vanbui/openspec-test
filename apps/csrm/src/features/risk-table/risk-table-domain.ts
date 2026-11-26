/*
 * The risk table's rules (18-UI-SPEC §2.5, §3.1, §3.3; D-12, D-16, D-17): the keymap, the change set held in memory and
 * the announcements. Pure and zod-free, so the grid's client module carries no schema code (08-13). It decides what a key
 * does, what a change set holds, which rows a selection covers and how rows are added; keeping the change set in the
 * session is risk-table-session.tsx's, which loads on demand (E-9).
 */

const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

/** A cell's value as the change set holds it: the field's text, or null for an empty field. */
export type CellValue = string | null;

/** A cell by its row's id and its column's key, never by A1 notation (18-UI-SPEC voice: cell references). */
export type CellRef = { rowId: string; columnKey: string };

/** One unsaved edit: the new value, the stored value it replaces, and the new value's display label. */
export type PendingEdit = { value: CellValue; base: CellValue; label: string | null };

/** The record's unsaved changes (§3.1): edits by row and field, and rows added in the table. */
export type ChangeSet = {
  schemaVersion: 1;
  assessmentId: string;
  edits: Readonly<Record<string, Readonly<Record<string, PendingEdit>>>>;
  newRows: readonly { key: string; fields: Readonly<Record<string, CellValue>> }[];
  /**
   * Bases taken from a conflict's current value for a field the change set sends as a base only (an edited stage's
   * rating or override reason): `Keep mine` and `Take theirs` rebase it (§3.5).
   */
  rebased?: Readonly<Record<string, Readonly<Record<string, StoredValue>>>>;
  /** Cells a save found stale (RISK_CHANGES_CONFLICT), by row and field, until kept or taken (§3.5). */
  conflicts?: Readonly<Record<string, Readonly<Record<string, CellConflict>>>>;
  /** Cells a save found invalid (RISK_CHANGES_INVALID), by row (or new row's key) and field, until edited again (§3.4). */
  errors?: Readonly<Record<string, Readonly<Record<string, CellErrorReason>>>>;
  /** Mitigation controls the control picker adds to a risk as planned (D-11), by the library control's id and its name. */
  controls?: readonly PendingControl[];
};

/** One control the table adds to a risk, as a planned mitigation control, on save. */
export type PendingControl = { readonly rowId: string; readonly controlId: string; readonly label: string };

/** One stale cell: the base the edit was made from, the value stored now, and who stored it and when, if recorded. */
export type CellConflict = { base: StoredValue; current: StoredValue; changedBy: string | null; changedAt: string | null };

/** RiskCellReason: why one cell is invalid (closed list; the transport's, erased at build). */
export type CellErrorReason =
  | 'SCALE_VALUE_INVALID' | 'RATING_SCALE_VALUES_REQUIRED' | 'RATING_OVERRIDE_REASON_REQUIRED' | 'DATE_INVALID' | 'VALUE_REQUIRED'
  | 'VALUE_TOO_LONG' | 'VALUE_NOT_ALLOWED' | 'RECORD_NOT_FOUND' | 'OWNER_NOT_ELIGIBLE' | 'OWNER_IS_ASSIGNED_ANALYST'
  | 'EXECUTIVE_APPROVER_NOT_ELIGIBLE' | 'EXECUTIVE_APPROVER_NOT_NEEDED' | 'DECISION_FIELD_NOT_WRITABLE' | 'CONTROL_ALREADY_ON_RISK';

/** One edit asked of the change set: the row, the field, the new value, the stored value and the new value's label. */
export type CellEdit = { rowId: string; field: string; value: CellValue; current: CellValue; label: string | null };

export function emptyChangeSet(assessmentId: string): ChangeSet {
  return { schemaVersion: 1, assessmentId, edits: {}, newRows: [] };
}

/**
 * Applies edits to the change set. An edit equal to the stored value removes that cell's entry, so reverting a cell by
 * hand removes its marker (§3.1: a value equal to the current value is not a change). The stored value a cell first
 * replaced stays its base however often it is edited.
 */
export function applyCellEdits(set: ChangeSet, edits: readonly CellEdit[]): ChangeSet {
  if (edits.length === 0) return set;
  const next: Record<string, Record<string, PendingEdit>> = {};
  for (const [rowId, fields] of Object.entries(set.edits)) next[rowId] = { ...fields };
  const errors = set.errors ? withoutMarks(set.errors, edits.map((edit) => ({ rowId: edit.rowId, field: edit.field }))) : undefined;
  for (const edit of edits) {
    const row = next[edit.rowId] ?? {};
    const base = row[edit.field]?.base ?? edit.current;
    if (sameValue(edit.value, base)) delete row[edit.field];
    else row[edit.field] = { value: edit.value, base, label: edit.label };
    if (Object.keys(row).length === 0) delete next[edit.rowId];
    else next[edit.rowId] = row;
  }
  return { ...set, edits: next, ...(errors ? { errors } : {}) };
}

function sameValue(left: CellValue, right: CellValue): boolean {
  return normaliseValue(left) === normaliseValue(right);
}

function normaliseValue(value: CellValue): string | null {
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

/** The unsaved edit of one cell, or null. */
export function pendingEditOf(set: ChangeSet, rowId: string, field: string): PendingEdit | null {
  return set.edits[rowId]?.[field] ?? null;
}

/** How many cells the change set changes (the counts' `{n} unsaved {change|changes}`); a new row is one change, typed or not. */
export function changedCellCount(set: ChangeSet): number {
  let count = 0;
  const newKeys = new Set(set.newRows.map((row) => row.key));
  for (const [rowId, fields] of Object.entries(set.edits)) if (!newKeys.has(rowId)) count += Object.keys(fields).length;
  return count + set.newRows.length + (set.controls ?? []).filter((control) => !newKeys.has(control.rowId)).length;
}

/** How many risks the change set changes or adds. */
export function changedRowCount(set: ChangeSet): number {
  const rows = new Set(Object.keys(set.edits));
  for (const control of set.controls ?? []) rows.add(control.rowId);
  for (const row of set.newRows) rows.delete(row.key);
  return rows.size + set.newRows.length;
}

/** Adds a library control to a risk as a planned mitigation control (D-11); the same control twice is one entry. */
export function addPlannedControl(set: ChangeSet, control: PendingControl): ChangeSet {
  const controls = set.controls ?? [];
  if (controls.some((entry) => entry.rowId === control.rowId && entry.controlId === control.controlId)) return set;
  return { ...set, controls: [...controls, control] };
}

/** The controls the change set adds to one risk. */
export function pendingControlsOf(set: ChangeSet, rowId: string): readonly PendingControl[] {
  return (set.controls ?? []).filter((control) => control.rowId === rowId);
}

/* ---- Rows (§3.7; D-16): nothing here deletes a risk ---- */

/** Whether a row is one added in the table and not yet saved. */
export function isNewRow(set: ChangeSet, rowId: string): boolean {
  return set.newRows.some((row) => row.key === rowId);
}

function nextRowKey(set: ChangeSet): string {
  const taken = set.newRows.map((row) => Number(/^new-(\d+)$/.exec(row.key)?.[1] ?? 0));
  return `new-${Math.max(0, ...taken) + 1}`;
}

/** `Add row`: an empty row at the end, keyed `new-{n}`, created by its key when the batch saves. */
export function addNewRow(set: ChangeSet, fields: Readonly<Record<string, CellValue>> = {}): { set: ChangeSet; key: string } {
  const key = nextRowKey(set);
  return { set: { ...set, newRows: [...set.newRows, { key, fields }] }, key };
}

/**
 * `Duplicate`: one row's fields, an unsaved edit winning over the stored value, copied into a new row. Only the named
 * fields are read, so its number, controls and AI provenance never travel.
 */
export function duplicateRow(set: ChangeSet, row: StoredRow, fields: readonly string[]): { set: ChangeSet; key: string } {
  const copied: Record<string, CellValue> = {};
  for (const field of fields) {
    const pending = pendingEditOf(set, row.documentId, field);
    const value = pending ? pending.value : row[field];
    if (typeof value === 'string' && value.trim() !== '') copied[field] = value;
  }
  return addNewRow(set, copied);
}

function withoutRow<T>(marks: Readonly<Record<string, T>> | undefined, rowId: string): Record<string, T> | undefined {
  if (!marks || !(rowId in marks)) return marks as Record<string, T> | undefined;
  const { [rowId]: _removed, ...rest } = marks;
  return rest;
}

/** `Remove new row`: an unsaved new row goes, with its typed cells, its controls and its marks. */
export function removeNewRow(set: ChangeSet, key: string): ChangeSet {
  if (!isNewRow(set, key)) return set;
  const edits = withoutRow(set.edits, key) ?? {};
  const errors = withoutRow(set.errors, key);
  const conflicts = withoutRow(set.conflicts, key);
  const controls = (set.controls ?? []).filter((control) => control.rowId !== key);
  return {
    ...set,
    edits,
    newRows: set.newRows.filter((row) => row.key !== key),
    controls,
    ...(errors ? { errors } : {}),
    ...(conflicts ? { conflicts } : {}),
  };
}

/* ---- The selection (§3.2) ---- */

/** A selected range, as the grid's cell selection holds it (TanStack's CellSelectionRange, structurally). */
export type SelectionRange = {
  readonly anchorRowId: string;
  readonly anchorColumnId: string;
  readonly focusRowId: string;
  readonly focusColumnId: string;
  readonly operation?: string;
};

/** The cells a selection covers, in display order (row-major), less its excluded ranges; a range off the grid covers none. */
export function selectionCells(ranges: readonly SelectionRange[], rowIds: readonly string[], columnIds: readonly string[]): { rowId: string; columnId: string }[] {
  const covered = new Set<string>();
  for (const range of ranges) {
    const rows = [rowIds.indexOf(range.anchorRowId), rowIds.indexOf(range.focusRowId)];
    const columns = [columnIds.indexOf(range.anchorColumnId), columnIds.indexOf(range.focusColumnId)];
    if (rows.includes(-1) || columns.includes(-1)) continue;
    for (let row = Math.min(...rows); row <= Math.max(...rows); row += 1) {
      for (let column = Math.min(...columns); column <= Math.max(...columns); column += 1) {
        const cell = `${row} ${column}`;
        if (range.operation === 'exclude') covered.delete(cell);
        else covered.add(cell);
      }
    }
  }
  return [...covered]
    .map((cell) => cell.split(' ').map(Number) as [number, number])
    .sort((left, right) => left[0] - right[0] || left[1] - right[1])
    .map(([row, column]) => ({ rowId: rowIds[row]!, columnId: columnIds[column]! }));
}

/** The rows of the selected cells, once each, in display order. */
export function selectedRowIds(cells: readonly { rowId: string }[]): string[] {
  return [...new Set(cells.map((cell) => cell.rowId))];
}

/** The rows, of those given, that hold unsaved changes (edits or added controls). */
export function rowsWithUnsavedChanges(set: ChangeSet, rowIds: readonly string[]): string[] {
  const changed = new Set([...Object.keys(set.edits), ...(set.controls ?? []).map((control) => control.rowId)]);
  return rowIds.filter((rowId) => changed.has(rowId));
}

const riskList = new Intl.ListFormat('en-AU', { style: 'long', type: 'conjunction' });

/** §3.2: withdrawing selected rows with unsaved changes is not offered; this line says why. */
export function unsavedSelectionLine(riskNumbers: readonly string[]): string {
  return `Save or discard the changes to ${riskList.format(riskNumbers)} first.`;
}

/** A row's AI review facts, as the analyst read serves them (RiskAiProvenance's fields). */
type AiReviewRow = { readonly documentId: string; readonly aiProvenance?: { readonly fields: readonly { readonly field: string; readonly state: string }[] } | null };

/**
 * `Confirm AI values ({a})`'s cells (§3.2): the selected cells whose field is AI-proposed and awaiting confirmation, by
 * risk. A cell already confirmed or edited, or holding an unsaved change, is not confirmed: the analyst's own value wins.
 */
export function aiProposedCells(rows: readonly AiReviewRow[], cells: readonly { rowId: string; field: string }[], set: ChangeSet): { riskId: string; fields: string[] }[] {
  const byRow = new Map(rows.map((row) => [row.documentId, row]));
  const found = new Map<string, string[]>();
  for (const cell of cells) {
    const proposed = byRow.get(cell.rowId)?.aiProvenance?.fields.some((fact) => fact.field === cell.field && fact.state === 'proposed');
    if (!proposed || pendingEditOf(set, cell.rowId, cell.field)) continue;
    const fields = found.get(cell.rowId) ?? [];
    if (!fields.includes(cell.field)) fields.push(cell.field);
    found.set(cell.rowId, fields);
  }
  return [...found].map(([riskId, fields]) => ({ riskId, fields }));
}

/** §1.1: leaving the record with unsaved changes asks in 10 §6.3's dialog, in these words. */
export function riskTableLeaveCopy(changes: number) {
  return {
    title: 'Leave this assessment?',
    description: `You have ${plural(changes, 'unsaved change', 'unsaved changes')} to risks. If you leave now, they’ll be lost.`,
    cancelLabel: 'Keep editing',
    confirmLabel: 'Leave assessment',
    pendingLabel: 'Leaving page…',
  };
}

/* ---- Fill and clear (D-16) ---- */

/** A cell a fill or a clear may change: its row, its field and the stored value. */
export type ChangeCell = { rowId: string; field: string; current: CellValue };

/**
 * Commit and fill (Ctrl+Enter): sets every selected editable cell of one column to the editor's value. Read-only cells in
 * the range are skipped and counted.
 */
export function fillSelection(set: ChangeSet, { field, value, label, cells, isEditable }: {
  field: string;
  value: CellValue;
  label: string | null;
  cells: readonly ChangeCell[];
  isEditable: (cell: ChangeCell) => boolean;
}): { set: ChangeSet; filled: number; skipped: number } {
  const column = cells.filter((cell) => cell.field === field);
  const editable = column.filter(isEditable);
  return {
    set: applyCellEdits(set, editable.map((cell) => ({ rowId: cell.rowId, field, value, current: cell.current, label }))),
    filled: editable.length,
    skipped: column.length - editable.length,
  };
}

/** Delete and Backspace: empties every editable cell in the range, counting the read-only cells it skipped. */
export function clearCells(set: ChangeSet, { cells, isEditable }: {
  cells: readonly ChangeCell[];
  isEditable: (cell: ChangeCell) => boolean;
}): { set: ChangeSet; cleared: number; skipped: number } {
  const editable = cells.filter(isEditable);
  return {
    set: applyCellEdits(set, editable.map((cell) => ({ rowId: cell.rowId, field: cell.field, value: null, current: cell.current, label: null }))),
    cleared: editable.length,
    skipped: cells.length - editable.length,
  };
}

/* ---- Undo and redo (§3.3) ---- */

/** One undo step, named for the announcements (`the fill of Treatment owner`), with the change set before and after. */
export type UndoStep = { label: string; before: ChangeSet; after: ChangeSet };
export type UndoStack = { past: readonly UndoStep[]; future: readonly UndoStep[] };

export const EMPTY_UNDO_STACK: UndoStack = Object.freeze({ past: [], future: [] });

/** Records a step; a new step empties the redo list. */
export function pushUndo(stack: UndoStack, step: UndoStep): UndoStack {
  return { past: [...stack.past, step], future: [] };
}

/** Undoes the last step: the change set before it, or null when there is nothing to undo. */
export function undoChange(stack: UndoStack): { stack: UndoStack; set: ChangeSet; step: UndoStep } | null {
  const step = stack.past[stack.past.length - 1];
  if (!step) return null;
  return { stack: { past: stack.past.slice(0, -1), future: [step, ...stack.future] }, set: step.before, step };
}

/** Redoes the last undone step: the change set after it, or null when there is nothing to redo. */
export function redoChange(stack: UndoStack): { stack: UndoStack; set: ChangeSet; step: UndoStep } | null {
  const step = stack.future[0];
  if (!step) return null;
  return { stack: { past: [...stack.past, step], future: stack.future.slice(1) }, set: step.after, step };
}

/** The steps' names (§3.3's `the fill of {column}` form). */
export const undoLabels = {
  edit: (column: string, riskNumber: string) => `the edit of ${column} for ${riskNumber}`,
  fill: (column: string) => `the fill of ${column}`,
  clear: (cells: number) => `the clear of ${plural(cells, 'cell', 'cells')}`,
  addRow: () => 'the new row',
  duplicate: (riskNumber: string) => `the duplicate of ${riskNumber}`,
  removeRow: () => 'the removal of the new row',
} as const;

/* ---- The keymap (§2.5) ---- */

export type GridKeyAction =
  | 'move-up' | 'move-down' | 'move-left' | 'move-right'
  | 'row-start' | 'row-end' | 'grid-start' | 'grid-end' | 'page-up' | 'page-down'
  | 'extend-up' | 'extend-down' | 'extend-left' | 'extend-right'
  | 'select-row' | 'select-column' | 'select-all'
  | 'edit' | 'edit-replace' | 'cancel' | 'commit-down' | 'commit-right' | 'commit-left' | 'commit-fill'
  | 'clear' | 'copy' | 'cut' | 'paste' | 'undo' | 'redo' | 'save'
  | 'cell-menu' | 'column-menu' | 'shortcuts' | 'leave' | 'read-only' | 'none';

export type GridKeyInput = { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean };
export type GridKeyContext = { editing: boolean; editable: boolean };

const ARROW_MOVES: Readonly<Record<string, GridKeyAction>> = Object.freeze({
  ArrowUp: 'move-up', ArrowDown: 'move-down', ArrowLeft: 'move-left', ArrowRight: 'move-right',
});

const ARROW_EXTENDS: Readonly<Record<string, GridKeyAction>> = Object.freeze({
  ArrowUp: 'extend-up', ArrowDown: 'extend-down', ArrowLeft: 'extend-left', ArrowRight: 'extend-right',
});

/** The Ctrl chords, by the key's lower case. */
const CTRL_CHORDS: Readonly<Record<string, GridKeyAction>> = Object.freeze({
  a: 'select-all', c: 'copy', x: 'cut', v: 'paste', z: 'undo', y: 'redo', s: 'save',
});

/** A key that changes cells: refused with the read-only line when the table is read-only. */
const EDIT_ACTIONS: ReadonlySet<GridKeyAction> = new Set<GridKeyAction>(['edit', 'edit-replace', 'clear', 'cut', 'paste', 'commit-fill']);

/**
 * What a key does in the grid (§2.5), in the not-editing and editing columns. `metaKey` stands for Ctrl on Apple
 * devices (X-7). While editing, only the keys that leave the editor map; every other key belongs to the editor.
 */
export function gridKeyAction(input: GridKeyInput, context: GridKeyContext): GridKeyAction {
  const ctrl = input.ctrlKey || input.metaKey;
  const { key } = input;

  if (context.editing) {
    if (key === 'Escape') return 'cancel';
    if (key === 'Enter' && ctrl) return 'commit-fill';
    if (key === 'Enter' && !input.shiftKey) return 'commit-down';
    if (key === 'Tab') return input.shiftKey ? 'commit-left' : 'commit-right';
    if (ctrl && key.toLowerCase() === 's') return 'save';
    return 'none';
  }

  const action = notEditingAction(input, ctrl);
  if (!context.editable && EDIT_ACTIONS.has(action)) return 'read-only';
  return action;
}

function notEditingAction(input: GridKeyInput, ctrl: boolean): GridKeyAction {
  const { key } = input;
  if (key === 'Tab') return 'leave';
  if (key === 'ArrowDown' && input.altKey) return 'column-menu';
  if (key in ARROW_MOVES && !input.altKey) return input.shiftKey ? ARROW_EXTENDS[key]! : ARROW_MOVES[key]!;
  if (key === 'Home') return ctrl ? 'grid-start' : 'row-start';
  if (key === 'End') return ctrl ? 'grid-end' : 'row-end';
  if (key === 'PageUp') return 'page-up';
  if (key === 'PageDown') return 'page-down';
  if ((key === 'Enter' || key === 'F2') && !ctrl && !input.shiftKey && !input.altKey) return 'edit';
  if (key === 'Escape') return 'cancel';
  if (key === 'Delete' || key === 'Backspace') return 'clear';
  if (key === 'ContextMenu' || (key === 'F10' && input.shiftKey)) return 'cell-menu';
  if (key === ' ' && ctrl) return 'select-column';
  if (key === ' ' && input.shiftKey) return 'select-row';
  if (ctrl && !input.altKey) {
    const chord = key.toLowerCase();
    if (chord === 'z' && input.shiftKey) return 'redo';
    return CTRL_CHORDS[chord] ?? 'none';
  }
  if (key === '?') return 'shortcuts';
  if (isPrintable(input, ctrl)) return 'edit-replace';
  return 'none';
}

function isPrintable(input: GridKeyInput, ctrl: boolean): boolean {
  return input.key.length === 1 && !ctrl && !input.altKey;
}

/* ---- Announcements (§2.5's table, with written plurals) ---- */

export type GridAnnouncement =
  | { kind: 'edit-committed'; column: string; riskNumber: string; value: string; unsaved: number }
  | { kind: 'fill'; column: string; cells: number }
  | { kind: 'clear'; cells: number; skipped: number }
  | { kind: 'range'; rows: number; columns: number }
  | { kind: 'copy'; rows: number; columns: number }
  | { kind: 'cut'; cells: number }
  | { kind: 'undo'; what: string }
  | { kind: 'redo'; what: string }
  | { kind: 'saving'; changes: number }
  | { kind: 'saved'; changes: number }
  | { kind: 'attention'; cells: number }
  | { kind: 'conflicts'; changes: number }
  | { kind: 'read-only' };

/** The polite live region's sentence for an event, exactly as §2.5 writes it. */
export function announcement(event: GridAnnouncement): string {
  switch (event.kind) {
    case 'edit-committed':
      return `${event.column} for ${event.riskNumber} set to ${event.value}. ${plural(event.unsaved, 'unsaved change', 'unsaved changes')}.`;
    case 'fill':
      return `Filled ${plural(event.cells, 'cell', 'cells')} in ${event.column}.`;
    case 'clear':
      return event.skipped > 0
        ? `Cleared ${plural(event.cells, 'cell', 'cells')}. ${plural(event.skipped, 'read-only cell', 'read-only cells')} skipped.`
        : `Cleared ${plural(event.cells, 'cell', 'cells')}.`;
    case 'range':
      return `${plural(event.rows, 'row', 'rows')} by ${plural(event.columns, 'column', 'columns')} selected.`;
    case 'copy':
      return `Copied ${plural(event.rows, 'row', 'rows')} by ${plural(event.columns, 'column', 'columns')}.`;
    case 'cut':
      return `Cut ${plural(event.cells, 'cell', 'cells')}.`;
    case 'undo':
      return `Undid ${event.what}.`;
    case 'redo':
      return `Redid ${event.what}.`;
    case 'saving':
      return `Saving ${plural(event.changes, 'change', 'changes')}…`;
    case 'saved':
      return `Saved ${plural(event.changes, 'change', 'changes')}.`;
    case 'attention':
      return event.cells === 1 ? '1 cell needs attention.' : `${event.cells} cells need attention.`;
    case 'conflicts':
      return event.changes === 1 ? '1 change conflicts with newer saves.' : `${event.changes} changes conflict with newer saves.`;
    case 'read-only':
      return 'These risks are read-only, so nothing changed.';
  }
}

/* ---- Saving (§3.4; D-13, D-15) ---- */

/** The risk fields the save writes (RiskChangesRequest's fields and bases), in the contract's order. */
export const RISK_CHANGE_FIELDS = [
  'issueStatement', 'riskStatement', 'riskCategory', 'riskSubCategory', 'riskCause', 'potentialImpact', 'riskType',
  'riskOwner', 'executiveApprover', 'informationSystemImpacted', 'informationAssetImpacted', 'dataClassification',
  'inherentLikelihood', 'highestInherentConsequence', 'inherentRating', 'inherentRatingRationale', 'residualLikelihood',
  'highestResidualConsequence', 'residualRating', 'residualRatingRationale', 'controlEffectiveness', 'riskVelocity',
  'identifiedDate', 'targetDate', 'closureDate', 'isExempted', 'exemptionReviewDate', 'escalationDetails', 'comments',
  'riskCommunicationDate', 'treatmentAction', 'treatmentPlan', 'treatmentOwner', 'treatmentResolveDate', 'treatmentStatus',
  'inherentRatingOverrideReason', 'residualRatingOverrideReason',
] as const;
export type RiskChangeField = (typeof RISK_CHANGE_FIELDS)[number];
const CHANGE_FIELDS: ReadonlySet<string> = new Set(RISK_CHANGE_FIELDS);

/** A base or a stored value as the contract compares it (text trimmed, blank text as null). */
export type StoredValue = string | number | boolean | null;

/** One row as the save reads it: its id and its stored fields. */
export type StoredRow = { readonly documentId: string } & Readonly<Record<string, unknown>>;

/** The wire body of one save (RiskChangesRequest), built from the change set. */
export type RiskChangesBody = {
  updates: { riskId: string; fields: Record<string, StoredValue>; bases: Record<string, StoredValue> }[];
  creates: { key: string; fields: Record<string, StoredValue> }[];
  controls: ({ riskId?: string; newRowKey?: string; controlId: string; fields: { controlStatus: 'Planned' } })[];
};

/** A stored value normalised as the contract compares bases. */
export function normaliseStored(value: unknown): StoredValue {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  return null;
}

/* A rating stage: its inputs, its rating and the reason the rating departs from the matrix (D-22). */
const STAGES = [
  { fields: ['inherentLikelihood', 'highestInherentConsequence', 'inherentRating'], rating: 'inherentRating', reason: 'inherentRatingOverrideReason' },
  { fields: ['residualLikelihood', 'highestResidualConsequence', 'residualRating'], rating: 'residualRating', reason: 'residualRatingOverrideReason' },
] as const;

/**
 * The save's body (D-13, D-14): each changed risk's edited fields with every edited field's base, and, for an edited
 * rating stage whose override reason is set, that stage's rating and reason bases too, so a newer save of the override
 * conflicts rather than being cleared unseen. Rows added in the table are created by their key.
 */
export function changeSetToRequest(set: ChangeSet, rows: readonly StoredRow[]): RiskChangesBody {
  const byId = new Map(rows.map((row) => [row.documentId, row]));
  const newKeys = new Set(set.newRows.map((row) => row.key));
  const updates: RiskChangesBody['updates'] = [];
  for (const [rowId, edits] of Object.entries(set.edits)) {
    // A new row's typed cells are its create's fields, below.
    if (newKeys.has(rowId)) continue;
    const entries = Object.entries(edits).filter(([field]) => CHANGE_FIELDS.has(field));
    if (entries.length === 0) continue;
    const row = byId.get(rowId);
    const fields: Record<string, StoredValue> = {};
    const bases: Record<string, StoredValue> = {};
    for (const [field, edit] of entries) {
      fields[field] = edit.value;
      bases[field] = normaliseStored(edit.base);
    }
    for (const stage of STAGES) {
      if (!stage.fields.some((field) => field in fields)) continue;
      const reason = normaliseStored(row?.[stage.reason]);
      if (reason === null) continue;
      for (const field of [stage.rating, stage.reason]) {
        if (!(field in bases)) bases[field] = set.rebased?.[rowId]?.[field] ?? normaliseStored(row?.[field]);
      }
    }
    updates.push({ riskId: rowId, fields, bases });
  }
  const creates = set.newRows.map((row) => {
    const fields: Record<string, StoredValue> = {};
    for (const [field, value] of Object.entries(row.fields)) fields[field] = normaliseStored(value);
    for (const [field, edit] of Object.entries(set.edits[row.key] ?? {})) fields[field] = normaliseStored(edit.value);
    // An empty field is no value: a create sends only what was typed or duplicated.
    for (const field of Object.keys(fields)) if (fields[field] === null || !CHANGE_FIELDS.has(field)) delete fields[field];
    return { key: row.key, fields };
  });
  const controls = (set.controls ?? []).map((control) => ({
    ...(newKeys.has(control.rowId) ? { newRowKey: control.rowId } : { riskId: control.rowId }),
    controlId: control.controlId,
    fields: { controlStatus: 'Planned' as const },
  }));
  return { updates, creates, controls };
}

/** The most bytes one save sends (record 3's Bounds: inside koa-body's 1 MiB default). */
export const REQUEST_BYTE_LIMIT = 1_000_000;
/** The most rows one save updates or creates. */
const REQUEST_ROW_LIMIT = 1_000;

/** The body's size on the wire, as UTF-8 bytes of its JSON. */
export function projectedRequestBytes(body: unknown): number {
  return new TextEncoder().encode(JSON.stringify(body)).length;
}

/** Whether a save of this change set would pass the save's bounds (1,000,000 bytes, 1,000 rows). */
export function exceedsRequestLimit(set: ChangeSet, rows: readonly StoredRow[]): boolean {
  const body = changeSetToRequest(set, rows);
  return body.updates.length + body.creates.length > REQUEST_ROW_LIMIT || projectedRequestBytes(body) > REQUEST_BYTE_LIMIT;
}

/** What one save did, as the table reads it (RiskChangesResult; the schema's type, erased at build). */
export type SaveOutcome = {
  readonly changed: boolean;
  readonly updated: readonly { readonly riskId: string; readonly fields: readonly string[] }[];
  readonly created: readonly { readonly key: string; readonly riskId: string; readonly riskNumber: string }[];
  readonly controls: readonly { readonly riskId: string; readonly created?: boolean }[];
  readonly risks: readonly StoredRow[];
};

const countFormat = new Intl.NumberFormat('en-AU');
const counted = (count: number, one: string, many: string): string => `${countFormat.format(count)} ${count === 1 ? one : many}`;

/** §3.2's discard toast: `Discarded {n} unsaved {change|changes}.` */
export function discardToastText(changes: number): string {
  return `Discarded ${counted(changes, 'unsaved change', 'unsaved changes')}.`;
}

/* ---- Conflicts and invalid cells (§3.4, §3.5; D-14; X-56) ---- */

/** A served stale cell (RiskCellConflict), as the transport passes it. */
export type ServedConflict = {
  readonly riskId: string;
  readonly field: string;
  readonly base: StoredValue;
  readonly current: StoredValue;
  readonly changedBy: { readonly displayName: string } | null;
  readonly changedAt: string | null;
};

/** A served invalid cell, on an existing risk or a new row by its key. */
export type ServedCellError = { readonly riskId?: string; readonly newRowKey?: string; readonly field: string; readonly reason: CellErrorReason };

/** A cell by its row and field, as the change set keys it. */
export type ChangeCellRef = { rowId: string; field: string };

type Marks<T> = Readonly<Record<string, Readonly<Record<string, T>>>>;

function withMark<T>(marks: Marks<T> | undefined, rowId: string, field: string, mark: T): Record<string, Record<string, T>> {
  const next: Record<string, Record<string, T>> = {};
  for (const [row, fields] of Object.entries(marks ?? {})) next[row] = { ...fields };
  next[rowId] = { ...(next[rowId] ?? {}), [field]: mark };
  return next;
}

function withoutMarks<T>(marks: Marks<T>, cells: readonly ChangeCellRef[]): Record<string, Record<string, T>> {
  const next: Record<string, Record<string, T>> = {};
  for (const [row, fields] of Object.entries(marks)) next[row] = { ...fields };
  for (const { rowId, field } of cells) {
    if (!next[rowId]) continue;
    delete next[rowId]![field];
    if (Object.keys(next[rowId]!).length === 0) delete next[rowId];
  }
  return next;
}

function markCount(marks: Marks<unknown> | undefined): number {
  let count = 0;
  for (const fields of Object.values(marks ?? {})) count += Object.keys(fields).length;
  return count;
}

/** How many cells still conflict with newer saves. */
export const conflictCount = (set: ChangeSet): number => markCount(set.conflicts);
/** How many cells still need attention. */
export const errorCount = (set: ChangeSet): number => markCount(set.errors);

/** The cells marked, in the change set's row order then by field, for `Go to first` and the filters. */
export function markedCells(marks: Marks<unknown> | undefined): ChangeCellRef[] {
  return Object.entries(marks ?? {}).flatMap(([rowId, fields]) => Object.keys(fields).map((field) => ({ rowId, field })));
}

/**
 * A save refused with RISK_CHANGES_CONFLICT (§3.5): every change stays unsaved, and each stale cell is marked with what is
 * stored now and who stored it. Earlier marks give way to the save's own answer.
 */
export function applyConflicts(set: ChangeSet, conflicts: readonly ServedConflict[]): ChangeSet {
  let marks: Marks<CellConflict> = {};
  for (const conflict of conflicts) {
    marks = withMark(marks, conflict.riskId, conflict.field, {
      base: conflict.base,
      current: conflict.current,
      changedBy: conflict.changedBy?.displayName ?? null,
      changedAt: conflict.changedAt,
    });
  }
  return { ...set, conflicts: marks };
}

/** A save refused with RISK_CHANGES_INVALID (§3.4): every change stays unsaved, and each invalid cell takes its reason. */
export function applyCellErrors(set: ChangeSet, cells: readonly ServedCellError[]): ChangeSet {
  let marks: Marks<CellErrorReason> = {};
  for (const cell of cells) {
    const rowId = cell.riskId ?? cell.newRowKey;
    if (rowId !== undefined) marks = withMark(marks, rowId, cell.field, cell.reason);
  }
  return { ...set, errors: marks };
}

function rebase(set: ChangeSet, { rowId, field }: ChangeCellRef, value: StoredValue): ChangeSet {
  return { ...set, rebased: withMark(set.rebased, rowId, field, value) };
}

/**
 * `Keep mine` (§3.5): the edit is rebased on the value stored now and stays unsaved, so the next save writes it over the
 * newer value knowingly. An edit equal to the stored value is no change and leaves the set. A conflict on a field the
 * set sends as a base only (an edited stage's rating or override reason) takes the stored value as that base.
 */
export function keepMine(set: ChangeSet, cell: ChangeCellRef): ChangeSet {
  const conflict = set.conflicts?.[cell.rowId]?.[cell.field];
  if (!conflict) return set;
  const settled: ChangeSet = { ...set, conflicts: withoutMarks(set.conflicts ?? {}, [cell]) };
  const edit = set.edits[cell.rowId]?.[cell.field];
  const current = typeof conflict.current === 'string' || conflict.current === null ? conflict.current : String(conflict.current);
  if (!edit) return rebase(settled, cell, conflict.current);
  const edits: Record<string, Record<string, PendingEdit>> = {};
  for (const [rowId, fields] of Object.entries(settled.edits)) edits[rowId] = { ...fields };
  if (sameValue(edit.value, current)) delete edits[cell.rowId]![cell.field];
  else edits[cell.rowId]![cell.field] = { ...edit, base: current };
  if (Object.keys(edits[cell.rowId]!).length === 0) delete edits[cell.rowId];
  return rebase({ ...settled, edits }, cell, conflict.current);
}

/**
 * `Take theirs` (§3.5): the edit is dropped and the cell shows the value stored now (held as the cell's rebased value
 * until the page reads the row again). A base-only conflict takes the stored value as its base, as `Keep mine` does.
 */
export function takeTheirs(set: ChangeSet, cell: ChangeCellRef): ChangeSet {
  const conflict = set.conflicts?.[cell.rowId]?.[cell.field];
  if (!conflict) return set;
  const edits: Record<string, Record<string, PendingEdit>> = {};
  for (const [rowId, fields] of Object.entries(set.edits)) edits[rowId] = { ...fields };
  if (edits[cell.rowId]) {
    delete edits[cell.rowId]![cell.field];
    if (Object.keys(edits[cell.rowId]!).length === 0) delete edits[cell.rowId];
  }
  return rebase({ ...set, edits, conflicts: withoutMarks(set.conflicts ?? {}, [cell]) }, cell, conflict.current);
}

/** `Keep all mine`: every conflict kept as one step. */
export function keepAllMine(set: ChangeSet): ChangeSet {
  return markedCells(set.conflicts).reduce(keepMine, set);
}

/** `Take all theirs`: every conflict taken as one step. */
export function takeAllTheirs(set: ChangeSet): ChangeSet {
  return markedCells(set.conflicts).reduce(takeTheirs, set);
}

/** The value a cell reads as stored: the rebased value a conflict settled on, else the row's own. */
export function storedValueOf(set: ChangeSet, row: StoredRow, field: string): unknown {
  const rebased = set.rebased?.[row.documentId];
  return rebased && field in rebased ? rebased[field] : row[field];
}

/** The steps' names for the conflict choices (§3.3's naming rule). */
export const conflictUndoLabels = {
  keep: (column: string, riskNumber: string) => `keeping your ${column} for ${riskNumber}`,
  take: (column: string, riskNumber: string) => `taking their ${column} for ${riskNumber}`,
  keepAll: () => 'keeping all your changes',
  takeAll: () => 'taking all their changes',
} as const;

/** The served scale as the derivation reads it (RiskScale's labels, scores and bands). */
export type StageScale = {
  readonly likelihoods: readonly { readonly label: string; readonly score: number }[];
  readonly consequences: readonly { readonly label: string; readonly score: number }[];
  readonly bands: readonly { readonly rating: string; readonly minScore: number; readonly maxScore: number }[];
};

/** The rating the served matrix derives from a stage's likelihood and consequence (D-20), or null off the scale. */
export function deriveStageRating(scale: StageScale | null | undefined, likelihood: unknown, consequence: unknown): string | null {
  if (!scale) return null;
  const l = scale.likelihoods.find((entry) => entry.label === likelihood);
  const c = scale.consequences.find((entry) => entry.label === consequence);
  if (!l || !c) return null;
  const score = l.score * c.score;
  return scale.bands.find((band) => score >= band.minScore && score <= band.maxScore)?.rating ?? null;
}

/* ---- The review a save withdraws (17.1 D-07) ---- */

/** A review that stands, named by its reviewer, as the bar's review line reads it. */
export type StandingReviewLine = { reviewerName: string; assessmentNumber: string };

/**
 * The bar's review line (§3.2): only while the assessment's review stands (17.1's `current`) and its reviewer can be named;
 * a save that changes something withdraws it, one that changes nothing leaves it.
 */
export function standingReview(review: { readonly state: string; readonly reviewedBy: { readonly displayName: string } | null } | null | undefined, assessmentNumber: string): StandingReviewLine | null {
  if (!review || review.state !== 'current' || !review.reviewedBy) return null;
  const reviewerName = review.reviewedBy.displayName.trim();
  return reviewerName === '' ? null : { reviewerName, assessmentNumber };
}

/* ---- Typed values (§2.4; D-11): what an editor's text means in its cell ---- */

const TYPED_DAY_FIRST = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
const TYPED_ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function calendarDay(year: number, month: number, day: number): string | null {
  if (year < 1 || month < 1 || month > 12 || day < 1) return null;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]!;
  if (day > days) return null;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * A typed date as the contract's `YYYY-MM-DD`, or null (§2.4): `30/11/2026`, `30/1/2026` and `2026-11-30`, day first,
 * by the rules of Strapi's date converter (18-02's `value-convert.ts`), which re-validates every save.
 */
export function parseTypedDate(text: string): string | null {
  const value = text.trim();
  const dayFirst = TYPED_DAY_FIRST.exec(value);
  if (dayFirst) return calendarDay(Number(dayFirst[3]), Number(dayFirst[2]), Number(dayFirst[1]));
  const iso = TYPED_ISO_DATE.exec(value);
  return iso ? calendarDay(Number(iso[1]), Number(iso[2]), Number(iso[3])) : null;
}

/** A stored `YYYY-MM-DD` (or an instant's UTC day) as the date editor's text, `30/11/2026`; empty when unreadable. */
export function typedDateText(value: unknown): string {
  if (typeof value !== 'string') return '';
  const iso = TYPED_ISO_DATE.exec(value.slice(0, 10));
  return iso ? `${iso[3]}/${iso[2]}/${iso[1]}` : '';
}

/**
 * Marks cells the web already knows are invalid, beside the marks a save returned (§2.4's error state; D-11: the server's
 * validation mirrored per cell). An edit of the cell clears its mark, as a save's marks clear.
 */
export function markCellErrors(set: ChangeSet, cells: readonly ChangeCellRef[], reason: CellErrorReason): ChangeSet {
  if (cells.length === 0) return set;
  let marks: Marks<CellErrorReason> | undefined = set.errors;
  for (const cell of cells) marks = withMark(marks, cell.rowId, cell.field, reason);
  return { ...set, errors: marks ?? {} };
}
