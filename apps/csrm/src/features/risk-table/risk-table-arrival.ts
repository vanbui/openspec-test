import type { MutableRefObject } from 'react';

import type { DataGridApi } from '@/components/csrm/data-grid';
import type { ChangeSet } from './risk-table-domain';
import { BUILT_IN_VIEWS, searchParamsFromView, STANDARD_VIEW_ID, type RiskTableFilter } from './risk-table-view';

/*
 * The Risks route's arrival links (18-17; 18-UI-SPEC §1.2, UI-D15, UI-D16). A readiness row opens Risks with the cell that
 * needs work active (`?cell={risk number}.{column key}`), and the Overview's `Review changes` opens it with only the rows
 * holding unsaved changes (`changes=1`). The table loads this module only when the address keeps one of them, so the
 * grid's first load carries none of it (E-1). Both are presentation only: what a person may change is the server's.
 *
 * It also forwards the old addresses into risks (ruling 18): the Overview's `?risks=withdrawn` and `?risks=awaiting`, and a
 * card fragment (`risk-{documentId}{part}`), which old bookmarks and the destinations Strapi still serves name, so each
 * opens the Risks route's filter or the risk's sheet.
 */

type Kept = readonly (readonly [string, string])[];
type ArrivalRow = { readonly documentId: string; readonly riskNumber: string };
export type ArrivalCell = { rowId: string; columnId: string };

/**
 * `?cell=`'s cell among the rows the grid shows: its column when the view shows it, else the row's Risk number, so the
 * arrival still names the risk. A risk the grid does not show, or a malformed value, names none.
 */
export function arrivalCell(keep: Kept, rows: readonly ArrivalRow[], rowIds: readonly string[], columnIds: readonly string[]): ArrivalCell | null {
  const value = keep.find(([name]) => name === 'cell')?.[1] ?? '';
  const at = value.lastIndexOf('.');
  if (at < 1) return null;
  const riskNumber = value.slice(0, at);
  const columnId = value.slice(at + 1);
  const row = rows.find((candidate) => candidate.riskNumber === riskNumber && rowIds.includes(candidate.documentId));
  return row ? { rowId: row.documentId, columnId: columnIds.includes(columnId) ? columnId : 'riskNumber' } : null;
}

/**
 * `changes=1`'s rows: every row holding an edit or a pending control, and every new row. Null, so every row shows, while
 * the change set holds none (before a kept set is restored, or once it is saved or discarded) or the address asks none.
 */
export function changedRowIds(keep: Kept, set: ChangeSet): ReadonlySet<string> | null {
  if (!keep.some(([name, value]) => name === 'changes' && value === '1')) return null;
  const ids = new Set([...Object.keys(set.edits), ...(set.controls ?? []).map((control) => control.rowId), ...set.newRows.map((row) => row.key)]);
  return ids.size > 0 ? ids : null;
}

/**
 * Lands on `?cell=`'s cell: it becomes the active cell, so the cell line shows it, and it scrolls into view. Focus goes to
 * the grid's caption (orchestrator amendment 4) and stays there until the first arrow key, which enters that cell rather
 * than the first row. The arrival is spent once that key is pressed or focus leaves the caption.
 */
export function landOnCell(keep: Kept, rows: readonly ArrivalRow[], apiRef: MutableRefObject<DataGridApi | null>, root: HTMLElement | null, openSheet?: (rowId: string) => unknown): void {
  /* A card fragment with no `?risk=` (an old address, or one Strapi serves) opens that risk's sheet, which lands its part. */
  const named = keep.some(([name]) => name === 'risk') ? null : fragmentRisk(fragmentId(window.location.hash), rows);
  if (named && openSheet) openSheet(named.risk.documentId);
  const api = apiRef.current;
  if (!api || !root) return;
  const cell = arrivalCell(keep, rows, api.rowIds(), api.columnIds());
  const caption = root.querySelector<HTMLElement>('[data-slot="data-grid-caption"]');
  if (!cell || !caption) return;
  api.setFocusedCell(cell.rowId, cell.columnId);
  const spend = () => {
    caption.removeEventListener('keydown', enter);
    caption.removeEventListener('blur', spend);
  };
  const enter = (event: KeyboardEvent) => {
    if (!event.key.startsWith('Arrow')) return;
    // The grid's own caption key would enter the first row; this arrival's first key enters its cell instead.
    event.preventDefault();
    event.stopPropagation();
    spend();
    apiRef.current?.setFocusedCell(cell.rowId, cell.columnId);
    apiRef.current?.focusActiveCell();
  };
  caption.addEventListener('keydown', enter);
  caption.addEventListener('blur', spend);
  caption.focus({ preventScroll: true });
  requestAnimationFrame(() => {
    for (const element of root.querySelectorAll<HTMLElement>('[data-grid-cell]')) {
      if (element.dataset.rowId === cell.rowId && element.dataset.columnId === cell.columnId) element.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
  });
}

/** A fragment's id, decoded, or null for none or one that does not decode (as useHashLanding reads it). */
function fragmentId(hash: string): string | null {
  try {
    return hash.length > 1 ? decodeURIComponent(hash.slice(1)) : null;
  } catch {
    return null;
  }
}

/** The risk and the part of its card that a fragment id (decoded: `risk-{documentId}{part}`) names among `risks`, or null. */
export function fragmentRisk<T extends { readonly documentId: string }>(id: string | null, risks: readonly T[]): { risk: T; part: string } | null {
  if (!id?.startsWith('risk-')) return null;
  const rest = id.slice('risk-'.length);
  let found: { risk: T; part: string } | null = null;
  for (const risk of risks) {
    const length = risk.documentId.length;
    const named = length > 0 && rest.startsWith(risk.documentId) && (rest.length === length || rest[length] === '-');
    if (named && (!found || length > found.risk.documentId.length)) found = { risk, part: rest.slice(length) };
  }
  return found;
}

const AWAITING: RiskTableFilter = { key: 'decision', kind: 'oneOf', value: ['awaiting-owner', 'awaiting-executive'] };

/**
 * The Risks route's address for the Overview's old `?risks=` value: `withdrawn` opens Withdrawn, and `awaiting` the active
 * risks under the decision column's two awaiting states; any other value forwards nowhere.
 */
export function risksForwardHref(assessmentId: string, value: string | string[] | undefined): string | null {
  const path = `/app/review/assessments/${encodeURIComponent(assessmentId)}/risks`;
  if (value === 'withdrawn') return `${path}?show=withdrawn`;
  if (value !== 'awaiting') return null;
  const standard = BUILT_IN_VIEWS.standard.definition;
  return `${path}?${searchParamsFromView({ view: STANDARD_VIEW_ID, definition: { ...standard, filters: [AWAITING] }, search: '', show: 'active' }, standard)}`;
}
