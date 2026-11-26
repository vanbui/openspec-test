import { toast } from 'sonner';

import { successToast } from '@/components/ui/success-toast';
import { toastAction } from '@/components/ui/toast-action';

import { setExecutiveApproversAction } from './acceptance-actions';
import { APPROVER_NAMING_UNAVAILABLE } from './acceptance-lines';
import { alreadyApprovesToast, APPROVERS_RESTORED, approversSetToast, type ApproverOverlay, type ApproverRisk } from './acceptance-domain';
import type { ParticipantRow } from '@/features/responses/response-domain';

/*
 * 17.1-UI-SPEC §4's apply (D-15 to D-17; X-14), as 17 §2.2's: the server's answer confirms the approvers the page shows
 * at once with an Undo toast that sends the previous approvers back, says when nothing changed, or rolls back with
 * family V2's copy. Participants' naming hook keeps the page's state and loads this module with import() on its first
 * apply (17.1-14, ruling 30), so the editor's first load carries none of this work. Zod-free; Strapi decides who may be
 * named (D-16) and refuses the rest.
 */

type ApproverItem = { riskId: string; approverId: string | null };

/** What the hook gives the work: the page, the risks as served, and the page state the work changes. */
export type ApproverNamingContext = {
  assessmentId: string;
  requestId: string;
  risks: readonly ApproverRisk[];
  setOverlay: (overlay: ApproverOverlay | null) => void;
  setPending: (pending: boolean) => void;
  refresh: () => void;
};


function send(context: ApproverNamingContext, items: readonly ApproverItem[], approverName: string | null) {
  return setExecutiveApproversAction({
    assessmentId: context.assessmentId,
    requestId: context.requestId,
    items,
    approverName,
    riskNumbers: Object.fromEntries(context.risks.map((risk) => [risk.documentId, risk.riskNumber])),
  }).catch(() => null);
}

function refused(context: ApproverNamingContext, message: string, kind: string, retry: () => void) {
  toast.error(message, {
    duration: Infinity,
    action: kind === 'retryable' ? toastAction('Try again', retry) : toastAction('Refresh page', context.refresh),
  });
}

/** Undo: sends the previous approvers back, shown at once by name where the page knows them. */
export async function restoreApprovers(context: ApproverNamingContext, previous: readonly ApproverItem[]): Promise<void> {
  const people = new Map(context.risks.flatMap((risk) => (risk.executiveApprover ? [[risk.executiveApprover.documentId, risk.executiveApprover] as const] : [])));
  context.setOverlay(Object.fromEntries(previous.map((item) => [item.riskId, item.approverId === null ? null : people.get(item.approverId) ?? { documentId: item.approverId, displayName: 'Name not available' }])));
  context.setPending(true);
  const result = await send(context, previous, null);
  context.setPending(false);
  if (!result?.ok) {
    context.setOverlay(null);
    refused(context, result?.message ?? APPROVER_NAMING_UNAVAILABLE, result?.kind ?? 'retryable', () => { void restoreApprovers(context, previous); });
    return;
  }
  successToast(APPROVERS_RESTORED);
  context.refresh();
}

/** The apply after the page shows the approver at once: confirms it with Undo, says nothing changed, or rolls back. */
export async function nameApprovers(context: ApproverNamingContext, approver: { documentId: string; displayName: string }, riskIds: readonly string[], retry: () => void): Promise<void> {
  const result = await send(context, riskIds.map((riskId) => ({ riskId, approverId: approver.documentId })), approver.displayName);
  context.setPending(false);
  if (!result?.ok) {
    context.setOverlay(null);
    refused(context, result?.message ?? APPROVER_NAMING_UNAVAILABLE, result?.kind ?? 'retryable', retry);
    return;
  }
  const { applied: changed, unchanged } = result.data;
  if (changed.length === 0) {
    toast.info(alreadyApprovesToast(approver.displayName, unchanged.length));
  } else {
    const previous = changed.map((item) => ({ riskId: item.riskId, approverId: item.previousApproverId }));
    successToast(approversSetToast(approver.displayName, changed.length), { action: toastAction('Undo', () => { void restoreApprovers(context, previous); }) });
  }
  context.refresh();
}

/**
 * §4's table while an approver naming is pending (code review WL-04; 17.2-13 under 17.2-PLAN-CHECK ruling 9): a newly
 * named approver who is not yet a participant shows as a pending `Executive approver` row, as a newly named owner does;
 * the page's next read replaces it. It lives here, which Participants loads with import() once a naming is applied, so the
 * editor's first load carries none of it (the row can only appear after an apply).
 */
export function withNamedApprovers(rows: ParticipantRow[], overlay: ApproverOverlay | null): ParticipantRow[] {
  const known = new Set(rows.map((row) => row.documentId));
  const added = new Map<string, ParticipantRow>();
  for (const person of Object.values(overlay ?? {})) {
    if (person && !known.has(person.documentId)) added.set(person.documentId, { documentId: person.documentId, displayName: person.displayName, parts: ['executive-approver'], ownedRiskCount: 0, responseStatus: null, submittedAt: null, pending: true });
  }
  return added.size === 0 ? rows : [...rows, ...added.values()];
}
