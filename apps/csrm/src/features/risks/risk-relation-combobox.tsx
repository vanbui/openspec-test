'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import type { RiskPickerOption } from './risk-domain';
import type { RiskRelationSearchResult } from './risk-actions';

/*
 * A record picker for a list filter (X-2): a combobox over served records, searched through the caller's Server Action
 * (the typed API layer), last request wins. The Risk register's More filters and the review queue's filters share it
 * (20-21), so neither list loads the other's module. Without a search action it filters the options it was given.
 */
export type RelationKind = 'owners' | 'assessments' | 'systems' | 'assets' | 'controls' | 'riskTypes';
export type RelationSearch = (input: { kind: RelationKind; search: string }) => Promise<RiskRelationSearchResult>;

export const relationSelectClassName = 'block h-11 w-full rounded-md border border-input bg-surface px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:h-9';

/* Phase 17 (D-52, D-55; 17-UI-SPEC §11): the owners filters search people, which needs two letters; the others need one. */
function minimumSearchLength(kind: RelationKind): number {
  return kind === 'owners' ? 2 : 1;
}

export function RelationCombobox({ kind, label, value, options, disabled, onChange, searchRelations }: {
  kind: RelationKind;
  label: string;
  value?: string;
  options: readonly RiskPickerOption[];
  disabled: boolean;
  onChange: (value: string | undefined) => void;
  searchRelations?: RelationSearch;
}) {
  const listboxId = useId();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(options);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(-1);
  const sequence = useRef(0);
  const selected = options.find((option) => option.documentId === value) ?? results.find((option) => option.documentId === value);
  useEffect(() => {
    const search = query.trim();
    // A new query starts with no active option, so none that is no longer shown is named or chosen (IN-307).
    setActive(-1);
    if (!search) { setResults(options); setOpen(false); setLoading(false); return; }
    if (search.length < minimumSearchLength(kind)) {
      // Nothing is sent; a search still in flight can no longer list its stale answer.
      ++sequence.current;
      setResults([]); setOpen(true); setLoading(false);
      return;
    }
    setOpen(true);
    setLoading(true);
    const request = ++sequence.current;
    const timer = window.setTimeout(async () => {
      let response: RiskRelationSearchResult;
      try {
        response = searchRelations
          ? await searchRelations({ kind, search })
          : { ok: true as const, data: options.filter((option) => option.label.toLocaleLowerCase('en-AU').includes(search.toLocaleLowerCase('en-AU'))) };
      } catch {
        // A rejected Server Action ends the search like a refused one, never leaving Searching… on screen.
        response = { ok: false, formError: 'Relation search is unavailable. Try again.' };
      }
      if (request !== sequence.current) return;
      setLoading(false);
      setResults(response.ok ? response.data : []);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [kind, options, query, searchRelations]);
  const termTooShort = query.trim().length > 0 && query.trim().length < minimumSearchLength(kind);
  const activeOption = open && !loading && !termTooShort ? results[active] : undefined;

  const choose = (option: RiskPickerOption) => { onChange(option.documentId); setQuery(''); setOpen(false); setActive(-1); };
  return (
    <div className="grid gap-1.5 text-sm font-medium text-foreground">
      <label htmlFor={`${listboxId}-input`}>{label}</label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverAnchor asChild><input id={`${listboxId}-input`} className={relationSelectClassName} disabled={disabled} role="combobox" aria-autocomplete="list" aria-expanded={open} aria-haspopup="listbox" aria-controls={open && !loading && !termTooShort ? listboxId : undefined} aria-activedescendant={activeOption ? `${listboxId}-${active}` : undefined} placeholder={selected?.label ?? 'Search…'} value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => {
          if (event.key === 'ArrowDown' && results.length) { event.preventDefault(); setActive((index) => Math.min(index + 1, results.length - 1)); }
          if (event.key === 'ArrowUp' && results.length) { event.preventDefault(); setActive((index) => Math.max(index - 1, 0)); }
          if (event.key === 'Enter' && open && !loading && !termTooShort && results[active >= 0 ? active : 0]) { event.preventDefault(); choose(results[active >= 0 ? active : 0]); }
          if (event.key === 'Escape') setOpen(false);
        }} /></PopoverAnchor>
        {/* A listbox popup (ARIA APG combobox): focus stays in the input, so the Popover only positions it and carries no dialog role. */}
        <PopoverContent align="start" className="w-(--radix-popover-trigger-width) p-1" onOpenAutoFocus={(event) => event.preventDefault()} role={undefined}>
          {termTooShort ? <p className="p-2 text-muted-foreground" role="status">Type at least 2 letters of a name.</p> : null}
          {loading ? <p className="p-2 text-muted-foreground" role="status">Searching…</p> : null}
          {!loading && !termTooShort && results.length === 0 ? <p className="p-2 text-muted-foreground" role="status">No matching options.</p> : null}
          {!loading && !termTooShort ? <div id={listboxId} role="listbox" aria-label={`${label} results`}>{results.map((option, index) => <button id={`${listboxId}-${index}`} role="option" aria-selected={option.documentId === value} className="block w-full rounded-md px-2 py-2 text-left hover:bg-muted" key={option.documentId} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => choose(option)}>{option.label}</button>)}</div> : null}
        </PopoverContent>
      </Popover>
      {selected ? <div className="flex items-center justify-between gap-2 font-normal"><span>{selected.label}</span><button className="text-primary" type="button" onClick={() => onChange(undefined)}>Clear</button></div> : null}
    </div>
  );
}
