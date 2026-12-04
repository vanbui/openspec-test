'use client';

import { useRouter } from 'next/navigation';

import { DataTable, type DataTableColumn } from '@/components/csrm/data-table';
import { RecordLink } from '@/components/csrm/record-link';
import { RiskRatingBadge } from '@/components/csrm/risk-rating-badge';
import { PresentedStatusBadge } from '@/components/csrm/status-badge';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { aiRunOutcomePresentation } from './metrics-status-presentation';
import type { RecordsColumn, RecordsColumnKey, RecordsNoun, RecordsRatingColumnKey, RecordsRowView } from './report-records-presentation';

/*
 * Phase 21 (21-10; D-26, D-27; X-72): the drill-down's table, the one client part of the page. The DataTable takes
 * functions (its cells, its phone cards, its page changes), which a Server Component cannot pass, so this island
 * receives only what the server worded: the columns, the row views, the page and the page links. It imports types only
 * from the presentation, never zod or a schema. No selection, export or bulk bar (D-26).
 */

export type ReportDrillDownTableProps = {
  ariaLabel: string;
  columns: readonly RecordsColumn[];
  rows: readonly RecordsRowView[];
  /** The column the served order sorts by, its direction shown in its header; null when the list has no value. */
  sortedColumn: RecordsColumnKey | null;
  /** Descending (a stage's days, a measure's value) unless the served order is ascending (a trend point's Risk number). */
  sortDirection?: 'ascending' | 'descending';
  noun: RecordsNoun;
  page: number;
  pageSize: number;
  pageSizes: readonly number[];
  total: number;
  /** The drill-down's own address for each page the pager can reach and for each page size, the figure kept. */
  pageHrefs: Readonly<Record<number, string>>;
  pageSizeHrefs: Readonly<Record<number, string>>;
};

type TableRow = RecordsRowView & Partial<Record<RecordsColumnKey, string>>;

const countFormat = new Intl.NumberFormat('en-AU');

/* Phase 21 (21-11; 21-UI-SPEC §5.1): a trend point's rating cells, drawn as their badges where the row rates them. */
function isRatingColumn(key: RecordsColumnKey): key is RecordsRatingColumnKey {
  return key === 'ratingThen' || key === 'ratingNow';
}

/* Phase 21 (21-14; 21-UI-SPEC §1, §5.3): an AI run's outcome as its badges, `Completed on retry` beside a failed attempt. */
function RunOutcomeBadges({ row }: { row: RecordsRowView }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {(row.outcomes ?? []).map((outcome) => <PresentedStatusBadge key={outcome} presentation={aiRunOutcomePresentation[outcome]} />)}
    </span>
  );
}

function RecordsCell({ column, row }: { column: RecordsColumnKey; row: RecordsRowView }) {
  if (column === 'record') return <RecordLink className="tabular-nums" href={row.href}>{row.number}</RecordLink>;
  if (column === 'outcome' && row.outcomes && row.outcomes.length > 0) return <RunOutcomeBadges row={row} />;
  const text = row.cells[column] ?? '';
  const link = row.links?.[column];
  if (link) return <RecordLink className="tabular-nums" href={link}>{text}</RecordLink>;
  const rating = isRatingColumn(column) ? row.ratings?.[column] : undefined;
  return rating ? <RiskRatingBadge rating={rating} /> : text;
}

export function ReportDrillDownTable({ ariaLabel, columns, noun, page, pageHrefs, pageSize, pageSizeHrefs, pageSizes, rows, sortDirection = 'descending', sortedColumn, total }: ReportDrillDownTableProps) {
  const router = useRouter();
  const go = (href: string | undefined) => {
    if (href) router.push(href);
  };
  const tableColumns: DataTableColumn<TableRow>[] = columns.map((column) => ({
    accessorKey: column.key,
    header: column.header,
    ...(column.numeric ? { numeric: column.numeric } : {}),
    ...(column.key === 'title' || column.key === 'failure' ? { wrap: true } : {}),
    // UR-13: the identifier column names its row, and stays put while the table scrolls sideways (the DataTable's sticky column).
    ...(column.key === 'record' ? { rowHeader: true } : {}),
    cell: (_value, row) => <RecordsCell column={column.key} row={row} />,
  }));
  const data: TableRow[] = rows.map((row) => ({ ...row, ...row.cells }));

  return (
    <DataTable
      ariaLabel={ariaLabel}
      columns={tableColumns}
      countLabel={(count) => `${countFormat.format(count)} ${count === 1 ? noun.one : noun.other}`}
      data={data}
      densityUserId="report-drill-down"
      getRowId={(row) => row.id}
      loadingLabel="Loading records"
      onPageChange={(next) => go(pageHrefs[next])}
      onPageSizeChange={(size) => go(pageSizeHrefs[size])}
      page={page}
      pageSize={pageSize}
      pageSizeOptions={pageSizes}
      renderMobileCard={(row) => (row.card.operation ? (
        // Phase 21 (21-14; §5.3): an AI run's card: its operation and outcome badges, the record, who started it, then the failure.
        <article className="space-y-1" data-slot="drill-down-card">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">{row.card.operation}</Badge>
            <RunOutcomeBadges row={row} />
          </div>
          <RecordLink className="inline-flex min-h-6 items-center tabular-nums" href={row.href}>{row.number}</RecordLink>
          {row.card.caption ? <p className="text-xs text-foreground-secondary">{row.card.caption}</p> : null}
          {row.card.title ? <p className="text-sm text-foreground">{row.card.title}</p> : null}
        </article>
      ) : (
        <article className="space-y-1" data-slot="drill-down-card">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <RecordLink className="inline-flex min-h-6 items-center tabular-nums" href={row.href}>{row.number}</RecordLink>
            {row.card.rating ? <RiskRatingBadge rating={row.card.rating} />
              : row.card.figure ? <span className="text-sm font-medium tabular-nums text-foreground">{row.card.figure}</span> : null}
          </div>
          <p className={cn('text-sm text-foreground', row.card.clampTitle ? 'line-clamp-3' : undefined)}>{row.card.title}</p>
          {row.card.caption ? <p className="text-xs text-foreground-secondary">{row.card.caption}</p> : null}
        </article>
      ))}
      sorting={sortedColumn ? [{ id: sortedColumn, desc: sortDirection !== 'ascending' }] : []}
      state="populated"
      stateSlots={{ empty: null, error: null, permission: null }}
      totalCount={total}
    />
  );
}
