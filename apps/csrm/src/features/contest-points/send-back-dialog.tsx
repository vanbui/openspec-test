'use client';

import { Loader2Icon } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { successToast } from '@/components/ui/success-toast';
import { Textarea } from '@/components/ui/textarea';
import { ResponseStageDialog } from '@/features/responses/response-dialog';
import { formatCount } from '@/lib/copy/english';

import { loadContestPointsAction, sendBackAction } from './contest-actions';
import { contestDraftKey, ownOpenPointLine, readSessionDraft, sendBackMessageError, sentBackToast, writeSessionDraft as keepMessage } from './contest-domain';

const readMessage = (key: string | null): string => readSessionDraft(key) ?? '';

/*
 * Phase 17.2 (17.2-13; D-11, D-24; X-51; 17.2-UI-SPEC §6.2): the phase's one governance confirmation, sending the open
 * acceptance round back to the Security Analyst. 640px from 768px and a full-screen sheet below it (the response stage's
 * dialog frame, which the recall confirmation beside it uses). It lists the sender's own open points, read when it opens
 * (`mine`, open, this round: Strapi decides whose they are), and takes an optional message kept in the session store
 * under contestDraftKey, so Escape, a refusal or a reload never loses it. W3's refusal shows above the actions and the
 * message stays. Success toasts with no Undo, by design. Strapi decides the act and re-checks it.
 */

/** §6.2: the send-back confirmation's words (X-51), every one from the contract. */
export function sendBackConfirmation(assessmentNumber: string, roundNumber: number) {
  const n = formatCount(roundNumber);
  return {
    title: `Send ${assessmentNumber} back to the Security Analyst?`,
    body: `Acceptance round ${n} closes as returned for everyone, and the Security Analyst can change the assessment again.`,
    pointsLabel: 'Your open contest points',
    stand: 'Decisions already recorded stand only while their risks stay unchanged.',
    next: 'The Security Analyst answers every contest point, reviews the assessment again and resubmits it. You’ll be told when there’s more to do.',
    messageLabel: 'Message to the Security Analyst and everyone taking part (optional)',
    messageHint: `Shown with round ${n}’s return. Plain text, up to 2,000 characters.`,
    confirm: 'Send back',
    pending: 'Sending back…',
    keep: 'Keep round open',
    unavailable: 'We couldn’t send the assessment back. Nothing changed. Try again.',
  } as const;
}

export type SendBackDialogProps = {
  assessmentId: string;
  assessmentNumber: string;
  roundNumber: number;
  /** The signed-in person's opaque draft key; null keeps the message for this page only. */
  draftOwnerKey: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** After Strapi closed the round as returned: the page refreshes and moves focus to the round panel's h2. */
  onSent: () => void;
};

type OwnPoints = { state: 'loading' } | { state: 'ready'; lines: { key: string; number: string; label: string }[] } | { state: 'failed' };

/* WC-11: ownOpenPointLine's words, its target label isolated after `Point {k} · `. */
function ownLineParts(point: Parameters<typeof ownOpenPointLine>[0]): { key: string; number: string; label: string } {
  const line = ownOpenPointLine(point);
  const label = point.target.label ?? 'Not recorded';
  return { key: line, number: line.slice(0, line.length - label.length), label };
}

export function SendBackDialog({ assessmentId, assessmentNumber, draftOwnerKey, onOpenChange, onSent, open, roundNumber }: SendBackDialogProps) {
  const copy = sendBackConfirmation(assessmentNumber, roundNumber);
  const draftKey = draftOwnerKey ? contestDraftKey({ personId: draftOwnerKey, assessmentId, scope: { kind: 'send-back', roundNumber } }) : null;
  const [message, setMessage] = useState(() => readMessage(draftKey));
  const [messageError, setMessageError] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [own, setOwn] = useState<OwnPoints>({ state: 'loading' });
  /* After a send back the page moves focus to the round panel's h2, so the dialog does not return it to its opener. */
  const sent = useRef(false);
  const fieldId = useId();
  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;

  /* Each opening reads the sender's own open points again and restores the kept message. */
  useEffect(() => {
    if (!open) return undefined;
    let current = true;
    setMessage(readMessage(draftKey));
    setOwn({ state: 'loading' });
    loadContestPointsAction({ assessmentId, filter: { points: 'open', round: roundNumber, mine: true } }).then(
      (result) => { if (current) setOwn(result.ok ? { state: 'ready', lines: result.data.points.map(ownLineParts) } : { state: 'failed' }); },
      () => { if (current) setOwn({ state: 'failed' }); },
    );
    return () => { current = false; };
  }, [assessmentId, draftKey, open, roundNumber]);

  async function confirm() {
    if (pending) return;
    const error = sendBackMessageError(message);
    setMessageError(error);
    if (error) {
      document.getElementById(fieldId)?.focus();
      return;
    }
    setRefusal(null);
    setPending(true);
    const trimmed = message.trim();
    const result = await sendBackAction({ assessmentId, roundNumber, message: trimmed ? trimmed : null }).catch(() => null);
    setPending(false);
    if (!result?.ok) {
      if (result?.refusal.kind === 'field') {
        setMessageError(result.refusal.message);
        document.getElementById(fieldId)?.focus();
      } else setRefusal(result?.refusal.message ?? copy.unavailable);
      return;
    }
    keepMessage(draftKey, '');
    setMessage('');
    sent.current = true;
    onOpenChange(false);
    successToast(sentBackToast(assessmentNumber, roundNumber));
    onSent();
  }

  return (
    <ResponseStageDialog
      actions={(
        <>
          <Button disabled={pending} onClick={() => onOpenChange(false)} type="button" variant="outline">{copy.keep}</Button>
          <Button aria-disabled={pending || undefined} onClick={() => { void confirm(); }} type="button">
            {pending ? <><Loader2Icon aria-hidden="true" className="animate-spin motion-reduce:animate-none" />{copy.pending}</> : copy.confirm}
          </Button>
        </>
      )}
      closeName={copy.keep}
      onCloseAutoFocus={(event) => {
        if (!sent.current) return;
        sent.current = false;
        event.preventDefault();
      }}
      onOpenChange={(next) => { if (!pending) onOpenChange(next); }}
      open={open}
      size="form"
      title={copy.title}
    >
      <p className="text-sm tabular-nums">{copy.body}</p>
      {/* WC-16: the micro-label stands only while it loads its lines or over the lines it lists, never over nothing. */}
      {own.state === 'failed' || (own.state === 'ready' && own.lines.length === 0) ? null : <div className="grid gap-1">
        <p className="micro-label text-foreground-secondary">{copy.pointsLabel}</p>
        {own.state === 'loading' ? <div aria-label={copy.pointsLabel} className="grid gap-1" role="status"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/2" /></div> : null}
        {own.state === 'ready' ? (
          <ul className="grid gap-1 text-sm tabular-nums">
            {own.lines.map((line) => <li className="[overflow-wrap:anywhere]" key={line.key}>{line.number}<bdi>{line.label}</bdi></li>)}
          </ul>
        ) : null}
      </div>}
      <p className="text-sm">{copy.stand}</p>
      <p className="text-sm">{copy.next}</p>
      <div className="grid gap-2">
        <label className="text-sm font-medium" htmlFor={fieldId}>{copy.messageLabel}</label>
        <Textarea
          aria-describedby={messageError ? `${hintId} ${errorId}` : hintId}
          aria-invalid={messageError ? true : undefined}
          id={fieldId}
          onBlur={() => setMessageError(sendBackMessageError(message))}
          onChange={(event) => {
            setMessage(event.target.value);
            keepMessage(draftKey, event.target.value);
            if (messageError) setMessageError(null);
          }}
          value={message}
        />
        <p className="text-sm text-muted-foreground tabular-nums" id={hintId}>{copy.messageHint}</p>
        {messageError ? <p className="text-sm text-destructive" id={errorId}>{messageError}</p> : null}
      </div>
      {refusal ? <p className="text-sm text-destructive" role="alert">{refusal}</p> : null}
    </ResponseStageDialog>
  );
}
