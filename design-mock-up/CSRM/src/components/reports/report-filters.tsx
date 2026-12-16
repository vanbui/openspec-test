'use client';

import * as React from 'react';
import { Segmented, Select } from '@/components/ui/field';
import { Button } from '@/components/ui/button';
import type { Opt } from '@/lib/reports';

/*
  A report's filters: a quiet row of labelled selects (and a period switch
  where the report runs over months). Values live in the URL so a filtered
  report can be shared, and its records link carries the same filters.
  On paper the controls drop away and one line says what was applied.
*/
export function ReportFilters({
  filters,
  values,
  onChange,
  onClear,
  months,
  onMonths,
}: {
  filters: { key: string; label: string; options: Opt[] }[];
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  onClear: () => void;
  months?: number;
  onMonths?: (n: number) => void;
}) {
  const applied = filters.filter((f) => values[f.key]);
  if (!filters.length && !onMonths) return null;
  return (
    <>
      <div className="no-print mb-8 flex flex-wrap items-end gap-x-3 gap-y-3 border-b border-line pb-6" role="group" aria-label="Report filters">
        {filters.map((f) => {
          const id = `rf-${f.key}`;
          return (
            <div key={f.key} className="flex w-[calc(50%-0.375rem)] min-w-0 flex-col gap-1.5 sm:w-48">
              <label htmlFor={id} className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
                {f.label}
              </label>
              <Select
                id={id}
                size="sm"
                value={values[f.key] || 'all'}
                onValueChange={(v) => onChange(f.key, v === 'all' ? '' : v)}
                options={[{ value: 'all', label: 'Any' }, ...f.options]}
              />
            </div>
          );
        })}
        {onMonths ? (
          <div className="flex flex-col gap-1.5">
            <span className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted" aria-hidden="true">
              Period
            </span>
            <Segmented
              ariaLabel="Period"
              size="sm"
              value={String(months ?? 12)}
              onValueChange={(v) => onMonths(Number(v))}
              options={[
                { value: '6', label: '6 months' },
                { value: '12', label: '12 months' },
              ]}
            />
          </div>
        ) : null}
        {applied.length ? (
          <Button variant="quiet" size="sm" onClick={onClear} className="sm:mb-0">
            Clear filters
          </Button>
        ) : null}
      </div>
      <p className="mb-6 hidden text-xs text-ink-2 print:block">
        {applied.length
          ? `Filters: ${applied.map((f) => `${f.label} ${f.options.find((o) => o.value === values[f.key])?.label ?? values[f.key]}`).join(' · ')}`
          : 'No filters applied.'}
        {onMonths ? ` Period: last ${months ?? 12} months.` : ''}
      </p>
    </>
  );
}
