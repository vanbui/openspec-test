'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { LiveMessage } from '@/features/shell/states';
import type { AdminClass } from '../classes/schema';
import { prepareExport } from './actions';
import { clearPendingExport, exportOutcomeMessage, offerExport, readPendingExport, receiveExport, savePendingExport } from './download';
import { exportColumns, exportOrder, exportRequestSchema, type ExportKind, type ExportRequest } from './schema';

export function ExportForm({ classes, classId = '', initialKind, kinds }: { classes: AdminClass[]; classId?: string; initialKind?: ExportKind; kinds: ExportKind[] }) {
  const id = useId();
  const [kind, setKind] = useState<ExportKind>(initialKind && kinds.includes(initialKind) ? initialKind : kinds[0]!);
  const [format, setFormat] = useState<'CSV' | 'XLSX'>('CSV');
  const [period, setPeriod] = useState('');
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [retry, setRetry] = useState(false);
  const pending = useRef<ExportRequest | undefined>(undefined), controller = useRef<AbortController | undefined>(undefined);
  const mounted = useRef(false), busyRef = useRef(false), cleanup = useRef<(() => void) | undefined>(undefined);
  const selected = classes.find(row => row.documentId === classId);
  useEffect(() => {
    mounted.current = true;
    const prior = readPendingExport();
    if (prior) { pending.current = prior; setKind(prior.kind); setFormat(prior.input.format); setPeriod(prior.input.academicPeriodId ?? ''); setRetry(true); setMessage(exportOutcomeMessage('unknown')); }
    return () => { mounted.current = false; controller.current?.abort(); cleanup.current?.(); };
  }, []);
  async function submit() {
    if (busyRef.current) return;
    const raw = pending.current ?? { kind, input: { requestId: crypto.randomUUID(), classId, format, ...(kind === 'results' ? { academicPeriodId: period } : {}) } };
    const parsed = exportRequestSchema.safeParse(raw);
    if (!parsed.success || (!pending.current && (!selected || !kinds.includes(kind)))) { setMessage('Choose an export kind, class, academic period where required, and file format.'); return; }
    pending.current = parsed.data;
    if (!savePendingExport(parsed.data)) { setRetry(true); setMessage('Keep this page open to retry the same download. Browser recovery storage is unavailable.'); return; }
    busyRef.current = true; setBusy(true); setMessage('Preparing download…'); setRetry(false);
    const abort = new AbortController(); controller.current = abort;
    try {
      const result = await prepareExport(parsed.data);
      if (!mounted.current || abort.signal.aborted) {
        return;
      }
      if (result.status === 'available') {
        const blob = await receiveExport(result, parsed.data, abort.signal);
        if (!mounted.current || abort.signal.aborted) throw new Error('Export download cancelled.');
        cleanup.current?.(); cleanup.current = offerExport(blob, result.metadata.filename);
        clearPendingExport(parsed.data.input.requestId); pending.current = undefined;
        setMessage(exportOutcomeMessage('prepared'));
      } else {
        const uncertain = ['unavailable', 'cancelled', 'rate-limited', 'expired', 'refused'].includes(result.status);
        if (!uncertain) { clearPendingExport(parsed.data.input.requestId); pending.current = undefined; }
        setRetry(result.status === 'unavailable' || result.status === 'cancelled' || result.status === 'rate-limited');
        setMessage(exportOutcomeMessage(result.status));
      }
    } catch {
      if (mounted.current && controller.current === abort && !abort.signal.aborted) { setMessage(exportOutcomeMessage('unknown')); setRetry(true); }
    } finally { if (controller.current === abort) { busyRef.current = false; if (mounted.current) setBusy(false); } }
  }
  const locked = busy || !!pending.current;
  return <section aria-label="Export selection" className="grid min-w-0 gap-4 wrap-anywhere">
    {retry && pending.current && <p>Pending request: {pending.current.kind} · {pending.current.input.format} · class reference {pending.current.input.classId}{pending.current.input.academicPeriodId && ` · academic period reference ${pending.current.input.academicPeriodId}`}. Retry uses the same selection and request.</p>}
    <form method="get" action="/admin/data/export" key={classId} className="grid min-w-0 gap-3">
      <label htmlFor={`${id}-class`}>Class</label>
      <NativeSelect key={classId} id={`${id}-class`} name="classId" defaultValue={classId} autoComplete="off" disabled={locked} required>
        <option value="">Choose a class</option>{classes.map(row => <option key={row.documentId} value={row.documentId}>{row.className} · {row.campus.name} · {row.academicPeriod.name}</option>)}
      </NativeSelect>
      <input type="hidden" name="kind" value={kind} />
      <Button type="submit" variant="outline" disabled={locked}>Apply class</Button>
    </form>
    <form onSubmit={event => { event.preventDefault(); void submit(); }} className="grid min-w-0 gap-4" aria-busy={busy}>
      <fieldset disabled={locked} className="grid gap-2"><legend>Export kind</legend>{kinds.map(value => <label key={value} className="flex min-h-11 items-center gap-2"><input type="radio" name="kind" value={value} checked={kind === value} onChange={() => { setKind(value); setMessage(''); }} />{value === 'roster' ? 'Roster' : value === 'gradebook' ? 'Gradebook' : 'Results'}</label>)}</fieldset>
      {kind === 'results' ? <div className="grid gap-2"><label htmlFor={`${id}-period`}>Academic period</label><NativeSelect id={`${id}-period`} value={period} onChange={event => setPeriod(event.target.value)} disabled={locked || !selected} required><option value="">Choose an academic period</option>{selected && <option value={selected.academicPeriod.documentId}>{selected.academicPeriod.name}</option>}</NativeSelect></div> : selected && <p>Academic period: {selected.academicPeriod.name}</p>}
      <fieldset disabled={locked} className="grid gap-2"><legend>File format</legend>{(['CSV', 'XLSX'] as const).map(value => <label key={value} className="flex min-h-11 items-center gap-2"><input type="radio" name="format" value={value} checked={format === value} onChange={() => setFormat(value)} />{value}</label>)}</fieldset>
      <p>Only released scores and feedback are included. Unreleased results show ‘Not released’ with blank scores and feedback.</p>
      <details><summary className="min-h-11">About this download</summary><p>Columns in order: {exportColumns[kind].join(', ')}</p><p>Row order: {exportOrder[kind]} CSV and XLSX use the same columns and row order. CSV dates are ISO UTC instants; workbook dates are UTC with a UTC header note.</p><p>For an empty selection: There are no records for this selection. The download contains headings only. The browser buffers the complete file before offering the download.</p></details>
      {message && <LiveMessage urgent={!busy && message !== exportOutcomeMessage('prepared')}>{message}</LiveMessage>}
      <div className="flex flex-wrap gap-3">
        {retry ? <Button type="button" disabled={busy} onClick={() => void submit()}>Retry download</Button> : <Button type="submit" disabled={locked || !selected}>{busy ? 'Preparing download…' : `Download ${format}`}</Button>}
        {busy && <Button type="button" variant="outline" onClick={() => { controller.current?.abort(); busyRef.current = false; setBusy(false); setMessage(exportOutcomeMessage('unknown')); setRetry(true); }}>Cancel download</Button>}
      </div>
      {pending.current && !busy && !retry && <p>Review this request in Audit or sign in again before returning to retry. Leaving this page does not cancel a request already accepted.</p>}
    </form>
  </section>;
}
