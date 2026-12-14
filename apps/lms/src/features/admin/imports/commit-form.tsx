'use client';
import Link from 'next/link';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogDescription, AlertDialogCancel } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { LiveMessage } from '@/features/shell/states';
import { commitImport } from './actions';
import { clearPendingCommit, commitOutcomeResolved, commitRecoveryMessage, readPendingCommit, savePendingCommit, type PendingCommit } from './recovery';
import type { CommitResult } from './service';
import { commitReady, type ImportPreviewPage, type CommitReview } from './schema';
import { importEffects, importLabels } from './templates';

export function CommitForm({ preview, review, children }: { preview: ImportPreviewPage; review: CommitReview; children?: ReactNode }) {
  const id = useId(), trigger = useRef<HTMLButtonElement>(null), busyRef = useRef(false);
  const [open, setOpen] = useState(false), [consent, setConsent] = useState(false), [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CommitResult>();
  const pending = useRef<PendingCommit | undefined>(undefined), mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    const prior = readPendingCommit();
    if (prior?.input.previewId === preview.documentId) {
      pending.current = prior; setResult({ status: 'uncertain' }); setOpen(true);
    }
    return () => { mounted.current = false; };
  }, [preview.documentId]);
  const ready = review.canCommit && commitReady(preview);
  async function submit() {
    if (busyRef.current || (result && result.status !== 'uncertain') || (preview.kind === 'FAMILIES' && !consent && !pending.current)) return;
    const retry = !!pending.current;
    if (!retry && (!review.canCommit || !commitReady(preview))) {
      setResult({ status: Date.parse(preview.expiresAt) <= Date.now() ? 'preview-expired' : 'stale' }); return;
    }
    pending.current ??= { input: { previewId: preview.documentId, expectedUpdatedAt: preview.updatedAt, digest: preview.digest,
      requestId: crypto.randomUUID(), confirmed: true, consentEvidence: consent }, review: { kind: preview.kind, creates: review.creates } };
    // Save before sending so navigation or a lost action response cannot create a new identity.
    if (!savePendingCommit(pending.current)) { setResult({ status: 'uncertain' }); return; }
    busyRef.current = true; setBusy(true);
    let outcome: CommitResult;
    try { outcome = await commitImport(pending.current.input, retry ? pending.current.review : undefined); }
    catch { outcome = { status: 'uncertain' }; }
    if (mounted.current) {
      if (commitOutcomeResolved(outcome)) clearPendingCommit(pending.current.input.requestId);
      setResult(outcome); setBusy(false);
    }
    busyRef.current = false;
  }

  if (!ready && !result) return children;
  if (result?.status === 'created') return <CommitSuccess result={result} />;
  return <>{result?.status !== 'refused' && result?.status !== 'expired' && result?.status !== 'not-found' && children}<section aria-label="Import commit" className="grid min-w-0 gap-3 wrap-anywhere">
    <Button ref={trigger} type="button" onClick={() => { if (!pending.current) setConsent(false); setOpen(true); }}>{result ? 'Review import outcome' : 'Commit import'}</Button>
    <AlertDialog open={open} onOpenChange={value => { if (!busy) setOpen(value); }}>
      <AlertDialogContent onCloseAutoFocus={event => { event.preventDefault(); trigger.current?.focus(); }}>
        <AlertDialogTitle>Commit import</AlertDialogTitle>
        <AlertDialogDescription asChild><div className="grid min-w-0 gap-3 wrap-anywhere">
          {result?.status === 'refused' || result?.status === 'expired' || result?.status === 'not-found' ? <p>Import outcome unavailable.</p> : <><p>{result && pending.current ? `${importLabels[pending.current.review.kind]} · ${pending.current.review.creates} records in this confirmed request.` : `${importLabels[preview.kind]} · ${preview.counts.rows} rows · ${review.creates} records to create.`}</p>
          <p>{importEffects[preview.kind]}</p>
          {preview.kind === 'CLASSES' && <p>You cannot add yourself as a Tutor. The server checks every row before creating any records.</p>}</>}
        </div></AlertDialogDescription>
        {preview.kind === 'FAMILIES' && <div className="flex min-w-0 items-start gap-2">
          <input id={id} type="checkbox" checked={consent} disabled={busy || !!result} onChange={event => setConsent(event.target.checked)} />
          <label htmlFor={id} className="flex min-h-11 items-center">I have evidence of the family's consent choices and privacy notice acknowledgement.</label>
        </div>}
        {result && <LiveMessage urgent>{commitRecoveryMessage(result)}</LiveMessage>}
        {result && ['stale', 'preview-expired', 'blocked', 'invalid', 'not-found'].includes(result.status) && <Link className="lms-inline-link" href="/admin/data/import">Create a fresh preview</Link>}
        {result?.status === 'uncertain' && <Button type="button" disabled={busy} onClick={() => void submit()}>Retry import commit</Button>}
        <div className="flex flex-wrap gap-3">
          <Button type="button" disabled={busy || !!result || (preview.kind === 'FAMILIES' && !consent)} onClick={() => void submit()}>{busy ? 'Creating records…' : `Create ${review.creates} records`}</Button>
          <AlertDialogCancel asChild><Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(false)}>Keep preview only</Button></AlertDialogCancel>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  </section></>;
}

export function CommitSuccess({ result }: { result: Extract<CommitResult, { status: 'created' }> }) {
  return <section aria-label="Import result" className="grid min-w-0 gap-3 wrap-anywhere">
    <h2 tabIndex={-1} ref={node => node?.focus()} className="lms-section-title">Import complete</h2>
    <LiveMessage>{result.data.created} records created.</LiveMessage>
    <p>{importEffects[result.data.kind]}</p>
    {result.data.kind !== 'CLASSES' && result.canEnrolments && <Link className="lms-inline-link" href="/admin/enrolments?status=PENDING">Review pending enrolments</Link>}
    {result.data.kind === 'CLASSES' && result.canClasses && <Link className="lms-inline-link" href="/admin/classes">Review classes</Link>}
    <p>This preview is read only. Review the import in Audit for its recorded outcome.</p>
  </section>;
}
