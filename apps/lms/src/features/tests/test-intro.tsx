'use client';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { startOrResumeTest } from './test-actions';
import type { AttemptReceipt } from './test-schema';
import type { Result, Failure } from '@/features/shell/result';
import { testFailureMessage } from './test-messages';
const subscribe = () => () => {};
export function TestIntro({ testId, scope, children, canStart = true, startAction = startOrResumeTest }: { testId: string; scope: string; children: ReactNode; canStart?: boolean; startAction?: (input: import('./test-schema').StartInput) => Promise<Result<AttemptReceipt & { player?: ReactNode }>> }) {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [retryAllowed, setRetryAllowed] = useState(true);

  const [receipt, setReceipt] = useState<AttemptReceipt>();
  const [player, setPlayer] = useState<ReactNode>();
  const [failure, setFailure] = useState<Failure>();
  const terminal = failure?.status === 'expired' || failure?.status === 'refused' || failure?.status === 'not-found';
  const submitted = receipt?.attemptStatus === 'SUBMITTED';
  async function start() {
    if (busy.current || terminal || submitted) return;
    busy.current = true; setPending(true); setFailure(undefined);
    try {
      const result = await startAction({ testId, scope, ...(receipt ? { attemptId: receipt.documentId } : {}) });
      if (result.status === 'available') { setReceipt(result.data); if (result.data.player) setPlayer(result.data.player); }
      else { setFailure(result); if (['expired', 'refused', 'not-found'].includes(result.status)) setReceipt(undefined); }
    } catch { setFailure({ status: 'unavailable', reason: 'network' }); }
    finally { busy.current = false; setPending(false); }
  }
  const retryAt = failure?.status === 'rate-limited' ? failure.retryAt : undefined;
  useEffect(() => {
    setRetryAllowed(retryAt === undefined || Date.now() >= retryAt);
    if (retryAt === undefined) return;
    const timer = window.setInterval(() => { if (Date.now() >= retryAt) { setRetryAllowed(true); window.clearInterval(timer); } }, 250);
    return () => window.clearInterval(timer);
  }, [retryAt]);
  if (player) return player;
  return <section aria-label="Test attempt" className="min-w-0 space-y-4" aria-busy={pending}>
    {terminal ? <h1 className="lms-page-title">Test unavailable</h1> : children}
    {failure && <p role="alert">{testFailureMessage(failure)}{!terminal && ' We could not confirm the attempt. Retry Start/Resume to reconcile the same attempt.'}</p>}
    {pending && <p role="status">Checking your test attempt…</p>}
    {submitted ? <p role="status">Test submitted. <Link className="lms-inline-link" href={`/tests/${testId}/result`} prefetch={false}>View your result</Link></p>
      : <>{receipt && !failure && !pending && <p role="status">Your test attempt is in progress. Time continues even if you leave this page.</p>}
        {!terminal && canStart && <Button disabled={!ready || pending || !retryAllowed} onClick={() => { if (retryAt === undefined || Date.now() >= retryAt) void start(); }}>{failure ? 'Retry Start/Resume' : receipt ? 'Resume test' : 'Start / Resume test'}</Button>}
        {retryAt !== undefined && <p>Please wait until the rate limit ends before retrying.</p>}
      </>}
  </section>;
}
