'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogDescription } from '@/components/ui/alert-dialog';
import { LiveMessage } from '@/features/shell/states';
import type { PeopleWriteResult } from './service';

export const SELF_REFUSAL = "You can't make administrative changes to your own record or access. Ask another authorised centre administrator to make this change.";
export const UNCERTAIN = "We couldn't confirm whether this change was saved. Retry the same change to check its outcome.";
/** Retain the whole reviewed request while its outcome is unknown. A known conflict requires a fresh read. */
export function usePeopleWrite(send: (input: unknown) => Promise<PeopleWriteResult>, onSaved: () => void) {
  const router = useRouter();
  const last = useRef<Record<string, unknown> | undefined>(undefined);
  const [result, setResult] = useState<PeopleWriteResult>();
  const [busy, setBusy] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  async function submit(body: Record<string, unknown>, retry = false) {
    if (busy) return;
    const input = retry ? last.current : { ...body, requestId: crypto.randomUUID() };
    if (!input) return;
    last.current = input; setBusy(true); setFields({});
    try {
      const response = await send(input); setResult(response);
      if (response.status === 'refused' || response.status === 'not-found' || response.status === 'expired') router.refresh();
      if (response.status === 'saved') { last.current = undefined; onSaved(); }
      else if (response.status === 'invalid') { last.current = undefined; setFields(response.fields); }
      else if (response.status !== 'uncertain' && response.status !== 'rate-limited') last.current = undefined;
    } catch { setResult({ status: 'uncertain' }); }
    finally { setBusy(false); }
  }
  const uncertain = result?.status === 'uncertain' || result?.status === 'rate-limited';
  const blocked = uncertain || result?.status === 'conflict';
  return { result, busy, fields, blocked, uncertain, submit, reset: () => { if (!busy && !uncertain) { setResult(undefined); setFields({}); last.current = undefined; } }, retry: () => submit({}, true) };
}
export function WriteNotice({ write, profile = false, family = false, reload }: { write: ReturnType<typeof usePeopleWrite>; profile?: boolean; family?: boolean; reload: () => void }) {
  const result = write.result;
  if (!result || result.status === 'saved' || result.status === 'invalid') return null;
  if (result.status === 'expired') return <LiveMessage urgent>Your session has ended. <Link className="lms-inline-link" href="/sign-in">Sign in again</Link></LiveMessage>;
  if (result.status === 'refused' || result.status === 'not-found') return <LiveMessage urgent>You don’t have access to make this change. Ask the centre to check your access.</LiveMessage>;
  const self = result.status === 'conflict' && result.code === 'SELF_ADMINISTRATION_REFUSED';
  const ineligible = result.status === 'conflict' && result.code === 'PERSON_INELIGIBLE';
  return <div className="grid gap-3">
    <LiveMessage urgent>{write.uncertain ? UNCERTAIN : self ? SELF_REFUSAL : ineligible ? family ? 'No eligible account matches that email. Ask the family to use the existing enrolment process or contact the centre for help.' : 'No eligible account matches that email. Ask the person who manages accounts to check it.' : family ? "This family's records changed while you were editing. Reload them before trying again." : profile
      ? 'This profile changed while you were editing. Reload it before saving.' : "This person's roles changed while you were reviewing them. Reload the person before trying again."}</LiveMessage>
    {write.uncertain ? <Button disabled={write.busy} variant="outline" onClick={() => void write.retry()}>Retry this change</Button>
      : self ? <Link className="lms-inline-link" href="/dashboard">Return to Admin Home</Link>
        : <Button variant="outline" onClick={reload}>{family ? 'Reload family' : profile ? 'Reload profile' : 'Reload person'}</Button>}
  </div>;
}
/** Same departure pattern as the family and roll forms: capture internal links and guard document refresh. */
export function usePeopleDeparture(dirty: boolean) {
  const [destination, setDestination] = useState<string>();
  const allowed = useRef(false);
  useEffect(() => {
    if (!dirty) { allowed.current = false; return; }
    const unload = (event: BeforeUnloadEvent) => { if (!allowed.current) { event.preventDefault(); event.returnValue = ''; } };
    const click = (event: MouseEvent) => {
      if (allowed.current || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (!anchor || anchor.target === '_blank') return;
      const url = new URL(anchor.href);
      if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search && url.hash)) return;
      event.preventDefault(); event.stopPropagation(); setDestination(url.href);
    };
    window.addEventListener('beforeunload', unload); document.addEventListener('click', click, true);
    return () => { window.removeEventListener('beforeunload', unload); document.removeEventListener('click', click, true); };
  }, [dirty]);
  return { allow: () => { allowed.current = true; }, reload: () => setDestination('reload'), dialog: <AlertDialog open={Boolean(destination)} onOpenChange={open => !open && setDestination(undefined)}>
    <AlertDialogContent><AlertDialogTitle>Leave without saving?</AlertDialogTitle><AlertDialogDescription>Your unsaved changes will be lost.</AlertDialogDescription>
      <div className="flex flex-wrap gap-3"><Button variant="outline" onClick={() => setDestination(undefined)}>Keep editing</Button>
        <Button onClick={() => { allowed.current = true; if (destination === 'reload') window.location.reload(); else if (destination) window.location.assign(destination); }}>Leave without saving</Button></div>
    </AlertDialogContent></AlertDialog> };
}
