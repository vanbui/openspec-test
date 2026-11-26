'use client';

/*
 * The bar's bulk acts (18-UI-SPEC §3.2, §3.7, pilot amendment 18; D-16; X-27; execution ruling E-9). `Withdraw {k}` and
 * `Reinstate {k}` take X-27's required reason in a popover anchored to the bar, then apply through Phase 16's batch
 * operation (16-11's actions) at once, with Undo and no confirmation. `Confirm AI values ({a})` confirms the selected
 * AI-proposed cells through Phase 12's decision operation, one decision per risk in one request, with Undo. The table
 * loads this module on demand, so the Risks route's first load carries none of it. Strapi decides every act: who may
 * act, the assessment's state, and G-1 (the analyst who raised the request is refused OWN_REQUEST).
 */

import type { RefObject } from 'react';
import { toast } from 'sonner';

import { successToast } from '@/components/ui/success-toast';
import { toastAction } from '@/components/ui/toast-action';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { decideAiProposalsAction } from '@/features/ai-assistance/ai-assistance-actions';
import { undoToastMessage } from '@/features/ai-assistance/ai-assistance-domain';
import { reinstateRisksAction, undoReinstatementAction, undoWithdrawalAction, withdrawRisksAction } from '@/features/risk-curation/risk-curation-actions';
import { curationRetryLine, decisionFailureTitle, type CurationAct, type RiskCurationFailure } from '@/features/risk-curation/risk-curation-domain';
import { riskDecisionRefusal } from '@/features/risk-curation/risk-curation-refusal-copy';
import { WithdrawRiskForm } from '@/features/risk-curation/withdraw-risk-form';
import { clearSessionDraft } from '@/lib/session-drafts/session-drafts';

import { confirmAiToast, curationRefusalMessage, curationToast, curationUndoneToast, NOT_IN_CURRENT_STATE } from './risk-table-bulk-copy';

export type BulkRisk = { readonly documentId: string; readonly riskNumber: string };

export type BulkCurationPopoverProps = {
  act: CurationAct;
  risks: readonly BulkRisk[];
  /** The bar, which the popover is anchored to. */
  anchor: RefObject<HTMLElement | null>;
  /** The open AI changes withdrawing closes; null when the count is not served (the analyst who raised the request). */
  openChanges: number | null;
  draftOwnerKey: string | null;
  /** The session key of a reason for several risks: the assessment. */
  draftId: string;
  initialReason?: string;
  error?: string | null;
  returnFocusTo: HTMLElement | null;
  onSubmit: (reason: string) => void;
  onKeep: () => void;
};

/** X-27's reason in a popover anchored to the bar: Phase 16's form, in amendment 18's words for several risks. */
export function BulkCurationPopover({ act, risks, anchor, openChanges, draftOwnerKey, draftId, initialReason, error = null, returnFocusTo, onSubmit, onKeep }: BulkCurationPopoverProps) {
  const [first] = risks;
  if (!first) return null;
  const single = risks.length === 1;
  /*
   * 18-REVIEW WG-20: focus goes back to the control that opened the popover, or, when it is gone (a refusal reopens the
   * popover after the selection collapsed and `Withdraw {k}` unmounted), to the grid's active cell, never to the page.
   */
  const target = returnFocusTo?.isConnected ? returnFocusTo : anchor.current?.parentElement?.querySelector<HTMLElement>('[data-grid-cell][tabindex="0"]') ?? returnFocusTo;
  return (
    <Popover onOpenChange={(open) => {
      if (open) return;
      onKeep();
      requestAnimationFrame(() => target?.focus());
    }} open>
      <PopoverAnchor virtualRef={anchor} />
      <PopoverContent
        align="start"
        className="w-[min(32rem,calc(100vw-2rem))] p-0"
        onCloseAutoFocus={(event) => event.preventDefault()}
        // The form moves focus to its reason itself (16 §6.1).
        onOpenAutoFocus={(event) => event.preventDefault()}
        side="top"
      >
        <WithdrawRiskForm
          count={risks.length}
          draftOwnerKey={draftOwnerKey}
          error={error}
          mode={act}
          onKeep={onKeep}
          onSubmit={onSubmit}
          openChanges={openChanges}
          returnFocusTo={target}
          riskId={single ? first.documentId : draftId}
          riskNumber={first.riskNumber}
          {...(initialReason === undefined ? {} : { initialReason })}
        />
      </PopoverContent>
    </Popover>
  );
}

/* A refusal that leaves the form nothing to reopen on: a risk is gone, or already where the act would put it (16 §6.1). */
const risksMoved = (failure: Pick<RiskCurationFailure, 'status' | 'reason'>): boolean =>
  failure.status === 404 || failure.reason === 'RISK_NOT_WITHDRAWN' || failure.reason === 'RISK_WITHDRAWN';

export type RunCurationInput = {
  act: CurationAct;
  assessmentId: string;
  risks: readonly BulkRisk[];
  reason: string;
  draftOwnerKey: string | null;
  draftId: string;
  /** The act was refused: reopen the form with the reason and this line, or, when the risks moved, read them again. */
  onRefused: (message: string, moved: boolean) => void;
  /** The act was recorded: read the risks again. */
  onChanged: () => void;
  /** Undo was recorded for these risks: read the risks again. */
  onUndone: (riskIds: readonly string[]) => void;
};

/** Withdraws or reinstates the risks with one reason, then toasts with Undo (16 §6.1, §6.2; amendment 18). */
export async function runCuration({ act, assessmentId, risks, reason, draftOwnerKey, draftId, onRefused, onChanged, onUndone }: RunCurationInput): Promise<void> {
  const riskIds = risks.map((risk) => risk.documentId);
  const send = act === 'withdraw' ? withdrawRisksAction : reinstateRisksAction;
  let result: Awaited<ReturnType<typeof send>>;
  try {
    result = await send({ assessmentId, riskIds, reason });
  } catch {
    onRefused(curationRefusalMessage({ kind: 'retryable', message: curationRetryLine(act) }, risks.length), false);
    return;
  }
  if (!result.ok) {
    onRefused(curationRefusalMessage(result, risks.length), risksMoved(result));
    return;
  }
  onChanged();
  const applied = result.data.applied;
  const copy = curationToast({ act, selected: risks, applied });
  if (!copy.undoable) {
    // Already where the act would put them: nothing was recorded, so the typed reason stays kept (FE3-04).
    toast.warning(copy.text, { duration: Infinity });
    return;
  }
  if (draftOwnerKey) clearSessionDraft(act === 'withdraw' ? 'risk-withdraw-reason' : 'risk-reinstate-reason', draftOwnerKey, risks.length === 1 ? risks[0]!.documentId : draftId);
  const changed = risks.filter((risk) => applied.includes(risk.documentId));
  const undo = async () => {
    const changedIds = changed.map((risk) => risk.documentId);
    const reverse = act === 'withdraw' ? undoWithdrawalAction : undoReinstatementAction;
    let answer: Awaited<ReturnType<typeof reverse>>;
    try {
      answer = await reverse({ assessmentId, riskIds: changedIds });
    } catch {
      toast.error(decisionFailureTitle('undo'), { description: curationRefusalMessage({ kind: 'retryable', message: curationRetryLine(act === 'withdraw' ? 'reinstate' : 'withdraw') }, changed.length), duration: Infinity });
      return;
    }
    if (!answer.ok) {
      toast.error(decisionFailureTitle('undo'), { description: curationRefusalMessage(answer, changed.length), duration: Infinity });
      return;
    }
    onUndone(changedIds);
    successToast(curationUndoneToast(act, changed.map((risk) => risk.riskNumber)));
  };
  successToast(copy.text, {
    action: toastAction('Undo', () => void undo()),
    ...(copy.detail ? { description: copy.detail } : {}),
  });
}

export type ConfirmAiInput = {
  assessmentId: string;
  /** The selected AI-proposed cells, by risk. */
  cells: readonly { riskId: string; fields: readonly string[] }[];
  riskNumberOf: (riskId: string) => string | null;
  /** Read the risks again once a decision is recorded. */
  onChanged: () => void;
};

/*
 * A refused decision: Phase 12's and Phase 16's field-decision sentence for its risk when one risk is decided, else
 * 16-UI-SPEC :798's fallback (amendment 18).
 */
function decisionRefusal(failure: { status?: number; reason?: string }, cells: ConfirmAiInput['cells'], riskNumberOf: ConfirmAiInput['riskNumberOf']): string {
  if (cells.length !== 1) return NOT_IN_CURRENT_STATE;
  const riskNumber = riskNumberOf(cells[0]!.riskId);
  return riskDecisionRefusal(failure as Parameters<typeof riskDecisionRefusal>[0], riskNumber ? { riskNumber } : {}).message;
}

/*
 * 18-REVIEW WG-09: the cells a confirmation is on its way for, and those just confirmed while its toast shows (the page
 * serves their new provenance meanwhile). A second press sends nothing for them, so no refusal follows the success; a
 * refusal or an Undo frees them at once.
 */
const confirming = new Map<string, object>();
/* How long just-confirmed cells stay held: the success toast's 5s (success-toast.ts's SUCCESS_TOAST_DURATION_MS). */
const CONFIRMED_HOLD_MS = 5_000;
const cellKey = (riskId: string, field: string) => `${riskId}\u0000${field}`;
/* Frees the cells one confirmation held, never a later confirmation's of the same cells. */
const release = (keys: readonly string[], press: object) => {
  for (const key of keys) if (confirming.get(key) === press) confirming.delete(key);
};

/** `Confirm AI values ({a})`: one decision per risk, in one request, then the toast with Undo (amendment 18; §13). */
export async function confirmAiValues({ assessmentId, cells: chosen, riskNumberOf, onChanged }: ConfirmAiInput): Promise<void> {
  const cells = chosen.flatMap((cell) => {
    const fields = cell.fields.filter((field) => !confirming.has(cellKey(cell.riskId, field)));
    return fields.length > 0 ? [{ riskId: cell.riskId, fields }] : [];
  });
  const total = cells.reduce((sum, cell) => sum + cell.fields.length, 0);
  if (total === 0) return;
  const keys = cells.flatMap((cell) => cell.fields.map((field) => cellKey(cell.riskId, field)));
  const press = {};
  for (const key of keys) confirming.set(key, press);
  const decide = async (action: 'accept' | 'restore') => {
    try {
      return await decideAiProposalsAction({
        assessmentId,
        decisions: cells.map((cell) => ({ target: { kind: 'risk' as const, riskId: cell.riskId }, action, fields: [...cell.fields] })),
      });
    } catch {
      return { ok: false as const, formError: '', kind: 'retryable' as const };
    }
  };
  const result = await decide('accept');
  if (!result.ok) {
    release(keys, press);
    toast.error(decisionRefusal(result, cells, riskNumberOf), { duration: Infinity });
    return;
  }
  setTimeout(() => release(keys, press), CONFIRMED_HOLD_MS);
  onChanged();
  successToast(confirmAiToast(total), {
    action: toastAction('Undo', () => void (async () => {
      const undone = await decide('restore');
      if (!undone.ok) {
        toast.error(decisionFailureTitle('undo'), { description: decisionRefusal(undone, cells, riskNumberOf), duration: Infinity });
        return;
      }
      release(keys, press);
      onChanged();
      successToast(undoToastMessage(total));
    })()),
  });
}
