'use client';

import { ChevronDown, ChevronUp, History, Scale, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import { Dialog as SheetPrimitive } from 'radix-ui';
import { toast } from 'sonner';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { RiskRatingBadge } from '@/components/csrm/risk-rating-badge';
import { landOn, useHashLanding } from '@/components/csrm/use-hash-landing';
import { ErrorState } from '@/components/states/states';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { toastHostRef } from '@/components/ui/sonner';
import { successToast } from '@/components/ui/success-toast';
import { toastAction } from '@/components/ui/toast-action';
import type { RelationPickerSearchInput, RelationPickerSearchResult } from '@/components/csrm/relation-picker';
import { approverNotEligible, viewerNamedPart } from '@/features/acceptance/acceptance-lines';
import { withFieldStates } from '@/features/ai-assistance/ai-assistance-domain';
import { applicableControlGroup, assessmentRiskListItemFromAnalystRisk, canMutateAssessment } from '@/features/assessments/assessment-domain';
import type { AnalystAssessmentDetail, AssessmentRiskListItem, ControlImplementation, RiskType } from '@/features/assessments/assessment-schema';
import { acceptanceBetweenRounds, EDITOR_CONTEST_FIELDS, RiskCard, WithdrawnRiskCard, type CuratedRisk, type RiskCardCallbacks, type RiskCardRecord, type RiskCardRiskFacts } from '@/features/assessments/risk-card';
import type { EditableRisk, RiskEditorProps } from '@/features/assessments/risk-editor';
import { ContestMarker } from '@/features/contest-points/contest-marker';
import { contestTargetCounts, contestTargetLabels } from '@/features/contest-points/contest-marker-text';
import type { ContestPreset, RaiseContestContext } from '@/features/contest-points/raise-contest-point';
import { addedControlSources, ASSIGNED_ANALYST_NOT_ELIGIBLE, partLabel, responseEntriesByRisk } from '@/features/responses/response-domain';
import { ResponseDraftScope } from '@/features/responses/use-response-autosave';
import { changedSectionLabels } from '@/features/review/review-domain';
import type { CurationAct, RiskPerson, RiskProposalJob } from '@/features/risk-curation/risk-curation-domain';
import { useSkeletonDelay } from '@/features/risk-curation/risk-history-frame';
import { RiskHistoryDialog } from '@/features/risk-curation/risk-history-trigger';
import { useRiskWithdrawal } from '@/features/risk-curation/use-risk-withdrawal';
import { WithdrawRiskForm } from '@/features/risk-curation/withdraw-risk-form';
import { cn } from '@/lib/utils';

import { discardToastText, type ChangeSet } from './risk-table-domain';
import { loadRiskSheetAction, type RiskSheetData } from './risk-table-actions';
import { ratingReading, type ServedScale } from './risk-scale-domain';

/*
 * The risk detail sheet (18-UI-SPEC §6; D-06, D-16, D-27; X-13; F-B19): the editor's per-risk card, opened from the risk
 * table, loaded on demand (the table's first load carries only its loader). From 768px a 640px side sheet bounded by the
 * viewport; below, full screen. Its title row names the risk with its statement and both ratings, then `Previous risk`
 * and `Next risk` in the table's current order (Alt+ArrowUp, Alt+ArrowDown), `History` and `Close`. Its body is
 * `RiskCard` with every per-risk surface unchanged, its facts from the page's analyst read and from one on-open read
 * narrowed to the risk (loadRiskSheetAction), and its callbacks bound to this sheet's own state for that one risk.
 * Everything here is presentation: Strapi authorises every read and every act.
 */

const RaiseContestPoint = dynamic(() => import('@/features/contest-points/raise-contest-point').then((module) => module.RaiseContestPoint), {
  loading: () => null,
});

type Search = (input: RelationPickerSearchInput) => Promise<RelationPickerSearchResult>;

/** What the Risks page reads once per request and hands every sheet it opens (F-W17; B-W8). */
export type RiskSheetContext = {
  readonly assessment: AnalystAssessmentDetail;
  readonly riskTypes: readonly RiskType[];
  /** 22-22 (X-77): the retired Risk Types the risks hold, kept selected in the Risk form as `{name} (retired)`. */
  readonly heldRiskTypes?: readonly { documentId: string; name: string }[];
  readonly riskListItems: readonly AssessmentRiskListItem[];
  readonly relationLabels: Readonly<Record<string, string>>;
  /** The originating request's selections, read for an editable assessment, which the pickers suggest first (D-30). */
  readonly requestSystems: readonly { documentId: string; name: string }[];
  readonly requestAssets: readonly { documentId: string; name: string }[];
  readonly ownerKey: string | null;
  /** The signed-in analyst as Strapi resolved them (the request read), or null. */
  readonly viewer: RiskPerson | null;
  readonly searchOwners: RiskEditorProps['searchOwners'];
  readonly searchControls?: Search;
  readonly searchSystems?: Search;
  readonly searchAssets?: Search;
  /** What the proposals read lets this viewer ask of the AI for the whole assessment (16 §2.4; 17 §10.1), for the toolbar. */
  readonly aiActions?: { readonly suggest: boolean; readonly reassess: boolean };
};

export type RiskDetailSheetProps = {
  readonly context: RiskSheetContext;
  readonly riskId: string;
  /** The table's rows in its current order, by documentId. */
  readonly order: readonly string[];
  readonly onNavigate: (riskId: string) => void;
  /** The sheet closed: the table removes `risk` from its address and focuses the row's Risk number cell. */
  readonly onClose: () => void;
  /** The table's unsaved change set, its Save changes, and how the sheet replaces it (§6; D-16). */
  readonly changes?: { readonly set: ChangeSet; readonly save: () => void; readonly replace: (set: ChangeSet) => void };
  /** Something on the risk was saved: the table shows a saved risk's values at once and reads its rows again. */
  readonly onChanged: (saved?: Readonly<Record<string, unknown>> & { readonly documentId: string }) => void;
};

const unavailableSearch: Search = async () => ({ ok: false, formError: 'The selection service is unavailable. Please try again later.' });
const curated = (risk: EditableRisk): CuratedRisk => (risk.withdrawal === undefined ? { ...risk, withdrawal: null } : risk as CuratedRisk);

/** §4.3: a stage's rating badge with its `Overridden` note, as the grid reads it. */
function StageRating({ scale, released, values }: { scale: ServedScale | null; released: boolean; values: { likelihood: unknown; consequence: unknown; rating: unknown; reason: unknown } }) {
  const reading = ratingReading(scale, { ...values, released });
  const rating = reading.value;
  if (rating !== 'Low' && rating !== 'Moderate' && rating !== 'High' && rating !== 'Critical') return null;
  return (
    <span className="inline-flex items-center gap-1">
      <RiskRatingBadge rating={rating} />
      {reading.kind === 'overridden' ? <Scale aria-label="Overridden" className="size-3 text-muted-foreground" role="img" /> : null}
    </span>
  );
}

/** The sheet's frame and its one risk's card. */
/** The change set without one risk's changes: its edits, rebased bases, marks and planned controls (§6). */
function withoutRiskChanges(set: ChangeSet, riskId: string): ChangeSet {
  const drop = <T,>(record: Readonly<Record<string, T>> | undefined) => (record ? Object.fromEntries(Object.entries(record).filter(([key]) => key !== riskId)) : record);
  return {
    ...set,
    edits: drop(set.edits) ?? {},
    ...(set.rebased ? { rebased: drop(set.rebased) } : {}),
    ...(set.conflicts ? { conflicts: drop(set.conflicts) } : {}),
    ...(set.errors ? { errors: drop(set.errors) } : {}),
    ...(set.controls ? { controls: set.controls.filter((control) => control.rowId !== riskId) } : {}),
  };
}

/* The sheet's one `Assessment not refreshed` warning (W-5): a fixed id replaces it in place, never stacked. */
const NOT_REFRESHED_TOAST = 'risk-sheet-not-refreshed';

export function RiskDetailSheet({ changes, context, riskId, order, onNavigate, onClose, onChanged }: RiskDetailSheetProps) {
  const { assessment, ownerKey, viewer } = context;
  const assessmentId = assessment.documentId;
  const servedRisk = assessment.risks.find((candidate) => candidate.documentId === riskId) ?? null;
  const title = useRef<HTMLHeadingElement>(null);
  const historyOpener = useRef<HTMLElement | null>(null);
  /* FE3-03 (18-17): the control that opened a sent form, which a form its refusal reopens returns focus to when kept. */
  const sentFrom = useRef<HTMLElement | null>(null);
  const addControlButton = useRef<HTMLButtonElement | null>(null);
  /* UI-SPEC §13.4: set when a control is added, so the Add mitigation control button takes focus as it mounts again. */
  const focusAddControl = useRef(false);

  const [open, setOpen] = useState(true);
  const [openedAt, setOpenedAt] = useState(() => Date.now());
  const [data, setData] = useState<RiskSheetData | null>(null);
  const [failed, setFailed] = useState(false);
  const [reads, setReads] = useState(0);
  const [shownRisk, setShownRisk] = useState(riskId);
  const [risk, setRisk] = useState<CuratedRisk | null>(servedRisk ? curated(servedRisk) : null);
  const [seenServed, setSeenServed] = useState(servedRisk);
  const [implementations, setImplementations] = useState<readonly ControlImplementation[]>([]);
  const [curationForm, setCurationForm] = useState<{ mode: CurationAct; opener: HTMLElement | null } | null>(null);
  const [rewriteOpen, setRewriteOpen] = useState(false);
  const [startedRewrite, setStartedRewrite] = useState<string | null>(null);
  const [startedResidual, setStartedResidual] = useState<string | null>(null);
  const [rewriteJob, setRewriteJob] = useState<RiskProposalJob | null>(null);
  const [residualJob, setResidualJob] = useState<RiskProposalJob | null>(null);
  const [goneJobs, setGoneJobs] = useState<ReadonlySet<string>>(new Set());
  const [addingControl, setAddingControl] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  const [addedAt, setAddedAt] = useState<Readonly<Record<string, string>>>({});
  const [contestRaising, setContestRaising] = useState<ContestPreset | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [landing, setLanding] = useState<string | null>(null);
  /*
   * §6 (10 §6.3; pilot amendment 12): closing with unsaved form input asks first, inside the sheet; so do Previous risk,
   * Next risk, Alt+Arrow (WR-05; R15: 18-15 decision 7 reversed) and a contest marker's move to the Overview (WR-06), each
   * with the same choice. `go` is the move `Discard changes` makes.
   */
  const [leaving, setLeaving] = useState<{ readonly go: () => void } | null>(null);
  const keepEditing = useRef<HTMLButtonElement>(null);
  /* `Keep editing` has initial focus. */
  useEffect(() => {
    if (leaving) keepEditing.current?.focus();
  }, [leaving]);
  const latestSet = useRef(changes?.set);
  latestSet.current = changes?.set;

  /* Another risk (Previous risk, Next risk) starts its own sheet state; a newer served risk replaces the shown one. */
  if (shownRisk !== riskId) {
    setShownRisk(riskId);
    setData(null);
    setFailed(false);
    setOpenedAt(Date.now());
    setCurationForm(null);
    setRewriteOpen(false);
    setAddingControl(false);
    setUnsaved(false);
    setLeaving(null);
    setRewriteJob(null);
    setResidualJob(null);
  }
  if (servedRisk !== seenServed) {
    setSeenServed(servedRisk);
    setRisk(servedRisk ? curated(servedRisk) : null);
  }

  /*
   * D-27: one risk's data on open, through the existing typed reads, each narrowed to the risk on the server. A page
   * refresh serves a new assessment read, and the risk is read again then (18-16): a part of the card that finishes work
   * on the server, such as a residual reassessment or a rewrite completing (17 §10.2), refreshes the page as on the
   * Overview, and its result is in this read. What the sheet shows stays until the new read lands.
   */
  const roundsOpened = assessment.responseRounds.latest !== null || assessment.responseRounds.current !== null;
  const takesPart = assessment.viewerParticipation.parts.length > 0 && roundsOpened;
  /*
   * W-5 (18-17; 12-UI-SPEC :423, WR-302, WR-303): a failed re-read keeps the card the last read showed, and with it any
   * unsaved form input, and says so in one `Assessment not refreshed` warning, replaced in place, whose Try again reads the
   * risk again. Only the on-open read, with nothing to keep, shows the error state.
   */
  const shownData = useRef(data);
  shownData.current = data;
  useEffect(() => {
    let live = true;
    void loadRiskSheetAction({ assessmentId, riskId, rounds: roundsOpened, ownResponse: takesPart }).catch(() => null).then((result) => {
      if (!live) return;
      if (result?.ok) {
        setData(result.data);
        setImplementations(result.data.implementations);
        setFailed(false);
        toast.dismiss(NOT_REFRESHED_TOAST);
      } else if (shownData.current) {
        toast.warning('Assessment not refreshed', {
          id: NOT_REFRESHED_TOAST,
          description: 'We couldn’t load this assessment’s latest review state and release readiness, so the page may be out of date. Try again.',
          duration: Infinity,
          action: { label: 'Try again', onClick: () => setReads((count) => count + 1) },
        });
      } else setFailed(true);
    });
    return () => { live = false; };
  }, [assessmentId, riskId, roundsOpened, takesPart, reads, assessment]);
  // The warning belongs to this sheet: it goes when the sheet does.
  useEffect(() => () => { toast.dismiss(NOT_REFRESHED_TOAST); }, []);
  const late = useSkeletonDelay(data === null && !failed, openedAt);

  /* A hash naming a part of the card (`#risk-{id}-rewrite`) lands inside the sheet once the card is there. */
  useHashLanding((id) => setLanding(id));
  useEffect(() => {
    if (!landing || data === null) return;
    const target = document.getElementById(landing);
    if (!target) return;
    setLanding(null);
    landOn(target);
  }, [landing, data]);

  const refresh = async () => {
    onChanged(undefined);
    setReads((count) => count + 1);
  };
  const withdrawal = useRiskWithdrawal({ assessmentId, risks: risk ? [risk] : [], viewer, draftOwnerKey: ownerKey, onChanged: refresh });

  const mutable = canMutateAssessment(assessment);
  const openRound = assessment.responseRounds.current;
  const namedPart = viewerNamedPart(assessment.viewerParticipation.parts);
  const acceptanceRound = assessment.acceptanceRound.current;
  const acceptanceRoundOpen = acceptanceRound !== null;
  const editable = mutable && openRound === null && namedPart === null && !acceptanceRoundOpen;
  const released = assessment.assessmentStatus === 'approved' || assessment.assessmentStatus === 'closed';
  const proposalsView = data && !data.viewerRaisedRequest ? data.proposals : null;
  const aiOpen = editable && proposalsView !== null && proposalsView.editable;
  const assignedAnalystId = assessment.releaseForResponse.assignedAnalyst?.documentId ?? null;
  const ownerNames = useMemo(() => Object.fromEntries([...assessment.ownerLabels, ...assessment.participants].map((person) => [person.documentId, person.displayName])), [assessment.ownerLabels, assessment.participants]);
  const ownerSuggestions = useMemo(() => ({
    label: 'On this request',
    people: assessment.participants
      .filter((person) => person.documentId !== assignedAnalystId)
      .map((person) => ({ documentId: person.documentId, displayName: person.displayName, part: partLabel(person.parts) })),
  }), [assessment.participants, assignedAnalystId]);
  const contestFacts = assessment.contestPoints ?? null;
  const contestFields = assessment.contestTargetVocabulary ?? EDITOR_CONTEST_FIELDS;
  const contestLabels = useMemo(() => contestTargetLabels({
    assessmentFields: contestFields.assessmentFields,
    riskFields: contestFields.riskFields,
    risks: risk ? [{
      documentId: risk.documentId,
      riskNumber: risk.riskNumber,
      controls: implementations.map((implementation) => ({ documentId: implementation.documentId, name: implementation.controlSummary?.name?.trim() || implementation.controlSummary?.controlNumber || 'Not recorded' })),
    }] : [],
  }), [contestFields, implementations, risk]);
  const acceptance = assessment.risks.find((entry) => entry.documentId === riskId);
  const contestRound = assessment.acceptanceRound.current ?? assessment.acceptanceRound.latest;
  const contestRaise = useMemo((): RaiseContestContext | null => {
    const vocabulary = assessment.contestTargetVocabulary;
    if (!assessment.viewerContestActs?.raise.allowed || !vocabulary || !contestRound || contestRound.closedAt !== null || !risk || risk.withdrawal) return null;
    return {
      assessmentId,
      assessmentNumber: assessment.assessmentNumber,
      roundNumber: contestRound.number,
      vocabulary,
      facts: contestFacts,
      assessmentValues: assessment as unknown as Readonly<Record<string, unknown>>,
      risks: [{
        documentId: risk.documentId,
        riskNumber: risk.riskNumber,
        riskStatement: risk.riskStatement ?? null,
        hasExecutiveApprover: Boolean(acceptance?.executiveApprover),
        values: risk as unknown as Readonly<Record<string, unknown>>,
        controls: implementations.map((implementation) => ({
          documentId: implementation.documentId,
          name: implementation.controlSummary?.name?.trim() || implementation.controlSummary?.controlNumber || 'Not recorded',
          values: implementation as unknown as Readonly<Record<string, unknown>>,
        })),
      }],
      draftOwnerKey: ownerKey,
      panelPath: `/app/review/assessments/${encodeURIComponent(assessmentId)}`,
      onApplied: (event) => { if (event.kind === 'raised' || event.kind === 'withdrawn') void refresh(); },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh is this render's; the context only changes with its facts.
  }, [acceptance, assessment, assessmentId, contestFacts, contestRound, implementations, ownerKey, risk]);
  /* WR-05, WR-06: a move away from the risk runs at once, or, while the form holds unsaved input, after `Discard changes`. */
  const leave = (go: () => void) => {
    if (unsaved) setLeaving({ go });
    else go();
  };
  const contestFieldMarker = (key: string): ReactNode => {
    const counts = contestTargetCounts(contestFacts, key);
    const label = contestLabels[key];
    return counts && label ? <ContestMarker counts={counts} guard={leave} panelPath={`/app/review/assessments/${encodeURIComponent(assessmentId)}`} targetKey={key} targetLabel={label} /> : null;
  };

  /* 17-UI-SPEC §5.3 (D-37): an analyst who takes part responds here once their own response is read. */
  const myResponse = data?.myResponse ?? null;
  const participant = Boolean(myResponse) && takesPart;
  const viewerId = useMemo(() => {
    const own = new Set(assessment.viewerParticipation.ownRiskIds);
    return assessment.risks.find((candidate) => own.has(candidate.documentId))?.riskOwner
      ?? (assessment.viewerParticipation.parts.includes('requestor') ? assessment.participants.find((person) => person.parts.includes('requestor'))?.documentId : undefined)
      ?? null;
  }, [assessment]);
  const responseEntries = useMemo(() => (data?.rounds ? responseEntriesByRisk(data.rounds) : null), [data]);
  const controlSources = useMemo(() => (data?.rounds ? addedControlSources(data.rounds) : {}), [data]);

  const options: RiskEditorProps['options'] = {
    riskTypes: context.riskTypes,
    ...(context.heldRiskTypes ? { heldRiskTypes: context.heldRiskTypes } : {}),
    users: assessment.ownerLabels,
    requestSystems: context.requestSystems,
    requestAssets: context.requestAssets,
    relationLabels: context.relationLabels,
    searchSystems: context.searchSystems ?? unavailableSearch,
    searchAssets: context.searchAssets ?? unavailableSearch,
    ownerSuggestions,
    ownerNotEligible: (person: { documentId: string }) => (person.documentId === assignedAnalystId ? ASSIGNED_ANALYST_NOT_ELIGIBLE : null),
  };
  const record: RiskCardRecord = {
    assessmentId,
    requestId: assessment.assessmentRequest.documentId,
    ownerKey,
    actor: viewer?.documentId ? viewer : null,
    editable,
    mutable,
    released,
    betweenRounds: acceptanceBetweenRounds(acceptanceRoundOpen, assessment.acceptanceRound.latest?.outcome),
    acceptanceRoundOpen,
    acceptanceRound,
    participant,
    decideAllowed: aiOpen && proposalsView.actions.decide.allowed,
    decideResponses: editable,
    rewriteAllowed: aiOpen && proposalsView.actions.rewrite.allowed,
    viewerRaisedRequest: data?.viewerRaisedRequest ?? false,
    proposalsView,
    contestFacts,
    contestRaise: contestRaise !== null,
    contestTargetVocabulary: assessment.contestTargetVocabulary?.riskFields ?? null,
    contestFieldMarker,
    contestGuard: leave,
    options,
    searchOwners: context.searchOwners,
    ownerNames,
    ownerSuggestions,
    riskScale: (assessment.riskScale ?? null) as ServedScale | null,
    executiveApproverRatings: assessment.executiveApproverRatings,
    approverNotEligibleFor: (riskOwnerIds) => (person) => approverNotEligible(person, {
      assignedAnalystId,
      reviewerId: assessment.review.reviewedBy?.documentId ?? null,
      peerApproverId: assessment.review.peerApproval.approver?.documentId ?? null,
      riskOwnerIds: new Set(riskOwnerIds.filter((id): id is string => id !== null)),
    }),
  };

  const known = (job: RiskProposalJob | null) => (job && !goneJobs.has(job.jobId) ? job : null);
  const shown = withdrawal.risks[0] ?? risk;
  const factsFor = (subject: CuratedRisk, mode: CurationAct): RiskCardRiskFacts => {
    const refused = withdrawal.refusal?.riskId === subject.documentId && withdrawal.refusal.mode === mode ? withdrawal.refusal : null;
    const formOpen = curationForm?.mode === mode;
    const close = () => { setCurationForm(null); withdrawal.clearRefusal(); };
    const namedPerson = (id: string | null | undefined) => (id && ownerNames[id] ? { documentId: id, displayName: ownerNames[id]! } : null);
    const decider = acceptanceRoundOpen && acceptance && !acceptance.withdrawal && (acceptance.viewerActs ?? []).length > 0 ? {
      documentId: acceptance.documentId,
      riskNumber: acceptance.riskNumber,
      residualRating: acceptance.residualRating ?? null,
      riskOwner: namedPerson(acceptance.riskOwner),
      executiveApprover: acceptance.executiveApprover ?? null,
      authority: acceptance.authority ?? null,
      recommendation: acceptance.treatmentAction ? { treatmentAction: acceptance.treatmentAction, advice: acceptance.treatmentPlan ?? null, suggestedTreatmentOwner: namedPerson(acceptance.treatmentOwner), suggestedResolveDate: acceptance.treatmentResolveDate ?? null } : null,
      acceptanceState: acceptance.acceptanceState ?? null,
      viewerActs: acceptance.viewerActs ?? [],
      decisions: acceptance.decisions ?? [],
    } as RiskCardRiskFacts['decider'] : null;
    return {
      risk: subject,
      implementations,
      controlSources,
      controlOptions: { suggestedControls: applicableControlGroup(context.riskTypes, subject.riskType), searchControls: context.searchControls ?? unavailableSearch, searchOwners: context.searchOwners },
      addedAt,
      reviewMarker: changedSectionLabels(assessment.review).risks[subject.riskNumber] ?? null,
      acceptance,
      decider,
      releasedDecision: assessment.released && acceptance ? { authority: acceptance.authority, decisions: acceptance.decisions } : assessment.released ? null : undefined,
      readOnlyRisk: context.riskListItems.find((item) => item.documentId === subject.documentId)
        ?? assessmentRiskListItemFromAnalystRisk(subject, { users: assessment.ownerLabels, systems: [...context.requestSystems], assets: [...context.requestAssets] }),
      responseEntries: responseEntries?.get(subject.documentId),
      jobs: {
        rewrite: { served: known(proposalsView?.jobs.find((job) => job.operation === 'risk-rewrite' && job.status !== 'completed') ?? null), seen: known(rewriteJob) },
        residual: { served: known(proposalsView?.jobs.find((job) => job.operation === 'residual-reassessment' && job.status !== 'completed') ?? null), seen: known(residualJob) },
      },
      openChanges: proposalsView?.openByRisk.find((entry) => entry.riskId === subject.documentId)?.count ?? 0,
      openResidual: (() => {
        const runIds = new Set((proposalsView?.runs ?? []).filter((run) => run.operation === 'residual-reassessment').map((run) => run.runId));
        return (proposalsView?.items ?? []).filter((item) => item.kind === 'change' && item.state === 'open' && runIds.has(item.runId)).length;
      })(),
      pending: withdrawal.pending.has(subject.documentId),
      unsaved,
      curationForm: refused || formOpen ? (
        <WithdrawRiskForm
          draftOwnerKey={ownerKey}
          error={refused?.message ?? null}
          hasUnsavedChanges={mode === 'withdraw' && unsaved}
          initialReason={refused?.reason}
          key={refused ? `refused-${refused.attempt}` : 'open'}
          mode={mode}
          onKeep={close}
          onSubmit={(reason) => {
            sentFrom.current = curationForm?.opener ?? null;
            close();
            if (mode === 'withdraw') withdrawal.withdraw(subject, reason);
            else withdrawal.reinstate(subject, reason);
          }}
          openChanges={data?.viewerRaisedRequest ? null : proposalsView?.openByRisk.find((entry) => entry.riskId === subject.documentId)?.count ?? 0}
          returnFocusTo={curationForm?.opener ?? sentFrom.current}
          riskId={subject.documentId}
          riskNumber={subject.riskNumber}
        />
      ) : null,
      withdrawOpen: curationForm?.mode === 'withdraw',
      reinstateOpen: curationForm?.mode === 'reinstate',
      rewriteOpen,
      startedRewrite,
      startedResidual,
      addingControl,
      hidden: false,
      heldBy,
    };
  };
  const on: RiskCardCallbacks = {
    history: (opener) => { historyOpener.current = opener; setHistoryOpen(true); },
    withdraw: (opener) => { withdrawal.clearRefusal(); setCurationForm({ mode: 'withdraw', opener }); },
    reinstate: (opener) => { withdrawal.clearRefusal(); setCurationForm({ mode: 'reinstate', opener }); },
    contest: setContestRaising,
    rewriteOpenChange: setRewriteOpen,
    rewriteStarted: (job) => { setRewriteJob(job); setStartedRewrite(job.jobId); },
    residualStarted: (job) => { setResidualJob(job); setStartedResidual(job.jobId); },
    jobChange: (kind, job) => (kind === 'rewrite' ? setRewriteJob(job) : setResidualJob(job)),
    jobFocused: (kind) => (kind === 'rewrite' ? setStartedRewrite(null) : setStartedResidual(null)),
    jobGone: (job) => setGoneJobs((current) => new Set([...current, job.jobId])),
    decision: refresh,
    /* WR-302 (18-17): a decision Strapi recorded shows on the card at once, as on the Overview; the risk is read again. */
    reviewed: (names, state) => {
      setRisk((current) => (current?.aiProvenance ? { ...current, aiProvenance: withFieldStates(current.aiProvenance, names, state) } : current));
      void refresh();
    },
    riskWithdrawn: () => { void refresh(); },
    unsavedChange: setUnsaved,
    relationChosen: () => {},
    updated: (saved, changedFields) => {
      setRisk((current) => (current ? { ...curated(saved), withdrawal: current.withdrawal, aiProvenance: current.aiProvenance ? withFieldStates(current.aiProvenance, changedFields, 'edited') : current.aiProvenance } : current));
      onChanged(saved as unknown as Readonly<Record<string, unknown>> & { documentId: string });
    },
    implementationUpdated: (saved) => setImplementations((current) => current.map((item) => (item.documentId === saved.documentId ? saved : item))),
    implementationRemoved: (implementationId) => { setImplementations((current) => current.filter((item) => item.documentId !== implementationId)); void refresh(); },
    implementationCreated: (created) => {
      setImplementations((current) => [...current, created]);
      setAddedAt((current) => ({ ...current, [created.documentId]: new Date().toISOString() }));
      setAddingControl(false);
      focusAddControl.current = true;
      void refresh();
    },
    addControl: () => setAddingControl(true),
    controlsChanged: refresh,
    /* 12 §6.2: the decided suggestion moves at once, as on the Overview, so focus lands on its row; the risk is read again. */
    suggestionReviewed: (key, state) => {
      setRisk((current) => (current?.aiProvenance
        ? { ...current, aiProvenance: { ...current.aiProvenance, suggestions: current.aiProvenance.suggestions.map((suggestion) => (suggestion.key === key ? { ...suggestion, state } : suggestion)) } }
        : current));
      void refresh();
    },
    responsesChanged: () => setReads((count) => count + 1),
    refresh,
    /*
     * The button returns in the render that closes the form, which can commit after the next frame, so focus moves when it
     * mounts rather than on a timer (a frame-timed focus found no button and focus fell to the dialog).
     */
    addControlButton: (element) => {
      addControlButton.current = element;
      if (element && focusAddControl.current) {
        focusAddControl.current = false;
        element.focus();
      }
    },
  };

  /*
   * WR-15 (R9; 16 §8, FE3-07): an AI-made history entry links to the proposal that made it in the Overview's AI proposals,
   * else to the section, as the card's history did there; never for the analyst who raised the request (16 §12.3).
   */
  const overviewPath = `/app/review/assessments/${encodeURIComponent(assessmentId)}`;
  const proposalHref = (event: { readonly aiRunId?: string | null; readonly proposalItem?: string | null }) => (event.aiRunId && event.proposalItem ? `${overviewPath}#ai-proposal-${event.aiRunId}-${event.proposalItem}` : `${overviewPath}#ai-proposals`);

  /* §6: Previous risk and Next risk move in the table's current order. */
  const at = order.indexOf(riskId);
  const previous = at > 0 ? order[at - 1] : undefined;
  const next = at >= 0 && at < order.length - 1 ? order[at + 1] : undefined;
  /*
   * Alt+ArrowUp and Alt+ArrowDown wherever focus is while the sheet is open (a save can leave it on the page's body), but
   * never from a field or a pick list, whose own Alt+ArrowDown opens its options.
   */
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') || event.defaultPrevented) return;
      if (event.target instanceof Element && event.target.closest('input, textarea, select, [role="combobox"], [role="listbox"], [role="radiogroup"]')) return;
      const target = event.key === 'ArrowUp' ? previous : next;
      event.preventDefault();
      if (target) leave(() => onNavigate(target));
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- leave is this render's; it changes only with `unsaved`.
  }, [previous, next, onNavigate, unsaved]);

  const close = (nextOpen: boolean) => {
    if (nextOpen) return;
    leave(() => {
      setOpen(false);
      onClose();
    });
  };
  /* §6 (D-16; UI-D14): the table's unsaved changes to this risk hold the form, with the table's Save changes and a discard of them. */
  const held = changes ? Object.keys(changes.set.edits[riskId] ?? {}).length + (changes.set.controls ?? []).filter((control) => control.rowId === riskId).length : 0;
  const heldBy = changes && held > 0 ? {
    count: held,
    save: changes.save,
    discard: () => {
      const before = changes.set;
      const after = withoutRiskChanges(before, riskId);
      changes.replace(after);
      successToast(discardToastText(held), { action: toastAction('Undo', () => { if (latestSet.current === after) changes.replace(before); }) });
    },
  } : null;
  const reading = (stage: 'inherent' | 'residual') => (shown ? {
    likelihood: stage === 'inherent' ? shown.inherentLikelihood : shown.residualLikelihood,
    consequence: stage === 'inherent' ? shown.highestInherentConsequence : shown.highestResidualConsequence,
    rating: stage === 'inherent' ? shown.inherentRating : shown.residualRating,
    reason: (shown as unknown as Readonly<Record<string, unknown>>)[stage === 'inherent' ? 'inherentRatingOverrideReason' : 'residualRatingOverrideReason'],
  } : { likelihood: null, consequence: null, rating: null, reason: null });
  const scale = (assessment.riskScale ?? null) as ServedScale | null;
  const pill = 'size-9 rounded-full max-md:size-11';

  let body: ReactNode;
  if (!shown) body = <ErrorState noun="the risks" retry={() => setReads((count) => count + 1)} />;
  else if (failed) body = <ErrorState noun="the risks" retry={() => { setFailed(false); setOpenedAt(Date.now()); setReads((count) => count + 1); }} />;
  else if (data === null) body = late ? <div aria-busy="true" className="grid gap-4"><Skeleton className="h-6 w-48" /><Skeleton className="h-32 w-full" /><Skeleton className="h-24 w-full" /></div> : null;
  else body = shown.withdrawal
    ? <WithdrawnRiskCard on={on} record={record} riskFacts={factsFor(shown, 'reinstate')} withdrawal={shown.withdrawal} />
    : <RiskCard on={on} record={record} riskFacts={factsFor(shown, 'withdraw')} />;

  return (
    <SheetPrimitive.Root onOpenChange={close} open={open}>
      <SheetPrimitive.Portal>
        <SheetPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <SheetPrimitive.Content
          aria-describedby={undefined}
          className={cn(
            'fixed inset-0 z-50 flex flex-col bg-surface shadow-overlay outline-none',
            'md:left-auto md:w-[min(640px,100vw)] md:border-l md:border-border',
            'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0',
            'motion-safe:md:data-[state=open]:slide-in-from-right motion-safe:md:data-[state=closed]:slide-out-to-right',
          )}
          data-risk-sheet=""
          onCloseAutoFocus={(event) => event.preventDefault()}
          /* FE3-03 (18-17): Escape in a withdraw or reinstate reason form keeps that form's record and stays in the sheet. */
          onEscapeKeyDown={(event) => { if (event.target instanceof Element && event.target.closest('form[id$="-withdraw-form"], form[id$="-reinstate-form"]')) event.preventDefault(); }}
          /* A press in the toasts, which render inside the sheet while it is open (X-14), never closes it. */
          onPointerDownOutside={(event) => { if (event.target instanceof Element && event.target.closest('[data-sonner-toaster]')) event.preventDefault(); }}
          onOpenAutoFocus={(event) => { event.preventDefault(); title.current?.focus(); }}
        >
          <div className="flex items-start justify-between gap-4 border-b border-border p-4 md:px-6">
            <div className="grid min-w-0 gap-1">
              <SheetPrimitive.Title asChild>
                <h2 className="text-heading-sm text-foreground tabular-nums outline-none [overflow-wrap:anywhere]" ref={title} tabIndex={-1}>{shown?.riskNumber ?? ''}</h2>
              </SheetPrimitive.Title>
              {shown?.riskStatement ? <p className="line-clamp-2 text-sm text-foreground-secondary">{shown.riskStatement}</p> : null}
              <div className="flex flex-wrap items-center gap-2">
                <StageRating released={assessment.released} scale={scale} values={reading('inherent')} />
                <StageRating released={assessment.released} scale={scale} values={reading('residual')} />
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button aria-keyshortcuts="Alt+ArrowUp" aria-label="Previous risk" className={pill} disabled={!previous} onClick={() => previous && leave(() => onNavigate(previous))} size="icon" type="button" variant="outline">
                <ChevronUp aria-hidden="true" />
              </Button>
              <Button aria-keyshortcuts="Alt+ArrowDown" aria-label="Next risk" className={pill} disabled={!next} onClick={() => next && leave(() => onNavigate(next))} size="icon" type="button" variant="outline">
                <ChevronDown aria-hidden="true" />
              </Button>
              {shown ? (
                <Button aria-haspopup="dialog" className="max-md:min-h-11" onClick={(event) => { historyOpener.current = event.currentTarget; setHistoryOpen(true); }} size="sm" type="button" variant="ghost">
                  <History aria-hidden="true" />History
                </Button>
              ) : null}
              <SheetPrimitive.Close asChild>
                <Button className="h-11 shrink-0 md:h-9" type="button" variant="outline">
                  <X aria-hidden="true" className="hidden md:block" />
                  <span className="md:sr-only">Close</span>
                </Button>
              </SheetPrimitive.Close>
            </div>
          </div>
          {leaving && shown ? (
            /* WR-14: the choice is inline and traps nothing, so it is not marked modal. */
            <div aria-labelledby="risk-sheet-leave-title" className="grid gap-3 border-b border-border bg-surface-muted p-4 md:px-6" role="alertdialog">
              <h3 className="text-heading-sm text-foreground" id="risk-sheet-leave-title">{`Leave ${shown.riskNumber} without saving?`}</h3>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => { setLeaving(null); title.current?.focus(); }} ref={keepEditing} size="sm" type="button" variant="outline">Keep editing</Button>
                <Button onClick={() => { const { go } = leaving; setLeaving(null); setUnsaved(false); go(); }} size="sm" type="button" variant="destructive">Discard changes</Button>
              </div>
            </div>
          ) : null}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 md:px-6" data-risk-sheet-body="">
            <ResponseDraftScope
              assessmentId={assessmentId}
              initial={participant ? myResponse : null}
              openRoundNumber={openRound?.number ?? null}
              otherParticipantNames={participant ? assessment.participants.filter((person) => person.documentId !== viewerId).map((person) => person.displayName) : []}
              ownRiskIds={assessment.viewerParticipation.ownRiskIds}
              searchOwners={context.searchOwners}
            >
              {body}
            </ResponseDraftScope>
          </div>
          {contestRaising && contestRaise ? <RaiseContestPoint {...contestRaise} onClose={() => setContestRaising(null)} preset={contestRaising} /> : null}
          {shown ? (
            <RiskHistoryDialog
              key={shown.documentId}
              onOpenChange={setHistoryOpen}
              open={historyOpen}
              ownerKey={ownerKey}
              proposalHref={data && !data.viewerRaisedRequest ? proposalHref : undefined}
              returnFocusTo={historyOpener}
              riskId={shown.documentId}
              riskNumber={shown.riskNumber}
            />
          ) : null}
          {/* X-14 (18-16): the toasts render here while the sheet is open, so their Undo can be pressed, reached and heard. */}
          <div ref={toastHostRef} />
        </SheetPrimitive.Content>
      </SheetPrimitive.Portal>
    </SheetPrimitive.Root>
  );
}
