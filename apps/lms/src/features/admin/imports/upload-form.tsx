'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LiveMessage } from '@/features/shell/states';
import { readPendingCommit } from './recovery';
import { uploadImport } from './actions';
import { fileError, importHref, importKindSchema } from './schema';
import { importEffects, importLabels, type ImportKind } from './templates';
import type { UploadResult } from './service';
export function UploadForm() {
  const router = useRouter(), fileControl = useRef<HTMLInputElement>(null), last = useRef<FormData | null>(null), sending = useRef(false), notice = useRef<HTMLParagraphElement>(null);
  const [kind, setKind] = useState<ImportKind>(), [file, setFile] = useState<File>(), [busy, setBusy] = useState(false), [result, setResult] = useState<UploadResult>(), [error, setError] = useState('');
  const [retryReady, setRetryReady] = useState(true);
  useEffect(() => {
    const at = result?.status === 'rate-limited' ? result.retryAt : undefined;
    setRetryReady(at === undefined || Date.now() >= at);
    if (at === undefined) return;
    const timer = window.setInterval(() => { if (Date.now() >= at) { setRetryReady(true); window.clearInterval(timer); } }, 250);
    return () => window.clearInterval(timer);
  }, [result]);
  const frozen = result?.status === 'uncertain' || result?.status === 'rate-limited';
  const terminal = result?.status === 'refused' || result?.status === 'expired' || result?.status === 'not-found' || result?.status === 'conflict' || result?.status === 'created';
  async function submit() {
    if (sending.current || terminal) return;
    if (!last.current) {
      if (readPendingCommit()) { setError('Resolve the pending import commit before uploading another CSV.'); notice.current?.focus(); return; }
      const invalid = !importKindSchema.safeParse(kind).success ? 'Choose an import kind and a CSV file to review.' : fileError(file);
      if (invalid) { setError(invalid); notice.current?.focus(); return; }
      const form = new FormData(); form.set('kind', kind!); form.set('file', file!); form.set('requestId', crypto.randomUUID()); last.current = form;
    }
    sending.current = true; setBusy(true); setError('');
    let outcome: UploadResult;
    try { outcome = await uploadImport(last.current); } catch { outcome = { status: 'uncertain' }; }
    setResult(outcome); sending.current = false; setBusy(false);
    if (outcome.status === 'created') { router.push(importHref(outcome.previewId)); return; }
    if (outcome.status === 'invalid') { setError(outcome.message); last.current = null; }
    notice.current?.focus();
  }
  const message = error || (result?.status === 'uncertain' ? "We couldn't confirm the preview outcome. Retry with the same file and request." : result?.status === 'rate-limited' ? 'Please wait a moment, then retry the same upload.' : result?.status === 'conflict' ? 'This request identity was already used. Return to Data and choose the CSV again.' : result?.status === 'expired' ? 'Your session has ended. Sign in again before uploading.' : terminal ? 'Access unavailable. Return to Data to review your options.' : '');
  return <form className="grid min-w-0 gap-4" aria-busy={busy} onSubmit={event => { event.preventDefault(); void submit(); }}>
    <p>Choose an import kind and a CSV file to review.</p>
    <fieldset disabled={busy || frozen || terminal} className="grid gap-2"><legend>Import kind (required)</legend>
      {(Object.keys(importLabels) as ImportKind[]).map(value => <label key={value} className="flex min-h-11 items-center gap-2"><input type="radio" name="kind" value={value} checked={kind === value} onChange={() => { setKind(value); setError(''); }} />{importLabels[value]}</label>)}
    </fieldset>
    {kind && <p>{importEffects[kind]}</p>}
    <label className="grid gap-2" htmlFor="import-csv">CSV file<Input ref={fileControl} id="import-csv" type="file" accept=".csv,text/csv" disabled={busy || frozen || terminal} aria-describedby="import-file-hint" onChange={event => { setFile(event.target.files?.[0]); setError(''); }} /></label>
    <p id="import-file-hint">Choose a UTF-8 CSV file, up to 2 MiB and 500 data rows.</p>
    {file && <div className="grid min-w-0 gap-2"><p className="wrap-anywhere">{file.name} · {file.size} bytes</p><Button variant="outline" disabled={busy || frozen || terminal} onClick={() => { setFile(undefined); if (fileControl.current) fileControl.current.value = ''; }}>Remove selected file</Button></div>}
    <p>Preview stores a temporary review and an audit entry. It does not create applications, accounts or classes.</p>
    <LiveMessage ref={notice} tabIndex={-1} urgent={Boolean(message)}>{busy ? 'Checking CSV…' : message}</LiveMessage>
    <Button type="submit" disabled={busy || terminal || !retryReady}>{busy ? 'Checking CSV…' : frozen ? 'Retry this upload' : 'Preview import'}</Button>
  </form>;
}
