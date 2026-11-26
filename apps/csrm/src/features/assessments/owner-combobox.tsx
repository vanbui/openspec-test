'use client';

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';

import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import type { ActiveUser } from './assessment-schema';

export type OwnerSearchInput = { search: string };

export type OwnerSearchResult =
  | { ok: true; data: readonly ActiveUser[] }
  | { ok: false; formError: string };

export type OwnerComboboxProps = {
  label: string;
  value: ActiveUser | null;
  onValueChange: (value: ActiveUser | null) => void;
  searchOwners: (input: OwnerSearchInput) => Promise<OwnerSearchResult>;
  clearable?: boolean;
  errorId?: string;
  invalid?: boolean;
  /** The field's hint under it, which describes the input (17-UI-SPEC §2.2, §2.3). */
  hint?: string;
  /**
   * X-40 (17-UI-SPEC §11; D-55): why a person may not fill this field, shown as their caption, or null when they may. Such
   * a person is listed with aria-disabled, and choosing them does nothing; Strapi refuses them anyway.
   */
  notEligible?: (person: ActiveUser) => string | null;
  /** The selected line's noun: `Selected {noun}: {name}`. Defaults to `owner` (10 §13.2's shipped copy). */
  selectedLabel?: string;
  /** Phase 17.2 (WC-07; 17.2-UI-SPEC §2): content after the label, such as a contest marker, outside the label itself. */
  labelSuffix?: ReactNode;
  /** X-40: the people the context suggests, listed first under their group label, each with their part when known. */
  suggested?: { label: string; people: readonly SuggestedPerson[] };
};

/** A suggested person and, when known, their part on the request (`Requestor`, `Risk owner`). */
export type SuggestedPerson = ActiveUser & { part?: string };

const debounceMs = 300;
/* Phase 17 (D-52, D-55; 17-UI-SPEC §11): a person search needs two letters, so a shorter term is never sent. */
const personSearchMinLength = 2;
/* X-40: the people search serves at most 20 matches a page (17-04), so a full page asks for more letters. */
const personPageSize = 20;
const noSuggestedPeople: readonly SuggestedPerson[] = [];

export type RelationSelection = { documentId: string; name: string };
export type RelationSearchInput = { search: string };
export type RelationSearchResult =
  | { ok: true; data: readonly RelationSelection[] }
  | { ok: false; formError: string };

/**
 * Bounded relation lookup which deliberately keeps selected summaries separate
 * from the current search page.  A label is never used as the submitted value.
 */
export function RelationMultiSelect({
  label,
  searchLabel,
  value,
  onValueChange,
  searchRelations,
}: {
  /** Names the selection as a whole: its results list and its chosen items. */
  label: string;
  /** Names the search box itself, so a surrounding legend is not repeated. */
  searchLabel?: string;
  value: readonly RelationSelection[];
  onValueChange: (value: readonly RelationSelection[]) => void;
  searchRelations: (input: RelationSearchInput) => Promise<RelationSearchResult>;
}) {
  const inputLabel = searchLabel ?? label;
  const listboxId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<readonly RelationSelection[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sequence = useRef(0);

  const search = useCallback(async (term: string) => {
    const request = ++sequence.current;
    setIsLoading(true);
    setError(null);
    const result = await searchRelations({ search: term });
    if (request !== sequence.current) return;
    setIsLoading(false);
    if (!result.ok) { setResults([]); setError(result.formError); return; }
    setResults(result.data);
  }, [searchRelations]);

  useEffect(() => {
    const term = query.trim();
    ++sequence.current;
    setActiveIndex(-1);
    setError(null);
    if (!term) { setResults([]); setIsLoading(false); setIsOpen(false); return undefined; }
    setIsLoading(true);
    setIsOpen(true);
    const timer = window.setTimeout(() => { void search(term); }, debounceMs);
    return () => window.clearTimeout(timer);
  }, [query, search]);

  const choose = (item: RelationSelection) => {
    if (!value.some((selected) => selected.documentId === item.documentId)) onValueChange([...value, item]);
    ++sequence.current;
    setQuery(''); setResults([]); setError(null); setIsLoading(false); setIsOpen(false);
    requestAnimationFrame(() => inputRef.current?.focus());
  };
  const remove = (documentId: string) => {
    onValueChange(value.filter((item) => item.documentId !== documentId));
    requestAnimationFrame(() => inputRef.current?.focus());
  };
  const active = activeIndex >= 0 ? results[activeIndex] : undefined;
  const listboxShown = !isLoading && !error && results.length > 0;

  return <div className="grid min-w-0 gap-2">
    <label className="grid gap-2"><span className="text-sm font-medium">{inputLabel}</span>
      <Popover open={isOpen} onOpenChange={setIsOpen}><PopoverAnchor asChild><input ref={inputRef} aria-label={inputLabel} className="h-9 min-w-0 rounded-md border border-input bg-surface px-3 text-sm outline-hidden focus-visible:ring-2 focus-visible:ring-ring" role="combobox" aria-autocomplete="list" aria-controls={listboxShown ? listboxId : undefined} aria-expanded={isOpen} aria-haspopup="listbox" aria-activedescendant={active ? `${listboxId}-${active.documentId}` : undefined} value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => {
        if (event.key === 'ArrowDown' && results.length) { event.preventDefault(); setActiveIndex((index) => Math.min(index + 1, results.length - 1)); }
        if (event.key === 'ArrowUp' && results.length) { event.preventDefault(); setActiveIndex((index) => Math.max(index - 1, 0)); }
        // Enter always belongs to the combobox, never to the surrounding form.
        // Without this, pressing it before the debounced search has returned
        // submits the whole request.
        if (event.key === 'Enter') { event.preventDefault(); const chosen = active ?? results[0]; if (chosen) choose(chosen); }
        if (event.key === 'Escape') { setQuery(''); setIsOpen(false); }
      }} /></PopoverAnchor>
      {/* A listbox popup (ARIA APG combobox): focus stays in the input, so the Popover only positions it and carries no dialog role. */}
      <PopoverContent className="w-(--radix-popover-trigger-width) max-w-[calc(100vw-2rem)] p-1" align="start" onOpenAutoFocus={(event) => event.preventDefault()} role={undefined}>
        {isLoading ? <p className="px-2 py-3 text-sm text-muted-foreground" role="status">Searching {label.toLowerCase()}…</p> : null}
        {error ? <div className="grid gap-2 px-2 py-3 text-sm" role="alert"><span>{error}</span><button className="w-fit text-primary underline-offset-4 hover:underline" type="button" onClick={() => { void search(query.trim()); }}>Retry search</button></div> : null}
        {!isLoading && !error && results.length === 0 ? <p className="px-2 py-3 text-sm text-muted-foreground" role="status">No matching records.</p> : null}
        {listboxShown ? <div id={listboxId} role="listbox" aria-label={`${label} results`}>{results.map((item, index) => <button className={`flex w-full items-center rounded-md px-2 py-1.5 text-left text-sm ${index === activeIndex ? 'bg-muted text-foreground' : 'hover:bg-muted hover:text-foreground'}`} id={`${listboxId}-${item.documentId}`} key={item.documentId} type="button" role="option" aria-selected={index === activeIndex} onMouseDown={(event) => event.preventDefault()} onClick={() => choose(item)}>{item.name}</button>)}</div> : null}
      </PopoverContent></Popover>
    </label>
    <p className="text-sm text-muted-foreground" role="status">{value.length} selected</p>
    {value.length ? <ul className="flex flex-wrap gap-2" aria-label={`Selected ${label}`}>{value.map((item) => <li className="flex min-w-0 items-center gap-1 rounded-md bg-muted px-2 py-1 text-sm" key={item.documentId}><span className="truncate">{item.name}</span><button aria-label={`Remove ${item.name}`} className="text-primary underline-offset-4 hover:underline" type="button" onClick={() => remove(item.documentId)}>Remove</button></li>)}</ul> : null}
  </div>;
}

export function OwnerCombobox({
  label,
  value,
  onValueChange,
  searchOwners,
  clearable = true,
  errorId,
  invalid = false,
  hint,
  notEligible,
  selectedLabel = 'owner',
  suggested,
  labelSuffix = null,
}: OwnerComboboxProps) {
  const listboxId = useId();
  const inputId = useId();
  /* With a suffix the field is a group whose label names the input, so the suffix's own control stays out of the label. */
  const Field = labelSuffix ? 'div' : 'label';
  const hintId = useId();
  const suggestedLabelId = useId();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<readonly ActiveUser[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sequence = useRef(0);

  const search = useCallback(async (searchTerm: string) => {
    const request = ++sequence.current;
    setIsLoading(true);
    setError(null);
    setActiveIndex(-1);
    const result = await searchOwners({ search: searchTerm });
    if (request !== sequence.current) return;
    setIsLoading(false);
    if (!result.ok) {
      setResults([]);
      setError(result.formError);
      return;
    }
    setResults(result.data);
  }, [searchOwners]);

  const suggestedPeople = suggested?.people ?? noSuggestedPeople;
  useEffect(() => {
    const trimmed = query.trim();
    ++sequence.current;
    setResults([]);
    setActiveIndex(-1);
    setError(null);
    if (!trimmed) {
      setIsLoading(false);
      // 17-UI-SPEC §11 (X-40): with people on the request to suggest, the empty field keeps them listed.
      if (suggestedPeople.length === 0) setIsOpen(false);
      return undefined;
    }
    setIsOpen(true);
    if (trimmed.length < personSearchMinLength) {
      setIsLoading(false);
      return undefined;
    }
    setIsLoading(true);
    const timer = window.setTimeout(() => { void search(trimmed); }, debounceMs);
    return () => window.clearTimeout(timer);
  }, [query, search, suggestedPeople.length]);

  /* X-40: a person who may not fill this field is listed with its reason, and choosing them does nothing. */
  const ineligibility = (person: ActiveUser): string | null => notEligible?.(person) ?? null;

  const choose = (owner: ActiveUser) => {
    if (ineligibility(owner) !== null) return;
    ++sequence.current;
    onValueChange({ documentId: owner.documentId, displayName: owner.displayName });
    setQuery('');
    setResults([]);
    setError(null);
    setIsLoading(false);
    setIsOpen(false);
  };

  const term = query.trim();
  const termTooShort = term.length > 0 && term.length < personSearchMinLength;
  // X-40: the people on the request come first, matched by name as the person types; a suggested person the server also
  // returns is listed once, in the suggested group.
  const suggestedShown = term ? suggestedPeople.filter((person) => person.displayName.toLocaleLowerCase('en-AU').includes(term.toLocaleLowerCase('en-AU'))) : suggestedPeople;
  const suggestedIds = new Set(suggestedShown.map((person) => person.documentId));
  const otherShown = termTooShort ? [] : results.filter((person) => !suggestedIds.has(person.documentId));
  const options: readonly SuggestedPerson[] = [...suggestedShown, ...otherShown];
  const activeOwner = activeIndex >= 0 ? options[activeIndex] : undefined;
  const listboxShown = !error && options.length > 0 && (!isLoading || suggestedShown.length > 0);
  const fullPage = !termTooShort && !isLoading && !error && results.length >= personPageSize;
  const describedBy = [hint ? hintId : null, invalid && errorId ? errorId : null].filter(Boolean).join(' ') || undefined;

  const renderOption = (owner: SuggestedPerson, index: number) => {
    const reason = ineligibility(owner);
    return (
      <button
        aria-disabled={reason === null ? undefined : true}
        aria-selected={index === activeIndex}
        className={`flex w-full flex-col items-start rounded-md px-2 py-1.5 text-left text-sm max-md:min-h-11 max-md:justify-center ${reason === null ? '' : 'cursor-not-allowed text-muted-foreground '}${index === activeIndex ? 'bg-muted text-foreground' : 'hover:bg-muted hover:text-foreground'}`}
        id={`${listboxId}-${owner.documentId}`}
        key={owner.documentId}
        onClick={() => choose(owner)}
        onMouseDown={(event) => event.preventDefault()}
        role="option"
        type="button"
      >
        <span>{owner.part ? `${owner.displayName} · ${owner.part}` : owner.displayName}</span>
        {reason === null ? null : <span className="text-xs text-muted-foreground">{reason}</span>}
      </button>
    );
  };

  return (
    <div className="grid min-w-0 gap-2">
      <Field className="grid gap-2">
        {labelSuffix ? <span className="flex flex-wrap items-center gap-2"><label className="text-sm font-medium" htmlFor={inputId}>{label}</label>{labelSuffix}</span> : <span className="text-sm font-medium">{label}</span>}
        <Popover open={isOpen} onOpenChange={setIsOpen}>
          <PopoverAnchor asChild>
            <input
              className="h-9 min-w-0 rounded-md border border-input bg-surface px-3 text-sm outline-hidden focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-11"
              id={labelSuffix ? inputId : undefined}
              role="combobox"
              aria-autocomplete="list"
              aria-controls={listboxShown ? listboxId : undefined}
              aria-expanded={isOpen}
              aria-haspopup="listbox"
              aria-activedescendant={activeOwner ? `${listboxId}-${activeOwner.documentId}` : undefined}
              aria-describedby={describedBy}
              aria-invalid={invalid}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onFocus={() => { if (suggestedPeople.length > 0) setIsOpen(true); }}
              onClick={() => { if (suggestedPeople.length > 0) setIsOpen(true); }}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown' && options.length > 0) {
                  event.preventDefault();
                  setIsOpen(true);
                  setActiveIndex((index) => Math.min(index + 1, options.length - 1));
                }
                if (event.key === 'ArrowUp' && options.length > 0) {
                  event.preventDefault();
                  setActiveIndex((index) => Math.max(index - 1, 0));
                }
                if (event.key === 'Enter') {
                  // Enter chooses the active option, or the first, and never submits the surrounding form (UI-SPEC §13.1, WR-204).
                  event.preventDefault();
                  const chosen = activeOwner ?? (term ? options[0] : undefined);
                  if (chosen) choose(chosen);
                }
                if (event.key === 'Tab') setIsOpen(false);
                if (event.key === 'Escape') {
                  ++sequence.current;
                  setQuery('');
                  setResults([]);
                  setError(null);
                  setIsLoading(false);
                  setIsOpen(false);
                }
              }}
            />
          </PopoverAnchor>
          {/*
            * A listbox popup (ARIA APG combobox): focus stays in the input and options are reached through
            * aria-activedescendant, so the Popover only positions it and carries no dialog role (an unnamed dialog
            * fails axe aria-dialog-name). The status lines and Retry owner search announce through their own roles.
            */}
          <PopoverContent className="w-(--radix-popover-trigger-width) max-w-[calc(100vw-2rem)] p-1" align="start" onOpenAutoFocus={(event) => event.preventDefault()} role={undefined}>
            {listboxShown ? (
              <div id={listboxId} role="listbox" aria-label={`${label} results`}>
                {suggested && suggestedShown.length > 0 ? (
                  <div aria-labelledby={suggestedLabelId} role="group">
                    <div aria-hidden="true" className="micro-label px-2 pt-2 pb-1 text-muted-foreground" id={suggestedLabelId}>{suggested.label}</div>
                    {suggestedShown.map((owner, index) => renderOption(owner, index))}
                  </div>
                ) : null}
                {otherShown.map((owner, index) => renderOption(owner, suggestedShown.length + index))}
              </div>
            ) : null}
            {termTooShort ? <p className="px-2 py-3 text-sm text-muted-foreground" role="status">Type at least 2 letters of a name.</p> : null}
            {isLoading ? <p className="px-2 py-3 text-sm text-muted-foreground" role="status">Searching owners…</p> : null}
            {error ? <div className="grid gap-2 px-2 py-3 text-sm" role="alert"><span>{error}</span><button className="w-fit text-primary underline-offset-4 hover:underline" type="button" onClick={() => { void search(term); }}>Retry owner search</button></div> : null}
            {!isLoading && !error && !termTooShort && term && options.length === 0 ? <p className="px-2 py-3 text-sm text-muted-foreground" role="status">No matching active owners.</p> : null}
            {fullPage ? <p className="px-2 py-3 text-sm text-muted-foreground" role="status">Showing the first 20 matches. Keep typing to narrow the list.</p> : null}
          </PopoverContent>
        </Popover>
      </Field>
      {hint ? <p className="text-xs text-muted-foreground" id={hintId}>{hint}</p> : null}
      {value ? <div className="flex flex-wrap items-center gap-2 text-sm"><span>Selected {selectedLabel}: {value.displayName}</span>{clearable ? <button className="text-primary underline-offset-4 hover:underline" type="button" onClick={() => onValueChange(null)} aria-label={`Clear ${label}`}>Clear</button> : null}</div> : null}
    </div>
  );
}
