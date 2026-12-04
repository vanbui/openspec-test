'use client';

import { Archive, History, LockKeyholeIcon } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';

import { DetailSection } from '@/components/csrm/detail-section';
import { LocalInstant } from '@/components/csrm/local-time';
import { OnDemandSkeleton } from '@/components/csrm/on-demand-skeleton';
import { RecordLink } from '@/components/csrm/record-link';
import { RiskRatingBadge } from '@/components/csrm/risk-rating-badge';
import { StatusBadge } from '@/components/csrm/status-badge';
import { PageHeader } from '@/components/csrm/page-header';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { DecisionRecord } from '@/features/acceptance/decision-record';
import type { RiskDetailServerActionResult } from './risk-actions';
import type { RiskDetailsOptions, RiskOwnerSearch } from './risk-detail-editor';
import { MitigationControlList } from './mitigation-control-list';
import { analystMayAct, closureActOf, hasPostRelease, treatmentIncomplete, type PostReleaseReads } from './post-release/post-release-domain';
import { RiskDetailsSkeleton, RiskDetailsState } from './risk-details-states';
import type { RiskDetail } from './risk-schema';

export type { RiskDetailsOptions } from './risk-detail-editor';
export { RiskDetailsSkeleton };

const RiskDetailEditor = dynamic(() => import('./risk-detail-editor').then((module) => module.RiskDetailEditor), {
  loading: () => <div aria-label="Loading the Risk editor" className="grid gap-3" role="status"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /><Skeleton className="h-24 w-full" /></div>,
});

/*
 * The header's `Show history` (16-UI-SPEC §11.3) loads after the page, as the editor does, so the history's trigger, frame
 * and icons stay out of this route's first load (its 300,000-byte budget). Until it arrives the same control shows, not
 * yet usable; the history's body still loads on first open (16-12).
 */
export function ShowHistoryPending() {
  return <Button aria-haspopup="dialog" className="max-md:min-h-11" data-print="hidden" disabled size="sm" type="button" variant="outline"><History aria-hidden="true" />Show history</Button>;
}

const RiskHistoryTrigger = dynamic(() => import('@/features/risk-curation/risk-history-trigger').then((module) => module.RiskHistoryTrigger), {
  ssr: false,
  loading: () => <ShowHistoryPending />,
});

/*
 * Phase 20 (20-22; D-13 to D-16; 20-UI-SPEC §7): a released risk's post-release panel and the header's close and reopen
 * confirmations load on demand, so the treatment sections, their forms and the dialogs stay out of this route's first
 * load (D-29; its 295,000-byte limit, F-W22). The panel renders with the page; the dialogs only once asked for.
 */
const PostReleasePanel = dynamic(() => import('./post-release/post-release-panel').then((module) => module.PostReleasePanel), {
  loading: () => <div aria-label="Loading the risk’s treatment" className="grid gap-3" role="status"><Skeleton className="h-10 w-full" /><Skeleton className="h-24 w-full" /></div>,
});
const CloseRiskDialog = dynamic(() => import('./post-release/close-risk-dialog').then((module) => module.CloseRiskDialog), { loading: () => <OnDemandSkeleton surface="dialog" />, ssr: false });
const ReopenRiskDialog = dynamic(() => import('./post-release/close-risk-dialog').then((module) => module.ReopenRiskDialog), { loading: () => <OnDemandSkeleton surface="dialog" />, ssr: false });
const ControlDeliverySheet = dynamic(() => import('./post-release/control-delivery-sheet').then((module) => module.ControlDeliverySheet), { loading: () => <OnDemandSkeleton surface="sheet" />, ssr: false });

export type RiskDetailsProps = {
  detail?: RiskDetail;
  options?: RiskDetailsOptions;
  searchOwners?: RiskOwnerSearch;
  state?: 'ready' | 'loading' | 'not-available' | 'error' | 'permission';
  /** The viewer's session-draft owner key, which keeps the history sheet's density per person (16-12). */
  ownerKey?: string | null;
  /**
   * 18-17 (ruling 18): a withdrawn Risk's way back, its detail sheet under its assessment's Withdrawn view (riskSheetHref),
   * built by the page on the server so this client module carries none of the risk curation domain.
   */
  withdrawnHref?: string;
  /** 20-22: what the page read beside a released risk for its post-release panel; absent, no panel is drawn. */
  postRelease?: PostReleaseReads;
};

type Conflict = Extract<RiskDetailServerActionResult<never>, { conflict: true }>;

/** Scrolls the element the URL's hash names into view, if it is on the page. */
function scrollToLocationHash() {
  const hash = window.location.hash.slice(1);
  if (!hash) return;
  let id: string;
  try {
    id = decodeURIComponent(hash);
  } catch {
    return;
  }
  document.getElementById(id)?.scrollIntoView();
}

export function RiskDetails({ detail, options, ownerKey = null, postRelease, searchOwners, state = 'ready', withdrawnHref }: RiskDetailsProps) {
  const [current, setCurrent] = useState(detail);
  const [currentState, setCurrentState] = useState(state);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState('');
  const [governance, setGovernance] = useState<'close' | 'reopen' | null>(null);
  const [delivering, setDelivering] = useState<string | null>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  /* WT-08 (WCAG 2.4.3): the close or reopen confirmation and the delivery sheet open without a trigger, so their openers take focus back. */
  const closureRef = useRef<HTMLButtonElement>(null);
  const deliveryOpener = useRef<HTMLButtonElement | null>(null);
  const detailIdentityRef = useRef(detail ? `${detail.documentId}:${detail.parentLock}` : undefined);
  const detailShown = currentState === 'ready' && current !== undefined;

  /*
   * A Control Implementation alert opens this page at #mitigation-controls (UI-SPEC §9 item 5). The
   * detail streams in behind the route's loading boundary, so the router's own hash scroll runs
   * against the skeleton, before the section exists. Once the Risk is on screen, bring the linked
   * section into view; html scroll-padding-top keeps it clear of the sticky header.
   */
  useEffect(() => {
    if (detailShown) scrollToLocationHash();
  }, [detailShown]);

  useEffect(() => {
    const nextIdentity = detail ? `${detail.documentId}:${detail.parentLock}` : undefined;
    setCurrent(detail);
    setCurrentState(state);
    setEditing(false);
    /*
     * WT-04 (§4.5): a stale base refreshes the page, which sends a new detail for the same risk; an open dialog or sheet
     * stays, with what was typed and its alert. Only another risk (or a changed lock) closes them.
     */
    if (state !== 'ready' || detailIdentityRef.current !== nextIdentity) {
      setGovernance(null);
      setDelivering(null);
      setMessage('');
    }
    detailIdentityRef.current = nextIdentity;
  }, [detail, state]);

  function closeGovernance() {
    setGovernance(null);
    requestAnimationFrame(() => closureRef.current?.focus());
  }

  function focusEdit() {
    requestAnimationFrame(() => editRef.current?.focus());
  }

  function handleConflict(result: Conflict) {
    setEditing(false);
    setMessage('');
    if ('notAvailable' in result && result.notAvailable) {
      setCurrent(undefined);
      setCurrentState('not-available');
      return;
    }
    if ('authoritativeDetail' in result) setCurrent(result.authoritativeDetail);
    setCurrentState('ready');
  }

  if (currentState === 'loading') return <RiskDetailsSkeleton />;
  if (currentState === 'permission') return <RiskDetailsState kind="permission" />;
  if (currentState === 'error') return <RiskDetailsState kind="error" />;
  if (currentState === 'not-available' || !current) return <RiskDetailsState kind="not-available" />;

  const released = current.parentLock === 'released';
  const { withdrawal } = current;
  // A withdrawn Risk is read-only here, as a released one is: it changes only once reinstated (D-45, UI-D32).
  const mutable = !released && withdrawal === null;
  const canEdit = mutable && options && searchOwners;
  const description = excerpt(current.riskStatement);
  const panelShown = postRelease !== undefined && hasPostRelease(current);
  const closureAct = postRelease ? closureActOf(current) : null;
  const mayDeliver = postRelease !== undefined && analystMayAct(current, 'record-control-delivery');
  const delivered = delivering ? current.controlImplementations.find((implementation) => implementation.documentId === delivering) : undefined;
  const status = (
    <div className="flex flex-wrap items-center gap-2" aria-label="Risk ratings and status">
      <span className="text-sm font-medium">Inherent</span>{current.inherentRating ? <RiskRatingBadge rating={current.inherentRating} /> : <span className="text-sm">Not provided</span>}
      <span className="text-sm font-medium">Residual</span>{current.residualRating ? <RiskRatingBadge rating={current.residualRating} /> : <span className="text-sm">Not provided</span>}
      {/* A locked Risk belongs to a released assessment; the read-only consequence is the Alert's to state. */}
      {released ? <StatusBadge family="assessment" value="approved" /> : null}
      {withdrawal ? <StatusBadge family="risk" value="withdrawn" /> : null}
    </div>
  );

  return (
    <>
      <PageHeader
        title={current.riskNumber}
        description={description}
        status={status}
        action={(
          <>
            {/* §7: Close risk or Reopen risk, before Show history, only when the server allows it (D-15). */}
            {closureAct ? <Button aria-haspopup="dialog" className="max-md:min-h-11" onClick={() => setGovernance(closureAct)} ref={closureRef} size="sm" type="button" variant="outline">{closureAct === 'close' ? 'Close risk' : 'Reopen risk'}</Button> : null}
            <RiskHistoryTrigger ownerKey={ownerKey} riskId={current.documentId} riskNumber={current.riskNumber} variant="header" />
          </>
        )}
      />
      {governance === 'close' ? <CloseRiskDialog incomplete={treatmentIncomplete(current)} onOpenChange={(open) => { if (!open) closeGovernance(); }} open riskId={current.documentId} riskNumber={current.riskNumber} /> : null}
      {governance === 'reopen' && current.closure ? <ReopenRiskDialog closureDate={current.closure.closedOn} onOpenChange={(open) => { if (!open) closeGovernance(); }} open riskId={current.documentId} riskNumber={current.riskNumber} /> : null}
      <p aria-atomic="true" aria-live="polite" role="status" className="sr-only">{message}</p>
      <div className="grid gap-8">
        {/* Inside the section grid, the notice keeps the page's section rhythm above the first section (W-12). */}
        {withdrawal ? <WithdrawnRiskNotice detail={current} href={withdrawnHref} released={released} withdrawal={withdrawal} /> : null}
        {released && !withdrawal ? <Alert><LockKeyholeIcon aria-hidden="true" /><AlertTitle>Released assessment - read only</AlertTitle><AlertDescription>This Risk belongs to a released assessment. Risk and mitigation-control information can no longer be changed.</AlertDescription></Alert> : null}
        {panelShown && postRelease ? <PostReleasePanel detail={current} {...postRelease} /> : null}
        {editing && canEdit ? (
          <DetailSection title="Risk statement and classification" description="Edit this Risk’s details.">
            <RiskDetailEditor detail={current} options={options} searchOwners={searchOwners} onCancel={() => { setEditing(false); setMessage(''); focusEdit(); }} onConflict={handleConflict} onNoChange={() => setMessage('No changes to save.')} onSaved={(updated) => { setCurrent(updated); setEditing(false); setMessage('Risk changes saved.'); focusEdit(); }} />
          </DetailSection>
        ) : (
          <>
            <DetailSection title="Risk statement and classification"><DefinitionList rows={classificationRows(current)} /></DetailSection>
            <DetailSection title="Ratings"><DefinitionList rows={ratingRows(current)} /></DetailSection>
            <DetailSection title="Ownership and treatment">
              <DefinitionList rows={ownershipRows(current)} />
              {/* Phase 17.1 (D-52; 17.1-UI-SPEC §9): the released record's Decision group; Phase 11's Accepted marker is unchanged. */}
              {current.decision ? <div className="mt-6"><DecisionRecord block={current.decision} headingLevel={3} variant="released" /></div> : null}
              {canEdit ? <Button ref={editRef} className="mt-6" type="button" onClick={() => { setMessage(''); setEditing(true); }}>Edit risk</Button> : null}
            </DetailSection>
          </>
        )}
        {/* The anchor Control Implementation alerts open at (UI-SPEC §9 item 5). */}
        <DetailSection title="Mitigation controls" description="Controls that mitigate this Risk, from the control library." headingId="mitigation-controls">
          <MitigationControlList implementations={current.controlImplementations} mutable={mutable} options={mutable ? options : undefined} riskId={current.documentId} riskTypeId={current.riskType?.documentId ?? null} searchOwners={mutable ? searchOwners : undefined} {...(mayDeliver ? { onRecordDelivery: (implementation: { documentId: string }, opener: HTMLButtonElement) => { deliveryOpener.current = opener; setDelivering(implementation.documentId); } } : {})} onConflict={handleConflict} onChanged={(implementations, nextMessage) => { setCurrent({ ...current, controlImplementations: [...implementations] }); setMessage(nextMessage); }} />
        </DetailSection>
        {mayDeliver && delivered ? <ControlDeliverySheet implementation={delivered} onClose={() => { setDelivering(null); requestAnimationFrame(() => deliveryOpener.current?.focus()); }} riskId={current.documentId} riskNumber={current.riskNumber} /> : null}
        <DetailSection title="Related records"><DefinitionList rows={relatedRows(current)} /></DetailSection>
      </div>
    </>
  );
}

/*
 * 16-UI-SPEC §11.3: who withdrew the Risk, when and why, and the way back to it in its assessment's Withdrawn view.
 * A person CSRM can no longer read is named by the role that withdraws (16-11's fallback). Once the assessment is
 * released nothing can be reinstated (D-08), so the notice no longer says how to.
 */
function WithdrawnRiskNotice({ detail, href, released, withdrawal }: { detail: RiskDetail; href: string | undefined; released: boolean; withdrawal: NonNullable<RiskDetail['withdrawal']> }) {
  const { assessmentNumber } = detail.assessment;
  return (
    <Alert>
      <Archive aria-hidden="true" />
      <AlertTitle>Withdrawn risk - read only</AlertTitle>
      <AlertDescription>
        <p className="[overflow-wrap:anywhere]">
          {withdrawal.by?.displayName ?? 'A Security Analyst'} withdrew this risk on <LocalInstant style="date-time" value={withdrawal.at} />: {`“${withdrawal.reason}”`}. It doesn’t count in {assessmentNumber} or its release readiness.{released ? null : ' Reinstate it from the assessment to change it.'}
        </p>
        {href ? <RecordLink className="mt-2 inline-flex min-h-11 items-center md:min-h-6" href={href}>{`Open ${assessmentNumber}`}</RecordLink> : null}
      </AlertDescription>
    </Alert>
  );
}

type DetailRow = { label: string; value: React.ReactNode; wide?: boolean };

function DefinitionList({ rows }: { rows: readonly DetailRow[] }) {
  return <dl className="grid gap-x-8 gap-y-5 md:grid-cols-2">{rows.map((row) => <div className={row.wide ? 'md:col-span-2' : undefined} key={row.label}><dt className="text-sm font-semibold text-foreground">{row.label}</dt><dd className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{row.value ?? 'Not provided'}</dd></div>)}</dl>;
}

function classificationRows(detail: RiskDetail): DetailRow[] {
  return [
    { label: 'Issue statement', value: detail.issueStatement, wide: true }, { label: 'Risk statement', value: detail.riskStatement, wide: true },
    { label: 'Risk category', value: detail.riskCategory }, { label: 'Risk sub-category', value: detail.riskSubCategory },
    { label: 'Risk cause', value: detail.riskCause, wide: true }, { label: 'Potential impact', value: detail.potentialImpact, wide: true },
    { label: 'Data classification', value: detail.dataClassification }, { label: 'Risk velocity', value: detail.riskVelocity },
    { label: 'Risk type', value: detail.riskType ? <span><span className="block text-foreground">{detail.riskType.name}</span>{detail.riskType.description ? <span className="block">{detail.riskType.description}</span> : null}</span> : null, wide: true },
  ];
}

function ratingRows(detail: RiskDetail): DetailRow[] {
  return [
    { label: 'Inherent likelihood', value: detail.inherentLikelihood }, { label: 'Highest inherent consequence', value: detail.highestInherentConsequence },
    { label: 'Inherent rating', value: detail.inherentRating ? <RiskRatingBadge rating={detail.inherentRating} /> : null },
    { label: 'Inherent rating rationale', value: detail.inherentRatingRationale, wide: true },
    { label: 'Residual likelihood', value: detail.residualLikelihood }, { label: 'Highest residual consequence', value: detail.highestResidualConsequence },
    { label: 'Residual rating', value: detail.residualRating ? <RiskRatingBadge rating={detail.residualRating} /> : null },
    { label: 'Residual rating rationale', value: detail.residualRatingRationale, wide: true },
    { label: 'Control effectiveness', value: detail.controlEffectiveness },
  ];
}

function ownershipRows(detail: RiskDetail): DetailRow[] {
  return [
    { label: 'Risk owner', value: detail.riskOwner?.displayName }, { label: 'Treatment owner', value: detail.treatmentOwner?.displayName },
    { label: 'Treatment action', value: detail.treatmentAction }, { label: 'Treatment plan', value: detail.treatmentPlan, wide: true },
    { label: 'Treatment status', value: detail.treatmentStatus }, { label: 'Identified date', value: dateValue(detail.identifiedDate) },
    { label: 'Target date', value: dateValue(detail.targetDate) }, { label: 'Treatment resolve date', value: dateValue(detail.treatmentResolveDate) },
    { label: 'Closure date', value: dateValue(detail.closureDate) }, { label: 'Risk communication date', value: dateValue(detail.riskCommunicationDate) },
    { label: 'Exempted', value: detail.isExempted === null ? null : detail.isExempted ? 'Yes' : 'No' },
    { label: 'Exemption review date', value: timestampValue(detail.exemptionReviewDate) },
    { label: 'Escalation details', value: detail.escalationDetails, wide: true }, { label: 'Comments', value: detail.comments, wide: true },
  ];
}

function relatedRows(detail: RiskDetail): DetailRow[] {
  return [
    {
      label: 'Related assessment',
      value: (
        <RecordLink
          className="text-primary underline-offset-4 hover:underline"
          href={`/app/review/assessments/${encodeURIComponent(detail.assessment.documentId)}`}
        >
          {detail.assessment.assessmentNumber} · {detail.assessment.title}
        </RecordLink>
      ),
      wide: true,
    },
    { label: 'Information system impacted', value: detail.informationSystemImpacted?.name },
    { label: 'Information asset impacted', value: detail.informationAssetImpacted?.name },
  ];
}

function excerpt(value: string | null): string {
  if (!value) return 'No risk statement recorded';
  return value.length > 120 ? `${value.slice(0, 117)}…` : value;
}

function dateValue(value: string | null): React.ReactNode {
  if (!value) return null;
  const label = new Intl.DateTimeFormat('en-AU', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00.000Z`));
  return <time dateTime={value}>{label}</time>;
}

function timestampValue(value: string | null): React.ReactNode {
  if (!value) return null;
  const label = new Intl.DateTimeFormat('en-AU', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value));
  return <time dateTime={value}>{label}</time>;
}
