'use client';

import * as React from 'react';
import { Search } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Checkbox, Field, Input, Select, Switch, Textarea } from '@/components/ui/field';
import type { CollectionConfig, FieldSpec, FormValue, FormValues } from '@/lib/admin';
import type { DB } from '@/lib/types';

/*
  One form for every reference-data collection, built from the collection's
  field list. Validation runs on submit; the page focuses the first error.
*/

export const fieldId = (key: string) => `rf-${key}`;

export function focusFirstError(cfg: CollectionConfig, errors: Record<string, string>) {
  const first = cfg.fields.find((f) => errors[f.key]);
  if (!first) return;
  const el = document.getElementById(fieldId(first.key));
  el?.focus();
  el?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

export function RecordForm({
  cfg,
  db,
  values,
  errors,
  onChange,
}: {
  cfg: CollectionConfig;
  db: DB;
  values: FormValues;
  errors: Record<string, string>;
  onChange: (key: string, v: FormValue) => void;
}) {
  const booleans = cfg.fields.filter((f) => f.kind === 'boolean');
  const rest = cfg.fields.filter((f) => f.kind !== 'boolean');
  return (
    <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
      {rest.map((f) => (
        <FieldFor key={f.key} f={f} db={db} value={values[f.key]} error={errors[f.key]} onChange={(v) => onChange(f.key, v)} />
      ))}
      {booleans.length ? (
        <fieldset className="flex flex-col gap-3 sm:col-span-2">
          <legend className="mb-2 text-sm font-medium text-ink">Flags</legend>
          {booleans.map((f) => (
            <Switch key={f.key} id={fieldId(f.key)} checked={!!values[f.key]} onCheckedChange={(v) => onChange(f.key, v)} label={f.label} />
          ))}
        </fieldset>
      ) : null}
    </div>
  );
}

function FieldFor({
  f,
  db,
  value,
  error,
  onChange,
}: {
  f: FieldSpec;
  db: DB;
  value: FormValue;
  error?: string;
  onChange: (v: FormValue) => void;
}) {
  const wide = f.wide || f.kind === 'longtext' || f.kind === 'controls';
  if (f.kind === 'controls') {
    return (
      <div className="sm:col-span-2">
        <ControlsPicker db={db} label={f.label} hint={f.hint} value={Array.isArray(value) ? value : []} onChange={onChange} />
      </div>
    );
  }
  const str = typeof value === 'string' ? value : '';
  return (
    <Field
      id={fieldId(f.key)}
      label={f.label}
      hint={f.hint}
      error={error}
      optional={!f.required}
      className={cn(wide && 'sm:col-span-2')}
    >
      {(p) => {
        if (f.kind === 'longtext') return <Textarea {...p} rows={4} value={str} onChange={(e) => onChange(e.target.value)} />;
        if (f.kind === 'select')
          return <Select {...p} value={str} onValueChange={(v) => onChange(v)} options={f.options ?? []} placeholder="Choose…" />;
        if (f.kind === 'person')
          return (
            <Select
              {...p}
              value={str || '__none'}
              onValueChange={(v) => onChange(v === '__none' ? '' : v)}
              options={[
                { value: '__none', label: 'Not set' },
                ...db.people.filter((x) => x.role === 'requestor').map((x) => ({ value: x.id, label: `${x.name} · ${x.businessUnit}` })),
              ]}
            />
          );
        return <Input {...p} value={str} onChange={(e) => onChange(e.target.value)} autoComplete="off" />;
      }}
    </Field>
  );
}

/* Checklist of controls with a filter box; selected ones listed first */
function ControlsPicker({
  db,
  label,
  hint,
  value,
  onChange,
}: {
  db: DB;
  label: string;
  hint?: string;
  value: string[];
  onChange: (v: string[]) => void;
}) {
  const [q, setQ] = React.useState('');
  const id = fieldId('applicableControlIds');
  const list = db.controls
    .filter((c) => !q.trim() || `${c.number} ${c.name} ${c.framework}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => Number(value.includes(b.id)) - Number(value.includes(a.id)) || a.number.localeCompare(b.number));
  return (
    <fieldset className="flex min-w-0 flex-col gap-2" aria-describedby={hint ? `${id}-h` : undefined}>
      <legend className="mb-1.5 text-sm font-medium text-ink">
        {label}
        <span className="ml-1.5 font-normal text-muted">Optional</span>
      </legend>
      {hint ? (
        <p id={`${id}-h`} className="-mt-1.5 text-xs text-muted">
          {hint}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative w-full sm:max-w-xs">
          <label htmlFor={id} className="sr-only">
            Filter controls
          </label>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <Input id={id} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter controls" className="rounded-full pl-9" />
        </div>
        <p className="tabular text-xs text-muted" aria-live="polite">
          {value.length} selected
        </p>
      </div>
      <div className="scroll-quiet max-h-72 overflow-y-auto rounded-2xl border border-line bg-card">
        {list.length ? (
          <ul>
            {list.map((c) => (
              <li key={c.id} className="border-b border-line px-4 py-2.5 last:border-0">
                <Checkbox
                  checked={value.includes(c.id)}
                  onCheckedChange={(on) => onChange(on ? [...value, c.id] : value.filter((x) => x !== c.id))}
                  label={
                    <>
                      <span className="mr-2 font-mono text-xs text-muted">{c.number}</span>
                      {c.name}
                    </>
                  }
                  description={`${c.framework} · ${c.controlReference}`}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-6 text-center text-sm text-muted">No controls match “{q}”.</p>
        )}
      </div>
    </fieldset>
  );
}
