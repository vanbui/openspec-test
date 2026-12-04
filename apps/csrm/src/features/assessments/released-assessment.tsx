'use client';

import { CheckCircle2, FileSearch, Hourglass, Landmark, MessageSquareWarning, Sparkles, Table2 } from 'lucide-react';
import dynamic from 'next/dynamic';

import { LocalInstant } from '@/components/csrm/local-time';
import { landOn, useHashLanding } from '@/components/csrm/use-hash-landing';
import { ParticipationStatusBadge, participationStatusIcons } from '@/components/csrm/participation-status-badge';
import { SegmentedControl } from '@/components/csrm/segmented-control';
import { PageHeader } from '@/components/csrm/page-header';
import { RecordLink } from '@/components/csrm/record-link';
import { RiskRatingBadge } from '@/components/csrm/risk-rating-badge';
import { StatusBadge, statusLabel, statusPresentation } from '@/components/csrm/status-badge';
import { ErrorState } from '@/components/states/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import type {
  AssessmentRiskListItem,
  ControlImplementation,
  ReleasedAssessmentDetailForActor,
  ParticipantRiskListItem,
} from './assessment-schema';
import { AiAssistanceNotice } from '@/features/ai-assistance/ai-assistance-notice';
import { currentDecisionOf, releasedBeforeDecisions, type DecisionBlock } from '@/features/acceptance/decision-record-model';
import { DecisionRecord } from '@/features/acceptance/decision-record';
import { waitsOnName } from '@/features/acceptance/acceptance-lines';
import {
  acceptanceAiNotice,
  acceptanceRoundOpen,
  awaitingYourDecision,
  awaitingYourDecisionOption,
  participantAuthorityLine,
  recommendationWords,
  stillDeciding,
  viewerApprovesRisk,
  viewerDecisionStateOf,
  type ParticipantAcceptanceRisk,
} from '@/features/acceptance/participant-acceptance-lines';
/* 17.2-PLAN-CHECK ruling 22: the route skeletons live in a server module, which the loading boundaries import. */
export { ReleasedAssessmentDetailSkeleton, ReleasedAssessmentListSkeleton } from './released-assessment-skeleton';
import { AssessmentLifecycleStepper } from './assessment-lifecycle-stepper';
import { AssessmentRequestLink } from './assessment-request-link';
import { formatCalendarDate, ReleasedRiskDetails, type ServedTargetRow } from './released-risk-details';
import type { ParticipantViewFacts } from './assessment-server-schema';
import type { ContestPointList } from '@/features/contest-points/contest-schema';
import type { LocalContestPoint } from '@/features/contest-points/contest-points-panel';
import type { ContestPreset, RaiseContestContext, RaiseEvent } from '@/features/contest-points/raise-contest-point';
import { contestRiskCounts, contestTargetCounts, contestTargetKeyOf, contestTargetLabels, type ContestCountFacts, type ContestTargetRef } from '@/features/contest-points/contest-marker-text';
import type { OwnerSearchInput, OwnerSearchResult } from './owner-combobox';
import { RoundPanel, type ParticipantRoundLine } from '@/features/responses/round-panel';
import {
  countOf,
  partLabel,
  responseEntriesByRisk,
  stageNotice,
  type MyResponse,
  type ResponseRoundsView,
} from '@/features/responses/response-domain';
import { ResponseDraftScope } from '@/features/responses/use-response-autosave';
import { usePathname, useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useMemo, useState } from 'react';

/*
 * UL-04, UL-05 (17-UI-SPEC §15, §6.5): a refused reader never reaches the view (the route raises the in-shell not-found),
 * so the view's only other states are a failed read and a contract mismatch, both §15's error with `Try again`.
 */
export type ReleasedAssessmentDetailState = 'populated' | 'error' | 'contract-mismatch';

type ControlsByRisk = Readonly<Record<string, readonly ControlImplementation[]>>;

function displayText(value: string | null): string {
  return value?.trim() || 'Not recorded';
}

/* 17.2-UI-SPEC §2: a term that carries a marker wraps it after the label, and under it on a phone. */
function markedTerm(marker: React.ReactNode): string {
  return marker !== null ? 'micro-label flex flex-wrap items-center gap-x-2 text-muted-foreground max-md:flex-col max-md:items-start' : 'micro-label text-muted-foreground';
}

function Definition({ label, marker = null, value }: { label: string; marker?: React.ReactNode; value: React.ReactNode }) {
  return <div className="grid gap-1"><dt className={markedTerm(marker)}>{label}{marker}</dt><dd className="text-sm text-foreground">{value}</dd></div>;
}

/* A long text row, in Advice's form: its line breaks kept, wrapping at any point. */
function LongDefinition({ label, marker, value }: { label: string; marker: ReactNode; value: string }) {
  return <div className="grid min-w-0 gap-1"><dt className={markedTerm(marker)}>{label}{marker}</dt><dd className="whitespace-pre-wrap text-sm text-foreground [overflow-wrap:anywhere]">{value}</dd></div>;
}

/*
 * My risk assessments lives in released-assessment-list.tsx (17.2-14; ruling 33), with its contest captions
 * (`openPointsLabel(`, `answeredOfYoursLabel(`) and Your part's served `executiveApproverRiskCount`.
 */
/* UL-04 (17-UI-SPEC R1 item 3): the participant page's empty risk list, at every stage. */
const NO_RISKS = 'No risks are available.';


/*
 * UL-04, UL-05 (17-UI-SPEC §15): the page's error state, `We couldn’t load this risk assessment` with `Try again`, under
 * the page's own h1. A contract mismatch reads as the ordinary error state (UI-SPEC §15.3): the operation that failed is
 * recorded in the server log by the route, never shown to the reader.
 */
function AssessmentErrorNotice() {
  const router = useRouter();
  return (
    <>
      {/* The page header's frame with its title alone: a failed read knows no number or request to describe it with. */}
      <div className="page-header"><div><h1 className="text-heading-lg font-display">Risk assessment</h1></div></div>
      <ErrorState noun="this risk assessment" retry={() => router.refresh()} />
    </>
  );
}

/**
 * A risk as the view renders it: the released item, or (Phase 17, D-26) a participant item, masked while being prepared,
 * with (Phase 17.1, D-51) its decision block where the read carries one.
 */
/* Phase 17 (D-26; 17-UI-SPEC §6.1): a risk the Security Analyst is still preparing, on its card and (WR-20) its grid row. */
const PREPARING_LINE = 'The Security Analyst is still preparing this risk. It shows here once it’s ready.';

type ViewRisk = AssessmentRiskListItem & { readonly beingPrepared?: boolean; readonly decision?: DecisionBlock | null }
  /* Phase 17.1 (17.1-15): the decision facts a participant risk carries before release (record 2). */
  & Partial<Pick<ParticipantRiskListItem, 'recommendation' | 'executiveApprover' | 'acceptanceState' | 'authority' | 'decisions' | 'viewerActs'>>
  /* 17.2-UI-SPEC pilot amendment 10: the narrative a participant risk is served, which the participant card shows. */
  & Partial<Pick<ParticipantRiskListItem, 'issueStatement' | 'riskCause' | 'potentialImpact'>>;

/*
 * 17.2-UI-SPEC pilot amendment 10 (ruling 43; U-01): the gate on a row the participant card adds for a served risk target.
 * It opens when the served vocabulary names the target, or a served point targets it, and gives the row's label: the
 * vocabulary's, or for a point alone the same words the vocabulary serves (the fallback each marker name here takes).
 */
type ServedRowLabel = (riskId: string, field: string, fallback: string) => string | null;

function servedRowLabelOf(vocabulary: ParticipantViewFacts['contestTargetVocabulary'] | null, facts: ContestCountFacts | null): ServedRowLabel | null {
  if (!vocabulary && !facts) return null;
  return (riskId, field, fallback) => vocabulary?.riskFields.find((candidate) => candidate.key === field)?.label
    ?? (contestTargetCounts(facts, contestTargetKeyOf({ kind: 'risk-field', riskId, field })) ? fallback : null);
}

/* Amendment 10: the risk's narrative targets, after the risk statement, in the analyst editor's order. */
const NARRATIVE_TARGETS = [['issueStatement', 'Issue statement'], ['riskCause', 'Risk cause'], ['potentialImpact', 'Potential impact']] as const;

/* 17.1-UI-SPEC §6.4: the executive approver by name, or `Not needed` where the risk's rating needs none. */
function executiveApproverName(risk: ViewRisk): string {
  return risk.executiveApprover?.displayName ?? (risk.authority?.executiveApproverRequired ? 'Not recorded' : 'Not needed');
}

/* Amendment 10: a released risk's treatment resolve date, the served current decision's, which release writes into the risk. */
function releasedResolveDate(risk: ViewRisk): string | null {
  return (risk.decision ? currentDecisionOf(risk.decision)?.decision.treatmentResolveDate : null) ?? null;
}

/* Phase 20 (20-18; 20-UI-SPEC §8): said once, under `Identified risks`, when the viewer holds a part on a released risk. */
const TRACK_CAPTION = 'Risks as they stood at release. Open Track this risk on yours to see its treatment now.';

/*
 * Phase 20 (20-22; D-06; 20-UI-SPEC §8): the analyst's released record, said once under `Identified risks`. The record
 * stays as released; each risk number links to the Risk register's risk detail, where the risk lives on.
 */
const REGISTER_CAPTION = 'Risks as they stood at release. The Risk register shows each risk now.';

/* 17.1-UI-SPEC §9: said once, under `Identified risks`, of an assessment released before this flow. */
const RELEASED_BEFORE_DECISIONS = 'Released before risk owners recorded decisions in CSRM. Each risk shows the treatment recorded at release.';

function ReleasedBeforeDecisionsLine({ released, risks }: { released: boolean; risks: readonly ViewRisk[] }) {
  return released && releasedBeforeDecisions(risks) ? <p className="mt-2 text-sm text-foreground">{RELEASED_BEFORE_DECISIONS}</p> : null;
}

/* Phase 17 (D-26; 17-UI-SPEC §6.1): a risk the Security Analyst is still preparing: its number and one line, nothing else. */
function PreparingRisk({ risk }: { risk: ViewRisk }) {
  return (
    <Card role="listitem">
      <CardHeader className="gap-3">
        <CardTitle><h3 className="text-heading-sm text-foreground outline-none" tabIndex={-1}>{risk.riskNumber}</h3></CardTitle>
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Hourglass aria-hidden="true" className="size-4 shrink-0" />{PREPARING_LINE}</p>
      </CardHeader>
    </Card>
  );
}

/* §6.1 item 6 (X-39): `Your risk` beside the viewer's own; its response area and `Responses` after its read-only content. */
function ReleasedRisk({ approverRisk = false, children, contest, controls, markers = null, ownRisk = false, registerHref = null, released, risk, served = null }: { approverRisk?: boolean; children?: ReactNode; contest?: ContestOpener | null; controls: readonly ControlImplementation[]; markers?: ContestMarkers | null; ownRisk?: boolean; /** 20-22 (§8): the analyst's link from the risk number to the register risk detail. */ registerHref?: string | null; released: boolean; risk: ViewRisk; served?: ServedRowLabel | null }) {
  if (risk.beingPrepared) return <PreparingRisk risk={risk} />;
  /* 17.2-UI-SPEC §2: a field's marker after its label, named from the served vocabulary; nothing for a field with no points. */
  const fieldMarker = markers ? (field: string, label: string): ReactNode => {
    const target: ContestTargetRef = { kind: 'risk-field', riskId: risk.documentId, field };
    if (!markers.counts(target)) return null;
    return <ParticipantContestMarker counts={markers.counts(target)} targetKey={contestTargetKeyOf(target)} targetLabel={`${risk.riskNumber} · ${markers.fieldLabel('risk', field) ?? label}`} />;
  } : undefined;
  /* Pilot amendment 10: the participant card's rows for served targets, each only while its gate is open. */
  const rowLabel = (field: string, fallback: string): string | null => served?.(risk.documentId, field, fallback) ?? null;
  const narrative = NARRATIVE_TARGETS.flatMap(([field, fallback]) => {
    const label = rowLabel(field, fallback);
    return label ? [{ field, label, value: displayText(risk[field] ?? null) }] : [];
  });
  const ownershipRows: ServedTargetRow[] = [];
  if (released) {
    const approver = rowLabel('executiveApprover', 'Executive approver');
    if (approver) ownershipRows.push({ field: 'executiveApprover', label: approver, value: executiveApproverName(risk) });
    const resolveBy = rowLabel('treatmentResolveDate', 'Treatment resolve date');
    if (resolveBy) ownershipRows.push({ field: 'treatmentResolveDate', label: resolveBy, value: formatCalendarDate(releasedResolveDate(risk)) });
  }
  return (
    <Card id={`risk-${risk.documentId}`} role="listitem">
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* UI-SPEC §15.2: the Risk number is an h3, so a screen reader can move between Risks by heading. */}
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle><h3 className="text-heading-sm text-foreground outline-none" tabIndex={-1}>{registerHref ? <RecordLink className="text-text-link underline underline-offset-4" href={registerHref}>{risk.riskNumber}</RecordLink> : risk.riskNumber}</h3></CardTitle>
            {/* 17.2-UI-SPEC §2: the risk's roll-up after its h3; it lands on the panel. */}
            {markers ? <ParticipantContestMarker counts={contestRiskCounts(markers.facts, risk.documentId)} targetKey={null} targetLabel={risk.riskNumber} targetRisk={risk.documentId} /> : null}
            {ownRisk ? <Badge variant="outline">Your risk</Badge> : null}
            {/* 17.1-UI-SPEC §6.4: the neutral tag on a risk the viewer approves. */}
            {approverRisk ? <Badge variant="muted">Executive approver: you</Badge> : null}
          </div>
          {/* 17.2-UI-SPEC §3.1: `Contest` on the Risk card header, the whole risk pre-set, only from the served raise act. */}
          {contest ? <ContestButton label={`Contest ${risk.riskNumber}`} onOpen={() => contest({ where: { riskId: risk.documentId }, what: { kind: 'risk' } })} /> : null}
          {/* UL-04: the decorative released check (10 §15.2) only once the assessment is released, never before. */}
          {released ? <CheckCircle2 aria-label="Released risk" className="text-success" /> : null}
        </div>
        {/* WH-02 (§2): the risk statement's marker after it. */}
        {fieldMarker?.('riskStatement', 'Risk statement')
          ? <div className="flex flex-wrap items-baseline gap-x-2"><p className="whitespace-pre-wrap text-sm text-foreground">{displayText(risk.riskStatement)}</p>{fieldMarker('riskStatement', 'Risk statement')}</div>
          : <p className="whitespace-pre-wrap text-sm text-foreground">{displayText(risk.riskStatement)}</p>}
      </CardHeader>
      <CardContent className="grid gap-6">
        {narrative.length > 0 ? <dl className="grid min-w-0 gap-4">{narrative.map((row) => <LongDefinition key={row.field} label={row.label} marker={fieldMarker?.(row.field, row.label) ?? null} value={row.value} />)}</dl> : null}
        {/* D-51: the decision group once released; before release the round panel and the decision area carry it. */}
        <ReleasedRiskDetails
          controlAction={contest || markers ? (implementation) => {
            const name = controlNameOf(implementation);
            return (
              <div className="flex flex-wrap items-center gap-2">
                {markers ? <ParticipantContestMarker counts={markers.counts({ kind: 'control-implementation', riskId: risk.documentId, controlImplementationId: implementation.documentId })} targetKey={contestTargetKeyOf({ kind: 'control-implementation', riskId: risk.documentId, controlImplementationId: implementation.documentId })} targetLabel={`${risk.riskNumber} · ${name}`} /> : null}
                {contest ? <ContestButton iconOnlyBelowMd label={`Contest ${name} on ${risk.riskNumber}`} onOpen={() => contest({ where: { riskId: risk.documentId }, what: { kind: 'control', controlImplementationId: implementation.documentId } })} /> : null}
              </div>
            );
          } : undefined}
          fieldMarker={fieldMarker}
          decision={released ? risk.decision : undefined}
          groupHeadingLevel={4}
          implementations={controls}
          ownershipRows={ownershipRows}
          risk={risk}
          treatmentGroup={!released && risk.recommendation ? <RecommendedTreatment marker={fieldMarker} risk={risk} targetDateLabel={rowLabel('targetDate', 'Target date')} /> : undefined}
        />
        {children}
      </CardContent>
    </Card>
  );
}

/* Phase 17.2 (17.2-12; §2): what the participant page's markers read: the served counts and the served field labels. */
type ContestMarkers = {
  facts: ContestCountFacts;
  counts: (target: ContestTargetRef) => ReturnType<typeof contestTargetCounts>;
  fieldLabel: (scope: 'assessment' | 'risk', field: string) => string | null;
};

/** A control implementation as the raise form names it (§3.1): its control's name, else its number. */
function controlNameOf(implementation: ControlImplementation): string {
  return implementation.controlSummary?.name?.trim() || implementation.controlSummary?.controlNumber || 'Not recorded';
}

/** Phase 17.2 (17.2-12): opens the raise form pre-set, from a control the served raise act shows. */
type ContestOpener = (preset: ContestPreset) => void;

/* 17.2-UI-SPEC §3.1: `Contest` (ghost small, MessageSquareWarning); icon-only below 768px where the row is narrow. */
function ContestButton({ iconOnlyBelowMd = false, label, onOpen }: { iconOnlyBelowMd?: boolean; label: string; onOpen: () => void }) {
  return (
    <Button aria-label={label} className="max-md:min-h-11" data-print="hidden" onClick={onOpen} size="sm" type="button" variant="ghost">
      <MessageSquareWarning aria-hidden="true" />
      <span className={iconOnlyBelowMd ? 'max-md:sr-only' : undefined}>Contest</span>
    </Button>
  );
}

/**
 * Phase 17.1 (17.1-15; 17.1-UI-SPEC §7; D-34): what the decider's area needs from the page while an acceptance round is
 * open: the assessment, the session store's owner key and the two-letter person search for a treatment owner.
 */
export type ParticipantDecisionsProps = {
  assessmentId: string;
  ownerKey: string | null;
  searchOwners: (input: OwnerSearchInput) => Promise<OwnerSearchResult>;
};

/** Phase 17.2 (17.2-11): what the points panel needs from the participant page's server read. */
export type ParticipantContestPointsProps = {
  assessmentId: string;
  initial: ContestPointList | null;
  canRaise: boolean;
  roundNumbers: readonly number[];
  /** The signed-in person's opaque draft key, which keeps an unsent reply per point. */
  draftOwnerKey?: string | null;
};

/** Phase 17 (17-17): the participant's own response and the rounds, read by the page once a round has opened. */
export type ParticipantResponseProps = {
  assessmentId: string;
  myResponse: MyResponse | null;
  roundsView: ResponseRoundsView | null;
  searchOwners: (input: OwnerSearchInput) => Promise<OwnerSearchResult>;
};

export function ReleasedAssessmentDetailView({
  assessment,
  contestPoints,
  controlsByRisk = {},
  decisions,
  headerAction,
  historyLink,
  response,
  risks = [],
  show,
  state,
  riskTable,
  trackableRiskIds,
}: {
  /** Phase 20 (20-18; D-21; §8): the viewer's released risks whose tracking they may open, from Strapi's scoped read. */
  trackableRiskIds?: readonly string[];
  /** 18-18: the record the participant grid reads, and where this browser keeps its columns and sort (`csrm:participant-risk-table:{owner key}`). */
  riskTable?: { documentId: string; memoryKey: string | null };
  assessment?: ReleasedAssessmentDetailForActor;
  /** Phase 17.2 (17.2-11): the points panel's first page and the served raise act, from the first acceptance round on. */
  contestPoints?: ParticipantContestPointsProps;
  controlsByRisk?: ControlsByRisk;
  /** Phase 17.1 (17.1-15): the decider's facts while an acceptance round is open; the view shows controls only from served acts. */
  decisions?: ParticipantDecisionsProps;
  /** Phase 19 (19-UI-SPEC §1): `Print report`, then Export, rendered by the page after its reads. */
  headerAction?: ReactNode;
  /** Phase 17.2 (17.2-14; §9): `History` alone, which the participant's header shows before release. */
  historyLink?: ReactNode;
  /** Phase 17 (§6.3, §7, §8): the viewer's response and the rounds, once a round has opened. */
  response?: ParticipantResponseProps;
  risks?: readonly ViewRisk[];
  /** §6.2, §6.4: the address asks for the viewer's own risks (`?risks=mine`) or those awaiting them (`?risks=awaiting`). */
  show?: 'mine' | 'awaiting';
  state: ReleasedAssessmentDetailState;
}) {
  if (state !== 'populated' || !assessment) return <AssessmentErrorNotice />;
  if (assessment.actor === 'participant' && assessment.participation) {
    return (
      <ParticipantAssessmentView
        assessment={assessment}
        riskTable={riskTable}
        contestPoints={contestPoints}
        controlsByRisk={controlsByRisk}
        decisions={decisions}
        headerAction={headerAction}
        historyLink={historyLink}
        participation={assessment.participation}
        response={response}
        risks={risks}
        show={show}
        trackableRiskIds={trackableRiskIds}
      />
    );
  }
  // Phase 17 (17-UI-SPEC §6.1, §6.6): Print report and Export once released, never before.
  const released = assessment.stage === 'released';
  // 20-22 (D-06; §8): the analyst reads the record as released and reaches each risk's living state in the register.
  const analystRecord = released && assessment.actor === 'analyst';

  return (
    <article aria-label={`Released risk assessment ${assessment.assessmentNumber}`} className="space-y-8">
      <PageHeader
        action={released ? headerAction : undefined}
        status={<StatusBadge family="assessment" value={assessment.assessmentStatus} />}
        description={assessment.assessmentNumber}
        title="Risk assessment"
      />
      <AssessmentRequestLink actor={assessment.actor === 'analyst' ? 'analyst' : 'requestor'} request={assessment.assessmentRequest} />
      <AssessmentLifecycleStepper status={assessment.assessmentStatus} />
      <section className="space-y-4" aria-labelledby="assessment-overview">
        <h2 className="text-heading-md text-foreground" id="assessment-overview">Assessment overview</h2>
        {/* IN-302 (12-UI-SPEC §10.1, §10.2): the notice speaks to the participant, who received the assessment. */}
        {assessment.actor === 'participant' && assessment.aiAssisted ? <AiAssistanceNotice /> : null}
        <Card className="py-4"><CardContent className="px-4"><dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="grid gap-1 sm:col-span-2 lg:col-span-3"><dt className="micro-label text-muted-foreground">Summary</dt><dd className="whitespace-pre-wrap text-sm text-foreground">{displayText(assessment.summary)}</dd></div>
          <Definition label="Assessment status" value={statusLabel('assessment', assessment.assessmentStatus)} />
          <Definition label="Overall rating" value={assessment.overallRating ? <RiskRatingBadge rating={assessment.overallRating} /> : 'Not recorded'} />
          <Definition label="Overall control effectiveness" value={assessment.overallControlEffectiveness ?? 'Not recorded'} />
          {/* The two instants read the viewer's local day; the next review date is a calendar date (D-19). */}
          <Definition label="Assessment date" value={<LocalInstant fallback="Not recorded" style="date-long" value={assessment.assessmentDate} />} />
          <Definition label="Next review date" value={formatCalendarDate(assessment.nextReviewDate)} />
          {/* Phase 17 (17-UI-SPEC §6.1): the release date and the releaser show once present. */}
          {assessment.approvalDate ? <Definition label="Release date" value={<LocalInstant fallback="Not recorded" style="date-long" value={assessment.approvalDate} />} /> : null}
          <Definition label="Reviewed by" value={assessment.reviewedBy?.displayName ?? 'Not recorded'} />
          {assessment.approvedBy ? <Definition label="Released by" value={assessment.approvedBy.displayName} /> : null}
          <div className="grid gap-1 sm:col-span-2 lg:col-span-3"><dt className="micro-label text-muted-foreground">Overall risk rationale</dt><dd className="whitespace-pre-wrap text-sm text-foreground">{displayText(assessment.overallRiskRationale)}</dd></div>
          <div className="grid gap-1 sm:col-span-2 lg:col-span-3"><dt className="micro-label text-muted-foreground">Recommendations</dt><dd className="whitespace-pre-wrap text-sm text-foreground">{displayText(assessment.recommendationsSummary)}</dd></div>
        </dl></CardContent></Card>
      </section>
      <section className="space-y-4" aria-labelledby="released-risks">
        <div>
          <h2 className="text-heading-md text-foreground outline-none" id="released-risks" tabIndex={-1}>Identified risks</h2>
          <p className="mt-1 text-sm text-muted-foreground">Each Risk with its ratings, treatment and the controls that mitigate it.</p>
          <ReleasedBeforeDecisionsLine released={released} risks={risks} />
          {analystRecord && risks.length > 0 ? <p className="mt-2 text-sm text-foreground">{REGISTER_CAPTION}</p> : null}
        </div>
        {risks.length > 0
          ? <div className="space-y-4" role="list">{risks.map((risk) => <ReleasedRisk controls={controlsByRisk[risk.documentId] ?? []} key={risk.documentId} registerHref={analystRecord ? `/app/risks/${encodeURIComponent(risk.documentId)}` : null} released={released} risk={risk} />)}</div>
          : <p className="rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">{NO_RISKS}</p>}
      </section>
    </article>
  );
}

/* ---- The participant page in every stage (17-UI-SPEC §6; D-22 to D-27, D-69, D-70, D-72; 17-17) ---- */

/*
 * D-72: `Your response` (the response form and its phone sheet) loads on demand, only on a risk the viewer may respond
 * on while a round is open, and a risk's `Responses` once a response on it is submitted. Each `loading` gives the area a
 * Suspense boundary of its own (16-15), and shows skeleton fields after 300ms (§15).
 */
const ResponseForm = dynamic(() => import('@/features/responses/response-form').then((module) => module.ResponseForm), {
  loading: () => <DelayedSkeleton label="Loading your response" />,
});
const ResponseItems = dynamic(() => import('@/features/responses/response-items').then((module) => module.ResponseItems), {
  loading: () => <DelayedSkeleton label="Loading the responses" />,
});
/*
 * Phase 17.1 (17.1-15; 17.1-UI-SPEC §7, §13; D-65): the decider's area loads on demand, only on a risk the viewer may act
 * on while an acceptance round is open, with skeleton fields after 300ms; the record bar loads with the first such risk.
 * Both import `@/features/acceptance/…` by full path (I5: Phase 17's decision-form.tsx is another module).
 */
const DecisionArea = dynamic(() => import('@/features/acceptance/decision-form').then((module) => module.DecisionArea), {
  loading: () => <DelayedSkeleton />,
});
const RecordBar = dynamic(() => import('@/features/acceptance/record-bar').then((module) => module.RecordBar), {
  loading: () => null,
});
/* 17.1-UI-SPEC §6.3 (decision 11): the participant round panel, with the id your-decisions, once an acceptance round opened. */
/*
 * Phase 17.2 (17.2-11; D-16, D-23; 17.2-UI-SPEC §4): the Contest points section after the round panel, from the first
 * acceptance round on. It loads with next/dynamic, rendered on the server as well, so its code stays off this route's
 * first load; the page reads its first page of points on the server.
 */
const ContestPointsPanel = dynamic(() => import('@/features/contest-points/contest-points-panel').then((module) => module.ContestPointsPanel), {
  loading: () => <div aria-label="Loading contest points" className="grid gap-3 rounded-lg border border-border bg-card p-6" role="status"><Skeleton className="h-6 w-40" /><Skeleton className="h-4 w-48" /><Skeleton className="h-16 w-full" /></div>,
});

/*
 * 17.2-12 (§2): the markers load on demand, rendered on the server as well, so their code stays off this route's first
 * load (its 300,000-byte budget); the editor carries the same leaf statically (the editor budget rule).
 */
/*
 * 18-18 (18-UI-SPEC pilot amendment 5; ruling 16): the participant's read-only grid loads only on `Show as table`, so the
 * page's first load stays the cards'. While its code loads, the region shows §8's grid skeleton.
 */
function ParticipantGridLoading() {
  return (
    <div aria-busy="true" className="min-h-80 space-y-2 overflow-hidden rounded-lg border border-border bg-surface p-3" data-slot="participant-grid-loading">
      <Skeleton className="h-10 w-full" />
      {[0, 1, 2, 3, 4].map((row) => <Skeleton className="h-11 w-full" key={row} />)}
    </div>
  );
}
const ParticipantRiskTable = dynamic(() => import('@/features/risk-table/participant-risk-table').then((module) => module.ParticipantRiskTable), {
  ssr: false,
  loading: () => <ParticipantGridLoading />,
});
const ParticipantContestMarker = dynamic(() => import('@/features/contest-points/contest-marker').then((module) => module.ContestMarker), {
  loading: () => null,
});

/* 17.2-12 (§3.2; D-25): the raise form loads on demand, only once a Contest control is activated. */
const RaiseContestPoint = dynamic(() => import('@/features/contest-points/raise-contest-point').then((module) => module.RaiseContestPoint), {
  loading: () => <DelayedSkeleton />,
});

const ParticipantAcceptanceRoundPanel = dynamic(() => import('@/features/acceptance/acceptance-round-panel').then((module) => module.ParticipantAcceptanceRoundPanel), {
  loading: () => <DelayedSkeleton />,
});

/** §15: skeleton fields once loading has taken 300ms, so a quick load never flashes. */
function DelayedSkeleton({ label }: { label?: string }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setShown(true), 300);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div aria-label={label} className="grid gap-3" role="status">
      {shown ? <><Skeleton className="h-6 w-32" /><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-2/3" /></> : null}
    </div>
  );
}

/*
 * 17.1-UI-SPEC §6.1 (D-47 as amended): the stage notice while an acceptance round is open, after a recall, or once
 * released, from the served round, decision states and the viewer's own acts; null where Phase 17's notices still speak.
 */
function acceptanceStageNotice({ returnedNotice = null, risks, round, stage }: { stage: string; round: ParticipantViewFacts['acceptanceRound']; risks: readonly ParticipantAcceptanceRisk[]; returnedNotice?: string | null }): string | null {
  if (stage === 'released') return 'This is the released risk assessment. The request is closed.';
  if (!round) return null;
  const n = round.number.toLocaleString('en-AU');
  if (stage === 'awaiting-acceptance' && acceptanceRoundOpen(round)) {
    const active = risks.filter((risk) => !risk.beingPrepared);
    const pending = (part: 'risk-owner' | 'executive-approver') => active.filter((risk) => (risk.viewerActs ?? []).some((act) => act.pending && act.part === part)).length;
    const deciding = pending('risk-owner');
    if (deciding > 0) return `Acceptance round ${n} is open. Decide each of your ${countOf(deciding, 'risk', 'risks')}: accept it, or commit to treating it. The Security Analyst releases the assessment once every risk is decided.`;
    const approving = pending('executive-approver');
    if (approving > 0) return `Acceptance round ${n} is open. ${approving.toLocaleString('en-AU')} ${approving === 1 ? 'risk needs' : 'risks need'} you as executive approver.`;
    if (active.length > 0 && active.every((risk) => risk.acceptanceState === 'decided')) return 'Every risk is decided. The Security Analyst will release the assessment and close the request.';
    const names = stillDeciding(active);
    return names.count > 0 ? `Acceptance round ${n} is open. You have nothing to decide. ${names.list} ${names.count === 1 ? 'is' : 'are'} still deciding.` : null;
  }
  if (round.outcome === 'recalled') return `The Security Analyst recalled acceptance round ${n} to change the assessment. You’ll be told when there’s more to do.`;
  /* 17.2-UI-SPEC §6.3 (17.2-13; D-13; ruling 33): a returned round's notice, worded on the server by returnedRoundLines. */
  if (round.outcome === 'returned') return returnedNotice;
  return null;
}

/*
 * 17.1-UI-SPEC §6.4 (Pitfall 17): before release, `Ownership and treatment` reads as the Security Analyst's recommendation,
 * never as a decision: the recommendation with `From the Security Analyst`, the advice, the suggestions and the executive
 * approver, or `Not needed` where the rating needs none.
 */
function RecommendedTreatment({ marker, risk, targetDateLabel = null }: { marker?: ((field: string, label: string) => ReactNode) | undefined; risk: ViewRisk; targetDateLabel?: string | null }) {
  const recommendation = risk.recommendation;
  if (!recommendation) return null;
  /* WH-01 (ruling 39 decision 3; §2): each row the participant reads during a round carries its served target's marker. */
  const at = (field: string, label: string): ReactNode => marker?.(field, label) ?? null;
  const advice = at('treatmentPlan', 'Treatment plan');
  const headingId = `risk-${risk.documentId}-recommended-treatment`;
  return (
    <section aria-labelledby={headingId} className="grid min-w-0 gap-3">
      <h4 className="text-heading-sm text-foreground" id={headingId}>Recommended treatment</h4>
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Definition label="Risk owner" marker={at('riskOwner', 'Risk owner')} value={risk.riskOwner?.displayName ?? 'Not recorded'} />
        <Definition label="Recommendation" marker={at('treatmentAction', 'Treatment action')} value={<><span className="block">{recommendationWords(recommendation.treatmentAction)}</span><span className="block text-xs text-foreground-secondary">From the Security Analyst</span></>} />
        <div className="grid min-w-0 gap-1 sm:col-span-2 lg:col-span-3"><dt className={markedTerm(advice)}>Advice{advice}</dt><dd className="whitespace-pre-wrap text-sm text-foreground [overflow-wrap:anywhere]">{displayText(recommendation.advice)}</dd></div>
        <Definition label="Suggested treatment owner" marker={at('treatmentOwner', 'Treatment owner')} value={recommendation.suggestedTreatmentOwner?.displayName ?? 'Not recorded'} />
        {/* Pilot amendment 10: the risk's target date, a served target, before the suggested resolve date (the editor's order). */}
        {targetDateLabel ? <Definition label={targetDateLabel} marker={at('targetDate', targetDateLabel)} value={formatCalendarDate(risk.targetDate)} /> : null}
        <Definition label="Suggested resolve date" marker={at('treatmentResolveDate', 'Treatment resolve date')} value={formatCalendarDate(recommendation.suggestedResolveDate)} />
        <Definition label="Executive approver" marker={at('executiveApprover', 'Executive approver')} value={executiveApproverName(risk)} />
      </dl>
    </section>
  );
}

/* §6.1 item 2: the stage notice for the stage and the viewer's parts, with the stage's own icon. */
function stageNoticeText(stage: ReleasedAssessmentDetailForActor['stage'], participation: ParticipantViewFacts): string | null {
  if (stage === 'with-security-analyst') return 'The Security Analyst is deciding the responses and may still change this assessment. You’ll be told when there’s more to do.';
  if (stage === 'released') return 'This is the released risk assessment.';
  return stageNotice(stage, { parts: participation.parts, ownRiskCount: participation.ownRiskIds.length, roundNumber: participation.responseRound?.number ?? null });
}

const notRecorded = (value: string | null | undefined) => (value?.trim() ? value : 'Not recorded');
const noControlOptions = {
  searchControls: async () => ({ ok: false as const, formError: 'Not available' }),
  searchOwners: async () => ({ ok: false as const, formError: 'Not available' }),
};

/**
 * The viewer and the other participants, as far as the page knows them (§6.4's confirmation, §6.3's rounds). UL-15: each
 * owner is named once by their documentId, so two people who share a display name are both named. The Requestor is known
 * to the page by name alone (`requestorName`), so an owner who bears it is the Requestor, named once (or the viewer).
 */
export function participantsOf(participation: ParticipantViewFacts, risks: readonly ViewRisk[]) {
  const own = new Set(participation.ownRiskIds);
  const viewerId = risks.find((risk) => own.has(risk.documentId) && risk.riskOwner)?.riskOwner?.documentId ?? null;
  const isRequestor = participation.parts.includes('requestor');
  const names: string[] = [];
  if (!isRequestor && participation.requestorName) names.push(participation.requestorName);
  const named = new Set<string>();
  for (const risk of risks) {
    const owner = risk.riskOwner;
    if (!owner || owner.documentId === viewerId || named.has(owner.documentId) || owner.displayName === participation.requestorName) continue;
    named.add(owner.documentId);
    names.push(owner.displayName);
  }
  return { viewerId, isRequestor, otherNames: names };
}

/** §6.3's `Response rounds` lines: each round with the viewer's own response in it, the latest from their own read. */
function roundLinesOf(view: ResponseRoundsView | null, mine: MyResponse | null, viewer: { viewerId: string | null; isRequestor: boolean }): ParticipantRoundLine[] {
  if (!view) return [];
  return view.rounds.map(({ round, responses }) => {
    const theirs = responses.some((submitted) => (viewer.viewerId ? submitted.responder.documentId === viewer.viewerId : viewer.isRequestor && submitted.parts.includes('requestor') && !submitted.former));
    const latest = mine?.round?.number === round.number && mine.status ? mine.status : null;
    return { number: round.number, openedAt: round.openedAt, closedAt: round.closedAt, status: latest ?? (theirs ? 'submitted' : 'not-submitted') };
  });
}

/*
 * Phase 17.2 (17.2-12; D-04, D-06, D-23; 17.2-UI-SPEC §3): the participant page's raising. Controls render only while the
 * served raise act allows it (D-19); the form loads on demand pre-set from its opener, and the points it raises show in the
 * panel at once, pending until the page's next read lists them (§3.2's Apply). Strapi decides every raise.
 */
function useParticipantContest({ assessment, contestPoints, controlsByRisk, participation, risks }: {
  assessment: ReleasedAssessmentDetailForActor;
  contestPoints: ParticipantContestPointsProps | undefined;
  controlsByRisk: ControlsByRisk;
  participation: ParticipantViewFacts;
  risks: readonly ViewRisk[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [localPoints, setLocalPoints] = useState<LocalContestPoint[]>([]);
  const [raising, setRaising] = useState<{ preset: ContestPreset; followsUp?: { pointNumber: number; answer: string | null } | null } | null>(null);
  const round = participation.acceptanceRound;
  const allowed = participation.viewerContestActs?.raise.allowed === true && Boolean(round) && Boolean(participation.contestTargetVocabulary);
  const context = useMemo((): RaiseContestContext | null => {
    if (!allowed || !round || !participation.contestTargetVocabulary) return null;
    const applied = (event: RaiseEvent) => {
      if (event.kind === 'pending') setLocalPoints((current) => [...current, { id: event.id, number: null, targetLabel: event.targetLabel, reason: event.reason }]);
      if (event.kind === 'rolled-back') setLocalPoints((current) => current.filter((point) => point.id !== event.id));
      if (event.kind === 'raised') {
        setLocalPoints((current) => current.map((point) => (point.id === event.id ? { ...point, number: event.point.number, targetLabel: event.point.target.label ?? point.targetLabel } : point)));
        router.refresh();
      }
      if (event.kind === 'withdrawn') {
        setLocalPoints((current) => current.filter((point) => point.number !== event.pointNumber));
        router.refresh();
      }
    };
    return {
      assessmentId: contestPoints?.assessmentId ?? '',
      assessmentNumber: assessment.assessmentNumber,
      roundNumber: round.number,
      vocabulary: participation.contestTargetVocabulary,
      facts: participation.contestPoints ?? null,
      assessmentValues: assessment as unknown as Readonly<Record<string, unknown>>,
      risks: risks.filter((risk) => !risk.beingPrepared).map((risk) => ({
        documentId: risk.documentId,
        riskNumber: risk.riskNumber,
        riskStatement: risk.riskStatement,
        hasExecutiveApprover: Boolean(risk.executiveApprover),
        values: risk as unknown as Readonly<Record<string, unknown>>,
        controls: (controlsByRisk[risk.documentId] ?? []).map((implementation) => ({
          documentId: implementation.documentId,
          name: controlNameOf(implementation),
          values: implementation as unknown as Readonly<Record<string, unknown>>,
        })),
      })),
      draftOwnerKey: contestPoints?.draftOwnerKey ?? null,
      panelPath: pathname,
      onApplied: applied,
    };
  }, [allowed, assessment, contestPoints, controlsByRisk, participation.contestPoints, participation.contestTargetVocabulary, pathname, risks, round, router]);
  const facts = participation.contestPoints ?? null;
  const vocabulary = participation.contestTargetVocabulary ?? null;
  const markers = useMemo((): ContestMarkers | null => (facts ? {
    facts,
    counts: (target) => contestTargetCounts(facts, contestTargetKeyOf(target)),
    fieldLabel: (scope, field) => (scope === 'assessment' ? vocabulary?.assessmentFields : vocabulary?.riskFields)?.find((candidate) => candidate.key === field)?.label ?? null,
  } : null), [facts, vocabulary]);
  /* Pilot amendment 10: the gate on the card's rows for served targets, from the page's served facts (no new read). */
  const served = useMemo(() => servedRowLabelOf(vocabulary, facts), [facts, vocabulary]);
  return {
    context,
    markers,
    served,
    localPoints,
    raising,
    open: context ? (preset: ContestPreset, followsUp?: { pointNumber: number; answer: string | null } | null) => setRaising({ preset, followsUp: followsUp ?? null }) : null,
    close: () => setRaising(null),
  };
}

function ParticipantAssessmentView({ assessment, contestPoints, controlsByRisk, decisions, headerAction, historyLink, participation, response, risks, riskTable, show, trackableRiskIds }: {
  assessment: ReleasedAssessmentDetailForActor;
  trackableRiskIds?: readonly string[] | undefined;
  riskTable?: { documentId: string; memoryKey: string | null } | undefined;
  contestPoints?: ParticipantContestPointsProps | undefined;
  controlsByRisk: ControlsByRisk;
  decisions?: ParticipantDecisionsProps;
  headerAction?: ReactNode;
  historyLink?: ReactNode;
  participation: ParticipantViewFacts;
  response?: ParticipantResponseProps;
  risks: readonly ViewRisk[];
  show: 'mine' | 'awaiting' | undefined;
}) {
  const stage = assessment.stage;
  const released = stage === 'released';
  /* 17.1-UI-SPEC §6.1: the acceptance stage's notices, then Phase 17's for the response stage. */
  const notice = acceptanceStageNotice({ stage, round: participation.acceptanceRound, risks, returnedNotice: participation.returnedStageNotice ?? null }) ?? stageNoticeText(stage, participation);
  /*
   * UI audit F3 (17.1-PLAN-CHECK iteration 2, decision 7; 17-UI-SPEC §6.1's frame): before release the stage badge and
   * the notice carry the state, so neither the assessment stepper nor the overview's Assessment status row renders.
   */
  const beforeRelease = stage === 'released-for-response' || stage === 'with-security-analyst' || stage === 'awaiting-acceptance';
  const StageIcon = participationStatusIcons[statusPresentation.stage[stage].iconName];
  const people = useMemo(() => participantsOf(participation, risks), [participation, risks]);
  const mine = response?.myResponse ?? null;
  const roundsView = response?.roundsView ?? null;
  const entries = useMemo(() => (roundsView ? responseEntriesByRisk(roundsView) : null), [roundsView]);
  const round = participation.responseRound;
  /* §6, §7.4: the decider's controls show only while an acceptance round is open; no round open, no control. */
  const acceptanceRound = participation.acceptanceRound ?? null;
  const deciding = stage === 'awaiting-acceptance' && acceptanceRound !== null && acceptanceRound.closedAt === null && decisions
    ? { ...decisions, roundNumber: acceptanceRound.number, assessmentNumber: assessment.assessmentNumber, requestId: assessment.assessmentRequest.documentId }
    : null;
  const contest = useParticipantContest({ assessment, contestPoints, controlsByRisk, participation, risks });
  /* 17.2-13 (ruling 32): the risks the page shows name the panel's `targetRisk` chip. */
  const riskNumbersById = useMemo(() => Object.fromEntries(risks.map((risk) => [risk.documentId, risk.riskNumber])), [risks]);
  /* WC-04: the panel's chip names a target from the served vocabulary, the risks and their controls, as the page does. */
  const vocabulary = participation.contestTargetVocabulary ?? null;
  const targetLabels = useMemo(() => contestTargetLabels({
    assessmentFields: vocabulary?.assessmentFields ?? [],
    riskFields: vocabulary?.riskFields ?? [],
    risks: risks.map((risk) => ({ documentId: risk.documentId, riskNumber: risk.riskNumber, controls: (controlsByRisk[risk.documentId] ?? []).map((implementation) => ({ documentId: implementation.documentId, name: controlNameOf(implementation) })) })),
  }), [controlsByRisk, risks, vocabulary]);

  const body = (
    <>
      {/* 17.1-UI-SPEC §6.3: the acceptance round panel's participant form, with the id your-decisions. */}
      {participation.acceptanceRound && !released ? (
        <ParticipantAcceptanceRoundPanel
          contest={contestPoints ? { assessmentId: contestPoints.assessmentId, assessmentNumber: assessment.assessmentNumber, sendBack: participation.viewerContestActs?.sendBack ?? null, draftOwnerKey: contestPoints.draftOwnerKey ?? null, onRaise: contest.open ? () => contest.open?.({ where: 'assessment', what: null }) : null } : null}
          latestOutcome={participation.latestRoundOutcome ?? null}
          risks={risks}
          round={participation.acceptanceRound}
          stage={stage}
        />
      ) : null}
      {/* 17.2-UI-SPEC §4: the Contest points section after the round panel, from the first acceptance round on. */}
      {contestPoints ? <ContestPointsPanel actor="participant" assessmentId={contestPoints.assessmentId} canRaise={contestPoints.canRaise} draftOwnerKey={contestPoints.draftOwnerKey ?? null} initial={contestPoints.initial} localPoints={contest.localPoints} openRoundNumber={acceptanceRound && acceptanceRound.closedAt === null ? acceptanceRound.number : null} raise={contest.context} released={released} riskNumbers={riskNumbersById} roundNumbers={contestPoints.roundNumbers} targetLabels={targetLabels} /> : null}
      {/* §6.1 item 3: the round panel's participant form; a legacy released assessment has none. */}
      {round ? (
        <RoundPanel
          mode="participant"
          riskNumbers={Object.fromEntries(risks.map((risk) => [risk.documentId, risk.riskNumber]))}
          round={round}
          roundLines={roundLinesOf(roundsView, mine, people)}
          stage={stage}
        />
      ) : null}
      <RequestSummary assessment={assessment} participation={participation} />
      <section className="space-y-4" aria-labelledby="assessment-overview">
        <h2 className="text-heading-md text-foreground" id="assessment-overview">Assessment overview</h2>
        {/* 17.2-UI-SPEC §3.1: `Contest` under the overview heading, which stays the section's own child; no field pre-set. */}
        {contest.open ? <div className="-mt-2"><ContestButton label="Contest the assessment details" onOpen={() => contest.open?.({ where: 'assessment', what: null })} /></div> : null}
        {assessment.aiAssisted && stage === 'awaiting-acceptance'
          ? <p className="flex items-start gap-2 text-sm text-foreground-secondary"><Sparkles aria-hidden="true" className="mt-0.5 size-4 shrink-0" /><span>{acceptanceAiNotice(participation.review)}</span></p>
          : assessment.aiAssisted ? <AiAssistanceNotice beforeRelease={!released} /> : null}
        <AssessmentOverviewFacts assessment={assessment} markers={contest.markers} showStatus={!beforeRelease} />
      </section>
      <ParticipantRisks
        assessmentId={response?.assessmentId ?? null}
        contest={contest.open}
        contestContext={contest.context}
        contestMarkers={contest.markers}
        contestTargets={contest.served}
        controlsByRisk={controlsByRisk}
        deciding={deciding}
        entries={entries}
        ownRiskIds={participation.ownRiskIds}
        released={released}
        requestId={assessment.assessmentRequest.documentId}
        responding={Boolean(mine)}
        risks={risks}
        show={show}
        table={riskTable ? { ...riskTable, assessmentNumber: assessment.assessmentNumber } : null}
        trackableRiskIds={trackableRiskIds ?? []}
      />
    </>
  );

  return (
    <article aria-label={`Risk assessment ${assessment.assessmentNumber}`} className="space-y-8">
      <div className="grid gap-2">
        <p className="micro-label text-muted-foreground">{assessment.assessmentNumber}</p>
        <PageHeader
          action={released ? headerAction : historyLink}
          description={participation.request.title}
          status={<ParticipationStatusBadge family="stage" value={stage} />}
          title="Risk assessment"
        />
        <p className="text-sm text-foreground-secondary">Your part: {partLabel(participation.parts)}</p>
      </div>
      {/*
        * The assessment lifecycle the Requestor's page has shown since Phase 6.9, kept for every participant (17-17
        * deviation 7, confirmed). It reads the assessment's status only: 17-UI-SPEC §14.5's `Released for response` step is
        * the request stepper's, so before release this one reads `In review` beside the stage badge (UL-10, for the UI review).
        */}
      {beforeRelease ? null : <AssessmentLifecycleStepper status={assessment.assessmentStatus} />}
      {notice ? <p className="flex items-start gap-2 text-sm text-foreground-secondary"><StageIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />{notice}</p> : null}
      {mine && response ? (
        <ResponseDraftScope
          assessmentId={response.assessmentId}
          initial={mine}
          openRoundNumber={round && round.closedAt === null ? round.number : null}
          otherParticipantNames={people.otherNames}
          ownRiskIds={participation.ownRiskIds}
          searchOwners={response.searchOwners}
        >
          {body}
        </ResponseDraftScope>
      ) : body}
      {contest.raising && contest.context ? <RaiseContestPoint {...contest.context} followsUp={contest.raising.followsUp ?? null} onClose={contest.close} preset={contest.raising.preset} /> : null}
    </article>
  );
}

/* §6.1 item 4 (D-25): what the request is about; never its questionnaire, notes or attachments. */
function RequestSummary({ assessment, participation }: { assessment: ReleasedAssessmentDetailForActor; participation: ParticipantViewFacts }) {
  const request = participation.request;
  const requestor = participation.parts.includes('requestor');
  return (
    <section className="space-y-4" aria-labelledby="request-summary">
      <h2 className="text-heading-md text-foreground" id="request-summary">Request summary</h2>
      <Card className="py-4"><CardContent className="px-4"><dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Definition label="Request" value={requestor ? <RecordLink href={`/app/requests/${encodeURIComponent(assessment.assessmentRequest.documentId)}`}>{request.requestNumber}</RecordLink> : request.requestNumber} />
        <Definition label="Title" value={request.title} />
        <div className="grid gap-1 sm:col-span-2 lg:col-span-3"><dt className="micro-label text-muted-foreground">Description</dt><dd className="whitespace-pre-wrap text-sm text-foreground [overflow-wrap:anywhere]">{notRecorded(request.description)}</dd></div>
        <Definition label="Assessment type" value={notRecorded(request.assessmentType)} />
        <Definition label="Division" value={notRecorded(request.division)} />
        <Definition label="Business unit" value={notRecorded(request.businessUnit)} />
        <Definition label="Business criticality" value={notRecorded(request.businessCriticality)} />
        <Definition label="Information systems in scope" value={request.informationSystems.length > 0 ? request.informationSystems.join(', ') : 'Not recorded'} />
        <Definition label="Information assets in scope" value={request.informationAssets.length > 0 ? request.informationAssets.join(', ') : 'Not recorded'} />
      </dl></CardContent></Card>
    </section>
  );
}

/* §6.1 item 5 (10 §15.1): the overview's facts, the release date and the releaser once present. */
function AssessmentOverviewFacts({ assessment, markers = null, showStatus }: { assessment: ReleasedAssessmentDetailForActor; markers?: ContestMarkers | null; showStatus: boolean }) {
  /* 17.2-UI-SPEC §2: each contested Assessment details field carries its marker after its label. */
  const marker = (field: string, label: string): ReactNode => {
    if (!markers) return null;
    const target: ContestTargetRef = { kind: 'assessment-field', field };
    if (!markers.counts(target)) return null;
    return <ParticipantContestMarker counts={markers.counts(target)} targetKey={contestTargetKeyOf(target)} targetLabel={`Assessment details · ${markers.fieldLabel('assessment', field) ?? label}`} />;
  };
  return (
    <Card className="py-4"><CardContent className="px-4"><dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <div className="grid gap-1 sm:col-span-2 lg:col-span-3"><dt className={markedTerm(marker('summary', 'Summary'))}>Summary{marker('summary', 'Summary')}</dt><dd className="whitespace-pre-wrap text-sm text-foreground">{displayText(assessment.summary)}</dd></div>
      {showStatus ? <Definition label="Assessment status" value={statusLabel('assessment', assessment.assessmentStatus)} /> : null}
      <Definition label="Overall rating" marker={marker('overallRating', 'Overall rating')} value={assessment.overallRating ? <RiskRatingBadge rating={assessment.overallRating} /> : 'Not recorded'} />
      <Definition label="Overall control effectiveness" marker={marker('overallControlEffectiveness', 'Overall control effectiveness')} value={assessment.overallControlEffectiveness ?? 'Not recorded'} />
      <Definition label="Assessment date" value={<LocalInstant fallback="Not recorded" style="date-long" value={assessment.assessmentDate} />} />
      <Definition label="Next review date" marker={marker('nextReviewDate', 'Next review date')} value={formatCalendarDate(assessment.nextReviewDate)} />
      {assessment.approvalDate ? <Definition label="Release date" value={<LocalInstant fallback="Not recorded" style="date-long" value={assessment.approvalDate} />} /> : null}
      <Definition label="Reviewed by" value={assessment.reviewedBy?.displayName ?? 'Not recorded'} />
      {assessment.approvedBy ? <Definition label="Released by" value={assessment.approvedBy.displayName} /> : null}
      <div className="grid gap-1 sm:col-span-2 lg:col-span-3"><dt className="micro-label text-muted-foreground">Overall risk rationale</dt><dd className="whitespace-pre-wrap text-sm text-foreground">{displayText(assessment.overallRiskRationale)}</dd></div>
      <div className="grid gap-1 sm:col-span-2 lg:col-span-3"><dt className={markedTerm(marker('recommendationsSummary', 'Recommendations'))}>Recommendations{marker('recommendationsSummary', 'Recommendations')}</dt><dd className="whitespace-pre-wrap text-sm text-foreground">{displayText(assessment.recommendationsSummary)}</dd></div>
    </dl></CardContent></Card>
  );
}

type ShowFilter = 'all' | 'mine' | 'awaiting';

/*
 * §6.1 item 6, §6.2: every active Risk, `Your risk` beside the number on the viewer's own, `Your response` where they
 * may respond, and `Responses` once one is submitted. `Show` appears only when the viewer owns some but not all, and is
 * kept in the address (`?risks=mine`) without a new read of the page.
 */
/** The decider's facts while acceptance round `roundNumber` is open (§7). */
type DecidingFacts = ParticipantDecisionsProps & { roundNumber: number; assessmentNumber: string; requestId: string };

/*
 * 17.1-UI-SPEC §6.4: before release, a risk's h4 `Decision`: the state badge (for the viewer awaited, `Awaiting your
 * decision` or `Awaiting your approval`), `Waits on {name}`, the viewer's decision area while they may act, and the trail.
 */
function ParticipantDecisionGroup({ contest, deciding, risk }: { contest: RaiseContestContext | null; deciding: DecidingFacts; risk: ViewRisk }) {
  const state = risk.acceptanceState ?? null;
  const pending = risk.viewerActs?.find((act) => act.pending) ?? null;
  const badge = pending
    ? <ParticipationStatusBadge family="viewerDecisionState" value={viewerDecisionStateOf(pending)} />
    : state ? <ParticipationStatusBadge family="decisionState" value={state} /> : null;
  const waits = pending ? null : waitsOnName(state, { owner: risk.riskOwner?.displayName ?? null, executiveApprover: risk.executiveApprover ?? null });
  const acts = risk.viewerActs ?? [];
  const authority = participantAuthorityLine(risk.authority);
  return (
    <DecisionRecord
      assessmentId={deciding.assessmentId}
      block={{ authority: risk.authority ?? null, decisions: risk.decisions ?? [] }}
      headingLevel={4}
      status={badge}
      variant="in-round"
      waitsOn={(
        <>
          {waits ? <p className="text-xs text-foreground-secondary">Waits on {waits}</p> : null}
          {authority ? <p className="flex items-center gap-1.5 text-xs text-foreground-secondary"><Landmark aria-hidden="true" className="size-3.5 shrink-0" />{authority}</p> : null}
          {acts.length > 0 ? (
            <DecisionArea
              assessmentId={deciding.assessmentId}
              contest={contest}
              ownerKey={deciding.ownerKey}
              risk={risk}
              roundNumber={deciding.roundNumber}
              searchOwners={deciding.searchOwners}
            />
          ) : null}
        </>
      )}
    />
  );
}

function ParticipantRisks({ assessmentId, contest, contestContext, contestMarkers, contestTargets, controlsByRisk, deciding, entries, ownRiskIds, released, requestId, responding, risks, show, table, trackableRiskIds = [] }: {
  assessmentId: string | null;
  /** Phase 20 (20-18; D-21): the released risks whose owner page the viewer may open, from Strapi's scoped my_risks read. */
  trackableRiskIds?: readonly string[];
  /** 18-18: the record the grid reads, and where this browser keeps its columns and sort. */
  table: { documentId: string; assessmentNumber: string; memoryKey: string | null } | null;
  contest: ContestOpener | null;
  contestContext: RaiseContestContext | null;
  contestMarkers: ContestMarkers | null;
  contestTargets: ServedRowLabel | null;
  controlsByRisk: ControlsByRisk;
  deciding: DecidingFacts | null;
  entries: ReturnType<typeof responseEntriesByRisk> | null;
  ownRiskIds: readonly string[];
  released: boolean;
  requestId: string;
  responding: boolean;
  risks: readonly ViewRisk[];
  show: 'mine' | 'awaiting' | undefined;
}) {
  const own = useMemo(() => new Set(ownRiskIds), [ownRiskIds]);
  /* Phase 20 (20-UI-SPEC §8): once released, the viewer's own risks link to their tracking; no other risk does. */
  const trackable = useMemo(() => new Set(released ? trackableRiskIds : []), [released, trackableRiskIds]);
  const ownCount = risks.filter((risk) => own.has(risk.documentId)).length;
  const offersFilter = ownCount > 0 && ownCount < risks.length;
  /* 17.1-UI-SPEC §6.4: `Awaiting your decision ({u})` while acts wait on the viewer in an open round. */
  const awaitingCount = deciding ? risks.filter((risk) => !risk.beingPrepared && awaitingYourDecision(risk)).length : 0;
  const offersShow = offersFilter || awaitingCount > 0;
  const [filter, setFilter] = useState<ShowFilter>(show ?? 'all');
  const choose = (next: ShowFilter) => {
    setFilter(next);
    const url = new URL(window.location.href);
    if (next === 'all') url.searchParams.delete('risks');
    else url.searchParams.set('risks', next);
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  };
  /* The choice shown is one the control offers now (WA-11): a segment that left, as Awaiting does once nothing awaits, reads All. */
  const value: ShowFilter = filter === 'mine' && offersFilter ? 'mine' : filter === 'awaiting' && awaitingCount > 0 ? 'awaiting' : 'all';
  /* 18-18 (pilot amendment 5): the grid on request above the cards, which never leave; the choice is not remembered. */
  const [asTable, setAsTable] = useState(false);
  /* A fragment or a same-page link to a risk's card lands on it, focusing its h3 (F-W17). */
  useHashLanding((id) => {
    const card = risks.some((risk) => `risk-${risk.documentId}` === id) ? document.getElementById(id) : null;
    if (card) landOn(card);
  });
  const shown = value === 'mine'
    ? risks.filter((risk) => own.has(risk.documentId))
    : value === 'awaiting' ? risks.filter((risk) => !risk.beingPrepared && awaitingYourDecision(risk)) : risks;
  /* WR-20: Strapi masks a risk being prepared to its number, so its grid row reads the card's preparing line, not blanks. */
  const gridRisks = shown.map((risk) => (risk.beingPrepared ? { ...risk, riskStatement: PREPARING_LINE } : risk));

  return (
    <section className="space-y-4" aria-labelledby="released-risks">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-heading-md text-foreground outline-none" id="released-risks" tabIndex={-1}>Identified risks</h2>
          <p className="mt-1 text-sm text-muted-foreground">Each Risk with its ratings, treatment and the controls that mitigate it.</p>
          <ReleasedBeforeDecisionsLine released={released} risks={risks} />
          {risks.some((risk) => trackable.has(risk.documentId)) ? <p className="mt-2 text-sm text-foreground">{TRACK_CAPTION}</p> : null}
        </div>
        {offersShow ? (
          <SegmentedControl<ShowFilter>
            label="Show"
            onValueChange={choose}
            options={[
              { value: 'all', label: `All risks (${risks.length.toLocaleString('en-AU')})` },
              ...(offersFilter ? [{ value: 'mine' as const, label: `Your risks (${ownCount.toLocaleString('en-AU')})` }] : []),
              ...(awaitingCount > 0 ? [{ value: 'awaiting' as const, label: awaitingYourDecisionOption(awaitingCount) }] : []),
            ]}
            stackBelowMd
            value={value}
          />
        ) : null}
        {table && shown.length > 0 ? (
          <Button aria-pressed={asTable} className="max-md:hidden" onClick={() => setAsTable((current) => !current)} size="sm" type="button" variant="outline">
            <Table2 aria-hidden="true" />
            {asTable ? 'Show as cards' : 'Show as table'}
          </Button>
        ) : null}
      </div>
      {table && asTable && shown.length > 0 ? (
        <section aria-label={`${shown.length.toLocaleString('en-AU')} ${shown.length === 1 ? 'risk' : 'risks'}`} className="max-md:hidden">
          <ParticipantRiskTable
            assessment={{ documentId: table.documentId, assessmentNumber: table.assessmentNumber, released }}
            contestFacts={contestMarkers?.facts ?? null}
            controlsByRisk={controlsByRisk}
            memoryKey={table.memoryKey}
            ownRiskIds={ownRiskIds}
            risks={gridRisks}
          />
        </section>
      ) : null}
      {shown.length > 0 ? (
        <div className="space-y-4" role="list">
          {shown.map((risk) => {
            const riskEntries = entries?.get(risk.documentId);
            return (
              <ReleasedRisk
                contest={risk.beingPrepared ? null : contest}
                markers={contestMarkers}
                controls={controlsByRisk[risk.documentId] ?? []}
                key={risk.documentId}
                approverRisk={deciding !== null && viewerApprovesRisk(risk)}
                ownRisk={own.has(risk.documentId)}
                released={released}
                risk={risk}
                served={contestTargets}
              >
                {deciding && !released ? <ParticipantDecisionGroup contest={contestContext} deciding={deciding} risk={risk} /> : null}
                {responding && !risk.beingPrepared ? <ResponseForm riskId={risk.documentId} riskNumber={risk.riskNumber} /> : null}
                {assessmentId && riskEntries && riskEntries.length > 0 ? (
                  <ResponseItems
                    assessmentId={assessmentId}
                    controlOptions={noControlOptions}
                    controlsOnRisk={[]}
                    currentOwner={risk.riskOwner ?? null}
                    decide={false}
                    entries={riskEntries}
                    headingLevel={4}
                    ownerKey={null}
                    requestId={requestId}
                    riskId={risk.documentId}
                    riskNumber={risk.riskNumber}
                  />
                ) : null}
                {trackable.has(risk.documentId) ? (
                  <RecordLink className="inline-flex min-h-11 w-fit items-center text-sm font-medium md:min-h-6" href={`/app/my-risks/${encodeURIComponent(risk.documentId)}`}>Track this risk</RecordLink>
                ) : null}
              </ReleasedRisk>
            );
          })}
        </div>
      ) : <p className="rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">{NO_RISKS}</p>}
      {deciding && risks.some((risk) => (risk.viewerActs ?? []).some((act) => act.allowed)) ? (
        <RecordBar
          assessmentId={deciding.assessmentId}
          assessmentNumber={deciding.assessmentNumber}
          ownerKey={deciding.ownerKey}
          requestId={deciding.requestId}
          risks={risks.filter((risk) => !risk.beingPrepared)}
          roundNumber={deciding.roundNumber}
        />
      ) : null}
    </section>
  );
}
