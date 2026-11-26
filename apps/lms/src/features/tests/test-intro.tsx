'use client';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { startOrResumeTest } from './test-actions';
import type { AttemptReceipt } from './test-schema';
import type { Result, Failure } from '@/features/shell/result';
import { testFailureMessage } from './test-messages';
import { PageHeader } from '@/components/page/page-header';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { LiveMessage } from '@/features/shell/states';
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
    {terminal ? <PageHeader breadcrumb={<Breadcrumb trail={[{ href: '/tests', label: 'Online tests' }]} current="Test unavailable" />} title="Test unavailable" /> : children}
    {failure && <LiveMessage urgent>{testFailureMessage(failure)}{!terminal && ' We could not confirm the attempt. Retry Start/Resume to reconcile the same attempt.'}</LiveMessage>}
    {pending && <LiveMessage>Checking your test attempt…</LiveMessage>}
    {submitted ? <LiveMessage>Test submitted. <Link className="lms-inline-link" href={`/tests/${testId}/result`} prefetch={false}>View your result</Link></LiveMessage>
      : <>{receipt && !failure && !pending && <LiveMessage>Your test attempt is in progress. Time continues even if you leave this page.</LiveMessage>}
        {!terminal && canStart && <Button disabled={!ready || pending || !retryAllowed} onClick={() => { if (retryAt === undefined || Date.now() >= retryAt) void start(); }}>{failure ? 'Retry Start/Resume' : receipt ? 'Resume test' : 'Start / Resume test'}</Button>}
        {retryAt !== undefined && <p>Please wait until the rate limit ends before retrying.</p>}
      </>}
    {/* 09-07: only outside the player; once started, the player's own exit saves before leaving. */}
    <Link href="/tests" className="lms-inline-link" prefetch={false}>Return to assigned tests</Link>
  </section>;
}
