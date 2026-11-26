'use client';

/*
 * A risk table column's header (18-UI-SPEC §5.1, §5.3; X-61): the sort button (`Sort by {header}`, reserved-space chevrons,
 * a secondary sort's number), the column menu's button, named by its header, and the end edge's resize separator
 * (`Resize {header}`, a 24px target with a 2px ink line on hover and focus). ArrowLeft and ArrowRight change the width by
 * 1rem, with Shift by 4rem, between 6rem and 28rem; Enter or a double-click fits the content. The buttons sit outside
 * the grid's one tab stop (APG): the column menu is also `Alt+ArrowDown` on a cell, and its `Resize {header}` focuses the
 * separator. Static and small: everything the header opens loads on demand.
 */

import { ChevronDown, ChevronsUpDown, ChevronUp } from 'lucide-react';
import type { KeyboardEvent, MouseEvent, PointerEvent } from 'react';

const REM_PX = 16;
const MIN_PX = 96;
const MAX_PX = 448;
const clamp = (width: number) => Math.min(MAX_PX, Math.max(MIN_PX, Math.round(width)));

export type RiskTableHeaderProps = {
  columnKey: string;
  header: string;
  /** The column's place in the sort, 1-based, and its direction, or null when unsorted. */
  sort: { index: number; direction: 'asc' | 'desc'; of: number } | null;
  width: number | undefined;
  onSort: (add: boolean) => void;
  onMenu: (button: HTMLElement) => void;
  onResize: (width: number) => void;
};

/** The widest cell of a column, header included, as its fitted width. */
function fittedWidth(separator: HTMLElement, columnKey: string): number {
  const table = separator.closest('table');
  let widest = MIN_PX;
  for (const cell of table?.querySelectorAll<HTMLElement>(`[data-column-id="${CSS.escape(columnKey)}"], th[data-header-id="${CSS.escape(columnKey)}"]`) ?? []) {
    const inner = cell.firstElementChild as HTMLElement | null;
    widest = Math.max(widest, (inner?.scrollWidth ?? cell.scrollWidth) + 2 * REM_PX);
  }
  return clamp(widest);
}

export function RiskTableHeader({ columnKey, header, sort, width, onSort, onMenu, onResize }: RiskTableHeaderProps) {
  const current = (separator: HTMLElement) => width ?? separator.parentElement?.getBoundingClientRect().width ?? MIN_PX;
  const onKey = (event: KeyboardEvent<HTMLSpanElement>) => {
    const step = event.shiftKey ? 4 * REM_PX : REM_PX;
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      onResize(clamp(current(event.currentTarget) + (event.key === 'ArrowRight' ? step : -step)));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      onResize(fittedWidth(event.currentTarget, columnKey));
    }
  };
  const onDrag = (event: PointerEvent<HTMLSpanElement>) => {
    const separator = event.currentTarget;
    const start = event.clientX;
    const from = current(separator);
    separator.setPointerCapture(event.pointerId);
    const move = (next: globalThis.PointerEvent) => onResize(clamp(from + next.clientX - start));
    // WR-21: a cancelled pointer (a touch scroll, focus lost) ends the drag as a release does.
    const ends = ['pointerup', 'pointercancel', 'lostpointercapture'] as const;
    const end = () => {
      separator.removeEventListener('pointermove', move);
      for (const type of ends) separator.removeEventListener(type, end);
    };
    separator.addEventListener('pointermove', move);
    for (const type of ends) separator.addEventListener(type, end);
  };
  const Icon = sort?.direction === 'asc' ? ChevronUp : sort?.direction === 'desc' ? ChevronDown : ChevronsUpDown;
  return (
    <>
      <button
        aria-label={`Sort by ${header}`}
        className="inline-flex min-h-6 items-center gap-1 rounded-sm uppercase focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onClick={(event: MouseEvent<HTMLButtonElement>) => onSort(event.shiftKey)}
        tabIndex={-1}
        type="button"
      >
        <span>{header}</span>
        <Icon aria-hidden="true" className={sort ? 'size-3.5' : 'size-3.5 text-muted-foreground'} />
        {sort && sort.of > 1 ? <span aria-hidden="true" className="tabular-nums">{sort.index}</span> : null}
      </button>
      <button
        aria-haspopup="menu"
        aria-label={header}
        className="inline-flex size-6 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:hidden"
        data-slot="risk-table-column-menu-button"
        onClick={(event) => onMenu(event.currentTarget)}
        tabIndex={-1}
        type="button"
      >
        <ChevronDown aria-hidden="true" className="size-3.5" />
      </button>
      <span
        aria-label={`Resize ${header}`}
        aria-orientation="vertical"
        aria-valuemax={MAX_PX}
        aria-valuemin={MIN_PX}
        aria-valuenow={width}
        ref={(element) => {
          // A focusable separator states its value (ARIA): the rendered width until the view sets one.
          if (element && width === undefined) element.setAttribute('aria-valuenow', String(Math.round(element.parentElement?.getBoundingClientRect().width ?? MIN_PX)));
        }}
        className="group/resize absolute inset-y-0 -right-3 z-10 flex w-6 cursor-col-resize touch-none justify-center outline-none"
        data-resize-for={columnKey}
        onDoubleClick={(event) => onResize(fittedWidth(event.currentTarget, columnKey))}
        onKeyDown={onKey}
        onPointerDown={onDrag}
        role="separator"
        tabIndex={-1}
      >
        <span className="h-full w-0.5 bg-transparent group-hover/resize:bg-foreground group-focus-visible/resize:bg-foreground" />
      </span>
    </>
  );
}
