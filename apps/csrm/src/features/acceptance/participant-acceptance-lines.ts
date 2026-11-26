import { englishList, formatCount } from '@/lib/copy/english';

import type { ParticipantAcceptanceRound, RiskDecisionView, ViewerDecisionAct } from '@/features/assessments/assessment-schema';

import { AUTHORITY_LABELS, type RiskAuthority } from './decision-record-model';
import type { ReturnedRoundOutcome } from './returned-round-lines';

/*
 * The participant page's acceptance lines (17.1-UI-SPEC §6.1 to §6.4; D-47 as amended by Orchestrator amendment 1): the
 * stage notices' counts, the AI notice, the participant round panel's lines and a risk card's authority line, worded from the
 * served round, review disclosure, decision states and the viewer's own acts. Zod-free and small, apart from the
 * analyst's acceptance-domain.ts, so the participant page's first load carries only these; the decider's form and the
 * record bar load on demand. Nothing here is authorisation: Strapi decides every act.
 */

/** A risk as the participant page's lines read it. */
export type ParticipantAcceptanceRisk = {
  /* 17.2-13 (§8): the risk and its decision rows, which round n+1's progress reads. */
  readonly documentId?: string;
  readonly decisions?: readonly RiskDecisionView[];
  readonly riskOwner: { readonly documentId: string; readonly displayName: string } | null;
  readonly executiveApprover?: { readonly documentId: string; readonly displayName: string } | null;
  readonly acceptanceState?: 'awaiting-owner' | 'awaiting-executive' | 'decided' | null;
  readonly viewerActs?: readonly ViewerDecisionAct[];
  readonly beingPrepared?: boolean;
};

const count = (value: number, one: string, many: string) => `${formatCount(value)} ${value === 1 ? one : many}`;

/** Whether the round the participant reads is open. */
export function acceptanceRoundOpen(round: ParticipantAcceptanceRound | null | undefined): boolean {
  return round !== null && round !== undefined && round.closedAt === null;
}

/** The people the undecided risks wait on, other than the viewer, each named once, as an English list (§6.1). */
export function stillDeciding(risks: readonly ParticipantAcceptanceRisk[]): { list: string; count: number } {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const risk of risks) {
    if ((risk.viewerActs ?? []).some((act) => act.pending)) continue;
    const person = risk.acceptanceState === 'awaiting-owner' ? risk.riskOwner : risk.acceptanceState === 'awaiting-executive' ? risk.executiveApprover ?? null : null;
    if (!person || seen.has(person.documentId)) continue;
    seen.add(person.documentId);
    names.push(person.displayName);
  }
  return { list: englishList(names), count: names.length };
}

/** 17.1-UI-SPEC Voice: the recommendation is always worded so it never reads as a decision (Pitfall 17). */
export function recommendationWords(action: 'Accept' | 'Treat'): string {
  return action === 'Accept' ? 'Recommends accepting' : 'Recommends treating';
}

/** §6.2: the AI notice while awaiting acceptance, from the served review disclosure. */
export function acceptanceAiNotice(review: { reviewed: boolean; peerApproved: boolean } | null | undefined): string {
  return `AI helped prepare the first draft of this assessment. A Security Analyst reviewed it${review?.peerApproved ? ', and a second Security Analyst approved it,' : ''} before asking for decisions.`;
}

/** §6.4: the Decision group's authority line, from the served authority. */
export function participantAuthorityLine(authority: RiskAuthority | null | undefined): string | null {
  if (!authority) return null;
  return `Authority: ${AUTHORITY_LABELS[authority.kind]} · Review within ${count(authority.reviewIntervalMonths, 'month', 'months')}`;
}

/** §6.4: the neutral tag on a risk the viewer approves. */
export function viewerApprovesRisk(risk: ParticipantAcceptanceRisk): boolean {
  return (risk.viewerActs ?? []).some((act) => act.part === 'executive-approver');
}

/** §6.4: the `Show` option while acts wait on the viewer. */
export function awaitingYourDecisionOption(pending: number): string {
  return `Awaiting your decision (${formatCount(pending)})`;
}

/** The risks with an act that waits on the viewer, which the `Show` option counts. */
export function awaitingYourDecision(risk: ParticipantAcceptanceRisk): boolean {
  return (risk.viewerActs ?? []).some((act) => act.pending);
}

export type ParticipantRoundPanelView =
  | { state: 'open'; title: string; progress: string; line: string | null; recorded: string | null }
  | { state: 'recalled'; title: string; recalledAt: string; reason: string | null; history: { number: number; openedAt: string; closedAt: string } }
  | { state: 'returned'; title: string; returnedAt: string; outcome: ReturnedRoundOutcome; history: { number: number; openedAt: string; closedAt: string } };

/**
 * §6.3: the participant form of the round panel, from the served round and the viewer's acts; null without a round. A
 * returned round (17.2-13; ruling 23) carries the served latest outcome, or the round's own facts read nameless, for the
 * lazily loaded panel to word with returnedRoundLines (returned-round-lines.ts; ruling 33 keeps its words off this
 * module, which the participant page's first load carries whole).
 */
export function participantRoundPanel(round: ParticipantAcceptanceRound | null | undefined, risks: readonly ParticipantAcceptanceRisk[], stage: string, latestOutcome?: (ReturnedRoundOutcome & { readonly outcome?: string }) | null): ParticipantRoundPanelView | null {
  if (!round || stage === 'released') return null;
  const n = formatCount(round.number);
  if (acceptanceRoundOpen(round)) {
    const active = risks.filter((risk) => !risk.beingPrepared);
    const yours = active.filter((risk) => (risk.viewerActs ?? []).length > 0);
    if (yours.length === 0) {
      const decided = active.filter((risk) => risk.acceptanceState === 'decided').length;
      return { state: 'open', title: `Acceptance round ${n} is open`, progress: `${formatCount(decided)} of ${count(active.length, 'risk', 'risks')} decided`, line: null, recorded: null };
    }
    const waiting = yours.filter((risk) => (risk.viewerActs ?? []).some((act) => act.pending)).length;
    return {
      state: 'open',
      title: `Acceptance round ${n}: your decisions`,
      progress: `${formatCount(yours.length - waiting)} of ${formatCount(yours.length)} of your ${yours.length === 1 ? 'risk' : 'risks'} decided`,
      line: waiting > 0 ? 'Prepare each decision on its risk, then record them together.' : null,
      recorded: waiting > 0 ? null : 'Your decisions are recorded. You can revise them until the assessment is released.',
    };
  }
  if (round.outcome === 'returned' && round.closedAt !== null) {
    const served = latestOutcome && latestOutcome.number === round.number && latestOutcome.outcome === 'returned' ? latestOutcome : null;
    return {
      state: 'returned',
      title: `Acceptance round ${n} returned`,
      returnedAt: round.closedAt,
      outcome: served ?? { number: round.number, closedAt: round.closedAt, closedByName: null, closedByParts: null, message: round.outcomeReason },
      history: { number: round.number, openedAt: round.openedAt, closedAt: round.closedAt },
    };
  }
  if (round.outcome !== 'recalled' || round.closedAt === null) return null;
  return {
    state: 'recalled',
    title: `Acceptance round ${n} recalled`,
    recalledAt: round.closedAt,
    reason: round.outcomeReason ? `Recalled: “${round.outcomeReason}”` : null,
    history: { number: round.number, openedAt: round.openedAt, closedAt: round.closedAt },
  };
}

/**
 * The viewer's acts in an open acceptance round as one phrase (17.1-UI-SPEC §11.1, §11.2): `Decide {k} {risk|risks}`,
 * `Approve {k} {decision|decisions}`, or both joined by `and`, `Decide {k} {risk|risks} and approve {k}
 * {decision|decisions}`, as Strapi's next action words them (code review WL-01). Home adds the full stop.
 */
export function decisionActsPhrase(decide: number, approve: number): string {
  const approveWords = `${formatCount(approve)} ${approve === 1 ? 'decision' : 'decisions'}`;
  if (decide === 0) return `Approve ${approveWords}`;
  const decideWords = `Decide ${formatCount(decide)} ${decide === 1 ? 'risk' : 'risks'}`;
  return approve === 0 ? decideWords : `${decideWords} and approve ${approveWords}`;
}

/**
 * The decision state the person awaited reads (17.1-UI-SPEC §1; code review WL-02): a risk owner's decision or proposal is
 * `awaiting-your-decision` (awaiting-owner's CircleDot); the executive approver's act keeps awaiting-executive's Stamp, as
 * `Awaiting your approval` on a High risk or `Awaiting your decision` on a Critical one.
 */
export function viewerDecisionStateOf(act: Pick<ViewerDecisionAct, 'act' | 'part'>): 'awaiting-your-decision' | 'awaiting-your-approval' | 'awaiting-your-exception-decision' {
  if (act.act === 'approve') return 'awaiting-your-approval';
  return act.part === 'executive-approver' ? 'awaiting-your-exception-decision' : 'awaiting-your-decision';
}
