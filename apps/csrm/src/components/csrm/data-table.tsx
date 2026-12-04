'use client';

import {
  columnFilteringFeature,
  createColumnHelper,
  functionalUpdate,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type SortingState,
} from '@tanstack/react-table';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronsUpDown, ChevronUp, Rows3, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  applyColumnChoice,
  readStoredColumnChoice,
  resolveColumnChoice,
  writeStoredColumnChoice,
  type OfferedColumn,
  type StoredColumnChoice,
} from '@/components/csrm/column-choice-storage';
import {
  DataTableSkeleton,
  layoutClasses,
  tableHeaderMicroClassName,
  type DataTableContainerWidth,
  type DataTableDensity,
  type DataTableSkeletonColumn,
} from '@/components/csrm/data-table-skeleton';
import {
  horizontalOverflowAttributes,
  horizontalScrollRegionFocusClassName,
  horizontalScrollRegionProps,
  useHorizontalOverflow,
} from '@/components/csrm/horizontal-scroll-region';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';

export { DataTableSkeleton, tableHeaderMicroClassName, type DataTableContainerWidth, type DataTableDensity, type DataTableSkeletonColumn };

/*
 * 18-03 (X-61; F-B20): the column chooser loads on demand, and only for a list that passes `columnChoice`, so a table
 * without one (the participant page, a request's files) loads none of it.
 */
const ColumnChooser = dynamic(() => import('./column-chooser').then((module) => module.ColumnChooser), { ssr: false });

const dataTableFeatures = tableFeatures({
  columnFilteringFeature,
  rowSortingFeature,
  rowPaginationFeature,
});

export type DataTableState = 'populated' | 'loading' | 'empty' | 'error' | 'permission';
export type DataTableNumericKind = 'magnitude' | 'identity';

const sortableHeaderTextTransformClassName = 'uppercase';

export type DataTableColumn<TData extends object> = {
  id?: string;
  accessorKey: keyof TData & string;
  header: string;
  cell?: (value: unknown, row: TData) => ReactNode;
  enableSorting?: boolean;
  numeric?: DataTableNumericKind;
  /**
   * A long-text column (direction §4 DataTable, X-3): its cells wrap within 14rem to 28rem instead
   * of forcing the table wide; the cell content clamps itself to two lines. The header is unchanged.
   */
  wrap?: boolean;
  /**
   * The header is for assistive technology only (an actions column, 14-UI-SPEC §3.2): the table keeps its header cell,
   * so every column is named (1.3.1), and shows nothing in it.
   */
  headerHidden?: boolean;
  /**
   * UR-13 (17-UI-SPEC accessibility contract 1.3.1): the column names its row, so its body cells render as row headers
   * (`<th scope="row">`) styled exactly as cells. Off by default, so every other table renders as before.
   */
  rowHeader?: boolean;
};

/**
 * X-3 bounds as mapped utilities: `min-w-56` is 14rem and `max-w-md` is 28rem. `wrap-anywhere` lets an
 * unbroken token (a URL, a file name) break, so the column's min-content never exceeds 14rem and one such
 * value cannot push the columns after it off screen.
 */
const wrapColumnClassName = 'whitespace-normal wrap-anywhere min-w-56 max-w-md';

/**
 * What a list's row hook may set on a row's `tr` (14-UI-REVIEW UI-04): its classes, and `data-pending` while the row's
 * change waits for the server, so the whole row can read as pending.
 */
export type DataTableRowProps = {
  className?: string;
  'data-pending'?: true | undefined;
};

export type DataTableFilter = {
  id: string;
  label: string;
  value: string;
};

export type DataTableProps<TData extends object> = {
  ariaLabel: string;
  columns: DataTableColumn<TData>[];
  data: TData[];
  densityUserId: string;
  filters?: DataTableFilter[];
  getRowId: (row: TData) => string;
  /**
   * An opt-in row hook (14-UI-REVIEW UI-04): classes and `data-pending` for a row's `tr`, so a list can show a whole row as
   * pending where its cells alone would leave part of it looking settled. Absent by default, so a table that does not
   * ask renders every row exactly as before.
   */
  getRowProps?: (row: TData) => DataTableRowProps;
  /**
   * False for a list that is never paged (a request's files, at most 20 active ones; 14-UI-SPEC §3.2): no pager and no
   * results count, because the section around it counts it. The density toggle stays. Defaults to true.
   */
  paginated?: boolean;
  onClearFilter?: (id: string) => void;
  onClearFilters?: () => void;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  onSortingChange?: (sorting: SortingState) => void;
  page: number;
  pageSize: number;
  pageSizeOptions?: readonly number[];
  renderMobileCard: (row: TData) => ReactNode;
  /**
   * Which width chooses between the cards and the table. By default the viewport's: the cards below 768px and the table
   * from 768px, as every list. A list whose table needs more room than its column may give (a request's files; the Phase
   * 14 pilot's walk, D2; 14-UI-SPEC §3.2) names the width its table needs: its own width then chooses, the table from that
   * width and the cards below it. `never` shows the cards at every width, for a table that measured wider than its list.
   */
  tableFrom?: DataTableContainerWidth | 'never';
  sorting?: SortingState;
  state: DataTableState;
  loadingLabel: string;
  stateSlots: {
    empty: ReactNode;
    error: ReactNode;
    permission: ReactNode;
  };
  totalCount: number;
  /** Phase 20 (20-UI-SPEC §2.1): the count in the list's own noun (`{n} {risk|risks}`); `{n} results` when absent. */
  countLabel?: (count: number) => string;
  /**
   * 18-03 (D-10; 18-UI-SPEC §5.4): the list's column chooser, remembered per browser per list (`listKey`) as density is.
   * `offered` names every column it offers by its id, the identifier first and fixed, with each one's default. Absent by
   * default, so a table that does not ask shows every column as before and loads no chooser.
   */
  columnChoice?: { listKey: string; offered: readonly OfferedColumn[] };
};

function densityStorageKey(userId: string) {
  return `csrm:data-table-density:${userId}`;
}

/* A storage that throws (a privacy mode, a blocked origin) leaves the default density and the table working. */
function readDensity(userId: string): DataTableDensity {
  try {
    return window.localStorage.getItem(densityStorageKey(userId)) === 'compact' ? 'compact' : 'default';
  } catch {
    return 'default';
  }
}

function columnClasses(numeric: DataTableNumericKind | undefined) {
  if (numeric === 'magnitude') return 'text-right tabular-nums';
  if (numeric === 'identity') return 'text-left tabular-nums';
  return 'text-left';
}

function SortIndicator({ direction }: { direction: false | 'asc' | 'desc' }) {
  if (direction === 'asc') return <ChevronUp aria-hidden="true" />;
  if (direction === 'desc') return <ChevronDown aria-hidden="true" />;
  // The unsorted cue is interaction-only, so it does not print; a direction cue states the printed order (X-4).
  return <ChevronsUpDown aria-hidden="true" className="text-muted-foreground" data-print="hidden" />;
}

/**
 * The density a table is read at, remembered per browser under the list's key (`csrm:data-table-density:{id}`), and its
 * toggle. The DataTable and the grid (data-grid.tsx) share it, so both read the same 44px and 36px rows.
 */
export function useDataTableDensity(densityUserId: string) {
  const [density, setDensity] = useState<DataTableDensity>('default');

  useEffect(() => {
    setDensity(readDensity(densityUserId));
  }, [densityUserId]);

  const toggleDensity = () => {
    const nextDensity = density === 'default' ? 'compact' : 'default';
    try {
      window.localStorage.setItem(densityStorageKey(densityUserId), nextDensity);
    } catch {
      // The density still applies for this visit.
    }
    setDensity(nextDensity);
  };

  return { density, toggleDensity };
}

/** The density toggle, unchanged: an outline small pill naming the density it switches to. */
export function DataTableDensityToggle({ className, density, onToggle }: {
  className?: string;
  density: DataTableDensity;
  onToggle: () => void;
}) {
  return (
    <Button type="button" variant="outline" size="sm" className={className} data-print="hidden" onClick={onToggle}>
      <Rows3 aria-hidden="true" />
      {density === 'default' ? 'Use compact density' : 'Use default density'}
    </Button>
  );
}

/** The phone cards: a list of records, so assistive technology announces the count. */
export function DataTableMobileCards({ ariaLabel, className, items }: {
  ariaLabel: string;
  className?: string;
  items: readonly { id: string; content: ReactNode }[];
}) {
  return (
    <div data-slot="data-table-mobile" role="list" aria-label={ariaLabel} className={cn('space-y-2', className)}>
      {items.map((item) => (
        <div key={item.id} role="listitem" className="rounded-lg border border-border bg-surface p-3">
          {item.content}
        </div>
      ))}
    </div>
  );
}

export function DataTable<TData extends object>({
  ariaLabel,
  columnChoice,
  columns: listColumns,
  data,
  densityUserId,
  filters = [],
  getRowId,
  getRowProps,
  paginated = true,
  onClearFilter,
  onClearFilters,
  onPageChange,
  onPageSizeChange,
  onSortingChange,
  page,
  pageSize,
  pageSizeOptions = [10, 25, 50, 100],
  renderMobileCard,
  sorting = [],
  state,
  tableFrom,
  loadingLabel,
  stateSlots,
  totalCount,
  countLabel,
}: DataTableProps<TData>) {
  const { density, toggleDensity } = useDataTableDensity(densityUserId);
  const listKey = columnChoice?.listKey;
  const [storedChoice, setStoredChoice] = useState<StoredColumnChoice | null>(null);
  useEffect(() => {
    setStoredChoice(listKey ? readStoredColumnChoice(listKey) : null);
  }, [listKey]);
  const choice = columnChoice ? resolveColumnChoice(columnChoice.offered, storedChoice) : null;
  const defaultChoice = columnChoice ? resolveColumnChoice(columnChoice.offered, null) : null;
  const columns = choice ? applyColumnChoice(listColumns, (column) => column.id ?? column.accessorKey, choice) : listColumns;
  const changeChoice = (next: StoredColumnChoice | null) => {
    setStoredChoice(next);
    if (listKey) writeStoredColumnChoice(listKey, next);
  };
  // The desktop scroller mounts only in the populated state; the observer on its table follows
  // every change of rows, columns or density from there.
  const scrollerRef = useRef<HTMLDivElement>(null);
  const overflow = useHorizontalOverflow(scrollerRef, [state]);
  const sticky = overflow.overflowing;

  // Sorting is a caller capability; it must stay in the memo key so a handler supplied after
  // the first render enables sorting rather than being ignored.
  const sortable = Boolean(onSortingChange);
  const tableColumns = useMemo(() => {
    const helper = createColumnHelper<typeof dataTableFeatures, TData>();
    const usedIds = new Set<string>();

    return helper.columns(
      columns.map((column, index) => {
        const baseId = column.id ?? column.accessorKey;
        const id = usedIds.has(baseId) ? `${baseId}-${index}` : baseId;
        usedIds.add(baseId);

        return helper.accessor((row) => row[column.accessorKey], {
          id,
          header: column.header,
          enableSorting: sortable && Boolean(column.enableSorting),
          cell: (context) => {
            const value = context.getValue();
            return column.cell ? column.cell(value, context.row.original) : String(value ?? '');
          },
        });
      }),
    );
  }, [columns, sortable]);

  const pagination = useMemo(() => ({ pageIndex: Math.max(0, page - 1), pageSize }), [page, pageSize]);
  const columnFilters = useMemo(
    () => filters.map((filter) => ({ id: filter.id, value: filter.value })),
    [filters],
  );
  const table = useTable({
    features: dataTableFeatures,
    columns: tableColumns,
    data,
    getRowId,
    manualFiltering: true,
    manualSorting: true,
    manualPagination: true,
    rowCount: totalCount,
    state: { sorting, pagination, columnFilters },
    onSortingChange: onSortingChange
      ? (updater) => onSortingChange(functionalUpdate(updater, sorting))
      : undefined,
  });

  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
  const rowClass = density === 'compact' ? 'h-9' : 'h-11';
  const layout = layoutClasses(tableFrom);
  const stateContent =
    state === 'loading' ? (
      <DataTableSkeleton columns={columns} density={density} label={loadingLabel} layout={layout} pageSize={pageSize} />
    ) : state === 'empty' ? (
      stateSlots.empty
    ) : state === 'error' ? (
      stateSlots.error
    ) : state === 'permission' ? (
      stateSlots.permission
    ) : null;

  return (
    <section className={cn('space-y-3', tableFrom !== undefined && tableFrom !== 'never' && '@container')} aria-label={`${ariaLabel} controls`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {filters.map((filter) => (
            <span key={filter.id} className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-surface-muted px-2 text-xs text-foreground">
              {filter.label}: {filter.value}
              {onClearFilter ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Remove ${filter.label} filter`}
                  data-print="hidden"
                  onClick={() => onClearFilter(filter.id)}
                >
                  <X aria-hidden="true" />
                </Button>
              ) : null}
            </span>
          ))}
          {filters.length > 0 && onClearFilters ? (
            <Button type="button" variant="link" size="sm" data-print="hidden" onClick={onClearFilters}>
              Clear filters
            </Button>
          ) : null}
        </div>
        {/* The chip labels and the counts print; the controls around them do not (X-4). */}
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          {state === 'loading' || !paginated ? null : <output className="tabular-nums">{countLabel ? countLabel(totalCount) : `${new Intl.NumberFormat('en-AU').format(totalCount)} ${totalCount === 1 ? 'result' : 'results'}`}</output>}
          {columnChoice && choice && defaultChoice ? (
            <ColumnChooser
              className={layout.toggle}
              columns={columnChoice.offered.map((column, index) => ({ id: column.id, header: column.header, fixed: index === 0 }))}
              defaultVisible={defaultChoice.visible}
              modified={choice.visible.join() !== defaultChoice.visible.join() || choice.order.join() !== defaultChoice.order.join()}
              onChange={changeChoice}
              onReset={() => changeChoice(null)}
              order={choice.order}
              resetLabel="Reset to default"
              visible={choice.visible}
            />
          ) : null}
          <DataTableDensityToggle className={layout.toggle} density={density} onToggle={toggleDensity} />
        </div>
      </div>

      {stateContent ? (
        // The state primitives draw their own frame; wrapping them again nests two boxes.
        <div data-slot="data-table-state">{stateContent}</div>
      ) : (
        <>
          <DataTableMobileCards
            ariaLabel={ariaLabel}
            className={layout.cards}
            items={table.getRowModel().rows.map((row) => ({ id: row.id, content: renderMobileCard(row.original) }))}
          />

          <div
            ref={scrollerRef}
            data-slot="data-table-desktop"
            {...horizontalScrollRegionProps(ariaLabel, overflow.overflowing)}
            {...horizontalOverflowAttributes(overflow)}
            className={cn(
              // The table primitive wraps every table in its own overflow container. Inside
              // DataTable that inner box must not scroll: this scroller is the region while the
              // table overflows, so it is the one keyboard users focus and the one sticky cells
              // anchor to. It is a one-cell grid so the end-edge scroll cue can share the table's
              // cell (globals.css).
              // Ruling 12: Tab's focus scroll into a region taller than the window stops below the sticky application header.
              'scroll-pt-10 scroll-mt-header-h-sm md:scroll-mt-header-h-md overflow-auto rounded-lg border border-border bg-surface [&>[data-slot=table-container]]:overflow-visible',
              layout.table,
              overflow.overflowing && horizontalScrollRegionFocusClassName,
            )}
          >
            {/*
              * Separated borders: each cell draws its own rules, as the report cross-tab's do. The pinned
              * identifier column's end hairline then moves with the column while the table scrolls; a
              * collapsed border belongs to the table's grid line and slid under the pinned column (W-2).
              */}
            <Table aria-label={ariaLabel} className="border-separate border-spacing-0 text-[length:var(--text-table-size)]">
              <TableHeader
                aria-label="Table header"
                className="sticky top-0 z-10 bg-surface/95 backdrop-blur-sm"
              >
                {table.getHeaderGroups().map((headerGroup) => (
                  <TableRow key={headerGroup.id} className="hover:bg-transparent">
                    {headerGroup.headers.map((header, index) => {
                      const sourceColumn = columns[index];
                      const sorted = header.column.getIsSorted();
                      return (
                        <TableHead
                          key={header.id}
                          aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none'}
                          className={cn(
                            'h-10 scroll-mt-10 border-b border-border px-4',
                            tableHeaderMicroClassName,
                            columnClasses(sourceColumn?.numeric),
                            // The identifier column and its hairline exist only while the table scrolls.
                            sticky && index === 0 && 'sticky left-0 z-20 border-r border-border bg-surface',
                          )}
                        >
                          {header.isPlaceholder ? null : header.column.getCanSort() ? (
                            <button
                              type="button"
                              className={cn(
                                'inline-flex min-h-6 min-w-6 items-center gap-1 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                                sortableHeaderTextTransformClassName,
                                sourceColumn?.numeric === 'magnitude' && 'ml-auto',
                              )}
                              aria-label={`Sort by ${sourceColumn?.header ?? header.id}`}
                              onClick={() => header.column.toggleSorting(sorted === 'asc')}
                            >
                              <span>{sourceColumn?.header}</span>
                              <SortIndicator direction={sorted} />
                            </button>
                          ) : (
                            <span className={cn(sourceColumn?.headerHidden && 'sr-only')}>{sourceColumn?.header}</span>
                          )}
                        </TableHead>
                      );
                    })}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody aria-label="Table body">
                {table.getRowModel().rows.map((row) => {
                  const rowProps = getRowProps?.(row.original);
                  return (
                    <TableRow
                      key={row.id}
                      className={cn(
                        'scroll-mt-10 transition-colors duration-80 ease-standard hover:bg-surface-hover [&_button]:min-h-6 [&_button]:min-w-6',
                        'group',
                        rowClass,
                        rowProps?.className,
                      )}
                      {...(rowProps?.['data-pending'] ? { 'data-pending': true } : {})}
                    >
                      {row.getAllCells().map((cell, index) => {
                        const cellClassName = cn(
                          'border-b border-border px-4 py-0 text-[length:var(--text-table-size)] group-last:border-b-0',
                          columnClasses(columns[index]?.numeric),
                          columns[index]?.wrap && wrapColumnClassName,
                          sticky
                            && index === 0
                            && // The hover tint is an alpha colour, so it is layered over the opaque
                            // surface rather than replacing it; otherwise scrolled cells show through.
                            'sticky left-0 z-10 border-r border-border bg-surface group-hover:bg-[image:linear-gradient(var(--surface-hover),var(--surface-hover))] group-data-[state=selected]:bg-surface-selected',
                        );
                        // UR-13: a row-header column's cell is the row's `th`, with the cell's slot, alignment and weight.
                        return columns[index]?.rowHeader ? (
                          <th key={cell.id} className={cn('p-2 text-left align-middle font-normal whitespace-nowrap', cellClassName)} data-slot="table-cell" scope="row">
                            <table.FlexRender cell={cell} />
                          </th>
                        ) : (
                          <TableCell key={cell.id} className={cellClassName}>
                            <table.FlexRender cell={cell} />
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      {paginated ? <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
        {onPageSizeChange ? (
          <label className="flex items-center gap-2" data-print="hidden">
            Rows per page
            <select
              aria-label="Rows per page"
              className="h-8 rounded-md border border-input bg-surface px-2 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={pageSize}
              onChange={(event) => onPageSizeChange(Number(event.target.value))}
            >
              {pageSizeOptions.map((size) => (
                <option key={size} value={size}>{size}</option>
              ))}
            </select>
          </label>
        ) : <span />}
        <div className="flex items-center gap-2">
          {state === 'loading' ? null : <output className="tabular-nums">Page {page} of {pageCount}</output>}
          <Button
            type="button"
            variant="outline"
            size="icon-xs"
            aria-label="Previous page"
            data-print="hidden"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-xs"
            aria-label="Next page"
            data-print="hidden"
            disabled={page >= pageCount}
            onClick={() => onPageChange(page + 1)}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
      </div> : null}
    </section>
  );
}
