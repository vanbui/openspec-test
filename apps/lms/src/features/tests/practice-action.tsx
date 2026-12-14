'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useAnnouncementRefusal } from '@/features/announcements/announcement-content';
import { Button } from '@/components/ui/button';
import { addTestToPractice } from './test-actions';
import type { ResultInput } from './result-schema';
import type { Outcome } from './result-service';
import { testFailureMessage } from './test-messages';
import { LiveMessage } from '@/features/shell/states';
export function PracticeAction({ input }: { input: ResultInput }) {
  const refuse = useAnnouncementRefusal();
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState<Outcome<{ documentId: string }>>();
  const [retryAllowed, setRetryAllowed] = useState(true);
  const retryAt = outcome?.status === 'rate-limited' ? outcome.retryAt ?? 0 : 0;
  useEffect(() => {
    setRetryAllowed(Date.now() >= retryAt);
    if (Date.now() >= retryAt) return;
    const interval = window.setInterval(() => { if (Date.now() >= retryAt) { setRetryAllowed(true); clearInterval(interval); } }, 250);
    return () => clearInterval(interval);
  }, [retryAt]);
  async function add() {
    if (busy.current || (outcome?.status === 'rate-limited' && outcome.retryAt !== undefined && Date.now() < outcome.retryAt)) return;
    busy.current = true; setPending(true); setOutcome(undefined);
    try { const result = await addTestToPractice(input); setOutcome(result); if (['refused', 'expired', 'not-found'].includes(result.status)) refuse(); }
    catch { setOutcome({ status: 'unavailable', reason: 'network' }); }
    finally { busy.current = false; setPending(false); }
  }
  // UI16-20: an optional, explicit repair for older tests. Submitting already adds missed questions, so nothing here
  // claims a repair is needed, and success is shown only after the server acknowledges the request.
  return <section aria-label="Add missed questions" className="space-y-3"><p>Missed questions are added to your practice when you submit. For an older test, you can add them here.</p><Button disabled={pending || !retryAllowed || Date.now() < retryAt} onClick={() => { void add(); }}>{outcome && outcome.status !== 'available' ? 'Retry practice questions' : 'Add missed questions'}</Button>
    {pending && <LiveMessage>Preparing practice…</LiveMessage>}
    {outcome?.status === 'available' && <LiveMessage>Your missed questions are ready to practise. <Link href="/practice" className="lms-inline-link" prefetch={false}>Open practice</Link></LiveMessage>}
    {outcome && outcome.status !== 'available' && <LiveMessage urgent>{outcome.status === 'expired' || outcome.status === 'rate-limited' ? `${testFailureMessage(outcome)} ` : ''}We couldn't prepare your practice questions. Please try again.</LiveMessage>}
  </section>;
}
