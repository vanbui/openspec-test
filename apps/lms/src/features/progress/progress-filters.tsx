'use client';
import Link from 'next/link';
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { progressQuerySchema, type ProgressQuery } from './progress-schema';
import type { FilterOption } from './progress-model';
const subscribe = () => () => {};
export function ProgressFilters({ query, subjects, levels, base, children }: { query: ProgressQuery; subjects: FilterOption[]; levels: FilterOption[]; base: string; children: ReactNode }) {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const [invalid, setInvalid] = useState(false);
  return <><form method="get" action={base} className="space-y-4" onSubmit={event => {
    const value = Object.fromEntries(new FormData(event.currentTarget).entries());
    if (!progressQuerySchema.safeParse(value).success) { event.preventDefault(); setInvalid(true); }
  }}>
    <fieldset disabled={!ready} className="flex min-w-0 flex-wrap items-end gap-4"><legend className="mb-4 font-semibold">Filter own progress</legend>
      {([{ name: 'subjectId', label: 'Subject', options: subjects }, { name: 'levelId', label: 'Level', options: levels }] as const).map(({ name, label, options }) => <div key={name} className="min-w-0 max-w-full space-y-2"><label htmlFor={`progress-${name}`} className="block">{label}</label><select id={`progress-${name}`} name={name} defaultValue={query[name] ?? ''} disabled={!options.length} className="block w-full rounded-md border border-input bg-background p-2"><option value="">All {label.toLowerCase()}s</option>{options.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}</select></div>)}
      <div className="min-w-0 max-w-full space-y-2"><label htmlFor="progress-from" className="block">From (UTC)</label><input id="progress-from" type="date" name="from" defaultValue={query.from ?? ''} className="block w-full rounded-md border border-input bg-background p-2" /></div>
      <div className="min-w-0 max-w-full space-y-2"><label htmlFor="progress-to" className="block">To (UTC)</label><input id="progress-to" type="date" name="to" defaultValue={query.to ?? ''} aria-invalid={invalid} aria-describedby={invalid ? 'date-error' : undefined} className="block w-full rounded-md border border-input bg-background p-2" /></div>
      <Button type="submit">Apply filters</Button><Link prefetch={false} href={base} className="lms-inline-link py-2">Clear filters</Link>
    </fieldset>
    <p>Dates include the whole UTC day: from 00:00:00.000 through 23:59:59.999, inclusive.</p>
    <p>Subject and level choices come from the first 25 authorized question sets, where names are available. They are not a complete catalogue. Selectors without metadata are unavailable.</p>
    {invalid && <p role="alert" id="date-error">Choose an end date on or after the start date. Previous results are shown below until valid filters are applied.</p>}
  </form><div aria-label={invalid ? 'Previous progress results' : 'Progress results'} className="min-w-0 space-y-6">{children}</div></>;
}
