'use client';
import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { Alert } from '@/components/ui/alert';
import { AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogDescription } from '@/components/ui/alert-dialog';
import { StatePanel } from '@/features/shell/state-panel';
import { LiveMessage } from '@/features/shell/states';
import { UNCERTAIN, usePeopleDeparture } from '../people/reviewed-write';
import { SELF_REFUSAL } from './model';
import type { PlacementWriteResult } from './service';
import { assignPlacement, sendExamLink, revokePlacement, completePlacement } from './actions';
import { assignSchema, revokeSchema, sendSchema, completeSchema, deliveryMessage, STALE_PLACEMENT, type Assignment, type TestPage } from './schema';
export const consequences = {
  assign: 'The learner moves to placement. Sending the exam link is a separate step. The score will not enrol the learner.',
  send: 'The link is for this test only and expires. Sending it does not approve or place the learner.',
  complete: 'The learner returns to the waitlist. Completion does not place the learner or grant class access. Review the enrolment to make a separate class decision.',
  revoke: 'Outstanding exam links will stop working. Existing attempts and results will be kept. The learner returns to the waitlist.',
};
const labels = { assign: 'Assign placement test', send: 'Send exam link', revoke: 'Revoke placement', complete: 'Complete placement' };
const exits = { assign: 'Keep placement unchanged', send: 'Keep link unsent', revoke: 'Keep placement unchanged', complete: 'Keep placement unchanged' };
/** One reviewed request per confirmation. An unknown result freezes its complete body, including its identity. */
export function PlacementForm({ kind, enrolment, assignment, tests, self = false, available = true }: {
  kind: 'assign' | 'send' | 'revoke' | 'complete'; enrolment?: { documentId: string; updatedAt: string; displayName: string }; assignment?: Assignment; tests?: TestPage; self?: boolean; available?: boolean;
}) {
  const ids = useId(), router = useRouter(), summary = useRef<HTMLElement>(null), notice = useRef<HTMLParagraphElement>(null), last = useRef<Record<string, unknown> | undefined>(undefined), sending = useRef(false);
  const [reason, setReason] = useState(''), [testId, setTestId] = useState(''), [review, setReview] = useState(false), [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({}), [result, setResult] = useState<PlacementWriteResult>();
  const uncertain = result?.status === 'uncertain' || result?.status === 'rate-limited';
  const saved = result?.status === 'saved' || result?.status === 'sent';
  const terminal = result?.status === 'conflict' || result?.status === 'refused' || result?.status === 'not-found' || result?.status === 'expired';
  const departure = usePeopleDeparture(!saved && (reason.length > 0 || testId.length > 0 || uncertain || review));
  useEffect(() => { if (saved || terminal) notice.current?.focus(); }, [result, saved, terminal]);
  if (!available && !saved) return null;
  if (self) return <LiveMessage urgent>{SELF_REFUSAL}</LiveMessage>;
  function draft() {
    const common = { requestId: crypto.randomUUID(), expectedUpdatedAt: kind === 'assign' || kind === 'complete' ? enrolment?.updatedAt : assignment?.updatedAt };
    return kind === 'assign' ? { ...common, enrolmentId: enrolment?.documentId, testId, reason: reason.trim() }
      : { ...common, assignmentId: assignment?.documentId, ...(kind === 'complete' ? { enrolmentId: enrolment?.documentId } : {}), ...(kind === 'revoke' || kind === 'complete' ? { reason: reason.trim() } : {}) };
  }
  function confirm(event: React.FormEvent) {
    event.preventDefault(); const input = draft(); const parsed = { assign: assignSchema, send: sendSchema, revoke: revokeSchema, complete: completeSchema }[kind].safeParse(input);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map(issue => [issue.path.join('.'), issue.message])));
      requestAnimationFrame(() => summary.current?.focus()); return;
    }
    setErrors({}); last.current = parsed.data; setReview(true);
  }
  async function send() {
    if (sending.current || !last.current) return;
    sending.current = true; setBusy(true);
    try {
      const outcome = await { assign: assignPlacement, send: sendExamLink, revoke: revokePlacement, complete: completePlacement }[kind](last.current); setResult(outcome);
      if (outcome.status === 'saved' || outcome.status === 'sent') { last.current = undefined; departure.allow(); setReview(false); router.refresh(); }
      else if (outcome.status !== 'uncertain' && outcome.status !== 'rate-limited') {
        last.current = undefined; setReview(false);
        if (outcome.status === 'invalid') { setErrors(outcome.fields); requestAnimationFrame(() => summary.current?.focus()); }
        if (['expired', 'refused', 'not-found'].includes(outcome.status)) router.refresh();
      }
    } catch { setResult({ status: 'uncertain' }); }
    finally { setBusy(false); sending.current = false; }
  }
  const contactId = enrolment?.documentId ?? assignment?.enrolmentId;
  const backlog = result?.status === 'conflict' && result.code === 'CONTACT_BACKLOG_FULL';
  const resultSelf = result?.status === 'conflict' && result.code === 'SELF_ADMINISTRATION_REFUSED';
  return <div className="grid min-w-0 gap-3">
    {saved ? <><LiveMessage ref={notice} tabIndex={-1}>{result.status === 'sent' ? deliveryMessage(result.data.delivery) : kind === 'assign' ? 'Placement test assigned.' : kind === 'complete' ? 'Placement completed — learner returned to the waitlist. Review enrolment for a separate class decision.' : 'Placement revoked.'}</LiveMessage>
      {result.status === 'sent' && result.data.delivery === 'failed' && <Button variant="outline" onClick={() => { setResult(undefined); }}>Retry exam-link send</Button>}</>
      : <form id={`${ids}-form`} aria-label={`${labels[kind]}${assignment ? ` for ${assignment.student.displayName} · ${assignment.test.title}` : ''}`} className="grid min-w-0 gap-4" noValidate onSubmit={confirm}>
        {Object.keys(errors).length > 0 && <Alert ref={summary} tabIndex={-1}><p>Check the highlighted fields.</p><ul>{Object.entries(errors).map(([key, message]) => <li key={key}><a className="lms-inline-link" href={`#${ids}-${key}`}>{message}</a></li>)}</ul></Alert>}
        {terminal && <><LiveMessage urgent ref={notice} tabIndex={-1}>{resultSelf ? SELF_REFUSAL : result?.status === 'expired' ? 'Your session has ended.' : result?.status === 'refused' || result?.status === 'not-found'
          ? 'You don’t have access to make this change. Ask the centre to check your access.' : result?.status === 'conflict' && result.code === 'CONTACT_BACKLOG_FULL'
            ? 'This enrolment has too many outstanding family contacts. Record successful contact for earlier decisions, then try this change again.' : STALE_PLACEMENT}</LiveMessage>
          {backlog && contactId ? <Link className="lms-inline-link" href={`/admin/enrolments/${contactId}#family-contact`}>Review outstanding contact</Link> : resultSelf ? <Link className="lms-inline-link" href="/dashboard">Return to Admin Home</Link> : result?.status === 'expired' ? <Link className="lms-inline-link" href="/sign-in">Sign in again</Link> : <Button type="button" variant="outline" onClick={departure.reload}>Reload placement</Button>}</>}
        <fieldset className="grid min-w-0 gap-3" disabled={busy || uncertain || terminal || review}>
          {kind === 'assign' && <label className="grid min-w-0 gap-2" htmlFor={`${ids}-testId`}><span className="lms-label">Test (required)</span>
            <NativeSelect id={`${ids}-testId`} value={testId} onChange={event => setTestId(event.target.value)} aria-invalid={!!errors.testId} aria-describedby={errors.testId ? `${ids}-testId-error` : undefined}>
              <option value="">Choose a test</option>{tests?.data.map(test => <option key={test.documentId} value={test.documentId}>{test.title} · {test.subjectLevel.name}</option>)}
            </NativeSelect>{errors.testId && <span id={`${ids}-testId-error`} className="text-destructive">{errors.testId}</span>}</label>}
          {kind !== 'send' && <label className="grid min-w-0 gap-2" htmlFor={`${ids}-reason`}><span id={`${ids}-reason-label`} className="lms-label">Reason (required)</span>
            <Textarea aria-labelledby={`${ids}-reason-label`} id={`${ids}-reason`} value={reason} onChange={event => setReason(event.target.value)} maxLength={500} aria-invalid={!!errors.reason} aria-describedby={errors.reason ? `${ids}-reason-error` : undefined} />
            {errors.reason && <span id={`${ids}-reason-error`} className="text-destructive">{errors.reason}</span>}</label>}
          <Button type="submit">{labels[kind]}</Button>
        </fieldset>
      </form>}
    <AlertDialog open={review} onOpenChange={open => { if (!busy && !uncertain) { setReview(open); if (!open) last.current = undefined; } }}>
      <AlertDialogContent className="max-h-[90dvh] overflow-y-auto"><AlertDialogTitle>{labels[kind]}</AlertDialogTitle>
        <AlertDialogDescription>{consequences[kind]}</AlertDialogDescription>
        <p className="break-words">{enrolment?.displayName ?? assignment?.student.displayName} · {assignment?.test.title ?? tests?.data.find(test => test.documentId === testId)?.title}</p>
        {kind !== 'send' && <p className="whitespace-pre-wrap break-words">{reason.trim()}</p>}
        {uncertain && (result?.status === 'rate-limited' ? <StatePanel message="Please wait before trying again." rateLimited retryAt={result.retryAt} retryLabel="Retry this change" retry={async () => { await send(); return undefined; }} /> : <><LiveMessage urgent>{UNCERTAIN}</LiveMessage><Button disabled={busy} onClick={() => void send()}>Retry this change</Button></>)}
        <div className="flex flex-wrap gap-3"><Button variant="outline" disabled={busy || uncertain} onClick={() => { setReview(false); last.current = undefined; }}>{exits[kind]}</Button>
          {!uncertain && <Button disabled={busy} onClick={() => void send()}>{busy ? kind === 'send' ? 'Sending exam link…' : 'Saving placement change…' : labels[kind]}</Button>}</div>
      </AlertDialogContent>
    </AlertDialog>{departure.dialog}
  </div>;
}
