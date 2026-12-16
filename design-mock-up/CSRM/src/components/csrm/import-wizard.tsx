'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  ClipboardPaste,
  FileSpreadsheet,
  Minus,
  PenLine,
  Plus,
  Upload,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/button';
import { StatusBadge, Tag, type Tone } from '@/components/ui/badge';
import { Select, Textarea } from '@/components/ui/field';
import { Card, Section } from '@/components/csrm/page';
import { useToast } from '@/components/ui/toast';
import { fileSize } from '@/lib/domain';

/*
  CSV import, one pattern for every collection and for risks:
  01 Upload · 02 Map columns · 03 Check · 04 Done.
  Nothing is written until the person presses Import on the Check step.
  The wizard is generic: the page supplies the target fields, a check
  function that classifies each row, and a commit function.
*/

export type ImportField = {
  key: string;
  label: string;
  required?: boolean;
  aliases?: string[];
  format?: string;
};

export type ImportRowState = 'create' | 'update' | 'unchanged' | 'rejected';

export type CheckedRow = {
  /** Row number in the file (the header is row 1) */
  row: number;
  /** What identifies the row to a person: a name, number or title */
  key: string;
  state: ImportRowState;
  errors: string[];
  warnings: string[];
  details: string[];
};

const MAX_BYTES = 1024 * 1024;
const MAX_ROWS = 1000;

/* ---------- CSV parsing (RFC 4180: quotes, doubled quotes, CRLF) ---------- */

export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

const token = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

function autoMap(fields: ImportField[], headers: string[]) {
  const map: Record<string, number> = {};
  const used = new Set<number>();
  for (const f of fields) {
    const names = [f.key, f.label, ...(f.aliases ?? [])].map(token);
    const i = headers.findIndex((h, idx) => !used.has(idx) && names.includes(token(h)));
    if (i >= 0) {
      map[f.key] = i;
      used.add(i);
    }
  }
  return map;
}

/* ---------- Step indicator ---------- */

const steps = ['Upload', 'Map columns', 'Check', 'Done'] as const;

function Steps({ step }: { step: number }) {
  return (
    <ol className="grid grid-cols-4 gap-1.5" aria-label="Import steps">
      {steps.map((s, i) => {
        const done = i < step || (i === 3 && step === 3);
        const current = i === step && step < 3;
        return (
          <li key={s} className="min-w-0" aria-current={i === step ? 'step' : undefined}>
            <span
              aria-hidden="true"
              className={cn(
                'block h-1 rounded-full transition-colors duration-[250ms]',
                done ? 'bg-accent' : current ? 'bg-accent/40' : 'bg-line',
              )}
            />
            <span className="mt-2 flex min-w-0 items-center gap-1.5">
              {done ? (
                <Check className="size-3 shrink-0 text-accent" aria-hidden="true" />
              ) : (
                <span className={cn('font-mono text-[0.6875rem]', current ? 'text-accent' : 'text-muted')} aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>
              )}
              <span className={cn('truncate text-xs', current ? 'font-medium text-ink' : done ? 'text-ink-2' : 'text-muted')}>{s}</span>
              <span className="sr-only">{done ? ', done' : current ? ', current step' : ', to come'}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/* ---------- Row state badge ---------- */

export const rowState: Record<ImportRowState, { label: string; tone: Tone; icon: LucideIcon; tile: string }> = {
  create: { label: 'Create', tone: 'success', icon: Plus, tile: 'To create' },
  update: { label: 'Update', tone: 'info', icon: PenLine, tile: 'To update' },
  unchanged: { label: 'No change', tone: 'neutral', icon: Minus, tile: 'No change' },
  rejected: { label: 'Not imported', tone: 'danger', icon: XCircle, tile: 'Not imported' },
};

function RowBadge({ state }: { state: ImportRowState }) {
  const s = rowState[state];
  return (
    <StatusBadge tone={s.tone} icon={s.icon}>
      {s.label}
    </StatusBadge>
  );
}

function RowDetails({ r }: { r: CheckedRow }) {
  return (
    <div className="flex flex-col gap-1">
      {r.errors.map((e) => (
        <p key={e} className="flex items-start gap-1.5 text-[0.8125rem] text-danger-fg">
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          {e}
        </p>
      ))}
      {r.state !== 'rejected'
        ? r.details.map((d) => (
            <p key={d} className="text-[0.8125rem] text-ink-2 [overflow-wrap:anywhere]">
              {d}
            </p>
          ))
        : null}
      {r.warnings.map((w) => (
        <p key={w} className="flex items-start gap-1.5 text-[0.8125rem] text-warning-fg">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          {w}
        </p>
      ))}
    </div>
  );
}

/* ---------- The wizard ---------- */

type Parsed = { fileName: string; size: number; headers: string[]; rows: string[][] };

export function ImportWizard<R extends CheckedRow>({
  noun,
  nounPlural,
  keyLabel,
  fields,
  sample,
  rules,
  check,
  commit,
  done,
  blocked,
}: {
  noun: string;
  nounPlural: string;
  /** Column header for the row's key in the check table, e.g. "Name" */
  keyLabel: string;
  fields: ImportField[];
  sample: { fileName: string; csv: string };
  /** Extra lines for "How values are read" */
  rules?: string[];
  check: (rows: { row: number; values: Record<string, string> }[]) => R[];
  commit: (rows: R[]) => { created: number; updated: number };
  done: { href: string; label: string };
  /** When set, the wizard explains why importing isn't possible */
  blocked?: React.ReactNode;
}) {
  const toast = useToast();
  const [step, setStep] = React.useState(0);
  const [parsed, setParsed] = React.useState<Parsed | null>(null);
  const [fileError, setFileError] = React.useState<string | null>(null);
  const [map, setMap] = React.useState<Record<string, number>>({});
  const [mapErrors, setMapErrors] = React.useState<Record<string, string>>({});
  const [checked, setChecked] = React.useState<R[]>([]);
  const [filter, setFilter] = React.useState<ImportRowState | 'all'>('all');
  const [result, setResult] = React.useState<{ created: number; updated: number; skipped: number; rejected: R[] } | null>(null);
  const [paste, setPaste] = React.useState(false);
  const [pasted, setPasted] = React.useState('');
  const [drag, setDrag] = React.useState(false);
  const fileInput = React.useRef<HTMLInputElement>(null);
  const heading = React.useRef<HTMLSpanElement>(null);
  const firstRender = React.useRef(true);

  React.useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    heading.current?.focus();
  }, [step]);

  const take = (text: string, fileName: string, size: number) => {
    const rows = parseCsv(text);
    if (rows.length < 2) {
      setFileError(rows.length ? 'The file has a header row but no data rows.' : 'The file is empty.');
      return;
    }
    if (rows.length - 1 > MAX_ROWS) {
      setFileError(`The file has ${(rows.length - 1).toLocaleString('en-AU')} rows. Split it into files of ${MAX_ROWS.toLocaleString('en-AU')} rows or fewer.`);
      return;
    }
    const headers = rows[0].map((h) => h.trim());
    setFileError(null);
    setParsed({ fileName, size, headers, rows: rows.slice(1) });
    setMap(autoMap(fields, headers));
    setMapErrors({});
    setStep(1);
  };

  const readFile = async (f: File | undefined) => {
    if (!f) return;
    if (!/\.csv$/i.test(f.name) && f.type !== 'text/csv') {
      setFileError(`“${f.name}” isn’t a CSV file. Save it as CSV (UTF-8) and try again.`);
      return;
    }
    if (f.size > MAX_BYTES) {
      setFileError(`“${f.name}” is ${fileSize(f.size)}; the limit is 1 MB.`);
      return;
    }
    take(await f.text(), f.name, f.size);
  };

  const toCheck = () => {
    const e: Record<string, string> = {};
    for (const f of fields) if (f.required && map[f.key] === undefined) e[f.key] = `Choose the column that holds ${f.label.toLowerCase()}.`;
    const seen = new Map<number, string>();
    for (const f of fields) {
      const i = map[f.key];
      if (i === undefined) continue;
      if (seen.has(i)) e[f.key] = `“${parsed!.headers[i]}” is already used for ${seen.get(i)}.`;
      else seen.set(i, f.label.toLowerCase());
    }
    setMapErrors(e);
    const first = fields.find((f) => e[f.key]);
    if (first) {
      document.getElementById(`map-${first.key}`)?.focus();
      return;
    }
    const rows = parsed!.rows.map((cells, i) => {
      const values: Record<string, string> = {};
      for (const f of fields) values[f.key] = map[f.key] !== undefined ? (cells[map[f.key]] ?? '') : '';
      return { row: i + 2, values };
    });
    setChecked(check(rows));
    setFilter('all');
    setStep(2);
  };

  const writable = checked.filter((r) => r.state === 'create' || r.state === 'update');
  const counts = {
    create: checked.filter((r) => r.state === 'create').length,
    update: checked.filter((r) => r.state === 'update').length,
    unchanged: checked.filter((r) => r.state === 'unchanged').length,
    rejected: checked.filter((r) => r.state === 'rejected').length,
  };

  const doImport = () => {
    const res = commit(writable);
    setResult({ ...res, skipped: counts.unchanged, rejected: checked.filter((r) => r.state === 'rejected') });
    toast({
      tone: 'success',
      title: `${(res.created + res.updated).toLocaleString('en-AU')} ${res.created + res.updated === 1 ? noun : nounPlural} imported`,
      body: [res.created ? `${res.created} created` : '', res.updated ? `${res.updated} updated` : ''].filter(Boolean).join(', '),
    });
    setStep(3);
  };

  const reset = () => {
    setParsed(null);
    setChecked([]);
    setResult(null);
    setPasted('');
    setPaste(false);
    setStep(0);
  };

  const ignored = parsed ? parsed.headers.filter((_, i) => !Object.values(map).includes(i) && parsed.headers[i]) : [];
  const shown = filter === 'all' ? checked : checked.filter((r) => r.state === filter);

  if (blocked) return <>{blocked}</>;

  return (
    <div className="flex flex-col gap-8">
      <Steps step={step} />

      {step === 0 ? (
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12">
          <Section index="01" title={<span ref={heading} tabIndex={-1} className="outline-none">Upload a file</span>}>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                void readFile(e.dataTransfer.files?.[0]);
              }}
              className={cn(
                'flex flex-col items-center gap-3 rounded-2xl border border-dashed px-5 py-10 text-center transition-colors duration-150',
                drag ? 'border-accent bg-accent-soft' : 'border-field bg-card',
              )}
            >
              <span className="grid size-10 place-items-center rounded-full border border-line bg-paper text-muted">
                <Upload className="size-4" aria-hidden="true" />
              </span>
              <p className="text-sm text-ink-2">Drop a CSV file here, or</p>
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="primary" onClick={() => fileInput.current?.click()}>
                  <FileSpreadsheet aria-hidden="true" />
                  Choose file
                </Button>
                <Button onClick={() => take(sample.csv, sample.fileName, new Blob([sample.csv]).size)}>Use sample</Button>
              </div>
              <p className="text-xs text-muted">CSV (UTF-8), up to 1 MB and {MAX_ROWS.toLocaleString('en-AU')} rows. Nothing is saved until you import.</p>
              <input
                ref={fileInput}
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(e) => {
                  void readFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>
            {fileError ? (
              <p role="alert" className="mt-3 flex items-start gap-1.5 text-sm font-medium text-danger-fg">
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {fileError}
              </p>
            ) : null}

            <div className="mt-5">
              <button
                type="button"
                aria-expanded={paste}
                aria-controls="paste-csv"
                onClick={() => setPaste((p) => !p)}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 underline decoration-line-strong underline-offset-4 transition-colors hover:text-accent hover:decoration-accent"
              >
                <ClipboardPaste className="size-4" aria-hidden="true" />
                {paste ? 'Hide pasted text' : 'Paste CSV text instead'}
              </button>
              {paste ? (
                <div id="paste-csv" className="mt-3 flex flex-col gap-2">
                  <label htmlFor="paste-csv-text" className="text-sm font-medium text-ink">
                    CSV text
                  </label>
                  <Textarea
                    id="paste-csv-text"
                    rows={7}
                    value={pasted}
                    onChange={(e) => setPasted(e.target.value)}
                    placeholder={sample.csv.split('\n').slice(0, 2).join('\n')}
                    className="font-mono text-xs"
                    spellCheck={false}
                  />
                  <div>
                    <Button
                      onClick={() => {
                        if (!pasted.trim()) {
                          setFileError('Paste the CSV text first, including the header row.');
                          return;
                        }
                        take(pasted, 'Pasted text', new Blob([pasted]).size);
                      }}
                    >
                      Continue
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          </Section>

          <aside aria-labelledby="import-columns" className="flex flex-col gap-6">
            <div>
              <h2 id="import-columns" className="mb-2 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
                Columns
              </h2>
              <Card as="div" className="overflow-hidden">
                <ul>
                  {fields.map((f) => (
                    <li key={f.key} className="border-b border-line px-4 py-2.5 last:border-0">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink">
                        {f.label}
                        {f.required ? <Tag>Required</Tag> : null}
                      </p>
                      {f.format ? <p className="mt-0.5 text-xs text-muted">{f.format}</p> : null}
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
            <div>
              <h2 className="mb-2 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">How values are read</h2>
              <ul className="flex list-disc flex-col gap-1.5 pl-4 text-[0.8125rem] text-ink-2 marker:text-faint">
                <li>Headers match whatever their capitals and spacing. You can change the match on the next step.</li>
                <li>Yes/No columns accept Yes, No, Y, N, True or False.</li>
                <li>A blank cell leaves a stored value as it is. Type #CLEAR to empty an optional value.</li>
                {rules?.map((r) => <li key={r}>{r}</li>)}
              </ul>
            </div>
          </aside>
        </div>
      ) : null}

      {step === 1 && parsed ? (
        <Section
          index="02"
          title={<span ref={heading} tabIndex={-1} className="outline-none">Map columns</span>}
          description={`${parsed.fileName} · ${parsed.rows.length.toLocaleString('en-AU')} row${parsed.rows.length === 1 ? '' : 's'}. Check each ${noun} field reads from the right column.`}
        >
          <Card className="overflow-hidden">
            <ul>
              {fields.map((f) => {
                const i = map[f.key];
                const example = i !== undefined ? parsed.rows.find((r) => (r[i] ?? '').trim())?.[i] : undefined;
                const err = mapErrors[f.key];
                return (
                  <li key={f.key} className="grid gap-2 border-b border-line px-4 py-3.5 last:border-0 sm:grid-cols-[12rem_minmax(0,16rem)_minmax(0,1fr)] sm:items-center sm:gap-5 sm:px-5">
                    <label htmlFor={`map-${f.key}`} className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                      {f.label}
                      {f.required ? <Tag>Required</Tag> : null}
                    </label>
                    <div className={err ? 'nudge' : undefined} key={err ? 'e' : 'ok'}>
                      <Select
                        id={`map-${f.key}`}
                        value={i === undefined ? '__none' : String(i)}
                        onValueChange={(v) =>
                          setMap((m) => {
                            const n = { ...m };
                            if (v === '__none') delete n[f.key];
                            else n[f.key] = Number(v);
                            return n;
                          })
                        }
                        aria-invalid={err ? true : undefined}
                        aria-describedby={err ? `map-${f.key}-e` : `map-${f.key}-x`}
                        options={[
                          { value: '__none', label: f.required ? 'Choose a column' : 'Don’t import' },
                          ...parsed.headers.map((h, idx) => ({ value: String(idx), label: h || `Column ${idx + 1}` })),
                        ]}
                      />
                    </div>
                    <div className="min-w-0">
                      {err ? (
                        <p id={`map-${f.key}-e`} className="flex items-start gap-1.5 text-xs font-medium text-danger-fg">
                          <AlertCircle className="mt-px size-3.5 shrink-0" aria-hidden="true" />
                          {err}
                        </p>
                      ) : (
                        <p id={`map-${f.key}-x`} className="truncate text-xs text-muted">
                          {i === undefined ? 'Not imported' : example ? <>e.g. <span className="text-ink-2">{example}</span></> : 'Empty in every row'}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
          {ignored.length ? (
            <p className="mt-3 flex items-start gap-1.5 text-[0.8125rem] text-ink-2">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning-fg" aria-hidden="true" />
              Ignored column{ignored.length === 1 ? '' : 's'}: {ignored.map((h) => `“${h}”`).join(', ')}. Their values won’t be imported.
            </p>
          ) : null}
          <div className="mt-6 flex flex-wrap justify-between gap-2">
            <Button variant="ghost" onClick={() => setStep(0)}>
              <ArrowLeft aria-hidden="true" />
              Back
            </Button>
            <Button variant="primary" onClick={toCheck}>
              Check rows
            </Button>
          </div>
        </Section>
      ) : null}

      {step === 2 ? (
        <Section
          index="03"
          title={<span ref={heading} tabIndex={-1} className="outline-none">Check rows</span>}
          description="Every row is checked against what’s stored. Rows marked Not imported are left out; fix them in your file and import it again."
        >
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4" role="group" aria-label="Show rows by result">
            {(['create', 'update', 'unchanged', 'rejected'] as const).map((s) => {
              const Icon = rowState[s].icon;
              const active = filter === s;
              return (
                <button
                  key={s}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(active ? 'all' : s)}
                  className={cn(
                    'flex flex-col items-start rounded-2xl border bg-card px-4 py-3 text-left transition-[border-color,background-color,scale] duration-150 active:scale-[0.98]',
                    active ? 'border-accent bg-accent-soft' : 'border-line hover:border-line-strong',
                  )}
                >
                  <span className="flex items-center gap-1.5 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
                    <Icon className="size-3" aria-hidden="true" />
                    {rowState[s].tile}
                  </span>
                  <span className="tabular mt-1 font-serif text-2xl font-medium text-ink">{counts[s]}</span>
                </button>
              );
            })}
          </div>

          <p className="mb-3 mt-5 text-xs text-muted" aria-live="polite">
            {filter === 'all' ? `All ${checked.length} rows` : `${shown.length} of ${checked.length} rows · ${rowState[filter].tile}`}
            {filter !== 'all' ? (
              <>
                {' · '}
                <button type="button" onClick={() => setFilter('all')} className="font-medium text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-accent">
                  Show all
                </button>
              </>
            ) : null}
          </p>

          {/* Desktop */}
          <div className="hidden overflow-hidden rounded-2xl border border-line bg-card md:block">
            <table className="w-full border-collapse text-[0.8125rem]">
              <caption className="sr-only">Import check, one line per file row</caption>
              <thead>
                <tr className="border-b border-line">
                  {['Row', 'Result', keyLabel, 'Details'].map((h) => (
                    <th key={h} scope="col" className="h-10 px-4 text-left font-mono text-[0.6875rem] font-normal uppercase tracking-[0.08em] text-muted">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.row} className="border-b border-line align-top last:border-0">
                    <td className="tabular w-16 px-4 py-3 font-mono text-xs text-muted">{r.row}</td>
                    <td className="w-36 px-4 py-3">
                      <RowBadge state={r.state} />
                    </td>
                    <td className="w-[28%] px-4 py-3 text-ink [overflow-wrap:anywhere]">{r.key || <span className="text-muted">Not given</span>}</td>
                    <td className="px-4 py-3">
                      <RowDetails r={r} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phone */}
          <ul className="flex flex-col gap-2 md:hidden" aria-label="Import check, one card per file row">
            {shown.map((r) => (
              <li key={r.row} className="rounded-2xl border border-line bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 text-sm font-medium text-ink [overflow-wrap:anywhere]">{r.key || 'No name given'}</p>
                  <RowBadge state={r.state} />
                </div>
                <p className="mb-2 mt-0.5 font-mono text-[0.6875rem] text-muted">Row {r.row}</p>
                <RowDetails r={r} />
              </li>
            ))}
          </ul>

          <div className="mt-6 flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
            <Button variant="ghost" onClick={() => setStep(1)} className="self-start">
              <ArrowLeft aria-hidden="true" />
              Back
            </Button>
            <div className="flex flex-col gap-2 sm:items-end">
              {writable.length ? (
                <p className="text-[0.8125rem] text-ink-2">
                  Creates {counts.create} and updates {counts.update} {counts.create + counts.update === 1 ? noun : nounPlural}.
                </p>
              ) : (
                <p className="text-[0.8125rem] text-ink-2">Nothing to import. Fix the rows in your file and upload it again.</p>
              )}
              <Button variant="primary" size="lg" disabled={!writable.length} onClick={doImport}>
                Import {writable.length} row{writable.length === 1 ? '' : 's'}
              </Button>
            </div>
          </div>
        </Section>
      ) : null}

      {step === 3 && result ? (
        <Section index="04" title={<span ref={heading} tabIndex={-1} className="outline-none">Import complete</span>}>
          <Card className="p-5 sm:p-6">
            <p className="font-serif text-xl font-medium tracking-tight text-ink">
              {(result.created + result.updated).toLocaleString('en-AU')} {result.created + result.updated === 1 ? noun : nounPlural} imported from {parsed?.fileName}.
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
              {[
                ['Created', result.created],
                ['Updated', result.updated],
                ['No change', result.skipped],
                ['Not imported', result.rejected.length],
              ].map(([l, n]) => (
                <div key={l as string}>
                  <dt className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">{l}</dt>
                  <dd className="tabular mt-0.5 font-serif text-2xl font-medium text-ink">{n}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-6 flex flex-wrap gap-2">
              <Button variant="primary" asChild>
                <Link href={done.href}>{done.label}</Link>
              </Button>
              <Button onClick={reset}>Import another</Button>
            </div>
          </Card>
          {result.rejected.length ? (
            <div className="mt-6">
              <h3 className="mb-2 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">To fix and import again</h3>
              <ul className="overflow-hidden rounded-2xl border border-line bg-card">
                {result.rejected.map((r) => (
                  <li key={r.row} className="flex flex-col gap-1 border-b border-line px-4 py-3 last:border-0 sm:flex-row sm:gap-4">
                    <span className="tabular w-20 shrink-0 font-mono text-xs text-muted">Row {r.row}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-ink">{r.key || 'No name given'}</p>
                      <RowDetails r={{ ...r, warnings: [] }} />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Section>
      ) : null}
    </div>
  );
}
