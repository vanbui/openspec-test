/*
 * The DataTable's loading skeleton and the layout classes it shares with the table (18-PLAN-CHECK execution ruling E-1,
 * T-a). A module apart from data-table.tsx, which carries @tanstack/react-table, so a list that loads its DataTable on
 * demand (the Files list) can show the DataTable's own loading state while the table comes. data-table.tsx re-exports
 * everything here, so its importers are unchanged.
 */

import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';

export type DataTableDensity = 'default' | 'compact';

export const tableHeaderMicroClassName =
  'font-mono text-[length:var(--text-micro-size)] font-normal uppercase tracking-[var(--tracking-micro)] text-muted-foreground';

/**
 * Container widths from which a list's table is chosen over its cards (`tableFrom`). Each names the width its table
 * needs, so the classes below are written out in full for Tailwind to find.
 */
export type DataTableContainerWidth = '54rem' | '60rem' | '65rem' | '70rem';

/** Which elements show where: the cards, the table's scroller, the density toggle and the two loading layouts. */
export type LayoutClasses = { cards: string; table: string; toggle: string; loadingCards: string; loadingTable: string };

/* Every list by default: the cards below 768px, the table from 768px (X-21), and the toggle only with the table (O5). */
const viewportLayout: LayoutClasses = {
  cards: 'md:hidden', table: 'hidden md:grid', toggle: 'max-md:hidden', loadingCards: 'md:hidden', loadingTable: 'hidden md:block',
};

/* The cards at every width, for a table that measured wider than its container. */
const cardsLayout: LayoutClasses = { cards: '', table: 'hidden', toggle: 'hidden', loadingCards: '', loadingTable: 'hidden' };

/* By the list's own width (its section is the `@container`): the table from the width it needs, the cards below it. */
const containerLayouts: Readonly<Record<DataTableContainerWidth, LayoutClasses>> = {
  '54rem': { cards: '@min-[54rem]:hidden', table: 'hidden @min-[54rem]:grid', toggle: '@max-[54rem]:hidden', loadingCards: '@min-[54rem]:hidden', loadingTable: 'hidden @min-[54rem]:block' },
  '60rem': { cards: '@min-[60rem]:hidden', table: 'hidden @min-[60rem]:grid', toggle: '@max-[60rem]:hidden', loadingCards: '@min-[60rem]:hidden', loadingTable: 'hidden @min-[60rem]:block' },
  '65rem': { cards: '@min-[65rem]:hidden', table: 'hidden @min-[65rem]:grid', toggle: '@max-[65rem]:hidden', loadingCards: '@min-[65rem]:hidden', loadingTable: 'hidden @min-[65rem]:block' },
  '70rem': { cards: '@min-[70rem]:hidden', table: 'hidden @min-[70rem]:grid', toggle: '@max-[70rem]:hidden', loadingCards: '@min-[70rem]:hidden', loadingTable: 'hidden @min-[70rem]:block' },
};

export function layoutClasses(tableFrom: DataTableContainerWidth | 'never' | undefined): LayoutClasses {
  if (tableFrom === undefined) return viewportLayout;
  return tableFrom === 'never' ? cardsLayout : containerLayouts[tableFrom];
}

/** A skeleton column: the DataTable's columns and the grid's both carry a header and an id or accessor key. */
export type DataTableSkeletonColumn = { id?: string; accessorKey?: string; header: string; headerHidden?: boolean };

/** The loading skeleton: the table's columns over placeholder rows at its density, and cards below its width. */
export function DataTableSkeleton({ columns, density, label, layout = viewportLayout, pageSize }: {
  columns: readonly DataTableSkeletonColumn[];
  density: DataTableDensity;
  label: string;
  layout?: LayoutClasses;
  pageSize: number;
}) {
  const rowClass = density === 'compact' ? 'h-9' : 'h-11';

  return (
    <div role="status" aria-label={label} aria-live="polite">
      <span className="sr-only">{label}</span>
      <div data-slot="data-table-loading-mobile" className={cn('space-y-2', layout.loadingCards)}>
        {Array.from({ length: pageSize }, (_, rowIndex) => (
          <div key={rowIndex} className={cn('space-y-2 rounded-lg border border-border bg-surface p-3', rowClass)}>
            <Skeleton className="h-3 w-2/5" />
            <Skeleton className="h-4 w-4/5" />
          </div>
        ))}
      </div>
      <div data-slot="data-table-loading-desktop" className={cn('overflow-hidden rounded-lg border border-border bg-surface [&>[data-slot=table-container]]:overflow-visible', layout.loadingTable)}>
        <Table aria-label={`${label} layout`} className="text-[length:var(--text-table-size)]">
          <TableHeader className="border-b border-border bg-surface/95">
            <TableRow className="hover:bg-transparent">
              {columns.map((column, columnIndex) => (
                <TableHead key={`${column.id ?? column.accessorKey}-${columnIndex}`} className={cn('h-10 px-4', tableHeaderMicroClassName)}>
                  {column.headerHidden ? <span className="sr-only">{column.header}</span> : column.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {Array.from({ length: pageSize }, (_, rowIndex) => (
              <TableRow key={rowIndex} data-testid="data-table-skeleton-row" className={rowClass}>
                {columns.map((column, columnIndex) => (
                  <TableCell key={`${column.id ?? column.accessorKey}-${columnIndex}`} className="px-4 py-0">
                    <Skeleton className="h-3 w-full" />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
