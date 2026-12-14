'use client';

import { ChevronDownIcon, ChevronUpIcon, CircleCheckBigIcon, CirclePauseIcon, CornerDownLeftIcon, CornerUpLeftIcon, Loader2Icon, LockKeyholeIcon } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';

import { LocalInstant } from '@/components/csrm/local-time';
import { landOn, useHashLanding } from '@/components/csrm/use-hash-landing';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { successToast } from '@/components/ui/success-toast';
import { Textarea } from '@/components/ui/textarea';
import { releaseAssessmentAction } from '@/features/assessments/assessment-actions';
import type { ParticipantAcceptanceRound, ReleasedAssessmentDetail } from '@/features/assessments/assessment-schema';
import { ResponseStageDialog } from '@/features/responses/response-dialog';
import { actionOf, type AcceptanceRoundSummary, type AllowedAction, type ReviewPerson, type ViewerIdentity } from '@/features/review/review-domain';
import { clearSessionDraft, readSessionDraft, writeSessionDraft } from '@/lib/session-drafts/session-drafts';

import { readAcceptanceRoundsAction, recallAcceptanceRoundAction } from './acceptance-actions';

import {
  ACCEPTANCE_ROUND_HEADING_ID,
  ACCEPTANCE_ROUND_ID,
  decisionOutlookLines,
  earlierRounds,
  earlierRoundsToggle,
  landsClosedRound,
  otherAnalystLine,
  RECALL_REASON_DRAFT,
  RECALL_REASON_LABEL,
  recallConfirmation,
  recalledToast,
  recallReasonError,
  type EarlierRound,
  releaseConfirmationFacts,
  releasedToast,
  onlyContestPointsBlockRelease,
  releaseReadinessLine,
  roundProgress,
  waitingOnLines,
} from './acceptance-domain';
import type { DecisionBlock } from './decision-record-model';
import { YOUR_DECISIONS_HEADING_ID, YOUR_DECISIONS_ID } from './acceptance-domain';
import { participantRoundPanel, type ParticipantAcceptanceRisk } from './participant-acceptance-lines';
import type { ReturnedRoundOutcome } from './returned-round-lines';
import { openPointsLabel, ownOpenPointLine, panelFilterHref, pointHash, sendBackLine } from '@/features/contest-points/contest-domain';
import type { ContestActReason } from '@/features/contest-points/contest-schema';

/*
 * Phase 17.2 (17.2-13; ruling 33): the send-back confirmation loads on demand, only once its control is used, so the
 * participant page's and the editor's first loads carry only the control.
 */
const SendBackDialog = dynamic(() => import('@/features/contest-points/send-back-dialog').then((module) => module.SendBackDialog), {
  loading: () => null,
});
/* 17.2-13 (§6.3; ruling 33): a returned round's badge and body load on demand, only once a round is returned. */
const ReturnedRoundBadge = dynamic(() => import('./returned-round').then((module) => module.ReturnedRoundBadge), {
  loading: () => null,
});
const ReturnedEarlierLine = dynamic(() => import('./returned-round').then((module) => module.ReturnedEarlierLine), {
  loading: () => null,
});
const ReturnedRoundBody = dynamic(() => import('./returned-round').then((module) => module.ReturnedRoundBody), {
  loading: () => <div aria-label="Loading the returned round" className="grid gap-2" role="status"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-12 w-full" /></div>,
});

/*
 * The analyst form of the acceptance round panel (17.1-UI-SPEC §5.1, §5.3; D-22, D-25, D-41, D-42, D-62, D-63; X-36 as
 * amended by X-46). While a round is open it takes `Review and submit`'s place: the round, the pause, who submitted it and
 * the message, the progress with its figure link, who it waits on, readiness, and for the assigned analyst `Recall round
 * {n}` always and `Release and close` once every risk has a valid decision. Release and close sends the round number and
 * the newest decision the page shows (a compare-and-set, T-17.1-52) through its governance confirmation. The editor loads
 * this module with next/dynamic (D-65), so it is zod-free. Strapi decides every act and re-checks it.
 */

/* 17.2-UI-SPEC §7 (17.2-13; D-12): the readiness line when only contest points block release (the analyst's alone). */
const CONTEST_RELEASE_LINE = 'Release and close once every contest point is answered.';

/** One active risk's decision block, as the confirmation counts them. */
export type AcceptancePanelRisk = { documentId: string; riskNumber: string; decision: DecisionBlock };

export type AcceptanceRoundPanelProps = {
  assessmentId: string;
  assessmentNumber: string;
  requestId: string;
  requestNumber: string;
  round: AcceptanceRoundSummary;
  actions: readonly AllowedAction[];
  /** The request's assigned Security Analyst; null when nobody holds the request. */
  assignedAnalyst: ReviewPerson | null;
  viewer: ViewerIdentity | null;
  /** Whether the review policy needs a peer approval, which the recall confirmation says must be asked again. */
  peerApprovalRequired: boolean;
  risks: readonly AcceptancePanelRisk[];
  /** The served release-and-close readiness (`releaseReadiness.ready`), the same for every viewer. */
  releaseReady: boolean;
  /** 17.2-13 (§7): the served release readiness's items, for the contest item and its points. */
  releaseReadiness?: { requirements: readonly { key: string; label: string; state: string; contestPoints?: readonly { number: number; targetLabel: string }[] }[] } | null;
  /** 17.2-13 (§7): the served open contest points, which the contest line's figure links to. */
  openContestPoints?: number;
  /** The analyst's next review date, when set, which release and close compares with the decisions' dates. */
  nextReviewDate: string | null;
  /** The session draft owner key; null keeps the recall reason for this page only. */
  ownerKey: string | null;
  /** Opens Identified risks with `Show: Awaiting a decision` (§5.2). */
  onShowAwaiting: () => void;
  onReleased: (detail: ReleasedAssessmentDetail) => void;
  onRecalled: (round: NonNullable<AcceptanceRoundSummary['latest']>) => void;
  /** §2.4: after a submission, focus moves to the h2 once this panel renders; the editor is told so it asks only once. */
  focusHeading?: boolean;
  onHeadingFocused?: () => void;
};

export function AcceptanceRoundPanel(props: AcceptanceRoundPanelProps) {
  const { actions, assignedAnalyst, onShowAwaiting, round, viewer } = props;
  const [releasing, setReleasing] = useState(false);
  const [recalling, setRecalling] = useState(false);
  const view = roundProgress(round);
  const current = round.current;
  const { focusHeading = false, onHeadingFocused } = props;
  useEffect(() => {
    if (!focusHeading || !current) return;
    document.getElementById(ACCEPTANCE_ROUND_HEADING_ID)?.focus();
    onHeadingFocused?.();
  }, [focusHeading, current]);
  if (!view || !current) return null;
  /*
   * The assigned analyst is the one Strapi lets recall the open round (its controller refusal first): the page knows the
   * signed-in analyst by name only, so who may act follows the served act, never an identity comparison (17.1-18).
   */
  const isAssignee = viewer !== null && actionOf(actions, 'recall')?.allowed === true;
  /*
   * The readiness line is the round's, from the served readiness every viewer reads alike (WA-02); the served act is the
   * viewer's own, so it says only whether this analyst may release now. An act the detail does not report is refused.
   */
  const ready = props.releaseReady;
  const contestOnly = onlyContestPointsBlockRelease(props.releaseReadiness);
  const contestItem = props.releaseReadiness?.requirements.find((requirement) => requirement.key === 'noContestPointOpen' && requirement.state === 'outstanding') ?? null;
  const mayRelease = isAssignee && actionOf(actions, 'release-and-close')?.allowed === true;
  const waiting = waitingOnLines(round.waitingOn);
  const other = isAssignee ? null : otherAnalystLine(assignedAnalyst?.displayName ?? null);

  return (
    <section aria-labelledby={ACCEPTANCE_ROUND_HEADING_ID} className="w-full scroll-mt-20 focus-visible:outline-none" id={ACCEPTANCE_ROUND_ID} tabIndex={-1}>
      <Card>
        <CardHeader className="grid gap-2">
          <h2 className="text-heading-md focus-visible:outline-none" id={ACCEPTANCE_ROUND_HEADING_ID} tabIndex={-1}>{view.title}</h2>
          <p className="flex items-start gap-2 text-sm font-medium"><CirclePauseIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />{view.pause}</p>
        </CardHeader>
        <CardContent className="grid min-w-0 gap-4">
          <p className="text-xs text-muted-foreground">
            Submitted <LocalInstant style="date-time" value={current.openedAt} />{current.openedBy ? ` by ${current.openedBy.displayName}` : null}
          </p>
          {round.criteriaDifferFromCurrent === true ? (
            /* 22-UI-SPEC §6.7 (D-11): the open round keeps the criteria it opened with; the next submission takes the current ones. */
            <p className="text-xs text-foreground-secondary">
              This round follows the risk criteria as they stood when it opened on <LocalInstant style="date" value={current.openedAt} />. The next submission uses the current criteria.
            </p>
          ) : null}
          {current.message ? (
            <div className="grid gap-1">
              <p className="micro-label text-muted-foreground">Message to the people deciding</p>
              <blockquote className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{`“${current.message}”`}</blockquote>
            </div>
          ) : null}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p aria-atomic="true" aria-live="polite" className="text-sm font-medium tabular-nums">{view.progress}</p>
            {view.figure ? (
              <button className="text-sm tabular-nums text-text-link underline underline-offset-4" onClick={onShowAwaiting} type="button">{view.figure}</button>
            ) : null}
          </div>
          {waiting.length > 0 ? (
            <div className="grid gap-1">
              <p className="micro-label text-muted-foreground" id={`${ACCEPTANCE_ROUND_ID}-waiting`}>Waiting on</p>
              <ul aria-labelledby={`${ACCEPTANCE_ROUND_ID}-waiting`} className="grid gap-1 text-sm tabular-nums">
                {waiting.map((line) => <li className="[overflow-wrap:anywhere]" key={line}>{line}</li>)}
              </ul>
            </div>
          ) : null}
          {ready
            ? <p className="flex items-start gap-2 text-sm font-medium"><CircleCheckBigIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />{releaseReadinessLine(true)}</p>
            : (
              <p className="text-sm text-muted-foreground">
                {contestOnly ? CONTEST_RELEASE_LINE : releaseReadinessLine(false)}
                {contestOnly && (props.openContestPoints ?? 0) > 0 ? <>{' '}<a className="record-link tabular-nums" href={panelFilterHref('', { points: 'open' })}>{openPointsLabel(props.openContestPoints ?? 0)}</a></> : null}
              </p>
            )}
          {contestItem ? (
            /* §7: the served `No contest point open` item, each open point linked to its sheet. */
            <div className="grid gap-1 text-sm">
              <p className="font-medium">{contestItem.label}</p>
              {contestItem.contestPoints?.length ? (
                <ul className="grid gap-1">
                  {contestItem.contestPoints.map((point) => <li key={point.number}><a className="record-link tabular-nums [overflow-wrap:anywhere]" href={pointHash(point.number)}>{ownOpenPointLine({ number: point.number, target: { label: point.targetLabel } })}</a></li>)}
                </ul>
              ) : null}
            </div>
          ) : null}
          {isAssignee ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              {mayRelease ? (
                <Button className="max-md:min-h-11" onClick={() => setReleasing(true)} type="button">
                  <LockKeyholeIcon aria-hidden="true" />Release and close
                </Button>
              ) : null}
              <Button className="max-md:min-h-11" onClick={() => setRecalling(true)} type="button" variant="outline">
                <CornerUpLeftIcon aria-hidden="true" />{`Recall round ${current.number.toLocaleString('en-AU')}`}
              </Button>
            </div>
          ) : other ? <p className="text-sm text-muted-foreground">{other}</p> : null}
          {earlierRoundsToggle(current.number) ? <EarlierRounds assessmentId={props.assessmentId} openRoundNumber={current.number} /> : null}
        </CardContent>
      </Card>
      {mayRelease ? <ReleaseAndCloseDialog {...props} onOpenChange={setReleasing} open={releasing} /> : null}
      {isAssignee ? <RecallDialog {...props} onOpenChange={setRecalling} open={recalling} /> : null}
    </section>
  );
}

/*
 * §5.3: release and close's governance confirmation (640px; a full-screen sheet below 768px): what it does, with each
 * risk's decision counted and the next review date. It sends the served round and last decision, null included for a
 * round that holds no decision row (record 3's amendment of 2026-11-15, ruling 40), keeps V5's refusal
 * above its actions and the dialog open, and on success hands the released assessment to the editor. Nothing is undone.
 */
export function ReleaseAndCloseDialog({ assessmentId, assessmentNumber, assignedAnalyst, nextReviewDate, onOpenChange, onReleased, open, requestNumber, risks, round }: AcceptanceRoundPanelProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const released = useRef(false);
  const facts = releaseConfirmationFacts({ assessmentNumber, requestNumber, blocks: risks.map((risk) => risk.decision), nextReviewDate });
  const current = round.current;

  async function confirm() {
    if (pending || !current) return;
    setRefusal(null);
    setPending(true);
    const result = await releaseAssessmentAction({
      assessmentId,
      roundNumber: current.number,
      lastDecisionId: round.lastDecisionId,
      assignedAnalystName: assignedAnalyst?.displayName ?? null,
    }).catch(() => null);
    setPending(false);
    if (!result?.ok) {
      setRefusal(result?.formError ?? 'We couldn’t release and close. Nothing changed. Try again.');
      return;
    }
    released.current = true;
    onOpenChange(false);
    onReleased(result.data);
    successToast(releasedToast(assessmentNumber, requestNumber));
    router.refresh();
  }

  return (
    <ResponseStageDialog
      actions={(
        <>
          <Button disabled={pending} onClick={() => onOpenChange(false)} type="button" variant="outline">Keep round open</Button>
          <Button aria-disabled={pending || undefined} onClick={confirm} type="button">
            {pending ? <><Loader2Icon aria-hidden="true" className="animate-spin motion-reduce:animate-none" />Releasing…</> : <><LockKeyholeIcon aria-hidden="true" />Release and close</>}
          </Button>
        </>
      )}
      onCloseAutoFocus={(event) => {
        /* §5.3: on success the page re-renders as released and the editor moves focus to the page title. */
        if (released.current) event.preventDefault();
      }}
      onOpenChange={(next) => { if (!pending) onOpenChange(next); }}
      open={open}
      size="form"
      title={facts.title}
    >
      <ul className="grid list-disc gap-1 pl-5 text-sm">
        {facts.items.map((item) => <li key={item}>{item}</li>)}
      </ul>
      {refusal ? <p className="text-sm text-destructive" role="alert">{refusal}</p> : null}
    </ResponseStageDialog>
  );
}

/*
 * §5.3: the recall's governance confirmation (640px; a full-screen sheet below 768px), with the required reason that
 * participants will see (Orchestrator amendments 1 and 4), checked on blur and on confirm and kept in the session store
 * until the recall succeeds, so Escape, a refusal or a navigation never loses it (17 amendment 1). No Undo.
 */
export function RecallDialog({ assessmentId, assignedAnalyst, onOpenChange, onRecalled, open, ownerKey, peerApprovalRequired, requestId, round }: AcceptanceRoundPanelProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const current = round.current;
  const [reason, setReason] = useState(() => (ownerKey ? readSessionDraft(RECALL_REASON_DRAFT, ownerKey, assessmentId) ?? '' : ''));
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const fieldId = useId();
  const errorId = `${fieldId}-error`;
  if (!current) return null;
  const copy = recallConfirmation(current.number, peerApprovalRequired);

  const keep = (value: string) => {
    if (ownerKey) writeSessionDraft(RECALL_REASON_DRAFT, ownerKey, assessmentId, value);
  };

  async function confirm() {
    if (pending || !current) return;
    const error = recallReasonError(reason);
    setReasonError(error);
    if (error) {
      field.current?.focus();
      return;
    }
    setRefusal(null);
    setPending(true);
    const result = await recallAcceptanceRoundAction({
      assessmentId,
      requestId,
      roundNumber: current.number,
      reason: reason.trim(),
      assignedAnalystName: assignedAnalyst?.displayName ?? null,
    }).catch(() => null);
    setPending(false);
    if (!result?.ok) {
      if (result?.kind === 'field') {
        setReasonError(result.message);
        field.current?.focus();
      } else setRefusal(result?.message ?? 'We couldn’t recall the round. Try again.');
      return;
    }
    if (ownerKey) clearSessionDraft(RECALL_REASON_DRAFT, ownerKey, assessmentId);
    setReason('');
    onOpenChange(false);
    onRecalled(result.data);
    successToast(recalledToast(current.number));
    router.refresh();
  }

  return (
    <ResponseStageDialog
      actions={(
        <>
          <Button disabled={pending} onClick={() => onOpenChange(false)} type="button" variant="outline">Keep round open</Button>
          <Button aria-disabled={pending || undefined} onClick={confirm} type="button">
            {pending ? <><Loader2Icon aria-hidden="true" className="animate-spin motion-reduce:animate-none" />Recalling…</> : copy.confirm}
          </Button>
        </>
      )}
      onOpenChange={(next) => { if (!pending) onOpenChange(next); }}
      open={open}
      size="form"
      title={copy.title}
    >
      <p className="text-sm">{copy.body}</p>
      <div className="grid gap-2">
        <label className="text-sm font-medium" htmlFor={fieldId}>{RECALL_REASON_LABEL}</label>
        <Textarea
          aria-describedby={reasonError ? errorId : undefined}
          aria-invalid={reasonError ? true : undefined}
          id={fieldId}
          onBlur={() => setReasonError(recallReasonError(reason))}
          onChange={(event) => {
            setReason(event.target.value);
            keep(event.target.value);
            if (reasonError) setReasonError(null);
          }}
          ref={field}
          required
          value={reason}
        />
        {reasonError ? <p className="text-sm text-destructive" id={errorId}>{reasonError}</p> : null}
      </div>
      {refusal ? <p className="text-sm text-destructive" role="alert">{refusal}</p> : null}
    </ResponseStageDialog>
  );
}

/*
 * §5.1 (X-36): `Earlier rounds ({k})`, an outline small toggle revealing one line per earlier round with its dates and
 * recall reason, read once when first opened. A failed read says so, and the next opening reads again.
 */
function EarlierRounds({ assessmentId, openRoundNumber }: { assessmentId: string; openRoundNumber: number }) {
  const [shown, setShown] = useState(false);
  const [rounds, setRounds] = useState<readonly EarlierRound[] | null>(null);
  const [failed, setFailed] = useState(false);
  const listId = useId();

  async function toggle() {
    const next = !shown;
    setShown(next);
    if (!next || rounds !== null) return;
    setFailed(false);
    const result = await readAcceptanceRoundsAction({ assessmentId }).catch(() => null);
    if (!result?.ok) {
      setFailed(true);
      return;
    }
    setRounds(earlierRounds(result.data.rounds, openRoundNumber));
  }

  return (
    <div className="grid gap-2">
      <Button aria-controls={listId} aria-expanded={shown} className="justify-self-start max-md:min-h-11" onClick={() => { void toggle(); }} size="sm" type="button" variant="outline">
        {shown ? <ChevronUpIcon aria-hidden="true" /> : <ChevronDownIcon aria-hidden="true" />}{earlierRoundsToggle(openRoundNumber)}
      </Button>
      <div hidden={!shown} id={listId}>
        {failed ? <p className="text-sm text-muted-foreground">The assessment service is unavailable. Please try again later.</p> : null}
        {!failed && rounds === null && shown ? <div aria-label="Loading earlier rounds" className="grid gap-2" role="status"><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-2/3" /></div> : null}
        {rounds ? (
          <ul className="grid gap-1 text-xs text-muted-foreground">
            {rounds.map((entry) => (
              <li className="[overflow-wrap:anywhere]" key={entry.number}>
                Acceptance round {entry.number.toLocaleString('en-AU')} · <LocalInstant style="date" value={entry.openedAt} />
                {entry.closedAt ? <> to <LocalInstant style="date" value={entry.closedAt} /></> : null}
                {entry.reason ? ` · ${entry.reason}` : null}
                {entry.returned ? <ReturnedEarlierLine outcome={entry.returned} /> : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}

/*
 * §6.3 (X-46; D-47 as amended by Orchestrator amendment 1; 17.1-PLAN-CHECK iteration 2, decision 11): the participant form
 * of the round panel, on the participant page and, for an analyst named on a risk, on the analyst page after the analyst
 * form. Its section carries the id `your-decisions`, which the round's notifications open and the recording focuses. It
 * shows the round, who submitted it and their message, the viewer's progress and how to record; after a recall, the round
 * history with the reason participants are told. Recording happens from the record bar, so the panel has no submit.
 */
/**
 * 17.2-13 (D-11, D-19; X-51; §6.1; 17.2-PLAN-CHECK ruling 16): what the panel needs to offer sending back, from the
 * served viewerContestActs.sendBack only (null for an analyst who takes no part), on either page.
 */
export type ParticipantSendBack = {
  assessmentId: string;
  assessmentNumber: string;
  sendBack: { allowed: boolean; reason?: ContestActReason | undefined; ownOpenPointCount: number } | null;
  /** The signed-in person's opaque draft key, for the message. */
  draftOwnerKey: string | null;
  /** 17.2-12's raise opener, for the raise-first line's `Raise a contest point`; null shows the line alone. */
  onRaise: (() => void) | null;
};

export function ParticipantAcceptanceRoundPanel({ contest = null, latestOutcome = null, risks, round, stage }: {
  round: ParticipantAcceptanceRound | null;
  risks: readonly ParticipantAcceptanceRisk[];
  stage: string;
  contest?: ParticipantSendBack | null;
  /** 17.2-13 (§6.3): the served latest closed round, which names who sent a returned round back, in which part, and why. */
  latestOutcome?: (ReturnedRoundOutcome & { readonly outcome?: string }) | null;
}) {
  const router = useRouter();
  const view = participantRoundPanel(round, risks, stage, latestOutcome);
  const [sending, setSending] = useState(false);
  const [sendOpened, setSendOpened] = useState(false);
  /* The participant page has no analyst panel, so a return's `#acceptance-round` lands on this one. */
  useHashLanding((id) => {
    const section = landsClosedRound(id) ? document.getElementById(YOUR_DECISIONS_ID) : null;
    if (section) landOn(section);
  });
  if (!view || !round) return null;
  const sendBack = view.state === 'open' && contest ? sendBackLine(contest.sendBack) : null;
  const outlookProgress = view.state === 'open' && round.number > 1
    ? decisionOutlookLines(risks.flatMap((risk) => (risk.documentId ? [{ documentId: risk.documentId, decisions: risk.decisions ?? [], viewerActs: risk.viewerActs ?? [] }] : []))).progress
    : null;
  /* §6.2: after the return the page refreshes into the returned state, and focus moves to this panel's h2. */
  const sent = () => {
    router.refresh();
    window.setTimeout(() => document.getElementById(YOUR_DECISIONS_HEADING_ID)?.focus(), 0);
  };
  return (
    <section aria-labelledby={YOUR_DECISIONS_HEADING_ID} className="w-full scroll-mt-20 focus-visible:outline-none" id={YOUR_DECISIONS_ID} tabIndex={-1}>
      <Card>
        <CardHeader className="grid gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-heading-md focus-visible:outline-none" id={YOUR_DECISIONS_HEADING_ID} tabIndex={-1}>{view.title}</h2>
            {view.state === 'returned' ? <ReturnedRoundBadge /> : null}
          </div>
        </CardHeader>
        <CardContent className="grid min-w-0 gap-4">
          {view.state === 'open' ? (
            <>
              <p className="text-xs text-muted-foreground">
                Submitted <LocalInstant style="date-time" value={round.openedAt} />{round.openedByName ? ` by ${round.openedByName}` : null}
              </p>
              {round.message ? (
                <div className="grid gap-1">
                  <p className="micro-label text-muted-foreground">{round.openedByName ? `Message from ${round.openedByName}` : 'Message to the people deciding'}</p>
                  <blockquote className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{`“${round.message}”`}</blockquote>
                </div>
              ) : null}
              <p aria-atomic="true" aria-live="polite" className="text-sm font-medium tabular-nums">{view.progress}</p>
              {/* 17.2-UI-SPEC §8 (17.2-13; D-14): in round n+1, what stands and what to decide again. */}
              {outlookProgress ? <p className="text-sm tabular-nums text-foreground-secondary">{outlookProgress}</p> : null}
              {view.line ? <p className="text-sm text-foreground-secondary">{view.line}</p> : null}
              {view.recorded ? <p className="flex items-start gap-2 text-sm font-medium"><CircleCheckBigIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />{view.recorded}</p> : null}
              {/* §6.1: Send back after the progress line, the raise-first line, or who can; nothing for an analyst who takes no part. */}
              {sendBack?.kind === 'control' ? (
                <Button className="justify-self-start max-md:min-h-11" data-print="hidden" onClick={() => { setSendOpened(true); setSending(true); }} type="button" variant="outline">
                  <CornerDownLeftIcon aria-hidden="true" />Send back
                </Button>
              ) : null}
              {sendBack && sendBack.kind !== 'control' ? (
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm text-foreground-secondary">{sendBack.line}</p>
                  {sendBack.kind === 'raise-first' && contest?.onRaise ? (
                    <Button className="max-md:min-h-11" data-print="hidden" onClick={contest.onRaise} size="sm" type="button" variant="ghost">Raise a contest point</Button>
                  ) : null}
                </div>
              ) : null}
              {sendOpened && contest ? (
                <SendBackDialog
                  assessmentId={contest.assessmentId}
                  assessmentNumber={contest.assessmentNumber}
                  draftOwnerKey={contest.draftOwnerKey}
                  onOpenChange={setSending}
                  onSent={sent}
                  open={sending}
                  roundNumber={round.number}
                />
              ) : null}
            </>
          ) : view.state === 'returned' ? (
            <ReturnedRoundBody returnedAt={view.returnedAt} history={view.history} outcome={view.outcome} />
          ) : (
            <>
              <p className="text-sm">Recalled <LocalInstant style="date" value={view.recalledAt} />. Your recorded decisions stand while their risks stay unchanged.</p>
              <ul className="grid gap-1 text-xs text-muted-foreground">
                <li className="[overflow-wrap:anywhere]">
                  Acceptance round {view.history.number.toLocaleString('en-AU')} · <LocalInstant style="date" value={view.history.openedAt} /> to <LocalInstant style="date" value={view.history.closedAt} /> · Recalled
                </li>
                {view.reason ? <li className="[overflow-wrap:anywhere]">{view.reason}</li> : null}
              </ul>
            </>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
