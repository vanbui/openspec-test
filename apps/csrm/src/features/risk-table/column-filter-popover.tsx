'use client';

/*
 * A risk table column's menu and its filter (18-UI-SPEC §2.5, §5.1; D-08). The menu opens from a header's menu button
 * or `Alt+ArrowDown` on a cell of the column: `Sort ascending`, `Sort descending`, `Add to sort`, `Filter`, `Hide column`,
 * and `Resize {header}`, which moves focus to the header's resize separator so the width changes by keyboard (X-61). The
 * filter popover offers by the column's type `Contains` (text), a checklist (closed vocabularies, people, records,
 * ratings and levels, `Not on the scale` its own item), `From` and `To` (dates), and `Is empty` for every column. Each
 * change applies at once; the chips above the grid say what is filtered, and `Clear filters` clears them.
 *
 * Both load on demand (E-1, E-6), from the analyst's act, and open at the header they belong to. Neither is offered
 * below 768px (§11; 18-18 adds `Filters and sort`).
 */

import { useId, useState, type ComponentProps } from 'react';

import { Checkbox } from '@/components/ui/checkbox';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { isCalendarDate, type ChecklistOption, type RiskTableFilter, type RiskTableSortDirection } from './risk-table-view';

export type FloatingAnchor = { x: number; y: number } | null;

/**
 * The invisible point a floating surface opens at: a point on the page, or with none the bottom start corner of the
 * element it is rendered in (the header it belongs to), so it follows the grid as it scrolls.
 */
function AnchorPoint({ at, ...props }: { at: FloatingAnchor } & ComponentProps<'span'>) {
  // The trigger's props and ref (Radix's asChild) reach the span, so the surface is placed against it.
  return at
    ? <span {...props} aria-hidden="true" className="pointer-events-none fixed size-px" style={{ left: at.x, top: at.y }} tabIndex={-1} />
    : <span {...props} aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 size-px" tabIndex={-1} />;
}

export type ColumnHeaderMenuProps = {
  header: string;
  at: FloatingAnchor;
  canHide: boolean;
  onSort: (direction: RiskTableSortDirection, add: boolean) => void;
  onFilter: () => void;
  onHide: () => void;
  onResize: () => void;
  /** Closes the menu; `restore` is false when an item moved focus on purpose (Filter, Resize). */
  onClose: (restore: boolean) => void;
};

export function ColumnHeaderMenu({ header, at, canHide, onSort, onFilter, onHide, onResize, onClose }: ColumnHeaderMenuProps) {
  const [open, setOpen] = useState(true);
  let restore = true;
  const run = (act: () => void, keepFocusOff = false) => () => {
    restore = !keepFocusOff;
    setOpen(false);
    act();
  };
  return (
    <DropdownMenu
      modal={false}
      onOpenChange={(next) => {
        if (next) return;
        setOpen(false);
        onClose(restore);
      }}
      open={open}
    >
      <DropdownMenuTrigger asChild>
        <AnchorPoint at={at} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        aria-label={header}
        // Named by its column, not by the invisible point it opens at (Radix labels a menu by its trigger).
        aria-labelledby={undefined}
        data-slot="risk-table-column-menu"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onClose(restore);
        }}
      >
        <DropdownMenuItem onSelect={run(() => onSort('asc', false))}>Sort ascending</DropdownMenuItem>
        <DropdownMenuItem onSelect={run(() => onSort('desc', false))}>Sort descending</DropdownMenuItem>
        <DropdownMenuItem onSelect={run(() => onSort('asc', true))}>Add to sort</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={run(onFilter, true)}>Filter</DropdownMenuItem>
        {canHide ? <DropdownMenuItem onSelect={run(onHide)}>Hide column</DropdownMenuItem> : null}
        <DropdownMenuItem onSelect={run(onResize, true)}>Resize {header}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export type ColumnFilterPopoverProps = {
  header: string;
  /** The filter the column's type offers (risk-table-view.ts's filterKindOf); `Is empty` is offered with every one. */
  kind: 'contains' | 'oneOf' | 'dateRange' | 'isEmpty';
  filter: RiskTableFilter | null;
  options: readonly ChecklistOption[];
  at: FloatingAnchor;
  onChange: (filter: RiskTableFilter | null) => void;
  onClose: () => void;
  columnKey: string;
};

export function ColumnFilterPopover({ header, kind, filter, options, at, onChange, onClose, columnKey }: ColumnFilterPopoverProps) {
  const [open, setOpen] = useState(true);
  const id = useId();
  const [text, setText] = useState(filter?.kind === 'contains' ? filter.value : '');
  const [from, setFrom] = useState(filter?.kind === 'dateRange' ? filter.value.from ?? '' : '');
  const [to, setTo] = useState(filter?.kind === 'dateRange' ? filter.value.to ?? '' : '');
  const [chosen, setChosen] = useState<readonly string[]>(filter?.kind === 'oneOf' ? filter.value : []);
  const empty = filter?.kind === 'isEmpty';

  /* What the fields hold, as a filter: what applies once `Is empty` is unchecked again (18-REVIEW WG-13). */
  const contains = (value: string): RiskTableFilter | null => (value.trim() === '' ? null : { key: columnKey, kind: 'contains', value });
  const dateRange = (nextFrom: string, nextTo: string): RiskTableFilter | null => {
    const value = { ...(isCalendarDate(nextFrom) ? { from: nextFrom } : {}), ...(isCalendarDate(nextTo) ? { to: nextTo } : {}) };
    return value.from || value.to ? { key: columnKey, kind: 'dateRange', value } : null;
  };
  const oneOf = (values: readonly string[]): RiskTableFilter | null => (values.length > 0 ? { key: columnKey, kind: 'oneOf', value: values } : null);
  const kept = () => (kind === 'contains' ? contains(text) : kind === 'dateRange' ? dateRange(from, to) : kind === 'oneOf' ? oneOf(chosen) : null);
  const dates = (nextFrom: string, nextTo: string) => onChange(dateRange(nextFrom, nextTo));
  const toggle = (value: string, checked: boolean) => {
    // A filter carries at most 50 values, so the checklist holds at most 50 checks: what shows is what applies.
    if (checked && chosen.length >= 50) return;
    const next = checked ? [...chosen.filter((entry) => entry !== value), value] : chosen.filter((entry) => entry !== value);
    setChosen(next);
    onChange(oneOf(next));
  };

  return (
    <Popover
      onOpenChange={(next) => {
        if (next) return;
        setOpen(false);
        onClose();
      }}
      open={open}
    >
      <PopoverTrigger asChild>
        <AnchorPoint at={at} />
      </PopoverTrigger>
      <PopoverContent align="start" aria-label={header} className="grid max-h-[70dvh] w-72 gap-3 overflow-y-auto" data-slot="risk-table-filter">
        <p className="text-sm font-medium text-foreground">{header}</p>
        {kind === 'contains' ? (
          <div className="grid gap-2">
            <Label htmlFor={`${id}-contains`}>Contains</Label>
            <Input
              disabled={empty}
              id={`${id}-contains`}
              maxLength={200}
              onChange={(event) => {
                setText(event.target.value);
                onChange(contains(event.target.value));
              }}
              value={text}
            />
          </div>
        ) : null}
        {kind === 'dateRange' ? (
          <div className="grid grid-cols-2 gap-2">
            <div className="grid gap-2">
              <Label htmlFor={`${id}-from`}>From</Label>
              <Input disabled={empty} id={`${id}-from`} onChange={(event) => { setFrom(event.target.value); dates(event.target.value, to); }} type="date" value={from} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor={`${id}-to`}>To</Label>
              <Input disabled={empty} id={`${id}-to`} onChange={(event) => { setTo(event.target.value); dates(from, event.target.value); }} type="date" value={to} />
            </div>
          </div>
        ) : null}
        {kind === 'oneOf' && options.length > 0 ? (
          <fieldset className="grid gap-2" disabled={empty}>
            <legend className="sr-only">{header}</legend>
            {options.map((option, index) => (
              <div className="flex items-center gap-2" key={option.value}>
                <Checkbox checked={chosen.includes(option.value)} id={`${id}-${index}`} onCheckedChange={(checked) => toggle(option.value, checked === true)} />
                <Label className="font-normal" htmlFor={`${id}-${index}`}>{option.label}</Label>
              </div>
            ))}
          </fieldset>
        ) : null}
        <div className="flex items-center gap-2 border-t border-border pt-3">
          <Checkbox
            checked={empty}
            id={`${id}-empty`}
            onCheckedChange={(checked) => onChange(checked === true ? { key: columnKey, kind: 'isEmpty' } : kept())}
          />
          <Label className="font-normal" htmlFor={`${id}-empty`}>Is empty</Label>
        </div>
      </PopoverContent>
    </Popover>
  );
}
