'use client';

import { AlertCircleIcon, CheckCircle2Icon, InfoIcon, LockKeyholeIcon, MessageSquareWarning } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';

import { DetailSection } from '@/components/csrm/detail-section';
import { PageHeader } from '@/components/csrm/page-header';
import { RegisterRecordHeaderStatus } from '@/components/csrm/record-header-actions';
import { useHashLanding } from '@/components/csrm/use-hash-landing';
import { SaveStatus } from '@/components/csrm/save-status';
import { StatusBadge } from '@/components/csrm/status-badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import type { RequestRelationSummary } from '@/features/requests/request-domain';
import { refreshAnalystAssessmentAction, saveAssessmentAction } from './assessment-actions';
import {
  type AiFieldReview,
  type AnalystAssessmentDetail,
  type AssessmentDetail,
  type AssessmentRiskListItem,
  type AssessmentUpdateInput,
  type ReleasedAssessmentDetail,
  type RiskType,
} from './assessment-schema';
import type { RelationPickerSearchInput, RelationPickerSearchResult } from '@/components/csrm/relation-picker';
import { RiskReviewMarkerBadge, type EditableRisk } from './risk-editor';
import { EDITOR_CONTEST_FIELDS, type CuratedRisk } from './risk-card-facts';
import { LocalInstant } from '@/components/csrm/local-time';
import type { OwnerSearchInput, OwnerSearchResult } from './owner-combobox';
import { assessmentDetailsFormValues, assessmentSaveWrites, canMutateAssessment, changedAssessmentDetails, normalizeAssessmentDetails, riskWritableFields } from './assessment-domain';
import { readinessHref, RESPONSES_DECIDED_KEY } from './release-readiness-summary';
import { formatCalendarDate } from './released-risk-details';
import type { AiProvenanceHeaderProps } from '@/features/ai-assistance/ai-provenance-domain';
import { AiCitations } from '@/features/ai-assistance/ai-citations';
import { AiProvenanceHeader } from '@/features/ai-assistance/ai-provenance-header';
import { AiFieldMarker } from '@/features/ai-assistance/ai-field-marker';
import { AiReviewBar } from '@/features/ai-assistance/ai-review-bar';
import { fieldMarkerState, withFieldStates } from '@/features/ai-assistance/ai-assistance-domain';
import { useAiDecisions } from '@/features/ai-assistance/use-ai-decisions';
import { AssessmentLifecycleStepper } from './assessment-lifecycle-stepper';
import { AssessmentRequestLink } from './assessment-request-link';
import type { AnalystRefusal } from './assessment-detail';
import { useRecordSaveStatus } from './use-record-save-status';
import { AiProposalsSection } from '@/features/risk-curation/ai-proposals-section';
import { AiProposalsSectionLoader, ProposalsReadError } from '@/features/risk-curation/ai-proposals-section-loader';
import type { ProposalRiskRef } from '@/features/risk-curation/ai-proposals-section-client';
import {
  overallRatingHint,
  residualEligible,
  riskSheetHref,
  type ProposalsAssessmentState,
  type RiskAiProposals,
  type RiskPerson,
} from '@/features/risk-curation/risk-curation-domain';
import type { RiskWithdrawalFacts } from '@/features/risk-curation/use-risk-withdrawal';
import { fragmentRisk, risksForwardHref } from '@/features/risk-table/risk-table-arrival';
import { ParticipantsSection, useExecutiveApproverNaming, useRiskOwnerNomination } from '@/features/responses/participants-section';
import { readResponseRoundsAction } from '@/features/responses/response-actions';
import {
  aiRoundPauseLine,
  ASSIGNED_ANALYST_NOT_ELIGIBLE,
  nominationPausedLine,
  partLabel,
  type NominationMode,
  type NominationRisk,
  type MyResponse,
  type ResponseRound,
  type ResponseRoundsView,
} from '@/features/responses/response-domain';
import { RESPONSE_ROUND_HEADING_ID, RoundPanel, type ParticipantRoundLine } from '@/features/responses/round-panel';
import { ResponseDraftScope } from '@/features/responses/use-response-autosave';
import { changedSectionLabels, notEligibleBecause, viewerIsNamedPeer, type ViewerIdentity } from '@/features/review/review-domain';
import { acceptancePausedLines, approverNotEligible, namedPartLine, viewerNamedPart } from '@/features/acceptance/acceptance-lines';
import type { ApproverMode, ApproverRisk } from '@/features/acceptance/acceptance-domain';

import { ContestMarker } from '@/features/contest-points/contest-marker';
import { contestTargetCounts, contestTargetKeyOf, contestTargetLabels } from '@/features/contest-points/contest-marker-text';
import type { LocalContestPoint } from '@/features/contest-points/contest-points-panel';
import { retiredLabel, type RiskTypeChoice } from '@/features/lists/list-options';
import type { ContestPreset, RaiseContestContext, RaiseEvent } from '@/features/contest-points/raise-contest-point';

/* The route's loading skeleton renders on the server (17.2-PLAN-CHECK ruling 26); this module re-exports it. */
export { AssessmentEditorSkeleton } from './assessment-editor-skeleton';


/*
 * Phase 17 (17-UI-SPEC §3.1, §3.2; D-72): the release for response card and its confirmation load on demand, only while
 * the assessment is editable, unreleased and no round is open, so the editor's first load carries only this skeleton. Its
 * `loading` gives the card a Suspense boundary of its own, as RiskRewriteSection's does (16-15).
 */
const ReleaseForResponseCard = dynamic(() => import('@/features/responses/release-for-response-card').then((module) => module.ReleaseForResponseCard), {
  loading: () => <div aria-label="Loading release for response" className="grid gap-3 rounded-lg border border-border bg-surface p-4" role="status"><Skeleton className="h-6 w-48" /><Skeleton className="h-12 w-full" /></div>,
});

/*
 * Phase 17.1 (17.1-UI-SPEC §2.1; D-62, D-65; X-43): the Review and submit panel loads on demand, in place of release
 * readiness while the assessment is unreleased and no acceptance round is open, so the editor's first load carries only
 * this skeleton. Its `loading` gives the panel a Suspense boundary of its own, as RiskRewriteSection's does (16-15).
 */
const ReviewPanel = dynamic(() => import('@/features/review/review-panel').then((module) => module.ReviewPanel), {
  loading: () => <div aria-label="Loading review and submit" className="grid gap-3 rounded-lg border border-border bg-surface p-4" role="status"><Skeleton className="h-6 w-48" /><Skeleton className="h-12 w-full" /><Skeleton className="h-9 w-40" /></div>,
});

/*
 * Phase 17.1 (17.1-14; 17.1-UI-SPEC §5.1, §5.3; D-22, D-41, D-42, D-65; X-46): the acceptance round panel loads on demand,
 * in Review and submit's place while an acceptance round is open, so the editor's first load carries only this skeleton.
 * Its `loading` gives the panel a Suspense boundary of its own, as RiskRewriteSection's does (16-15).
 */
const AcceptanceRoundPanel = dynamic(() => import('@/features/acceptance/acceptance-round-panel').then((module) => module.AcceptanceRoundPanel), {
  loading: () => <div aria-label="Loading the acceptance round" className="grid gap-3 rounded-lg border border-border bg-surface p-4" role="status"><Skeleton className="h-6 w-56" /><Skeleton className="h-12 w-full" /><Skeleton className="h-9 w-40" /></div>,
});

/*
 * Phase 17.2 (17.2-11; 17.2-UI-SPEC §4; the editor budget rule): the Contest points section, from the first acceptance
 * round on, loads on demand with its own Suspense boundary, so the editor's first load gains only this call.
 */
/*
 * 17.2-12 (§3.1; F-W6; ruling 16): an analyst who takes part opens the raise form on demand from the Assessment details
 * heading's Contest (a Risk's own Contest is on its sheet in Risks since 18-17), from the served viewerContestActs alone,
 * with the served target vocabulary (17.2-13; 17.2-PLAN-CHECK ruling 31), which the analyst detail serves beside the acts
 * and never derives here.
 */
const RaiseContestPoint = dynamic(() => import('@/features/contest-points/raise-contest-point').then((module) => module.RaiseContestPoint), {
  loading: () => null,
});
const ContestPointsPanel = dynamic(() => import('@/features/contest-points/contest-points-panel').then((module) => module.ContestPointsPanel), {
  loading: () => <div aria-label="Loading contest points" className="grid gap-3 rounded-lg border border-border bg-surface p-4" role="status"><Skeleton className="h-6 w-40" /><Skeleton className="h-12 w-full" /></div>,
});

/* 17.1-UI-SPEC §2.2 (X-47): between rounds, which the risk card reads too (its zod-free facts module since 18-17). */
export { acceptanceBetweenRounds } from './risk-card-facts';

/*
 * Phase 17.1 (17.1-UI-SPEC §3; D-12, D-65): the named colleague's Peer approval section loads on demand, only on the page
 * of the colleague asked to approve, so every other analyst's first load carries none of it. Its `loading` gives the
 * section a Suspense boundary of its own (16-15).
 */
const PeerApprovalSection = dynamic(() => import('@/features/review/peer-approval').then((module) => module.PeerApprovalSection), {
  loading: () => <div aria-label="Loading peer approval" className="grid gap-3 rounded-lg border border-border bg-surface p-4" role="status"><Skeleton className="h-6 w-48" /><Skeleton className="h-12 w-full" /></div>,
});

/*
 * Phase 17.1 (17.1-14; 17.1-UI-SPEC §4; D-15 to D-17, D-65): the executive approver sheet loads on demand, when the
 * analyst opens it from Participants. Its `loading` is the sheet's frame with its list's skeleton (§13), a Suspense
 * boundary of its own, so the first open never suspends the editor (16-15).
 */
const ExecutiveApproverSheet = dynamic(() => import('@/features/acceptance/executive-approver-sheet').then((module) => module.ExecutiveApproverSheet), {
  loading: () => <div aria-label="Loading executive approvers" className="fixed inset-0 z-50 grid content-start gap-3 bg-surface p-4 shadow-overlay md:left-auto md:w-[min(640px,100vw)] md:border-l md:border-border" role="status"><Skeleton className="h-6 w-48" /><Skeleton className="h-24 w-full" /><Skeleton className="h-9 w-full" /></div>,
});

/*
 * Phase 17 (17-UI-SPEC §2.2; D-72): the nomination sheet loads on demand, when the analyst opens it from Participants. Its
 * `loading` gives the sheet's frame a Suspense boundary of its own, so the first open never suspends the editor (16-15).
 */
const NominationSheet = dynamic(() => import('@/features/responses/nomination-sheet').then((module) => module.NominationSheet), {
  loading: () => <div aria-label="Loading risk owners" className="fixed inset-0 z-50 grid content-start gap-3 bg-surface p-4 shadow-overlay md:left-auto md:w-[min(640px,100vw)] md:border-l md:border-border" role="status"><Skeleton className="h-6 w-40" /><Skeleton className="h-24 w-full" /><Skeleton className="h-9 w-full" /></div>,
});



/*
 * Phase 17.1 (17.1-15; 17.1-UI-SPEC §5.4; D-31; decision 11; ruling 30): an analyst named on a risk decides it here, with
 * the participant's decision area, record bar and round panel (id `your-decisions`), each loaded on demand only on such a
 * page, so the editor's first load carries none of them. The area is named by its full path (I5).
 */
const RecordBar = dynamic(() => import('@/features/acceptance/record-bar').then((module) => module.RecordBar), {
  loading: () => null,
});
const ParticipantAcceptanceRoundPanel = dynamic(() => import('@/features/acceptance/acceptance-round-panel').then((module) => module.ParticipantAcceptanceRoundPanel), {
  loading: () => null,
});

export type AssessmentEditorState = 'populated' | 'empty' | 'error' | 'permission';

export type AssessmentEditorProps = {
  /**
   * Phase 13 D-29 (13-UI-SPEC §10.2): the "AI inputs changed" block, rendered on the server by the page and handed to the
   * provenance header as its last block. A slot, so the editor's first load carries none of its code (D-34).
   */
  aiInputsChanged?: ReactNode;
  /**
   * 18-17 (18-UI-SPEC §1.2; D-06): the Risks section, rendered by the page with its figures and handed here as a slot in 16
   * §1’s item 5 position, so the editor imports none of the risk table’s modules.
   */
  risksSummary?: ReactNode;
  assessment?: AnalystAssessmentDetail;
  /**
   * 18-17: the record's layout shows the page header for an assessment it read, so a state after that read (`framed`)
   * shows no second one. The page places 19's released actions in that header itself (RegisterRecordHeaderActions).
   */
  framed?: boolean;
  /**
   * Phase 13 D-16, D-25 (13-UI-SPEC §11): who holds the request and its notes figure, rendered on the server by the page and
   * set under the originating request link. A slot, so the editor gains no client component (D-34).
   */
  requestContext?: ReactNode;
  /**
   * The AI provenance header's props (12-UI-SPEC §1), derived on the server. The header renders inside the editor's client
   * tree: as a separate client reference its sheet trigger duplicated shared chunks, about 17.8 KB on this route.
   */
  provenance?: AiProvenanceHeaderProps | null;
  /** Who a permission state is for: `role` when the route gate refused the viewer before any read (UI-SPEC §11.1). */
  refusal?: AnalystRefusal;
  risks?: readonly EditableRisk[];
  /*
   * 18-17 (D-06): the Overview renders no risk card, so it no longer reads the card's inputs below (the served risk list
   * items, the pickers' suggestions, labels and searches, and the list the address names); the record's Risks route
   * hands them to its sheet. The page still passes them until Task 3 forwards the old list addresses.
   */
  /** The assessment's served risk list items, read by the page when the assessment can no longer change (D-34). */
  riskListItems?: readonly AssessmentRiskListItem[];
  riskTypes?: readonly RiskType[];
  /**
   * 22 verification gap 8 (22-22; D-18; X-77): the retired Risk Types the risks hold, as the route reads them, so the
   * Overview's `Compare with …` reads a held retired type as `{name} (retired)`, never as unset.
   */
  heldRiskTypes?: readonly RiskTypeChoice[];
  state?: AssessmentEditorState;
  /** The originating request's selected systems and assets, offered first in their pickers (D-30). */
  requestSystems?: readonly RequestRelationSummary[];
  requestAssets?: readonly RequestRelationSummary[];
  /** Served names of the systems and assets the Risks hold, keyed by id, from the Risk list read (D-30). */
  relationLabels?: Readonly<Record<string, string>>;
  searchOwners?: (input: OwnerSearchInput) => Promise<OwnerSearchResult>;
  /** Searches the control library for the Control picker (D-29); the page passes the Server Action. */
  searchControls?: (input: RelationPickerSearchInput) => Promise<RelationPickerSearchResult>;
  /** Search the whole system and asset inventories for their pickers (D-28); the page passes the Server Actions. */
  searchSystems?: (input: RelationPickerSearchInput) => Promise<RelationPickerSearchResult>;
  searchAssets?: (input: RelationPickerSearchInput) => Promise<RelationPickerSearchResult>;
  /**
   * Phase 16 D-41 (16-UI-SPEC §1, §2): the page's AI proposals read, served beside the assessment. Undefined when the page
   * read none, so no section renders; null when the read failed or was refused, with `proposalsError` or
   * `viewerRaisedRequest` saying which.
   */
  proposals?: RiskAiProposals | null;
  /** The proposals read failed: the section shows its compact error, and readiness still shows the served item. */
  proposalsError?: boolean;
  /** Strapi refused the proposals read with OWN_REQUEST: the viewer raised the originating request (§12.3). */
  viewerRaisedRequest?: boolean;
  /** The session draft owner key, so typed reasons and instructions are kept per person for the session. */
  ownerKey?: string | null;
  /**
   * The signed-in analyst, named on a card while an act of theirs is on its way, with their IdamBox User documentId as
   * Strapi resolved it (code review WD-01), or null when no read served it.
   */
  viewer?: ViewerIdentity | null;
  /** Phase 17 (§5.3; D-37): the analyst's own response, read by the page when they take part once a round has opened. */
  myResponse?: MyResponse | null;
  /**
   * UL-07 (17-UI-SPEC Review amendment R1 item 5): the page could not read the own response of an analyst who takes part,
   * so the round panel says so with `Try again` in place of their response.
   */
  myResponseError?: boolean;
};

const noRisks: readonly EditableRisk[] = [];
const noRiskTypes: readonly RiskType[] = [];
const noHeldRiskTypes: readonly RiskTypeChoice[] = [];

/** A control as its served summary names it (18-06's RiskControlSummary), as the card names it from its control. */
const controlName = (control: { readonly title: string | null; readonly controlNumber: string | null }) => control.title?.trim() || control.controlNumber || 'Not recorded';

const curated = (risk: EditableRisk): CuratedRisk => (risk.withdrawal === undefined ? { ...risk, withdrawal: null } : risk as CuratedRisk);

function SafeAssessmentState({ framed = false, refusal = 'record', state }: { framed?: boolean; refusal?: AnalystRefusal; state: Exclude<AssessmentEditorState, 'populated'> }) {
  const permission = state === 'permission';
  const empty = state === 'empty';
  const roleRefusal = permission && refusal === 'role';
  const permissionDescription = roleRefusal
    ? 'Reviewing assessments is for Security Analysts. Assessments released to you are in My risk assessments.'
    : 'You can’t review this assessment with your current access. Choose another from the risk assessments.';
  return (
    <div className="grid gap-5">
      {framed ? null : <PageHeader description="Review an authorised risk assessment." title="Risk assessment review" />}
      <Alert role={permission || state === 'error' ? 'alert' : undefined} variant={permission || state === 'error' ? 'destructive' : 'default'}>
        <AlertCircleIcon aria-hidden="true" />
        <AlertTitle>{permission ? 'You don’t have permission to review this assessment' : empty ? 'No assessment details are available' : 'We couldn’t load this assessment'}</AlertTitle>
        <AlertDescription>{permission ? permissionDescription : empty ? 'Return to the assessment queue and choose another assessment.' : 'Try again. If the problem continues, contact your administrator.'}</AlertDescription>
      </Alert>
      <div>
        {roleRefusal
          ? <Link className={buttonVariants({ variant: 'outline' })} href="/app/assessments">Go to My risk assessments</Link>
          : <Link className={buttonVariants({ variant: 'outline' })} href="/app/review/assessments">Back to risk assessments</Link>}
      </div>
    </div>
  );
}

export function AssessmentEditor(props: AssessmentEditorProps) {
  const { assessment, framed, refusal, state = 'populated' } = props;
  /*
   * The page is read again after each act (D-41). A later read that fails keeps the editor as last read, with its
   * unsaved input, and says so with WR-302's warning and its Try again; a refusal or a
   * missing assessment still replaces it (pilot note 1).
   */
  const [lastRead, setLastRead] = useState<AssessmentEditorProps | null>(null);
  if (state === 'populated' && assessment && lastRead !== props) setLastRead(props);
  if (state !== 'populated' || !assessment) {
    if (state === 'error' && lastRead?.assessment) return <PopulatedAssessmentEditor {...lastRead} assessment={lastRead.assessment} readFailed />;
    return <SafeAssessmentState framed={framed} refusal={refusal} state={state === 'populated' ? 'empty' : state} />;
  }
  return <PopulatedAssessmentEditor {...props} assessment={assessment} />;
}

function PopulatedAssessmentEditor({
  aiInputsChanged,
  risksSummary,
  assessment,
  requestContext,
  ownerKey = null,
  proposals,
  proposalsError = false,
  provenance,
  risks: initialRisks = noRisks,
  riskTypes = noRiskTypes,
  heldRiskTypes = noHeldRiskTypes,
  searchOwners = async () => ({ ok: false, formError: 'Owner search is unavailable. Please try again later.' }),
  viewer = null,
  viewerRaisedRequest = false,
  readFailed = false,
  myResponse = null,
  myResponseError = false,
}: AssessmentEditorProps & { assessment: AnalystAssessmentDetail; readFailed?: boolean }) {
  const router = useRouter();
  const [currentAssessment, setCurrentAssessment] = useState(assessment);
  const [risks, setRisks] = useState<readonly EditableRisk[]>(initialRisks);
  /*
   * 18-17 (ruling 18): the Overview holds no risk cards, so a card fragment naming one of the record's risks (an old
   * bookmark, or a notification's or readiness's served destination) opens that risk's sheet on the Risks route instead.
   */
  useHashLanding((id) => {
    const named = fragmentRisk(id, currentAssessment.risks);
    if (named) router.replace(riskSheetHref({ assessmentId: currentAssessment.documentId, riskNumber: named.risk.riskNumber, riskId: named.risk.documentId, part: named.part, withdrawn: Boolean(named.risk.withdrawal) }));
  });
  /*
   * The page's next read wins (D-41): a decision on an AI proposal, an added proposed risk and a finished AI job refresh
   * the page, and the assessment and its Risks it serves then replace what this view holds. The details form keeps its
   * unsaved input, because it is not remounted.
   */
  const [served, setServed] = useState({ assessment, risks: initialRisks });
  if (served.assessment !== assessment || served.risks !== initialRisks) {
    setServed({ assessment, risks: initialRisks });
    setCurrentAssessment(assessment);
    setRisks(initialRisks);
  }
  /** The toast that says the last read of the assessment failed, while it is up (WR-302). */
  const notRefreshedToast = useRef<string | number | null>(null);

  const mutable = canMutateAssessment(currentAssessment);
  /*
   * Phase 17 (17-UI-SPEC §5.1; D-14, D-43): while a response round is open the editor renders its read-only form, keeps
   * notes and reassignment, and offers no Release assessment. Strapi refuses every edit with RESPONSE_ROUND_OPEN (17-09);
   * withholding the controls is a courtesy.
   */
  const openRound = currentAssessment.responseRounds.current;
  /*
   * §5.2 (D-18, D-20) and 17.1-UI-SPEC §5.4 (17.1-PLAN-CHECK ruling 35): an analyst named as a risk owner or executive
   * approver of the assessment reads it; one line under the header replaces every withheld control, and nothing is shown
   * disabled. Strapi refuses them with ACTOR_IS_RISK_OWNER (17-06) or ACTOR_IS_EXECUTIVE_APPROVER.
   */
  const namedPart = viewerNamedPart(currentAssessment.viewerParticipation.parts);
  /*
   * 17.1-UI-SPEC §5.1, §5.2 (D-22, D-23): an open acceptance round takes the review panel's place and pauses editing, as a
   * response round does: the editor renders its read-only form with each risk's Decision group, and keeps notes and
   * reassignment. Strapi refuses every analyst content change with ACCEPTANCE_ROUND_OPEN; withholding them is a courtesy.
   */
  const acceptanceRound = currentAssessment.acceptanceRound.current;
  const acceptanceRoundOpen = acceptanceRound !== null;
  const acceptancePaused = acceptanceRound ? acceptancePausedLines(acceptanceRound.number) : null;
  const editable = mutable && openRound === null && namedPart === null && !acceptanceRoundOpen;
  const readiness = currentAssessment.releaseReadiness;
  /* §2.2, §2.4: each risk as the panel's changed-sections figure and the submit confirmation read it. */
  const reviewRisks = useMemo(() => currentAssessment.risks.map((risk) => ({
    documentId: risk.documentId,
    riskNumber: risk.riskNumber,
    withdrawn: Boolean(risk.withdrawal),
    executiveApprover: risk.executiveApprover ?? null,
    decisionOutlook: risk.decisionOutlook ?? null,
  })), [currentAssessment.risks]);
  /*
   * §5.2 (D-23; X-45): each risk's decision facts as the analyst detail serves them, by Risk id, for its read-only
   * the raise form's risks (whether each has an executive approver); and §5.3's decision blocks for release and close's counts.
   */
  const acceptanceByRisk = useMemo(() => new Map(currentAssessment.risks.map((risk) => [risk.documentId, risk])), [currentAssessment.risks]);
  const panelRisks = useMemo(() => currentAssessment.risks.filter((risk) => !risk.withdrawal).map((risk) => ({
    documentId: risk.documentId,
    riskNumber: risk.riskNumber,
    decision: { authority: risk.authority ?? null, decisions: risk.decisions ?? [] },
  })), [currentAssessment.risks]);
  /* 17.1-UI-SPEC §2.2 (X-47): each section an edit changed since the withdrawn review, marked on this analyst page only. */
  const reviewMarkers = useMemo(() => changedSectionLabels(currentAssessment.review), [currentAssessment.review]);
  /*
   * 17.1-UI-SPEC §3 (D-12): the colleague asked to approve reads the Peer approval section, with the Critical risks the
   * review policy names; the served act says whether they may approve, and why not.
   */
  const peerApproval = currentAssessment.review.peerApproval;
  /*
   * The named colleague is known from the served approve-as-peer act, which refuses everyone else NOT_PEER_APPROVER (or,
   * before that, OWN_REQUEST) (17.1-18), never by an identity comparison.
   */
  const namedPeer = viewer !== null && viewerIsNamedPeer(currentAssessment);
  /* An act's optimistic attribution names the viewer only by the id Strapi resolved (code review WD-01). */
  const actor: RiskPerson | null = viewer?.documentId ? { documentId: viewer.documentId, displayName: viewer.displayName } : null;
  const peerCriticalRisks = useMemo(() => {
    const numbers = new Set(peerApproval.reason.riskNumbers);
    return currentAssessment.risks.filter((risk) => numbers.has(risk.riskNumber) && !risk.withdrawal).map((risk) => ({
      documentId: risk.documentId,
      riskNumber: risk.riskNumber,
      riskStatement: risk.riskStatement,
      residualRating: risk.residualRating,
    }));
  }, [currentAssessment.risks, peerApproval.reason.riskNumbers]);
  /* §3.1: the release for response card shows while the assessment is editable, unreleased and no round is open. */
  const offersReleaseForResponse = editable;
  /* §3.2: a release moves focus to the round panel's heading once the refreshed page shows the round. */
  const [focusRound, setFocusRound] = useState<number | null>(null);
  useEffect(() => {
    if (focusRound === null || openRound?.number !== focusRound) return;
    document.getElementById(RESPONSE_ROUND_HEADING_ID)?.focus();
    setFocusRound(null);
  }, [focusRound, openRound?.number]);
  const riskNumbers = useMemo(() => Object.fromEntries(risks.map((risk) => [risk.documentId, risk.riskNumber])), [risks]);
  const assessmentId = currentAssessment.documentId;
  const requestId = currentAssessment.assessmentRequest.documentId;
  // 18-17 (18-UI-SPEC §1.2): the readiness rows open Risks with the cell that needs work active, read against the scale in use.
  const readinessLinks = useMemo(() => ({ assessmentId, risks: currentAssessment.risks, scale: currentAssessment.riskScale ?? null }), [assessmentId, currentAssessment.risks, currentAssessment.riskScale]);

  /*
   * After every accepted change the server's answer is applied first, then the assessment is read again for the
   * release facts that change derives (CR-201). A failed read keeps what the answers already applied, so no form
   * compares with page-load values and no new Risk is hidden, and says so in a warning toast whose Try again reads
   * the assessment again in place (WR-302; a reload would discard unsaved input, WR-303).
   */
  function warnNotRefreshed(retry: () => void) {
    notRefreshedToast.current = toast.warning('Assessment not refreshed', {
      id: notRefreshedToast.current ?? undefined,
      description: 'We couldn’t load this assessment’s latest review state and release readiness, so the page may be out of date. Try again.',
      duration: Infinity,
      action: { label: 'Try again', onClick: retry },
    });
  }

  function dismissNotRefreshed() {
    if (notRefreshedToast.current !== null) toast.dismiss(notRefreshedToast.current);
    notRefreshedToast.current = null;
  }

  /* Pilot note 1: a later read of the page failed, so the editor shows the last read; Try again reads the page again. */
  useEffect(() => {
    if (readFailed) warnNotRefreshed(() => router.refresh());
    else dismissNotRefreshed();
  }, [readFailed]);

  async function refreshAssessment(): Promise<void> {
    let result: Awaited<ReturnType<typeof refreshAnalystAssessmentAction>> | null;
    try {
      result = await refreshAnalystAssessmentAction({ assessmentId });
    } catch {
      result = null;
    }
    if (!result?.ok) {
      warnNotRefreshed(() => { void refreshAssessment(); });
      return;
    }
    dismissNotRefreshed();
    setCurrentAssessment(result.data);
    setRisks(result.data.risks);
  }
  /* FE3-05 (16-UI-SPEC §6.5): a change refused because its Risk was withdrawn meanwhile reads the Risks again. */
  const readAgain = () => { void refreshAssessment(); };

  /* Phase 16 (16-12): each Risk with its withdrawal facts; withdraw and reinstate are the record's Risks route's acts (18-15). */
  const curatedRisks = useMemo(() => risks.map(curated), [risks]);
  /*
   * 18-17 (D-27): each Risk's mitigation controls as the analyst read serves them (18-06's per-risk control summary), by
   * Risk id, so the Overview reads no control implementation list: the contest targets name them and the residual
   * reassessment counts them.
   */
  const controlsByRisk = useMemo(() => new Map(currentAssessment.risks.map((risk) => [risk.documentId, risk.controlImplementations ?? []])), [currentAssessment.risks]);

  /*
   * Phase 17 (17-UI-SPEC §2; D-17, D-55, D-70): risk owners for the active Risks, set in one step or by Risk from
   * Participants, applied at once and confirmed or rolled back by the server. Offered only while the assessment can be
   * edited and no round is open; Strapi refuses an open round, a named owner and the assigned analyst (17-05, 17-06).
   */
  const nominationRisks = useMemo<NominationRisk[]>(() => curatedRisks.filter((risk) => !risk.withdrawal).map((risk) => ({
    documentId: risk.documentId,
    riskNumber: risk.riskNumber,
    riskStatement: risk.riskStatement,
    riskOwner: risk.riskOwner ?? null,
  })), [curatedRisks]);
  const nomination = useRiskOwnerNomination({ assessmentId, requestId, risks: nominationRisks, roundNumber: openRound?.number ?? null });
  const [nominationSheet, setNominationSheet] = useState<{ mode: NominationMode; riskIds: readonly string[]; opened: number } | null>(null);
  const assignedAnalystId = currentAssessment.releaseForResponse.assignedAnalyst?.documentId ?? null;
  /*
   * 17.1-UI-SPEC §2.6, §4 (D-15 to D-17): each active risk's executive approver and whether its served rating needs one,
   * named per risk on the Risk form or in one step from Participants, applied at once with Undo. Offered as nomination is;
   * Strapi decides who may be named and refuses an open round (17.1-06).
   */
  const approverRisks = useMemo<ApproverRisk[]>(() => nominationRisks.map((risk) => {
    const facts = currentAssessment.risks.find((entry) => entry.documentId === risk.documentId);
    return { ...risk, executiveApprover: facts?.executiveApprover ?? null, needsApprover: facts?.authority?.executiveApproverRequired === true };
  }), [nominationRisks, currentAssessment.risks]);
  const naming = useExecutiveApproverNaming({ assessmentId, requestId, risks: approverRisks });
  const [approverSheet, setApproverSheet] = useState<{ mode: ApproverMode; riskIds: readonly string[]; opened: number } | null>(null);
  const approverEligibility = useMemo(() => ({
    assignedAnalystId,
    reviewerId: currentAssessment.review.reviewedBy?.documentId ?? null,
    peerApproverId: currentAssessment.review.peerApproval.approver?.documentId ?? null,
  }), [assignedAnalystId, currentAssessment.review]);
  /* §2.6: a person who owns any of the risks chosen can't approve them; the Risk form passes its own risk's owner. */
  const approverNotEligibleFor = (riskOwnerIds: readonly (string | null)[]) => (person: { documentId: string }) => approverNotEligible(person, {
    ...approverEligibility,
    riskOwnerIds: new Set(riskOwnerIds.filter((id): id is string => id !== null)),
  });
  const ownerNames = useMemo(() => Object.fromEntries([...currentAssessment.ownerLabels, ...currentAssessment.participants].map((person) => [person.documentId, person.displayName])), [currentAssessment.ownerLabels, currentAssessment.participants]);
  /*
   * 17.1-UI-SPEC §5.4 (D-31): the risks this analyst is named on with an act in the open round, as the decider's area reads
   * them. The analyst's treatment fields are the recommendation (D-20), mapped as Strapi's projectRiskRecommendation serves
   * it to the participant page (§7.1, WA-05): the plan is the advice, the owner and date the suggestions. Empty for an
   * analyst named on no risk.
   */
  const deciderRisks = useMemo(() => {
    const namedPerson = (id: string | null | undefined) => (id && ownerNames[id] ? { documentId: id, displayName: ownerNames[id] } : null);
    return (acceptanceRoundOpen ? currentAssessment.risks : [])
      .filter((risk) => !risk.withdrawal && (risk.viewerActs ?? []).length > 0)
      .map((risk) => ({
        documentId: risk.documentId,
        riskNumber: risk.riskNumber,
        residualRating: risk.residualRating ?? null,
        /* A risk owner the page can't name is null, which the lines word `the risk owner` (WA-09), never their documentId. */
        riskOwner: namedPerson(risk.riskOwner),
        executiveApprover: risk.executiveApprover ?? null,
        authority: risk.authority ?? null,
        recommendation: risk.treatmentAction ? { treatmentAction: risk.treatmentAction, advice: risk.treatmentPlan ?? null, suggestedTreatmentOwner: namedPerson(risk.treatmentOwner), suggestedResolveDate: risk.treatmentResolveDate ?? null } : null,
        acceptanceState: risk.acceptanceState ?? null,
        viewerActs: risk.viewerActs ?? [],
        decisions: risk.decisions ?? [],
      }));
  }, [acceptanceRoundOpen, currentAssessment.risks, ownerNames]);

  /*
   * Phase 17 (17-UI-SPEC §8; D-36): the submitted responses, read once any round has opened and again with each read of
   * the page (a decision's Server Action refreshes it), so an analyst who takes part reads where each round's response
   * stands (a Risk's responses are on its sheet in Risks since 18-17). A failed read keeps what was shown and says the page may be out of date, with Try again (WR-302).
   */
  const anyRound = currentAssessment.responseRounds.latest !== null || currentAssessment.responseRounds.current !== null;
  const [roundsView, setRoundsView] = useState<ResponseRoundsView | null>(null);
  const [roundsRead, setRoundsRead] = useState(0);
  useEffect(() => {
    if (!anyRound) return undefined;
    let live = true;
    void readResponseRoundsAction({ assessmentId }).catch(() => null).then((result) => {
      if (!live) return;
      if (result?.ok) {
        setRoundsView(result.data);
        return;
      }
      /* UR-20: the page's one `Assessment not refreshed` warning, replaced in place, never stacked on each refresh. */
      notRefreshedToast.current = toast.warning('Assessment not refreshed', {
        id: notRefreshedToast.current ?? undefined,
        description: 'We couldn’t load this assessment’s latest review state and release readiness, so the page may be out of date. Try again.',
        duration: Infinity,
        action: { label: 'Try again', onClick: () => setRoundsRead((count) => count + 1) },
      });
    });
    return () => { live = false; };
  }, [anyRound, assessment, assessmentId, roundsRead]);
  /*
   * 17-UI-SPEC §5.3 (D-37): an analyst who takes part (a part the server derives, viewerParticipation) gets the participant's
   * round panel and response areas once the page has read their own response; any other analyst gets neither.
   */
  const participant = useMemo(() => {
    const parts = currentAssessment.viewerParticipation.parts;
    const latest = currentAssessment.responseRounds.current ?? currentAssessment.responseRounds.latest;
    if (!myResponse || parts.length === 0 || !latest) return null;
    /*
     * UR-18: the viewer is known as the participant page knows them: by the owner of a risk they own, else, for an
     * analyst who raised the request and owns none, by the Requestor part (a request has one Requestor). Their submitted
     * responses are those that name them, or that hold the Requestor part and are not a former owner's.
     */
    const own = new Set(currentAssessment.viewerParticipation.ownRiskIds);
    const isRequestor = parts.includes('requestor');
    const viewerId = risks.find((candidate) => own.has(candidate.documentId))?.riskOwner
      ?? (isRequestor ? currentAssessment.participants.find((person) => person.parts.includes('requestor'))?.documentId : undefined)
      ?? null;
    const roundLines: ParticipantRoundLine[] = (roundsView?.rounds ?? []).map(({ round, responses }) => ({
      number: round.number,
      openedAt: round.openedAt,
      closedAt: round.closedAt,
      status: myResponse.round?.number === round.number && myResponse.status
        ? myResponse.status
        : responses.some((response) => (viewerId !== null && response.responder.documentId === viewerId) || (isRequestor && response.parts.includes('requestor') && !response.former)) ? 'submitted' : 'not-submitted',
    }));
    return {
      viewerId,
      roundLines,
      round: {
        number: latest.number,
        openedAt: latest.openedAt,
        openedByName: latest.openedBy?.displayName ?? null,
        message: latest.message,
        closedAt: latest.closedAt,
        yourResponseStatus: myResponse.round?.number === latest.number ? myResponse.status : null,
      },
    };
  }, [currentAssessment, myResponse, risks, roundsView]);
  /* UL-07 (R1 item 5): the round a participating analyst's unreadable response belongs to, for the panel's error. */
  const unreadRound = useMemo(() => {
    const latest = currentAssessment.responseRounds.current ?? currentAssessment.responseRounds.latest;
    if (!myResponseError || participant || currentAssessment.viewerParticipation.parts.length === 0 || !latest) return null;
    return { number: latest.number, openedAt: latest.openedAt, openedByName: latest.openedBy?.displayName ?? null, message: latest.message, closedAt: latest.closedAt, yourResponseStatus: null };
  }, [currentAssessment, myResponseError, participant]);
  /* §2.2 (X-40): the people on the request first, and the assigned analyst listed as not eligible (D-20). */
  const ownerSuggestions = useMemo(() => ({
    label: 'On this request',
    people: currentAssessment.participants
      .filter((person) => person.documentId !== assignedAnalystId)
      .map((person) => ({ documentId: person.documentId, displayName: person.displayName, part: partLabel(person.parts) })),
  }), [currentAssessment.participants, assignedAnalystId]);
  const ownerNotEligible = useMemo(() => (person: { documentId: string }) => (person.documentId === assignedAnalystId ? ASSIGNED_ANALYST_NOT_ELIGIBLE : null), [assignedAnalystId]);

  /* WR-302: a decision Strapi accepted holds in the page's copy of the record until the next read replaces it. */
  function applyReviewedDetails(names: readonly string[], state: AiFieldReview['state']) {
    setCurrentAssessment((current) => (current.aiProvenance ? { ...current, aiProvenance: withFieldStates(current.aiProvenance, names, state) } : current));
  }

  /* D-21 (WR-302): Strapi marked each AI field the save changed `edited`; the page's copy shows it before the read. */
  function applySavedAssessment(saved: AssessmentDetail, changedFields: readonly string[]) {
    setCurrentAssessment((current) => ({
      ...current,
      ...saved,
      aiProvenance: current.aiProvenance ? withFieldStates(current.aiProvenance, changedFields, 'edited') : current.aiProvenance,
    }));
    void refreshAssessment();
  }

  /*
   * 17.1-UI-SPEC §5.3 (D-41, D-42): the round panel released and closed the assessment; the page re-renders as released at
   * once, with focus on its title, and the page's next read replaces it. The released answer closes no round here: the
   * page's next read serves the round completed.
   */
  const [focusTitle, setFocusTitle] = useState(false);
  function applyReleased(detail: ReleasedAssessmentDetail) {
    /* The released detail carries no `released` flag; a release that succeeded is released (WA-12). */
    setCurrentAssessment((current) => ({ ...current, ...detail, released: true }));
    setFocusTitle(true);
  }
  useEffect(() => {
    if (!focusTitle) return;
    const title = document.querySelector<HTMLElement>('h1');
    if (title) {
      if (!title.hasAttribute('tabindex')) title.setAttribute('tabindex', '-1');
      title.focus();
    }
    setFocusTitle(false);
  }, [focusTitle]);

  /* §5.3: after a recall the page shows Review and submit again, and focus moves to its heading once it renders. */
  const [focusReview, setFocusReview] = useState(false);
  /* §2.4: after a submission, focus moves to the acceptance round panel's h2 once the refreshed page renders it. */
  const [focusAcceptance, setFocusAcceptance] = useState(false);
  /* 17.2-UI-SPEC §4 (17.2-11): the points panel from the first acceptance round on; the raise act is served (ruling 16). */
  const contestRound = currentAssessment.acceptanceRound.current ?? currentAssessment.acceptanceRound.latest;
  /*
   * 17.2-12 (§2, §3; F-W6; ruling 16): the participants' markers read the served counts, and an analyst who takes part
   * raises from the served viewerContestActs only, while a round is open; one who takes no part (null) sees no control.
   */
  const contestFacts = currentAssessment.contestPoints ?? null;
  const pathname = usePathname();
  const [contestLocal, setContestLocal] = useState<LocalContestPoint[]>([]);
  const [contestRaising, setContestRaising] = useState<ContestPreset | null>(null);
  const contestRaise = useMemo((): RaiseContestContext | null => {
    const vocabulary = currentAssessment.contestTargetVocabulary;
    if (!currentAssessment.viewerContestActs?.raise.allowed || !vocabulary || !contestRound || contestRound.closedAt !== null) return null;
    const applied = (event: RaiseEvent) => {
      if (event.kind === 'pending') setContestLocal((current) => [...current, { id: event.id, number: null, targetLabel: event.targetLabel, reason: event.reason }]);
      if (event.kind === 'rolled-back') setContestLocal((current) => current.filter((point) => point.id !== event.id));
      /* WH-07 (§3.2 Apply): the raise and its Undo read the assessment again, so markers and release readiness follow. */
      if (event.kind === 'raised') {
        setContestLocal((current) => current.map((point) => (point.id === event.id ? { ...point, number: event.point.number } : point)));
        readAgain();
      }
      if (event.kind === 'withdrawn') {
        setContestLocal((current) => current.filter((point) => point.number !== event.pointNumber));
        readAgain();
      }
    };
    return {
      assessmentId,
      assessmentNumber: currentAssessment.assessmentNumber,
      roundNumber: contestRound.number,
      vocabulary,
      facts: contestFacts,
      assessmentValues: currentAssessment as unknown as Readonly<Record<string, unknown>>,
      risks: curatedRisks.filter((risk) => !risk.withdrawal).map((risk) => ({
        documentId: risk.documentId,
        riskNumber: risk.riskNumber,
        riskStatement: risk.riskStatement ?? null,
        hasExecutiveApprover: Boolean(acceptanceByRisk.get(risk.documentId)?.executiveApprover),
        values: risk as unknown as Readonly<Record<string, unknown>>,
        /* 18-17 (D-27): the served summary names each control and its status; the risk's sheet shows the rest. */
        controls: (controlsByRisk.get(risk.documentId) ?? []).map((control) => ({
          documentId: control.documentId,
          name: controlName(control),
          values: { controlStatus: control.status },
        })),
      })),
      draftOwnerKey: ownerKey,
      panelPath: pathname,
      onApplied: applied,
    };
  }, [acceptanceByRisk, assessmentId, contestFacts, contestRound, controlsByRisk, currentAssessment, curatedRisks, ownerKey, pathname, readAgain]);

  /* WC-04, WC-07: every target the editor can name, by its label: the served vocabulary's, else EDITOR_CONTEST_FIELDS. */
  const contestFields = currentAssessment.contestTargetVocabulary ?? EDITOR_CONTEST_FIELDS;
  const contestLabels = useMemo(() => contestTargetLabels({
    assessmentFields: contestFields.assessmentFields,
    riskFields: contestFields.riskFields,
    risks: curatedRisks.map((risk) => ({
      documentId: risk.documentId,
      riskNumber: risk.riskNumber,
      controls: (controlsByRisk.get(risk.documentId) ?? []).map((control) => ({ documentId: control.documentId, name: controlName(control) })),
    })),
  }), [contestFields, controlsByRisk, curatedRisks]);
  /* WC-07, WH-02: a target's marker, named by its label, or nothing for a target with no points or no label. */
  const contestFieldMarker = (key: string): ReactNode => {
    const counts = contestTargetCounts(contestFacts, key);
    const label = contestLabels[key];
    return counts && label ? <ContestMarker counts={counts} targetKey={key} targetLabel={label} /> : null;
  };

  /* §5.1's figure link: the risks awaiting a decision, which open on the Risks route under the decision column (18-17). */
  function showAwaiting() {
    const href = risksForwardHref(assessmentId, 'awaiting');
    if (href) router.push(href);
  }

  /*
   * Phase 16 (16-UI-SPEC §2.4, §12.1, §12.3): what the AI proposals read lets this viewer do. The analyst who raised the
   * request is served no proposals (OWN_REQUEST), so nothing of them shows. These are courtesies: Strapi decides each act.
   */
  const released = currentAssessment.assessmentStatus === 'approved' || currentAssessment.assessmentStatus === 'closed';
  const proposalsState: ProposalsAssessmentState = editable ? 'editable' : released ? 'released' : 'not-editable';
  /* §5.1: an open round pauses the AI, and the section says so in place of §2.4's not-editable line. */
  /* §4.1: a closed round's undecided figure links where release readiness's `Responses decided` does. */
  const undecided = readiness.requirements.find((requirement) => requirement.key === RESPONSES_DECIDED_KEY && requirement.state === 'outstanding');
  /* 18-17 (ruling 18): a risk's responses open in its detail sheet on the Risks route, through the readiness rows' own link. */
  const undecidedHref = undecided?.destination ? readinessHref(undecided, readinessLinks) : undefined;
  const proposalsLine = namedPart ? null : openRound ? aiRoundPauseLine(openRound.number) : acceptancePaused ? acceptancePaused.proposals : undefined;
  const proposalsView = viewerRaisedRequest ? null : proposals ?? null;
  const aiOpen = editable && proposalsView !== null && proposalsView.editable;
  const rewriteAllowed = aiOpen && proposalsView.actions.rewrite.allowed;
  /* §10.1 (D-46): the eligible active Risks, for the section's whole-assessment control, counted from the served summary (D-27). */
  const residualEligibleCount = curatedRisks.filter((risk) => !risk.withdrawal && residualEligible(risk, (controlsByRisk.get(risk.documentId) ?? []).length)).length;
  const showsProposals = proposals !== undefined || proposalsError || viewerRaisedRequest;
  const proposalRisks: ProposalRiskRef[] = curatedRisks.map((risk) => ({ id: risk.documentId, riskNumber: risk.riskNumber, withdrawn: Boolean(risk.withdrawal), values: proposalRiskValues(risk, riskTypes, heldRiskTypes) }));

  const content = (
    <div className="grid min-w-0 gap-6">
      {/*
        * 18-17 (18-UI-SPEC §1.1): the record's layout renders the page header (its h1, the number and `History`); the
        * editor keeps its status badge live there, read against the status this page was served.
        */}
      <RegisterRecordHeaderStatus served={assessment.assessmentStatus}>
        <StatusBadge family="assessment" live value={currentAssessment.assessmentStatus} />
      </RegisterRecordHeaderStatus>
      <AssessmentRequestLink actor={currentAssessment.actor} request={currentAssessment.assessmentRequest} requestContext={requestContext} />
      <AssessmentLifecycleStepper status={currentAssessment.assessmentStatus} />
      {/* §10.1: the open AI proposals link to the section; never for the analyst who raised the request, nor once released. */}
      {provenance ? <AiProvenanceHeader aiInputsChanged={aiInputsChanged} {...provenance} openProposals={!provenance.released && proposalsView ? proposalsView.openCount : null} /> : null}
      {/* 17.1-UI-SPEC §3: the named colleague's Peer approval section, first after the page and provenance headers. */}
      {namedPeer ? (
        <PeerApprovalSection
          actions={currentAssessment.actions}
          assessmentId={assessmentId}
          assessmentNumber={currentAssessment.assessmentNumber}
          assignedAnalystName={currentAssessment.releaseForResponse.assignedAnalyst?.displayName ?? null}
          criticalRisks={peerCriticalRisks}
          notEligibleBecause={notEligibleBecause({
            viewerId: viewer?.documentId ?? null,
            assignedAnalystId,
            reviewedById: currentAssessment.review.reviewedBy?.documentId ?? null,
            viewerTakesPart: currentAssessment.viewerParticipation.parts.some((part) => part !== 'requestor'),
          })}
          requestId={requestId}
          review={currentAssessment.review}
          viewer={viewer}
        />
      ) : null}
      {/* 17-UI-SPEC §5.2, 17.1-UI-SPEC §5.4: one line under the header for an analyst named as risk owner or executive approver. */}
      {namedPart ? <p className="flex items-start gap-2 text-sm text-foreground-secondary"><LockKeyholeIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />{namedPartLine(namedPart)}</p> : null}
      {/* 17-UI-SPEC §4 (X-36): the round panel, the first content after the provenance header once any round has opened. */}
      <RoundPanel
        assessmentId={assessmentId}
        mode="analyst"
        participants={currentAssessment.participants}
        release={currentAssessment.releaseForResponse}
        requestId={requestId}
        rounds={currentAssessment.responseRounds}
        undecidedHref={undecidedHref}
      />
      {/* 17-UI-SPEC §5.3 (D-37): an analyst who takes part has their own `Your response` panel after the round panel. */}
      {participant ? (
        <RoundPanel
          mode="participant"
          riskNumbers={Object.fromEntries(risks.map((candidate) => [candidate.documentId, candidate.riskNumber]))}
          round={participant.round}
          roundLines={participant.roundLines}
          stage={currentAssessment.stage}
        />
      ) : null}
      {unreadRound ? (
        <RoundPanel
          mode="participant"
          readFailed={{ retry: () => router.refresh() }}
          riskNumbers={{}}
          round={unreadRound}
          roundLines={[]}
          stage={currentAssessment.stage}
        />
      ) : null}
      {!mutable ? (
        <Alert aria-live="polite">
          {currentAssessment.assessmentStatus === 'approved' ? <CheckCircle2Icon aria-hidden="true" /> : <LockKeyholeIcon aria-hidden="true" />}
          <AlertTitle>{currentAssessment.assessmentStatus === 'approved' ? 'Assessment released' : 'Assessment is read-only'}</AlertTitle>
          <AlertDescription>{currentAssessment.assessmentStatus === 'approved'
            ? 'The Requestor can now read this assessment. It can no longer be changed.'
            : currentAssessment.assessmentStatus === 'closed'
              ? 'This assessment is closed, so it can no longer be changed.'
              : 'This assessment can no longer be changed in its current state.'}</AlertDescription>
        </Alert>
      ) : null}

      {/*
        * Walk D13(a) (12-UI-SPEC §10.2): release readiness is for a record that can still be released. Strapi projects it
        * for every record, a released one included, whose status requirement then reads outstanding; once the assessment
        * can no longer change, the card does not render and the details take the full width.
        */}
      <div className={mutable ? 'grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]' : 'grid min-w-0 gap-6'}>
        {/* 17.2-UI-SPEC §3.1 (17.2-13; ruling 31): an analyst who takes part contests the Assessment details from its heading, no field pre-set. */}
        <AssessmentMetadata assessment={currentAssessment} contestMarker={(field) => contestFieldMarker(contestTargetKeyOf({ kind: 'assessment-field', field }))} reviewMarker={reviewMarkers.assessment || contestRaise ? <span className="inline-flex flex-wrap items-center gap-2">{reviewMarkers.assessment ? <RiskReviewMarkerBadge reviewMarker={reviewMarkers.assessment} /> : null}{contestRaise ? <Button aria-label="Contest the assessment details" className="max-md:min-h-11" data-print="hidden" onClick={() => setContestRaising({ where: 'assessment', what: null })} size="sm" type="button" variant="ghost"><MessageSquareWarning aria-hidden="true" />Contest</Button> : null}</span> : null} mutable={editable} onDecision={refreshAssessment} onReviewed={applyReviewedDetails} onUpdated={applySavedAssessment} risks={curatedRisks} />
        {mutable ? (
          <div className="grid min-w-0 content-start gap-6">
          {offersReleaseForResponse ? (
            <ReleaseForResponseCard
              assessmentId={assessmentId}
              assessmentNumber={currentAssessment.assessmentNumber}
              latestRound={currentAssessment.responseRounds.latest}
              onReleased={(round: ResponseRound) => setFocusRound(round.number)}
              ownerKey={ownerKey}
              participants={currentAssessment.participants}
              readiness={currentAssessment.releaseForResponseReadiness}
              readinessLinks={readinessLinks}
              release={currentAssessment.releaseForResponse}
              requestId={requestId}
              riskNumbers={riskNumbers}
            />
          ) : null}
          {/* 17.1-UI-SPEC §2.1: Review and submit while no acceptance round is open; §5.1: the round panel while one is. */}
          {acceptanceRoundOpen ? (
            <AcceptanceRoundPanel
              actions={currentAssessment.actions}
              assessmentId={assessmentId}
              assessmentNumber={currentAssessment.assessmentNumber}
              assignedAnalyst={currentAssessment.releaseForResponse.assignedAnalyst}
              focusHeading={focusAcceptance}
              nextReviewDate={currentAssessment.nextReviewDate}
              onHeadingFocused={() => setFocusAcceptance(false)}
              onRecalled={() => setFocusReview(true)}
              onReleased={applyReleased}
              onShowAwaiting={showAwaiting}
              ownerKey={ownerKey}
              peerApprovalRequired={currentAssessment.review.peerApproval.required}
              openContestPoints={currentAssessment.contestPoints?.counts.open ?? 0}
              releaseReadiness={readiness}
              releaseReady={readiness.ready}
              requestId={requestId}
              requestNumber={currentAssessment.assessmentRequest.requestNumber}
              risks={panelRisks}
              round={currentAssessment.acceptanceRound}
              viewer={viewer}
            />
          ) : (
            <ReviewPanel
              acceptanceRound={currentAssessment.acceptanceRound}
              actions={currentAssessment.actions}
              assessmentId={assessmentId}
              assessmentNumber={currentAssessment.assessmentNumber}
              assignedAnalystName={currentAssessment.releaseForResponse.assignedAnalyst?.displayName ?? null}
              focusHeading={focusReview}
              onHeadingFocused={() => setFocusReview(false)}
              onSubmitted={() => setFocusAcceptance(true)}
              ownerKey={ownerKey}
              participants={currentAssessment.participants}
              requestId={requestId}
              review={currentAssessment.review}
              openContestPoints={currentAssessment.contestPoints?.counts.open ?? 0}
              readinessLinks={readinessLinks}
              risks={reviewRisks}
              submissionReadiness={currentAssessment.submissionReadiness}
              viewer={actor}
            />
          )}
          {/* 17.2-UI-SPEC §4 (17.2-11): Contest points after the round panel or Review and submit, on demand. */}
          {contestRound ? (
            <ContestPointsPanel
              actor="analyst"
              assessmentId={assessmentId}
              canRaise={currentAssessment.viewerContestActs ? currentAssessment.viewerContestActs.raise.allowed : null}
              draftOwnerKey={ownerKey}
              localPoints={contestLocal}
              openRoundNumber={contestRound.closedAt === null ? contestRound.number : null}
              raise={contestRaise}
              released={currentAssessment.stage === 'released'}
              requestingAnalyst={currentAssessment.viewerParticipation.parts.includes('requestor')}
              riskNumbers={riskNumbers}
              roundNumbers={Array.from({ length: contestRound.number }, (_, index) => index + 1)}
              targetLabels={contestLabels}
            />
          ) : null}
          {contestRaising && contestRaise ? <RaiseContestPoint {...contestRaise} onClose={() => setContestRaising(null)} preset={contestRaising} /> : null}
          {/* 17.1-UI-SPEC §5.4 (decision 11): the participant round panel, id your-decisions, after the analyst panel. */}
          {acceptanceRound && deciderRisks.length > 0 ? (
            <ParticipantAcceptanceRoundPanel
              /* 17.2-13 (ruling 16; D-11): an analyst who takes part sends back as any participant does, from the served acts. */
              contest={{ assessmentId, assessmentNumber: currentAssessment.assessmentNumber, sendBack: currentAssessment.viewerContestActs?.sendBack ?? null, draftOwnerKey: ownerKey, onRaise: contestRaise ? () => setContestRaising({ where: 'assessment', what: null }) : null }}
              risks={deciderRisks}
              round={{ number: acceptanceRound.number, message: acceptanceRound.message, openedAt: acceptanceRound.openedAt, openedByName: acceptanceRound.openedBy?.displayName ?? null, closedAt: acceptanceRound.closedAt, outcome: acceptanceRound.outcome, outcomeReason: acceptanceRound.outcomeReason }}
              stage={currentAssessment.stage}
            />
          ) : null}
          </div>
        ) : null}
      </div>

      {/* 17-UI-SPEC §2.1: Participants, after the details and readiness grid. */}
      <ParticipantsSection
        approvers={{ risks: approverRisks, overlay: naming.overlay, pending: naming.pending, allowed: editable, onOpen: (mode, riskIds) => setApproverSheet({ mode, riskIds, opened: Date.now() }) }}
        densityUserId={ownerKey ?? 'assessment-participants'}
        nomination={{ allowed: editable, line: !namedPart && mutable && openRound ? nominationPausedLine(openRound.number) : !namedPart && mutable && acceptancePaused ? acceptancePaused.participants : null }}
        onOpenNomination={(mode, riskIds) => setNominationSheet({ mode, riskIds, opened: Date.now() })}
        overlay={nomination.overlay}
        ownerNames={ownerNames}
        participants={currentAssessment.participants}
        pending={nomination.pending}
        risks={nominationRisks}
        roundNumber={(currentAssessment.responseRounds.current ?? currentAssessment.responseRounds.latest)?.number ?? null}
        stage={currentAssessment.stage}
      />
      {approverSheet && editable ? (
        <ExecutiveApproverSheet
          assessmentId={assessmentId}
          initialMode={approverSheet.mode}
          initialRiskIds={approverSheet.riskIds}
          key={approverSheet.opened}
          notEligibleFor={approverNotEligibleFor}
          onApply={(approver, riskIds) => { void naming.apply(approver, riskIds); }}
          onOpenChange={(open) => { if (!open) setApproverSheet(null); }}
          open
          ownerKey={ownerKey}
          risks={approverRisks.filter((risk) => risk.needsApprover)}
          searchOwners={searchOwners}
          suggested={ownerSuggestions}
        />
      ) : null}
      {nominationSheet && editable ? (
        <NominationSheet
          assessmentId={assessmentId}
          initialMode={nominationSheet.mode}
          initialRiskIds={nominationSheet.riskIds}
          key={nominationSheet.opened}
          notEligible={ownerNotEligible}
          onApply={(owner, riskIds) => { void nomination.apply(owner, riskIds); }}
          onOpenChange={(open) => { if (!open) setNominationSheet(null); }}
          open
          ownerKey={ownerKey}
          ownerNames={ownerNames}
          risks={nominationRisks}
          searchOwners={searchOwners}
          suggested={ownerSuggestions}
        />
      ) : null}

      {/* §1 and §2 (D-45, UI-D2): the AI proposals section, directly before the Risks section (18-17); its body loads on demand (D-48). */}
      {showsProposals ? (
        <AiProposalsSection assessmentId={assessmentId} line={proposalsLine} state={proposalsState} viewerRaisedRequest={viewerRaisedRequest}>
          {proposalsView
            ? <AiProposalsSectionLoader assessmentId={assessmentId} ownerKey={ownerKey} proposals={proposalsView} reassess={rewriteAllowed && !viewerRaisedRequest ? { eligibleCount: residualEligibleCount } : null} requestId={requestId} risks={proposalRisks} state={proposalsState} viewer={actor} />
            : <ProposalsReadError />}
        </AiProposalsSection>
      ) : null}

      {risksSummary}

      {acceptanceRound && deciderRisks.length > 0 ? (
        <RecordBar
          assessmentId={assessmentId}
          assessmentNumber={currentAssessment.assessmentNumber}
          ownerKey={ownerKey}
          requestId={requestId}
          risks={deciderRisks}
          roundNumber={acceptanceRound.number}
        />
      ) : null}
    </div>
  );
  /* UR-21: the scope is always rendered (no response without a participation), so the editor never remounts under it. */
  return (
    <ResponseDraftScope
      assessmentId={assessmentId}
      initial={participant ? myResponse : null}
      openRoundNumber={openRound?.number ?? null}
      /* UR-18: the other participants are told apart from the viewer by documentId, never by display name. */
      otherParticipantNames={participant ? currentAssessment.participants.filter((person) => person.documentId !== participant.viewerId).map((person) => person.displayName) : []}
      ownRiskIds={currentAssessment.viewerParticipation.ownRiskIds}
      searchOwners={searchOwners}
    >
      {content}
    </ResponseDraftScope>
  );
}

/*
 * The values `Compare with …` reads for a Risk on the page (16-UI-SPEC §3.3): its text fields as served, and its Risk Type
 * by name, as a proposed risk names it; a held retired type as `{name} (retired)` (22 verification gap 8; X-77).
 * Relations to people, systems and assets are not compared.
 */
function proposalRiskValues(risk: EditableRisk, riskTypes: readonly RiskType[], heldRiskTypes: readonly RiskTypeChoice[]): Readonly<Record<string, string | null>> {
  const values: Record<string, string | null> = {};
  for (const field of riskWritableFields) {
    const value = risk[field];
    values[field] = typeof value === 'string' ? value : null;
  }
  const active = riskTypes.find((type) => type.documentId === risk.riskType);
  const held = active ? undefined : heldRiskTypes.find((type) => type.documentId === risk.riskType);
  values.riskType = active?.name ?? (held ? retiredLabel(held.name) : null);
  for (const field of ['riskOwner', 'treatmentOwner', 'informationSystemImpacted', 'informationAssetImpacted'] as const) delete values[field];
  return values;
}

function AssessmentMetadata({ assessment, contestMarker, reviewMarker = null, mutable, onDecision, onReviewed, onUpdated, risks }: {
  assessment: AnalystAssessmentDetail;
  /**
   * WH-02 (17.2-UI-SPEC §2; pilot amendment 8, R11): each Assessment details field's contest marker after its label, by its
   * served key; the heading carries no roll-up, which §2 defines only for a Risk card's h3.
   */
  contestMarker?: (field: string) => ReactNode;
  /** Phase 17.1 (X-47): `Changed since review` after the heading while the review is withdrawn. */
  reviewMarker?: ReactNode;
  mutable: boolean;
  /** Phase 16 D-15: the Risks as shown, active and withdrawn; the overall-rating hint reads the active ones. */
  risks: readonly { readonly withdrawal: RiskWithdrawalFacts | null; readonly residualRating: string | null }[];
  onDecision: () => Promise<void>;
  /** WR-302: applies a decision Strapi accepted to the details' AI facts, before the read that follows. */
  onReviewed: (names: readonly string[], state: AiFieldReview['state']) => void;
  /** The saved details, and the fields the save changed: Strapi marks an AI-written one among them `edited` (D-21). */
  onUpdated: (saved: AssessmentDetail, changedFields: readonly string[]) => void;
}) {
  const [formError, setFormError] = useState<string | null>(null);
  const loaded = assessmentDetailsFormValues(assessment);
  const form = useForm<AssessmentUpdateInput>({ defaultValues: loaded });
  const formRef = useRef<HTMLFormElement>(null);
  const decisions = useAiDecisions({ assessmentId: assessment.documentId, target: { kind: 'assessment' }, fields: assessment.aiProvenance?.fields ?? [], place: 'in the assessment details', formRef, onUpdated: onDecision, onReviewed });
  const provenance = assessment.aiProvenance ? { ...assessment.aiProvenance, fields: decisions.fields } : null;
  const values = form.watch();
  const changedFields = new Set(provenance?.fields.filter((fact) => fieldMarkerState(fact, values[fact.field as keyof AssessmentUpdateInput], loaded[fact.field as keyof AssessmentUpdateInput]) === 'changed').map((fact) => fact.field) ?? []);
  const markerId = (name: keyof AssessmentUpdateInput) => `assessment-${name}-ai-marker`;
  const citations = (name: keyof AssessmentUpdateInput, label: string) => {
    const sources = provenance?.fields.find((fact) => fact.field === name)?.sources;
    return sources ? <AiCitations fieldLabel={label} requestId={assessment.assessmentRequest.documentId} sources={sources} /> : null;
  };
  const marker = (name: keyof AssessmentUpdateInput, label: string) => <AiFieldMarker field={name} id={markerId(name)} label={label} onConfirm={() => decisions.confirm(name)} pending={decisions.pendingFields.has(name)} state={fieldMarkerState(provenance?.fields.find((fact) => fact.field === name), values[name], loaded[name])} />;
  /*
   * 16-UI-SPEC §9.2 (D-15, UI-D25): while editable, a line under Overall rating when the highest residual rating of the
   * active Risks differs from it, named by the field's description. `Use {rating}` only sets the field, so the details
   * save as any edit does; the hint never writes and never blocks release.
   */
  const hint = overallRatingHint({ editable: mutable, overallRating: values.overallRating || null, risks });
  const hintId = 'assessment-overallRating-hint';
  const describedBy = (name: keyof AssessmentUpdateInput, error?: string) => [provenance?.fields.some((fact) => fact.field === name) ? markerId(name) : null, name === 'overallRating' && hint ? hintId : null, error ? `${name}-error` : null].filter(Boolean).join(' ') || undefined;
  const confirmation = useRecordSaveStatus(form.watch);
  function applyHintedRating(rating: NonNullable<AssessmentUpdateInput['overallRating']>) {
    form.setValue('overallRating', rating, { shouldDirty: true });
    document.getElementById('assessment-overallRating')?.focus();
  }
  const ratingHint = hint ? (
    <div className="grid gap-2">
      <p className="flex items-start gap-1.5 text-xs text-foreground-secondary" id={hintId}><InfoIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />{hint.line}</p>
      <Button className="justify-self-start max-md:min-h-11" onClick={() => applyHintedRating(hint.highest)} size="sm" type="button" variant="outline">{hint.actionLabel}</Button>
    </div>
  ) : null;

  async function submit(values: AssessmentUpdateInput) {
    setFormError(null);
    confirmation.clear();
    // Unchanged details send nothing, as on the Risk and mitigation control forms (UI-SPEC §13.4).
    if (!assessmentSaveWrites(assessment.assessmentStatus, values, assessment)) {
      confirmation.note('No changes to save.');
      return;
    }
    const normalized = normalizeAssessmentDetails(values);
    const result = await saveAssessmentAction({ assessmentId: assessment.documentId, values: normalized });
    if (!result.ok) {
      for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) {
        const message = messages?.[0];
        if (message && field in form.getValues()) form.setError(field as keyof AssessmentUpdateInput, { message });
      }
      setFormError(result.formError);
      return;
    }
    // Confirmed only after an ok result, so a save that did not persist never reads as saved (T-10-54).
    confirmation.saved();
    onUpdated(result.data, changedAssessmentDetails(values, assessment));
  }

  if (!mutable) {
    /* 17.1-UI-SPEC §9 (D-51): the analyst's released overview names who reviewed it and who approved it as a peer. */
    const released = assessment.assessmentStatus === 'approved' || assessment.assessmentStatus === 'closed';
    const { peerApproval, reviewedAt, reviewedBy } = assessment.review;
    return (
      <DetailSection description="Assessment context and analyst conclusion." headingFocusable headingId="assessment-details" headingMarker={reviewMarker} title="Assessment details">
        <dl className="grid gap-4 sm:grid-cols-2">
          <DetailValue label="Summary" marker={contestMarker?.('summary')} value={assessment.summary} />
          <DetailValue label="Overall rating" marker={contestMarker?.('overallRating')} value={assessment.overallRating} />
          <DetailValue label="Overall control effectiveness" marker={contestMarker?.('overallControlEffectiveness')} value={assessment.overallControlEffectiveness} />
          <DetailValue label="Overall risk rationale" value={assessment.overallRiskRationale} />
          <DetailValue label="Recommendations" marker={contestMarker?.('recommendationsSummary')} value={assessment.recommendationsSummary} />
          <DetailValue label="Next review date" marker={contestMarker?.('nextReviewDate')} value={assessment.nextReviewDate ? formatCalendarDate(assessment.nextReviewDate) : null} />
          {released ? <DetailFact label="Reviewed by" value={reviewedBy && reviewedAt ? <>{reviewedBy.displayName} · <LocalInstant style="date-long" value={reviewedAt} /></> : null} /> : null}
          {released ? (
            <DetailFact
              label="Peer approved by"
              value={peerApproval.state === 'approved' && peerApproval.approvedBy && peerApproval.approvedAt
                ? <>{peerApproval.approvedBy.displayName} · <LocalInstant style="date-long" value={peerApproval.approvedAt} /></>
                : peerApproval.required ? null : 'Not needed'}
            />
          ) : null}
        </dl>
      </DetailSection>
    );
  }

  return (
    <DetailSection description="Record the assessment’s summary, overall rating and recommendations." headingFocusable headingId="assessment-details" headingMarker={reviewMarker} title="Assessment details">
      <form className="grid gap-5" noValidate onSubmit={form.handleSubmit(submit)} ref={formRef}>
        <AiReviewBar changedFields={changedFields} onConfirmRemaining={decisions.confirmRemaining} pending={decisions.isPending} place={{ kind: 'assessment' }} provenance={provenance} />
        {formError ? <Alert variant="destructive"><AlertTitle>Assessment not saved</AlertTitle><AlertDescription>{formError}</AlertDescription></Alert> : null}
        <MetadataFieldErrorInput error={form.formState.errors.summary?.message} after={citations('summary', 'Summary')} label="Summary" marker={<>{marker('summary', 'Summary')}{contestMarker?.('summary')}</>}><Textarea aria-describedby={describedBy('summary', form.formState.errors.summary?.message)} aria-invalid={Boolean(form.formState.errors.summary)} id="assessment-summary" {...form.register('summary')} /></MetadataFieldErrorInput>
        <MetadataFieldErrorInput error={form.formState.errors.overallRating?.message} after={ratingHint} label="Overall rating" marker={<>{marker('overallRating', 'Overall rating')}{contestMarker?.('overallRating')}</>}><select aria-describedby={describedBy('overallRating', form.formState.errors.overallRating?.message)} aria-invalid={Boolean(form.formState.errors.overallRating)} className="h-9 rounded-md border border-input bg-surface px-3 text-sm" id="assessment-overallRating" {...form.register('overallRating')}><option value="">Not specified</option>{['Low', 'Moderate', 'High', 'Critical'].map((value) => <option key={value}>{value}</option>)}</select></MetadataFieldErrorInput>
        <MetadataFieldErrorInput error={form.formState.errors.overallControlEffectiveness?.message} label="Overall control effectiveness" marker={contestMarker?.('overallControlEffectiveness')}><select aria-describedby={form.formState.errors.overallControlEffectiveness ? 'overallControlEffectiveness-error' : undefined} aria-invalid={Boolean(form.formState.errors.overallControlEffectiveness)} className="h-9 rounded-md border border-input bg-surface px-3 text-sm" id="assessment-overallControlEffectiveness" {...form.register('overallControlEffectiveness')}><option value="">Not specified</option>{['Effective', 'Partially Effective', 'Ineffective', 'Not Assessed'].map((value) => <option key={value}>{value}</option>)}</select></MetadataFieldErrorInput>
        <MetadataFieldErrorInput error={form.formState.errors.overallRiskRationale?.message} after={citations('overallRiskRationale', 'Overall risk rationale')} label="Overall risk rationale" marker={marker('overallRiskRationale', 'Overall risk rationale')}><Textarea aria-describedby={describedBy('overallRiskRationale', form.formState.errors.overallRiskRationale?.message)} aria-invalid={Boolean(form.formState.errors.overallRiskRationale)} id="assessment-overallRiskRationale" {...form.register('overallRiskRationale')} /></MetadataFieldErrorInput>
        <MetadataFieldErrorInput error={form.formState.errors.recommendationsSummary?.message} after={citations('recommendationsSummary', 'Recommendations')} label="Recommendations" marker={<>{marker('recommendationsSummary', 'Recommendations')}{contestMarker?.('recommendationsSummary')}</>}><Textarea aria-describedby={describedBy('recommendationsSummary', form.formState.errors.recommendationsSummary?.message)} aria-invalid={Boolean(form.formState.errors.recommendationsSummary)} id="assessment-recommendationsSummary" {...form.register('recommendationsSummary')} /></MetadataFieldErrorInput>
        <MetadataFieldErrorInput error={form.formState.errors.nextReviewDate?.message} label="Next review date" marker={contestMarker?.('nextReviewDate')}><Input aria-describedby={form.formState.errors.nextReviewDate ? 'nextReviewDate-error' : undefined} aria-invalid={Boolean(form.formState.errors.nextReviewDate)} id="assessment-nextReviewDate" type="date" {...form.register('nextReviewDate')} /></MetadataFieldErrorInput>
        {/* X-1: the confirmation sits beside Save from 640px and below it on a phone. */}
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:flex-wrap sm:items-center" data-slot="form-actions">
          <Button disabled={form.formState.isSubmitting} type="submit">Save assessment</Button>
          <SaveStatus savedLabel={(time) => <>Assessment details saved at {time}</>} status={confirmation.status} />
        </div>
      </form>
    </DetailSection>
  );
}

function MetadataFieldErrorInput({ after, children, error, label, marker }: { after?: ReactNode; children: React.ReactNode; error?: string; label: string; marker?: ReactNode }) {
  const id = `${label === 'Summary' ? 'summary' : label === 'Overall rating' ? 'overallRating' : label === 'Overall control effectiveness' ? 'overallControlEffectiveness' : label === 'Overall risk rationale' ? 'overallRiskRationale' : label === 'Recommendations' ? 'recommendationsSummary' : 'nextReviewDate'}-error`;
  return <div className="grid gap-2"><div className="flex flex-wrap items-center gap-2"><label className="text-sm font-medium" htmlFor={`assessment-${id.replace('-error', '')}`}>{label}</label>{marker}</div>{children}{error ? <span className="flex items-start gap-1 text-sm text-destructive" id={id}><AlertCircleIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />{error}</span> : null}{after}</div>;
}

/* A read-only fact whose value is a name and an instant in the viewer's time zone (17.1-UI-SPEC §9). */
function DetailFact({ label, value }: { label: string; value: ReactNode }) {
  return <div><dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt><dd className="mt-1 break-words text-sm">{value ?? 'Not provided'}</dd></div>;
}

function DetailValue({ label, marker = null, value }: { label: string; marker?: ReactNode; value: string | null | undefined }) {
  return <div><dt className={marker ? 'flex flex-wrap items-center gap-x-2 text-xs font-medium uppercase tracking-wide text-muted-foreground max-md:flex-col max-md:items-start' : 'text-xs font-medium uppercase tracking-wide text-muted-foreground'}>{label}{marker}</dt><dd className="mt-1 break-words text-sm">{value || 'Not provided'}</dd></div>;
}

