'use client';

import { BadgeCheckIcon, GavelIcon, Loader2Icon, LockKeyholeIcon, UserRoundSearchIcon } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';

import { ContestStatusBadge } from '@/components/csrm/contest-status-badge';
import { DetailSection } from '@/components/csrm/detail-section';
import { Skeleton } from '@/components/ui/skeleton';
import { LocalInstant } from '@/components/csrm/local-time';
import { landOn, useHashLanding } from '@/components/csrm/use-hash-landing';
import { ParticipationStatusBadge } from '@/components/csrm/participation-status-badge';
import { Button } from '@/components/ui/button';
import { successToast } from '@/components/ui/success-toast';
import { Textarea } from '@/components/ui/textarea';
import { toastAction } from '@/components/ui/toast-action';
import { summarizeReleaseReadiness, type ReadinessLinks } from '@/features/assessments/release-readiness-summary';
import { ResponseStageDialog } from '@/features/responses/response-dialog';
import { riskCardId, riskSheetHref } from '@/features/risk-curation/risk-curation-domain';
import { setExecutiveApproversAction } from '@/features/acceptance/acceptance-actions';
import { APPROVER_NAMING_UNAVAILABLE } from '@/features/acceptance/acceptance-lines';
import type { ReadinessFollows } from '@/features/assessments/assessment-schema';
import { landsClosedRound } from '@/features/acceptance/acceptance-domain';
import { returnedRoundLines } from '@/features/acceptance/returned-round-lines';
import { openPointsLabel, ownOpenPointLine, panelFilterHref, pointHash } from '@/features/contest-points/contest-domain';
import type { Participant } from '@/features/responses/response-domain';
import { englishList, formatCount } from '@/lib/copy/english';
import { clearSessionDraft, readSessionDraft, writeSessionDraft } from '@/lib/session-drafts/session-drafts';

import { markReviewedAction, setPeerApproverAction, submitFinalAssessmentAction, undoReviewAction } from './review-actions';
import {
  askedToast,
  askWithdrawnToast,
  markedReviewedToast,
  readinessCountLine,
  recalledRoundFacts,
  REVIEW_PANEL_DESCRIPTION,
  REVIEW_PANEL_ID,
  REVIEW_UNDONE,
  reviewStepStates,
  submitConfirmationFacts,
  submitMessageError,
  submitMessageHint,
  SUBMIT_MESSAGE_DRAFT,
  submittedToast,
  type AcceptanceRoundSummary,
  type AllowedAction,
  type AssessmentReviewState,
  type ReviewPerson,
  type ReviewRefusalResult,
  type ReviewStep,
  type ReviewStepAction,
  type ReviewStepLine,
  type SubmissionReadiness,
} from './review-domain';

/*
 * `Review and submit` (17.1-UI-SPEC §2.1 to §2.5; D-05 to D-14, D-19, D-21, D-56, D-62 to D-65; X-43): the served
 * submission readiness, then the ordered steps Review, Peer approval (only when the policy needs it) and Submit, each
 * with its badge, facts and at most one action, the earliest step with an action holding the one primary pill. The
 * editor loads this module with next/dynamic while no acceptance round is open, in place of release readiness. Mark
 * reviewed applies at once and rolls back on a refusal (§5 Optimistic UI); Strapi decides every act and re-checks it.
 */

/*
 * §2.3 (13 §6's frame): the colleague picker loads on demand when the analyst opens it, so the panel's first load carries
 * only this skeleton; its `loading` gives the picker a Suspense boundary of its own (16-15).
 */
const AskColleagueDialog = dynamic(() => import('./peer-approval').then((module) => module.AskColleagueDialog), {
  loading: () => <div aria-label="Loading Security Analysts" className="grid gap-2" role="status"><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-full" /></div>,
});

/** One active or withdrawn risk as the panel's figures and the submit confirmation read it. */
export type ReviewPanelRisk = {
  documentId: string;
  riskNumber: string;
  withdrawn: boolean;
  executiveApprover: ReviewPerson | null;
  decisionOutlook: { stands: boolean; decidedBy: ReviewPerson | null; roundNumber: number | null } | null;
};

export type ReviewPanelProps = {
  assessmentId: string;
  assessmentNumber: string;
  requestId: string;
  /** The session draft owner key; null keeps the submit message for this page only. */
  ownerKey: string | null;
  review: AssessmentReviewState;
  submissionReadiness: SubmissionReadiness;
  actions: readonly AllowedAction[];
  acceptanceRound: AcceptanceRoundSummary;
  /** The request's assigned Security Analyst, by display name; null when nobody holds the request. */
  assignedAnalystName: string | null;
  /** The signed-in analyst, named on an optimistic review. */
  viewer: ReviewPerson | null;
  /** Who decides, for the submit confirmation (§2.4). */
  participants: readonly Pick<Participant, 'documentId' | 'displayName' | 'parts' | 'ownedRiskCount'>[];
  risks: readonly ReviewPanelRisk[];
  /**
   * Phase 17.1 (17.1-14; 17.1-UI-SPEC §5.3): after a recall the page shows this panel again, and focus moves to its
   * heading once it renders; the editor is told so it asks only once.
   */
  focusHeading?: boolean;
  onHeadingFocused?: () => void;
  /** §2.4: the submission succeeded; the editor moves focus to the acceptance round panel's h2 once it renders. */
  onSubmitted?: () => void;
  /** 17.2-13 (§6.3): the served open contest points, which the returned round's rework line links to. */
  openContestPoints?: number;
  /** 18-17 (18-UI-SPEC §1.2): what a readiness row needs to open Risks with its cell active; by default the panel’s risks, with no scale. */
  readinessLinks?: ReadinessLinks;
};

/* 10 §14 anatomy, as the editor's Release readiness and the Release for response card render their rows. */
const linkClass = 'min-w-0 break-words text-text-link underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';
const rowClass = 'grid min-w-0 gap-1 rounded-md border border-border p-3';

const stepHeadingId = (key: ReviewStep['key']) => `${REVIEW_PANEL_ID}-step-${key}`;

/*
 * Phase 22 (22-30; D-11; 22-UI-SPEC §6.7): an item a configuration change raised says, after its line, which setting it
 * follows; `No executive approver needed` names the risks whose approver the current risk appetite no longer needs, each
 * with Clear. Display only: Strapi serves the items and re-checks every requirement when the analyst submits.
 */
const FOLLOWS_SETTINGS: Readonly<Record<NonNullable<ReadinessFollows>, string>> = Object.freeze({
  'risk-appetite': 'risk appetite',
  'rating-bands': 'rating bands',
  'peer-review': 'peer review setting',
});
const EXECUTIVE_APPROVER_NOT_NEEDED = 'executiveApproverNotNeeded';
const followsCaption = (follows: NonNullable<ReadinessFollows>): string => `Follows the current ${FOLLOWS_SETTINGS[follows]}.`;
const approverNotNeededLine = (riskNumbers: readonly string[]): string => riskNumbers.length === 1
  ? `${riskNumbers[0]} names an executive approver the current risk appetite no longer needs.`
  : `${formatCount(riskNumbers.length)} risks name an executive approver the current risk appetite no longer needs.`;
const clearedApproverToast = (riskNumber: string): string => `Cleared the executive approver on ${riskNumber}.`;

type Requirement = SubmissionReadiness['requirements'][number];
/** A risk whose served readiness says its executive approver is no longer needed, with what Clear sends and Undo restores. */
type ApproverNotNeeded = { requirement: Requirement; riskId: string; riskNumber: string; approver: ReviewPerson | null; follows: ReadinessFollows };

/** The not-needed approver items the page can clear: those naming a risk the panel holds. */
function approversNotNeeded(requirements: readonly Requirement[], risks: readonly ReviewPanelRisk[]): ApproverNotNeeded[] {
  return requirements.flatMap((requirement) => {
    if (requirement.scope !== 'risk' || requirement.key !== EXECUTIVE_APPROVER_NOT_NEEDED || requirement.state !== 'outstanding') return [];
    const risk = risks.find((candidate) => riskCardId(candidate.documentId) === requirement.destination)
      ?? risks.find((candidate) => candidate.riskNumber === requirement.riskNumber);
    return risk ? [{ requirement, riskId: risk.documentId, riskNumber: requirement.riskNumber, approver: risk.executiveApprover, follows: requirement.follows ?? null }] : [];
  });
}

/** The distinct settings the outstanding items followed, in served order (an item that follows none adds none). */
function followedSettings(requirements: readonly Requirement[]): NonNullable<ReadinessFollows>[] {
  const settings: NonNullable<ReadinessFollows>[] = [];
  for (const requirement of requirements) {
    if (requirement.state === 'outstanding' && requirement.follows && !settings.includes(requirement.follows)) settings.push(requirement.follows);
  }
  return settings;
}

function FollowsCaptions({ settings }: { settings: readonly NonNullable<ReadinessFollows>[] }) {
  return settings.map((follows) => <p className="text-xs text-foreground-secondary" key={follows}>{followsCaption(follows)}</p>);
}

/** The review the panel shows: an act applied at once, until the page's next read replaces the served one it was applied to. */
type ReviewOverlay = { review: AssessmentReviewState; base: AssessmentReviewState };

export function ReviewPanel(props: ReviewPanelProps) {
  const { acceptanceRound, actions, assessmentId, assessmentNumber, assignedAnalystName, requestId, review, risks, submissionReadiness, viewer } = props;
  const router = useRouter();
  const [overlay, setOverlay] = useState<ReviewOverlay | null>(null);
  const [pending, setPending] = useState(false);
  const [asking, setAsking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const shown = overlay && overlay.base === review ? overlay.review : review;
  const countId = useId();
  /* 18-17 (ruling 18): the figure opens a changed risk in its sheet on the Risks route, under Withdrawn for a withdrawn one. */
  const riskLinks = {
    byNumber: Object.fromEntries(risks.map((risk) => [risk.riskNumber, riskSheetHref({ assessmentId, riskNumber: risk.riskNumber, riskId: risk.documentId, withdrawn: risk.withdrawn })])),
    risks: `/app/review/assessments/${encodeURIComponent(assessmentId)}/risks`,
  };
  const view = reviewStepStates({ review: shown, actions, submissionReadiness, acceptanceRound, assignedAnalystName, riskLinks });
  /* §6.7: a cleared approver's item leaves the list at once; the page's next read no longer serves it. */
  const [cleared, setCleared] = useState<ReadonlySet<string>>(() => new Set());
  const notNeeded = approversNotNeeded(submissionReadiness.requirements, risks);
  const notNeededShown = notNeeded.filter((item) => !cleared.has(item.riskId));
  const notNeededRequirements = new Set(notNeeded.map((item) => item.requirement));
  const listed = submissionReadiness.requirements.filter((requirement) => !notNeededRequirements.has(requirement));
  const listedSummary = summarizeReleaseReadiness({ ready: submissionReadiness.ready, requirements: listed }, props.readinessLinks ?? {
    assessmentId,
    risks: risks.map((risk) => ({ documentId: risk.documentId, riskNumber: risk.riskNumber, withdrawal: risk.withdrawn ? true : null })),
    scale: null,
  });
  const summary = { ...listedSummary, met: listedSummary.met + notNeeded.length - notNeededShown.length, total: listedSummary.total + notNeeded.length };
  const followsOfItem = (key: string) => followedSettings(listed.filter((requirement) => requirement.scope === 'assessment' && requirement.key === key));
  const followsOfRisk = (riskNumber: string) => followedSettings(listed.filter((requirement) => requirement.scope === 'risk' && requirement.riskNumber === riskNumber));
  const notNeededFollows = followedSettings(notNeededShown.map((item) => item.requirement));
  const recalled = recalledRoundFacts(acceptanceRound);
  /* 17.2-UI-SPEC §6.3 (17.2-13; X-51; ruling 23): after a return, who sent the round back, when and why, and what is next. */
  const latest = acceptanceRound.latest;
  const returned = acceptanceRound.current === null && latest?.outcome === 'returned' && latest.closedAt
    ? { closedAt: latest.closedAt, lines: returnedRoundLines({ number: latest.number, closedAt: latest.closedAt, closedByName: latest.closedBy?.displayName ?? null, closedByParts: latest.closedByParts ?? null, message: latest.outcomeReason }) }
    : null;
  const openPoints = props.openContestPoints ?? 0;
  const contestPointsOf = (key: string): readonly { number: number; targetLabel: string }[] => {
    const requirement = submissionReadiness.requirements.find((candidate) => candidate.scope === 'assessment' && candidate.key === key && candidate.state === 'outstanding');
    return requirement && 'contestPoints' in requirement ? requirement.contestPoints ?? [] : [];
  };

  const apply = (next: AssessmentReviewState | null) => setOverlay(next === null ? null : { review: next, base: review });

  /* An analyst who takes part opens a return's notification at `#acceptance-round`; this panel tells of the closed round. */
  useHashLanding((id) => {
    const heading = landsClosedRound(id) ? document.getElementById(REVIEW_PANEL_ID) : null;
    if (heading) landOn(heading);
  });

  const { focusHeading = false, onHeadingFocused } = props;
  useEffect(() => {
    if (!focusHeading) return;
    document.getElementById(REVIEW_PANEL_ID)?.focus();
    onHeadingFocused?.();
  }, [focusHeading]);

  function refusedToast(result: ReviewRefusalResult, retry: () => void) {
    toast.error(result.message, {
      duration: Infinity,
      ...(result.kind === 'retryable'
        ? { action: toastAction('Try again', retry) }
        : result.kind === 'blocked' ? { action: toastAction('Refresh page', () => router.refresh()) } : {}),
    });
  }

  const hideApprover = (riskId: string, hidden: boolean) => setCleared((before) => {
    const next = new Set(before);
    if (hidden) next.add(riskId);
    else next.delete(riskId);
    return next;
  });

  function sendApprover(item: ApproverNotNeeded, approverId: string | null, approverName: string | null) {
    return setExecutiveApproversAction({
      assessmentId,
      requestId,
      items: [{ riskId: item.riskId, approverId }],
      approverName,
      riskNumbers: { [item.riskId]: item.riskNumber },
    }).catch(() => null);
  }

  /* §6.7 (X-14): Undo names the approver the clear replaced again; a refusal hides the item again with V2's copy. */
  async function restoreApprover(item: ApproverNotNeeded, previousApproverId: string) {
    hideApprover(item.riskId, false);
    const name = item.approver?.documentId === previousApproverId ? item.approver.displayName : null;
    const result = await sendApprover(item, previousApproverId, name);
    if (!result?.ok) {
      hideApprover(item.riskId, true);
      refusedToast(result ?? { ok: false, kind: 'retryable', message: APPROVER_NAMING_UNAVAILABLE }, () => { void restoreApprover(item, previousApproverId); });
      return;
    }
    router.refresh();
  }

  /* §6.7: Clear applies at once, confirms with Undo, or rolls back with V2's copy (`executiveApproverRefusal`). */
  async function clearApprover(item: ApproverNotNeeded) {
    hideApprover(item.riskId, true);
    const result = await sendApprover(item, null, null);
    if (!result?.ok) {
      hideApprover(item.riskId, false);
      refusedToast(result ?? { ok: false, kind: 'retryable', message: APPROVER_NAMING_UNAVAILABLE }, () => { void clearApprover(item); });
      return;
    }
    const previous = result.data.applied.find((applied) => applied.riskId === item.riskId)?.previousApproverId ?? null;
    successToast(clearedApproverToast(item.riskNumber), previous ? { action: toastAction('Undo', () => { void restoreApprover(item, previous); }) } : {});
    router.refresh();
  }

  async function undo(reviewedAt: string) {
    setPending(true);
    const result = await undoReviewAction({ assessmentId, requestId, reviewedAt }).catch(() => null);
    setPending(false);
    if (!result?.ok) {
      refusedToast(result ?? { ok: false, kind: 'retryable', message: 'The assessment service is unavailable. Please try again later.' }, () => { void undo(reviewedAt); });
      return;
    }
    apply(result.data);
    successToast(REVIEW_UNDONE);
    router.refresh();
  }

  async function markReviewed() {
    if (pending) return;
    const before = overlay;
    /* §2.1 (§5 Optimistic UI): Mark reviewed applies at once; step 1 shows Reviewed and focus stays on the step's heading. */
    apply({ ...shown, state: 'current', reviewedAt: new Date().toISOString(), reviewedBy: viewer, withdrawal: null });
    document.getElementById(stepHeadingId('review'))?.focus();
    setPending(true);
    const result = await markReviewedAction({ assessmentId, requestId, assignedAnalystName }).catch(() => null);
    setPending(false);
    if (!result?.ok) {
      setOverlay(before);
      refusedToast(result ?? { ok: false, kind: 'retryable', message: 'We couldn’t mark it reviewed. Try again.' }, () => { void markReviewed(); });
      return;
    }
    apply(result.data);
    const reviewedAt = result.data.reviewedAt;
    successToast(markedReviewedToast(assessmentNumber), reviewedAt ? { action: toastAction('Undo', () => { void undo(reviewedAt); }) } : {});
    router.refresh();
  }

  type PeerAsk = { approver: ReviewPerson | null; requestedAt: string | null };

  /* §2.3: one ask, or its Undo, against the colleague this page last saw asked (a compare-and-set). */
  const sendAsk = (approver: ReviewPerson | null, expected: ReviewPerson | null, named: ReviewPerson) => setPeerApproverAction({
    assessmentId,
    requestId,
    approverId: approver?.documentId ?? null,
    expectedApproverId: expected?.documentId ?? null,
    approverName: named.displayName,
    assignedAnalystName,
  }).catch(() => null);

  const withAsk = (base: AssessmentReviewState, next: PeerAsk): AssessmentReviewState => ({
    ...base,
    peerApproval: { ...base.peerApproval, state: next.approver ? 'asked' : 'not-asked', approver: next.approver, requestedAt: next.requestedAt },
  });

  async function undoAsk(colleague: ReviewPerson, previous: PeerAsk) {
    const before = overlay;
    apply(withAsk(shown, previous));
    setPending(true);
    const result = await sendAsk(previous.approver, colleague, colleague);
    setPending(false);
    if (!result?.ok) {
      setOverlay(before);
      refusedToast(result ?? { ok: false, kind: 'retryable', message: 'The assessment service is unavailable. Please try again later.' }, () => { void undoAsk(colleague, previous); });
      return;
    }
    apply(result.data);
    successToast(askWithdrawnToast(colleague.displayName));
    router.refresh();
  }

  async function ask(colleague: ReviewPerson) {
    if (pending) return;
    const before = overlay;
    const peer = shown.peerApproval;
    const previous: PeerAsk = peer.state === 'asked' ? { approver: peer.approver, requestedAt: peer.requestedAt } : { approver: null, requestedAt: null };
    /*
     * §2.3 (§5 Optimistic UI): the step shows Awaiting peer approval at once. The picker, closing, returns focus to its
     * opener, the step's button, which now reads `Ask someone else` (WA-07).
     */
    apply(withAsk(shown, { approver: colleague, requestedAt: new Date().toISOString() }));
    setPending(true);
    const result = await sendAsk(colleague, peer.approver, colleague);
    setPending(false);
    if (!result?.ok) {
      setOverlay(before);
      refusedToast(result ?? { ok: false, kind: 'retryable', message: `We couldn’t ask ${colleague.displayName}. Try again.` }, () => { void ask(colleague); });
      return;
    }
    apply(result.data);
    successToast(askedToast(colleague.displayName), { action: toastAction('Undo', () => { void undoAsk(colleague, previous); }) });
    router.refresh();
  }

  function act(action: ReviewStepAction) {
    if (action.kind === 'mark-reviewed') void markReviewed();
    if (action.kind === 'ask-peer' || action.kind === 'ask-again') setAsking(true);
    if (action.kind === 'submit') setSubmitting(true);
  }

  return (
    <DetailSection description={REVIEW_PANEL_DESCRIPTION} headingFocusable headingId={REVIEW_PANEL_ID} title="Review and submit">
      <div className="grid min-w-0 gap-4">
        {/* §6.3 (WH-08): above the readiness, the Returned badge, who sent the round back and why, and the rework line. */}
        {returned ? (
          <div className="grid gap-2 rounded-md border border-border p-3">
            <ContestStatusBadge family="acceptanceRoundOutcome" value="returned" />
            <p className="text-sm tabular-nums">{returned.lines.analystLead}<LocalInstant style="date-time" value={returned.closedAt} />{returned.lines.analystTail}</p>
            {returned.lines.quotedMessage ? (
              <div className="grid gap-1">
                <p className="micro-label text-muted-foreground">{returned.lines.messageLabel}</p>
                <blockquote className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{returned.lines.quotedMessage}</blockquote>
              </div>
            ) : null}
            <p className="text-sm tabular-nums">
              {returned.lines.analystRework}
              {openPoints > 0 ? <>{' '}<a className="record-link tabular-nums" href={panelFilterHref('', { points: 'open' })}>{openPointsLabel(openPoints)}</a></> : null}
            </p>
          </div>
        ) : null}
        <p aria-atomic="true" aria-live="polite" className="text-sm font-medium tabular-nums" id={countId}>{readinessCountLine(summary)}</p>
        {summary.outstandingAssessment.length + summary.outstandingRisks.length + notNeededShown.length > 0 ? (
          <ul aria-labelledby={countId} className="grid gap-2 text-sm">
            {summary.outstandingAssessment.map((item) => (
              <li className={rowClass} key={item.key}>
                {item.href ? <a className={linkClass} href={item.href}>{item.label}</a> : <span className="min-w-0 break-words">{item.label}</span>}
                <FollowsCaptions settings={followsOfItem(item.key)} />
                {/* 17.2-UI-SPEC §7 (17.2-13; D-12): the served item lists each open point, linked to its sheet. */}
                {contestPointsOf(item.key).length > 0 ? (
                  <ul className="grid gap-1">
                    {contestPointsOf(item.key).map((point) => <li key={point.number}><a className="record-link tabular-nums [overflow-wrap:anywhere]" href={pointHash(point.number)}>{ownOpenPointLine({ number: point.number, target: { label: point.targetLabel } })}</a></li>)}
                  </ul>
                ) : null}
              </li>
            ))}
            {summary.outstandingRisks.map((row, index) => (
              /*
               * The editor's Release readiness anatomy: the link reads `{risk number}: {n} outstanding` and what is
               * missing is its description, so the Release for response card's `Missing:` line stays the page's only one
               * (executor decision, 17.1-13).
               */
              <li className={rowClass} key={row.href}>
                <a aria-describedby={`${countId}-risk-${index}`} className={linkClass} href={row.href}>{`${row.riskNumber}: ${row.outstanding.toLocaleString('en-AU')} outstanding`}</a>
                <span className="break-words text-xs text-muted-foreground" id={`${countId}-risk-${index}`}>{englishList(row.missing)}</span>
                <FollowsCaptions settings={followsOfRisk(row.riskNumber)} />
              </li>
            ))}
            {notNeededShown.length > 0 ? (
              <li className={rowClass}>
                <span className="min-w-0 break-words font-medium">{notNeededShown[0]!.requirement.label}</span>
                <p className="break-words tabular-nums">{approverNotNeededLine(notNeededShown.map((item) => item.riskNumber))}</p>
                <ul className="grid gap-1">
                  {notNeededShown.map((item) => (
                    <li className="flex min-w-0 flex-wrap items-center gap-2" key={item.riskId}>
                      {notNeededShown.length > 1 ? <span className="tabular-nums">{item.riskNumber}</span> : null}
                      <Button aria-label={`Clear the executive approver on ${item.riskNumber}`} className="max-md:min-h-11" onClick={() => { void clearApprover(item); }} size="sm" type="button" variant="outline">Clear</Button>
                    </li>
                  ))}
                </ul>
                <FollowsCaptions settings={notNeededFollows} />
              </li>
            ) : null}
          </ul>
        ) : null}
        {recalled ? (
          <p className="text-xs text-muted-foreground">
            Acceptance round {recalled.number.toLocaleString('en-AU')} was recalled <LocalInstant style="date" value={recalled.recalledAt} />. Submitting opens round {recalled.next.toLocaleString('en-AU')}.
          </p>
        ) : null}
        <ol aria-label="Steps" className="grid gap-4">
          {view.steps.map((step) => (
            <li className="grid min-w-0 gap-2" key={step.key}>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-heading-sm" id={stepHeadingId(step.key)} tabIndex={-1}>{step.title}</h3>
                {step.badge ? <ParticipationStatusBadge {...step.badge} live /> : null}
              </div>
              {step.lines.map((line, index) => <StepLine key={index} line={line} />)}
              {step.figure ? <a className="record-link justify-self-start text-sm font-medium tabular-nums" href={step.figure.href}>{step.figure.text}</a> : null}
              {step.key === 'review' && view.peerCaption ? <p className="text-xs text-muted-foreground">{view.peerCaption}</p> : null}
              {step.action ? <StepButton action={step.action} disabled={pending} onClick={() => act(step.action!)} /> : null}
            </li>
          ))}
        </ol>
        <SubmitConfirmation
          acceptanceRound={acceptanceRound}
          assessmentId={assessmentId}
          assessmentNumber={assessmentNumber}
          assignedAnalystName={assignedAnalystName}
          onOpenChange={setSubmitting}
          onSubmitted={props.onSubmitted}
          open={submitting}
          ownerKey={props.ownerKey}
          participants={props.participants}
          requestId={requestId}
          risks={risks}
        />
        {asking ? (
          <AskColleagueDialog
            assessmentId={assessmentId}
            currentApproverId={shown.peerApproval.state === 'asked' ? shown.peerApproval.approver?.documentId ?? null : null}
            onAsk={(colleague) => { void ask(colleague); }}
            onOpenChange={setAsking}
            open
          />
        ) : null}
        {view.who ? (
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            {view.who.lock ? <LockKeyholeIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" /> : null}{view.who.text}
          </p>
        ) : null}
      </div>
    </DetailSection>
  );
}

const actionIcons: Readonly<Record<ReviewStepAction['kind'], ReactNode>> = {
  'mark-reviewed': <BadgeCheckIcon aria-hidden="true" />,
  'ask-peer': <UserRoundSearchIcon aria-hidden="true" />,
  'ask-again': null,
  submit: <GavelIcon aria-hidden="true" />,
};

function StepButton({ action, disabled, onClick }: { action: ReviewStepAction; disabled: boolean; onClick: () => void }) {
  return (
    <Button
      aria-disabled={disabled || undefined}
      className="justify-self-start max-md:min-h-11"
      data-emphasis={action.emphasis}
      onClick={() => { if (!disabled) onClick(); }}
      size={action.emphasis === 'ghost' ? 'sm' : 'default'}
      type="button"
      variant={action.emphasis === 'primary' ? 'default' : action.emphasis}
    >
      {actionIcons[action.kind]}{action.label}
    </Button>
  );
}

/** A step's line, with any instant in the viewer's time zone (§2.1, §2.3). */
function StepLine({ line }: { line: ReviewStepLine }) {
  const caption = 'text-xs text-muted-foreground';
  switch (line.kind) {
    case 'text':
      return <p className="text-sm text-muted-foreground">{line.text}</p>;
    case 'reviewed':
      return <p className={caption}>Reviewed <LocalInstant style="date-time" value={line.at} /> by {line.by}</p>;
    case 'withdrawn':
      return <p className="text-sm">{line.by} changed {line.what} <LocalInstant style="date-time" value={line.at} />, which withdrew the review.</p>;
    case 'withdrawn-act':
      return <p className="text-sm">{line.before} <LocalInstant style="date-time" value={line.at} />{line.after}</p>;
    case 'asked':
      return <p className={caption}>Asked {line.name} <LocalInstant style="date-time" value={line.at} /></p>;
    case 'approved':
      return <p className={caption}>Approved <LocalInstant style="date-time" value={line.at} /> by {line.by}</p>;
  }
}

/*
 * §2.4: the governance confirmation (640px; a full-screen sheet below 768px): who decides what in the round it opens, the
 * voids and standing decisions from round 2, that editing pauses, and the optional message, kept in the session store
 * until the submission succeeds, so Escape, a refusal or a navigation never loses it. Strapi re-checks readiness.
 */
function SubmitConfirmation({ acceptanceRound, assessmentId, assessmentNumber, assignedAnalystName, onOpenChange, onSubmitted, open, ownerKey, participants, requestId, risks }: {
  acceptanceRound: AcceptanceRoundSummary;
  assessmentId: string;
  assessmentNumber: string;
  assignedAnalystName: string | null;
  onOpenChange: (open: boolean) => void;
  onSubmitted: (() => void) | undefined;
  open: boolean;
  ownerKey: string | null;
  participants: ReviewPanelProps['participants'];
  requestId: string;
  risks: readonly ReviewPanelRisk[];
}) {
  const router = useRouter();
  const facts = submitConfirmationFacts({ participants, risks, acceptanceRound });
  const [message, setMessage] = useState('');
  const [messageError, setMessageError] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [restored, setRestored] = useState(false);
  const submitted = useRef(false);
  const messageField = useRef<HTMLTextAreaElement>(null);
  const messageId = useId();
  const hintId = `${messageId}-hint`;
  const errorId = `${messageId}-error`;

  /* §2.4: a reopened confirmation restores the kept message; a page without a key keeps it while the page is open. */
  if (open && !restored) {
    setRestored(true);
    const kept = ownerKey ? readSessionDraft(SUBMIT_MESSAGE_DRAFT, ownerKey, assessmentId) : null;
    if (kept !== null) setMessage(kept);
    setMessageError(null);
    setRefusal(null);
    submitted.current = false;
  }
  if (!open && restored) setRestored(false);

  const keep = (value: string) => {
    if (ownerKey) writeSessionDraft(SUBMIT_MESSAGE_DRAFT, ownerKey, assessmentId, value);
  };

  async function confirm() {
    if (pending) return;
    const error = submitMessageError(message);
    setMessageError(error);
    if (error) {
      messageField.current?.focus();
      return;
    }
    setRefusal(null);
    setPending(true);
    const trimmed = message.trim();
    const result = await submitFinalAssessmentAction({ assessmentId, requestId, ...(trimmed ? { message: trimmed } : {}), roundNumber: facts.roundNumber, assignedAnalystName }).catch(() => null);
    setPending(false);
    if (!result?.ok) {
      if (result?.kind === 'field') {
        setMessageError(result.message);
        messageField.current?.focus();
      } else setRefusal(result?.message ?? 'We couldn’t submit the final assessment. Try again.');
      /* V3: a submission the server found not ready refreshes the panel's checklist behind the dialog. */
      if (result?.reason === 'SUBMISSION_NOT_READY' || result?.reason === 'PEER_APPROVAL_REQUIRED') router.refresh();
      return;
    }
    submitted.current = true;
    if (ownerKey) clearSessionDraft(SUBMIT_MESSAGE_DRAFT, ownerKey, assessmentId);
    setMessage('');
    onOpenChange(false);
    onSubmitted?.();
    successToast(submittedToast(result.data.number));
    router.refresh();
  }

  return (
    <ResponseStageDialog
      actions={(
        <>
          <Button disabled={pending} onClick={() => onOpenChange(false)} type="button" variant="outline">Keep editing</Button>
          <Button aria-disabled={pending || undefined} onClick={confirm} type="button">
            {pending ? <><Loader2Icon aria-hidden="true" className="animate-spin motion-reduce:animate-none" />Submitting…</> : 'Submit final assessment'}
          </Button>
        </>
      )}
      onCloseAutoFocus={(event) => {
        /*
         * §2.4: after a submission this panel leaves once the refreshed page shows the round, so focus waits on the page
         * title until the editor moves it to the acceptance round panel's h2, which loads on demand (WA-03).
         */
        if (!submitted.current) return;
        event.preventDefault();
        const target = document.querySelector<HTMLElement>('h1');
        if (!target) return;
        if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
        target.focus();
      }}
      onOpenChange={(next) => { if (!pending) onOpenChange(next); }}
      open={open}
      size="form"
      title={`Submit the final assessment for ${assessmentNumber}?`}
    >
      <p className="text-sm">{facts.intro}</p>
      <ul className="grid gap-1 text-sm">
        {facts.people.map((line) => <li className="[overflow-wrap:anywhere]" key={line}>{line}</li>)}
      </ul>
      {facts.voided ? <p className="text-sm">{facts.voided}</p> : null}
      {facts.stand ? <p className="text-sm text-muted-foreground">{facts.stand}</p> : null}
      <p className="text-sm">{facts.pause}</p>
      <div className="grid gap-2">
        <label className="text-sm font-medium" htmlFor={messageId}>Message to the people deciding (optional)</label>
        <Textarea
          aria-describedby={messageError ? `${errorId} ${hintId}` : hintId}
          aria-invalid={messageError ? true : undefined}
          id={messageId}
          onChange={(event) => {
            setMessage(event.target.value);
            keep(event.target.value);
            if (messageError) setMessageError(null);
          }}
          ref={messageField}
          value={message}
        />
        {messageError ? <p className="text-sm text-destructive" id={errorId}>{messageError}</p> : null}
        <p className="text-xs text-muted-foreground" id={hintId}>{submitMessageHint(facts.roundNumber)}</p>
      </div>
      {refusal ? <p className="text-sm text-destructive" role="alert">{refusal}</p> : null}
    </ResponseStageDialog>
  );
}
