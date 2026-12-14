'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { LiveMessage } from '@/features/shell/states';
import { saveConsents } from './consent-actions';
import { CONSENT_TEXT, consentStatusText } from './family-model';
import { consentKinds, type ConsentKind, type ConsentRow } from './family-schema';

type Choice = 'GIVEN' | 'WITHDRAWN' | null;
const choiceOf = (row: ConsentRow): Choice => row.status === 'NOT_RECORDED' ? null : row.status;

/** UI20-10: one radio group per kind, one save, the STU-10 leave guard, and the 409 reload. */
export function ConsentForm({ studentId, firstName, initial }: { studentId: string; firstName: string; initial: ConsentRow[] }) {
  const [base, setBase] = useState(initial);
  const [choices, setChoices] = useState<Record<ConsentKind, Choice>>(() => Object.fromEntries(initial.map(row => [row.kind, choiceOf(row)])) as Record<ConsentKind, Choice>);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<'conflict' | 'failed' | null>(null);
  const [notice, setNotice] = useState('');
  const [leaving, setLeaving] = useState<string | null>(null);
  const leaveAuthorized = useRef(false);
  const row = (kind: ConsentKind) => base.find(entry => entry.kind === kind)!;
  const changed = consentKinds.filter(kind => choices[kind] !== null && choices[kind] !== choiceOf(row(kind)));
  const dirty = changed.length > 0;

  useEffect(() => {
    if (!dirty) return;
    const unload = (event: BeforeUnloadEvent) => { if (!leaveAuthorized.current) { event.preventDefault(); event.returnValue = ''; } };
    const click = (event: MouseEvent) => {
      if (leaveAuthorized.current || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest('a[href]') as HTMLAnchorElement | null : null;
      if (!link || link.target === '_blank') return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin || (url.pathname === window.location.pathname && url.search === window.location.search)) return;
      event.preventDefault(); event.stopPropagation();
      setLeaving(url.href);
    };
    window.addEventListener('beforeunload', unload);
    document.addEventListener('click', click, true);
    return () => { window.removeEventListener('beforeunload', unload); document.removeEventListener('click', click, true); };
  }, [dirty]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!dirty || busy) return;
    setBusy(true); setProblem(null); setNotice('');
    const changes = Object.fromEntries(changed.map(kind => [kind, { status: choices[kind]!, expectedUpdatedAt: row(kind).updatedAt }]));
    const result = await saveConsents({ studentId, changes }).catch(() => ({ status: 'unavailable' as const }));
    setBusy(false);
    if (result.status === 'available') {
      setBase(result.data);
      setChoices(Object.fromEntries(result.data.map(entry => [entry.kind, choiceOf(entry)])) as Record<ConsentKind, Choice>);
      setNotice('Consents saved.');
      return;
    }
    if (result.status === 'expired') { leaveAuthorized.current = true; window.location.assign(`/sign-in?reason=session-ended&returnTo=${encodeURIComponent(window.location.pathname)}`); return; }
    setProblem(result.status === 'conflict' ? 'conflict' : 'failed');
  }

  return <AlertDialog open={leaving !== null} onOpenChange={open => { if (!open) setLeaving(null); }}>
    <form className="grid min-w-0 gap-6" onSubmit={submit} noValidate>
      {consentKinds.map(kind => {
        const text = CONSENT_TEXT[kind];
        return <fieldset key={kind} className="grid min-w-0 gap-3 rounded-lg border border-border bg-card p-4">
          <legend className="lms-section-title px-1">{text.title}</legend>
          <p className="lms-body">{text.explain(firstName)}</p>
          <p className="lms-metadata">{consentStatusText(row(kind))}</p>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            {([['GIVEN', 'Give consent'], ['WITHDRAWN', 'Withdraw consent']] as const).map(([value, label]) => <label key={value} className="lms-choice-row">
              <input className="lms-native-choice" type="radio" name={`consent-${kind}`} value={value} checked={choices[kind] === value} disabled={busy}
                onChange={() => { setChoices(current => ({ ...current, [kind]: value })); setNotice(''); setProblem(null); }} />{label}
            </label>)}
          </div>
        </fieldset>;
      })}
      {problem === 'conflict' && <div className="grid gap-3 rounded-lg border border-warning-border bg-warning-subtle p-4">
        <LiveMessage urgent>These consents changed while you were editing. Reload to see the latest.</LiveMessage>
        <Button variant="outline" className="w-fit" onClick={() => { leaveAuthorized.current = true; window.location.reload(); }}>Reload</Button></div>}
      {problem === 'failed' && <LiveMessage urgent className="rounded-lg border border-warning-border bg-warning-subtle p-4">Your consents weren&apos;t saved. Check your connection and try again.</LiveMessage>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={!dirty || busy}>{busy ? 'Saving…' : 'Save consents'}</Button>
        <LiveMessage className="lms-metadata">{notice}</LiveMessage>
      </div>
    </form>
    <AlertDialogContent>
      <AlertDialogTitle className="lms-section-title">Leave without saving your consents?</AlertDialogTitle>
      <AlertDialogDescription>Your changes to these consents haven&apos;t been saved.</AlertDialogDescription>
      <div className="flex flex-wrap gap-3"><AlertDialogCancel asChild><Button variant="outline">Stay on this page</Button></AlertDialogCancel>
        <AlertDialogAction asChild><Button onClick={() => { leaveAuthorized.current = true; if (leaving) window.location.assign(leaving); }}>Leave without saving</Button></AlertDialogAction></div>
    </AlertDialogContent>
  </AlertDialog>;
}
