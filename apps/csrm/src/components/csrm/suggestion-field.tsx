'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

import { Input } from '@/components/ui/input';
import {
  businessUnitFilterEntries,
  divisionFilterEntries,
  listFilterOptions,
  type ListFilterDivision,
  type ListFilterGroup,
  type ListFilterOption,
} from '@/features/lists/list-options';
import { cn } from '@/lib/utils';

/*
 * Phase 20 (20-20; X-67; D-22; 20-UI-SPEC §11.2): a free-text field that offers the values already in use. After one
 * typed letter it asks the caller's `suggest` (a Server Action over the typed API layer, never a fetch of its own),
 * debounced and last request wins, and lists up to eight values under `In use`, alphabetically as served, never with a
 * count. Arrows move, Enter chooses, Escape closes and keeps the text; whatever is typed is kept and saved as typed.
 * A refusal or no values shows no list. The input stays a textbox (the frozen e2e helpers find Division and Business
 * unit by that role, form 17), owns the listbox through aria-controls with aria-autocomplete="list", and names the active
 * option with aria-activedescendant; aria-expanded is left off, which a textbox may not carry.
 */
export const SUGGESTION_HINT = 'Choose a value in use, or type a new one.';
const MAX_OPTIONS = 8;
const DEBOUNCE_MS = 150;

export type SuggestionFieldName = 'division' | 'businessUnit';

/**
 * Phase 20 review WA-08 (G-4; WCAG 2.4.3): a filter field's typed draft of a value the URL holds. It follows the URL
 * when the URL's value changes (a commit, a chip, Clear filters) and otherwise keeps what is typed, so a filter row
 * never remounts its fields: the focus and the text of the next field survive the previous field's commit.
 */
export function useFilterDraft(committed: string | undefined): [string, (value: string) => void] {
  const [draft, setDraft] = useState(committed ?? '');
  const [seen, setSeen] = useState(committed);
  if (seen !== committed) {
    setSeen(committed);
    setDraft(committed ?? '');
  }
  return [draft, setDraft];
}

export type SuggestionFieldProps = {
  id: string;
  label: string;
  field: SuggestionFieldName;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  /** A value chosen from the list (pointer or Enter), after `onChange`: a filter row applies it at once (WA-12). */
  onChoose?: (value: string) => void;
  suggest: (input: { field: SuggestionFieldName; q: string }) => Promise<readonly string[]>;
  /** Ids of the field's other descriptions (its own hint, its error), read before the suggestion hint. */
  describedBy?: string;
  invalid?: boolean;
  /** Hides the visible label when a surrounding form label names the input. */
  labelHidden?: boolean;
  className?: string;
  /*
   * Phase 22 (22-30; D-19; 22-UI-SPEC §7.4; rulings 26 and 33): an analyst filter's Admin's lists. `load` reads them (a
   * Server Action over the form metadata read, null when it cannot), once, when the field first opens; `division` is the
   * Division filter's committed value, which narrows Business unit to that division's units when it names an entry.
   * Without the lists, or when they cannot be read, the field is X-67's as before.
   */
  lists?: { load: () => Promise<readonly ListFilterDivision[] | null>; division?: string };
};

/* 22-30: the lists as the field holds them: not read yet, being read, read, or unreadable (the field as before). */
type ListsState = { status: 'idle' | 'loading' | 'failed' } | { status: 'ready'; divisions: readonly ListFilterDivision[] };

export function SuggestionField({ className, describedBy, field, id, invalid, label, labelHidden = false, lists, onBlur, onChange, onChoose, suggest, value }: SuggestionFieldProps) {
  const listId = useId();
  const hintId = useId();
  const [options, setOptions] = useState<readonly string[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [listsState, setListsState] = useState<ListsState>({ status: 'idle' });
  /* 22-30: the text typed since the list opened; null while it shows the whole list (opened, not yet typed in). */
  const [typed, setTyped] = useState<string | null>(null);
  const request = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const listed = lists !== undefined && listsState.status !== 'failed';

  function close() {
    // Phase 20 review WC-08: a pending request is dropped with the list, so a closed field asks nothing.
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    request.current += 1;
    setOpen(false);
    setActive(-1);
    setTyped(null);
  }

  /* 22-30: the lists are read once, on the field's first open; a failure leaves the field as X-67 had it. */
  function loadLists() {
    if (!lists || listsState.status !== 'idle') return;
    setListsState({ status: 'loading' });
    lists.load().then(
      (divisions) => setListsState(divisions ? { status: 'ready', divisions } : { status: 'failed' }),
      () => setListsState({ status: 'failed' }),
    );
  }

  /* 22-30: opening without typing shows the whole list, the field's committed value under its group. */
  function openLists() {
    if (!lists || listsState.status === 'failed' || open) return;
    loadLists();
    setOptions([]);
    setTyped(null);
    setActive(-1);
    setOpen(true);
  }

  function ask(text: string) {
    if (timer.current) clearTimeout(timer.current);
    const q = text.trim();
    if (q.length === 0) {
      if (listed) {
        request.current += 1;
        setOptions([]);
        setActive(-1);
        return;
      }
      close();
      setOptions([]);
      return;
    }
    const attempt = ++request.current;
    timer.current = setTimeout(() => {
      suggest({ field, q: q.slice(0, 100) }).then((values) => {
        if (request.current !== attempt) return;
        const shown = values.slice(0, MAX_OPTIONS);
        setOptions(shown);
        setActive(-1);
        setOpen(listed || shown.length > 0);
      }, () => {
        if (request.current !== attempt) return;
        // T-22-30-02: a refused read shows no off-list group; the list's own entries stay.
        if (listed) setOptions([]);
        else close();
      });
    }, DEBOUNCE_MS);
  }

  function choose(option: string) {
    onChange(option);
    close();
    onChoose?.(option);
  }

  /*
   * 22-30 (§7.4): with the lists read, the groups for the text typed (none: the whole list, and the committed value under
   * Not on the list when no entry names it). Otherwise X-67's values in use.
   */
  const groups: readonly ListFilterGroup[] = listed && listsState.status === 'ready'
    ? listFilterOptions(
        field === 'division' ? divisionFilterEntries(listsState.divisions) : businessUnitFilterEntries(listsState.divisions, lists?.division),
        typed === null ? (value.trim() ? [value] : []) : options,
        typed ?? '',
      )
    : [];
  const flat: readonly ListFilterOption[] = listed ? groups.flatMap((group) => group.options) : options.map((option) => ({ value: option, label: option }));

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!open && event.key === 'ArrowDown' && lists) {
      event.preventDefault();
      openLists();
      return;
    }
    if (!open || flat.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((current) => (current + 1) % flat.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((current) => (current <= 0 ? flat.length - 1 : current - 1));
    } else if (event.key === 'Enter' && active >= 0) {
      event.preventDefault();
      choose(flat[active]!.value);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  }

  const optionId = (index: number) => `${listId}-option-${index}`;
  const expanded = open && flat.length > 0;

  /*
   * Phase 20 review WC-03 (X-67): inside a popover or sheet, Radix dismisses the layer on Escape in the document's
   * capture phase, before the input sees the key. While the list is open, the window's capture phase (which runs
   * first) marks the key handled, so the layer stays and the input's own handler closes the list alone.
   */
  useEffect(() => {
    if (!expanded) return;
    const keepLayer = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && event.target === input.current) event.preventDefault();
    };
    window.addEventListener('keydown', keepLayer, { capture: true });
    return () => window.removeEventListener('keydown', keepLayer, { capture: true });
  }, [expanded]);

  return (
    <div className={cn('relative grid gap-1.5', className)}>
      <label className={labelHidden ? 'sr-only' : 'text-sm font-medium text-foreground'} htmlFor={id}>{label}</label>
      <Input
        aria-activedescendant={expanded && active >= 0 ? optionId(active) : undefined}
        aria-autocomplete="list"
        aria-controls={listId}
        aria-describedby={[describedBy, hintId].filter(Boolean).join(' ')}
        aria-invalid={invalid || undefined}
        autoComplete="off"
        id={id}
        onBlur={() => { close(); onBlur?.(); }}
        onChange={(event) => {
          onChange(event.target.value);
          if (lists && listsState.status !== 'failed') {
            loadLists();
            setTyped(event.target.value);
            setActive(-1);
            setOpen(true);
          }
          ask(event.target.value);
        }}
        onClick={openLists}
        onKeyDown={onKeyDown}
        ref={input}
        value={value}
      />
      <p className="text-xs text-foreground-secondary" id={hintId}>{SUGGESTION_HINT}</p>
      {listed ? (
        <div hidden={!expanded} className="absolute left-0 right-0 top-full z-50 mt-1 max-h-72 overflow-y-auto rounded-md border border-border bg-surface p-1 shadow-overlay">
          <div aria-label={label} className="grid" id={listId} role="listbox">
            {expanded ? groups.map((group, groupIndex) => {
              const start = groups.slice(0, groupIndex).reduce((count, previous) => count + previous.options.length, 0);
              const rendered = group.options.map((option, index) => (
                <div
                  aria-selected={start + index === active}
                  className={cn('cursor-pointer rounded-sm px-2 py-2 text-sm text-foreground max-md:min-h-11', start + index === active ? 'bg-surface-hover' : 'hover:bg-surface-hover')}
                  id={optionId(start + index)}
                  key={`${group.label ?? ''}:${option.value}`}
                  onMouseDown={(event) => { event.preventDefault(); choose(option.value); }}
                  role="option"
                >
                  {option.label}
                </div>
              ));
              if (group.label === null) return rendered;
              const headingId = `${listId}-group-${groupIndex}`;
              return (
                <div aria-labelledby={headingId} className={cn('grid', groupIndex > 0 && 'mt-1 border-t border-border pt-1')} key={`group:${group.label}`} role="group">
                  <p className="micro-label px-2 py-1 text-foreground-secondary" id={headingId}>{group.label}</p>
                  {rendered}
                </div>
              );
            }) : null}
          </div>
        </div>
      ) : (
        <div hidden={!expanded} className="absolute left-0 right-0 top-full z-50 mt-1 rounded-md border border-border bg-surface p-1 shadow-overlay">
          <p aria-hidden="true" className="micro-label px-2 py-1 text-foreground-secondary">In use</p>
          <ul aria-label="In use" className="grid" id={listId} role="listbox">
            {expanded ? options.map((option, index) => (
              <li
                aria-selected={index === active}
                className={cn('cursor-pointer rounded-sm px-2 py-2 text-sm text-foreground max-md:min-h-11', index === active ? 'bg-surface-hover' : 'hover:bg-surface-hover')}
                id={optionId(index)}
                key={option}
                onMouseDown={(event) => { event.preventDefault(); choose(option); }}
                role="option"
              >
                {option}
              </li>
            )) : null}
          </ul>
        </div>
      )}
    </div>
  );
}
