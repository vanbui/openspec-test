'use client';

/*
 * One cell of the risk table (18-UI-SPEC §2.4; X-53): its display value, or `Not set`, with its state markers as 12px icons
 * before the value, each named for assistive technology and spelled out in the cell line. Values render as React text
 * only. Memoised on its row, column, value and state, so moving the active cell re-renders two cells, not the grid (D-27).
 */

import { CircleAlert, CircleSlash, GitMerge, PenLine, Scale } from 'lucide-react';
import { memo } from 'react';

import { cn } from '@/lib/utils';

export type RiskGridCellProps = {
  rowId: string;
  columnKey: string;
  value: string | null;
  /** The cell holds an unsaved change. */
  changed: boolean;
  /** The row header: the risk number in mono, with the row's worst state after it. */
  rowHeader?: boolean;
  /** On the row header: how many of the row's cells hold unsaved changes. */
  rowChanges?: number;
  /** On the row header: how many of the row's cells conflict, and how many need attention (§2.4: the worst state shows). */
  rowConflicts?: number;
  rowErrors?: number;
  /** The cell conflicts with a newer save (§3.5). */
  conflict?: boolean;
  /** The cell is invalid (§3.4): its reason shows in the cell line. */
  invalid?: boolean;
  wrap?: boolean;
  /** The cell's change is being saved: shown at once, at the pending opacity until the save answers (§2.4; §5 Optimistic UI). */
  pending?: boolean;
  /** §4.3's notes after the value: an overridden rating (`Scale`) or a stored value off the scale (`CircleSlash`). */
  note?: 'overridden' | 'off-scale';
  /** What an empty cell reads, when not `Not set` (§4.3: `Set likelihood and consequence`). */
  emptyText?: string;
};

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/* §2.4: the row header repeats the row's worst state, in the order conflict, error, changed. */
function RowState({ conflicts, errors, changes }: { conflicts: number; errors: number; changes: number }) {
  if (conflicts > 0) return <GitMerge role="img" aria-label={plural(conflicts, 'conflict', 'conflicts')} className="size-3 text-warning" />;
  if (errors > 0) return <CircleAlert role="img" aria-label={plural(errors, 'error', 'errors')} className="size-3 text-destructive" />;
  if (changes > 0) return <PenLine role="img" aria-label={plural(changes, 'unsaved change', 'unsaved changes')} className="size-3 text-foreground-secondary" />;
  return null;
}

function RiskGridCellView({ value, changed, rowHeader, rowChanges = 0, rowConflicts = 0, rowErrors = 0, conflict = false, invalid = false, wrap, pending = false, note, emptyText = 'Not set' }: RiskGridCellProps) {
  if (rowHeader) {
    return (
      <span className="inline-flex items-center gap-1 font-mono">
        {value}
        <RowState changes={rowChanges} conflicts={rowConflicts} errors={rowErrors} />
      </span>
    );
  }
  return (
    <span
      className={cn('inline-flex max-w-full items-center gap-1', pending && 'opacity-60')}
      aria-invalid={invalid || undefined}
      data-pending={pending ? 'true' : undefined}
    >
      {conflict ? <GitMerge role="img" aria-label="1 conflict" className="size-3 shrink-0 text-warning" /> : null}
      {invalid ? <CircleAlert role="img" aria-label="1 error" className="size-3 shrink-0 text-destructive" /> : null}
      {changed ? <PenLine role="img" aria-label="Unsaved change" className="size-3 shrink-0 text-foreground-secondary" /> : null}
      {value === null ? (
        <span className="text-muted-foreground">{emptyText}</span>
      ) : (
        <span className={cn(wrap && 'line-clamp-2')}>{value}</span>
      )}
      {note === 'overridden' ? <Scale role="img" aria-label="Overridden" className="size-3 shrink-0 text-muted-foreground" /> : null}
      {note === 'off-scale' ? <CircleSlash role="img" aria-label="Not on the scale" className="size-3 shrink-0 text-muted-foreground" /> : null}
    </span>
  );
}

export const RiskGridCell = memo(RiskGridCellView);
