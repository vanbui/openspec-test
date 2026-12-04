'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

import { Input } from '@/components/ui/input';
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
};

export function SuggestionField({ className, describedBy, field, id, invalid, label, labelHidden = false, onBlur, onChange, onChoose, suggest, value }: SuggestionFieldProps) {
  const listId = useId();
  const hintId = useId();
  const [options, setOptions] = useState<readonly string[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const request = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  function close() {
    // Phase 20 review WC-08: a pending request is dropped with the list, so a closed field asks nothing.
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    request.current += 1;
    setOpen(false);
    setActive(-1);
  }

  function ask(text: string) {
    if (timer.current) clearTimeout(timer.current);
    const q = text.trim();
    if (q.length === 0) {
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
        setOpen(shown.length > 0);
      }, () => {
        if (request.current === attempt) close();
      });
    }, DEBOUNCE_MS);
  }

  function choose(option: string) {
    onChange(option);
    close();
    onChoose?.(option);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!open || options.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((current) => (current + 1) % options.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((current) => (current <= 0 ? options.length - 1 : current - 1));
    } else if (event.key === 'Enter' && active >= 0) {
      event.preventDefault();
      choose(options[active]!);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  }

  const optionId = (index: number) => `${listId}-option-${index}`;
  const expanded = open && options.length > 0;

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
        onChange={(event) => { onChange(event.target.value); ask(event.target.value); }}
        onKeyDown={onKeyDown}
        ref={input}
        value={value}
      />
      <p className="text-xs text-foreground-secondary" id={hintId}>{SUGGESTION_HINT}</p>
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
    </div>
  );
}
