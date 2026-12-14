'use client';

/*
 * The risk table's basic cell editors (18-UI-SPEC §2.4, §2.5; D-11), loaded on demand through next/dynamic so the grid's
 * first load carries none of them (D-27). Each fills its cell, commits on Enter (moving down), Tab (moving across) and
 * Ctrl+Enter (filling the selected cells of its column), and cancels on Escape, keeping the old value. The text editor
 * is a field in the cell; the pick list is a Command in a popover anchored below the cell; the date editor is a field
 * that reads 30/11/2026, 30/1/2026 and 2026-11-30, with a Calendar on Alt+ArrowDown. What a value means is the table's:
 * an editor hands back the text it holds, and the table converts and validates it (risk-table-domain.ts).
 */

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react';

import { Calendar } from '@/components/ui/calendar';
import { Command, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import type { RelationPickerSearchInput, RelationPickerSearchResult } from '@/components/csrm/relation-picker';
import type { OwnerSearchInput, OwnerSearchResult } from '@/features/assessments/owner-combobox';
import { gridKeyAction, parseTypedDate } from '@/features/risk-table/risk-table-domain';

/**
 * Where a commit moves the active cell; `fill` commits into every selected editable cell of the column (Ctrl+Enter);
 * `save` commits, then saves the change set (Ctrl+S; §2.5's "Commit, then save"; 18-REVIEW WG-04).
 */
export type CellEditorMove = 'down' | 'right' | 'left' | 'fill' | 'save';

export type CellEditorProps = {
  /** The value the editor opens with: the cell's value as text, or the character that started the edit. */
  initialValue: string;
  /** Whether a typed character started the edit (then `initialValue` is that character). */
  typed?: boolean;
  /** The ids naming the editor: the cell line's reference (`{risk number} · {column header}`). */
  labelledBy: string;
  /** The cell reference as text (`{risk number} · {column header}`), naming an editor that opens in a popover. */
  label?: string;
  /** A pick list's closed vocabulary, in the contract's order. */
  options?: readonly string[];
  /** The person editor's search: 17-04's hardened people search, two characters at least, each search logged (G-17). */
  searchPeople?: (input: OwnerSearchInput) => Promise<OwnerSearchResult>;
  /** The field the cell writes (a record picker's copy is the field's: 10-UI-SPEC §13.1). */
  field?: string;
  /** A record picker's search: the served Risk Types, or the system, asset or control search (X-2). */
  recordSearch?: (input: RelationPickerSearchInput) => Promise<RelationPickerSearchResult>;
  /**
   * Phase 22 (22-22; D-18; X-77): the Risk Type the cell holds, by its served name, shown as the picker's selected value
   * with Clear; `activeRecordIds` are the active types the picker offers, so a held type they lack reads retired.
   */
  selectedRecord?: { documentId: string; name: string } | null;
  activeRecordIds?: readonly string[];
  /** Commits the editor's value; `label` is its display value when it differs from the value (a person's name). */
  onCommit: (value: string, move: CellEditorMove, label?: string | null) => void;
  /**
   * Leaves the cell unchanged; `save` then saves the change set as it stands (a picker's Ctrl+S, with no value chosen),
   * and `right` or `left` moves (a picker's Tab or Shift+Tab; §2.5; 18-REVIEW WG-15).
   */
  onCancel: (move?: 'save' | 'right' | 'left') => void;
};

/** A press inside an editor is the editor's: it never starts a new selection on the cell beneath it. */
const keepInEditor = (event: SyntheticEvent) => event.stopPropagation();

/** The editor keys that leave it (§2.5): the commit moves and Escape, or null for a key the editor keeps. */
function leavingKey(event: KeyboardEvent): CellEditorMove | 'cancel' | null {
  const action = gridKeyAction(event, { editing: true, editable: true });
  if (action === 'cancel') return 'cancel';
  if (action === 'commit-down') return 'down';
  if (action === 'commit-right') return 'right';
  if (action === 'commit-left') return 'left';
  if (action === 'commit-fill') return 'fill';
  if (action === 'save') return 'save';
  return null;
}

const fieldClass = 'h-8 w-full min-w-40 rounded-md border border-border-strong bg-surface px-2 text-[length:var(--text-table-size)] text-foreground outline-none focus-visible:outline-2 focus-visible:outline-ring';

export function TextCellEditor({ initialValue, labelledBy, onCommit, onCancel }: CellEditorProps) {
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(initialValue);

  useEffect(() => {
    const element = input.current;
    if (!element) return;
    element.focus();
    element.setSelectionRange(element.value.length, element.value.length);
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const key = leavingKey(event);
    if (key === null) return;
    event.preventDefault();
    event.stopPropagation();
    if (key === 'cancel') onCancel();
    else onCommit(value, key);
  };

  return (
    <input
      ref={input}
      type="text"
      aria-labelledby={labelledBy}
      data-slot="risk-table-editor"
      className={fieldClass}
      value={value}
      onChange={(event) => setValue(event.target.value)}
      onKeyDown={onKeyDown}
      onMouseDown={keepInEditor}
    />
  );
}

/**
 * Long text (§2.4; D-27): an expanding editor over the cell at the column's width, at most `28rem`, growing with its text
 * to ten lines and then scrolling. `Shift+Enter` breaks the line; Enter, Tab and Ctrl+Enter commit, and Escape cancels.
 */
export function LongTextCellEditor({ initialValue, labelledBy, onCommit, onCancel }: CellEditorProps) {
  const area = useRef<HTMLTextAreaElement>(null);
  const [value, setValue] = useState(initialValue);

  useEffect(() => {
    const element = area.current;
    if (!element) return;
    element.focus();
    element.setSelectionRange(element.value.length, element.value.length);
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    const key = leavingKey(event);
    if (key === null) return;
    event.preventDefault();
    event.stopPropagation();
    if (key === 'cancel') onCancel();
    else onCommit(value, key);
  };

  return (
    <span className="relative block h-8 w-full min-w-40">
      <textarea
        ref={area}
        aria-labelledby={labelledBy}
        data-slot="risk-table-editor"
        className="absolute top-0 left-0 z-10 field-sizing-content max-h-[calc(10lh+0.5rem)] min-h-8 w-full max-w-[28rem] resize-none overflow-y-auto rounded-md border border-border-strong bg-surface px-2 py-1 text-[length:var(--text-table-size)] text-foreground shadow-md outline-none focus-visible:outline-2 focus-visible:outline-ring"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={onKeyDown}
        onMouseDown={keepInEditor}
      />
    </span>
  );
}

/**
 * A closed vocabulary's pick list (§2.4): a Command in a popover anchored below the cell. Typing filters, the arrows move,
 * and Enter, Tab or Ctrl+Enter choose the highlighted value. Opened by a typed character, the list starts filtered by it;
 * opened by Enter or F2, the current value is highlighted.
 */
export function PickListCellEditor({ initialValue, typed = false, label, labelledBy, options = [], onCommit, onCancel }: CellEditorProps) {
  const [search, setSearch] = useState(typed ? initialValue : '');
  const [highlighted, setHighlighted] = useState(() => (!typed && options.includes(initialValue) ? initialValue : options[0] ?? ''));

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const key = leavingKey(event);
    if (key === null) return;
    event.preventDefault();
    event.stopPropagation();
    if (key === 'cancel') {
      onCancel();
      return;
    }
    const chosen = options.find((option) => option.toLocaleLowerCase('en-AU') === highlighted.toLocaleLowerCase('en-AU'));
    if (chosen === undefined) return;
    onCommit(chosen, key, chosen);
  };

  return (
    <Popover open onOpenChange={(open) => { if (!open) onCancel(); }}>
      <PopoverAnchor asChild>
        <span aria-hidden="true" className="block h-8 w-full min-w-40" data-slot="risk-table-editor-anchor" />
      </PopoverAnchor>
      <PopoverContent align="start" className="w-64 p-0" onClick={keepInEditor} onMouseDown={keepInEditor}>
        <Command label={label} loop onKeyDown={onKeyDown} onValueChange={setHighlighted} value={highlighted}>
          <CommandInput autoFocus data-slot="risk-table-editor" onValueChange={setSearch} value={search} />
          <CommandList>
            {options.map((option) => (
              <CommandItem key={option} onSelect={() => onCommit(option, 'down', option)} value={option}>
                {option}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

const pad = (value: number) => String(value).padStart(2, '0');
/** A calendar day as the contract's `YYYY-MM-DD`. */
const isoDay = (day: Date) => `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
/** A `YYYY-MM-DD` as the calendar's local day. */
const localDay = (iso: string | null): Date | undefined => {
  if (!iso) return undefined;
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year!, month! - 1, day!);
};

/**
 * A date (§2.4): a field reading `30/11/2026`, `30/1/2026` and `2026-11-30`, through the same rules as Strapi's date
 * converter (parseTypedDate), with a Calendar popover on Alt+ArrowDown. The table converts the text on commit; a day
 * chosen on the calendar commits at once.
 */
export function DateCellEditor({ initialValue, labelledBy, onCommit, onCancel }: CellEditorProps) {
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(initialValue);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const selected = useMemo(() => localDay(parseTypedDate(value)), [value]);

  useEffect(() => {
    const element = input.current;
    if (!element) return;
    element.focus();
    element.setSelectionRange(element.value.length, element.value.length);
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' && event.altKey) {
      event.preventDefault();
      event.stopPropagation();
      setCalendarOpen(true);
      return;
    }
    const key = leavingKey(event);
    if (key === null) return;
    event.preventDefault();
    event.stopPropagation();
    if (key === 'cancel') onCancel();
    else onCommit(value, key);
  };

  return (
    <Popover open={calendarOpen} onOpenChange={(open) => {
      setCalendarOpen(open);
      if (!open) input.current?.focus();
    }}>
      <PopoverAnchor asChild>
        <input
          ref={input}
          type="text"
          inputMode="numeric"
          aria-labelledby={labelledBy}
          data-slot="risk-table-editor"
          className={fieldClass}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={onKeyDown}
          onMouseDown={keepInEditor}
        />
      </PopoverAnchor>
      <PopoverContent align="start" className="w-auto p-0" onClick={keepInEditor} onMouseDown={keepInEditor}>
        <Calendar
          autoFocus
          defaultMonth={selected}
          mode="single"
          onSelect={(day) => { if (day) onCommit(isoDay(day), 'down'); }}
          selected={selected}
        />
      </PopoverContent>
    </Popover>
  );
}

/** The editors by kind, for the grid's next/dynamic loaders. */
const basicCellEditors = { TextCellEditor, LongTextCellEditor, PickListCellEditor, DateCellEditor };
export default basicCellEditors;
