'use client';
import Link from 'next/link';
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Field } from '@/components/form/field';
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
    <fieldset disabled={!ready} className="flex min-w-0 flex-wrap items-end gap-4"><legend className="lms-label mb-4">Filter own progress</legend>
      {([{ name: 'subjectId', label: 'Subject', options: subjects }, { name: 'levelId', label: 'Level', options: levels }] as const).map(({ name, label, options }) => <Field key={name} id={`progress-${name}`} label={label} className="max-w-full">{control => <NativeSelect {...control} name={name} defaultValue={query[name] ?? ''} disabled={!options.length}><option value="">All {label.toLowerCase()}s</option>{options.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}</NativeSelect>}</Field>)}
      <Field id="progress-from" label="From (UTC)" className="max-w-full">{control => <Input {...control} type="date" name="from" defaultValue={query.from ?? ''} />}</Field>
      <Field id="progress-to" label="To (UTC)" className="max-w-full" announceError error={invalid ? 'Choose an end date on or after the start date. Previous results are shown below until valid filters are applied.' : undefined}>{control => <Input {...control} type="date" name="to" defaultValue={query.to ?? ''} />}</Field>
      <Button type="submit">Apply filters</Button><Link prefetch={false} href={base} className="lms-inline-link py-2">Clear filters</Link>
    </fieldset>
    <p>From and To each include the whole day, in UTC.</p>
  </form><div aria-label={invalid ? 'Previous progress results' : 'Progress results'} className="min-w-0 space-y-6">{children}</div></>;
}
