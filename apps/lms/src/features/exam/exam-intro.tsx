'use client';
import { useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { invalidExamMessage } from './exam-schema';
export function ExamIntro({ children, startAction }: { children: ReactNode; startAction: () => Promise<{ status: 'available'; player: ReactNode } | { status: 'not-found' }> }) {
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [player, setPlayer] = useState<ReactNode>();
  async function start() {
    if (busy.current) return;
    busy.current = true; setPending(true);
    try { const result = await startAction(); if (result.status === 'available') setPlayer(result.player); else setInvalid(true); }
    catch { setInvalid(true); }
    finally { busy.current = false; setPending(false); }
  }
  if (invalid) return <h1 className="lms-page-title">{invalidExamMessage}</h1>;
  if (player) return player;
  return <section aria-label="Test introduction" className="space-y-6" aria-busy={pending}>{children}<Button disabled={pending} onClick={() => { void start(); }}>Start / Resume test</Button>{pending && <p role="status">Checking your test attempt…</p>}</section>;
}
