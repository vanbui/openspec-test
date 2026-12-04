'use client';

import { InfoIcon, LockKeyholeIcon } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useRef, useState, type ReactNode } from 'react';

import { DetailSection } from '@/components/csrm/detail-section';
import { LocalInstant } from '@/components/csrm/local-time';
import { OnDemandSkeleton } from '@/components/csrm/on-demand-skeleton';
import { RecordLink } from '@/components/csrm/record-link';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DecisionReview } from '@/features/treatment/decision-review';
import { EvidenceSection } from '@/features/treatment/evidence-section';
import { onThisRequestSuggestions } from '@/features/treatment/owner-suggestions';
import { ProgressNotes } from '@/features/treatment/progress-notes';
import { TrackingPanel } from '@/features/treatment/tracking-panel';
import { formatTreatmentDate, treatmentSectionOf, type TrackingFacts } from '@/features/treatment/treatment-domain';
import { treatmentRefusal } from '@/lib/api/treatment-refusal-copy';

import type { RiskDetail } from '../risk-schema';
import { analystMayAct, PART_WORDS, registerDecisionReviewerOf, type PostReleaseReads, type WithholdingPart } from './post-release-domain';

/* §7.1: the residual review's side sheet loads only once asked for, with 18's matrix picker in it. */
const ResidualReviewSheet = dynamic(() => import('./residual-review-sheet').then((module) => module.ResidualReviewSheet), { loading: () => <OnDemandSkeleton surface="sheet" />, ssr: false });

/*
 * Phase 20 (20-22; D-13, D-14, D-17; G-1, G-11, G-14; 20-UI-SPEC §7, §7.5): the analyst's post-release panel on the
 * register risk detail of a released risk, after its header: Treatment (20-16's tracking panel with the analyst's acts,
 * 20-17's progress notes and evidence), Decision review (read-only for analysts) and Residual review. Only the acts the
 * server allows are drawn, never a disabled control; an analyst whom separation of duties withholds reads why in one
 * Alert in their place and sees no act. Strapi refuses any act whatever the page draws. It loads on demand from the risk
 * detail, so none of it reaches the route's first load.
 */
export type PostReleasePanelProps = PostReleaseReads & { detail: RiskDetail };

const NO_ACTS: readonly string[] = [];

function name(person: { displayName: string | null } | null | undefined, fallback: string): string {
  return person?.displayName?.trim() || fallback;
}

function Subsection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-3 border-t border-border pt-6">
      <h3 className="text-heading-sm font-display">{title}</h3>
      {children}
    </section>
  );
}

/** §7.5: why the analyst's acts are withheld, in their place. */
function WithheldAlert({ detail, part }: { detail: RiskDetail; part: WithholdingPart | null }) {
  if (detail.withheldReason === 'own-request') {
    return <Alert variant="info"><InfoIcon aria-hidden="true" /><AlertDescription>{treatmentRefusal({ status: 403, reason: 'OWN_REQUEST' }).body}</AlertDescription></Alert>;
  }
  const words = part ? PART_WORDS[part] : null;
  const line = treatmentRefusal({ status: 409, reason: 'ACTOR_IS_RISK_OWNER' }, { part: words }).body;
  return (
    <Alert variant="info">
      <InfoIcon aria-hidden="true" />
      <AlertDescription>
        <p>{words ? `${line} You can act on it as ${words} in My risks and treatments.` : line}</p>
        <RecordLink className="mt-2 inline-flex min-h-11 items-center md:min-h-6" href={`/app/my-risks/${encodeURIComponent(detail.documentId)}`}>Open in My risks and treatments</RecordLink>
      </AlertDescription>
    </Alert>
  );
}

export function PostReleasePanel({ detail, evidence, notes, riskScale = null, searchOwners, today, withheldPart }: PostReleasePanelProps) {
  const [reviewing, setReviewing] = useState(false);
  const reviewRef = useRef<HTMLButtonElement>(null);
  const { closure, tracking, riskNumber } = detail;
  if (tracking === null) return null;
  const mayReview = riskScale !== null && analystMayAct(detail, 'record-residual-review');
  const withheld = detail.withheldReason !== null;
  const acts = withheld ? NO_ACTS : detail.allowedActs;
  const accepted = detail.treatmentAction === 'Accept';
  const treated = tracking.applicable && !accepted;
  const open = closure === null;
  const reviewer = detail.residualRating ? registerDecisionReviewerOf(detail, detail.residualRating) : null;
  const residual = detail.residualReview;
  /* WT-11 (§3.4, §4.2): the room for evidence where the analyst may add it, for the note composer and the completion form. */
  const evidenceRoom = evidence !== null && open && acts.includes('add-evidence') ? Math.max(0, evidence.meta.limits.maxActive - evidence.meta.limits.active) : null;
  /* WT-11 (§4.4; X-40): the people on this request the detail serves, offered first in the owner change. */
  const approver = [...(detail.decision?.decisions ?? [])].reverse().find((row) => row.part === 'executive-approver' && row.actor !== null)?.actor ?? null;
  const ownerSuggestions = onThisRequestSuggestions([
    [detail.riskOwner, 'risk-owner'],
    [approver, 'executive-approver'],
    ...detail.controlImplementations.map((implementation) => [implementation.controlOwner, 'control-owner'] as const),
  ], tracking.treatmentOwner?.documentId ?? null);

  return (
    <div className="grid gap-8" data-slot="post-release-panel">
      {withheld ? <WithheldAlert detail={detail} part={withheldPart} /> : null}
      <DetailSection title="Treatment" headingId="treatment">
        <div className="grid gap-6">
          {closure ? (
            <Alert variant="info">
              <LockKeyholeIcon aria-hidden="true" />
              <AlertTitle>Risk closed</AlertTitle>
              <AlertDescription>{`${name(closure.closedBy, 'A Security Analyst')} closed this risk on ${formatTreatmentDate(closure.closedOn)}: “${closure.reason?.trim() ?? ''}”. Its treatment, notes and evidence are read-only.`}</AlertDescription>
            </Alert>
          ) : null}
          {treated ? (
            <TrackingPanel
              allowedActs={acts}
              key={closure?.closedOn ?? 'open'}
              {...(evidenceRoom === null ? {} : { evidenceRoom })}
              {...(ownerSuggestions ? { ownerSuggestions } : {})}
              riskId={detail.documentId}
              riskNumber={riskNumber}
              {...(searchOwners ? { searchOwners } : {})}
              today={today}
              tracking={tracking as TrackingFacts}
              viewerIsTreatmentOwner={false}
            />
          ) : treatmentSectionOf(detail.treatmentAction, tracking.applicable) === 'accepted' ? (
            <p className="text-body text-foreground-secondary">This risk was accepted, so it has no treatment to track. Its acceptance is reviewed below.</p>
          ) : null}
          {treated && notes !== null ? (
            <Subsection title="Progress notes">
              <ProgressNotes
                accepting={open && acts.includes('add-note')}
                attach={evidenceRoom === null ? null : { remaining: evidenceRoom }}
                closedLine={!open}
                key={closure?.closedOn ?? 'open'}
                notes={notes}
                riskId={detail.documentId}
                riskNumber={riskNumber}
                viewer={{ documentId: '', displayName: null, part: 'security-analyst' }}
              />
            </Subsection>
          ) : null}
          {treated && evidence !== null ? (
            <Subsection title="Evidence">
              <EvidenceSection
                accepting={open && acts.includes('add-evidence')}
                closedLine={!open}
                evidence={evidence.data}
                key={closure?.closedOn ?? 'open'}
                remaining={Math.max(0, evidence.meta.limits.maxActive - evidence.meta.limits.active)}
                riskId={detail.documentId}
              />
            </Subsection>
          ) : null}
        </div>
      </DetailSection>

      {detail.decisionReview && detail.residualRating && reviewer ? (
        <DetailSection title="Decision review" headingId="decision-review">
          {/* G-14: analysts never see the review form, or a disabled one; its reviewer acts from My risks and treatments. */}
          <DecisionReview
            canReview={false}
            exception={reviewer.exception}
            people={{ riskOwner: detail.riskOwner?.documentId ?? null }}
            rating={detail.residualRating}
            review={detail.decisionReview}
            reviewerName={reviewer.name}
            reviewerPart={reviewer.part}
            riskId={detail.documentId}
            riskNumber={riskNumber}
            today={today}
            viewerParts={NO_ACTS}
          />
        </DetailSection>
      ) : null}

      <DetailSection title="Residual review" headingId="residual-review">
        <div className="grid gap-3" data-slot="residual-review">
          {residual?.reviewedAt ? (
            <>
              <p className="text-body text-foreground">Last reviewed by {name(residual.reviewedBy, 'A Security Analyst')} · <LocalInstant style="date" value={residual.reviewedAt} /></p>
              {residual.rationale ? <p className="whitespace-pre-wrap break-words text-body text-foreground-secondary">{residual.rationale}</p> : null}
            </>
          ) : (
            <p className="text-body text-foreground-secondary">Not reviewed since release</p>
          )}
          {mayReview ? <div><Button aria-haspopup="dialog" className="max-md:min-h-11" onClick={() => setReviewing(true)} ref={reviewRef} size="sm" type="button" variant="outline">Record residual review</Button></div> : null}
          {mayReview && reviewing ? <ResidualReviewSheet detail={detail} onClose={() => { setReviewing(false); requestAnimationFrame(() => reviewRef.current?.focus()); }} scale={riskScale} /> : null}
        </div>
      </DetailSection>
    </div>
  );
}
