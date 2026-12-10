'use client';

import { History, MessageSquareWarning, PlusIcon } from 'lucide-react';
import dynamic from 'next/dynamic';
import type { ComponentProps, ReactNode } from 'react';

import { RiskRatingBadge } from '@/components/csrm/risk-rating-badge';
import { StatusBadge } from '@/components/csrm/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import type { RelationPickerItem } from '@/components/csrm/relation-picker';
import { fieldsToReviewLabel } from '@/features/ai-assistance/ai-assistance-domain';
import { AiControlSuggestions } from '@/features/ai-assistance/ai-control-suggestions';
import { waitsOnName } from '@/features/acceptance/acceptance-lines';
import { ContestMarker } from '@/features/contest-points/contest-marker';
import { contestRiskCounts, contestTargetCounts, contestTargetKeyOf, type ContestCountFacts, type ContestLabelSource } from '@/features/contest-points/contest-marker-text';
import type { ContestPreset } from '@/features/contest-points/raise-contest-point';
import { RewriteForm } from '@/features/risk-curation/rewrite-form';
import { RiskCardActions } from '@/features/risk-curation/risk-card-actions';
import {
  aiAcceptConfirmed,
  latestResidualRun,
  residualEligible,
  riskCardHref,
  riskCardId,
  type RiskAiProposals,
  type RiskAiRunFacts,
  type RiskPerson,
  type RiskProposalJob,
} from '@/features/risk-curation/risk-curation-domain';
import type { RiskWithdrawalFacts } from '@/features/risk-curation/use-risk-withdrawal';
import { WithdrawnRiskCard as WithdrawnRiskCardFrame } from '@/features/risk-curation/withdrawn-risk-card';
import type { AnalystAssessmentDetail, AssessmentRiskListItem, ControlImplementation } from './assessment-schema';
import { ControlImplementationEditor, type ControlImplementationEditorOptions } from './control-implementation-editor';
import { controlLabel } from './control-label';
import { formatCalendarDate, ReleasedRiskDetails, type ServedTargetRow } from './released-risk-details';
import { RiskDecisionGroup, RiskDecisionOutlook, RiskEditor, RiskExemptionFacts, RiskReviewMarkerBadge, type EditableRisk, type RiskEditorHold, type RiskEditorProps, type RiskReviewMarker } from './risk-editor';
import type { ServedScale } from '@/features/risk-table/risk-scale-domain';
import { EDITOR_CONTEST_FIELDS, type CuratedRisk } from './risk-card-facts';

/* 18-17: the facts the card shares with the Overview live in a zod-free module of their own; the card's callers read them here. */
export { acceptanceBetweenRounds, EDITOR_CONTEST_FIELDS, type CuratedRisk } from './risk-card-facts';

/*
 * F-B19 (18-15; 18-PLAN-CHECK ruling 21): the editor's per-risk card, moved out of `assessment-editor.tsx` unchanged so
 * the risk table's detail sheet can render the same card. Every fact, piece of state and callback it reads is an explicit
 * prop: `record` holds what is assessment-wide, `riskFacts` what is this risk's, and `on` what the page does in answer.
 * The editor imports this module statically and it carries only code moved out of the editor, so the editor's first load
 * does not grow (form 15); the Risks route reaches it only inside the sheet, through `next/dynamic`.
 */

/*
 * D-48: a Risk card's `AI rewrite` section loads on demand, only on a card whose rewrite is queued, running, failed or has
 * open changes, so a page of Risk cards carries only the rewrite control (16-13's rewrite-form.tsx). Its `loading` gives
 * the section a Suspense boundary of its own: without one, the first load suspends the page's boundary, which hides the
 * whole editor behind its skeleton and loses the scroll position (16-15).
 */
const RiskRewriteSection = dynamic(() => import('@/features/risk-curation/risk-rewrite').then((module) => module.RiskRewriteSection), {
  loading: () => <div aria-label="Loading the AI rewrite" className="grid gap-3 rounded-lg border border-border bg-surface p-4" role="status"><Skeleton className="h-6 w-40" /><Skeleton className="h-16 w-full" /></div>,
});

/*
 * Phase 17 (17-UI-SPEC §8, §9; D-36, D-72): a Risk card's `Responses` loads on demand, only on a card a submitted response
 * names, so a page without responses carries none of it; the decision form loads from it in turn. Its `loading` gives the
 * section a Suspense boundary of its own, as RiskRewriteSection's does (16-15).
 */
const ResponseItems = dynamic(() => import('@/features/responses/response-items').then((module) => module.ResponseItems), {
  loading: () => <div aria-label="Loading the responses" className="grid gap-3" role="status"><Skeleton className="h-6 w-32" /><Skeleton className="h-24 w-full" /></div>,
});

/*
 * Phase 17 (17-UI-SPEC §5.3, §7; D-37, D-72): an analyst who takes part responds on each risk they may respond on, with
 * the participant's response form, loaded on demand only on such a page. Its `loading` gives the area a Suspense boundary
 * of its own (16-15).
 */
const ResponseForm = dynamic(() => import('@/features/responses/response-form').then((module) => module.ResponseForm), {
  loading: () => <div aria-label="Loading your response" className="grid gap-3" role="status"><Skeleton className="h-6 w-32" /><Skeleton className="h-9 w-full" /></div>,
});

/*
 * Phase 17.1 (17.1-15; 17.1-UI-SPEC §5.4; D-31; decision 11; ruling 30): an analyst named on a risk decides it here, with
 * the participant's decision area, loaded on demand only on such a page. The area is named by its full path (I5).
 */
const DecisionArea = dynamic(() => import('@/features/acceptance/decision-form').then((module) => module.DecisionArea), {
  loading: () => <Skeleton className="h-24 w-full" />,
});

/*
 * Phase 17 (17-UI-SPEC §10.1; D-72): `Reassess residual risk` (its control, popover or sheet, and form) loads on demand
 * on a Risk card the AI may be asked about, so the first load carries only this skeleton. Its `loading` gives it a
 * Suspense boundary of its own, as RiskRewriteSection's does (16-15).
 */
const ResidualReassessmentForm = dynamic(() => import('@/features/risk-curation/residual-reassessment-form').then((module) => module.ResidualReassessmentForm), {
  loading: () => <Skeleton aria-label="Loading Reassess residual risk" className="h-8 w-48" role="status" />,
});

/*
 * 17.2-UI-SPEC pilot amendment 11 (17.2-PLAN-CHECK ruling 44; the verifier's V-01): the analyst answers the point, so the
 * read-only risk (an acceptance round open, or released) shows the served targets the shared read-only Risk omits, as the
 * participant card does (amendment 10). A row's gate opens when the served vocabulary names its target, or a served point
 * targets it: for an assigned analyst who takes no part, served no vocabulary (ruling 31), only a point opens it. Its label
 * is the vocabulary's, else the editor's own (EDITOR_CONTEST_FIELDS; ruling 43, confirming W2 decision 1).
 */
function readOnlyRowLabel(vocabulary: ContestLabelSource['riskFields'] | null, facts: ContestCountFacts | null, riskId: string, field: string): string | null {
  const served = vocabulary?.find((candidate) => candidate.key === field)?.label ?? null;
  if (served !== null) return served;
  if (!contestTargetCounts(facts, contestTargetKeyOf({ kind: 'risk-field', riskId, field }))) return null;
  return EDITOR_CONTEST_FIELDS.riskFields.find((candidate) => candidate.key === field)?.label ?? null;
}

/* Amendment 11: the risk's narrative targets, after the risk statement, in the Risk form's order. */
const READ_ONLY_NARRATIVE = ['issueStatement', 'riskCause', 'potentialImpact'] as const;

/* The shared read-only Risk's empty form (10 §15.2). */
function recordedText(value: string | null | undefined): string {
  return value?.trim() || 'Not recorded';
}

/* 17.1-UI-SPEC §6.4: the executive approver by name, or `Not needed` where the risk's rating needs none (amendment 10's rule). */
function executiveApproverText(facts: { readonly executiveApprover?: { readonly displayName: string } | null; readonly authority?: { readonly executiveApproverRequired: boolean } | null } | undefined): string {
  return facts?.executiveApprover?.displayName ?? (facts?.authority?.executiveApproverRequired ? 'Not recorded' : 'Not needed');
}

/* Amendment 11: a long text row in the participant card's form (amendment 10): its line breaks kept, wrapping at any point. */
function ReadOnlyLongRow({ label, marker, value }: { label: string; marker: ReactNode; value: string }) {
  return (
    <div className="grid min-w-0 gap-1">
      {/* 17.2-UI-SPEC §2: the marker after the label, and under it on a phone. */}
      <dt className={marker !== null ? 'micro-label flex flex-wrap items-center gap-x-2 text-muted-foreground max-md:flex-col max-md:items-start' : 'micro-label text-muted-foreground'}>{label}{marker}</dt>
      <dd className="whitespace-pre-wrap text-sm text-foreground [overflow-wrap:anywhere]">{value}</dd>
    </div>
  );
}

const time = (run: RiskAiRunFacts) => Date.parse(run.completedAt ?? run.startedAt ?? '') || 0;

/** §4.2: a Risk's latest completed rewrite, whose changes its `AI rewrite` section lists. */
function latestRewriteRun(proposals: RiskAiProposals, riskId: string): RiskAiRunFacts | null {
  return proposals.runs
    .filter((run) => run.operation === 'risk-rewrite' && run.riskId === riskId)
    .reduce<RiskAiRunFacts | null>((latest, run) => (latest === null || time(run) > time(latest) ? run : latest), null);
}

const jobProgress = (job: RiskProposalJob) => job.attempt * 10 + (job.status === 'queued' ? 0 : job.status === 'running' ? 1 : 2);

/**
 * FE4-05: a Risk's rewrite job, the served one or the one this page view last saw, whichever is newer: for the same job
 * the later attempt or state, else the one queued later. The server's read wins once it knows more.
 */
function latestRewriteJob(served: RiskProposalJob | null, seen: RiskProposalJob | null): RiskProposalJob | null {
  if (!served || !seen) return served ?? seen;
  if (served.jobId === seen.jobId) return jobProgress(served) > jobProgress(seen) ? served : seen;
  return Date.parse(served.queuedAt) > Date.parse(seen.queuedAt) ? served : seen;
}

/** §4.6: the figure link beside the Risk number. */
function changesToReview(count: number): string {
  return `${count.toLocaleString('en-AU')} AI ${count === 1 ? 'change' : 'changes'} to review`;
}

/*
 * 12-UI-SPEC §3.3 (WR-305, walk D5): a Risk with proposed fields shows the `AI proposed` badge, its name extended by
 * visually hidden text after the label to `AI proposed: {n} {field|fields} to review`. An `aria-label` on the generic
 * span that wrapped it was ignored by assistive technology (ARIA 1.2 prohibits naming the generic role).
 */
function RiskProposalsBadge({ provenance }: { provenance: EditableRisk['aiProvenance'] }) {
  const count = provenance?.fields.filter((fact) => fact.state === 'proposed').length ?? 0;
  if (count === 0) return null;
  return (
    <span className="inline-flex items-center">
      <StatusBadge family="aiReview" value="proposed" />
      <span className="sr-only">: {fieldsToReviewLabel(count)}</span>
    </span>
  );
}

type ResponseItemsProps = ComponentProps<typeof import('@/features/responses/response-items').ResponseItems>;
type DecisionAreaProps = ComponentProps<typeof import('@/features/acceptance/decision-form').DecisionArea>;
type ReleasedDecision = ComponentProps<typeof ReleasedRiskDetails>['decision'];
type ReviewedNames = Parameters<NonNullable<RiskEditorProps['onReviewed']>>;
type SuggestionReviewed = Parameters<NonNullable<ComponentProps<typeof AiControlSuggestions>['onReviewed']>>;

/** The assessment-wide facts every card on the page reads (F-B19). */
export type RiskCardRecord = {
  readonly assessmentId: string;
  readonly requestId: string;
  readonly ownerKey: string | null;
  readonly actor: RiskPerson | null;
  /** The analyst may change the assessment's risks here (no round open, nothing named, mutable). */
  readonly editable: boolean;
  readonly mutable: boolean;
  /** The assessment is approved or closed (17.1-UI-SPEC §2.6). */
  readonly released: boolean;
  readonly betweenRounds: boolean;
  readonly acceptanceRoundOpen: boolean;
  readonly acceptanceRound: { readonly number: number } | null;
  /** The analyst takes part in the round and may respond (17-UI-SPEC §5.3). */
  readonly participant: boolean;
  readonly decideAllowed: boolean;
  readonly decideResponses: boolean;
  readonly rewriteAllowed: boolean;
  readonly viewerRaisedRequest: boolean;
  readonly proposalsView: RiskAiProposals | null;
  readonly contestFacts: ContestCountFacts | null;
  /** The served raise is offered to this viewer (17.2-12). */
  readonly contestRaise: boolean;
  readonly contestTargetVocabulary: ContestLabelSource['riskFields'] | null;
  readonly contestFieldMarker: (key: string) => ReactNode;
  /** WR-06: asked before the risk's roll-up marker opens the Overview's panel, so unsaved form input is never dropped silently. */
  readonly contestGuard?: (go: () => void) => void;
  readonly options: RiskEditorProps['options'];
  readonly searchOwners: RiskEditorProps['searchOwners'];
  readonly ownerNames: Readonly<Record<string, string>>;
  readonly ownerSuggestions: NonNullable<RiskEditorProps['approver']>['suggested'];
  readonly approverNotEligibleFor: NonNullable<RiskEditorProps['approver']>['notEligibleFor'];
  /** 22-26 (ruling 11; WD-11): the analyst detail's executiveApproverRatings, the ratings the appetite gives an approver. */
  readonly executiveApproverRatings: AnalystAssessmentDetail['executiveApproverRatings'];
  /** The published scale the Risk form's matrix picker reads (18-15; D-20), or null. */
  readonly riskScale: ServedScale | null;
};

/** One risk's facts (F-B19). */
export type RiskCardRiskFacts = {
  readonly risk: CuratedRisk;
  readonly implementations: readonly ControlImplementation[];
  /** §9.3: where a control added from a response came from, by implementation id. */
  readonly controlSources: Readonly<Record<string, string>>;
  readonly controlOptions: ControlImplementationEditorOptions;
  /** When the risk or a control was just added, by id (UI-SPEC §13.4). */
  readonly addedAt: Readonly<Record<string, string>>;
  readonly reviewMarker: RiskReviewMarker | null;
  /** The risk's acceptance facts in the analyst detail (17.1). */
  readonly acceptance: AnalystAssessmentDetail['risks'][number] | undefined;
  /** This analyst's decider facts on the risk, or null (§5.4). */
  readonly decider: DecisionAreaProps['risk'] | null;
  /** The released decision group, or undefined before release (D-51, D-64). */
  readonly releasedDecision: ReleasedDecision;
  readonly readOnlyRisk: AssessmentRiskListItem;
  readonly responseEntries: ResponseItemsProps['entries'] | undefined;
  /** The served and the last seen rewrite and residual jobs, each null once gone (FE4-05). */
  readonly jobs: { readonly rewrite: { readonly served: RiskProposalJob | null; readonly seen: RiskProposalJob | null }; readonly residual: { readonly served: RiskProposalJob | null; readonly seen: RiskProposalJob | null } };
  readonly openChanges: number;
  readonly openResidual: number;
  /** The withdrawal is in flight. */
  readonly pending: boolean;
  /** The risk's form holds unsaved input. */
  readonly unsaved: boolean;
  /** The withdraw or reinstate form, as the page renders it, or null. */
  readonly curationForm: ReactNode;
  readonly withdrawOpen: boolean;
  readonly reinstateOpen: boolean;
  readonly rewriteOpen: boolean;
  readonly startedRewrite: string | null;
  readonly startedResidual: string | null;
  readonly addingControl: boolean;
  readonly hidden: boolean;
  /** The risk table's unsaved changes to the risk, which hold the form read-only (18-15; D-16), or null. */
  readonly heldBy?: RiskEditorHold | null;
};

/** What the page does in answer to the card (F-B19). */
export type RiskCardCallbacks = {
  readonly history: (opener: HTMLElement | null) => void;
  readonly withdraw: (opener: HTMLElement | null) => void;
  readonly reinstate: (opener: HTMLElement | null) => void;
  readonly contest: (preset: ContestPreset) => void;
  readonly rewriteOpenChange: (open: boolean) => void;
  readonly rewriteStarted: (job: RiskProposalJob) => void;
  readonly residualStarted: (job: RiskProposalJob) => void;
  readonly jobChange: (kind: 'rewrite' | 'residual', job: RiskProposalJob) => void;
  readonly jobFocused: (kind: 'rewrite' | 'residual') => void;
  readonly jobGone: (job: RiskProposalJob) => void;
  readonly decision: () => Promise<void>;
  readonly reviewed: (...args: ReviewedNames) => void;
  readonly riskWithdrawn: () => void;
  readonly unsavedChange: (unsaved: boolean) => void;
  readonly relationChosen: (item: RelationPickerItem) => void;
  readonly updated: NonNullable<RiskEditorProps['onUpdated']>;
  readonly implementationUpdated: (saved: ControlImplementation) => void;
  readonly implementationRemoved: (implementationId: string) => void;
  readonly implementationCreated: (created: ControlImplementation) => void;
  readonly addControl: () => void;
  readonly controlsChanged: () => Promise<void>;
  readonly suggestionReviewed: (...args: SuggestionReviewed) => void;
  readonly responsesChanged: () => void;
  readonly refresh: () => Promise<void>;
  readonly addControlButton: (element: HTMLButtonElement | null) => void;
};

export type RiskCardProps = { readonly record: RiskCardRecord; readonly riskFacts: RiskCardRiskFacts; readonly on: RiskCardCallbacks };

/* §8.1: a Risk's `Responses`, once a response on it is submitted. */
function responsesFor(record: RiskCardRecord, facts: RiskCardRiskFacts, on: RiskCardCallbacks, decide: boolean, headingLevel: 3 | 4 = 3): ReactNode {
  const { risk } = facts;
  const entries = facts.responseEntries;
  if (!entries || entries.length === 0) return null;
  return (
    <ResponseItems
      assessmentId={record.assessmentId}
      controlOptions={facts.controlOptions}
      controlsOnRisk={facts.implementations.flatMap((implementation) => (implementation.control
        ? [{ controlId: implementation.control, label: implementation.controlSummary ? controlLabel(implementation.controlSummary) : 'Control not found' }]
        : []))}
      currentOwner={risk.riskOwner && record.ownerNames[risk.riskOwner] ? { documentId: risk.riskOwner, displayName: record.ownerNames[risk.riskOwner]! } : null}
      decide={decide}
      entries={entries}
      headingLevel={headingLevel}
      onChanged={on.responsesChanged}
      ownerKey={record.ownerKey}
      requestId={record.requestId}
      riskId={risk.documentId}
      riskNumber={risk.riskNumber}
      viewer={record.actor}
    />
  );
}

/* §5.2 (D-23, D-31; X-45): the risk's read-only Decision group, with who it waits on. */
function decisionGroupFor(record: RiskCardRecord, facts: RiskCardRiskFacts): ReactNode {
  const acceptance = facts.acceptance;
  if (!acceptance) return null;
  const riskOwner = facts.risk.riskOwner;
  const owner = riskOwner ? record.ownerNames[riskOwner] ?? null : null;
  return (
    <RiskDecisionGroup
      acceptanceState={acceptance.acceptanceState ?? null}
      block={{ authority: acceptance.authority ?? null, decisions: acceptance.decisions ?? [] }}
      waitsOn={waitsOnName(acceptance.acceptanceState ?? null, { owner, executiveApprover: acceptance.executiveApprover ?? null })}
    />
  );
}

/** The editor's per-risk card, every surface in its order and wording (F-B19). */
export function RiskCard({ record, riskFacts, on }: RiskCardProps) {
  const { assessmentId, editable, ownerKey, proposalsView, requestId, viewerRaisedRequest } = record;
  const { risk, implementations } = riskFacts;
  const riskId = risk.documentId;
  const openChanges = viewerRaisedRequest || !editable ? 0 : riskFacts.openChanges;
  const latestJob = latestRewriteJob(riskFacts.jobs.rewrite.served, riskFacts.jobs.rewrite.seen);
  const rewriteJob = latestJob?.status === 'completed' ? null : latestJob;
  /* A rewrite that finished this page view keeps its section, so a no-change outcome stays said after the page's next read. */
  const showsRewrite = editable && proposalsView !== null && (latestJob !== null || openChanges > riskFacts.openResidual);
  /* §4.1 (FE4-04): never offered while this Risk's rewrite is queued or running. */
  const rewriting = rewriteJob?.status === 'queued' || rewriteJob?.status === 'running';
  /* 17-UI-SPEC §10.1, §10.2 (D-46, D-49): this Risk's residual reassessment, its job, and whether it is eligible. */
  const openResidual = viewerRaisedRequest || !editable ? 0 : riskFacts.openResidual;
  const latestResidual = latestRewriteJob(riskFacts.jobs.residual.served, riskFacts.jobs.residual.seen);
  const residualJob = latestResidual?.status === 'completed' ? null : latestResidual;
  const reassessing = residualJob?.status === 'queued' || residualJob?.status === 'running';
  const showsResidual = editable && proposalsView !== null && (latestResidual !== null || openResidual > 0);
  const eligible = residualEligible(risk, implementations.length);
  const reassessOffered = record.rewriteAllowed && !viewerRaisedRequest && !reassessing;
  const reassessForm = (asControl: boolean) => (
    <ResidualReassessmentForm
      assessmentId={assessmentId}
      eligible={asControl}
      onStarted={on.residualStarted}
      ownerKey={ownerKey}
      riskId={riskId}
      riskNumber={risk.riskNumber}
      scope="risk"
    />
  );
  const sectionRisk = {
    id: riskId,
    riskNumber: risk.riskNumber,
    values: {
      residualRating: risk.residualRating,
      residualLikelihood: risk.residualLikelihood,
      highestResidualConsequence: risk.highestResidualConsequence,
      treatmentPlan: risk.treatmentPlan,
      treatmentAction: risk.treatmentAction,
      aiAcceptConfirmed: aiAcceptConfirmed(risk.aiProvenance),
    },
    controlImplementations: implementations,
  };
  const actions = editable ? (
    <RiskCardActions
      onHistory={on.history}
      onWithdraw={on.withdraw}
      reassess={reassessOffered && eligible ? reassessForm(true) : null}
      requestingAnalyst={viewerRaisedRequest}
      rewrite={record.rewriteAllowed && !rewriting ? {
        trigger: (
          <RewriteForm
            assessmentId={assessmentId}
            onOpenChange={on.rewriteOpenChange}
            onStarted={on.rewriteStarted}
            open={riskFacts.rewriteOpen}
            openChanges={openChanges}
            ownerKey={ownerKey}
            riskId={riskId}
            riskNumber={risk.riskNumber}
          />
        ),
        open: () => on.rewriteOpenChange(true),
      } : null}
      riskId={riskId}
      riskNumber={risk.riskNumber}
      withdrawOpen={riskFacts.withdrawOpen}
    />
  ) : (
    /* The sheet's one history dialog (18-17), whose `Show in AI proposals` opens the Overview's AI proposals (WR-15; FE3-07). */
    <Button aria-haspopup="dialog" aria-label={`History of ${risk.riskNumber}`} className="max-md:min-h-11" data-print="hidden" onClick={(event) => on.history(event.currentTarget)} size="sm" type="button" variant="ghost">
      <History aria-hidden="true" />History
    </Button>
  );
  /* Amendment 11 (V-01): while read-only, the statement's marker and the rows for served targets, each while its gate is open. */
  const riskFieldMarker = (field: string): ReactNode => record.contestFieldMarker(contestTargetKeyOf({ kind: 'risk-field', riskId, field }));
  const statementMarker = editable ? null : riskFieldMarker('riskStatement');
  const rowLabel = (field: string): string | null => (editable ? null : readOnlyRowLabel(record.contestTargetVocabulary, record.contestFacts, riskId, field));
  const narrative = READ_ONLY_NARRATIVE.flatMap((field) => {
    const label = rowLabel(field);
    return label ? [{ field, label, value: recordedText(risk[field]) }] : [];
  });
  /*
   * 18-UI-SPEC pilot amendment 15 (the re-check's ruling 10): whenever the risk is read-only, an acceptance round open
   * included, the Ownership group shows these two targets under amendment 11's gate and labels: the analyst answers
   * points on them during the round, so reads them where the participant contests them.
   */
  const ownershipRows: ServedTargetRow[] = [];
  const approverLabel = rowLabel('executiveApprover');
  if (approverLabel) ownershipRows.push({ field: 'executiveApprover', label: approverLabel, value: executiveApproverText(riskFacts.acceptance) });
  /* The analyst risk serves its treatment resolve date, which release writes from the current decision. */
  const resolveBy = rowLabel('treatmentResolveDate');
  if (resolveBy) ownershipRows.push({ field: 'treatmentResolveDate', label: resolveBy, value: formatCalendarDate(risk.treatmentResolveDate) });
  const approver = {
    required: riskFacts.acceptance?.authority?.executiveApproverRequired === true,
    current: riskFacts.acceptance?.executiveApprover ?? null,
    neededAt: record.executiveApproverRatings,
    notEligibleFor: record.approverNotEligibleFor,
    suggested: record.ownerSuggestions,
  };

  return (
    <Card
      className="min-w-0 transition-opacity duration-(--duration-base) ease-standard data-[pending=true]:opacity-60 data-[pending=true]:transition-none"
      data-pending={riskFacts.pending}
      data-risk-card=""
      hidden={riskFacts.hidden}
      id={riskCardId(riskId)}
      tabIndex={-1}
    >
      <CardHeader>
        <div className="flex flex-wrap items-center gap-3">
          <CardTitle className="min-w-0 break-words">{risk.riskNumber}</CardTitle>
          {/* 17.2-UI-SPEC §2: the participants' roll-up marker after any X-47 marker, 8px apart. */}
          <span className="inline-flex flex-wrap items-center gap-2">
            {riskFacts.reviewMarker ? <RiskReviewMarkerBadge reviewMarker={riskFacts.reviewMarker} /> : null}
            <ContestMarker counts={contestRiskCounts(record.contestFacts, riskId)} guard={record.contestGuard} panelPath={`/app/review/assessments/${encodeURIComponent(assessmentId)}`} targetKey={null} targetLabel={risk.riskNumber} targetRisk={riskId} />
          </span>
          {risk.residualRating ? <RiskRatingBadge rating={risk.residualRating} /> : null}
          {record.contestRaise ? (
            <Button aria-label={`Contest ${risk.riskNumber}`} className="max-md:min-h-11" data-print="hidden" onClick={() => on.contest({ where: { riskId }, what: { kind: 'risk' } })} size="sm" type="button" variant="ghost">
              <MessageSquareWarning aria-hidden="true" />Contest
            </Button>
          ) : null}
          {editable ? <RiskProposalsBadge provenance={risk.aiProvenance} /> : null}
          {openChanges > 0 ? <a className="record-link text-xs font-medium tabular-nums" href={riskCardHref(riskId, openChanges > openResidual ? '-rewrite' : '-residual')}>{changesToReview(openChanges)}</a> : null}
          <div className="ml-auto flex items-center">{actions}</div>
        </div>
        {record.betweenRounds ? <RiskDecisionOutlook assessmentId={assessmentId} outlook={riskFacts.acceptance?.decisionOutlook ?? null} riskId={riskId} /> : null}
        {/* Amendment 11 (§2): the read-only risk statement's marker after it. */}
        {statementMarker
          ? <div className="flex flex-wrap items-baseline gap-x-2"><CardDescription>{risk.riskStatement || 'Risk statement not provided'}</CardDescription>{statementMarker}</div>
          : <CardDescription>{risk.riskStatement || 'Risk statement not provided'}</CardDescription>}
      </CardHeader>
      <CardContent className="grid min-w-0 gap-6">
        {editable ? riskFacts.curationForm : null}
        {showsRewrite ? (
          <RiskRewriteSection
            assessmentId={assessmentId}
            decide={record.decideAllowed}
            focusJob={riskFacts.startedRewrite}
            formHasUnsavedChanges={riskFacts.unsaved}
            items={proposalsView.items}
            job={rewriteJob}
            onJobChange={(job) => on.jobChange('rewrite', job)}
            onJobFocused={() => on.jobFocused('rewrite')}
            onJobGone={on.jobGone}
            ownerKey={ownerKey}
            requestId={requestId}
            risk={sectionRisk}
            run={latestRewriteRun(proposalsView, riskId)}
            viewer={record.actor}
          />
        ) : null}
        {/* 17-UI-SPEC §10.1: an ineligible Risk reads one line in place of `Reassess residual risk`. */}
        {reassessOffered && !eligible ? reassessForm(false) : null}
        {showsResidual ? (
          <RiskRewriteSection
            assessmentId={assessmentId}
            decide={record.decideAllowed}
            focusJob={riskFacts.startedResidual}
            formHasUnsavedChanges={riskFacts.unsaved}
            items={proposalsView.items}
            job={residualJob}
            kind="residual"
            onJobChange={(job) => on.jobChange('residual', job)}
            onJobFocused={() => on.jobFocused('residual')}
            onJobGone={on.jobGone}
            ownerKey={ownerKey}
            requestId={requestId}
            risk={sectionRisk}
            run={latestResidualRun(proposalsView.runs, proposalsView.items, riskId)}
            viewer={record.actor}
          />
        ) : null}
        {editable ? (
          <>
            <RiskEditor addedAt={riskFacts.addedAt[riskId]} approver={approver} assessmentId={assessmentId} contestMarker={(field) => record.contestFieldMarker(contestTargetKeyOf({ kind: 'risk-field', riskId, field }))} heldBy={riskFacts.heldBy ?? null} mode="edit" onDecision={on.decision} onReviewed={on.reviewed} onConflict={() => { void on.refresh(); }} onRiskWithdrawn={on.riskWithdrawn} onUnsavedChange={on.unsavedChange} requestId={requestId} onRelationChosen={on.relationChosen} onUpdated={on.updated} options={record.options} risk={risk} riskScale={record.riskScale} searchOwners={record.searchOwners} />
            <section aria-label={`Mitigation controls for ${risk.riskNumber}`} className="grid gap-4">
              <h3 className="text-heading-sm">Mitigation controls</h3>
              {implementations.map((implementation) => (
                <div className="grid min-w-0 gap-1" key={implementation.documentId}>
                {/* §9.3: a control added from a response names where it came from. */}
                {riskFacts.controlSources[implementation.documentId] ? <p className="text-xs text-foreground-secondary">{riskFacts.controlSources[implementation.documentId]}</p> : null}
                <ControlImplementationEditor
                  addedAt={riskFacts.addedAt[implementation.documentId]}
                  assessmentId={assessmentId}
                  contestMarker={record.contestFieldMarker(contestTargetKeyOf({ kind: 'control-implementation', riskId, controlImplementationId: implementation.documentId }))}
                  implementation={implementation}
                  key={implementation.documentId}
                  mode="edit"
                  onUpdated={on.implementationUpdated}
                  onRiskWithdrawn={on.riskWithdrawn}
                  onRemoved={on.implementationRemoved}
                  options={riskFacts.controlOptions}
                  riskId={riskId}
                />
                </div>
              ))}
              {riskFacts.addingControl ? <ControlImplementationEditor assessmentId={assessmentId} focusControlOnOpen mode="create" onCreated={on.implementationCreated} onRiskWithdrawn={on.riskWithdrawn} options={riskFacts.controlOptions} riskId={riskId} /> : null}
              {risk.aiProvenance ? (
                <AiControlSuggestions
                  assessmentId={assessmentId}
                  onControlsChanged={on.controlsChanged}
                  onReviewed={on.suggestionReviewed}
                  onUpdated={on.refresh}
                  riskId={riskId}
                  riskNumber={risk.riskNumber}
                  suggestions={risk.aiProvenance.suggestions}
                />
              ) : null}
              {!riskFacts.addingControl ? (
                <Button
                  className="justify-self-start"
                  onClick={on.addControl}
                  ref={on.addControlButton}
                  type="button"
                  variant="outline"
                >
                  <PlusIcon aria-hidden="true" />Add mitigation control
                </Button>
              ) : null}
            </section>
          </>
        ) : (
          // The released Risk reads as it does for the Requestor (D-34, UI-SPEC §15.2): one shared component,
          // its groups at h3 beside this page's h3 headings, each control named by its served summary.
          <>
            {narrative.length > 0 ? <dl className="grid min-w-0 gap-4">{narrative.map((row) => <ReadOnlyLongRow key={row.field} label={row.label} marker={riskFieldMarker(row.field)} value={row.value} />)}</dl> : null}
            <ReleasedRiskDetails controlAction={(implementation) => record.contestFieldMarker(contestTargetKeyOf({ kind: 'control-implementation', riskId, controlImplementationId: implementation.documentId }))} decision={riskFacts.releasedDecision} fieldMarker={riskFieldMarker} groupHeadingLevel={3} implementations={implementations} ownershipRows={ownershipRows} risk={riskFacts.readOnlyRisk} />
            {/* 17.1-UI-SPEC §2.6 (D-44; UI-D17): after release the exemption shows read-only, as release recorded it. */}
            {record.released ? <RiskExemptionFacts exemptionReviewDate={risk.exemptionReviewDate ?? null} isExempted={risk.isExempted ?? null} /> : null}
          </>
        )}
        {record.acceptanceRoundOpen && record.mutable ? decisionGroupFor(record, riskFacts) : null}
        {/* §5.4: an analyst named on this risk decides it here; on any other risk no control renders (§7.4). */}
        {record.acceptanceRound && riskFacts.decider ? (
          <DecisionArea assessmentId={assessmentId} ownerKey={ownerKey} risk={riskFacts.decider} roundNumber={record.acceptanceRound.number} searchOwners={record.searchOwners} />
        ) : null}
        {responsesFor(record, riskFacts, on, record.decideResponses)}
        {/* §5.3 (D-37): an analyst who takes part responds here on a risk they may respond on. */}
        {record.participant ? <ResponseForm riskId={riskId} riskNumber={risk.riskNumber} /> : null}
      </CardContent>
    </Card>
  );
}

export type WithdrawnRiskCardProps = RiskCardProps & { readonly withdrawal: RiskWithdrawalFacts };

/* §6.4 (X-27): collapsed and read-only, `Reinstate risk` only while the assessment can change, History always. */
export function WithdrawnRiskCard({ record, riskFacts, on, withdrawal }: WithdrawnRiskCardProps) {
  const { risk } = riskFacts;
  const riskId = risk.documentId;
  return (
    <WithdrawnRiskCardFrame
      details={<><ReleasedRiskDetails groupHeadingLevel={4} implementations={riskFacts.implementations} risk={riskFacts.readOnlyRisk} />{responsesFor(record, riskFacts, on, false, 4)}</>}
      editable={record.editable}
      form={record.editable ? riskFacts.curationForm : null}
      headingMarker={riskFacts.reviewMarker ? <RiskReviewMarkerBadge reviewMarker={riskFacts.reviewMarker} /> : null}
      onHistory={on.history}
      onReinstate={on.reinstate}
      pending={riskFacts.pending}
      reinstateOpen={riskFacts.reinstateOpen}
      risk={{ documentId: riskId, riskNumber: risk.riskNumber, riskStatement: risk.riskStatement, residualRating: risk.residualRating, withdrawal }}
    />
  );
}
