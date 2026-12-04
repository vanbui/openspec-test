import type { ConflictReason } from './conflict-reasons';

/*
 * 20-UI-SPEC §15, family Y (pilot amendments 2 and 3): what a refused treatment act (Y1), analyst act (Y2) or decision
 * review (Y3) tells the person, with §4.5's stale-values alert. Every sentence is the contract's own. Family Y lives here,
 * not in refusal-copy.ts, because refusal-copy.ts loads in client modules on routes with fixed byte budgets (the Risks
 * route among them), so a family added there would ship on each of them; this is family X's form
 * (risk-table-refusal-copy.ts). Plain and zod-free, with no directive, importing no value from refusal-copy.ts. Every
 * refusal keeps typed input: nothing here clears anything.
 */

/** 10 §10.2's kinds: a field is fixed in its field, a blocked refusal by a change elsewhere. */
export type TreatmentRefusalKind = 'conflict' | 'field' | 'blocked' | 'retryable';
export type TreatmentRefusalAction = 'Refresh page' | 'Try again';
export type TreatmentRefusal = {
  readonly kind: TreatmentRefusalKind;
  readonly title?: string;
  readonly body: string;
  readonly action?: TreatmentRefusalAction;
};

export type TreatmentRefusalFailure = { readonly status?: number; readonly reason?: ConflictReason };

export type TreatmentRefusalContext = {
  /** The risk's number, for the sentences that name it. */
  readonly riskNumber?: string | null;
  /** The person named in a refusal: the refused treatment owner, or the reviewer allowed to review. */
  readonly name?: string | null;
  /** The part the sentence names: the analyst's own part (Y2) or the allowed reviewer's (Y3). */
  readonly part?: string | null;
  /** The assessment's number, for an old path's ASSESSMENT_NOT_MUTABLE (Y2). */
  readonly assessmentNumber?: string | null;
  /** The date a decision review opens (Y3's REVIEW_NOT_DUE), already formatted. */
  readonly reviewOpensOn?: string | null;
};

/* ---- Y1. Treatment acts ---- */

export const TREATMENT_EVIDENCE_REQUIRED_FIELD = 'Write what shows the treatment is done.';
export const TREATMENT_REASON_REQUIRED_FIELD = 'Write why you’re making this change.';
export const TREATMENT_REASON_TOO_LONG_FIELD = 'Keep this to 500 characters or fewer.';
export const TREATMENT_NETWORK_FAILURE = 'We couldn’t save that. Your input is kept. Try again.';
/** Family O's `ATTACHMENTS_CLOSED`, as evidence reads it. */
export const EVIDENCE_CLOSED = 'Evidence closed when this risk was closed, so this file can’t change.';

/** §4.5: the stale-values alert above a form's actions. */
export function treatmentChangedAlert(riskNumber: string): TreatmentRefusal {
  return {
    kind: 'conflict',
    title: `${riskNumber} changed since you opened this`,
    body: 'Someone else updated it. The current values are shown and your input is kept. Check it, then try again.',
  };
}

/** Y1's field sentence for a refused treatment owner. */
export function ownerNotEligibleField(name: string): string {
  return `${name} can’t be the treatment owner. Choose someone else.`;
}

/** Y1's 404 inside a form. */
export function riskNoLongerAvailable(riskNumber: string): string {
  return `${riskNumber} is no longer available to you.`;
}

/** Y1 and Y2's blocked sentences that need no context. */
const BLOCKED: Readonly<Partial<Record<ConflictReason, TreatmentRefusal>>> = Object.freeze({
  TREATMENT_FIELD_NOT_PERMITTED: { kind: 'blocked', body: 'Only the risk owner or a Security Analyst can change the resolve date, plan or treatment owner.' },
  TREATMENT_ACT_NOT_PERMITTED: { kind: 'blocked', body: 'Only the treatment owner, the risk owner or a Security Analyst can update this treatment.' },
  TREATMENT_NOT_TRACKED: { kind: 'blocked', body: 'This risk was accepted, so it has no treatment to update.', action: 'Refresh page' },
  RISK_NOT_RELEASED: { kind: 'blocked', body: 'This risk isn’t released yet, so its treatment can’t be tracked. Its treatment is still a recommendation.' },
  NOT_RISK_PERSON: { kind: 'blocked', body: 'You don’t have a part on this risk, so you can’t track it.' },
  ATTACHMENTS_CLOSED: { kind: 'blocked', body: EVIDENCE_CLOSED },
  OWN_REQUEST: { kind: 'blocked', body: 'You raised this request, so another Security Analyst reviews and closes its risks.' },
  REVIEW_AUTHORITY_MISSING: { kind: 'blocked', body: 'No one can review this risk until a Security Analyst reassesses it.' },
});

const ANALYST_PART_REASONS: ReadonlySet<ConflictReason> = new Set(['ACTOR_IS_RISK_OWNER', 'ACTOR_IS_EXECUTIVE_APPROVER', 'ACTOR_IS_TREATMENT_OWNER']);

/**
 * Phase 16 R1's and Phase 10's approved fallback, as family X repeats it word for word, for a refusal family Y has no row
 * for: it never asks for a reload or a retry.
 */
const NOT_IN_CURRENT_STATE = 'This change can’t be made in the assessment’s current state.';

/**
 * The sentence a refused act shows, by its reason: Y1 to Y3's rows, §4.5 for a stale base, the not-found sentence for a
 * 404, the retryable sentence for a failure with no status or a 5xx. A row that needs a fact the context lacks reads the
 * current-state fallback rather than a sentence with a gap.
 */
export function treatmentRefusal(failure: TreatmentRefusalFailure, context: TreatmentRefusalContext = {}): TreatmentRefusal {
  const { status, reason } = failure;
  if (status === undefined || status >= 500) return { kind: 'retryable', body: TREATMENT_NETWORK_FAILURE, action: 'Try again' };
  if (status === 404) {
    return { kind: 'blocked', body: context.riskNumber ? riskNoLongerAvailable(context.riskNumber) : NOT_IN_CURRENT_STATE };
  }
  if (reason === undefined) return { kind: 'blocked', body: NOT_IN_CURRENT_STATE };
  if (reason === 'TREATMENT_EVIDENCE_REQUIRED') return { kind: 'field', body: TREATMENT_EVIDENCE_REQUIRED_FIELD };
  if (reason === 'TREATMENT_CHANGED') return context.riskNumber ? treatmentChangedAlert(context.riskNumber) : { kind: 'conflict', body: NOT_IN_CURRENT_STATE };
  if (reason === 'OWNER_NOT_ELIGIBLE') return { kind: 'field', body: context.name ? ownerNotEligibleField(context.name) : NOT_IN_CURRENT_STATE };
  if (reason === 'RISK_CLOSED') {
    return context.riskNumber
      ? { kind: 'blocked', body: `${context.riskNumber} was closed, so it can’t change. A Security Analyst can reopen it.`, action: 'Refresh page' }
      : { kind: 'blocked', body: NOT_IN_CURRENT_STATE };
  }
  if (ANALYST_PART_REASONS.has(reason)) {
    return { kind: 'blocked', body: context.part ? `You’re the ${context.part} on this risk, so another Security Analyst reviews and closes it.` : NOT_IN_CURRENT_STATE };
  }
  if (reason === 'ASSESSMENT_NOT_MUTABLE') {
    return { kind: 'blocked', body: context.assessmentNumber ? `${context.assessmentNumber} is released. Change this risk from the Risk register.` : NOT_IN_CURRENT_STATE };
  }
  if (reason === 'REVIEW_NOT_DUE') {
    return { kind: 'blocked', body: context.reviewOpensOn ? `You can review this acceptance from ${context.reviewOpensOn}.` : NOT_IN_CURRENT_STATE };
  }
  if (reason === 'DECISION_NOT_PERMITTED') {
    return { kind: 'blocked', body: context.name && context.part ? `Only ${context.name}, as ${context.part}, can review this acceptance.` : NOT_IN_CURRENT_STATE };
  }
  return BLOCKED[reason] ?? { kind: 'blocked', body: NOT_IN_CURRENT_STATE };
}

/* ---- Y2 and Y3's field sentences ---- */

export const CLOSING_REASON_REQUIRED_FIELD = 'Write why you’re closing this risk.';
export const REOPENING_REASON_REQUIRED_FIELD = 'Write why you’re reopening this risk.';
export const ACCEPTANCE_STANDS_RATIONALE_FIELD = 'Write why the acceptance still stands.';
export const ACCEPTANCE_NO_LONGER_STANDS_RATIONALE_FIELD = 'Write why it no longer stands.';
