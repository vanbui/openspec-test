import { formatCount } from '@/lib/copy/english';

import type { ReviewPerson } from '@/features/review/review-domain';

import type { ApproverOverlay, ApproverRisk } from './acceptance-domain';

/** 17.1-UI-SPEC §12 V2: naming an executive approver failed for no served reason (code review WL-03: one copy). */
export const APPROVER_NAMING_UNAVAILABLE = 'We couldn’t set the executive approver. Try again.';

/*
 * The few acceptance lines the analyst editor's statically loaded code renders (17.1-UI-SPEC §2.6, §5.2; D-16, D-23),
 * kept apart from acceptance-domain.ts so the editor's first load carries only these (17.1-14, ruling 30): every other
 * acceptance sentence is worded in acceptance-domain.ts, which only the bodies loaded on demand import. Zod-free;
 * acceptance-domain.ts re-exports these, so the domain stays the one place to find the module's copy.
 */

/** The part that names an analyst on an assessment's risks, so another Security Analyst edits it (§5.4; D-18). */
export type NamedAnalystPart = 'risk-owner' | 'executive-approver';

/**
 * §5.4 (17.1-PLAN-CHECK ruling 35): the viewer's named part from the served parts, `risk-owner` first, then
 * `executive-approver`, else none. Strapi refuses either with ACTOR_IS_RISK_OWNER or ACTOR_IS_EXECUTIVE_APPROVER;
 * withholding the edit controls is a courtesy.
 */
export function viewerNamedPart(parts: readonly string[]): NamedAnalystPart | null {
  if (parts.includes('risk-owner')) return 'risk-owner';
  if (parts.includes('executive-approver')) return 'executive-approver';
  return null;
}

/** §5.4's line for an analyst named on the assessment's risks, which replaces every withheld control. */
export function namedPartLine(part: NamedAnalystPart): string {
  return part === 'risk-owner'
    ? 'You’re a risk owner on this assessment, so another Security Analyst edits, reviews, submits and releases it. You can still read it, and decide your risks when asked.'
    : 'You’re an executive approver on this assessment, so another Security Analyst edits, reviews, submits and releases it. You can still read it, and decide your risks when asked.';
}

/** §5.2's lines in Identified Risks, AI proposals and Participants while acceptance round `n` is open. */
export function acceptancePausedLines(roundNumber: number): { risks: string; proposals: string; participants: string } {
  const n = formatCount(roundNumber);
  return {
    risks: `Editing is paused while acceptance round ${n} is open. Recall the round to edit.`,
    proposals: `Acceptance round ${n} is open, so the AI can’t be asked and proposals can’t be decided until you recall it.`,
    participants: `Risk owners and executive approvers can change once round ${n} is recalled.`,
  };
}

/** §5.2's `Show` option while a round is open. */
export function awaitingDecisionOption(awaiting: number): string {
  return `Awaiting a decision (${formatCount(awaiting)})`;
}

/** The decision state each Risk card shows (§1): who the risk waits on, by display name, or none. */
export function waitsOnName(state: 'awaiting-owner' | 'awaiting-executive' | 'decided' | null, people: { owner: string | null; executiveApprover: ReviewPerson | null }): string | null {
  if (state === 'awaiting-owner') return people.owner;
  if (state === 'awaiting-executive') return people.executiveApprover?.displayName ?? null;
  return null;
}

/** §2.6's not-eligible captions, from the page's facts; Strapi's eligibility rule still decides (D-16). */
export function approverNotEligible(person: { documentId: string }, facts: { riskOwnerIds: ReadonlySet<string>; assignedAnalystId: string | null; reviewerId: string | null; peerApproverId: string | null }): string | null {
  if (facts.riskOwnerIds.has(person.documentId)) return 'Risk owner of this risk - can’t approve it';
  if (person.documentId === facts.assignedAnalystId) return 'Assigned Security Analyst - can’t approve';
  if (person.documentId === facts.reviewerId) return 'Reviewed this assessment - can’t approve';
  if (person.documentId === facts.peerApproverId) return 'Peer approver - can’t approve';
  return null;
}

/** The risk's executive approver, the naming being applied first. */
export function approverOf(risk: ApproverRisk, overlay: ApproverOverlay | null): ReviewPerson | null {
  return overlay && Object.hasOwn(overlay, risk.documentId) ? overlay[risk.documentId] ?? null : risk.executiveApprover;
}

/** How many of the risks a person approves, with the naming being applied. */
export function approvesCount(personId: string, risks: readonly ApproverRisk[], overlay: ApproverOverlay | null): number {
  return risks.filter((risk) => approverOf(risk, overlay)?.documentId === personId).length;
}

/** §4's card line: `{k} {risk|risks} to approve`. */
export function approvesCardLine(risks: number): string {
  return `${formatCount(risks)} ${risks === 1 ? 'risk' : 'risks'} to approve`;
}

