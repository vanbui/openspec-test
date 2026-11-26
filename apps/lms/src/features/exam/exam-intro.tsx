'use client';
import { useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { examRetryMessage } from './exam-schema';
import { ExamLinkState } from './exam-link-state';
import type { StartExamResult } from './actions';
import { LiveMessage } from '@/features/shell/states';
export function ExamIntro({ children, startAction }: { children: ReactNode; startAction: () => Promise<StartExamResult> }) {
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [retry, setRetry] = useState(false);
  const [player, setPlayer] = useState<ReactNode>();
  async function start() {
    if (busy.current) return;
    busy.current = true; setPending(true); setRetry(false);
    try {
      const result = await startAction();
      if (result.status === 'available') setPlayer(result.player);
      else if (result.status === 'retry') setRetry(true);
      else setInvalid(true);
    }
    catch { setRetry(true); }
    finally { busy.current = false; setPending(false); }
  }
  if (invalid) return <ExamLinkState kind="unusable" />;
  if (player) return player;
  return <section aria-label="Test introduction" className="space-y-6" aria-busy={pending}>{children}<Button disabled={pending} onClick={() => { void start(); }}>Start / Resume test</Button>{pending ? <LiveMessage>Checking your test attempt…</LiveMessage> : retry && <LiveMessage>{examRetryMessage}</LiveMessage>}</section>;
}
