'use client';

import * as React from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Segmented, Select } from '@/components/ui/field';
import { Sheet } from '@/components/ui/overlay';

export type RegisterFilter = {
  key: string;
  label: string;
  options: { value: string; label: string }[];
  /** Shown inline on wide screens; the rest live in the Filters sheet */
  inline?: boolean;
  /** Chip text when the option label alone is not enough */
  chip?: (value: string) => string;
};

/*
  The register's controls, in the same order as every other list: quick views
  with counts, search, inline filters (the rest in a sheet), chips for what is
  active. They narrow the map and the list together.
*/
export function RegisterFilters({
  views,
  view,
  onView,
  query,
  onQuery,
  filters,
  values,
  onValue,
  onClear,
  matches,
}: {
  views: { value: string; label: string; count: number }[];
  view: string;
  onView: (v: string) => void;
  query: string;
  onQuery: (q: string) => void;
  filters: RegisterFilter[];
  values: Record<string, string>;
  onValue: (key: string, value: string) => void;
  onClear: () => void;
  /** How many risks the current choices leave, for the sheet's button */
  matches: number;
}) {
  const [sheet, setSheet] = React.useState(false);
  const active = filters.filter((f) => values[f.key]);
  const anyActive = active.length > 0 || query.trim() !== '';
  const inline = filters.filter((f) => f.inline);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex">
        <Segmented ariaLabel="Show risks" value={view} onValueChange={onView} options={views} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-56 sm:max-w-xs">
          <label htmlFor="search-risk" className="sr-only">
            Search risks
          </label>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            id="search-risk"
            type="search"
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            placeholder="Search title, number or owner"
            className="h-9 w-full rounded-full border border-field bg-card pl-9 pr-3 text-sm text-ink placeholder:text-muted transition-[border-color] hover:border-ink-2 focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent"
          />
        </div>
        {inline.map((f) => (
          <div key={f.key} className="hidden w-44 xl:block">
            <Select size="sm" aria-label={f.label} value={values[f.key] ?? ''} placeholder={f.label} onValueChange={(v) => onValue(f.key, v)} options={f.options} className="rounded-full" />
          </div>
        ))}
        <Button size="sm" onClick={() => setSheet(true)} aria-label={active.length ? `Filters, ${active.length} active` : 'Filters'}>
          <SlidersHorizontal aria-hidden="true" />
          Filters
          {active.length ? <span className="tabular rounded-full bg-accent px-1.5 font-mono text-[0.6875rem] leading-4 text-accent-ink">{active.length}</span> : null}
        </Button>
      </div>

      {anyActive ? (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Active filters">
          {query.trim() ? <Chip label={`Search: ${query.trim()}`} onRemove={() => onQuery('')} /> : null}
          {active.map((f) => {
            const v = values[f.key];
            return <Chip key={f.key} label={f.chip ? f.chip(v) : `${f.label}: ${f.options.find((o) => o.value === v)?.label ?? v}`} onRemove={() => onValue(f.key, '')} />;
          })}
          <button
            type="button"
            onClick={onClear}
            className="ml-1 text-xs font-medium text-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-accent hover:decoration-accent"
          >
            Clear filters
          </button>
        </div>
      ) : null}

      <Sheet
        open={sheet}
        onOpenChange={setSheet}
        title="Filters"
        description="Narrow the risks on the map and in the list."
        width="sm"
        footer={
          <>
            <Button variant="ghost" onClick={onClear}>
              Clear
            </Button>
            <Button variant="primary" onClick={() => setSheet(false)}>
              Show {matches}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {filters.map((f) => (
            <div key={f.key} className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-ink">{f.label}</span>
              <Select aria-label={f.label} value={values[f.key] ?? ''} placeholder="Any" onValueChange={(v) => onValue(f.key, v)} options={f.options} />
            </div>
          ))}
        </div>
      </Sheet>
    </div>
  );
}

function Chip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex h-7 items-center gap-1 rounded-full border border-accent/40 bg-accent-soft pl-3 pr-1 text-xs text-ink">
      {label}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${label}`}
        className="relative grid size-5 place-items-center rounded-full text-ink-2 transition-[color,background-color] after:absolute after:-inset-2 after:content-[''] hover:bg-card hover:text-ink"
      >
        <X className="size-3" aria-hidden="true" />
      </button>
    </span>
  );
}
