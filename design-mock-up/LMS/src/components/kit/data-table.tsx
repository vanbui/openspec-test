'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, Search, SlidersHorizontal, X, SearchX } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/button';
import { Segmented, Select } from '@/components/ui/field';
import { Sheet } from '@/components/ui/overlay';
import { EmptyState } from './page';

/*
  The one list pattern. Every list screen gets the same anatomy:
  quick views (segmented, with counts) · search · up to three inline filters
  (the rest, and all of them on phones, in a Filters sheet) · chips for what is
  active with "Clear filters" · result count · sortable table on desktop,
  cards on phones · one pagination control (25 / 50 / 100).
*/

export type Column<T> = {
  key: string;
  header: string;
  cell: (row: T) => React.ReactNode;
  sort?: (row: T) => string | number;
  align?: 'left' | 'right';
  width?: string;
  /** Hide in the table below this width (the phone card shows its own layout) */
  hideBelow?: 'lg' | 'xl';
  /** Role in the phone card */
  card?: 'title' | 'badge' | 'meta' | 'hide';
};

export type Filter<T> = {
  key: string;
  label: string;
  options: { value: string; label: string }[];
  test: (row: T, value: string) => boolean;
  /** Shown inline on desktop (max three); others go in the sheet */
  inline?: boolean;
};

export type View<T> = { value: string; label: string; test: (row: T) => boolean };

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  rowHref,
  noun,
  nounPlural,
  search,
  filters = [],
  views,
  initialView,
  initialFilters,
  initialSort,
  toolbar,
  empty,
  caption,
  selectable,
  bulkActions,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  rowHref?: (row: T) => string;
  noun: string;
  nounPlural?: string;
  search?: { placeholder: string; text: (row: T) => string };
  filters?: Filter<T>[];
  views?: View<T>[];
  initialView?: string;
  initialFilters?: Record<string, string>;
  initialSort?: { key: string; dir: 'asc' | 'desc' };
  toolbar?: React.ReactNode;
  empty: { title: string; body?: string; action?: React.ReactNode; icon?: import('lucide-react').LucideIcon };
  caption: string;
  selectable?: boolean;
  bulkActions?: (selected: T[], clear: () => void) => React.ReactNode;
}) {
  const plural = nounPlural ?? `${noun}s`;
  const router = useRouter();
  const [query, setQuery] = React.useState('');
  const [view, setView] = React.useState(initialView ?? views?.[0]?.value ?? '');
  const [values, setValues] = React.useState<Record<string, string>>(initialFilters ?? {});
  const [sort, setSort] = React.useState(initialSort ?? null);
  const [page, setPage] = React.useState(0);
  const [size, setSize] = React.useState(25);
  const [sheet, setSheet] = React.useState(false);
  const [selected, setSelected] = React.useState<Set<string>>(new Set());

  React.useEffect(() => setPage(0), [query, view, values, size]);
  React.useEffect(() => {
    if (initialFilters) setValues(initialFilters);
  }, [initialFilters]);

  const inView = React.useMemo(() => {
    const v = views?.find((x) => x.value === view);
    return v ? rows.filter(v.test) : rows;
  }, [rows, views, view]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    let out = inView.filter((r) => (!q || !search ? true : search.text(r).toLowerCase().includes(q)));
    for (const f of filters) {
      const v = values[f.key];
      if (v) out = out.filter((r) => f.test(r, v));
    }
    if (sort) {
      const col = columns.find((c) => c.key === sort.key);
      if (col?.sort) {
        const s = col.sort;
        out = [...out].sort((a, b) => {
          const x = s(a);
          const y = s(b);
          const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
          return sort.dir === 'asc' ? c : -c;
        });
      }
    }
    return out;
  }, [inView, query, search, filters, values, sort, columns]);

  const pageRows = filtered.slice(page * size, page * size + size);
  const active = filters.filter((f) => values[f.key]);
  const anyActive = active.length > 0 || query.trim() !== '';
  const clear = () => {
    setValues({});
    setQuery('');
  };
  const inline = filters.filter((f) => f.inline).slice(0, 3);

  const toggleSort = (key: string) =>
    setSort((s) => (s?.key !== key ? { key, dir: 'asc' } : s.dir === 'asc' ? { key, dir: 'desc' } : null));

  const titleCol = columns.find((c) => c.card === 'title') ?? columns[0];
  const badgeCols = columns.filter((c) => c.card === 'badge');
  const metaCols = columns.filter((c) => c.card === 'meta');

  const allOnPage = pageRows.length > 0 && pageRows.every((r) => selected.has(rowKey(r)));
  const someOnPage = pageRows.some((r) => selected.has(rowKey(r)));
  const selectedRows = rows.filter((r) => selected.has(rowKey(r)));

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {views ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented
            ariaLabel={`Show ${plural}`}
            value={view}
            onValueChange={setView}
            options={views.map((v) => ({ value: v.value, label: v.label, count: rows.filter(v.test).length }))}
          />
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {search ? (
          <div className="relative min-w-0 flex-1 basis-56 sm:max-w-xs">
            <label htmlFor={`search-${noun}`} className="sr-only">
              Search {plural}
            </label>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              id={`search-${noun}`}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={search.placeholder}
              className="h-9 w-full rounded-full border border-field bg-card pl-9 pr-3 text-sm text-ink placeholder:text-muted transition-[border-color] hover:border-ink-2 focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent"
            />
          </div>
        ) : null}
        {inline.map((f) => (
          <div key={f.key} className="hidden w-44 lg:block">
            <Select
              size="sm"
              aria-label={f.label}
              value={values[f.key] ?? ''}
              placeholder={f.label}
              onValueChange={(v) => setValues((s) => ({ ...s, [f.key]: v }))}
              options={f.options}
              className="rounded-full"
            />
          </div>
        ))}
        {filters.length ? (
          <Button
            size="sm"
            onClick={() => setSheet(true)}
            className={cn(filters.length === inline.length && 'lg:hidden')}
            aria-label={active.length ? `Filters, ${active.length} active` : 'Filters'}
          >
            <SlidersHorizontal aria-hidden="true" />
            Filters
            {active.length ? <span className="tabular rounded-full bg-accent px-1.5 font-mono text-[0.6875rem] leading-4 text-accent-ink">{active.length}</span> : null}
          </Button>
        ) : null}
        {toolbar ? <div className="ml-auto flex flex-wrap items-center gap-2">{toolbar}</div> : null}
      </div>

      {anyActive ? (
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Active filters">
          {query.trim() ? (
            <Chip label={`Search: ${query.trim()}`} onRemove={() => setQuery('')} />
          ) : null}
          {active.map((f) => (
            <Chip
              key={f.key}
              label={`${f.label}: ${f.options.find((o) => o.value === values[f.key])?.label ?? values[f.key]}`}
              onRemove={() => setValues((s) => ({ ...s, [f.key]: '' }))}
            />
          ))}
          <button type="button" onClick={clear} className="ml-1 text-xs font-medium text-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-accent hover:decoration-accent">
            Clear filters
          </button>
        </div>
      ) : null}

      <p className="text-xs text-muted" aria-live="polite">
        <span className="tabular">{filtered.length.toLocaleString('en-AU')}</span> {filtered.length === 1 ? noun : plural}
        {anyActive ? ` of ${inView.length.toLocaleString('en-AU')}` : ''}
      </p>

      {filtered.length === 0 ? (
        anyActive ? (
          <EmptyState icon={SearchX} title={`No ${plural} match these filters`} body="Change or clear the filters to see more." action={<Button onClick={clear}>Clear filters</Button>} />
        ) : (
          <EmptyState icon={empty.icon} title={empty.title} body={empty.body} action={empty.action} />
        )
      ) : (
        <>
          {/* Desktop table */}
          <div className="relative hidden overflow-hidden rounded-2xl border border-line bg-card md:block">
            <div className="scroll-quiet overflow-x-auto">
              <table className="w-full border-collapse text-[0.8125rem]">
                <caption className="sr-only">{caption}</caption>
                <thead>
                  <tr className="border-b border-line">
                    {selectable ? (
                      <th scope="col" className="w-10 px-4">
                        <input
                          type="checkbox"
                          aria-label="Select all on this page"
                          checked={allOnPage}
                          ref={(el) => {
                            if (el) el.indeterminate = !allOnPage && someOnPage;
                          }}
                          onChange={() =>
                            setSelected((s) => {
                              const n = new Set(s);
                              pageRows.forEach((r) => (allOnPage ? n.delete(rowKey(r)) : n.add(rowKey(r))));
                              return n;
                            })
                          }
                          className="size-4"
                        />
                      </th>
                    ) : null}
                    {columns.map((c) => {
                      const isSorted = sort?.key === c.key;
                      return (
                        <th
                          key={c.key}
                          scope="col"
                          aria-sort={isSorted ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                          style={c.width ? { width: c.width } : undefined}
                          className={cn(
                            'h-10 whitespace-nowrap px-4 font-mono text-[0.6875rem] font-normal uppercase tracking-[0.08em] text-muted',
                            c.align === 'right' ? 'text-right' : 'text-left',
                            c.hideBelow === 'lg' && 'hidden lg:table-cell',
                            c.hideBelow === 'xl' && 'hidden xl:table-cell',
                          )}
                        >
                          {c.sort ? (
                            <button
                              type="button"
                              onClick={() => toggleSort(c.key)}
                              className={cn('inline-flex items-center gap-1 uppercase transition-colors hover:text-ink', isSorted && 'text-ink')}
                            >
                              {c.header}
                              {isSorted ? (
                                sort!.dir === 'asc' ? <ArrowUp className="size-3" aria-hidden="true" /> : <ArrowDown className="size-3" aria-hidden="true" />
                              ) : (
                                <ChevronsUpDown className="size-3 opacity-50" aria-hidden="true" />
                              )}
                            </button>
                          ) : (
                            c.header
                          )}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((row) => {
                    const k = rowKey(row);
                    const isSel = selected.has(k);
                    return (
                      <tr
                        key={k}
                        onClick={(e) => {
                          if (!rowHref) return;
                          const t = e.target as HTMLElement;
                          if (t.closest('a,button,input,label,[role="checkbox"]')) return;
                          router.push(rowHref(row));
                        }}
                        className={cn(
                          'border-b border-line transition-colors duration-150 last:border-0 hover:bg-hover',
                          rowHref && 'cursor-pointer',
                          isSel && 'bg-accent-soft hover:bg-accent-soft',
                        )}
                      >
                        {selectable ? (
                          <td className="px-4">
                            <input
                              type="checkbox"
                              aria-label={`Select ${k}`}
                              checked={isSel}
                              onChange={() =>
                                setSelected((s) => {
                                  const n = new Set(s);
                                  if (n.has(k)) n.delete(k);
                                  else n.add(k);
                                  return n;
                                })
                              }
                              className="size-4"
                            />
                          </td>
                        ) : null}
                        {columns.map((c) => (
                          <td
                            key={c.key}
                            className={cn(
                              'h-11 px-4 py-2.5 align-middle text-ink',
                              c.align === 'right' && 'tabular text-right',
                              c.hideBelow === 'lg' && 'hidden lg:table-cell',
                              c.hideBelow === 'xl' && 'hidden xl:table-cell',
                            )}
                          >
                            {c.cell(row)}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Phone cards */}
          <ul className="flex flex-col gap-2 md:hidden" aria-label={caption}>
            {pageRows.map((row) => {
              const k = rowKey(row);
              const inner = (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 text-sm">{titleCol.cell(row)}</div>
                    {rowHref ? <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" /> : null}
                  </div>
                  {badgeCols.length ? <div className="mt-2 flex flex-wrap items-center gap-1.5">{badgeCols.map((c) => <React.Fragment key={c.key}>{c.cell(row)}</React.Fragment>)}</div> : null}
                  {metaCols.length ? (
                    <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5">
                      {metaCols.map((c) => (
                        <div key={c.key} className="min-w-0">
                          <dt className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">{c.header}</dt>
                          <dd className="truncate text-xs text-ink-2">{c.cell(row)}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}
                </>
              );
              return (
                <li
                  key={k}
                  onClick={(e) => {
                    if (!rowHref) return;
                    if ((e.target as HTMLElement).closest('a,button,input,label')) return;
                    router.push(rowHref(row));
                  }}
                  className={cn('rounded-2xl border border-line bg-card p-4 transition-colors duration-150', rowHref && 'cursor-pointer active:bg-hover')}
                >
                  {inner}
                </li>
              );
            })}
          </ul>

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
            <p className="tabular">
              {page * size + 1}–{Math.min(filtered.length, page * size + size)} of {filtered.length.toLocaleString('en-AU')}
            </p>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-2">
                <span>Rows</span>
                <span className="w-20">
                  <Select
                    size="sm"
                    aria-label="Rows per page"
                    value={String(size)}
                    onValueChange={(v) => setSize(Number(v))}
                    options={[
                      { value: '25', label: '25' },
                      { value: '50', label: '50' },
                      { value: '100', label: '100' },
                    ]}
                    className="rounded-full"
                  />
                </span>
              </label>
              <Button size="icon-sm" aria-label="Previous page" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                <ChevronLeft aria-hidden="true" />
              </Button>
              <Button
                size="icon-sm"
                aria-label="Next page"
                disabled={(page + 1) * size >= filtered.length}
                onClick={() => setPage((p) => p + 1)}
              >
                <ChevronRight aria-hidden="true" />
              </Button>
            </div>
          </div>
        </>
      )}

      {selectable && bulkActions && selected.size ? (
        <div className="toast-in sticky bottom-[calc(var(--bottom-inset)+1rem)] z-30 mx-auto flex w-fit max-w-full flex-wrap items-center gap-3 rounded-full border border-line bg-card py-2 pl-5 pr-2 shadow-pop">
          <span className="tabular text-sm font-medium text-ink">{selected.size} selected</span>
          {bulkActions(selectedRows, () => setSelected(new Set()))}
          <Button size="icon-sm" variant="ghost" aria-label="Clear selection" onClick={() => setSelected(new Set())}>
            <X aria-hidden="true" />
          </Button>
        </div>
      ) : null}

      <Sheet
        open={sheet}
        onOpenChange={setSheet}
        title="Filters"
        description={`Narrow the ${plural} shown.`}
        width="sm"
        footer={
          <>
            <Button variant="ghost" onClick={clear}>
              Clear
            </Button>
            <Button variant="primary" onClick={() => setSheet(false)}>
              Show {filtered.length}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {filters.map((f) => (
            <div key={f.key} className="flex flex-col gap-1.5">
              <span id={`flt-${f.key}`} className="text-sm font-medium text-ink">
                {f.label}
              </span>
              <Select
                aria-label={f.label}
                value={values[f.key] ?? ''}
                placeholder="Any"
                onValueChange={(v) => setValues((s) => ({ ...s, [f.key]: v }))}
                options={f.options}
              />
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
        className="grid size-5 place-items-center rounded-full text-muted transition-[color,background-color] hover:bg-card hover:text-ink"
      >
        <X className="size-3" aria-hidden="true" />
      </button>
    </span>
  );
}
