'use client';

import { InfoIcon, Lock, MessageSquareCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { SegmentedControl } from '@/components/csrm/segmented-control';
import { ThreadComposer } from '@/components/csrm/thread';
import { useUnloadWarning } from '@/components/csrm/use-unload-warning';
import { Button } from '@/components/ui/button';
import { successToast } from '@/components/ui/success-toast';
import { toastAction } from '@/components/ui/toast-action';
import { contestRefusal } from '@/lib/api/refusal-copy';

import { answerContestPointAction, resolveContestPointAction, undoContestPointAction, withdrawContestPointAction, type ContestActionResult } from './contest-actions';
import {
  ANSWERING_AGAIN, RESTORED_FROM_SESSION, answerFieldLabel, answerFormMode, answerHint, answerPostedStatus, closingToast, closingUndoneToast,
  contestAnswerError, contestDraftKey, readSessionDraft as readDraft, undoAvailable, unchangedTargetCaption, writeSessionDraft as writeDraft,
} from './contest-domain';
import type { ContestEntry, ContestOutcome, ContestPointDetail, ContestPointStatus } from './contest-schema';

/*
 * Phase 17.2 (17.2-12; D-08, D-09, D-19, D-24; X-49; 17.2-UI-SPEC §5.4, §5.5; orchestrator amendment 5; pilot amendment 3;
 * ruling 8): the point sheet's acts, rendered with the sheet, so they load with it.
 * - `AnswerForm`: a human Security Analyst who may answer sees h3 `Answer` above the reply composer, with `Changed` |
 *   `Kept` (no default, stacked below 768px) or, while a round is open, `Kept` only with the round-open line. The
 *   requesting analyst and a named owner or approver who is an analyst read one X-15 line; a participant sees nothing.
 * - `RaiserActs`: the raiser's `Resolve` and `Withdraw`, each applied at once with an Undo toast only while the server's
 *   window lasts, and `Raise a follow-up point` on an answered point while a round is open.
 * Every control comes from the served viewerActs; Strapi decides every act (T-17.2-36).
 */

export type AnswerFormProps = {
  assessmentId: string;
  point: ContestPointDetail;
  /** The open acceptance round, which §5.4's round-open line names; null when none is open. */
  roundNumber: number | null;
  /** The thread's last sequence, which the answer carries (D-05). */
  lastSequence: number;
  /** WC-17: the status the sheet shows, which an answer in this sheet changes at once. */
  shownStatus?: ContestPointStatus;
  draftOwnerKey?: string | null;
  /** The answer in flight, shown as a pending well, and null once it lands or rolls back. */
  onPending: (entry: ContestEntry | null) => void;
  onPosted: (entry: ContestEntry) => void;
};

export function AnswerForm({ assessmentId, draftOwnerKey = null, lastSequence, onPending, onPosted, point, roundNumber, shownStatus = point.status }: AnswerFormProps) {
  const mode = answerFormMode(point.viewerActs.answer, roundNumber);
  const draftKey = draftOwnerKey ? contestDraftKey({ personId: draftOwnerKey, assessmentId, scope: { kind: 'answer', pointNumber: point.number } }) : null;
  const [outcome, setOutcome] = useState<ContestOutcome | ''>('');
  const [text, setText] = useState('');
  const [restored, setRestored] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const kept = readDraft(draftKey);
    if (kept) {
      setText(kept);
      setRestored(true);
    }
  }, [draftKey]);
  useUnloadWarning(text.trim().length > 0 || pending);

  if (mode.mode === 'none') return null;
  if (mode.mode === 'line') {
    return <p className="flex items-start gap-2 text-sm text-foreground-secondary"><Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />{mode.line}</p>;
  }
  const keptOnly = mode.outcomes.length === 1 && mode.outcomes[0] === 'kept';
  const chosen: ContestOutcome | '' = keptOnly ? 'kept' : outcome;
  const answeredBefore = point.latestAnswer !== null || shownStatus === 'answered';
  const targetLabel = point.target.label ?? '';

  async function post(body: string) {
    if (pending || !chosen) return;
    const invalid = contestAnswerError(chosen, body);
    if (invalid) {
      setError(invalid);
      return;
    }
    setError(null);
    setStatus(null);
    setPending(true);
    onPending({ sequence: Number.MAX_SAFE_INTEGER, kind: 'answer', authorName: null, authorParts: ['security-analyst'], body: body.trim(), answerOutcome: chosen, viaUndo: false, postedAt: new Date().toISOString(), replacedAt: null });
    setText('');
    let result: ContestActionResult<ContestEntry>;
    try {
      result = await answerContestPointAction({ assessmentId, pointNumber: point.number, outcome: chosen, body, expectedSequence: lastSequence, roundNumber });
    } catch {
      const { kind, message } = contestRefusal(undefined, undefined, { act: 'answer', pointNumber: point.number });
      result = { ok: false, refusal: { kind, message } };
    }
    setPending(false);
    onPending(null);
    if (result.ok) {
      onPosted(result.data);
      writeDraft(draftKey, '');
      setRestored(false);
      setStatus(answerPostedStatus(point.raisedBy.name, point.raiserParts));
      return;
    }
    setText(body);
    writeDraft(draftKey, body);
    setError(result.refusal.message);
  }

  return (
    <section aria-labelledby={`contest-answer-${point.number}-heading`} className="grid gap-3 border-t border-border pt-4" data-print="hidden">
      <h3 className="text-heading-sm text-foreground" id={`contest-answer-${point.number}-heading`}>Answer</h3>
      {answeredBefore ? <p className="text-xs text-foreground-secondary">{ANSWERING_AGAIN}</p> : null}
      {keptOnly ? (
        mode.line ? <p className="flex items-start gap-2 text-sm text-foreground tabular-nums"><InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />{mode.line}</p> : null
      ) : (
        <SegmentedControl<ContestOutcome | ''>
          label="Outcome"
          onValueChange={(next) => setOutcome(next)}
          options={mode.outcomes.map((value) => ({ value, label: value === 'changed' ? 'Changed' : 'Kept' }))}
          stackBelowMd
          value={outcome}
        />
      )}
      {/* WC-11: the target is isolated inside the caption's sentence; the words are unchangedTargetCaption's. */}
      {chosen === 'changed' && point.comparison?.nothingChanged && targetLabel ? <p className="text-xs text-foreground-secondary"><bdi>{targetLabel}</bdi>{unchangedTargetCaption(targetLabel).slice(targetLabel.length)}</p> : null}
      {chosen ? (
        <ThreadComposer
          actionLabel="Post answer"
          afterHint={restored ? <p className="text-xs text-foreground-secondary">{RESTORED_FROM_SESSION}</p> : null}
          error={error}
          hint={answerHint(chosen, point.raisedBy.name)}
          id={`contest-answer-${point.number}`}
          label={answerFieldLabel(chosen)}
          onChange={(value) => {
            setText(value);
            if (!value) setRestored(false);
            writeDraft(draftKey, value);
          }}
          onSubmit={(value) => void post(value)}
          pending={pending}
          value={text}
        />
      ) : null}
      {/* WC-08: mounted before any answer, so its text is announced (4.1.3); visually hidden, as 13 §9.1's status is. */}
      <p aria-live="polite" className="sr-only" role="status">{status ?? ''}</p>
    </section>
  );
}

export type RaiserActsProps = {
  assessmentId: string;
  point: ContestPointDetail;
  /** The status the sheet shows, which an act changes at once. */
  status: ContestPointStatus;
  /** WC-02: the sheet's last sequence, a reply it posted included, which Resolve and Withdraw carry (D-05). */
  expectedSequence: number;
  /** WC-06: tells the page an act landed (the act, and its Undo), so the points panel reads again. */
  onActed?: (() => void) | null;
  onStatus: (status: ContestPointStatus) => void;
  /** The point as the act's response reads it, which the sheet shows from then on. */
  onChanged: (point: ContestPointDetail) => void;
  /**
   * §5.5 as pilot amendment 8 (R6) amends it: after an act the sheet closes and focus returns to the point's row, and only
   * then is the Undo toast raised, so no focus trap or pointer lock keeps anyone from `Undo` (WC-01). The caller closes
   * the sheet, moves focus, then calls `raiseToast`.
   */
  onClosed: (raiseToast: () => void) => void;
  /** §3.1: an answered point's follow-up, offered while a round is open; absent otherwise. */
  onFollowUp?: (() => void) | null;
};

const lastSequenceOf = (point: ContestPointDetail): number => point.thread.entries.reduce((last, entry) => Math.max(last, entry.sequence), 0);

export function RaiserActs({ assessmentId, expectedSequence, onActed = null, onChanged, onClosed, onFollowUp = null, onStatus, point, status }: RaiserActsProps) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const acts = point.viewerActs;
  const resolvable = acts.resolve.allowed && status === 'answered';
  const withdrawable = acts.withdraw.allowed && (status === 'open' || status === 'answered');
  const followUp = onFollowUp && status === 'answered' && acts.resolve.allowed;
  if (!resolvable && !withdrawable && !followUp) return null;
  const raiserName = point.raisedBy.name;

  async function close(kind: 'resolved' | 'withdrawn') {
    if (pending) return;
    const before = status;
    setError(null);
    setPending(true);
    onStatus(kind);
    const input = { assessmentId, pointNumber: point.number, expectedSequence, raiserName };
    let result: ContestActionResult<ContestPointDetail>;
    try {
      result = kind === 'resolved' ? await resolveContestPointAction(input) : await withdrawContestPointAction(input);
    } catch {
      const { kind: refusalKind, message } = contestRefusal(undefined, undefined, { act: kind === 'resolved' ? 'resolve' : 'withdraw', pointNumber: point.number });
      result = { ok: false, refusal: { kind: refusalKind, message } };
    }
    setPending(false);
    if (!result.ok) {
      onStatus(before);
      setError(result.refusal.message);
      return;
    }
    const closed = result.data;
    onChanged(closed);
    onActed?.();
    const again = before === 'answered' ? 'answered' : 'open';
    const message = closingToast(kind, point.number);
    onClosed(() => {
      if (!undoAvailable(closed.viewerActs.undo.until, Date.now())) {
        successToast(message);
        return;
      }
      successToast(message, {
      action: toastAction('Undo', () => {
        void undoContestPointAction({ assessmentId, pointNumber: point.number, expectedSequence: lastSequenceOf(closed), undoing: kind, raiserName }).then(
          (undone) => {
            if (undone.ok) {
              onChanged(undone.data);
              onActed?.();
              successToast(closingUndoneToast(point.number, again));
            } else {
              toast.error(undone.refusal.message);
            }
          },
          () => toast.error(contestRefusal(undefined, undefined, { act: 'undo', pointNumber: point.number }).message),
          );
        }),
      });
    });
  }

  return (
    <div className="grid gap-2" data-print="hidden">
      {error ? <p className="text-xs text-destructive" role="alert">{error}</p> : null}
      <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center md:justify-end">
        {followUp ? <Button className="max-md:min-h-11" onClick={onFollowUp} size="sm" type="button" variant="ghost">Raise a follow-up point</Button> : null}
        {withdrawable ? <Button aria-label={`Withdraw contest point ${point.number}`} className="max-md:min-h-11 max-md:w-full" onClick={() => void close('withdrawn')} type="button" variant="outline">Withdraw</Button> : null}
        {resolvable ? <Button aria-label={`Resolve Point ${point.number}`} className="max-md:min-h-11 max-md:w-full" onClick={() => void close('resolved')} type="button"><MessageSquareCheck aria-hidden="true" />Resolve</Button> : null}
      </div>
    </div>
  );
}
