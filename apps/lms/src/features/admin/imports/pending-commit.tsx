'use client';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { LiveMessage } from '@/features/shell/states';
import { commitImport } from './actions';
import { CommitSuccess } from './commit-form';
import { clearPendingCommit, commitOutcomeResolved, commitRecoveryMessage, readPendingCommit, type PendingCommit } from './recovery';
import type { CommitResult } from './service';

// Available from Import CSV even when the private preview document now correctly returns 404.
export function PendingImportCommit() {
  const [pending, setPending] = useState<PendingCommit>();
  const [result, setResult] = useState<CommitResult>({ status: 'uncertain' });
  const [busy, setBusy] = useState(false), sending = useRef(false), mounted = useRef(true);
  useEffect(() => {
    mounted.current = true; setPending(readPendingCommit());
    return () => { mounted.current = false; };
  }, []);
  async function retry() {
    if (!pending || sending.current) return;
    sending.current = true; setBusy(true);
    let outcome: CommitResult;
    try { outcome = await commitImport(pending.input, pending.review); }
    catch { outcome = { status: 'uncertain' }; }
    if (mounted.current) {
      if (commitOutcomeResolved(outcome)) clearPendingCommit(pending.input.requestId);
      setResult(outcome); setBusy(false);
    }
    sending.current = false;
  }
  if (!pending) return null;
  if (result.status === 'created') return <CommitSuccess result={result} />;
  return <section aria-label="Import commit recovery" className="grid min-w-0 gap-3 wrap-anywhere">
    <LiveMessage urgent>{commitRecoveryMessage(result)}</LiveMessage>
    {result.status === 'uncertain' && <Button type="button" disabled={busy} onClick={() => void retry()}>{busy ? 'Confirming import…' : 'Retry import commit'}</Button>}
  </section>;
}
