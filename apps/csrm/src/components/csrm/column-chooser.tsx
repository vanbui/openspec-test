'use client';

/*
 * The column chooser (X-61; 18-UI-SPEC §5.3, §5.4): `Columns`, an outline small pill with `Columns3`, opening a popover from
 * 768px and a full-screen sheet below it, titled `Columns`. It holds 19-06's column-choice checklist (its legend, the
 * `{k} of {n} columns` count and `Select all`) in display order, the identifier first, checked and fixed, and each other
 * row has `Move {header} up` and `Move {header} down` 24px icon buttons beside a `GripVertical` pointer handle (native
 * pointer events, no library). The reset restores the list's default, order included.
 *
 * It reaches a DataTable only through next/dynamic, rendered only when the list passes `columnChoice` (F-B20), so a table
 * without a choice loads none of this module, the popover, the sheet or the checklist.
 */

import { ArrowDown, ArrowUp, Columns3, GripVertical } from 'lucide-react';
import { useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

import { ColumnChoice } from '@/components/csrm/export/column-choice';
import { useIsPhone } from '@/components/csrm/use-is-phone';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';

export type ColumnChooserColumn = { id: string; header: string; fixed?: boolean };
export type ColumnChooserChoice = { visible: string[]; order: string[] };

export type ColumnChooserProps = {
  /** Every column offered, in its default order. */
  columns: readonly ColumnChooserColumn[];
  /** The shown columns' ids. */
  visible: readonly string[];
  /** Every offered column's id, in display order. */
  order: readonly string[];
  onChange: (choice: ColumnChooserChoice) => void;
  /** `Reset to default` on the review lists; `Reset to view` where views exist. */
  resetLabel: string;
  onReset: () => void;
  /** Whether the choice differs from the default, the order included. */
  modified: boolean;
  /** The ids the default shows, which the checklist's count and Select all read. */
  defaultVisible: readonly string[];
  /** Classes for the trigger, so it shows and hides with the density toggle beside it. */
  className?: string;
  /** Opens on mount: the risk table loads the chooser when its `Columns` pill is pressed (18-14; E-1, E-6). */
  defaultOpen?: boolean;
};

function moved(order: readonly string[], id: string, to: number): string[] {
  const next = order.filter((candidate) => candidate !== id);
  next.splice(to, 0, id);
  return next;
}

function ChooserBody({ columns, defaultVisible, modified, onChange, onReset, order, resetLabel, visible }: Omit<ColumnChooserProps, 'className' | 'defaultOpen'>) {
  const errorId = useId();
  const dragging = useRef<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const byId = new Map(columns.map((column) => [column.id, column]));
  const fixed = new Set(columns.filter((column) => column.fixed).map((column) => column.id));
  const ordered = order.flatMap((id) => {
    const column = byId.get(id);
    return column ? [{ key: column.id, label: column.header }] : [];
  });
  const firstMovable = ordered.findIndex((column) => !fixed.has(column.key));
  const checked = new Set(visible);

  const commitOrder = (next: string[]) => onChange({ visible: next.filter((id) => checked.has(id)), order: next });
  const move = (id: string, by: -1 | 1) => {
    const index = order.indexOf(id);
    const to = index + by;
    if (fixed.has(id) || to < firstMovable || to >= order.length) return;
    commitOrder(moved(order, id, to));
  };

  /* The pointer alternative: press the handle, pass over another row, release. The buttons are the keyboard path (2.5.7). */
  const startDrag = (id: string) => (event: ReactPointerEvent<HTMLSpanElement>) => {
    event.preventDefault();
    dragging.current = id;
    setDraggingId(id);
    const end = () => {
      dragging.current = null;
      setDraggingId(null);
      window.removeEventListener('pointerup', end);
    };
    window.addEventListener('pointerup', end);
  };
  const overRow = (id: string) => {
    const from = dragging.current;
    if (!from || from === id || fixed.has(id)) return;
    commitOrder(moved(order, from, order.indexOf(id)));
  };

  return (
    <div data-slot="column-chooser" className="grid gap-3">
      <ColumnChoice
        checked={checked}
        columns={ordered}
        errorId={errorId}
        fixedKeys={fixed}
        modified={modified}
        onChange={(next) => onChange({ visible: order.filter((id) => next.has(id)), order: [...order] })}
        onReset={onReset}
        resetLabel={resetLabel}
        rowActions={(column, index) => (fixed.has(column.key) ? null : (
          <span className="flex items-center gap-1" onPointerEnter={() => overRow(column.key)}>
            <Button aria-label={`Move ${column.label} up`} aria-disabled={index <= firstMovable || undefined} className="size-6" onClick={() => move(column.key, -1)} size="icon-xs" type="button" variant="ghost">
              <ArrowUp aria-hidden="true" />
            </Button>
            <Button aria-label={`Move ${column.label} down`} aria-disabled={index >= ordered.length - 1 || undefined} className="size-6" onClick={() => move(column.key, 1)} size="icon-xs" type="button" variant="ghost">
              <ArrowDown aria-hidden="true" />
            </Button>
            <span
              aria-hidden="true"
              className={cn('inline-flex size-6 cursor-grab touch-none items-center justify-center text-muted-foreground', draggingId === column.key && 'cursor-grabbing text-foreground')}
              onPointerDown={startDrag(column.key)}
            >
              <GripVertical className="size-4" />
            </span>
          </span>
        ))}
        singleColumn
        visibleKeys={defaultVisible}
      />
    </div>
  );
}

export function ColumnChooser({ className, defaultOpen = false, ...body }: ColumnChooserProps) {
  const isPhone = useIsPhone();
  const trigger = (
    <Button className={className} data-print="hidden" size="sm" type="button" variant="outline">
      <Columns3 aria-hidden="true" />
      Columns
    </Button>
  );

  if (isPhone) {
    return (
      <Sheet defaultOpen={defaultOpen}>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <SheetContent className="h-dvh overflow-y-auto" side="bottom">
          <SheetHeader>
            <SheetTitle className="sr-only">Columns</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-4">
            <ChooserBody {...body} />
          </div>
        </SheetContent>
      </Sheet>
    );
  }
  return (
    <Popover defaultOpen={defaultOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align="end" aria-label="Columns" className="max-h-[70dvh] w-80 overflow-y-auto">
        <ChooserBody {...body} />
      </PopoverContent>
    </Popover>
  );
}

/** The chooser for next/dynamic loaders. */
const columnChooser = { ColumnChooser };
export default columnChooser;
