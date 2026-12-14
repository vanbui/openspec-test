import type { ParticipantRiskListItem, RiskDecisionView, ViewerDecisionAct } from '@/features/assessments/assessment-schema';
import type { AcceptanceRound, AcceptanceRoundSummary, ReviewPerson } from '@/features/review/review-domain';
import { formatCount } from '@/lib/copy/english';

import { approverOf } from './acceptance-lines';
import { AUTHORITY_LABELS, currentDecisionOf, decisionCountsOf, standingRows, type DecisionBlock, type RiskAuthority } from './decision-record-model';
import type { ReturnedRoundOutcome } from './returned-round-lines';

/** RiskRecommendation: the Security Analyst's recommendation a decider's form is pre-filled from (D-20, D-34). */
export type RiskRecommendation = NonNullable<ParticipantRiskListItem['recommendation']>;

/* The few lines the editor's statically loaded code renders live in acceptance-lines.ts (17.1-14, ruling 30). */
export { acceptancePausedLines, approverNotEligible, approverOf, approvesCardLine, approvesCount, awaitingDecisionOption, namedPartLine, viewerNamedPart, waitsOnName } from './acceptance-lines';
export type { NamedAnalystPart } from './acceptance-lines';

/*
 * The analyst's acceptance surfaces (17.1-UI-SPEC §2.2, §4, §5; D-15 to D-17, D-22 to D-25, D-40 to D-42; X-46, X-47),
 * worded once here from the served round summary, each risk's decision rows and its decision outlook. Zod-free and
 * client-safe: the round panel, which the editor loads with next/dynamic, and the editor's paused state render from it.
 * Who may act comes from the served `actions`; nothing here is authorisation, and Strapi re-checks every act.
 */

/** AcceptanceView (D-22, D-47 as amended): every acceptance round, newest first, and every risk decision, oldest first. */
export type AcceptanceView = { rounds: AcceptanceRound[]; decisions: RiskDecisionView[] };

/** A refused acceptance act: its kind, family V sentence, and the closed reason and status it came from. */
export type AcceptanceRefusalResult = { ok: false; kind: 'field' | 'blocked' | 'retryable'; status?: number; reason?: string; message: string; /** The Risk a decision refusal names (V4). */ riskId?: string };
export type AcceptanceActionResult<T> = { ok: true; data: T } | AcceptanceRefusalResult;

/** §5.1: the panel's section id, which the submit confirmation focuses once the round shows (17.1-13). */
export const ACCEPTANCE_ROUND_ID = 'acceptance-round';
/**
 * Whether a link to `#acceptance-round` has no open round's panel to land on: a return's notification opens the round
 * after it closed, so the section that tells of the closed round lands it instead.
 */
export const landsClosedRound = (id: string): boolean => id === ACCEPTANCE_ROUND_ID && document.getElementById(ACCEPTANCE_ROUND_ID) === null;
export const ACCEPTANCE_ROUND_HEADING_ID = `${ACCEPTANCE_ROUND_ID}-heading`;

const count = (value: number, one: string, many: string) => `${formatCount(value)} ${value === 1 ? one : many}`;

export type RoundProgressView = {
  title: string;
  pause: string;
  progress: string;
  /** The risks still awaiting a decision, which the figure link opens. */
  awaiting: number;
  figure: string | null;
};

/** §5.1's heading, pause line, progress and figure link for the open round; null when no round is open. */
export function roundProgress(round: AcceptanceRoundSummary): RoundProgressView | null {
  const current = round.current;
  if (current === null) return null;
  const n = formatCount(current.number);
  const { decided, total } = round.progress;
  const awaiting = Math.max(total - decided, 0);
  return {
    title: `Acceptance round ${n} is open`,
    pause: `Editing is paused until you recall round ${n}, or release the assessment and close the request.`,
    progress: `${formatCount(decided)} of ${count(total, 'risk', 'risks')} decided`,
    awaiting,
    figure: awaiting > 0 ? `${formatCount(awaiting)} ${awaiting === 1 ? 'risk awaits' : 'risks await'} a decision` : null,
  };
}

/** §5.1's `Waiting on` lines: `{name} · {k} to decide` or `{name} · {k} to approve`, one per person and act. */
export function waitingOnLines(waitingOn: AcceptanceRoundSummary['waitingOn']): string[] {
  return waitingOn.flatMap((entry) => [
    ...(entry.toDecide > 0 ? [`${entry.person.displayName} · ${formatCount(entry.toDecide)} to decide`] : []),
    ...(entry.toApprove > 0 ? [`${entry.person.displayName} · ${formatCount(entry.toApprove)} to approve`] : []),
  ]);
}

/** §5.1's readiness line. */
export function releaseReadinessLine(ready: boolean): string {
  return ready ? 'Ready to release and close' : 'Release and close once every risk has a valid decision.';
}

/** §7: whether the served release readiness waits on nothing but `No contest point open`. */
export function onlyContestPointsBlockRelease(readiness: { requirements: readonly { key: string; state: string }[] } | null | undefined): boolean {
  const outstanding = (readiness?.requirements ?? []).filter((requirement) => requirement.state === 'outstanding');
  return outstanding.length > 0 && outstanding.every((requirement) => requirement.key === 'noContestPointOpen');
}

/** §5.1's line for an analyst who is not the assignee; none when nobody holds the request. */
export function otherAnalystLine(assignedAnalystName: string | null): string | null {
  return assignedAnalystName ? `${assignedAnalystName}, the assigned Security Analyst, recalls this round or releases and closes it.` : null;
}

/* ---- Release and close (§5.3) ---- */

/** X-3: calendar dates carry no zone, so they format as the stored day. */
const calendarDate = new Intl.DateTimeFormat('en-AU', { dateStyle: 'long', timeZone: 'UTC' });

export type ReleaseConfirmationFacts = { title: string; items: string[] };

/**
 * §5.3's confirmation: what release and close does, with each risk's current decision counted and the next review date
 * Strapi sets at release (record 3, `nextReviewDate`): the earlier of the analyst's date, when set, and the earliest
 * completing act's review date, compared as YYYY-MM-DD. The dates are the served ones; the web computes none.
 */
export function releaseConfirmationFacts(input: { assessmentNumber: string; requestNumber: string; blocks: readonly DecisionBlock[]; nextReviewDate: string | null }): ReleaseConfirmationFacts {
  const counts = decisionCountsOf(input.blocks) ?? { accepted: 0, treated: 0, exceptions: 0 };
  const exceptions = counts.exceptions > 0 ? `, ${formatCount(counts.exceptions)} as time-limited ${counts.exceptions === 1 ? 'exception' : 'exceptions'}` : '';
  const decisionDates = input.blocks
    .map((block) => currentDecisionOf(block)?.reviewDate ?? null)
    .filter((date): date is string => date !== null)
    .map((date) => date.slice(0, 10))
    .sort();
  const earliest = decisionDates[0] ?? null;
  const analystDate = input.nextReviewDate?.slice(0, 10) ?? null;
  let nextReview: string | null = null;
  if (analystDate !== null && (earliest === null || analystDate < earliest)) nextReview = `Next review date: ${calendarDate.format(new Date(analystDate))}, the date you set.`;
  else if (earliest !== null) nextReview = `Next review date: ${calendarDate.format(new Date(earliest))}, the earliest decision review date.`;
  return {
    title: `Release ${input.assessmentNumber} and close ${input.requestNumber}?`,
    items: [
      'The assessment becomes read-only for everyone.',
      'The request closes.',
      `Each risk takes its decision: ${formatCount(counts.accepted)} accepted, ${formatCount(counts.treated)} treated${exceptions}.`,
      ...(nextReview ? [nextReview] : []),
      'Everyone taking part is told.',
    ],
  };
}

/** §5.3's success toast. */
export function releasedToast(assessmentNumber: string, requestNumber: string): string {
  return `${assessmentNumber} released. ${requestNumber} is closed.`;
}

/* ---- Recall and between rounds (§2.2, §5.3; D-25, D-40; X-47; Orchestrator amendments 1 and 4) ---- */

/** Orchestrator amendments 1 and 4: participants see the recall reason, so the field says so. */
export const RECALL_REASON_LABEL = 'Reason (participants will see this)';

/** The session store's kind for the recall reason, keyed by the assessment until the recall succeeds (17 amendment 1). */
export const RECALL_REASON_DRAFT = 'acceptance-recall-reason';

/** RecallAcceptanceRoundRequest: 1 to 500 characters after trimming. */
export const RECALL_REASON_MAX_LENGTH = 500;

/** §5.3's recall confirmation: title, body (with the peer approval clause when the policy needs one) and its action. */
export function recallConfirmation(roundNumber: number, peerApprovalRequired: boolean): { title: string; body: string; confirm: string } {
  const n = formatCount(roundNumber);
  return {
    title: `Recall acceptance round ${n}?`,
    body: `The people deciding can’t act in round ${n} once it’s recalled. Decisions already recorded stand only while their risks stay unchanged. You’ll mark the assessment reviewed again${peerApprovalRequired ? ', and ask for peer approval again,' : ''} before you submit.`,
    confirm: `Recall round ${n}`,
  };
}

/** §5.3's reason errors (on blur and on confirm), or null when the reason may be sent. */
export function recallReasonError(reason: string): string | null {
  const trimmed = reason.trim();
  if (trimmed.length === 0) return 'Give a reason for recalling the round.';
  if (trimmed.length > RECALL_REASON_MAX_LENGTH) return 'Keep the reason to 500 characters or fewer.';
  return null;
}

/** §5.3's success toast. */
export function recalledToast(roundNumber: number): string {
  return `Acceptance round ${formatCount(roundNumber)} recalled. You can edit the assessment again.`;
}

/** The served decision outlook of a risk with a recorded decision, between rounds (D-40). */
export type DecisionOutlook = { stands: boolean; decidedBy: ReviewPerson | null; roundNumber: number | null };

export type DecisionOutlookLine = { again: false; text: string } | { again: true; badge: 'Will be decided again'; text: string };

/**
 * §2.2 (X-47): under a Risk card's h3, whether the decision recorded in the recalled round stands at the next submission
 * or will be decided again, from the served outlook; none for a risk with no recorded decision.
 */
export function decisionOutlookLine(outlook: DecisionOutlook | null): DecisionOutlookLine | null {
  if (!outlook || !outlook.decidedBy || outlook.roundNumber === null) return null;
  const name = outlook.decidedBy.displayName;
  const n = formatCount(outlook.roundNumber);
  return outlook.stands
    ? { again: false, text: `${name}’s decision from round ${n} stands if you submit again.` }
    : { again: true, badge: 'Will be decided again', text: `Changed since ${name} decided in round ${n}: they will decide again.` };
}

/** X-36's toggle over the rounds before the open one; none in the first round. */
export function earlierRoundsToggle(openRoundNumber: number): string | null {
  return openRoundNumber > 1 ? `Earlier rounds (${formatCount(openRoundNumber - 1)})` : null;
}

/** An earlier round; a returned one (17.2-13) carries its outcome, which the lazily loaded returned-round body words. */
export type EarlierRound = { number: number; openedAt: string; closedAt: string | null; reason: string | null; returned?: ReturnedRoundOutcome | null };

/**
 * §5.1's earlier rounds, newest first: each round before the open one, with its recall reason, or (17.2-13; X-51;
 * 17.2-UI-SPEC §6.3) the returned round's outcome, which returned-round.tsx words (ruling 33 keeps those words off every
 * chunk this module goes into).
 */
export function earlierRounds(rounds: readonly AcceptanceRound[], openRoundNumber: number): EarlierRound[] {
  return rounds
    .filter((round) => round.number < openRoundNumber)
    .sort((left, right) => right.number - left.number)
    .map((round) => ({
      number: round.number,
      openedAt: round.openedAt,
      closedAt: round.closedAt,
      reason: round.outcome === 'recalled' && round.outcomeReason ? `Recalled: “${round.outcomeReason}”` : null,
      ...(round.outcome === 'returned' && round.closedAt
        ? { returned: { number: round.number, closedAt: round.closedAt, closedByName: round.closedBy?.displayName ?? null, closedByParts: round.closedByParts ?? null, message: round.outcomeReason } }
        : {}),
    }));
}

/* ---- Executive approvers (§2.6, §4; D-15 to D-17; X-40) ---- */

/** An active risk as Participants, the approver sheet and the Risk form read it for its executive approver. */
export type ApproverRisk = {
  readonly documentId: string;
  readonly riskNumber: string;
  readonly riskStatement: string | null;
  /** The risk owner's id, which the not-eligible caption names. */
  readonly riskOwner: string | null;
  readonly executiveApprover: ReviewPerson | null;
  /** Whether the served rating needs one (RiskAuthority.executiveApproverRequired); the web computes no threshold. */
  readonly needsApprover: boolean;
};

/** The approvers a naming is applying, by Risk id, while it waits for the server (§5 Optimistic UI). */
export type ApproverOverlay = Readonly<Record<string, ReviewPerson | null>>;

/** How the sheet opens: one approver for every risk that needs one, or for the risks chosen. */
export type ApproverMode = 'every' | 'selected';

/** The session store's kind for the approver sheet's choice (13 UI-D31's pattern). */
export const APPROVER_SHEET_DRAFT = 'executive-approver-nomination';

/** §4's coverage over the risks whose rating needs an approver: how many have one, and which have none. */
export function approverCoverage(risks: readonly ApproverRisk[], overlay: ApproverOverlay | null): { covered: number; total: number; uncoveredIds: string[] } {
  const needing = risks.filter((risk) => risk.needsApprover);
  const uncoveredIds = needing.filter((risk) => approverOf(risk, overlay) === null).map((risk) => risk.documentId);
  return { covered: needing.length - uncoveredIds.length, total: needing.length, uncoveredIds };
}

/** §4's coverage line, shown when any active risk needs one. */
export function approverCoverageLine(covered: number, total: number): string {
  return `${formatCount(covered)} of ${formatCount(total)} risks that need an executive approver have one`;
}

/** §4's figure link to the risks without one. */
export function withoutApproverFigure(count: number): string {
  return `${formatCount(count)} without an executive approver`;
}

/** §2.6's hint for the approver field and the sheet's picker. */
export const EXECUTIVE_APPROVER_HINT = 'Approves the risk owner’s decision or decides the risk, as the risk appetite asks. Type at least 2 letters of a name.';

/** §4's sheet option for every risk that needs one. */
export function everyApproverRiskOption(total: number): string {
  return `Every risk that needs an executive approver (${formatCount(total)})`;
}

/** §4's primary action's accessible name. */
export function setApproverActionName(name: string, risks: number): string {
  return `Set ${name} as executive approver of ${count(risks, 'risk', 'risks')}`;
}

/** §4's success toast. */
export function approversSetToast(name: string, risks: number): string {
  return `${name} is now the executive approver of ${count(risks, 'risk', 'risks')}.`;
}

/** §4's Undo confirmation. */
export const APPROVERS_RESTORED = 'Executive approvers restored.';

/** §4's info toast when every risk already had that approver. */
export function alreadyApprovesToast(name: string, risks: number): string {
  return `${name} already approves ${risks === 1 ? 'that risk' : 'those risks'}.`;
}

/** §13's sheet empty state. */
export const APPROVER_SHEET_EMPTY = { title: 'No risk needs an executive approver', description: 'The risk appetite doesn’t ask for one at these risks’ residual ratings.' } as const;

/**
 * §2.6 (22-UI-SPEC pilot amendment 1; 22-26, ruling 11, WD-11): the line under the rating when a save would clear the
 * approver, because the risk appetite asks for none at the rating chosen. `neededAt` is the served
 * AnalystAssessmentDetail.executiveApproverRatings, the residual ratings the current appetite gives an executive approver.
 */
export function approverClearingLine(rating: string | null | undefined, approver: ReviewPerson | null, neededAt: readonly string[]): string | null {
  if (!approver || !rating || neededAt.includes(rating)) return null;
  return `Saving with a ${rating} residual rating clears the executive approver, ${approver.displayName}, because the risk appetite doesn’t ask for one at ${rating}.`;
}

/** §2.6: what the save confirmation (10 §13.4) adds when the save cleared the approver. */
export const APPROVER_CLEARED = ' Executive approver cleared.';

/* ---- Deciding (§7; D-26 to D-38; X-44): the decider's half, 17.1-15 ---- */

/** A risk as the decider's area reads it: its served authority, recommendation, acts and decision rows (D-58). */
export type DecisionRisk = {
  readonly documentId: string;
  readonly riskNumber: string;
  readonly residualRating: string | null;
  readonly riskOwner: ReviewPerson | null;
  readonly executiveApprover?: ReviewPerson | null;
  readonly authority?: RiskAuthority | null;
  readonly recommendation?: RiskRecommendation | null;
  readonly acceptanceState?: 'awaiting-owner' | 'awaiting-executive' | 'decided' | null;
  readonly viewerActs?: readonly ViewerDecisionAct[];
  readonly decisions?: readonly RiskDecisionView[];
};

export type DecisionChoice = 'Accept' | 'Treat';

/** One decider's form, prepared or not, as the session store keeps it (D-34). Text is kept as typed. */
export type DecisionFormValues = {
  choice: DecisionChoice;
  rationale: string;
  treatmentPlan: string;
  treatmentOwner: ReviewPerson | null;
  treatmentResolveDate: string;
  approve: boolean;
  comment: string;
};

export type DecisionField = 'choice' | 'rationale' | 'treatmentPlan' | 'treatmentOwner' | 'treatmentResolveDate' | 'comment';
export type DecisionFieldErrors = Partial<Record<DecisionField, string>>;

/** RiskDecisionItem, closed per act (17.1-01's contract): only the fields the act takes. */
export type RiskDecisionItemInput = {
  riskId: string;
  roundNumber: number;
  act: ViewerDecisionAct['act'];
  choice?: DecisionChoice;
  rationale?: string;
  treatmentPlan?: string;
  treatmentOwnerId?: string;
  treatmentResolveDate?: string;
  approvesDecisionId?: string;
  comment?: string;
  revisesDecisionId?: string;
};

/** RiskDecisionItem's text bounds (§7.1's hint: up to 2,000 characters; an approval's comment up to 500). */
export const DECISION_TEXT_MAX_LENGTH = 2_000;
export const APPROVAL_COMMENT_MAX_LENGTH = 500;

/** The session store's kind for prepared decisions, keyed by the assessment and round until they are recorded. */
export const PREPARED_DECISIONS_DRAFT = 'prepared-risk-decisions';

/** §6.3: the participant round panel's section id, which notifications open and the recording focuses (decision 11). */
export const YOUR_DECISIONS_ID = 'your-decisions';
export const YOUR_DECISIONS_HEADING_ID = `${YOUR_DECISIONS_ID}-heading`;

/**
 * The viewer's act on a risk that the served acts allow, or null (§7.4: no control where none is allowed, and none for an
 * owner on a risk awaiting only the executive approver).
 */
export function allowedActOf(risk: DecisionRisk): ViewerDecisionAct | null {
  const act = risk.viewerActs?.find((candidate) => candidate.allowed) ?? null;
  if (act && act.part === 'risk-owner' && risk.acceptanceState === 'awaiting-executive') return null;
  return act;
}

/** True for the executive approver's own decision on a Critical risk: a time-limited exception (D-30). */
export function isExceptionDecision(risk: DecisionRisk, act: ViewerDecisionAct): boolean {
  return act.part === 'executive-approver' && act.act === 'decide' && risk.authority?.kind === 'executive-exception';
}

/** §7.1 and §7.3: why a served act waits, said in the area in place of a control; null when nothing need be said. */
export function decisionWaitingLine(risk: DecisionRisk, act: ViewerDecisionAct): string | null {
  if (act.allowed) return null;
  if (act.because === 'owner-has-not-decided' && act.act === 'approve' && risk.riskOwner) {
    return `${risk.riskOwner.displayName} hasn’t decided yet. You’ll be asked to approve once they do.`;
  }
  if (act.because === 'executive-has-decided' && act.part === 'risk-owner' && risk.executiveApprover) {
    return `${risk.executiveApprover.displayName} decided this risk as executive approver, so your proposal is closed for this round.`;
  }
  return null;
}

/** The served act the area says waits, when no act is allowed. */
export function waitingActOf(risk: DecisionRisk): ViewerDecisionAct | null {
  if (allowedActOf(risk)) return null;
  return risk.viewerActs?.find((act) => decisionWaitingLine(risk, act) !== null) ?? null;
}

const ratingWord = (risk: DecisionRisk) => risk.residualRating ?? 'rated';

/** §7.1's authority line, from the served authority and the viewer's part (D-26, D-36). */
export function authorityLine(risk: DecisionRisk, act: ViewerDecisionAct): string | null {
  const authority = risk.authority;
  if (!authority) return null;
  const months = `${formatCount(authority.reviewIntervalMonths)} ${authority.reviewIntervalMonths === 1 ? 'month' : 'months'}`;
  const approver = risk.executiveApprover?.displayName ?? 'the executive approver';
  const owner = risk.riskOwner?.displayName ?? 'The risk owner';
  if (act.part === 'risk-owner') {
    if (authority.kind === 'risk-owner') return `You decide this ${ratingWord(risk)} risk as its risk owner. Review within ${months}.`;
    if (authority.kind === 'risk-owner-with-executive-approval') return `You decide this High risk. Then ${approver}, the executive approver, approves your decision. Review within ${months}.`;
    return `You propose a decision on this Critical risk. ${approver}, the executive approver, then decides it as a time-limited exception, reviewed within ${months}.`;
  }
  if (authority.kind === 'risk-owner-with-executive-approval') return `${owner} decided this High risk. As executive approver, you approve their decision.`;
  if (authority.kind === 'executive-exception') return `You decide this Critical risk as executive approver. It’s recorded as a time-limited exception, reviewed within ${months}.`;
  return null;
}

/** §7.1: the recommendation above the fields, never worded as a decision (Pitfall 17). */
export function recommendationLine(recommendation: RiskRecommendation | null | undefined): string | null {
  if (!recommendation) return null;
  return `The Security Analyst recommends ${recommendation.treatmentAction === 'Accept' ? 'accepting' : 'treating'} this risk.`;
}

/** A served row's values as the form holds them. */
function valuesOfRow(row: RiskDecisionView, act: ViewerDecisionAct, rationale: string): DecisionFormValues {
  const choice: DecisionChoice = row.choice === 'Accept' && act.acceptAvailable ? 'Accept' : 'Treat';
  return {
    choice,
    rationale,
    treatmentPlan: row.treatmentPlan ?? '',
    treatmentOwner: row.treatmentOwner ? { documentId: row.treatmentOwner.documentId, displayName: row.treatmentOwner.displayName } : null,
    treatmentResolveDate: row.treatmentResolveDate ?? '',
    approve: false,
    comment: '',
  };
}

/** The standing row a revision replaces (D-35), or null. */
export function revisedRowOf(risk: DecisionRisk, act: ViewerDecisionAct): RiskDecisionView | null {
  return act.revisesDecisionId ? risk.decisions?.find((row) => row.id === act.revisesDecisionId) ?? null : null;
}

/**
 * §7.1, §7.3: the form pre-filled from the standing decision it revises; for the Critical approver from the owner's
 * standing proposal (D-30); otherwise from the recommendation (D-34), as a voided decision is too (§7.6).
 */
export function prefilledDecision(risk: DecisionRisk, act: ViewerDecisionAct): DecisionFormValues {
  const revised = revisedRowOf(risk, act);
  if (revised) return { ...valuesOfRow(revised, act, revised.rationale ?? ''), comment: act.act === 'approve' ? revised.comment ?? '' : '', approve: act.act === 'approve' };
  if (isExceptionDecision(risk, act)) {
    const proposal = standingRows(risk.decisions ?? []).filter((row) => row.act === 'propose').at(-1) ?? null;
    if (proposal) return valuesOfRow(proposal, act, '');
  }
  const recommendation = risk.recommendation ?? null;
  const choice: DecisionChoice = act.acceptAvailable && recommendation?.treatmentAction !== 'Treat' ? 'Accept' : 'Treat';
  return {
    choice,
    rationale: '',
    treatmentPlan: '',
    treatmentOwner: recommendation?.suggestedTreatmentOwner ?? risk.riskOwner ?? null,
    treatmentResolveDate: recommendation?.suggestedResolveDate ?? '',
    approve: false,
    comment: '',
  };
}

/**
 * §7.1: why Accept is not offered on a risk with a planned control (D-28), or null when it is. Phase 17.2 (17.2-12; F-I5;
 * 17.2-UI-SPEC §3.1): beside the served raise act (`canContest`), the line adds ` If you think this is wrong, contest it.`,
 * which `Contest the rating` follows; without it, 17.1's line is unchanged.
 */
export function acceptUnavailableLine(act: ViewerDecisionAct, options: { canContest?: boolean } = {}): string | null {
  const lines = acceptUnavailableLines(act, options);
  return lines ? [lines.line, lines.contest].filter(Boolean).join(' ') : null;
}

/** §3.1's sentence after 17.1's line, beside the served raise act. */
export const CONTEST_THE_RATING_SENTENCE = 'If you think this is wrong, contest it.';

/**
 * acceptUnavailableLine's two parts, which the decision area renders as 17.1's line and then the contest sentence with
 * `Contest the rating`, so 17.1's line still reads whole on its own (17.2-12; the frozen journeys assert it).
 */
export function acceptUnavailableLines(act: ViewerDecisionAct, options: { canContest?: boolean } = {}): { line: string; contest: string | null } | null {
  if (act.acceptAvailable) return null;
  const control = act.plannedControlLabel?.trim() || 'A control';
  return {
    line: `Accept isn’t available: ${control} is planned for this risk and counts in its residual rating, so it must be carried out. Treat it.`,
    contest: options.canContest ? CONTEST_THE_RATING_SENTENCE : null,
  };
}

/** Whether the rationale is required: every Accept, and every exception decision (Orchestrator amendment 5). */
export function rationaleRequired(values: DecisionFormValues, risk?: DecisionRisk, act?: ViewerDecisionAct): boolean {
  return values.choice === 'Accept' || (risk !== undefined && act !== undefined && isExceptionDecision(risk, act));
}

/**
 * §7.1's rationale label for the choice and the decider (Orchestrator amendment 5). An Accept asks why treatment isn't
 * practicable where the appetite the risk is judged under expects it treated (D-14; 17.1 D-27; decision 8's "Treatment is
 * required"), read from the served `authority.treatmentExpected` (22 verification gap 2), never from who decides.
 */
export function rationaleLabel(values: DecisionFormValues, risk?: DecisionRisk, act?: ViewerDecisionAct): string {
  if (risk && act && isExceptionDecision(risk, act)) return 'Why the organisation runs this risk as an exception';
  if (values.choice !== 'Accept') return 'Rationale (optional)';
  return risk?.authority?.treatmentExpected === true ? 'Why treatment isn’t practicable' : 'Why you accept this risk';
}

/** §7.1's segment label: `Proposal` for an owner on Critical. */
export function choiceLabel(act: ViewerDecisionAct): string {
  return act.act === 'propose' ? 'Proposal' : 'Decision';
}

/** §7.1's prepare action: `Prepare decision`, `Prepare proposal` or `Prepare exception decision`. */
export function prepareActionLabel(risk: DecisionRisk, act: ViewerDecisionAct): string {
  if (act.act === 'propose') return 'Prepare proposal';
  return isExceptionDecision(risk, act) ? 'Prepare exception decision' : 'Prepare decision';
}

/** §7.1's High approval checkbox. */
export function approvalLabel(risk: DecisionRisk): string {
  return `Approve ${risk.riskOwner?.displayName ?? 'the risk owner'}’s decision`;
}

/** §7.6 and §8 (17.2-13; D-14): the viewer's own decision a change voided, the one they decide again; null otherwise. */
export function voidedDecisionOf(risk: Pick<DecisionRisk, 'decisions'>, act: Pick<ViewerDecisionAct, 'revisesDecisionId' | 'part'>): { decision: RiskDecisionView; voidId: string } | null {
  if (act.revisesDecisionId) return null;
  const rows = risk.decisions ?? [];
  let found: { decision: RiskDecisionView; voidId: string } | null = null;
  for (const voidRow of rows.filter((row) => row.act === 'void' && row.voidCause === 'risk-changed')) {
    for (const id of voidRow.voidsIds) {
      const row = rows.find((candidate) => candidate.id === id);
      if (row && row.act !== 'void' && row.part === act.part) found = { decision: row, voidId: voidRow.id };
    }
  }
  return found && found.decision.roundNumber !== null ? found : null;
}

/** §8: the values of the voided round-n decision, for `Start from your round {n} decision`. */
export function valuesFromVoidedDecision(row: RiskDecisionView, act: ViewerDecisionAct): DecisionFormValues {
  return valuesOfRow(row, act, row.rationale ?? '');
}

/** §8 (D-14): the standing decision's line, from the served act's standsFromRound. */
export function standingDecisionLine(roundNumber: number): string {
  return `Your decision from round ${formatCount(roundNumber)} stands: this risk hasn’t changed. You can revise it until the assessment is released.`;
}

/** §8's ghost action and its Undo toast. */
export function startFromRoundLabel(roundNumber: number): string {
  return `Start from your round ${formatCount(roundNumber)} decision`;
}
export function filledFromRoundToast(riskNumber: string, roundNumber: number): string {
  return `Decision on ${riskNumber} filled from round ${formatCount(roundNumber)}.`;
}

export type DecisionOutlookState = { state: 'stands' | 'decide-again'; roundNumber: number };

/**
 * §8 (17.2-13; D-14; F-I5): the decider's round n+1 progress, `{s} of your decisions stand · {v} to decide again` (zero
 * parts omitted; null when neither), and each risk's state: `stands` from the served act's standsFromRound, `decide-again`
 * from a void of the viewer's own decision. Beside 17.1's analyst line (decisionOutlookLine), which stays as it is.
 */
export function decisionOutlookLines(risks: readonly Pick<DecisionRisk, 'documentId' | 'decisions' | 'viewerActs'>[]): { progress: string | null; byRisk: Record<string, DecisionOutlookState> } {
  const byRisk: Record<string, DecisionOutlookState> = {};
  for (const risk of risks) {
    for (const act of risk.viewerActs ?? []) {
      if (act.standsFromRound) {
        byRisk[risk.documentId] = { state: 'stands', roundNumber: act.standsFromRound };
        continue;
      }
      const voided = voidedDecisionOf(risk, act);
      if (voided && voided.decision.roundNumber !== null) byRisk[risk.documentId] = { state: 'decide-again', roundNumber: voided.decision.roundNumber };
    }
  }
  const states = Object.values(byRisk);
  const stands = states.filter((entry) => entry.state === 'stands').length;
  const again = states.length - stands;
  const parts = [stands > 0 ? `${formatCount(stands)} of your decisions stand` : null, again > 0 ? `${formatCount(again)} to decide again` : null].filter((part): part is string => part !== null);
  return { progress: parts.length > 0 ? parts.join(' · ') : null, byRisk };
}

/** §7.6: the line that opens a decider's item whose decision a later round voided, or null. */
export function voidedDecisionLine(risk: DecisionRisk, act: ViewerDecisionAct): string | null {
  const roundNumber = voidedDecisionOf(risk, act)?.decision.roundNumber ?? null;
  return roundNumber === null ? null : `Your decision from round ${formatCount(roundNumber)} no longer stands because this risk changed. Decide again.`;
}

const TOO_LONG = 'Keep this to 2,000 characters or fewer.';

/** `today` plus five years, as YYYY-MM-DD, compared as text with the resolve date (RiskDecisionItem's rule). */
function fiveYearsFrom(today: string): string {
  return `${String(Number(today.slice(0, 4)) + 5).padStart(4, '0')}${today.slice(4)}`;
}

/** §7.1's field errors for a form, or none when it may be prepared. */
export function validatePreparedDecision(values: DecisionFormValues, context: { risk: DecisionRisk; act: ViewerDecisionAct; today: string }): DecisionFieldErrors {
  const { act, today } = context;
  const errors: DecisionFieldErrors = {};
  /* 17.1-UI-SPEC amendment 10 (ruling 45): the comment's own limit, which a pasted or restored draft can pass maxLength by. */
  if (act.act === 'approve') return values.comment.trim().length > APPROVAL_COMMENT_MAX_LENGTH ? { comment: 'Keep the comment to 500 characters or fewer.' } : errors;
  if (values.choice === 'Accept' && !act.acceptAvailable) {
    errors.choice = acceptUnavailableLine(act) ?? undefined;
    return errors;
  }
  const rationale = values.rationale.trim();
  /*
   * 17.1-UI-SPEC amendment 7 (17.1-PLAN-CHECK ruling 34): the Critical exception's rationale is required for both choices,
   * so its error matches its label whatever the choice; every other rationale keeps §7.1's error.
   */
  if (rationaleRequired(values, context.risk, act) && rationale.length === 0) {
    errors.rationale = isExceptionDecision(context.risk, act) ? 'Write why the organisation runs this risk as an exception.' : 'Write why you accept this risk.';
  }
  else if (rationale.length > DECISION_TEXT_MAX_LENGTH) errors.rationale = TOO_LONG;
  if (values.choice === 'Treat') {
    const plan = values.treatmentPlan.trim();
    if (plan.length === 0) errors.treatmentPlan = 'Write the treatment plan.';
    else if (plan.length > DECISION_TEXT_MAX_LENGTH) errors.treatmentPlan = TOO_LONG;
    if (!values.treatmentOwner) errors.treatmentOwner = 'Choose a treatment owner.';
    const date = values.treatmentResolveDate;
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(date) || date <= today) errors.treatmentResolveDate = 'Choose a resolve date after today.';
    else if (date > fiveYearsFrom(today)) errors.treatmentResolveDate = 'Choose a resolve date within five years.';
  }
  return errors;
}

/** The closed item a prepared form records (17.1-01's RiskDecisionItem), with the served tokens (T-17.1-55). */
export function buildDecisionItem({ act, risk, roundNumber, values }: { risk: DecisionRisk; act: ViewerDecisionAct; values: DecisionFormValues; roundNumber: number }): RiskDecisionItemInput {
  if (act.act === 'approve') {
    const approval: RiskDecisionItemInput = { riskId: risk.documentId, roundNumber, act: 'approve' };
    if (act.approvesDecisionId) approval.approvesDecisionId = act.approvesDecisionId;
    const comment = values.comment.trim();
    if (comment) approval.comment = comment;
    if (act.revisesDecisionId) approval.revisesDecisionId = act.revisesDecisionId;
    return approval;
  }
  const item: RiskDecisionItemInput = { riskId: risk.documentId, roundNumber, act: act.act, choice: values.choice };
  const rationale = values.rationale.trim();
  if (rationale) item.rationale = rationale;
  if (values.choice === 'Treat') {
    item.treatmentPlan = values.treatmentPlan.trim();
    if (values.treatmentOwner) item.treatmentOwnerId = values.treatmentOwner.documentId;
    item.treatmentResolveDate = values.treatmentResolveDate;
  }
  if (act.revisesDecisionId) item.revisesDecisionId = act.revisesDecisionId;
  return item;
}

/** §7.1 and §7.2: a Treat's resolve date and treatment owner, as the summary and the confirmation name them. */
export function treatFactsLine(values: DecisionFormValues): string {
  const date = values.treatmentResolveDate ? calendarDate.format(new Date(values.treatmentResolveDate)) : 'Not recorded';
  return `Resolve by ${date} · Treatment owner ${values.treatmentOwner?.displayName ?? 'Not recorded'}`;
}

/** §7.1: the collapsed summary of a prepared form. */
export function readyLine(values: DecisionFormValues): string {
  return values.choice === 'Treat' ? `Ready to record: Treat · ${treatFactsLine(values)}` : `Ready to record: ${values.choice}`;
}

/** §7.1: the Undo toast after `Reset to recommendation`. */
export function resetToast(riskNumber: string): string {
  return `Decision on ${riskNumber} reset.`;
}

/** §7.1: the phone summary line, worded from §1's viewer states and §7.1's prepared state. */
export function phoneSummaryLine(act: ViewerDecisionAct, prepared: boolean): string {
  if (prepared) return 'Your decision: Ready to record';
  return `Your decision: ${act.act === 'approve' ? 'Awaiting your approval' : 'Awaiting your decision'}`;
}

/** §7.1: the phone action that opens the sheet. */
export function decideActionLabel(risk: DecisionRisk, act: ViewerDecisionAct): string {
  if (act.revisesDecisionId) return `Revise decision on ${risk.riskNumber}`;
  if (act.act === 'propose') return `Propose on ${risk.riskNumber}`;
  if (act.act === 'approve') return `Approve on ${risk.riskNumber}`;
  return `Decide ${risk.riskNumber}`;
}

const decisions = (value: number) => `${formatCount(value)} ${value === 1 ? 'decision' : 'decisions'}`;

/** §7.2's record bar count. */
export function preparedCountLine(prepared: number): string {
  return `${decisions(prepared)} ready to record`;
}

/** §7.2's success toast. */
export function recordedToast(recorded: number): string {
  return `${decisions(recorded)} recorded.`;
}

export type RecordConfirmationItem = { riskId: string; heading: string; lines: string[]; replacesAt: string | null };
export type RecordConfirmationFacts = { title: string; items: RecordConfirmationItem[]; closing: string; confirm: string };

/** §7.2's governance confirmation: one item per risk with its choice, authority and review date (T-17.1-57). */
export function recordConfirmationFacts({ assessmentNumber, items }: { assessmentNumber: string; items: readonly { risk: DecisionRisk; act: ViewerDecisionAct; values: DecisionFormValues }[] }): RecordConfirmationFacts {
  return {
    title: `Record ${decisions(items.length)} on ${assessmentNumber}?`,
    items: items.map(({ act, risk, values }) => {
      const lines: string[] = [];
      const authority = risk.authority ? AUTHORITY_LABELS[risk.authority.kind] : null;
      if (authority) lines.push(`Authority: ${authority}`);
      const reviewBy = act.previewReviewDate ? calendarDate.format(new Date(act.previewReviewDate)) : null;
      if (reviewBy && isExceptionDecision(risk, act)) lines.push(`Recorded as a time-limited exception, reviewed by ${reviewBy}.`);
      else if (reviewBy) lines.push(`Review by ${reviewBy}`);
      else if (risk.executiveApprover) lines.push(`${risk.executiveApprover.displayName} ${risk.authority?.kind === 'executive-exception' ? 'decides' : 'approves'} it next.`);
      if (act.act !== 'approve') lines.push(values.choice === 'Accept' ? 'Retained without further treatment.' : treatFactsLine(values));
      const revised = revisedRowOf(risk, act);
      if (revised && act.part === 'risk-owner' && risk.authority?.kind === 'risk-owner-with-executive-approval' && risk.executiveApprover) {
        lines.push(`${risk.executiveApprover.displayName} will be asked to approve again.`);
      }
      const heading = act.act === 'approve' ? `${risk.riskNumber} · ${approvalLabel(risk)}` : `${risk.riskNumber} · ${values.choice}`;
      return { riskId: risk.documentId, heading, lines, replacesAt: revised?.recordedAt ?? null };
    }),
    closing: 'Each decision is recorded with your name and the time. The Security Analyst and everyone taking part will see it. You can revise it until the assessment is released.',
    confirm: `Record ${decisions(items.length)}`,
  };
}

/** The UTC calendar date the server checks a resolve date against (RiskDecisionItem's rule). */
export function todayUtcDate(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}
