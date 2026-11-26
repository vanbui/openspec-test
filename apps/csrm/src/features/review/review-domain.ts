import type { AnalystAcceptanceFacts } from '@/features/assessments/assessment-server-schema';
import { namedPartLine } from '@/features/acceptance/acceptance-lines';
import { englishList, formatCount } from '@/lib/copy/english';

/*
 * The Review and submit panel's states and sentences (17.1-UI-SPEC §2.1 to §2.5; D-05 to D-14, D-19, D-56, D-62; X-43),
 * worded once here from the served review block, readiness and allowed actions. Zod-free and client-safe: the panel,
 * which the editor loads with next/dynamic, renders from it. Who may act comes from the served `actions`, never
 * recomputed; nothing here is authorisation, and Strapi re-checks every act (17.1-05, 17.1-07).
 */

export type AssessmentReviewState = AnalystAcceptanceFacts['review'];
export type SubmissionReadiness = AnalystAcceptanceFacts['submissionReadiness'];
export type AllowedAction = AnalystAcceptanceFacts['actions'][number];
export type AcceptanceRoundSummary = AnalystAcceptanceFacts['acceptanceRound'];
export type AcceptanceRound = NonNullable<AcceptanceRoundSummary['latest']>;
export type ReviewPerson = { documentId: string; displayName: string };
/**
 * The signed-in analyst as the analyst page knows them: their display name, and their IdamBox User documentId as Strapi
 * resolved it (the request read's served `viewer`), or null when no read served it. Presentation only: Strapi authorises.
 */
export type ViewerIdentity = { readonly documentId: string | null; readonly displayName: string };
export type ReviewActionKind = AllowedAction['action'];
export type ReviewRefusalReason = NonNullable<AllowedAction['reason']>;

/** The panel's section id and its heading's id (§2.1): readiness links and the round's recall land here. */
export const REVIEW_PANEL_ID = 'review-and-submit';

export const REVIEW_PANEL_DESCRIPTION = 'Mark the assessment reviewed once it’s complete, then submit it so each risk owner decides their risks. Editing pauses while they decide.';

/** The served act, or undefined when the detail does not report it. */
export function actionOf(actions: readonly AllowedAction[], action: ReviewActionKind): AllowedAction | undefined {
  return actions.find((candidate) => candidate.action === action);
}

/**
 * Whether the served review names the viewer as the colleague asked to approve (§3): Strapi serves each analyst their own
 * approve-as-peer act and refuses everyone but the named colleague NOT_PEER_APPROVER (or, before that, OWN_REQUEST).
 */
export function viewerIsNamedPeer(facts: Pick<AnalystAcceptanceFacts, 'actions' | 'review'>): boolean {
  const act = actionOf(facts.actions, 'approve-as-peer');
  return facts.review.peerApproval.approver !== null && act !== undefined && act.reason !== 'NOT_PEER_APPROVER' && act.reason !== 'OWN_REQUEST';
}

/* ---- The steps (§2.1, §2.3) ---- */

export type ReviewStepKey = 'review' | 'peer' | 'submit';

export type ReviewStepBadge =
  | { family: 'review'; value: AssessmentReviewState['state'] }
  | { family: 'peerApproval'; value: Exclude<AssessmentReviewState['peerApproval']['state'], 'not-required'> };

/** A step's line: plain words, or a fact with an instant the panel renders in the viewer's time zone. */
export type ReviewStepLine =
  | { kind: 'text'; text: string }
  | { kind: 'reviewed'; at: string; by: string }
  | { kind: 'withdrawn'; by: string; what: string; at: string }
  /* Phase 18 (18-UI-SPEC pilot amendment 4): a table save or an import commit, around the instant; named or nameless. */
  | { kind: 'withdrawn-act'; before: string; at: string; after: string }
  | { kind: 'asked'; name: string; at: string }
  | { kind: 'approved'; at: string; by: string };

export type ReviewStepAction = {
  kind: 'mark-reviewed' | 'ask-peer' | 'ask-again' | 'submit';
  label: string;
  emphasis: 'primary' | 'outline' | 'ghost';
};

/** X-10's figure link to the first section an edit changed since the review (§2.1, §2.2). */
export type ReviewFigure = { text: string; href: string };

export type ReviewStep = {
  key: ReviewStepKey;
  title: 'Review' | 'Peer approval' | 'Submit';
  badge: ReviewStepBadge | null;
  lines: readonly ReviewStepLine[];
  figure: ReviewFigure | null;
  action: ReviewStepAction | null;
};

/** §2.5 and §5.4: the one line that replaces every withheld act for a viewer who may not act; `lock` adds Lock. */
export type WhoMayActLine = { text: string; lock: boolean };

export type ReviewPanelView = {
  steps: readonly ReviewStep[];
  /** §2.3's caption under step 1 when the policy needs no approval. */
  peerCaption: string | null;
  who: WhoMayActLine | null;
};

export type ReviewPanelFacts = {
  review: AssessmentReviewState;
  actions: readonly AllowedAction[];
  submissionReadiness: SubmissionReadiness;
  acceptanceRound: Pick<AcceptanceRoundSummary, 'current' | 'latest'>;
  /** The request's assigned Security Analyst, by display name; null when nobody holds the request. */
  assignedAnalystName: string | null;
  /**
   * The changed-sections figure's links (§2.2): each risk's sheet by risk number (riskSheetHref, 18-17 ruling 18), and the
   * Risks route for a changed risk the page cannot name. Without them a changed risk links to the assessment details.
   */
  riskLinks?: ChangedRiskLinks;
};

export const MARK_REVIEWED = 'Mark reviewed';
export const SUBMIT_FINAL_ASSESSMENT = 'Submit final assessment';
const MARK_WHEN_READY = 'Mark it reviewed once the other requirements are met.';
/* 17.2-UI-SPEC §7 (17.2-13; D-12): while a contest point waits for an answer, step 1 says so. */
const MARK_WHEN_READY_CONTEST = 'Mark it reviewed once the other requirements are met, including an answer to every contest point.';
const SUBMIT_WHEN_READY = 'Submit once every requirement is met.';
const NO_PEER_APPROVAL = 'No peer approval needed: no residual risk is Critical.';

/** The reasons the served acts give for a viewer who may not act at all: their line replaces every act (§2.5, §5.4). */
const viewerRefusals: ReadonlySet<ReviewRefusalReason> = new Set(['OWN_REQUEST', 'NOT_ASSIGNED_ANALYST', 'REQUEST_UNASSIGNED', 'ACTOR_IS_RISK_OWNER', 'ACTOR_IS_EXECUTIVE_APPROVER']);

/** §2.5's line for each viewer refusal, or §5.4's for an analyst who takes part. */
export function whoMayActLine(reason: ReviewRefusalReason, assignedAnalystName: string | null): WhoMayActLine | null {
  switch (reason) {
    case 'NOT_ASSIGNED_ANALYST':
      return assignedAnalystName === null ? null : { text: `${assignedAnalystName}, the assigned Security Analyst, marks this assessment reviewed and submits it.`, lock: false };
    case 'REQUEST_UNASSIGNED':
      return { text: 'Pick up this request to review and submit its assessment.', lock: false };
    case 'OWN_REQUEST':
      return { text: 'You raised this request, so another Security Analyst reviews, submits and releases its assessment.', lock: true };
    /* Code review WD-08: §5.4's two sentences live once, in namedPartLine. */
    case 'ACTOR_IS_RISK_OWNER':
      return { text: namedPartLine('risk-owner'), lock: false };
    case 'ACTOR_IS_EXECUTIVE_APPROVER':
      return { text: namedPartLine('executive-approver'), lock: false };
    default:
      return null;
  }
}

/** The viewer's refusal that withholds every act, from the served Mark reviewed or Submit act, or null. */
function viewerRefusal(actions: readonly AllowedAction[]): ReviewRefusalReason | null {
  for (const name of ['mark-reviewed', 'submit'] as const) {
    const reason = actionOf(actions, name)?.reason ?? null;
    if (reason !== null && viewerRefusals.has(reason)) return reason;
  }
  return null;
}

/** Where the changed-sections figure opens a changed risk: its sheet by risk number, else the Risks route (18-17). */
export type ChangedRiskLinks = { readonly byNumber: Readonly<Record<string, string>>; readonly risks: string };

/** `{c} changed {section|sections}` (§2.1) to the first marked section, or null when nothing differs (a reverted edit). */
export function changedSectionsFigure(review: AssessmentReviewState, riskLinks: ChangedRiskLinks | null = null): ReviewFigure | null {
  const changed = review.changed;
  if (review.state !== 'withdrawn' || changed === null) return null;
  const risks = [...changed.changedRiskNumbers, ...changed.addedRiskNumbers, ...changed.withdrawnRiskNumbers];
  const count = (changed.assessmentChanged ? 1 : 0) + risks.length;
  if (count === 0) return null;
  const firstRisk = changed.assessmentChanged || !riskLinks ? null : riskLinks.byNumber[risks[0] ?? ''] ?? riskLinks.risks;
  return { text: `${formatCount(count)} changed ${count === 1 ? 'section' : 'sections'}`, href: firstRisk ?? '#assessment-details' };
}

/** What a withdrawing edit changed (§2.1): the assessment details, or the risk by number. */
function changedWhat(edit: NonNullable<NonNullable<AssessmentReviewState['withdrawal']>['edit']>): string {
  return edit.target === 'assessment' ? 'the assessment details' : edit.riskNumber;
}

type ReviewEdit = NonNullable<NonNullable<AssessmentReviewState['withdrawal']>['edit']>;

/* The act a table save or an import commit names, by its edit kind (18-UI-SPEC pilot amendment 4). */
const BULK_ACTS = {
  'table-saved': { named: 'saved changes in the risk table', nameless: 'Changes saved in the risk table' },
  'import-committed': { named: 'imported changes from a spreadsheet', nameless: 'Changes imported from a spreadsheet' },
} as const;

/**
 * The withdrawn line of a table save or an import commit (18-UI-SPEC pilot amendment 4), named when the person reads, and
 * otherwise in its nameless form; null for every other edit, which keeps today's line.
 */
function bulkWithdrawnLine(edit: ReviewEdit, by: string | null, at: string): ReviewStepLine | null {
  if (edit.target !== 'risk' || (edit.kind !== 'table-saved' && edit.kind !== 'import-committed')) return null;
  const act = BULK_ACTS[edit.kind];
  const first = ` The first changed risk is ${edit.riskNumber}.`;
  return by
    ? { kind: 'withdrawn-act', before: `${by} ${act.named}`, at, after: `, which withdrew the review.${first}` }
    : { kind: 'withdrawn-act', before: act.nameless, at, after: ` withdrew the review.${first}` };
}

function reviewStep(facts: ReviewPanelFacts, mayAct: boolean): ReviewStep {
  const { review } = facts;
  const mark = actionOf(facts.actions, 'mark-reviewed');
  const action: ReviewStepAction | null = mayAct && review.state !== 'current' && mark?.allowed
    ? { kind: 'mark-reviewed', label: MARK_REVIEWED, emphasis: 'primary' }
    : null;
  const lines: ReviewStepLine[] = [];
  let figure: ReviewFigure | null = null;
  switch (review.state) {
    case 'current':
      if (review.reviewedAt && review.reviewedBy) lines.push({ kind: 'reviewed', at: review.reviewedAt, by: review.reviewedBy.displayName });
      break;
    case 'withdrawn': {
      const withdrawal = review.withdrawal;
      /* The reviewer's own Undo names no edit: the step reads as not reviewed, with no line. */
      const bulk = withdrawal?.edit ? bulkWithdrawnLine(withdrawal.edit, withdrawal.by?.displayName.trim() || null, withdrawal.at) : null;
      if (bulk) lines.push(bulk);
      else if (withdrawal?.edit && withdrawal.by) lines.push({ kind: 'withdrawn', by: withdrawal.by.displayName, what: changedWhat(withdrawal.edit), at: withdrawal.at });
      figure = changedSectionsFigure(review, facts.riskLinks ?? null);
      break;
    }
    case 'reviewed-before-reassignment':
      if (review.reviewedBy) lines.push({ kind: 'text', text: `Reviewed by ${review.reviewedBy.displayName} before the request was reassigned.` });
      break;
    case 'reviewed-before-recall': {
      const recalled = facts.acceptanceRound.latest;
      if (recalled) lines.push({ kind: 'text', text: `Reviewed before acceptance round ${formatCount(recalled.number)} was recalled.` });
      break;
    }
    default:
      break;
  }
  if (mayAct && action === null && review.state !== 'current') {
    const contestOutstanding = facts.submissionReadiness.requirements.some((requirement) => requirement.key === 'contestPointsAnswered' && requirement.state === 'outstanding');
    lines.push({ kind: 'text', text: contestOutstanding ? MARK_WHEN_READY_CONTEST : MARK_WHEN_READY });
  }
  return { key: 'review', title: 'Review', badge: { family: 'review', value: review.state }, lines, figure, action };
}

function peerStep(facts: ReviewPanelFacts, mayAct: boolean): ReviewStep | null {
  const { review } = facts;
  const peer = review.peerApproval;
  if (!peer.required || peer.state === 'not-required') return null;
  const ask = actionOf(facts.actions, 'ask-peer');
  const lines: ReviewStepLine[] = [];
  let action: ReviewStepAction | null = null;
  if (peer.state === 'not-asked') {
    const reason = peerApprovalReasonLine(peer.reason);
    if (reason) lines.push({ kind: 'text', text: reason });
    if (review.state !== 'current' && review.state !== 'not-reviewed') lines.push({ kind: 'text', text: 'The review changed, so it needs a fresh approval.' });
    if (mayAct && ask?.allowed) action = { kind: 'ask-peer', label: 'Ask a colleague', emphasis: 'outline' };
  } else if (peer.state === 'asked') {
    if (peer.approver && peer.requestedAt) lines.push({ kind: 'asked', name: peer.approver.displayName, at: peer.requestedAt });
    if (mayAct && ask?.allowed) action = { kind: 'ask-again', label: 'Ask someone else', emphasis: 'ghost' };
  } else if (peer.approvedAt && peer.approvedBy) {
    lines.push({ kind: 'approved', at: peer.approvedAt, by: peer.approvedBy.displayName });
  }
  return { key: 'peer', title: 'Peer approval', badge: { family: 'peerApproval', value: peer.state }, lines, figure: null, action };
}

function submitStep(facts: ReviewPanelFacts, mayAct: boolean): ReviewStep {
  const submit = actionOf(facts.actions, 'submit');
  const action: ReviewStepAction | null = mayAct && submit?.allowed ? { kind: 'submit', label: SUBMIT_FINAL_ASSESSMENT, emphasis: 'primary' } : null;
  const lines: ReviewStepLine[] = mayAct && action === null ? [{ kind: 'text', text: SUBMIT_WHEN_READY }] : [];
  return { key: 'submit', title: 'Submit', badge: null, lines, figure: null, action };
}

/**
 * §2.3's served reason for peer approval: `A second Security Analyst approves this review because {k} {risk is|risks
 * are} Critical: {risk numbers}.` Only the Critical threshold has approved words; any other policy shows the badge
 * alone (executor decision, 17.1-13).
 */
export function peerApprovalReasonLine(reason: AssessmentReviewState['peerApproval']['reason']): string | null {
  const count = reason.riskNumbers.length;
  if (reason.threshold !== 'critical' || count === 0) return null;
  return `A second Security Analyst approves this review because ${formatCount(count)} ${count === 1 ? 'risk is' : 'risks are'} Critical: ${reason.riskNumbers.join(', ')}.`;
}

/**
 * The panel's ordered steps (§2.1): Review, Peer approval only when the policy needs it, and Submit, each with its §1
 * badge, its facts and at most one action; and, for a viewer who may not act, §2.5's line in place of every act.
 */
export function reviewStepStates(facts: ReviewPanelFacts): ReviewPanelView {
  const refusal = viewerRefusal(facts.actions);
  const who = refusal === null ? null : whoMayActLine(refusal, facts.assignedAnalystName);
  const mayAct = refusal === null;
  const peer = peerStep(facts, mayAct);
  const steps = [reviewStep(facts, mayAct), ...(peer ? [peer] : []), submitStep(facts, mayAct)];
  const peerCaption = !facts.review.peerApproval.required && facts.review.peerApproval.reason.threshold === 'critical' ? NO_PEER_APPROVAL : null;
  return { steps: withOnePrimary(steps), peerCaption, who };
}

/** The earliest step with an action, whose action is the panel's one primary pill (§2.1). */
export function primaryStep(steps: readonly ReviewStep[]): ReviewStepKey | null {
  return steps.find((step) => step.action !== null)?.key ?? null;
}

/* Only the earliest step with an action keeps a primary pill; a later primary reads as outline. */
function withOnePrimary(steps: ReviewStep[]): ReviewStep[] {
  const first = primaryStep(steps);
  return steps.map((step) => (step.action?.emphasis === 'primary' && step.key !== first ? { ...step, action: { ...step.action, emphasis: 'outline' } } : step));
}

/** §2.1's readiness count line: `{met} of {total} requirements met`, or `Ready to submit`. */
export function readinessCountLine({ met, ready, total }: { met: number; total: number; ready: boolean }): string {
  return ready ? 'Ready to submit' : `${formatCount(met)} of ${formatCount(total)} requirements met`;
}

/** §2.1's caption when an earlier acceptance round was recalled, or null. */
export function recalledRoundFacts(round: Pick<AcceptanceRoundSummary, 'current' | 'latest'>): { number: number; recalledAt: string; next: number } | null {
  const latest = round.latest;
  if (round.current !== null || latest === null || latest.outcome !== 'recalled' || latest.closedAt === null) return null;
  return { number: latest.number, recalledAt: latest.closedAt, next: latest.number + 1 };
}

/* ---- The toasts (§2.1, §2.3) ---- */

export const markedReviewedToast = (assessmentNumber: string): string => `${assessmentNumber} marked reviewed.`;
export const REVIEW_UNDONE = 'Review undone.';

/** The outstanding readiness labels, each named once, in the served order (V1's and V3's `{outstanding labels}`). */
export function outstandingReadinessLabels(readiness: Pick<SubmissionReadiness, 'requirements'>, options: { forReview?: boolean } = {}): string[] {
  const reviewKeys = new Set(['reviewCurrent', 'peerApproval']);
  return [...new Set(readiness.requirements
    .filter((requirement) => requirement.state === 'outstanding' && !(options.forReview && requirement.scope === 'assessment' && reviewKeys.has(requirement.key)))
    .map((requirement) => requirement.label))];
}

/* ---- The Server Actions' results ---- */

/** A refused act: its family V sentence and kind, and the served status and closed reason when known. */
export type ReviewRefusalResult = {
  ok: false;
  kind: 'field' | 'blocked' | 'retryable';
  message: string;
  status?: number;
  reason?: string;
};

export type ReviewActionResult<T> = { ok: true; data: T } | ReviewRefusalResult;

/* ---- X-47's section markers (§2.2) ---- */

export type ReviewMarkerLabel = 'Changed since review' | 'Added since review' | 'Withdrawn since review';

/**
 * §2.2: while the review is withdrawn, the marker of each section whose content differs from the review: the Assessment
 * details, and each Risk by number (changed, added or withdrawn since). None for a reverted edit or a review that counts.
 */
export function changedSectionLabels(review: AssessmentReviewState): { assessment: ReviewMarkerLabel | null; risks: Readonly<Record<string, ReviewMarkerLabel>> } {
  const changed = review.state === 'withdrawn' ? review.changed : null;
  if (!changed) return { assessment: null, risks: {} };
  const risks: Record<string, ReviewMarkerLabel> = {};
  for (const number of changed.changedRiskNumbers) risks[number] = 'Changed since review';
  for (const number of changed.addedRiskNumbers) risks[number] = 'Added since review';
  for (const number of changed.withdrawnRiskNumbers) risks[number] = 'Withdrawn since review';
  return { assessment: changed.assessmentChanged ? 'Changed since review' : null, risks };
}

/* ---- Peer approval (§2.3, §3) ---- */

/** The peer approver's section id (§3). */
export const PEER_APPROVAL_ID = 'peer-approval';

/** Why a named colleague may not approve (§3's not-eligible line). */
export type NotEligibleBecause = 'raised' | 'assigned' | 'reviewed' | 'takes-part';

const notEligibleReasons: Readonly<Record<NotEligibleBecause, string>> = {
  raised: 'raised its request',
  assigned: 'are assigned to it',
  reviewed: 'reviewed it',
  'takes-part': 'take part in it as a risk owner or executive approver',
};

/** Asking needs a current review by the assignee, so the reviewer of record asked, even after the colleague takes the request (ruling 51). */
export const peerAskedLine = (review: Pick<AssessmentReviewState, 'reviewedBy'>, assignee: string): string => `${review.reviewedBy?.displayName ?? assignee} asked you to approve this assessment as the second Security Analyst.`;
export const notCurrentLine = (assignee: string): string => `The review you were asked to approve has changed, so there’s nothing to approve yet. ${assignee} will ask again.`;
export const notEligibleLine = (because: NotEligibleBecause): string => `You can’t approve this assessment because you ${notEligibleReasons[because]}.`;

/** §3's confirmation body, either side of the review's date, which the section renders in the viewer's time zone. */
export function approveConfirmationLine(reviewer: string, riskNumbers: readonly string[]): { before: string; after: string } {
  const risks = riskNumbers.length === 1 ? 'risk' : 'risks';
  return {
    before: `You confirm you have read the assessment ${reviewer} reviewed `,
    after: `, including its Critical ${risks}: ${riskNumbers.join(', ')}. Your approval counts only for this review: any later edit withdraws it.`,
  };
}

/**
 * Why the viewer, a named colleague the served act calls not eligible, may not approve: from the facts the page holds
 * (the viewer's IdamBox id, the assignee, the reviewer, the viewer's own parts), in Strapi's order. A viewer the page
 * cannot name by id gets no reason, since the assignee and the reviewer come before a part. Display only: Strapi's
 * eligibility rule decides (17.1-05).
 */
export function notEligibleBecause(input: { viewerId: string | null; assignedAnalystId: string | null; reviewedById: string | null; viewerTakesPart: boolean }): NotEligibleBecause | null {
  if (!input.viewerId) return null;
  if (input.viewerId === input.assignedAnalystId) return 'assigned';
  if (input.viewerId === input.reviewedById) return 'reviewed';
  if (input.viewerTakesPart) return 'takes-part';
  return null;
}

export const askedToast = (name: string): string => `Asked ${name} to approve.`;
export const askWithdrawnToast = (name: string): string => `Request to ${name} withdrawn.`;
export const approvedAsPeerToast = (assessmentNumber: string, assignee: string): string => `You approved ${assessmentNumber}. ${assignee} can now submit it.`;

/* ---- The submit confirmation (§2.4; D-21) ---- */

/** A risk as the confirmation counts it: who approves it, and whether an earlier round's decision stands. */
export type SubmitRisk = {
  documentId: string;
  riskNumber: string;
  withdrawn: boolean;
  executiveApprover: ReviewPerson | null;
  decisionOutlook: { stands: boolean; decidedBy: ReviewPerson | null; roundNumber: number | null } | null;
};

/** A person the confirmation names: from the served participants, with their owned risk count. */
export type SubmitParticipant = { documentId: string; displayName: string; parts: readonly string[]; ownedRiskCount: number };

export type SubmitConfirmationFacts = {
  roundNumber: number;
  intro: string;
  people: readonly string[];
  pause: string;
  voided: string | null;
  stand: string | null;
};

/** The longest message to the people deciding, counted after trimming (SubmitFinalAssessmentRequest). */
export const SUBMIT_MESSAGE_MAX_LENGTH = 2_000;
const SUBMIT_MESSAGE_TOO_LONG = 'Keep the message to 2,000 characters or fewer.';

/** The session store's kind for the submit message, kept per person and assessment until the submission succeeds. */
export const SUBMIT_MESSAGE_DRAFT = 'acceptance-round-message';

const riskCount = (count: number): string => `${formatCount(count)} ${count === 1 ? 'risk' : 'risks'}`;

/**
 * §2.4's facts from the served detail: the round this submission opens; each person and what they decide (`{name} ·
 * Risk owner of {k} {risk|risks}`, `· Executive approver of {k} {risk|risks}`); and, from round 2, the earlier decisions
 * voided because their risks changed and those that stand. Display only: Strapi opens the round and voids decisions.
 */
export function submitConfirmationFacts(input: {
  participants: readonly SubmitParticipant[];
  risks: readonly SubmitRisk[];
  acceptanceRound: Pick<AcceptanceRoundSummary, 'current' | 'latest'>;
}): SubmitConfirmationFacts {
  const roundNumber = (input.acceptanceRound.latest?.number ?? 0) + 1;
  const active = input.risks.filter((risk) => !risk.withdrawn);
  const approving = new Map<string, { person: ReviewPerson; count: number }>();
  for (const risk of active) {
    if (!risk.executiveApprover) continue;
    const entry = approving.get(risk.executiveApprover.documentId) ?? { person: risk.executiveApprover, count: 0 };
    entry.count += 1;
    approving.set(risk.executiveApprover.documentId, entry);
  }
  const people: string[] = [];
  const named = new Set<string>();
  for (const person of input.participants) {
    const owns = person.parts.includes('risk-owner') && person.ownedRiskCount > 0;
    const approves = approving.get(person.documentId);
    if (!owns && !approves) continue;
    named.add(person.documentId);
    people.push([person.displayName, ...(owns ? [`Risk owner of ${riskCount(person.ownedRiskCount)}`] : []), ...(approves ? [`Executive approver of ${riskCount(approves.count)}`] : [])].join(' · '));
  }
  for (const [id, { count, person }] of approving) {
    if (!named.has(id)) people.push(`${person.displayName} · Executive approver of ${riskCount(count)}`);
  }
  const outlooks = active.filter((risk) => risk.decisionOutlook !== null);
  const voided = outlooks.filter((risk) => !risk.decisionOutlook!.stands);
  const standing = outlooks.length - voided.length;
  const deciders = [...new Set(voided.flatMap((risk) => (risk.decisionOutlook!.decidedBy ? [risk.decisionOutlook!.decidedBy.displayName] : [])))];
  const voidedLine = roundNumber < 2 || voided.length === 0 ? null : `${formatCount(voided.length)} earlier ${voided.length === 1 ? 'decision is' : 'decisions are'} voided because ${voided.length === 1 ? 'its risk' : 'their risks'} changed: ${voided.map((risk) => risk.riskNumber).join(', ')}.${deciders.length > 0 ? ` ${englishList(deciders)} will decide again.` : ''}`;
  const standLine = roundNumber < 2 || standing === 0 ? null : `${formatCount(standing)} ${standing === 1 ? 'decision stands' : 'decisions stand'}.`;
  return {
    roundNumber,
    intro: `In acceptance round ${formatCount(roundNumber)}, each person decides their risks:`,
    people,
    pause: 'Editing pauses until you recall the round, or release the assessment and close the request.',
    voided: voidedLine,
    stand: standLine,
  };
}

/** §2.4's message hint. */
export const submitMessageHint = (roundNumber: number): string => `Shown with acceptance round ${formatCount(roundNumber)}. Plain text, up to 2,000 characters. It isn’t sent to the AI.`;

/** The message's field error, or null when it may be sent (§2.4). */
export function submitMessageError(message: string): string | null {
  return message.trim().length > SUBMIT_MESSAGE_MAX_LENGTH ? SUBMIT_MESSAGE_TOO_LONG : null;
}

/** §2.4's success toast. */
export const submittedToast = (roundNumber: number): string => `Final assessment submitted. Acceptance round ${formatCount(roundNumber)} is open.`;
