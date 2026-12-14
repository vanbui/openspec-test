'use client';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { StatePanel } from '@/features/shell/state-panel';
import { LiveMessage } from '@/features/shell/states';
import type { ClassWriteResult } from './service';
import type { AdminClass } from './schema';
import { SELF_REFUSAL, UNCERTAIN } from '../people/reviewed-write';
export { usePeopleDeparture as useClassDeparture } from '../people/reviewed-write';
export const IMMUTABLE = 'This class has active enrolments or sessions. Use a new class or an enrolment transfer to change these details.';
export function useClassWrite(send: (input: unknown) => Promise<ClassWriteResult>, onSaved: (data: AdminClass) => void) {
  const router = useRouter(), last = useRef<Record<string, unknown> | undefined>(undefined);
  const [result, setResult] = useState<ClassWriteResult>(), [busy, setBusy] = useState(false);
  async function submit(body: Record<string, unknown>, retry = false) {
    if (busy) return;
    const input = retry ? last.current : { ...body, requestId: crypto.randomUUID() }; if (!input) return;
    last.current = input; setBusy(true);
    try {
      const response = await send(input); setResult(response);
      if (['refused', 'expired', 'not-found'].includes(response.status)) router.refresh();
      if (response.status === 'saved') { last.current = undefined; onSaved(response.data); }
      else if (!['uncertain', 'rate-limited'].includes(response.status)) last.current = undefined;
    } catch { setResult({ status: 'uncertain' }); } finally { setBusy(false); }
  }
  const uncertain = result?.status === 'uncertain' || result?.status === 'rate-limited';
  return { result, busy, uncertain, blocked: uncertain || result?.status === 'conflict', submit, reset: () => { if (!busy && !uncertain) { setResult(undefined); last.current = undefined; } }, retry: () => submit({}, true) };
}
export function ClassWriteNotice({ write, reload }: { write: ReturnType<typeof useClassWrite>; reload: () => void }) {
  const result = write.result;
  if (!result || result.status === 'saved' || result.status === 'invalid') return null;
  if (result.status === 'expired') return <LiveMessage urgent>Your session has ended. <Link className="lms-inline-link" href="/sign-in">Sign in again</Link></LiveMessage>;
  if (result.status === 'refused' || result.status === 'not-found') return <LiveMessage urgent>You don’t have access to make this change. Ask the centre to check your access.</LiveMessage>;
  if (result.status === 'rate-limited') return <StatePanel message="Please wait before trying again." rateLimited retryAt={result.retryAt} retryLabel="Retry this change" retry={async () => { await write.retry(); return undefined; }} />;
  return <div className="grid gap-3"><LiveMessage urgent>{write.uncertain ? UNCERTAIN : result.status === 'conflict' && result.code === 'CLASS_REFERENCES_IMMUTABLE' ? IMMUTABLE
    : result.status === 'conflict' && result.code === 'SELF_ADMINISTRATION_REFUSED' ? SELF_REFUSAL : result.status === 'conflict' && result.code === 'PERSON_INELIGIBLE' ? 'A selected Tutor is no longer eligible. Reload the class and review Tutor assignments.' : 'This class changed while you were editing. Reload it before saving.'}</LiveMessage>
    {write.uncertain ? <Button variant="outline" disabled={write.busy} onClick={() => void write.retry()}>Retry this change</Button> : <Button variant="outline" onClick={reload}>Reload class</Button>}</div>;
}
