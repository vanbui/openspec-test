import { LockKeyholeIcon, Scale } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { RiskRatingBadge } from '@/components/csrm/risk-rating-badge';
import { PresentedStatusBadge } from '@/components/csrm/status-badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';

import { DecisionRecord } from '@/features/acceptance/decision-record';
import { retiredLabel } from '@/features/lists/list-options';
import { searchActiveUsersAction } from '@/features/assessments/assessment-actions';
import { OVERRIDE_REASON_LABELS, participantRiskCardHref } from '@/features/risk-curation/risk-curation-domain';
import { RiskHistoryTrigger } from '@/features/risk-curation/risk-history-trigger';

import { DecisionReview } from './decision-review';
import { EvidenceSection } from './evidence-section';
import type { TreatmentEvidenceList } from './evidence-service';
import { onThisRequestSuggestions } from './owner-suggestions';
import { ProgressNotes } from './progress-notes';
import { TrackingPanel } from './tracking-panel';
import { formatTreatmentDate, servedDecisionReviewer, treatmentSectionOf, type TrackingFacts } from './treatment-domain';
import type { OwnerRiskDetail } from './treatment-schema';
import { partLabel, riskPartLabels, riskStatePresentation } from './treatment-status-presentation';

/*
 * Phase 20 (20-16; D-20, D-29; 20-UI-SPEC §3.1): the owner risk page, a single-column reading page: the header, then
 * Treatment, Decision review, Progress notes, Evidence and Risk details. It renders only the owner projection the server
 * sends (OwnerRiskDetail), so no analyst-only fact can reach it. 20-17 fills the Decision review and Evidence sections and
 * the change sheets, and the header's History reads the post-release history; the tracking panel draws only the acts the
 * server allows.
 */
const NOT_RECORDED = 'Not recorded';

function text(value: string | null | undefined): string {
  return value?.trim() || NOT_RECORDED;
}

function Fact({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? 'grid min-w-0 gap-1 sm:col-span-2' : 'grid min-w-0 gap-1'}>
      <dt className="text-sm font-medium text-foreground">{label}</dt>
      <dd className="whitespace-pre-wrap break-words text-sm text-foreground">{children}</dd>
    </div>
  );
}

/** X-57: a rating with its `Overridden` note when the record holds an override reason. */
function Rating({ rating, overridden }: { rating: OwnerRiskDetail['risk']['inherentRating']; overridden: boolean }) {
  if (!rating) return NOT_RECORDED;
  return (
    <span className="inline-flex items-center gap-1">
      <RiskRatingBadge rating={rating} />
      {overridden ? <Scale aria-label="Overridden" className="size-3 text-foreground-secondary" role="img" /> : null}
    </span>
  );
}

const reasonOf = (value: string | null | undefined): string | null => value?.trim() || null;

/* 22-22 (ruling 12; pilot amendment 2): the served Risk Type, `{name} (retired)` when retired (X-77; no badge in a list). */
function riskTypeText(riskType: OwnerRiskDetail['riskType']): string {
  if (!riskType?.name.trim()) return NOT_RECORDED;
  return riskType.isActive ? riskType.name : retiredLabel(riskType.name);
}

const servedDate = (value: string | null): string => (value ? formatTreatmentDate(value) : NOT_RECORDED);

/*
 * 22-22 (ruling 12; pilot amendment 2; follow-up item 6): the risk's mitigation controls as its people read them, one
 * definition list per control, stacked in one column below 640px. Only the participant projection's fields: no
 * effectiveness, evidence or review date.
 */
function MitigationControls({ controls }: { controls: OwnerRiskDetail['mitigationControls'] }) {
  return (
    <div className="grid gap-3">
      <h3 className="text-heading-sm font-display">Mitigation controls</h3>
      {controls.length === 0 ? <p className="text-sm text-foreground">{NOT_RECORDED}</p> : controls.map((control) => (
        <dl className="grid gap-4 rounded-lg border border-border p-4 sm:grid-cols-2" key={control.id}>
          <Fact label="Control" wide>{text(control.control.label)}</Fact>
          <Fact label="Control owner">{text(control.controlOwner?.displayName)}</Fact>
          <Fact label="Status">{control.status ?? NOT_RECORDED}</Fact>
          <Fact label="Implementation due">{servedDate(control.implementationDueDate)}</Fact>
          <Fact label="Implemented">{servedDate(control.implementedDate)}</Fact>
        </dl>
      ))}
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`${id}-heading`} className="grid gap-4 border-t border-border pt-6" id={id}>
      <h2 className="text-heading-sm font-display" id={`${id}-heading`}>{title}</h2>
      {children}
    </section>
  );
}

export function OwnerRiskView({ detail, evidence, today }: { detail: OwnerRiskDetail; evidence: TreatmentEvidenceList | null; today: string }) {
  const { risk, tracking, closure } = detail;
  const riskNumber = detail.riskNumber ?? risk.riskNumber;
  const accepted = risk.treatmentAction === 'Accept';
  const treatmentSection = treatmentSectionOf(risk.treatmentAction, tracking.applicable);
  const inherentOverride = reasonOf(risk.inherentRatingOverrideReason);
  const residualOverride = reasonOf(risk.residualRatingOverrideReason);
  const parts = detail.parts.map((part) => riskPartLabels[part]).join(' · ');
  const assessmentHref = participantRiskCardHref(detail.assessment.id, riskNumber);
  /* WT-11 (§3.4, §4.2): the room for evidence where the viewer may add it, for the note composer and the completion form. */
  const evidenceRoom = evidence && !closure && detail.allowedActs.includes('add-evidence') ? Math.max(0, evidence.meta.limits.maxActive - evidence.meta.limits.active) : null;
  /* 22-26 (ruling 11): who reviews is Strapi's answer on the decision review, never derived here from the rating. */
  const reviewer = servedDecisionReviewer(detail.decisionReview, risk.treatmentAction ?? null);
  return (
    <article className="mx-auto grid w-full max-w-container-max gap-8">
      <header className="grid gap-2">
        {detail.assessment.assessmentNumber ? <p className="text-xs font-mono uppercase tracking-wide text-foreground-secondary">{detail.assessment.assessmentNumber}</p> : null}
        <h1 className="text-heading-lg font-display tabular-nums">{riskNumber}</h1>
        {risk.riskStatement ? <p className="whitespace-pre-wrap break-words text-sm text-foreground-secondary">{risk.riskStatement}</p> : null}
        <div className="flex flex-wrap items-center gap-2">
          {risk.residualRating ? <RiskRatingBadge rating={risk.residualRating} /> : null}
          {closure ? <PresentedStatusBadge presentation={riskStatePresentation.closed} /> : null}
          {parts ? <span className="text-xs text-foreground-secondary">Your part: {parts}</span> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className={buttonVariants({ size: 'sm', variant: 'outline' })} href={assessmentHref}>Open the released assessment</Link>
          {/* §12 (D-19): the post-release history, loaded on demand through the trigger. */}
          <RiskHistoryTrigger ownerKey={null} riskId={detail.id} riskNumber={riskNumber} source="owner" variant="page" />
        </div>
      </header>

      <Section id="treatment" title="Treatment">
        {closure ? (
          <Alert variant="info">
            <LockKeyholeIcon aria-hidden="true" />
            <AlertTitle>Risk closed</AlertTitle>
            <AlertDescription>{`${closure.closedBy?.displayName?.trim() || 'A Security Analyst'} closed this risk on ${formatTreatmentDate(closure.closedOn)}: “${closure.reason?.trim() ?? ''}”. Its treatment, notes and evidence are read-only.`}</AlertDescription>
          </Alert>
        ) : null}
        {treatmentSection === 'accepted' ? (
          <p className="text-sm text-foreground-secondary">This risk was accepted, so it has no treatment to track. Its acceptance is reviewed below.</p>
        ) : treatmentSection === 'none' ? null : (
          <TrackingPanel
            allowedActs={detail.allowedActs}
            {...(evidenceRoom === null ? {} : { evidenceRoom })}
            ownerSuggestions={onThisRequestSuggestions([[risk.riskOwner, 'risk-owner'], [risk.executiveApprover, 'executive-approver']], tracking.treatmentOwner?.documentId ?? null)}
            riskId={detail.id}
            riskNumber={riskNumber}
            today={today}
            searchOwners={searchActiveUsersAction}
            tracking={tracking as TrackingFacts}
            viewerIsTreatmentOwner={detail.parts.includes('treatment-owner')}
          />
        )}
      </Section>

      {detail.decisionReview && risk.residualRating && reviewer ? (
        <Section id="decision-review" title="Decision review">
          <DecisionReview
            canReview={!closure && detail.allowedActs.includes('review-decision')}
            exception={reviewer.exception}
            people={{ riskOwner: risk.riskOwner?.documentId ?? null, executiveApprover: risk.executiveApprover?.documentId ?? null }}
            rating={risk.residualRating}
            review={detail.decisionReview}
            reviewerName={reviewer.name}
            reviewerPart={reviewer.part}
            riskId={detail.id}
            riskNumber={riskNumber}
            today={today}
            viewerParts={detail.parts}
          />
        </Section>
      ) : null}

      {tracking.applicable && !accepted ? (
        <Section id="progress-notes" title="Progress notes">
          <ProgressNotes
            accepting={!closure && detail.allowedActs.includes('add-note')}
            attach={evidenceRoom === null ? null : { remaining: evidenceRoom }}
            closedLine={closure !== null}
            notes={detail.notes}
            riskId={detail.id}
            riskNumber={riskNumber}
            viewer={{ documentId: '', displayName: null, part: detail.parts.includes('treatment-owner') ? 'treatment-owner' : 'risk-owner' }}
          />
        </Section>
      ) : null}

      {tracking.applicable && !accepted && evidence ? (
        <Section id="evidence" title="Evidence">
          <EvidenceSection
            accepting={!closure && detail.allowedActs.includes('add-evidence')}
            closedLine={closure !== null}
            evidence={evidence.data}
            remaining={Math.max(0, evidence.meta.limits.maxActive - evidence.meta.limits.active)}
            riskId={detail.id}
          />
        </Section>
      ) : null}

      <Section id="risk-details" title="Risk details">
        <dl className="grid gap-4 sm:grid-cols-2">
          <Fact label="Risk statement" wide>{text(risk.riskStatement)}</Fact>
          <Fact label="Cause" wide>{text(risk.riskCause)}</Fact>
          <Fact label="Impact" wide>{text(risk.potentialImpact)}</Fact>
          <Fact label="Category">{text(detail.category)}</Fact>
          <Fact label="Risk Type">{riskTypeText(detail.riskType)}</Fact>
          <Fact label="Impacted system">{text(risk.informationSystemImpacted?.name)}</Fact>
          <Fact label="Impacted asset">{text(risk.informationAssetImpacted?.name)}</Fact>
          <Fact label="Inherent rating"><Rating overridden={inherentOverride !== null} rating={risk.inherentRating} /></Fact>
          <Fact label="Residual rating"><Rating overridden={residualOverride !== null} rating={risk.residualRating} /></Fact>
          {inherentOverride ? <Fact label={OVERRIDE_REASON_LABELS.inherentRatingOverrideReason} wide>{inherentOverride}</Fact> : null}
          {residualOverride ? <Fact label={OVERRIDE_REASON_LABELS.residualRatingOverrideReason} wide>{residualOverride}</Fact> : null}
          <Fact label="Residual rationale" wide>{text(risk.residualRatingRationale)}</Fact>
          <Fact label="Risk owner">{text(risk.riskOwner?.displayName)}</Fact>
          <Fact label="Executive approver">{text(risk.executiveApprover?.displayName)}</Fact>
        </dl>
        <MitigationControls controls={detail.mitigationControls} />
        {/* §3.1 item 6: 17.1 §9's Decision block closes the details; a risk with no current decision shows none. */}
        <DecisionRecord block={{ authority: risk.authority, decisions: risk.decisions }} headingLevel={3} variant="released" />
      </Section>
    </article>
  );
}
