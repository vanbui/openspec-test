import { ACTOR_IS_RISK_OWNER_COPY, aiDecisionRefusalCopy } from '@/lib/api/refusal-copy';
import type { ConflictReason } from '@/lib/api/conflict-reasons';

import { errorSummaryTitle } from './response-domain';

/*
 * Phase 17 (17-UI-SPEC §13; D-66): family U, the response stage's refusals, read from the served reason and status. Each
 * Server Action names its act and passes the names and numbers the sentence needs, which the page already knows: the
 * round, the assigned analyst and, for a release that is not ready, the outstanding readiness labels the action reads
 * again. A `field` refusal is the person's input to fix, a `blocked` one is resolved by a change elsewhere or a refresh,
 * and a `retryable` one offers Try again. A reason the family does not list reads its status row.
 */
export type ResponseStageRefusal = { message: string; kind: 'field' | 'blocked' | 'retryable' };

export type ResponseStageRefusalFacts = {
  /** The round the act concerns: the one a release would open, or the one being closed. */
  roundNumber?: number;
  /** The request's assigned Security Analyst, by display name; null when nobody holds the request. */
  assignedAnalystName?: string | null;
  /** The release-for-response requirements still outstanding, by label, each once, when the action could read them. */
  outstandingLabels?: readonly string[];
};

/* U1's sentence that U2 and U4 reuse ("with “this change”"); family K (U6) reads it too. */
const actorIsRiskOwner = ACTOR_IS_RISK_OWNER_COPY;
/* U2 reads ASSESSMENT_NOT_MUTABLE as U1's sentence with “this change” (executor decision, 17-15). */
const assessmentNotMutableChange = 'This assessment can no longer be changed, so this change can’t be made.';

/** An English list: `A`, `A and B`, `A, B and C`. */
function listed(items: readonly string[]): string {
  return items.length <= 1 ? items[0] ?? '' : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** The sentence and kind of a refused release for response (family U2, §3.2). */
export function releaseForResponseRefusal(failure: { status?: number; reason?: ConflictReason }, facts: ResponseStageRefusalFacts = {}): ResponseStageRefusal {
  const { status, reason } = failure;
  const blocked = (message: string): ResponseStageRefusal => ({ message, kind: 'blocked' });
  const fallback = 'This can’t be done in the assessment’s current state.';
  switch (reason) {
    case 'RELEASE_FOR_RESPONSE_NOT_READY':
      return blocked(facts.outstandingLabels && facts.outstandingLabels.length > 0
        ? `This assessment isn’t ready to release for response: ${listed(facts.outstandingLabels)}. The checklist shows what’s outstanding.`
        : fallback);
    case 'RESPONSE_ROUND_OPEN':
      return blocked(facts.roundNumber === undefined ? fallback : `Round ${facts.roundNumber.toLocaleString('en-AU')} is already open. Refresh the page to see it.`);
    case 'NOT_ASSIGNED_ANALYST':
      return blocked(facts.assignedAnalystName
        ? `Only ${facts.assignedAnalystName}, the Security Analyst assigned to this request, can release it for response.`
        : 'You can’t release this assessment for response.');
    case 'REQUEST_UNASSIGNED': return blocked('This request isn’t picked up. Pick it up, then release it for response.');
    case 'RESPONSE_ROUND_LIMIT': return blocked('This assessment has had as many response rounds as it can hold. Contact your administrator.');
    case 'ACTOR_IS_RISK_OWNER': return blocked(actorIsRiskOwner);
    case 'ASSESSMENT_NOT_MUTABLE': return blocked(assessmentNotMutableChange);
    default: break;
  }
  if (status === 400) return { message: 'Keep the message to 2,000 characters or fewer.', kind: 'field' };
  if (status === 403) return blocked('You can’t release this assessment for response.');
  /* Phase 10's locked assessment refusal. */
  if (status === 404) return blocked('This assessment is no longer available.');
  if (status === 409) return blocked(fallback);
  /* A network failure, a timeout or a 5xx. */
  return { message: 'We couldn’t release it for response. Try again.', kind: 'retryable' };
}

/** The person and round U1's sentences name. */
export type RiskOwnerRefusalFacts = { ownerName?: string | null; roundNumber?: number | null };

/** The sentence and kind of a refused nomination: the sheet, the risk form or `Make {name} risk owner` (family U1, §2). */
export function riskOwnerRefusal(failure: { status?: number; reason?: ConflictReason }, facts: RiskOwnerRefusalFacts = {}): ResponseStageRefusal {
  const { status, reason } = failure;
  const blocked = (message: string): ResponseStageRefusal => ({ message, kind: 'blocked' });
  const name = facts.ownerName ? facts.ownerName : 'This person';
  const fallback = 'Risk owners can’t change in this assessment’s current state.';
  switch (reason) {
    case 'OWNER_NOT_ELIGIBLE': return { message: `${name} can’t be named here. Choose someone else.`, kind: 'field' };
    case 'OWNER_IS_ASSIGNED_ANALYST': return { message: `${name} is the Security Analyst assigned to this request, so they can’t own its risks. Choose someone else.`, kind: 'field' };
    case 'RESPONSE_ROUND_OPEN':
      return blocked(facts.roundNumber ? `Round ${facts.roundNumber.toLocaleString('en-AU')} is open for responses, so risk owners can’t change until it’s closed.` : fallback);
    case 'ACTOR_IS_RISK_OWNER': return blocked(actorIsRiskOwner);
    case 'ASSESSMENT_NOT_MUTABLE': return blocked('This assessment can no longer be changed, so its risk owners stay as they are.');
    /* R1's sentence (16-UI-SPEC §13). */
    case 'RISK_WITHDRAWN': return blocked('This risk has been withdrawn, so it can’t be changed. Reinstate it to change it.');
    default: break;
  }
  if (status === 403) return blocked('You can’t set risk owners on this assessment.');
  if (status === 404) return blocked('These risks are no longer on this assessment. Refresh the page.');
  if (status === 400 || status === 409) return blocked(fallback);
  /* A network failure, a timeout or a 5xx. */
  return { message: 'We couldn’t set the risk owner. Try again.', kind: 'retryable' };
}

/**
 * The sentence and kind of a refused Close round (family U2, §4.2). U2 has no permission sentence for closing, so a 403
 * without a listed reason, and a 400, read the family's fallback (executor decision, 17-15).
 */
export function closeResponseRoundRefusal(failure: { status?: number; reason?: ConflictReason }, facts: ResponseStageRefusalFacts = {}): ResponseStageRefusal {
  const { status, reason } = failure;
  const blocked = (message: string): ResponseStageRefusal => ({ message, kind: 'blocked' });
  const fallback = 'This can’t be done in the assessment’s current state.';
  switch (reason) {
    case 'RESPONSE_ROUND_NOT_OPEN':
      return blocked(facts.roundNumber === undefined ? fallback : `Round ${facts.roundNumber.toLocaleString('en-AU')} is already closed. Refresh the page to see where it stands.`);
    case 'NOT_ASSIGNED_ANALYST':
      return blocked(facts.assignedAnalystName ? `Only ${facts.assignedAnalystName}, the Security Analyst assigned to this request, can close the round.` : fallback);
    case 'REQUEST_UNASSIGNED': return blocked('This request isn’t picked up. Pick it up, then release it for response.');
    case 'ACTOR_IS_RISK_OWNER': return blocked(actorIsRiskOwner);
    case 'ASSESSMENT_NOT_MUTABLE': return blocked(assessmentNotMutableChange);
    default: break;
  }
  /* Phase 10's locked assessment refusal. */
  if (status === 404) return blocked('This assessment is no longer available.');
  if (status === 400 || status === 403 || status === 409) return blocked(fallback);
  /* A network failure, a timeout or a 5xx. */
  return { message: 'We couldn’t close the round. Try again.', kind: 'retryable' };
}

/** The facts U4's sentences name: the open round, the Risk, and the reject or add the decision was. */
export type ResponseDecisionRefusalFacts = {
  roundNumber?: number | null;
  riskNumber?: string | null;
  /** The act refused, which picks §9.1's or §9.2's field error for a 400. */
  act?: 'add' | 'owner' | 'reject' | 'undo';
  /** The library control the decision names (an add, or the Undo of one). */
  controlLabel?: string | null;
  /** The person a proposed owner names, whom U1's sentences name. */
  ownerName?: string | null;
  /** What an Undo would take back, which picks U4's RESPONSE_DECISION_UNDO_UNAVAILABLE sentence. */
  undo?: 'control' | 'owner' | 'rejection';
};

/** §9.2's field error, which a 400 on a rejection reads. */
export const REJECT_REASON_REQUIRED = 'Give a reason for rejecting this proposal.';
/** §9.1's field errors. */
export const CONTROL_REQUIRED = 'Choose a control.';
export const CHANGE_REASON_REQUIRED = 'Say why you changed the proposal.';

/**
 * The sentence and kind of a refused decision on a response (family U4, §9). A reason the family does not list reads
 * its status row.
 */
export function responseDecisionRefusal(failure: { status?: number; reason?: ConflictReason }, facts: ResponseDecisionRefusalFacts = {}): ResponseStageRefusal {
  const { status, reason } = failure;
  const blocked = (message: string): ResponseStageRefusal => ({ message, kind: 'blocked' });
  const fallback = 'Your decision can’t be recorded in this assessment’s current state.';
  switch (reason) {
    case 'RESPONSE_ROUND_OPEN':
      return blocked(facts.roundNumber ? `Round ${facts.roundNumber.toLocaleString('en-AU')} is still open. Close it to decide the responses.` : fallback);
    case 'CONTROL_ALREADY_ON_RISK':
      /* §9.1's field error under Control, beside `Reject as already recorded`. */
      return facts.controlLabel && facts.riskNumber ? { message: `${facts.controlLabel} is already on ${facts.riskNumber}.`, kind: 'field' } : blocked(fallback);
    case 'RESPONSE_ITEM_DECIDED': return blocked('This proposal has already been decided. Refresh the page to see the decision.');
    case 'RESPONSE_DECISION_UNDO_UNAVAILABLE':
      if (facts.undo === 'control' && facts.controlLabel) return blocked(`${facts.controlLabel} has changed since it was added, so this can’t be undone here. Change it on the risk instead.`);
      if (facts.undo === 'owner' && facts.riskNumber) return blocked(`${facts.riskNumber}’s risk owner has changed since, so this can’t be undone here.`);
      return blocked('This decision can no longer be undone, because the assessment has moved on.');
    case 'RISK_WITHDRAWN':
      return blocked(facts.riskNumber ? `${facts.riskNumber} has been withdrawn, so its proposals closed without a decision.` : fallback);
    /* U1's sentences. */
    case 'OWNER_NOT_ELIGIBLE':
    case 'OWNER_IS_ASSIGNED_ANALYST':
    case 'ACTOR_IS_RISK_OWNER':
      return riskOwnerRefusal(failure, { ownerName: facts.ownerName ?? null });
    /* Family J's sentence (12-UI-SPEC §6.3). */
    case 'ASSESSMENT_NOT_MUTABLE': return blocked(aiDecisionRefusalCopy({ status: 409, reason }).text);
    default: break;
  }
  if (status === 400) {
    if (facts.act === 'reject') return { message: REJECT_REASON_REQUIRED, kind: 'field' };
    if (facts.act === 'add') return { message: CHANGE_REASON_REQUIRED, kind: 'field' };
    return blocked(fallback);
  }
  if (status === 403) return blocked('You can’t decide responses on this assessment.');
  if (status === 404) return blocked('These proposals couldn’t be found. Refresh the page.');
  if (status === 409) return blocked(fallback);
  /* A network failure, a timeout or a 5xx. */
  return { message: 'We couldn’t record your decision. Try again.', kind: 'retryable' };
}

/* ---- 17-17 (17-UI-SPEC §13 U3; D-31, D-35): the participant's own response ---- */

/** The facts U3's sentences name: the act refused and the round it concerns. */
export type MyResponseRefusalFacts = { act: 'save' | 'submit'; roundNumber?: number | null; issueCount?: number };

/** U3's 404, with `Go to My risk assessments`. */
export const RESPONSE_ASSESSMENT_GONE = 'This risk assessment is no longer available to you.';

/**
 * The sentence and kind of a refused save or submission of the participant's response (family U3, §6.4, §7.4). The
 * error summary reads RESPONSE_INCOMPLETE's issues; a 400 is the form's own values outside the contract, which the form
 * never sends (wireDraft), so it stops autosave with U3's save sentence rather than retrying (executor decision, 17-17).
 */
export function myResponseRefusal(failure: { status?: number; reason?: ConflictReason }, facts: MyResponseRefusalFacts): ResponseStageRefusal {
  const { status, reason } = failure;
  const blocked = (message: string): ResponseStageRefusal => ({ message, kind: 'blocked' });
  const round = facts.roundNumber ? facts.roundNumber.toLocaleString('en-AU') : null;
  const fallback = 'This can’t be done in the assessment’s current state.';
  switch (reason) {
    case 'RESPONSE_ROUND_NOT_OPEN':
      return blocked(round
        ? `Round ${round} has closed, so your response can’t be ${facts.act === 'save' ? 'saved' : 'submitted'}. Your draft is kept and comes back if another round opens.`
        : fallback);
    case 'RESPONSE_ALREADY_SUBMITTED':
      return blocked(round ? `You’ve already submitted your response to round ${round}. Refresh the page to see it.` : fallback);
    case 'RESPONSE_CHANGED': return blocked('Your response changed in another tab, so this change wasn’t saved. Refresh the page to continue from the latest version.');
    /* §6.4: the error summary, titled by how many items need attention. */
    case 'RESPONSE_INCOMPLETE': return { message: errorSummaryTitle(facts.issueCount ?? 1), kind: 'field' };
    case 'RESPONSE_NOT_PERMITTED': return blocked('You can respond only on the risks you own. Refresh the page to see them.');
    /* U1's sentences (WD-02): a proposed risk owner who holds the request is the person's input to fix. */
    case 'OWNER_NOT_ELIGIBLE':
    case 'OWNER_IS_ASSIGNED_ANALYST':
      return riskOwnerRefusal(failure);
    case 'NOT_A_PARTICIPANT': return blocked('Only the Requestor and the risk owners respond to this assessment.');
    default: break;
  }
  if (status === 404) return blocked(RESPONSE_ASSESSMENT_GONE);
  if (status === 403) return blocked('Only the Requestor and the risk owners respond to this assessment.');
  if (status === 400) return blocked('We couldn’t save your response. Your changes are kept here.');
  if (status === 409) return blocked(fallback);
  /* A network failure, a timeout or a 5xx. */
  return {
    message: facts.act === 'save' ? 'We couldn’t save your response. Your changes are kept here. Try again.' : 'We couldn’t submit your response. Try again.',
    kind: 'retryable',
  };
}
