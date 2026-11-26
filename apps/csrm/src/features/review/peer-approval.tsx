'use client';

import { Loader2Icon, LockKeyholeIcon, UsersRoundIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';

import { LocalInstant } from '@/components/csrm/local-time';
import { RecordLink } from '@/components/csrm/record-link';
import { RiskRatingBadge } from '@/components/csrm/risk-rating-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { successToast } from '@/components/ui/success-toast';
import type { AssessmentRating } from '@/features/assessments/assessment-schema';
import { ResponseStageDialog } from '@/features/responses/response-dialog';
import { riskSheetHref } from '@/features/risk-curation/risk-curation-domain';

import { approveAsPeerAction, listPeerApproversAction } from './review-actions';
import {
  actionOf,
  approvedAsPeerToast,
  approveConfirmationLine,
  notCurrentLine,
  notEligibleLine,
  PEER_APPROVAL_ID,
  peerAskedLine,
  type AllowedAction,
  type AssessmentReviewState,
  type NotEligibleBecause,
  type ReviewPerson,
  type ViewerIdentity,
} from './review-domain';

/*
 * The peer approver's side of the four-eyes step (17.1-UI-SPEC §2.3, §3; D-11 to D-14): the named colleague's `Peer
 * approval requested` section with its confirmation, and the assigned analyst's picker over the eligible colleagues.
 * The editor loads the section with next/dynamic only for the named colleague, and the panel loads the picker the same
 * way when it opens, so neither weighs on the editor's first load. Who may approve comes from the served `actions`;
 * Strapi re-checks every approval and every ask (17.1-05).
 */

/** A Critical risk the colleague reads before approving (§3). */
export type PeerCriticalRisk = { documentId: string; riskNumber: string; riskStatement: string | null; residualRating: AssessmentRating | null };

export type PeerApprovalSectionProps = {
  assessmentId: string;
  assessmentNumber: string;
  requestId: string;
  review: AssessmentReviewState;
  actions: readonly AllowedAction[];
  /** The request's assigned Security Analyst, who asked, by display name. */
  assignedAnalystName: string | null;
  viewer: ViewerIdentity | null;
  criticalRisks: readonly PeerCriticalRisk[];
  /** Why the viewer may not approve, when the served act says they are not eligible; null otherwise. */
  notEligibleBecause: NotEligibleBecause | null;
};

const factClass = 'text-xs text-muted-foreground';

export function PeerApprovalSection({ actions, assessmentId, assessmentNumber, assignedAnalystName, criticalRisks, notEligibleBecause, requestId, review, viewer }: PeerApprovalSectionProps) {
  const router = useRouter();
  const headingId = useId();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [approvedAt, setApprovedAt] = useState<string | null>(null);
  const approved = useRef(false);
  const peer = review.peerApproval;
  const assignee = assignedAnalystName ?? review.reviewedBy?.displayName ?? '';
  const approve = actionOf(actions, 'approve-as-peer');
  /* The section renders only for the named colleague (the served act), so a served approval of this review is theirs (17.1-18). */
  const servedApproval = peer.state === 'approved' && viewer !== null ? peer.approvedAt : null;
  const youApprovedAt = approvedAt ?? servedApproval;
  const reviewedAt = review.reviewedAt;
  const confirmation = approveConfirmationLine(review.reviewedBy?.displayName ?? assignee, peer.reason.riskNumbers);

  async function confirm() {
    if (pending || !reviewedAt) return;
    setRefusal(null);
    setPending(true);
    const result = await approveAsPeerAction({ assessmentId, requestId, reviewedAt, assignedAnalystName, approverName: peer.approver?.displayName ?? null }).catch(() => null);
    setPending(false);
    if (!result?.ok) {
      setRefusal(result?.message ?? 'We couldn’t record your approval. Try again.');
      return;
    }
    approved.current = true;
    setApprovedAt(result.data.peerApproval.approvedAt ?? new Date().toISOString());
    setOpen(false);
    successToast(approvedAsPeerToast(assessmentNumber, assignee));
    router.refresh();
  }

  const reason = approve?.allowed ? null : approve?.reason ?? null;
  return (
    <section aria-labelledby={headingId} className="grid min-w-0 gap-3 rounded-lg border border-border bg-surface p-4" id={PEER_APPROVAL_ID}>
      <h2 className="text-heading-sm" id={headingId} tabIndex={-1}>Peer approval requested</h2>
      <p className="text-sm">{peerAskedLine(review, assignee)}</p>
      <p className={factClass}>
        {peer.requestedAt ? <>Asked <LocalInstant style="date-time" value={peer.requestedAt} /></> : null}
        {peer.requestedAt && reviewedAt ? ' · ' : null}
        {reviewedAt && review.reviewedBy ? <>Reviewed <LocalInstant style="date-time" value={reviewedAt} /> by {review.reviewedBy.displayName}</> : null}
      </p>
      {criticalRisks.length > 0 ? (
        <div className="grid gap-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Critical risks</p>
          <ul className="grid gap-2">
            {criticalRisks.map((risk) => (
              <li className="flex min-w-0 flex-wrap items-center gap-2" key={risk.documentId}>
                <RecordLink className="line-clamp-2 min-w-0 text-sm [overflow-wrap:anywhere]" href={riskSheetHref({ assessmentId, riskNumber: risk.riskNumber, riskId: risk.documentId })}>
                  {risk.riskStatement ? `${risk.riskNumber} · ${risk.riskStatement}` : risk.riskNumber}
                </RecordLink>
                {risk.residualRating ? <RiskRatingBadge rating={risk.residualRating} /> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {youApprovedAt ? (
        <p className="text-sm font-medium">You approved this review <LocalInstant style="date-time" value={youApprovedAt} />.</p>
      ) : approve?.allowed && reviewedAt ? (
        <Button aria-label={`Approve ${assessmentNumber}`} className="justify-self-start max-md:min-h-11" onClick={() => { setRefusal(null); setOpen(true); }} type="button">
          <UsersRoundIcon aria-hidden="true" />Approve
        </Button>
      ) : reason === 'REVIEW_NOT_CURRENT' ? (
        <p className="text-sm text-muted-foreground">{notCurrentLine(assignee)}</p>
      ) : reason === 'PEER_APPROVER_NOT_ELIGIBLE' && notEligibleBecause ? (
        /* The editor renders this section only for the named colleague, whose act is never refused OWN_REQUEST (WA-08). */
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <LockKeyholeIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />{notEligibleLine(notEligibleBecause)}
        </p>
      ) : null}
      {reviewedAt ? (
        <ResponseStageDialog
          actions={(
            <>
              <Button disabled={pending} onClick={() => setOpen(false)} type="button" variant="outline">Keep reading</Button>
              <Button aria-disabled={pending || undefined} onClick={confirm} type="button">
                {pending ? <><Loader2Icon aria-hidden="true" className="animate-spin motion-reduce:animate-none" />Approving…</> : 'Approve'}
              </Button>
            </>
          )}
          onCloseAutoFocus={(event) => {
            /* After an approval the trigger is gone: focus moves to the section's heading. */
            if (!approved.current) return;
            event.preventDefault();
            document.getElementById(headingId)?.focus();
          }}
          onOpenChange={(next) => { if (!pending) setOpen(next); }}
          open={open}
          size="confirm"
          title={`Approve ${assessmentNumber} as the second Security Analyst?`}
        >
          <p className="text-sm">
            {confirmation.before}<LocalInstant style="date" value={reviewedAt} />{confirmation.after}
          </p>
          {refusal ? <p className="text-sm text-destructive" role="alert">{refusal}</p> : null}
        </ResponseStageDialog>
      ) : null}
    </section>
  );
}

/* ---- The colleague picker (§2.3; 13 §6's frame) ---- */

export type AskColleagueDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assessmentId: string;
  /** The colleague asked now, who the list leaves out; null when nobody is. */
  currentApproverId: string | null;
  /** Applies the ask; the panel shows it at once and confirms or rolls it back. */
  onAsk: (colleague: ReviewPerson) => void;
};

const SEARCH_DEBOUNCE_MS = 250;
const SKELETON_DELAY_MS = 300;
const EMPTY_LINE = 'Only active Security Analysts who didn’t raise this request, aren’t assigned to it, didn’t review it and take no part in it can approve.';
const LIST_UNAVAILABLE = 'We couldn’t load Security Analysts.';

type PickerList = { state: 'loading' } | { state: 'ready'; people: readonly ReviewPerson[] } | { state: 'error'; message: string };

export function AskColleagueDialog({ assessmentId, currentApproverId, onAsk, onOpenChange, open }: AskColleagueDialogProps) {
  const [term, setTerm] = useState('');
  const [list, setList] = useState<PickerList>({ state: 'loading' });
  const [skeleton, setSkeleton] = useState(false);
  const [chosen, setChosen] = useState<ReviewPerson | null>(null);
  const groupId = useId();
  const searchId = useId();
  const latest = useRef(0);

  /* X-2: the server searches as the person types (250ms), and the latest answer is applied. */
  useEffect(() => {
    if (!open) return undefined;
    const call = ++latest.current;
    const search = term.trim();
    setList({ state: 'loading' });
    const skeletonTimer = setTimeout(() => setSkeleton(true), SKELETON_DELAY_MS);
    const timer = setTimeout(() => {
      void listPeerApproversAction(search ? { assessmentId, search } : { assessmentId }).catch(() => null).then((result) => {
        if (call !== latest.current) return;
        clearTimeout(skeletonTimer);
        setSkeleton(false);
        setList(result?.ok ? { state: 'ready', people: result.data.filter((person) => person.documentId !== currentApproverId) } : { state: 'error', message: LIST_UNAVAILABLE });
      });
    }, search ? SEARCH_DEBOUNCE_MS : 0);
    return () => {
      clearTimeout(timer);
      clearTimeout(skeletonTimer);
    };
  }, [assessmentId, currentApproverId, open, term]);

  return (
    <ResponseStageDialog
      actions={chosen ? (
        <Button onClick={() => { onOpenChange(false); onAsk(chosen); }} type="button">{`Ask ${chosen.displayName} to approve`}</Button>
      ) : null}
      onOpenChange={onOpenChange}
      open={open}
      size="confirm"
      title="Ask a colleague to approve"
    >
      <div className="grid gap-2">
        <label className="text-sm font-medium" htmlFor={searchId}>Search Security Analysts</label>
        <Input id={searchId} maxLength={100} onChange={(event) => setTerm(event.target.value)} placeholder="Search Security Analysts" type="search" value={term} />
      </div>
      {list.state === 'loading' ? (
        skeleton ? <div aria-label="Loading Security Analysts" className="grid gap-2" role="status">{[0, 1, 2].map((row) => <Skeleton className="h-9 w-full" key={row} />)}</div> : null
      ) : list.state === 'error' ? (
        <p className="text-sm text-destructive" role="alert">{list.message}</p>
      ) : list.people.length === 0 ? (
        <p className="text-sm text-muted-foreground">{EMPTY_LINE}</p>
      ) : (
        <div aria-label="Ask a colleague to approve" className="grid gap-1" role="radiogroup">
          {list.people.map((person) => (
            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 hover:bg-surface-hover md:min-h-9" key={person.documentId}>
              <input checked={chosen?.documentId === person.documentId} className="size-4 accent-primary" name={groupId} onChange={() => setChosen(person)} type="radio" />
              <span className="min-w-0 text-sm [overflow-wrap:anywhere]">{person.displayName}</span>
            </label>
          ))}
        </div>
      )}
    </ResponseStageDialog>
  );
}
