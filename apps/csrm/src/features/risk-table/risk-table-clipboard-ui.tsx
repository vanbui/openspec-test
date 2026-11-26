'use client';

/*
 * The risk table's copy, cut and paste, and its cell menu (18-UI-SPEC §2.5, §3.6, §3.7, §11; D-16, D-18, D-19; X-55).
 * This module loads on demand (the grid's first load carries none of it, E-1 and E-9) and the grid prefetches it on its
 * first focus, so Ctrl+C on a focused cell writes the clipboard in the copy event itself.
 *
 * - **Copy** works in every mode with no request: the range goes on the clipboard as tab-separated text and an Office
 *   HTML table (risk-table-clipboard.ts), with a header row when whole columns are selected, and `Copied {r} rows by {c}
 *   columns.` is announced. Before the module has loaded, the copy waits for it and writes through the asynchronous
 *   clipboard instead.
 * - **Cut** is copy, then the range's editable cells cleared as one undo step: `Cut {k} cells.`
 * - **Paste** never changes a cell directly: from 768px, in editable mode, it opens the paste preview (X-55); below 768px
 *   it is not offered (§11). One pasted value over a selection fills the selected editable cells of its column (D-16).
 * - **The cell menu** (`Shift+F10`, the context-menu key, a right-click): `Copy`, `Cut`, `Paste` (`Paste (press Ctrl+V)`
 *   without clipboard permission, which only announces), `Clear`, and when they apply `Remove new row`, `Confirm AI value`,
 *   `Keep mine` and `Take theirs`.
 *
 * The table hands over its state through a ref it refreshes on every render (ClipboardBridge), so an open menu or preview
 * always acts on the current change set. Strapi decides every write on save.
 */

import dynamic from 'next/dynamic';
import { useEffect, useState, type MutableRefObject, type ReactNode } from 'react';
import { toast } from 'sonner';

import type { DataGridApi } from '@/components/csrm/data-grid';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { riskTablePasteCopy } from '@/lib/api/risk-table-refusal-copy';
import { EditorLoading, type RiskTableProps } from './risk-table';
import { writeClipboardRange, readClipboardTable, type ClipboardCell } from './risk-table-clipboard';
import { controlsOf, type RiskTableColumn, type RiskTableRow } from './risk-table-columns';
import {
  aiProposedCells,
  announcement,
  clearCells,
  conflictUndoLabels,
  isNewRow,
  keepMine,
  pendingControlsOf,
  pendingEditOf,
  storedValueOf,
  takeTheirs,
  type ChangeCell,
  type ChangeSet,
  type StoredRow,
} from './risk-table-domain';

/** What the table hands the clipboard: its state and its acts, refreshed on every render. */
export type ClipboardBridge = {
  readonly props: RiskTableProps;
  /** The rows the grid shows, in order, new rows included. */
  readonly rows: readonly RiskTableRow[];
  readonly columns: readonly RiskTableColumn[];
  /** The visible columns' keys, in order. */
  readonly visible: readonly string[];
  readonly api: DataGridApi | null;
  readonly set: ChangeSet;
  /** The served rows as stored, for the save's byte bound. */
  readonly stored: readonly StoredRow[];
  readonly display: (row: RiskTableRow, column: RiskTableColumn) => string | null;
  readonly writable: (cell: ChangeCell) => boolean;
  readonly record: (label: string, before: ChangeSet, after: ChangeSet) => void;
  readonly announce: (text: string) => void;
  readonly focus: (cell: { rowId: string; columnId: string }) => void;
  readonly show: (node: ReactNode) => void;
  readonly clear: (api: DataGridApi) => void;
  readonly removeRow: (key: string) => void;
  readonly refresh: () => void;
  /** Opens a risk's detail sheet (§6), or answers false when the table offers none. */
  readonly open?: (rowId: string) => boolean;
};

export type BridgeRef = MutableRefObject<ClipboardBridge>;

/* §13: the preview's skeleton after 300ms while its code loads (18-REVIEW WG-08). */
const PastePreviewDialog = dynamic(() => import('./paste-preview-dialog').then((module) => module.PastePreviewDialog), {
  ssr: false,
  loading: () => <EditorLoading surface="fixed top-1/2 left-1/2 z-50 h-80 w-[min(42rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2" />,
});

const MIN_PASTE_WIDTH = '(min-width: 768px)';
const BLOCKED = riskTablePasteCopy({ case: 'clipboard-blocked' }).body;

const textOf = (value: unknown): string | null => (typeof value === 'string' && value.trim() !== '' ? value : null);
const fieldOf = (column: RiskTableColumn): string => column.field ?? column.key;

/* ---- Copy ---- */

type CopiedRange = { text: string; html: string; rows: number; columns: number; cells: { rowId: string; columnId: string }[] };

/** One cell as Excel receives it: display values only, a date as a date, controls as `{number} · {title}` (§3.6). */
function copiedCell(bridge: ClipboardBridge, row: RiskTableRow, column: RiskTableColumn): ClipboardCell {
  if (column.kind === 'identifier') return isNewRow(bridge.set, row.documentId) ? null : { text: row.riskNumber };
  if (column.kind === 'date') {
    const field = fieldOf(column);
    const pending = pendingEditOf(bridge.set, row.documentId, field);
    const value = textOf(pending ? pending.value : storedValueOf(bridge.set, row as unknown as StoredRow, field));
    if (value && /^\d{4}-\d{2}-\d{2}/.test(value)) return { date: value.slice(0, 10) };
    return value ? { text: value } : null;
  }
  if (column.kind === 'controls') {
    const lines = [
      ...controlsOf(row).map((control) => [control.controlNumber, control.title].filter((part) => part && part.trim()).join(' · ')),
      ...pendingControlsOf(bridge.set, row.documentId).map((control) => control.label),
    ].filter((line) => line !== '');
    return lines.length > 0 ? { text: lines.join('; ') } : null;
  }
  const shown = bridge.display(row, column);
  return shown === null ? null : { text: shown };
}

/** The selection (or the active cell) as both flavours, with a header row when whole columns are selected. */
function copiedRange(bridge: ClipboardBridge): CopiedRange | null {
  const api = bridge.api;
  if (!api) return null;
  const selected = api.selectedCells();
  const focused = api.focusedCell();
  const cells = selected.length > 0 ? selected : focused ? [focused] : [];
  if (cells.length === 0) return null;
  const chosen = new Set(cells.map((cell) => `${cell.rowId}|${cell.columnId}`));
  const rowIds = bridge.rows.map((row) => row.documentId).filter((rowId) => cells.some((cell) => cell.rowId === rowId));
  const columnIds = bridge.visible.filter((columnId) => cells.some((cell) => cell.columnId === columnId));
  const rowById = new Map(bridge.rows.map((row) => [row.documentId, row]));
  const columnByKey = new Map(bridge.columns.map((column) => [column.key, column]));
  const columns = columnIds.flatMap((key) => (columnByKey.has(key) ? [columnByKey.get(key)!] : []));
  const rows = rowIds.flatMap((rowId) => (rowById.has(rowId) ? [rowById.get(rowId)!] : []));
  const whole = rows.length > 1 && rows.length === bridge.rows.length && columns.every((column) => rows.every((row) => chosen.has(`${row.documentId}|${column.key}`)));
  const range = writeClipboardRange({
    headers: columns.map((column) => column.header),
    rows: rows.map((row) => columns.map((column) => (chosen.has(`${row.documentId}|${column.key}`) ? copiedCell(bridge, row, column) : null))),
    includeHeader: whole,
  });
  return { ...range, rows: rows.length, columns: columns.length, cells };
}

async function writeAsync(range: CopiedRange): Promise<boolean> {
  try {
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({
        'text/plain': new Blob([range.text], { type: 'text/plain' }),
        'text/html': new Blob([range.html], { type: 'text/html' }),
      })]);
    } else {
      await navigator.clipboard.writeText(range.text);
    }
    return true;
  } catch {
    return false;
  }
}

/** Cut's second half: the range's editable cells cleared as one undo step, announced as `Cut {k} cells.` */
function clearCut(bridge: ClipboardBridge, cells: readonly { rowId: string; columnId: string }[]): void {
  const columnByKey = new Map(bridge.columns.map((column) => [column.key, column]));
  const rowById = new Map(bridge.rows.map((row) => [row.documentId, row]));
  const targets: ChangeCell[] = cells.flatMap((cell) => {
    const column = columnByKey.get(cell.columnId);
    const row = rowById.get(cell.rowId);
    if (!column || !row || column.field === undefined) return [];
    return [{ rowId: row.documentId, field: column.field, current: textOf(storedValueOf(bridge.set, row as unknown as StoredRow, column.field)) }];
  });
  const { set, cleared } = clearCells(bridge.set, { cells: targets, isEditable: bridge.writable });
  bridge.record(`the cut of ${cleared} ${cleared === 1 ? 'cell' : 'cells'}`, bridge.set, set);
  bridge.announce(announcement({ kind: 'cut', cells: cleared }));
}

/* ---- Paste ---- */

/** Opens the paste preview for a pasted table (§3.6): editable mode only, from 768px only. */
function openPaste(ref: BridgeRef, table: string[][] | null): void {
  const bridge = ref.current;
  if (typeof window !== 'undefined' && !window.matchMedia(MIN_PASTE_WIDTH).matches) return;
  if (!bridge.props.mode.editable) {
    bridge.announce(announcement({ kind: 'read-only' }));
    return;
  }
  if (table === null) {
    // A danger toast persists until dismissed, as the table's others do, and says it once (18-REVIEW WG-21).
    toast.error(riskTablePasteCopy({ case: 'nothing-to-paste' }).body, { duration: Infinity });
    return;
  }
  const active = bridge.api?.focusedCell();
  if (!active) return;
  const selected = bridge.api?.selectedCells() ?? [];
  const close = () => {
    ref.current.show(null);
    ref.current.api?.focusActiveCell();
  };
  bridge.show(<PastePreviewDialog key={Date.now()} bridge={ref} table={table} activeCell={active} selected={selected} onClose={close} />);
}

/**
 * A copy, cut or paste event on a focused cell. `late` says the module loaded after the event: the event's clipboard is
 * then closed, so a copy writes through the asynchronous clipboard and a paste reads the flavours taken in the event.
 */
export function onClipboardEvent(ref: BridgeRef, type: string, data: DataTransfer | null, flavours: { text: string; html: string } | null, late: boolean): void {
  const bridge = ref.current;
  if (type === 'paste') {
    openPaste(ref, readClipboardTable(flavours ?? { text: data?.getData('text/plain') ?? '', html: data?.getData('text/html') ?? '' }));
    return;
  }
  if (type === 'cut' && !bridge.props.mode.editable) {
    bridge.announce(announcement({ kind: 'read-only' }));
    return;
  }
  const range = copiedRange(bridge);
  if (!range) return;
  const done = (written: boolean) => {
    if (!written) {
      bridge.announce(BLOCKED);
      return;
    }
    if (type === 'cut') clearCut(ref.current, range.cells);
    else ref.current.announce(announcement({ kind: 'copy', rows: range.rows, columns: range.columns }));
  };
  if (!late && data) {
    data.setData('text/plain', range.text);
    data.setData('text/html', range.html);
    done(true);
    return;
  }
  void writeAsync(range).then(done);
}

/* ---- The cell menu ---- */

type MenuItem = { label: string; act: () => void };

async function clipboardReadGranted(): Promise<boolean> {
  try {
    if (!navigator.clipboard?.read || !navigator.permissions?.query) return false;
    const status = await navigator.permissions.query({ name: 'clipboard-read' as PermissionName });
    return status.state === 'granted';
  } catch {
    return false;
  }
}

async function readClipboardFlavours(): Promise<{ text: string; html: string } | null> {
  try {
    const items = await navigator.clipboard.read();
    let text = '';
    let html = '';
    for (const item of items) {
      if (!text && item.types.includes('text/plain')) text = await (await item.getType('text/plain')).text();
      if (!html && item.types.includes('text/html')) html = await (await item.getType('text/html')).text();
    }
    return { text, html };
  } catch {
    return null;
  }
}

function CellMenu({ bridge: ref, cell, at }: { bridge: BridgeRef; cell: { rowId: string; columnId: string }; at: { x: number; y: number } }) {
  const [open, setOpen] = useState(true);
  const [pasteGranted, setPasteGranted] = useState(false);
  useEffect(() => {
    void clipboardReadGranted().then(setPasteGranted);
  }, []);
  const bridge = ref.current;
  const row = bridge.rows.find((candidate) => candidate.documentId === cell.rowId);
  const column = bridge.columns.find((candidate) => candidate.key === cell.columnId);
  if (!row || !column) return null;
  const editable = bridge.props.mode.editable;
  const field = fieldOf(column);
  const close = () => {
    setOpen(false);
    ref.current.show(null);
  };
  const items: MenuItem[] = [{
    label: 'Copy',
    act: () => {
      const range = copiedRange(ref.current);
      if (range) void writeAsync(range).then((written) => ref.current.announce(written ? announcement({ kind: 'copy', rows: range.rows, columns: range.columns }) : BLOCKED));
    },
  }];
  if (editable) {
    items.push({
      label: 'Cut',
      act: () => {
        const range = copiedRange(ref.current);
        if (range) void writeAsync(range).then((written) => (written ? clearCut(ref.current, range.cells) : ref.current.announce(BLOCKED)));
      },
    });
    if (typeof window === 'undefined' || window.matchMedia(MIN_PASTE_WIDTH).matches) {
      items.push(pasteGranted
        ? { label: 'Paste', act: () => void readClipboardFlavours().then((flavours) => (flavours ? openPaste(ref, readClipboardTable(flavours)) : ref.current.announce(BLOCKED))) }
        : { label: 'Paste (press Ctrl+V)', act: () => ref.current.announce(BLOCKED) });
    }
    items.push({ label: 'Clear', act: () => (ref.current.api ? ref.current.clear(ref.current.api) : undefined) });
  }
  const extra: MenuItem[] = [];
  /* §6: `Open {risk number}` opens the risk's detail sheet. */
  if (bridge.open && bridge.props.sheet && !isNewRow(bridge.set, row.documentId)) extra.push({ label: `Open ${row.riskNumber}`, act: () => ref.current.open?.(row.documentId) });
  if (editable && isNewRow(bridge.set, row.documentId)) extra.push({ label: 'Remove new row', act: () => ref.current.removeRow(row.documentId) });
  const aiReview = bridge.props.aiReview;
  const proposed = editable && aiReview?.mayConfirm ? aiProposedCells([row], [{ rowId: row.documentId, field }], bridge.set) : [];
  if (proposed.length > 0) {
    extra.push({
      label: 'Confirm AI value',
      act: () => void import('./risk-table-bulk').then((bulk) => bulk.confirmAiValues({
        assessmentId: ref.current.props.assessment.documentId,
        cells: proposed,
        riskNumberOf: (riskId) => ref.current.rows.find((candidate) => candidate.documentId === riskId)?.riskNumber ?? null,
        onChanged: () => ref.current.refresh(),
      })),
    });
  }
  if (editable && bridge.set.conflicts?.[row.documentId]?.[field]) {
    const target = { rowId: row.documentId, field };
    extra.push(
      { label: 'Keep mine', act: () => ref.current.record(conflictUndoLabels.keep(column.header, row.riskNumber), ref.current.set, keepMine(ref.current.set, target)) },
      { label: 'Take theirs', act: () => ref.current.record(conflictUndoLabels.take(column.header, row.riskNumber), ref.current.set, takeTheirs(ref.current.set, target)) },
    );
  }
  const run = (item: MenuItem) => {
    close();
    item.act();
  };
  return (
    <DropdownMenu
      modal={false}
      onOpenChange={(next) => {
        if (next) return;
        close();
        ref.current.api?.focusActiveCell();
      }}
      open={open}
    >
      <DropdownMenuTrigger asChild>
        <span aria-hidden="true" className="pointer-events-none fixed size-px" style={{ left: at.x, top: at.y }} tabIndex={-1} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        aria-label={`${row.riskNumber} · ${column.header}`}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          ref.current.api?.focusActiveCell();
        }}
      >
        {items.map((item) => <DropdownMenuItem key={item.label} onSelect={() => run(item)}>{item.label}</DropdownMenuItem>)}
        {extra.length > 0 ? <DropdownMenuSeparator /> : null}
        {extra.map((item) => <DropdownMenuItem key={item.label} onSelect={() => run(item)}>{item.label}</DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Opens the cell menu on a cell, at a point (a right-click's, or the cell's own corner for a key). */
export function openCellMenu(ref: BridgeRef, cell: { rowId: string; columnId: string }, at: { x: number; y: number }): void {
  ref.current.show(<CellMenu key={Date.now()} at={at} bridge={ref} cell={cell} />);
}
