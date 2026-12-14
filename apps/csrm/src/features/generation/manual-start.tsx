'use client';

import { AlertCircle, PenLine, RotateCw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { ConfirmDialog } from '@/components/csrm/confirm-dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { successToast } from '@/components/ui/success-toast';
import { manualStartRefusal, refusalMessage, type ManualStartRefusal } from '@/lib/api/refusal-copy';
import type { ManualStartState } from '../ai-assistance/ai-assistance-domain';
import { manualStartReasonSentence } from '../ai-assistance/ai-provenance-domain';
import { startAssessmentWithoutAiAction, startQuestionnaireWithoutAiAction, type ManualStartActionResult } from '../assessments/assessment-actions';

/*
 * The start without AI (G-20; D-22, D-23; X-80; 22-UI-SPEC §11.1, §11.2) in the questionnaire and assessment draft cards,
 * after their refusal or failure alert. Every condition is the served `ManualStartState`'s: `available` decides whether
 * anything shows, `viewerMayStart` whether this viewer gets the pill, `blockedBy` and `assignee` the line for anyone else.
 * No client rule restates the server's; the start re-checks them all, and a refusal reads what Strapi named.
 */

export type ManualStartKind = 'questionnaire' | 'assessmentDraft';

const copy = {
  questionnaire: {
    failedRunLine: 'Or start without AI and write the questionnaire yourself.',
    title: 'Start the questionnaire without AI?',
    body: 'You’ll get an empty questionnaire and write its questions yourself. CSRM records that you started it without AI, and why. If the AI data policy allows it later, you can still ask the AI for proposals.',
    success: 'Started the questionnaire without AI. Add the first question.',
  },
  assessmentDraft: {
    failedRunLine: 'Or start without AI and write the draft yourself.',
    title: 'Start the assessment draft without AI?',
    body: 'You’ll get an empty draft and add its risks yourself. CSRM records that you started it without AI, and why. If the AI data policy allows it later, you can still ask the AI for proposals.',
    success: 'Started the assessment draft without AI. Add the first risk.',
  },
} as const satisfies Record<ManualStartKind, Record<string, string>>;

/** The policy's own reasons: the alert above already says why, so no failed-run line follows it. */
const policyReasons: ReadonlySet<string> = new Set(['AI_CLASSIFICATION_ABOVE_CEILING', 'AI_POLICY_NOT_CONFIGURED']);

/** §11.1: what another analyst reads in place of the pill, from the served blocker. */
function otherAnalystLine(state: ManualStartState): string | null {
  if (state.blockedBy === 'NOT_ASSIGNED_ANALYST' && state.assignee) return `${state.assignee.displayName}, the assigned Security Analyst, can start it without AI.`;
  if (state.blockedBy === 'REQUEST_UNASSIGNED') return 'Once a Security Analyst picks up this request, they can start it without AI.';
  if (state.blockedBy === 'OWN_REQUEST') return refusalMessage('requestAssignment', 'OWN_REQUEST');
  return null;
}

export function ManualStart({ kind, policy, recordId, state }: {
  kind: ManualStartKind;
  /** The served policy's classification and approved limit, which the confirmation's ceiling reason names. */
  policy?: { requestClassification: string; ceiling: string | null } | null;
  /** The record the start acts on: the request for a questionnaire, the questionnaire for an assessment draft. */
  recordId: string;
  /** The card's served manual start state; null or absent while the card is not at its lifecycle point. */
  state: ManualStartState | null | undefined;
}) {
  if (!state?.available || state.reason === null) return null;
  if (!state.viewerMayStart) {
    const line = otherAnalystLine(state);
    return line ? <p className="text-sm text-foreground-secondary">{line}</p> : null;
  }
  return <ManualStartControl assigneeName={state.assignee?.displayName ?? null} kind={kind} policy={policy} reason={state.reason} recordId={recordId} />;
}

/** `Refresh page` (10 §10.2's blocked recovery): reads the page again in place. Its own component, so only a refusal that offers it reads the router. */
export function RefreshPageButton() {
  const router = useRouter();
  return <Button className="w-fit" data-print="hidden" onClick={() => router.refresh()} size="sm" type="button" variant="outline"><RotateCw aria-hidden="true" />Refresh page</Button>;
}

function ManualStartControl({ assigneeName, kind, policy, reason, recordId }: {
  assigneeName: string | null;
  kind: ManualStartKind;
  policy?: { requestClassification: string; ceiling: string | null } | null;
  reason: NonNullable<ManualStartState['reason']>;
  recordId: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  /* A retryable failure stays in the confirmation; a blocked refusal closes it and stays in the card (§12 AA4). */
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<ManualStartRefusal | null>(null);
  const words = copy[kind];

  async function confirm() {
    setError(null);
    let result: ManualStartActionResult;
    try {
      result = kind === 'questionnaire'
        ? await startQuestionnaireWithoutAiAction({ requestId: recordId })
        : await startAssessmentWithoutAiAction({ questionnaireId: recordId });
    } catch {
      result = { ok: false, formError: '' };
    }
    if (!result.ok) {
      const refusal = manualStartRefusal(kind, { ...(result.status !== undefined ? { status: result.status } : {}), ...(result.reason ? { reason: result.reason } : {}), ...(result.because ? { because: result.because } : {}) }, { assigneeName });
      if (refusal.kind === 'retryable') {
        setError(refusal.message);
        /* ConfirmDialog stays open when its confirm throws, so the analyst can confirm again where they are. */
        throw new Error('The start without AI did not reach Strapi');
      }
      setBlocked(refusal);
      setOpen(false);
      return;
    }
    setOpen(false);
    successToast(words.success);
    router.push(result.data.href);
  }

  const trigger = <Button data-print="hidden" type="button" variant="outline"><PenLine aria-hidden="true" />Start without AI</Button>;
  const description = <><span className="block">{manualStartReasonSentence(reason, policy)}</span><span className="mt-2 block">{words.body}</span></>;

  return <div className="grid justify-items-start gap-2">
    {policyReasons.has(reason) ? null : <p className="text-sm text-foreground-secondary">{words.failedRunLine}</p>}
    <ConfirmDialog confirmLabel="Start without AI" confirmVariant="default" description={description} errorMessage={error} onConfirm={confirm} onDismiss={() => setError(null)} onOpenChange={(next) => { setOpen(next); if (next) setBlocked(null); }} open={open} pendingLabel="Starting without AI…" title={words.title} trigger={trigger} />
    {blocked ? <Alert role="alert" variant="destructive"><AlertCircle aria-hidden="true" /><AlertDescription className="grid gap-2"><p>{blocked.message}</p>{blocked.refresh ? <RefreshPageButton /> : null}</AlertDescription></Alert> : null}
  </div>;
}
