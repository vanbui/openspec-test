import type { ParticipantRiskListItem, RiskDecisionView } from '@/features/assessments/assessment-schema';

/*
 * Phase 17.1 (D-51, D-52, D-64; X-45; 17.1-UI-SPEC §8, §9): what a risk's decision record shows, from the decision rows
 * Strapi serves (RiskDecisionView) and the authority its rating needs (RiskAuthority). Pure and zod-free: the released
 * view, the A4 report, the editor's released view and the Risk Register's risk detail read the same record.
 *
 * The web computes no authority, interval, date or threshold (D-58): the authority, each review date and each decider's
 * part are the served rows' own. It only reads which served rows still stand, by the rows' own links (supersedesId,
 * voidsIds, approvesId), exactly as Strapi's standingActs does, so a released record shows the acts it was released
 * with and the history behind them.
 */

/** RiskAuthority: what the risk's residual rating needs under the appetite in force. */
export type RiskAuthority = NonNullable<ParticipantRiskListItem['authority']>;
export type AuthorityKind = RiskAuthority['kind'];

/** A risk's decision facts as both details and the register serve them: its authority and its rows, oldest first. */
export type DecisionBlock = {
  readonly authority: RiskAuthority | null;
  readonly decisions: readonly RiskDecisionView[];
};

/** The record's current decision: the act with the choice, the approval behind it (High) and the completing review date. */
export type CurrentDecision = {
  readonly decision: RiskDecisionView;
  readonly approval: RiskDecisionView | null;
  readonly authority: AuthorityKind;
  readonly reviewDate: string | null;
  readonly exception: boolean;
};

/** 17.1-UI-SPEC "Voice": the authority labels. */
export const AUTHORITY_LABELS: Readonly<Record<AuthorityKind, string>> = Object.freeze({
  'risk-owner': 'Risk owner',
  'risk-owner-with-executive-approval': 'Risk owner, approved by the executive approver',
  'executive-exception': 'Executive approver, as a time-limited exception',
});

/** The decider parts, as the record names them. */
export const PART_LABELS: Readonly<Record<NonNullable<RiskDecisionView['part']>, string>> = Object.freeze({
  'risk-owner': 'Risk owner',
  'executive-approver': 'Executive approver',
});

const AUTHORITY_KINDS = new Set<string>(Object.keys(AUTHORITY_LABELS));

function authorityKindOf(value: unknown): AuthorityKind | null {
  return typeof value === 'string' && AUTHORITY_KINDS.has(value) ? value as AuthorityKind : null;
}

/**
 * The rows that still stand, in their order: every non-void row no other row supersedes and no void row names, and an
 * approval only while the decision it approves stands (Strapi's standingActs, by the served links).
 */
export function standingRows(rows: readonly RiskDecisionView[]): RiskDecisionView[] {
  const superseded = new Set<string>();
  const voided = new Set<string>();
  for (const row of rows) {
    if (row.supersedesId !== null) superseded.add(row.supersedesId);
    if (row.act === 'void') for (const id of row.voidsIds) voided.add(id);
  }
  const candidates = rows.filter((row) => row.act !== 'void' && !superseded.has(row.id) && !voided.has(row.id));
  const ids = new Set(candidates.map((row) => row.id));
  return candidates.filter((row) => row.act !== 'approve' || (row.approvesId !== null && ids.has(row.approvesId)));
}

/**
 * The current decision of a decision block, or null while the authority's sequence is incomplete (or with no rows):
 * the risk owner's decide (Low, Moderate), the owner's decide with the executive approver's approval of it (High), or
 * the executive approver's decide as a time-limited exception (Critical). The authority is the completing row's own.
 */
export function currentDecisionOf(block: DecisionBlock): CurrentDecision | null {
  const standing = standingRows(block.decisions);
  const latest = (part: 'risk-owner' | 'executive-approver', act: 'decide' | 'approve') => standing.filter((row) => row.part === part && row.act === act).at(-1) ?? null;
  const ownerDecide = latest('risk-owner', 'decide');
  const executiveDecide = latest('executive-approver', 'decide');
  const kind = authorityKindOf((executiveDecide ?? ownerDecide)?.authority) ?? block.authority?.kind ?? null;
  if (kind === 'executive-exception') {
    if (!executiveDecide || executiveDecide.choice === null) return null;
    return { decision: executiveDecide, approval: null, authority: kind, reviewDate: executiveDecide.reviewDate, exception: true };
  }
  if (!ownerDecide || ownerDecide.choice === null || kind === null) return null;
  if (kind === 'risk-owner-with-executive-approval') {
    const approval = standing.filter((row) => row.act === 'approve' && row.approvesId === ownerDecide.id).at(-1) ?? null;
    if (!approval) return null;
    return { decision: ownerDecide, approval, authority: kind, reviewDate: approval.reviewDate ?? ownerDecide.reviewDate, exception: false };
  }
  return { decision: ownerDecide, approval: null, authority: kind, reviewDate: ownerDecide.reviewDate, exception: false };
}

/** The history behind the current decision: every row the decision group does not show, newest first. */
export function decisionTrailOf(block: DecisionBlock, current: CurrentDecision | null = currentDecisionOf(block)): RiskDecisionView[] {
  const shown = new Set([current?.decision.id, current?.approval?.id].filter((id): id is string => typeof id === 'string'));
  return block.decisions.filter((row) => !shown.has(row.id)).reverse();
}

/** 17.1-UI-SPEC §8: an entry's label. The approved owner is named from the row the approval approves. */
export function decisionEntryLabel(row: RiskDecisionView, rows: readonly RiskDecisionView[]): string {
  if (row.act === 'void') return 'Voided';
  const choice = row.choice ?? 'Not recorded';
  if (row.act === 'propose') return `Proposed: ${choice}`;
  if (row.act === 'approve') {
    const owner = rows.find((candidate) => candidate.id === row.approvesId)?.actor?.displayName ?? 'the risk owner';
    return `Approved ${owner}’s decision`;
  }
  if (authorityKindOf(row.authority) === 'executive-exception' && row.part === 'executive-approver') return `Decided as an exception: ${choice}`;
  return `Decided: ${choice}`;
}

/** The revision that replaced `row`, or null when no row supersedes it. */
export function replacingRevisionOf(row: RiskDecisionView, rows: readonly RiskDecisionView[]): number | null {
  const replacing = rows.find((candidate) => candidate.supersedesId === row.id);
  return replacing ? replacing.revision ?? null : null;
}

/** True when a released block has rows but no current decision of its own: a release before this flow (D-51). */
export function hasCurrentDecision(block: DecisionBlock | null | undefined): boolean {
  return block !== null && block !== undefined && currentDecisionOf(block) !== null;
}

/**
 * A released assessment released before risk owners recorded decisions in CSRM (D-51; 17.1-UI-SPEC §9): every risk's
 * decision block is known and none holds a current decision. Unknown blocks (a read that carries none) say nothing.
 */
export function releasedBeforeDecisions(risks: readonly { readonly decision?: DecisionBlock | null }[]): boolean {
  if (risks.length === 0) return false;
  return risks.every((risk) => risk.decision !== undefined && !hasCurrentDecision(risk.decision));
}

export type DecisionCounts = { readonly accepted: number; readonly treated: number; readonly exceptions: number };

/** The report overview's counts over the risks' current decisions, or null when no risk holds one (a legacy release). */
export function decisionCountsOf(blocks: readonly (DecisionBlock | null | undefined)[]): DecisionCounts | null {
  const current = blocks.map((block) => (block ? currentDecisionOf(block) : null)).filter((entry): entry is CurrentDecision => entry !== null);
  if (current.length === 0) return null;
  return {
    accepted: current.filter((entry) => entry.decision.choice === 'Accept').length,
    treated: current.filter((entry) => entry.decision.choice === 'Treat').length,
    exceptions: current.filter((entry) => entry.exception).length,
  };
}

const counts = new Intl.NumberFormat('en-AU');

/** 17.1-UI-SPEC §9: `Decisions: {a} accepted · {t} treated · {x} {exception|exceptions}`. */
export function decisionCountsLine(value: DecisionCounts): string {
  return `Decisions: ${counts.format(value.accepted)} accepted · ${counts.format(value.treated)} treated · ${counts.format(value.exceptions)} ${value.exceptions === 1 ? 'exception' : 'exceptions'}`;
}
