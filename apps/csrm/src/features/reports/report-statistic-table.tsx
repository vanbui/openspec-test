import { RecordLink } from '@/components/csrm/record-link';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import type { StatisticCell } from './report-presentation';

/*
 * Phase 21 (21-08, moved here by 21-14): a report's static table of worded figures, a Server Component. The first column
 * heads each row; every other cell is a figure's text, opening its records where it links, with a caption note such as
 * `7 of 10 needed`. The Cycle times and AI assistance pages share it.
 */

const headerClassName = 'micro-label h-10 whitespace-normal border-b border-border py-2 align-bottom text-muted-foreground';
const firstColumnClassName = 'pl-0 pr-2 @md:pr-4 text-left';
const numericColumnClassName = 'px-2 @md:px-4 text-right tabular-nums';
const lastNumericColumnClassName = 'pl-2 pr-0 @md:pl-4 text-right tabular-nums';
const cellClassName = 'h-11 border-b border-border py-2 align-top text-foreground group-last:border-b-0';

/** One statistic: its figure link (or plain text), with a caption note such as `7 of 10 needed`. */
function Statistic({ cell }: { cell: StatisticCell }) {
  return (
    <span className="inline-flex flex-col items-end">
      {cell.link ? <RecordLink aria-label={cell.link.accessibleName} href={cell.link.href}>{cell.text}</RecordLink>
        : <span className={cell.text === 'Not available' ? 'text-foreground-secondary' : undefined}>{cell.text}</span>}
      {cell.note ? <span className="text-xs text-foreground-secondary">{cell.note}</span> : null}
    </span>
  );
}

export type StatisticRow = { key: string; label: string; cells: readonly StatisticCell[] };

/** A static statistics table with a hidden caption, column and row headers, and right-aligned figures. */
export function StatisticTable({ caption, columns, rowHeader, rows }: { caption: string; columns: readonly string[]; rowHeader: string; rows: readonly StatisticRow[] }) {
  return (
    <Table className="border-separate border-spacing-0 text-[length:var(--text-table-size)]" data-slot="report-table">
      <caption className="sr-only">{caption}</caption>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className={cn(headerClassName, firstColumnClassName)} scope="col">{rowHeader}</TableHead>
          {columns.map((column, index) => (
            <TableHead className={cn(headerClassName, index === columns.length - 1 ? lastNumericColumnClassName : numericColumnClassName)} key={column} scope="col">{column}</TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow className="group hover:bg-transparent" key={row.key}>
            <TableHead className={cn(cellClassName, 'whitespace-normal font-medium', firstColumnClassName)} scope="row">{row.label}</TableHead>
            {row.cells.map((cell, index) => (
              // Figures sit in fixed column positions, so the index is the column's identity.
              <TableCell className={cn(cellClassName, index === row.cells.length - 1 ? lastNumericColumnClassName : numericColumnClassName)} key={index}>
                <Statistic cell={cell} />
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
