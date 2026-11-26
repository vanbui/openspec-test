/*
 * The words of the bar's bulk acts (18-UI-SPEC §3.2, §3.7, pilot amendment 18; execution ruling E-9): withdrawing and
 * reinstating selected risks through Phase 16's batch operation, and confirming their AI-proposed values through Phase
 * 12's decision operation. One selected risk reads exactly as Phase 16's single-risk copy does (its domain's toasts); two
 * or more read amendment 18's plural forms. Pure and zod-free; only the table's on-demand bulk module imports it, so the
 * Risks route's first load carries none of it.
 */

import { alreadyCuratedToast, reinstateToast, undoneToast, withdrawToast, type CurationAct } from '@/features/risk-curation/risk-curation-domain';

const counted = (count: number): string => count.toLocaleString('en-AU');

/** 16-UI-SPEC :798: the sentence for a refusal that no single row names. */
export const NOT_IN_CURRENT_STATE = 'This change can’t be made in the assessment’s current state.';

export type CurationToast = { text: string; detail: string | null; undoable: boolean };

type Selected = { readonly documentId: string; readonly riskNumber: string };

/**
 * What the act's toast says, from the risks selected and the ones the act changed (`applied`): the rest were already in
 * the target state, so the analyst's reason was not recorded for them (FE3-04). With nothing changed there is no Undo.
 */
export function curationToast({ act, selected, applied }: { act: CurationAct; selected: readonly Selected[]; applied: readonly string[] }): CurationToast {
  const done = act === 'withdraw' ? 'withdrawn' : 'reinstated';
  const changed = selected.filter((risk) => applied.includes(risk.documentId));
  if (selected.length === 1) {
    const [risk] = selected;
    if (changed.length === 1) return { text: act === 'withdraw' ? withdrawToast(risk!.riskNumber) : reinstateToast(risk!.riskNumber), detail: null, undoable: true };
    return { text: alreadyCuratedToast(act, risk!.riskNumber), detail: null, undoable: false };
  }
  const k = changed.length;
  const already = selected.length - k;
  if (k === 0) return { text: `The ${counted(selected.length)} risks were already ${done}. Your reason wasn’t recorded.`, detail: null, undoable: false };
  return {
    text: `${counted(k)} ${k === 1 ? 'risk' : 'risks'} ${done}.`,
    detail: already === 0 ? null : `${counted(already)} ${already === 1 ? 'was' : 'were'} already ${done}, so your reason wasn’t recorded for ${already === 1 ? 'it' : 'them'}.`,
    undoable: true,
  };
}

/** What the toast says once the act's Undo succeeded; `act` is the act undone. */
export function curationUndoneToast(act: CurationAct, riskNumbers: readonly string[]): string {
  if (riskNumbers.length === 1) return undoneToast({ undone: act === 'withdraw' ? 'withdrawal' : 'reinstatement', riskNumber: riskNumbers[0]! });
  return act === 'withdraw'
    ? `Withdrawal undone. ${counted(riskNumbers.length)} risks are back in the assessment.`
    : `Reinstatement undone. ${counted(riskNumbers.length)} risks are withdrawn again.`;
}

/** A refused or failed act, as family R reads it for its kind. */
export type CurationRefusal = { readonly kind: string; readonly status?: number; readonly reason?: string; readonly message: string };

/**
 * A refusal's sentence. For one risk, family R's own. For several, family R speaks of one risk except for a refusal of the
 * act itself (403) and a reason that is too long, so every other refusal reads 16-UI-SPEC :798's fallback.
 */
export function curationRefusalMessage(failure: CurationRefusal, risks: number): string {
  if (risks === 1 || failure.kind === 'field' || failure.status === 403) return failure.message;
  return NOT_IN_CURRENT_STATE;
}

/** Amendment 18: `Confirm AI values ({a})`'s result. */
export function confirmAiToast(values: number): string {
  return `${counted(values)} AI ${values === 1 ? 'value' : 'values'} confirmed.`;
}
