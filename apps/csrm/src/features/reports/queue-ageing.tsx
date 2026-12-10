'use client';

import { useState } from 'react';

import { HorizontalScrollRegion } from '@/components/csrm/horizontal-scroll-region';
import { RecordLink } from '@/components/csrm/record-link';
import { SegmentedControl } from '@/components/csrm/segmented-control';
import { EmptyState } from '@/components/states/states';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';

import type { AgeingCellView, AgeingTableView } from './report-presentation';

/*
 * Phase 21 (21-08; D-12, D-18, D-27; UI-D12; 21-UI-SPEC §8; form 15; R-08-34): queue ageing for the team and for the
 * viewer. A small client island: the server computes both tables, every count, name and href (report-presentation.ts's
 * queueAgeingViews), and `Show` only switches which one is drawn, with no request. The table shows from the widget's
 * `@xl` size, one card per stage below it. It imports no value from zod or the report schema, and the Cycle times report,
 * the analyst Home (21-15) and the Reports index (21-17) render it.
 */

type Shown = 'team' | 'yours';

const showOptions = [
  { value: 'team' as const, label: 'Team' },
  { value: 'yours' as const, label: 'Yours' },
];

const tableCaption = 'Open requests by working days in their current stage';

const headerClassName = 'micro-label h-10 whitespace-normal border-b border-border py-2 align-bottom text-muted-foreground';
const cellClassName = 'h-11 border-b border-border px-2 py-2 text-right tabular-nums text-foreground group-last:border-b-0';

function AgeingFigure({ cell }: { cell: AgeingCellView }) {
  return cell.link ? <RecordLink aria-label={cell.link.accessibleName} href={cell.link.href}>{cell.text}</RecordLink> : cell.text;
}

function AgeingTable({ table }: { table: AgeingTableView }) {
  const bands = table.rows[0]?.cells ?? [];
  return (
    <Table className="border-separate border-spacing-0 text-[length:var(--text-table-size)]" data-slot="queue-ageing-table">
      <caption className="sr-only">{tableCaption}</caption>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className={cn(headerClassName, 'pl-0 pr-2 text-left')} scope="col">Stage</TableHead>
          {bands.map((cell) => <TableHead className={cn(headerClassName, 'px-2 text-right')} key={cell.band} scope="col">{cell.label}</TableHead>)}
          <TableHead className={cn(headerClassName, 'pl-2 pr-0 text-right')} scope="col">Total</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {table.rows.map((row) => (
          <TableRow className="group hover:bg-transparent" key={row.key}>
            <TableHead className="h-11 whitespace-normal border-b border-border py-2 pl-0 pr-2 text-left font-medium text-foreground group-last:border-b-0" scope="row">{row.label}</TableHead>
            {row.cells.map((cell) => <TableCell className={cellClassName} key={cell.band}><AgeingFigure cell={cell} /></TableCell>)}
            {/* Total is a sum, so it stays plain (X-10). */}
            <TableCell className={cn(cellClassName, 'pr-0')}>{row.total}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/**
 * Below the widget's `@xl` size: one card per stage, its non-zero bands as `{band}: {n}` links joined by the middle dot.
 * The list states its role (21-15): its markers are removed, and WebKit then drops list semantics, and the count with them.
 */
function AgeingCards({ table }: { table: AgeingTableView }) {
  return (
    <ul aria-label={tableCaption} className="grid gap-3" data-slot="queue-ageing-cards" role="list">
      {table.rows.map((row) => (
        <li className="rounded-lg border border-border bg-surface p-3" key={row.key}>
          <p className="text-sm font-medium text-foreground">{row.label}</p>
          <p className="mt-1 text-sm tabular-nums text-foreground-secondary">
            {row.cells.filter((cell) => cell.count > 0).map((cell, index) => (
              <span key={cell.band}>
                {index > 0 ? ' · ' : null}
                {cell.label}: <AgeingFigure cell={cell} />
              </span>
            ))}
          </p>
        </li>
      ))}
    </ul>
  );
}

export type QueueAgeingProps = {
  team: AgeingTableView;
  yours: AgeingTableView;
  /** Whether `Show` offers Team and Yours; without it the team's table shows alone. */
  showControl: boolean;
  /** The history line, where the surrounding page does not state it already. */
  history: string | null;
  /**
   * The empty state's heading level, one below the heading the widget sits under (21-UI-REVIEW UI-2): h3 on Home and
   * Cycle times, h5 under the leadership view's h4 `Queue ageing`.
   */
  emptyHeadingLevel?: 'h3' | 'h4' | 'h5';
};

export function QueueAgeing({ emptyHeadingLevel = 'h3', history, showControl, team, yours }: QueueAgeingProps) {
  const [shown, setShown] = useState<Shown>('team');
  const table = showControl && shown === 'yours' ? yours : team;

  return (
    <div className="@container min-w-0 space-y-4" data-slot="queue-ageing">
      {history ? <p className="text-xs text-foreground-secondary">{history}</p> : null}
      {showControl ? <SegmentedControl label="Show" onValueChange={setShown} options={showOptions} value={shown} /> : null}
      {table.total === 0 ? (
        <EmptyState density="compact" description="Submitted requests appear here by stage." headingLevel={emptyHeadingLevel} kind="cleared" noun="open requests" title="No open requests" />
      ) : (
        <>
          {/* The seven columns scroll inside a region named after the table's caption (WCAG 1.4.10), as the trend table does. */}
          <div className="hidden @xl:block"><HorizontalScrollRegion label={tableCaption}><AgeingTable table={table} /></HorizontalScrollRegion></div>
          <div className="@xl:hidden"><AgeingCards table={table} /></div>
        </>
      )}
    </div>
  );
}
