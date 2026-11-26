'use client';

/*
 * The DataTable's grid mode (18-UI-SPEC §2; X-53, X-60; D-04, D-17): a table whose cells a person navigates, selects and
 * edits, following the WAI-ARIA data grid pattern. One tab stop with roving focus over cells (`getTabIndex`), the
 * header row and the identifier column sticky, the DataTable's row heights, density and hairlines, and no pagination.
 *
 * The grid's TanStack features live here only, so a list route that renders the DataTable never loads them (research
 * Answer 1; F-B20): data-table.tsx never imports this module. The grid reuses the DataTable's density, skeleton and phone
 * cards, which data-table.tsx exports (06.6 D-02: extended, never forked). It decides nothing about authority: whether a
 * cell may be edited is the caller's mode, from the server (D-05).
 */

import {
  cellSelectionFeature,
  columnFilteringFeature,
  columnOrderingFeature,
  columnPinningFeature,
  columnResizingFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  createColumnHelper,
  functionalUpdate,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type CellSelectionDirection,
  type CellSelectionRange,
  type CellSelectionState,
  type ColumnOrderState,
  type ColumnSizingState,
  type ColumnVisibilityState,
  type Updater,
} from '@tanstack/react-table';
import { Lock } from 'lucide-react';
import { useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MutableRefObject, type ReactNode } from 'react';

import {
  DataTableDensityToggle,
  DataTableMobileCards,
  DataTableSkeleton,
  tableHeaderMicroClassName,
  useDataTableDensity,
  type DataTableState,
} from '@/components/csrm/data-table';
import { horizontalOverflowAttributes, useHorizontalOverflow } from '@/components/csrm/horizontal-scroll-region';
import { cn } from '@/lib/utils';

export const dataGridFeatures = tableFeatures({
  columnFilteringFeature,
  rowSortingFeature,
  cellSelectionFeature,
  columnPinningFeature,
  columnSizingFeature,
  columnResizingFeature,
  columnOrderingFeature,
  columnVisibilityFeature,
});

export type DataGridColumn = {
  id: string;
  header: string;
  /** The column's width in pixels; the content decides when absent. */
  size?: number;
  /** The identifier column: frozen at the start edge, its cells the rows' headers. */
  pinned?: boolean;
  /** A column no one may edit here: its header carries the 12px `Lock` named `read-only` (X-53). */
  readOnly?: boolean;
  numeric?: boolean;
  /** A long-text column: its cells wrap within 14rem to 28rem (§4 DataTable's long-text rule). */
  wrap?: boolean;
};

export type DataGridCellState = {
  /** The grid's single focus. */
  active: boolean;
  /** Inside the selection. */
  selected: boolean;
  /** Inside a selection of more than one cell (the range treatment). */
  inRange: boolean;
};

/** A cell's place: its row's id and its column's id. */
export type DataGridCellRef = { rowId: string; columnId: string };

/** What the grid's key handler may do, through TanStack's cell selection (moveCellSelection, extendCellSelection, …). */
export type DataGridApi = {
  move: (direction: CellSelectionDirection) => void;
  extend: (direction: CellSelectionDirection) => void;
  selectAll: () => void;
  setFocusedCell: (rowId: string, columnId: string) => void;
  selectRange: (range: CellSelectionRange) => void;
  focusedCell: () => DataGridCellRef | null;
  /** The rows in display order. */
  rowIds: () => string[];
  /** The visible columns in display order. */
  columnIds: () => string[];
  /** Every selected cell, in row-major order. */
  selectedCells: () => DataGridCellRef[];
  /** How many rows the scroll container shows at once, at least one. */
  visibleRowCount: () => number;
  /** Moves DOM focus to the active cell once the grid has rendered it (after an editor closes, or on arrival). */
  focusActiveCell: () => void;
};

export type DataGridProps<TRow extends object> = {
  ariaLabel: string;
  /** The visible caption; it takes focus on arrival, and the first arrow key enters the first row (amendment 4). */
  caption: string;
  columns: readonly DataGridColumn[];
  rows: readonly TRow[];
  getRowId: (row: TRow) => string;
  renderCell: (row: TRow, columnId: string, state: DataGridCellState) => ReactNode;
  /** A key pressed on a cell (never inside an editor). */
  onGridKeyDown: (event: KeyboardEvent<HTMLElement>, api: DataGridApi) => void;
  /** Receives the grid's API on every render, for actions that start outside a key on a cell (an editor's commit). */
  apiRef?: MutableRefObject<DataGridApi | null>;
  cellSelection: CellSelectionState;
  onCellSelectionChange: (updater: Updater<CellSelectionState>) => void;
  columnOrder?: ColumnOrderState;
  onColumnOrderChange?: (order: ColumnOrderState) => void;
  columnVisibility?: ColumnVisibilityState;
  onColumnVisibilityChange?: (visibility: ColumnVisibilityState) => void;
  columnSizing?: ColumnSizingState;
  onColumnSizingChange?: (sizing: ColumnSizingState) => void;
  /** Whether the grid's cells may be edited at all (`aria-readonly` otherwise). */
  editable: boolean;
  /** The id of the cell line, the active cell's description (X-53). */
  describedBy?: string;
  densityUserId: string;
  /** Each row's phone card, in the grid's own list; unused when `mobileList` is given. */
  renderMobileCard?: (row: TRow) => ReactNode;
  /** The page's own phone list below 768px (18-18: the Risks route's cards), in place of the row cards. */
  mobileList?: ReactNode;
  /** The caption's id when a page links to it (18-18: the Risks route's `Skip to risks`); else a generated one. */
  captionId?: string;
  state: DataTableState;
  /** The loading state's name, when the grid is ever shown loading. */
  loadingLabel?: string;
  stateSlots: { empty: ReactNode; error: ReactNode; permission: ReactNode };
  /** The grid's control row (§2.2's toolbar), given the density toggle to place in §2.2's order (18-UI-REVIEW U-03). */
  toolbar?: (density: ReactNode) => ReactNode;
  /** Above the grid, below the toolbar: the cell line (§2.1). */
  beforeGrid?: ReactNode;
  /** The counts at the grid's end edge (X-60). */
  footer?: ReactNode;
  /** A header's content in place of its text (the risk table's sort, menu and resize controls, 18-14); the read-only lock follows it. */
  renderHeader?: (column: DataGridColumn) => ReactNode;
  /** A column's `aria-sort` while the rows are sorted by it. */
  sortOf?: (columnId: string) => 'ascending' | 'descending' | undefined;
  /** In an editable grid, whether a cell is read-only (`aria-readonly` on the cell; Accessibility contract 1.3.1). */
  isReadOnly?: (row: TRow, columnId: string) => boolean;
};

/** A placeholder row's height and the rows' heights, from the DataTable's density (44px comfortable, 36px compact). */
const ROW_HEIGHT_PX = { default: 44, compact: 36 } as const;

function findCellElement(root: HTMLElement, rowId: string, columnId: string): HTMLElement | null {
  for (const element of root.querySelectorAll<HTMLElement>('[data-grid-cell]')) {
    if (element.dataset.rowId === rowId && element.dataset.columnId === columnId) return element;
  }
  return null;
}

function useControllable<T>(value: T | undefined, onChange: ((next: T) => void) | undefined, initial: T) {
  const [own, setOwn] = useState<T>(initial);
  const current = value ?? own;
  const set = (updater: Updater<T>) => {
    const next = functionalUpdate(updater, current);
    if (value === undefined) setOwn(next);
    onChange?.(next);
  };
  return [current, set] as const;
}

export function DataGrid<TRow extends object>({
  ariaLabel,
  caption,
  columns,
  rows,
  getRowId,
  renderCell,
  onGridKeyDown,
  apiRef,
  cellSelection,
  onCellSelectionChange,
  columnOrder: columnOrderProp,
  onColumnOrderChange,
  columnVisibility: columnVisibilityProp,
  onColumnVisibilityChange,
  columnSizing: columnSizingProp,
  onColumnSizingChange,
  editable,
  describedBy,
  densityUserId,
  renderMobileCard,
  mobileList,
  captionId: captionIdProp,
  state,
  loadingLabel,
  stateSlots,
  toolbar,
  beforeGrid,
  footer,
  renderHeader,
  sortOf,
  isReadOnly,
}: DataGridProps<TRow>) {
  const { density, toggleDensity } = useDataTableDensity(densityUserId);
  const generatedCaptionId = useId();
  const captionId = captionIdProp ?? generatedCaptionId;
  const tableRef = useRef<HTMLTableElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  /* A request to focus the active cell, with the element that had focus when it was made (null for none). */
  const pendingFocus = useRef<{ from: Element | null } | null>(null);
  const [, setFocusTick] = useState(0);

  const [columnOrder, setColumnOrder] = useControllable<ColumnOrderState>(columnOrderProp, onColumnOrderChange, []);
  const [columnVisibility, setColumnVisibility] = useControllable<ColumnVisibilityState>(columnVisibilityProp, onColumnVisibilityChange, {});
  const [columnSizing, setColumnSizing] = useControllable<ColumnSizingState>(columnSizingProp, onColumnSizingChange, {});

  const tableColumns = useMemo(() => {
    const helper = createColumnHelper<typeof dataGridFeatures, TRow>();
    return helper.columns(columns.map((column) => helper.accessor((row) => row, {
      id: column.id,
      header: column.header,
      ...(column.size === undefined ? {} : { size: column.size }),
      enableSorting: false,
    })));
  }, [columns]);
  const columnPinning = useMemo(() => ({ start: columns.filter((column) => column.pinned).map((column) => column.id), end: [] }), [columns]);
  const sourceColumns = useMemo(() => new Map(columns.map((column) => [column.id, column])), [columns]);

  const table = useTable({
    features: dataGridFeatures,
    columns: tableColumns,
    data: rows as TRow[],
    getRowId: (row) => getRowId(row),
    // Applying an edit changes the rows; the selection is kept by row id (research Answer 1).
    autoResetCellSelection: false,
    manualFiltering: true,
    manualSorting: true,
    state: { cellSelection, columnOrder, columnVisibility, columnSizing, columnPinning },
    onCellSelectionChange,
    onColumnOrderChange: setColumnOrder,
    onColumnVisibilityChange: setColumnVisibility,
    onColumnSizingChange: setColumnSizing,
  });

  const rowModel = table.getRowModel().rows;
  const visibleColumns = table.getVisibleLeafColumns();
  const anchor = table.getFocusedCell();
  // The active cell, while it is a cell the grid shows: a row the read served but the view leaves out has none.
  const focused = anchor && rowModel.some((row) => row.id === anchor.row.id) && visibleColumns.some((column) => column.id === anchor.column.id) ? anchor : undefined;
  // With no selection yet, the first cell holds the grid's one tab stop.
  const tabStop: DataGridCellRef | null = focused
    ? { rowId: focused.row.id, columnId: focused.column.id }
    : rowModel[0] && visibleColumns[0] ? { rowId: rowModel[0].id, columnId: visibleColumns[0].id } : null;
  const selectedCount = table.getSelectedCellCount();

  const api: DataGridApi = {
    move: (direction) => table.moveCellSelection(direction),
    extend: (direction) => table.extendCellSelection(direction),
    selectAll: () => table.selectAllCells(),
    setFocusedCell: (rowId, columnId) => table.setFocusedCell(rowId, columnId),
    selectRange: (range) => table.selectCellRange(range),
    focusedCell: () => {
      const cell = table.getFocusedCell();
      return cell ? { rowId: cell.row.id, columnId: cell.column.id } : tabStop;
    },
    rowIds: () => table.getRowModel().rows.map((row) => row.id),
    columnIds: () => table.getVisibleLeafColumns().map((column) => column.id),
    selectedCells: () => table.getSelectedCellIds().map((id) => {
      const cell = rowModel.flatMap((row) => row.getVisibleCells()).find((candidate) => candidate.id === id);
      return cell ? { rowId: cell.row.id, columnId: cell.column.id } : null;
    }).filter((cell): cell is DataGridCellRef => cell !== null),
    visibleRowCount: () => {
      const scroller = scrollerRef.current;
      const header = scroller?.querySelector('thead')?.getBoundingClientRect().height ?? 0;
      const height = (scroller?.clientHeight ?? 0) - header;
      return Math.max(1, Math.floor(height / ROW_HEIGHT_PX[density]));
    },
    focusActiveCell: () => {
      pendingFocus.current = { from: document.activeElement };
      setFocusTick((tick) => tick + 1);
    },
  };

  useLayoutEffect(() => {
    if (apiRef) apiRef.current = api;
  });

  /*
   * TanStack steps the arrow keys from the selection's anchor. An anchor the grid doesn't show (a withdrawn risk the read
   * served first, a row Show or a search left out, a hidden column) or no selection at all would leave the keys with
   * nowhere to step from, so the selection starts again at the tab stop, the cell Tab lands on (D-04; §2.5).
   */
  useLayoutEffect(() => {
    if (!focused && tabStop) table.setFocusedCell(tabStop.rowId, tabStop.columnId);
  });

  // Roving focus: while focus is on a cell, it follows the active cell; on request it moves there once rendered.
  useLayoutEffect(() => {
    const root = tableRef.current;
    const current = document.activeElement as HTMLElement | null;
    /*
     * A request belongs to the moment it was made. Once a person has put focus on another control outside the grid (a
     * Show option chosen before the requested row rendered; 16-UI-SPEC §6.3), the grid leaves focus there.
     */
    const pending = pendingFocus.current;
    if (pending && current && current !== pending.from && current !== document.body && !root?.contains(current)) pendingFocus.current = null;
    if (!root || !tabStop) return;
    const onCell = Boolean(current && root.contains(current) && current.dataset.gridCell !== undefined);
    if (!pendingFocus.current && !onCell) return;
    const target = findCellElement(root, tabStop.rowId, tabStop.columnId);
    if (!target) return;
    pendingFocus.current = null;
    if (target === current) return;
    // 2.4.11: focus() leaves a cell partly in view where it is, so it scrolls in by its nearest edges, which the scroll
    // padding keeps clear of the sticky header row and Risk number column (18-REVIEW WG-05).
    target.focus({ preventScroll: true });
    target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  });

  const onKeyDown = (event: KeyboardEvent<HTMLTableElement>) => {
    // Keys inside an editor are the editor's; the grid hears keys pressed on its cells only.
    if ((event.target as HTMLElement).dataset.gridCell === undefined) return;
    onGridKeyDown(event, api);
  };

  const onCaptionKeyDown = (event: KeyboardEvent<HTMLParagraphElement>) => {
    if (!event.key.startsWith('Arrow') || !rowModel[0] || !visibleColumns[0]) return;
    event.preventDefault();
    table.setFocusedCell(rowModel[0].id, visibleColumns[0].id);
    api.focusActiveCell();
  };

  /* §2.1: the end-edge fade while columns are hidden beyond it (§4 DataTable scroll cues; 18-REVIEW WG-17). */
  // 2.4.11 (18-REVIEW WG-05): the hook also writes the sticky Risk number column's width to the scroller, and globals.css's
  // DataTable rule pads an overflowing scroller's inline start by it, so a focused cell scrolls clear of that column.
  const overflow = useHorizontalOverflow(scrollerRef, [state]);
  const rowClass = density === 'compact' ? 'h-9' : 'h-11';
  const skeletonColumns = columns.map((column) => ({ id: column.id, header: column.header }));
  const stateContent =
    state === 'loading' ? (
      <DataTableSkeleton columns={skeletonColumns} density={density} label={loadingLabel ?? ariaLabel} pageSize={10} />
    ) : state === 'empty' ? stateSlots.empty : state === 'error' ? stateSlots.error : state === 'permission' ? stateSlots.permission : null;

  return (
    <section className="space-y-3" aria-label={`${ariaLabel} controls`}>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {(toolbar ?? ((toggle) => toggle))(<DataTableDensityToggle className="max-md:hidden" density={density} onToggle={toggleDensity} />)}
      </div>
      {beforeGrid}
      {stateContent ? (
        <div data-slot="data-table-state">{stateContent}</div>
      ) : (
        <>
          {mobileList ? <div className="md:hidden">{mobileList}</div> : (
            <DataTableMobileCards
              ariaLabel={ariaLabel}
              className="md:hidden"
              items={rowModel.map((row) => ({ id: row.id, content: renderMobileCard?.(row.original) ?? null }))}
            />
          )}
          <div
            ref={scrollerRef}
            data-slot="data-grid-scroller"
            {...horizontalOverflowAttributes(overflow)}
            // Ruling 12: Tab's focus scroll stops with the region's top below the sticky application header; the active
            // cell stops below the sticky header row (scroll-pt-10, the row's h-10; 2.4.11). A one-cell grid, so the
            // end-edge fade shares the caption's and the table's cell (globals.css).
            className="relative hidden max-h-[80dvh] min-h-80 scroll-mt-header-h-sm scroll-pt-10 overflow-auto rounded-lg border border-border bg-surface md:grid md:scroll-mt-header-h-md"
          >
            <div>
            {/*
              The grid's visible name and its arrival focus target (amendment 4). It sits just before the table, not as its
              <caption>: a focusable caption is not an allowed child of role="grid" (axe aria-required-children; 18-05).
            */}
            <p
              id={captionId}
              data-slot="data-grid-caption"
              tabIndex={-1}
              className="px-4 py-2 text-left text-sm font-medium text-foreground outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              onKeyDown={onCaptionKeyDown}
            >
              {caption}
            </p>
            <table
              ref={tableRef}
              role="grid"
              aria-labelledby={captionId}
              aria-rowcount={rowModel.length + 1}
              aria-colcount={visibleColumns.length}
              aria-readonly={editable ? undefined : true}
              aria-multiselectable={true}
              className="w-full border-separate border-spacing-0 text-[length:var(--text-table-size)]"
              onKeyDown={onKeyDown}
            >
              <thead className="sticky top-0 z-20 bg-surface">
                {table.getHeaderGroups().map((group) => (
                  <tr key={group.id} aria-rowindex={1}>
                    {group.headers.map((header) => {
                      const source = sourceColumns.get(header.column.id);
                      const width = columnSizing[header.column.id];
                      return (
                        <th
                          key={header.id}
                          role="columnheader"
                          scope="col"
                          aria-sort={sortOf?.(header.column.id) ?? 'none'}
                          data-header-id={header.column.id}
                          style={width === undefined ? undefined : { width, minWidth: width, maxWidth: width }}
                          className={cn(
                            'h-10 border-b border-border bg-surface px-4 text-left whitespace-nowrap',
                            tableHeaderMicroClassName,
                            source?.numeric && 'text-right',
                            source?.pinned ? 'sticky left-0 z-30' : 'relative',
                          )}
                        >
                          <span className="inline-flex items-center gap-1">
                            {source && renderHeader ? renderHeader(source) : source?.header}
                            {source?.readOnly ? <Lock role="img" aria-label="read-only" className="size-3 text-muted-foreground" /> : null}
                          </span>
                        </th>
                      );
                    })}
                  </tr>
                ))}
              </thead>
              <tbody>
                {rowModel.map((row, rowIndex) => (
                  <tr key={row.id} aria-rowindex={rowIndex + 2} data-row-id={row.id} className={cn('group', rowClass)}>
                    {row.getVisibleCells().map((cell) => {
                      const source = sourceColumns.get(cell.column.id);
                      const active = tabStop?.rowId === row.id && tabStop.columnId === cell.column.id;
                      const selected = cell.getIsSelected();
                      const inRange = selected && selectedCount > 1;
                      const width = columnSizing[cell.column.id];
                      const shared = {
                        'data-grid-cell': '',
                        'data-row-id': row.id,
                        'data-column-id': cell.column.id,
                        tabIndex: active ? 0 : -1,
                        'aria-selected': selected,
                        'aria-readonly': editable && isReadOnly?.(row.original, cell.column.id) ? true : undefined,
                        'aria-describedby': active ? describedBy : undefined,
                        onMouseDown: cell.getSelectionStartHandler(),
                        onMouseEnter: cell.getSelectionExtendHandler(),
                        style: width === undefined ? undefined : { width, minWidth: width, maxWidth: width },
                        className: cn(
                          'border-b border-border px-4 py-0 align-middle outline-none group-last:border-b-0',
                          'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                          source?.numeric ? 'text-right tabular-nums' : 'text-left',
                          source?.wrap ? 'whitespace-normal wrap-anywhere min-w-56 max-w-md' : 'whitespace-nowrap',
                          source?.pinned && 'sticky left-0 z-10 bg-surface',
                          inRange && 'bg-selection',
                        ),
                      } as const;
                      const content = renderCell(row.original, cell.column.id, { active, selected, inRange });
                      return source?.pinned ? (
                        <th key={cell.id} role="rowheader" scope="row" {...shared} className={cn(shared.className, 'font-normal')}>
                          {content}
                        </th>
                      ) : (
                        <td key={cell.id} role="gridcell" {...shared}>
                          {content}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
        </>
      )}
      {footer ? <div className="flex flex-wrap items-center justify-end gap-2 text-xs text-muted-foreground tabular-nums">{footer}</div> : null}
    </section>
  );
}
