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
  return <section aria-label="Add test to practice" className="space-y-3"><Button disabled={pending || !retryAllowed || Date.now() < retryAt} onClick={() => { void add(); }}>Add questions to practice</Button>
    {pending && <LiveMessage>Adding questions…</LiveMessage>}
    {outcome?.status === 'available' && <LiveMessage>Questions added to your practice. <Link href="/practice" className="lms-inline-link" prefetch={false}>Open practice</Link></LiveMessage>}
    {outcome && outcome.status !== 'available' && <LiveMessage urgent>{outcome.status === 'conflict' ? 'Practice could not be added in the current attempt state.' : testFailureMessage(outcome)} Adding questions is not confirmed. Retrying this action is safe.</LiveMessage>}
  </section>;
}
