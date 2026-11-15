import type { ResponseItem, ResponseItemDecision, RiskResponseEntry } from './response-domain';

/*
 * The submitted responses' and the analyst's decisions' sentences (17-UI-SPEC §8, §9; D-36, D-38, D-39, D-73), worded
 * once here. Zod-free and client-safe: only the on-demand `Responses` items and the decision form load it, so the
 * editor's first load does not carry it (D-72). Nothing here is authorisation: Strapi decides every act (17-13).
 */

const formatCount = (count: number): string => count.toLocaleString('en-AU');

/* The calendar date as the released Risk reads one (released-risk-details.ts's formatter): `15 December 2026`. */
const calendarDate = new Intl.DateTimeFormat('en-AU', { dateStyle: 'long', timeZone: 'UTC' });
/** A calendar date (`YYYY-MM-DD`) in the long form, `15 December 2026` (§8.1; voice rules). */
export const formatCalendarDate = (value: string): string => calendarDate.format(new Date(value));

/** §8.1's eyebrow of an item. */
export function itemEyebrow(kind: ResponseItem['kind']): string {
  if (kind === 'proposed-control') return 'Proposed mitigation control';
  if (kind === 'proposed-owner') return 'Proposed risk owner';
  return 'Comment';
}

/** §8.1's subject: the control title, the proposed person's name, or none for a comment. */
export function itemSubject(item: ResponseItem): string | null {
  if (item.kind === 'proposed-control') return item.title;
  if (item.kind === 'proposed-owner') return item.owner?.displayName ?? null;
  return null;
}

/** §8.1's control line: `Existing` or `Planned` · `Owner: {name}` · `Due {date}` (Planned only). */
export function controlLine(item: ResponseItem): string {
  return [
    item.controlStatus,
    item.owner ? `Owner: ${item.owner.displayName}` : null,
    item.controlStatus === 'Planned' && item.dueDate ? `Due ${formatCalendarDate(item.dueDate)}` : null,
  ].filter((part) => part !== null).join(' · ');
}

/** `Reason: “{reason}”`, the owner proposal's content and a decision's reason. */
export function quotedReason(reason: string): string {
  return `Reason: “${reason}”`;
}

/** §8.1's attribution before the instant: `{name} · {part} · Round {n} · `. A former participant reads `Former risk owner`. */
export function attributionPrefix(entry: Pick<RiskResponseEntry, 'responder' | 'parts' | 'former' | 'roundNumber'>): string {
  const part = entry.former
    ? 'Former risk owner'
    : [entry.parts.includes('requestor') ? 'Requestor' : null, entry.parts.includes('risk-owner') ? 'Risk owner' : null].filter((value) => value !== null).join(' · ');
  return [entry.responder.displayName, part, `Round ${formatCount(entry.roundNumber)}`].filter(Boolean).join(' · ') + ' · ';
}

/** A proposal (a proposed control or owner), which takes a decision; a comment never does. */
export const isProposal = (item: ResponseItem): boolean => item.kind !== 'comment';

/** A proposal no decision has been recorded on. */
export const isUndecided = (item: ResponseItem): boolean => isProposal(item) && item.decision === null;

/** §8.2's note title of a decided item. */
export function decisionNoteTitle(item: ResponseItem, decision: ResponseItemDecision): string {
  if (decision.decision === 'lapsed') return 'Closed without a decision';
  if (decision.decision === 'rejected') return 'Rejected';
  if (item.kind === 'proposed-owner') return `${item.owner?.displayName ?? 'The proposed person'} made risk owner`;
  return `Added as ${decision.controlLabel ?? item.title ?? 'a mitigation control'}`;
}

/** §8.2's names of the values an analyst changed while adding a control (the add form's field labels). */
const changedFieldNames: Readonly<Record<ResponseItemDecision['changed'][number], string>> = {
  controlStatus: 'status',
  ownerId: 'control owner',
  dueDate: 'due date',
  evidence: 'evidence',
};

/** An English list: `A`, `A and B`, `A, B and C`. */
function listed(items: readonly string[]): string {
  return items.length <= 1 ? items[0] ?? '' : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** §8.2's second line of an added control the analyst changed: `Changed: {fields}. Reason: “{reason}”`. */
export function changedLine(decision: ResponseItemDecision): string | null {
  if (decision.decision !== 'accepted' || decision.changed.length === 0) return null;
  const fields = `Changed: ${listed(decision.changed.map((field) => changedFieldNames[field]))}.`;
  return decision.reason ? `${fields} ${quotedReason(decision.reason)}` : fields;
}

/* ---- §9: the actions, the forms and the toasts ---- */

/** §9.3's success toasts. */
export const addedToast = (label: string, riskNumber: string): string => `${label} added to ${riskNumber}.`;
export const PROPOSAL_REJECTED = 'Proposal rejected.';

/** §9.3's toasts after Undo. */
export const ADD_UNDONE = 'Undone. The proposal is awaiting your decision again.';
export const REJECTION_UNDONE = 'Rejection undone. The proposal is awaiting your decision again.';

/** §9.3's failure titles. */
export const CONTROL_NOT_ADDED = 'Control not added';
export const PROPOSAL_NOT_REJECTED = 'Proposal not rejected';
export const RISK_OWNER_NOT_CHANGED = 'Risk owner not changed';
export const PROPOSALS_NOT_REJECTED = 'Proposals not rejected';

/** §9.3's owner toasts. */
export const ownerMadeToast = (name: string, riskNumber: string): string => `${name} is now the risk owner of ${riskNumber}.`;
export const ownerUndoneToast = (previous: string, riskNumber: string): string => `Undone. ${previous} owns ${riskNumber} again.`;

/** §9.3's group toasts (Reject remaining, offered for two or more, so always plural). */
export const proposalsRejectedToast = (count: number): string => `${formatCount(count)} proposals rejected.`;
export const REJECTIONS_UNDONE = 'Rejections undone.';

/** A decision's reason holds at most 500 characters (ResponseDecision). */
const DECISION_REASON_MAX_LENGTH = 500;
const ALREADY_RECORDED_LEAD = 'Already recorded as ';

/**
 * §9.1: the reason `Reject as already recorded` sends. A control label may run to 520 characters, so a label that would
 * take the reason past 500 is shortened with an ellipsis (WD-08), never refused as a missing reason.
 */
export function alreadyRecordedReason(label: string): string {
  const room = DECISION_REASON_MAX_LENGTH - ALREADY_RECORDED_LEAD.length - 1;
  const named = label.length <= room ? label : `${Array.from(label.slice(0, room - 1)).join('').trimEnd()}…`;
  return `${ALREADY_RECORDED_LEAD}${named}.`;
}
/** §9.1's field error under Control. */
export const alreadyOnRiskError = (label: string, riskNumber: string): string => `${label} is already on ${riskNumber}.`;

/*
 * Amendment 1's `Discard text` toasts, in Phase 13 §9.4's form (`Note text discarded.`, `Note text restored.`) for text
 * that is not a note (derived copy, recorded for the pilot's approval, 17-16).
 */
export const TEXT_DISCARDED = 'Text discarded.';
export const TEXT_RESTORED = 'Text restored.';

/** The proposal's values the add form starts from (§9.1: prefilled with the proposal). */
export type AddFormValues = {
  readonly controlStatus: 'Existing' | 'Planned';
  readonly ownerId: string | null;
  readonly dueDate: string;
  readonly evidence: string;
};

export function proposedValues(item: ResponseItem): AddFormValues {
  return {
    controlStatus: item.controlStatus ?? 'Existing',
    ownerId: item.owner?.documentId ?? null,
    dueDate: item.dueDate ?? '',
    evidence: item.evidence ?? '',
  };
}

/** Whether any proposed value differs, so `Reason for changes` is required (§9.1). */
export function proposalChanged(item: ResponseItem, values: AddFormValues): boolean {
  const proposed = proposedValues(item);
  return proposed.controlStatus !== values.controlStatus
    || proposed.ownerId !== values.ownerId
    || (values.controlStatus === 'Planned' && proposed.dueDate !== values.dueDate)
    || proposed.evidence.trim() !== values.evidence.trim();
}

/* ---- The decisions' shared state: `Responses` holds it, the decision form acts on it (§9.3; D-39, D-70) ---- */

/** A decision applied on the page ahead of the page's next read; null takes an item back to undecided (Undo). */
export type AppliedDecision = ResponseItemDecision | null;

/**
 * What the decision form asks of its `Responses` list: show a decision at once at the pending opacity (`apply`), keep it
 * once the server agrees (`settle`), take it back on a refusal (`rollback`), move focus as 16 §5.5 says (`focusAfter`),
 * and read the rounds again (`changed`). `refuseUndo` puts U4's sentence on a decision note whose Undo was refused.
 */
export type DecisionStore = {
  readonly apply: (itemIds: readonly string[], decision: AppliedDecision) => void;
  readonly settle: (itemIds: readonly string[], decision: AppliedDecision) => void;
  readonly rollback: (itemIds: readonly string[]) => void;
  readonly focusAfter: (itemIds: readonly string[]) => void;
  readonly changed: () => void;
  readonly refuseUndo: (itemId: string, message: string | null) => void;
};

/** A decision as the page shows it until the next read: by the viewer, now. */
export function appliedDecision(
  decision: Exclude<ResponseItemDecision['decision'], 'lapsed'>,
  viewer: { readonly documentId: string; readonly displayName: string } | null,
  facts: Partial<Pick<ResponseItemDecision, 'reason' | 'changed' | 'controlImplementationId' | 'controlLabel' | 'previousOwner'>> = {},
): ResponseItemDecision {
  return {
    decision,
    reason: facts.reason ?? null,
    decidedBy: viewer,
    decidedAt: new Date().toISOString(),
    changed: facts.changed ?? [],
    controlImplementationId: facts.controlImplementationId ?? null,
    controlLabel: facts.controlLabel ?? null,
    previousOwner: facts.previousOwner ?? null,
  };
}
