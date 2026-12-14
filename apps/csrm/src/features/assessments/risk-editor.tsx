'use client';

import { AlertCircleIcon, FileDiffIcon, InfoIcon } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';

import {
  RelationPicker,
  type RelationPickerItem,
  type RelationPickerSearchInput,
  type RelationPickerSearchResult,
} from '@/components/csrm/relation-picker';
import { useLeaveGuard } from '@/components/csrm/navigation-guard';
import { SegmentedControl } from '@/components/csrm/segmented-control';
import { SaveStatus } from '@/components/csrm/save-status';
import { RiskRatingBadge } from '@/components/csrm/risk-rating-badge';
import { PresentedStatusBadge } from '@/components/csrm/status-badge';
import { Skeleton } from '@/components/ui/skeleton';
import { AiFieldMarker } from '@/features/ai-assistance/ai-field-marker';
import { AiCitations } from '@/features/ai-assistance/ai-citations';
import { AiReviewBar } from '@/features/ai-assistance/ai-review-bar';
import { AiUncitedClaims } from '@/features/ai-assistance/ai-uncited-claims';
import { fieldMarkerState, prefillNote, treatmentActionNote, withFieldStates } from '@/features/ai-assistance/ai-assistance-domain';
import { useAiDecisions } from '@/features/ai-assistance/use-ai-decisions';
import { newRiskLeaveCopy } from '@/features/risk-curation/risk-curation-domain';
import { RATING_STAGE_FIELDS, ratingReading, type RatingStage, type ServedScale } from '@/features/risk-table/risk-scale-domain';
import { heldRiskTypeChoice, riskTypeChoiceLabel, type RiskTypeChoice } from '@/features/lists/list-options';
import { riskTypeRetiredMessage } from '@/lib/api/refusal-copy';
import { conflictCellLine } from '@/lib/api/risk-table-refusal-copy';
import type { ServedCellConflict, ServedCellValue } from '@/lib/api/transport/server-client';
import { formatInstant } from '@/lib/time/format-instant';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { createRiskAction, updateRiskAction } from './assessment-actions';
import { useRecordSaveStatus } from './use-record-save-status';
import { OWNER_PICKER_HINT } from '@/features/responses/response-domain';
import { OwnerCombobox, type OwnerSearchInput, type OwnerSearchResult, type SuggestedPerson } from './owner-combobox';
import {
  changedWritableValues,
  exemptionReviewDateFormValue,
  inventoryPickerPageSize,
  requestRelationGroup,
  riskWritableFields,
  selectedRelationItem,
  withExemptionReviewInstant,
} from './assessment-domain';
import type {
  ActiveUser,
  AiFieldReview,
  AnalystRisk,
  RiskAiProvenance,
  RiskWithdrawal,
  Risk,
  RiskSaveInput,
  RiskType,
  RiskUpdateInput,
} from './assessment-schema';

export type AssessmentRelationOption = { documentId: string; name: string };
/** A Risk the editor holds: the analyst read's AI facts and, from Phase 16 (D-08), its withdrawal facts (null while active). */
export type EditableRisk = AnalystRisk & { aiProvenance?: RiskAiProvenance | null; withdrawal?: RiskWithdrawal | null };

export type RelationSearch = (input: RelationPickerSearchInput) => Promise<RelationPickerSearchResult>;

/** Phase 16 D-17 (16-UI-SPEC §7): what a discarded new Risk held, so Undo reopens the form with it. Nothing is sent. */
export type NewRiskDraft = { readonly values: RiskUpdateInput; readonly owners: readonly ActiveUser[] };

export type RiskEditorOptions = {
  /** The active Risk Types (the picker read serves no retired one; 22-09). */
  riskTypes: readonly RiskType[];
  /**
   * Phase 22 (22-22; D-18; X-77): the retired Risk Types the page's risks hold, named through the Administration detail. A
   * risk holding one keeps it selected, read `{name} (retired)`; it is never offered to another risk.
   */
  heldRiskTypes?: readonly RiskTypeChoice[];
  users: readonly ActiveUser[];
  /** The originating request's selected systems and assets, offered first in their pickers (D-30). */
  requestSystems: readonly AssessmentRelationOption[];
  requestAssets: readonly AssessmentRelationOption[];
  /** Served names of the systems and assets the Risks already hold, keyed by id (D-30). */
  relationLabels: Readonly<Record<string, string>>;
  /** Search the whole inventory, one bounded page at a time (D-28); the page passes the Server Actions. */
  searchSystems: RelationSearch;
  searchAssets: RelationSearch;
  /** Phase 17 (17-UI-SPEC §2.3; X-40): the people on the request, listed first in the Risk owner picker. */
  ownerSuggestions?: { label: string; people: readonly SuggestedPerson[] };
  /** X-40 (D-20): why a person may not own a Risk here (the request's assigned analyst), or null when they may. */
  ownerNotEligible?: (person: ActiveUser) => string | null;
};

type RelationField = 'informationSystemImpacted' | 'informationAssetImpacted';

export type RiskEditorProps = {
  assessmentId: string;
  /**
   * Phase 17.2 (17.2-12; 17.2-UI-SPEC §2; WC-07): a served risk target's contest marker, by its served key, after the field's
   * label and any AI marker, 8px apart. The page names it from the served vocabulary; null for a field with no points.
   */
  contestMarker?: (field: string) => ReactNode;
  mode: 'create' | 'edit';
  options: RiskEditorOptions;
  risk?: EditableRisk;
  searchOwners: (input: OwnerSearchInput) => Promise<OwnerSearchResult>;
  onCreated?: (risk: EditableRisk) => void;
  /** The saved Risk, and the fields the save changed: Strapi marks an AI-written one among them `edited` (D-21). */
  onUpdated?: (risk: EditableRisk, changedFields: readonly string[]) => void;
  /** Tells the page the name of a record chosen by search, so a remounted editor keeps it (D-30). */
  onRelationChosen?: (item: RelationPickerItem) => void;
  /** When this Risk was just added, so its new card confirms `Risk added at {time}` (UI-SPEC §13.4). */
  addedAt?: string;
  onDecision?: () => Promise<void>;
  /** FE3-05 (16-UI-SPEC §6.5): a save refused because the Risk was withdrawn meanwhile, so the page reads it again. */
  onRiskWithdrawn?: () => void;
  /** WR-08: a save met newer values, so the page reads them again and the conflict lines can name their people and records. */
  onConflict?: () => void;
  /** WR-302: applies a decision Strapi accepted to the page's copy of this Risk, before the read that follows. */
  onReviewed?: (names: readonly string[], state: AiFieldReview['state']) => void;
  /** The originating request, whose answers and fields the AI's citations open (12-UI-SPEC §4). */
  requestId?: string;
  /**
   * Phase 16 (16-UI-SPEC §4.2, §6.1; UI-D8, UI-D17): told whether the form holds changes not yet saved, so the card's
   * withdraw form waits for them and its `AI rewrite` withholds Confirm.
   */
  onUnsavedChange?: (unsaved: boolean) => void;
  /**
   * Phase 16 D-17 (16-UI-SPEC §7): create mode offers `Discard new risk`, which hands back what the form holds, or null
   * when it holds nothing; the page closes the form and offers Undo. Nothing is sent.
   */
  onDiscard?: (draft: NewRiskDraft | null) => void;
  /** Create mode: the values a discarded new Risk held, restored by Undo. */
  draft?: NewRiskDraft;
  /** Create mode: focus the first field once the form opens (Undo of a discard). */
  focusFirstField?: boolean;
  /** WR-11 (D-17): create mode tells its surface whether the form holds input, so the phone's sheet asks before closing. */
  onHoldsInput?: (holds: boolean) => void;
  /**
   * Phase 17.1 (17.1-UI-SPEC §2.6; D-15 to D-17; X-40): the risk's executive approver, the field shown only where the
   * served rating needs one, with the page's not-eligible captions and suggested people. Saved with the Risk.
   */
  approver?: {
    required: boolean;
    current: ActiveUser | null;
    /**
     * 22-26 (ruling 11; 17.1 WD-11): the residual ratings the current appetite gives an executive approver, as the
     * analyst detail serves them (executiveApproverRatings), so a rating chosen and not yet saved is judged by the Admin's
     * appetite, never fixed ratings.
     */
    neededAt: readonly string[];
    /** The page's not-eligible rule for a risk owner; the form applies it to the owner chosen now (WA-10). */
    notEligibleFor: (riskOwnerIds: readonly (string | null)[]) => (person: ActiveUser) => string | null;
    suggested?: { label: string; people: readonly SuggestedPerson[] };
  };
  /**
   * Phase 18 (18-15; D-20, D-22; X-57): the assessment's published scale. With it, an existing risk's likelihood,
   * consequence and rating are set per stage on the matrix picker, never typed; without it they stay as before.
   */
  riskScale?: ServedScale | null;
  /**
   * Phase 18 (18-15; D-16; UI-D14): the risk table holds this many unsaved changes to the risk, so the form is read-only
   * under the table's own Save changes and Discard changes to the risk; nothing is merged silently.
   */
  heldBy?: RiskEditorHold | null;
};

/** The risk table's unsaved changes to this risk, and its two ways out (18-UI-SPEC §6). */
export type RiskEditorHold = { readonly count: number; readonly save: () => void; readonly discard: () => void };

const noFieldReviews: readonly AiFieldReview[] = [];

/**
 * Phase 17.1 (17.1-UI-SPEC §2.2; X-47): a Risk card's review marker after its heading, on the analyst page only, while
 * the review is withdrawn: `Changed since review`, `Added since review` or `Withdrawn since review`, in the review
 * family's tone and icon (§1), so each section an edit changed since the review says so in words and an icon.
 */
export type RiskReviewMarker = 'Changed since review' | 'Added since review' | 'Withdrawn since review';

export function RiskReviewMarkerBadge({ reviewMarker }: { reviewMarker: RiskReviewMarker }) {
  return <PresentedStatusBadge presentation={{ icon: FileDiffIcon, label: reviewMarker, tone: 'warning' }} />;
}

/*
 * Phase 17.1 (17.1-14, ruling 30; 17.1-UI-SPEC §2.2, §2.6, §5.2; D-65): a Risk card's acceptance parts that render only in
 * some states (the in-round Decision group, the between-rounds outlook and the released exemption) and the Risk form's
 * Executive approver field, shown only on a risk whose served rating needs one, load on demand, so the editor's first load carries
 * none of them. Each `loading` gives the part a Suspense boundary of its own, as RiskRewriteSection's does (16-15).
 */
const partLoading = (label: string) => function PartLoading() {
  return <div aria-label={label} className="grid gap-2" role="status"><Skeleton className="h-5 w-40" /><Skeleton className="h-12 w-full" /></div>;
};
export const RiskDecisionGroup = dynamic(() => import('@/features/acceptance/risk-acceptance-parts').then((module) => module.RiskDecisionGroup), {
  loading: partLoading('Loading the decision'),
});
export const RiskDecisionOutlook = dynamic(() => import('@/features/acceptance/risk-acceptance-parts').then((module) => module.RiskDecisionOutlook), {
  loading: () => <Skeleton aria-label="Loading the decision outlook" className="h-4 w-64" role="status" />,
});
export const RiskExemptionFacts = dynamic(() => import('@/features/acceptance/risk-acceptance-parts').then((module) => module.RiskExemptionFacts), {
  loading: partLoading('Loading the exemption'),
});
const ExecutiveApproverField = dynamic(() => import('@/features/acceptance/executive-approver-field').then((module) => module.ExecutiveApproverField), {
  loading: () => <div aria-label="Loading the executive approver" className="grid gap-2" role="status"><Skeleton className="h-4 w-32" /><Skeleton className="h-9 w-full" /></div>,
});
/*
 * 18-15 (18-UI-SPEC §4.1; D-20, D-22; form 15): the matrix picker's panel, in the Risk form at every width, loads on demand
 * when a stage is opened, never statically (the editor's budget).
 */
const MatrixPickerPanel = dynamic(() => import('@/features/risk-table/matrix-picker').then((module) => module.MatrixPickerPanel), {
  ssr: false,
  loading: () => <Skeleton className="h-48 w-full" />,
});
const ExecutiveApproverClearingLine = dynamic(() => import('@/features/acceptance/executive-approver-field').then((module) => module.ExecutiveApproverClearingLine), {
  loading: () => <Skeleton aria-label="Loading" className="h-4 w-64" role="status" />,
});

const emptyRiskValues: RiskUpdateInput = {
  issueStatement: null,
  riskStatement: null,
  riskCategory: null,
  riskSubCategory: null,
  riskCause: null,
  potentialImpact: null,
  riskType: null,
  riskOwner: null,
  informationSystemImpacted: null,
  informationAssetImpacted: null,
  dataClassification: null,
  inherentLikelihood: null,
  highestInherentConsequence: null,
  inherentRating: null,
  inherentRatingRationale: null,
  residualLikelihood: null,
  highestResidualConsequence: null,
  residualRating: null,
  residualRatingRationale: null,
  controlEffectiveness: null,
  riskVelocity: null,
  identifiedDate: null,
  targetDate: null,
  closureDate: null,
  isExempted: null,
  exemptionReviewDate: null,
  escalationDetails: null,
  comments: null,
  riskCommunicationDate: null,
  treatmentAction: null,
  treatmentPlan: null,
  treatmentOwner: null,
  treatmentResolveDate: null,
  treatmentStatus: null,
};

const textFields = [
  ['issueStatement', 'Issue statement', true],
  ['riskStatement', 'Risk statement', true],
  ['riskCategory', 'Risk category', false],
  ['riskSubCategory', 'Risk sub-category', false],
  ['riskCause', 'Risk cause', true],
  ['potentialImpact', 'Potential impact', true],
  ['inherentLikelihood', 'Inherent likelihood', false],
  ['highestInherentConsequence', 'Highest inherent consequence', false],
  ['inherentRatingRationale', 'Inherent rating rationale', true],
  ['residualLikelihood', 'Residual likelihood', false],
  ['highestResidualConsequence', 'Highest residual consequence', false],
  ['residualRatingRationale', 'Residual rating rationale', true],
  ['escalationDetails', 'Escalation details', true],
  ['comments', 'Comments', true],
  /* 17.1-UI-SPEC §2.6 (D-20, D-44): the stored name stays; the analyst advises the risk owner, who decides. */
  ['treatmentPlan', 'Advice to the risk owner', true],
] as const;

/* §2.6's hint under Advice to the risk owner. */
const ADVICE_HINT = 'For treating, what to do. For accepting, why the risk can be retained. The risk owner sees this with your recommendation.';

/* §2.6: the recommendation's segments; the stored values stay Treat and Accept, and Accept is never a visible control. */
type RecommendationValue = 'Treat' | 'Accept' | '';
const recommendationOptions = [
  { value: 'Treat', label: 'Recommend treating' },
  { value: 'Accept', label: 'Recommend accepting' },
] as const satisfies readonly { value: RecommendationValue; label: string }[];

const dateFields = [
  ['identifiedDate', 'Identified date'],
  ['targetDate', 'Target date'],
  ['closureDate', 'Closure date'],
  ['riskCommunicationDate', 'Risk communication date'],
  ['treatmentResolveDate', 'Suggested resolve date (optional)'],
] as const;

const choiceFields = [
  ['dataClassification', 'Data classification', ['Public', 'Internal', 'Restricted', 'Critical Infrastructure Sensitive']],
  ['inherentRating', 'Inherent rating', ['Low', 'Moderate', 'High', 'Critical']],
  ['residualRating', 'Residual rating', ['Low', 'Moderate', 'High', 'Critical']],
  ['controlEffectiveness', 'Control effectiveness', ['Effective', 'Partially Effective', 'Ineffective', 'Not Assessed']],
  ['riskVelocity', 'Risk velocity', ['Low', 'Moderate', 'High', 'Very High']],
  ['treatmentStatus', 'Treatment status', ['Not Started', 'In Progress', 'Overdue', 'Complete']],
] as const;

function selectedValues(risk?: EditableRisk): RiskUpdateInput {
  if (!risk) return emptyRiskValues;
  const values = Object.fromEntries(riskWritableFields.map((field) => [field, risk[field] ?? null])) as RiskUpdateInput;
  // The date field holds the stored instant's UTC date, so an untouched legacy value compares unchanged (D-32).
  return { ...values, exemptionReviewDate: exemptionReviewDateFormValue(risk.exemptionReviewDate) || null };
}

function normalizeEmptyValues(values: RiskUpdateInput): RiskUpdateInput {
  return Object.fromEntries(
    riskWritableFields.map((field) => [field, values[field] === '' ? null : values[field]]),
  ) as RiskUpdateInput;
}

/* §7 (D-17): a new Risk's form holds input once any field Save would send has a value. */
function holdsInput(values: RiskUpdateInput): boolean {
  const held = normalizeEmptyValues(values);
  return riskWritableFields.some((field) => held[field] !== null && held[field] !== undefined);
}

export function RiskEditor({ addedAt, approver, assessmentId, contestMarker, draft, focusFirstField = false, heldBy = null, mode, onHoldsInput, onConflict, onCreated, onDecision, onDiscard, onRelationChosen, onReviewed, onRiskWithdrawn, onUnsavedChange, onUpdated, options, requestId, risk, riskScale = null, searchOwners }: RiskEditorProps) {
  /* 18-15 (§4.1): an existing risk's stages are set on the served scale's matrix; the Add Risk form keeps its fields. */
  const scale = mode === 'edit' && risk ? riskScale : null;
  const [formError, setFormError] = useState<string | null>(null);
  /*
   * 22-22 (D-18; X-77): the active Risk Types, after the retired one this risk holds, if it holds one: kept selected and
   * read `{name} (retired)`, so a save never clears it unseen; no other risk is offered it.
   */
  const heldRiskType = heldRiskTypeChoice(typeof risk?.riskType === 'string' ? risk.riskType : null, options.riskTypes, options.heldRiskTypes);
  const riskTypeChoices: readonly RiskTypeChoice[] = heldRiskType ? [heldRiskType, ...options.riskTypes] : options.riskTypes;
  const activeRiskTypeIds = new Set(options.riskTypes.map((type) => type.documentId));
  const riskTypeOptions = riskTypeChoices.map((type) => ({ value: type.documentId, label: riskTypeChoiceLabel(type, activeRiskTypeIds) }));
  /* §3.5 (D-14): each stale field of the last save, and the bases `Keep mine` and `Take theirs` moved to the newer value. */
  const [conflicts, setConflicts] = useState<Readonly<Record<string, ServedCellConflict>>>({});
  const [rebased, setRebased] = useState<Readonly<Record<string, ServedCellValue>>>({});
  /* D-22: each stage's override reason as saved and as the picker last set it. */
  const reasonsOf = (source?: EditableRisk) => {
    const facts = source as unknown as Readonly<Record<string, unknown>> | undefined;
    const text = (value: unknown) => (typeof value === 'string' ? value : null);
    return { inherent: text(facts?.inherentRatingOverrideReason), residual: text(facts?.residualRatingOverrideReason) };
  };
  const [reasons, setReasons] = useState(() => reasonsOf(risk));
  /*
   * WR-01 (D-14): the value each field held when the analyst edited it, kept once a newer read moves the field's saved
   * value under the edit. The save's base is that value, so Strapi's compare-and-set meets the newer write and §3.5's
   * `Keep mine` and `Take theirs` show; a newer read never turns another person's value into the base silently.
   */
  const [editedFrom, setEditedFrom] = useState<Readonly<Record<string, unknown>>>({});
  const keepEditedFrom = (field: string, value: unknown) => setEditedFrom((current) => (field in current ? current : { ...current, [field]: value ?? null }));
  /*
   * 17.1-UI-SPEC §2.6 (D-15 to D-17): the executive approver chosen in the form and the one last saved, which a newer
   * served approver replaces; and whether the last save cleared it, which the save confirmation says.
   */
  const servedApprover = approver?.current ?? null;
  const [savedApprover, setSavedApprover] = useState<ActiveUser | null>(servedApprover);
  const [chosenApprover, setChosenApprover] = useState<ActiveUser | null>(servedApprover);
  const [seenApprover, setSeenApprover] = useState(servedApprover?.documentId ?? null);
  if ((servedApprover?.documentId ?? null) !== seenApprover) {
    setSeenApprover(servedApprover?.documentId ?? null);
    setSavedApprover(servedApprover);
    /* A pick the form still holds stays (WA-06): a newer served approver replaces only a choice left as last saved. */
    if ((chosenApprover?.documentId ?? null) === (savedApprover?.documentId ?? null)) setChosenApprover(servedApprover);
    /* WR-01: a held pick keeps the approver it was made from as its base. */
    else keepEditedFrom('executiveApprover', savedApprover?.documentId ?? null);
  }
  const [approverCleared, setApproverCleared] = useState(false);
  /*
   * The Risk as last saved is what the next save compares with (CR-201): each accepted save updates it from
   * what was sent and what Strapi answered, and a newer Risk from the page replaces it. The page-load Risk never
   * stays the baseline, so a field set back to its page-load value after a save is a change and is sent.
   */
  const [savedRisk, setSavedRisk] = useState(risk);
  const [pageRisk, setPageRisk] = useState(risk);
  if (risk !== pageRisk) {
    setPageRisk(risk);
    setSavedRisk(risk);
    /* WR-01: an override reason the picker set and not yet saved stays, with the reason it was set from as its base. */
    const saved = reasonsOf(savedRisk);
    const served = reasonsOf(risk);
    const held = (stage: RatingStage) => (reasons[stage] ?? null) !== (saved[stage] ?? null) && (reasons[stage] ?? null) !== (served[stage] ?? null);
    for (const stage of ['inherent', 'residual'] as const) if (held(stage) && (served[stage] ?? null) !== (saved[stage] ?? null)) keepEditedFrom(RATING_STAGE_FIELDS[stage].overrideReason, saved[stage]);
    setReasons({ inherent: held('inherent') ? reasons.inherent : served.inherent, residual: held('residual') ? reasons.residual : served.residual });
  }
  const initial = savedRisk || mode === 'edit' ? selectedValues(savedRisk) : draft?.values ?? emptyRiskValues;
  const form = useForm<RiskUpdateInput>({ defaultValues: initial });
  const { clearErrors, formState, handleSubmit, register, setError, setValue, watch } = form;
  const formRef = useRef<HTMLFormElement>(null);
  /*
   * WR-302: the AI facts are the saved Risk's. A decision Strapi accepted, or an AI field a save changed (D-21), holds
   * here as soon as Strapi answers and stays when the read that follows fails; a newer Risk from the page replaces it.
   */
  const savedProvenance = savedRisk?.aiProvenance ?? null;
  const decisions = useAiDecisions({
    assessmentId,
    target: { kind: 'risk', riskId: risk?.documentId ?? '' },
    fields: savedProvenance?.fields ?? noFieldReviews,
    place: `on ${risk?.riskNumber ?? 'this Risk'}`,
    formRef,
    onUpdated: onDecision ?? (async () => {}),
    onReviewed: (names, state) => {
      setSavedRisk((current) => (current?.aiProvenance ? { ...current, aiProvenance: withFieldStates(current.aiProvenance, names, state) } : current));
      onReviewed?.(names, state);
    },
  });
  const provenance = savedProvenance ? { ...savedProvenance, fields: decisions.fields } : null;
  const values = watch();
  const changedFields = new Set(provenance?.fields.filter((fact) => fieldMarkerState(fact, values[fact.field as keyof RiskUpdateInput], initial[fact.field as keyof RiskUpdateInput]) === 'changed').map((fact) => fact.field) ?? []);
  const markerState = (name: keyof RiskUpdateInput) => fieldMarkerState(provenance?.fields.find((fact) => fact.field === name), values[name], initial[name]);
  const markerId = (name: keyof RiskUpdateInput) => `risk-${risk?.documentId ?? 'new'}-${name}-ai-marker`;
  /* 12-UI-SPEC §3.4 and §3.5: the notes a proposed pre-filled value or treatment action carries under its field. */
  const notes: Partial<Record<keyof RiskUpdateInput, string | null>> = {
    riskType: prefillNote('riskType', markerState('riskType') === 'proposed', values.riskType),
    dataClassification: prefillNote('dataClassification', markerState('dataClassification') === 'proposed', values.dataClassification, options.relationLabels[risk?.informationAssetImpacted ?? ''] ?? options.requestAssets.find((item) => item.documentId === risk?.informationAssetImpacted)?.name),
    treatmentAction: treatmentActionNote(markerState('treatmentAction') === 'proposed', values.treatmentAction, values.residualRating, provenance?.adjustments ?? []),
  };
  const noteId = (name: keyof RiskUpdateInput) => `risk-${risk?.documentId ?? 'new'}-${name}-note`;
  /* The field's description: its marker, then its note (walk D13(c)), then its error. */
  const adviceHintId = `risk-${risk?.documentId ?? 'new'}-treatmentPlan-hint`;
  const describedBy = (name: keyof RiskUpdateInput, error?: string) => [
    provenance?.fields.some((fact) => fact.field === name) ? markerId(name) : null,
    notes[name] ? noteId(name) : null,
    name === 'treatmentPlan' ? adviceHintId : null,
    error ? `${name}-error` : null,
  ].filter(Boolean).join(' ') || undefined;
  const citations = (name: keyof RiskUpdateInput, label: string) => {
    const sources = provenance?.fields.find((fact) => fact.field === name)?.sources;
    return sources ? <AiCitations fieldLabel={label} requestId={requestId ?? ''} sources={sources} /> : null;
  };
  /*
   * WC-07: the contest marker is its own slot, keyed by the served target field, so a field with no AI marker (the owners,
   * the approver, the dates) carries one too. A composite target (`inherentRating`, `residualRating`) covers its likelihood,
   * consequence and rationale, and its one marker sits beside its rating's label, the field the served key names.
   */
  const contestSlot = (field: string): ReactNode => contestMarker?.(field) ?? null;
  const marker = (name: keyof RiskUpdateInput, label: string) => (
    <>
      <AiFieldMarker field={name} id={markerId(name)} label={label} onConfirm={() => decisions.confirm(name)} pending={decisions.pendingFields.has(name)} state={markerState(name)} />
      {contestSlot(name)}
    </>
  );
  const confirmation = useRecordSaveStatus(watch, addedAt);
  /* §7 (D-17, amended 2026-10-16): Phase 10's leave guard asks before leaving a new Risk's typed values, kept nowhere else. */
  const typedNew = mode === 'create' && holdsInput(values);
  useLeaveGuard(typedNew, 'waiting', newRiskLeaveCopy);
  useEffect(() => {
    if (mode === 'create') onHoldsInput?.(typedNew);
  }, [typedNew]);
  const systemErrorId = useId();
  const assetErrorId = useId();
  // The chosen system and asset keep their names when they are not on the current search page (D-30).
  const [selectedSystem, setSelectedSystem] = useState<RelationPickerItem | null>(() => selectedRelationItem(risk?.informationSystemImpacted ?? draft?.values.informationSystemImpacted, options.requestSystems, options.relationLabels));
  const [selectedAsset, setSelectedAsset] = useState<RelationPickerItem | null>(() => selectedRelationItem(risk?.informationAssetImpacted ?? draft?.values.informationAssetImpacted, options.requestAssets, options.relationLabels));
  const chooseRelation = (field: RelationField, item: RelationPickerItem | null) => {
    if (field === 'informationSystemImpacted') setSelectedSystem(item);
    else setSelectedAsset(item);
    setValue(field, item?.documentId ?? null, { shouldDirty: true });
    clearErrors(field);
    if (item) onRelationChosen?.(item);
  };
  const [selectedOwners, setSelectedOwners] = useState<Record<string, ActiveUser>>(() => Object.fromEntries([...options.users, ...(draft?.owners ?? [])].map((owner) => [owner.documentId, owner])));
  useEffect(() => {
    setSelectedOwners((current) => ({ ...Object.fromEntries(options.users.map((owner) => [owner.documentId, owner])), ...current }));
  }, [options.users]);
  const selectedRiskOwner = selectedOwners[watch('riskOwner') ?? ''] ?? null;
  const selectedTreatmentOwner = selectedOwners[watch('treatmentOwner') ?? ''] ?? null;
  /*
   * §2.6: changing the residual rating to one the served appetite gives no executive approver (22-26; WD-11) while an
   * approver is named says the save clears them; a newly chosen approver is left out of that save, which Strapi would
   * refuse for that rating (WA-10).
   */
  const lowered = values.residualRating !== initial.residualRating && Boolean(values.residualRating) && !(approver?.neededAt ?? []).includes(values.residualRating ?? '');
  const lowersBelowHigh = mode === 'edit' && savedApprover !== null && lowered;
  const approverChanged = Boolean(approver?.required) && !lowered && (chosenApprover?.documentId ?? null) !== (savedApprover?.documentId ?? null);
  /* Unsaved: a field, or the executive approver (WA-06), differs from the Risk as last saved, as Save risk would send it. */
  const unsaved = mode === 'edit' && (approverChanged || Object.keys(changedWritableValues(riskWritableFields, normalizeEmptyValues(values), initial)).length > 0);
  useEffect(() => {
    onUnsavedChange?.(unsaved);
  }, [unsaved]);
  const chooseOwner = (field: 'riskOwner' | 'treatmentOwner', owner: ActiveUser | null) => {
    if (owner) setSelectedOwners((current) => ({ ...current, [owner.documentId]: owner }));
    setValue(field, owner?.documentId ?? null, { shouldDirty: true });
  };

  /*
   * 16-UI-SPEC §5.2 (12 §6): a newer Risk from the page, such as one an AI change confirmed, updates the fields the analyst
   * has not changed, in place and without a remount; a field holding an unsaved value keeps it (D-36, no lost input).
   * Without this the form would still show, and the next save would send back, the value the Risk held before.
   */
  const baseline = useRef(initial);
  useEffect(() => {
    const previous = baseline.current;
    const next = selectedValues(savedRisk);
    baseline.current = next;
    if (mode !== 'edit') return;
    const current = normalizeEmptyValues(form.getValues());
    for (const field of riskWritableFields) {
      if (Object.is(next[field], previous[field])) continue;
      /*
       * WR-01: a field holding an unsaved value keeps the value it was edited from as its base. A field that now reads as
       * served (the analyst's own save, or the same value) holds nothing unsaved and needs no base.
       */
      if (!Object.is(current[field], previous[field])) {
        if (!Object.is(current[field], next[field])) keepEditedFrom(field, previous[field]);
        continue;
      }
      setValue(field, next[field] as never);
      if (field === 'informationSystemImpacted') setSelectedSystem(selectedRelationItem(next[field], options.requestSystems, options.relationLabels));
      if (field === 'informationAssetImpacted') setSelectedAsset(selectedRelationItem(next[field], options.requestAssets, options.relationLabels));
    }
  }, [savedRisk]);

  /* §7 (UI-D28): an Undo of a discard reopens the form with focus in its first field. */
  useEffect(() => {
    if (focusFirstField) formRef.current?.querySelector<HTMLElement>('input, textarea, select')?.focus();
  }, []);

  /* §7: the form closes at once; what it holds goes back to the page for Undo, and an untouched form closes silently. */
  function discard() {
    const held = normalizeEmptyValues(form.getValues());
    const typed = holdsInput(held);
    const owners = Object.values(selectedOwners).filter((owner) => owner.documentId === held.riskOwner || owner.documentId === held.treatmentOwner);
    onDiscard?.(typed ? { values: held, owners } : null);
  }

  async function submit(values: RiskUpdateInput) {
    setFormError(null);
    confirmation.clear();
    setApproverCleared(false);
    const formValues = normalizeEmptyValues(values);
    const normalized = withExemptionReviewInstant(formValues);
    const changed = mode === 'create' ? normalized : withExemptionReviewInstant(changedWritableValues(riskWritableFields, formValues, initial));
    /* §2.6: a changed approver is saved with the Risk; a save that lowers the rating below High clears it on the server. */
    /* D-22: an override reason the picker set is saved with its stage, under its own field. */
    const reasonChanges: Record<string, string | null> = {};
    if (scale) {
      const saved = reasonsOf(savedRisk);
      for (const stage of ['inherent', 'residual'] as const) if ((reasons[stage] ?? null) !== (saved[stage] ?? null)) reasonChanges[RATING_STAGE_FIELDS[stage].overrideReason] = reasons[stage];
    }
    const withReasons = { ...changed, ...reasonChanges };
    const submitted: RiskSaveInput = approverChanged ? { ...withReasons, executiveApprover: chosenApprover?.documentId ?? null } : withReasons;
    const clears = lowersBelowHigh && 'residualRating' in submitted;
    if (mode === 'edit' && Object.keys(submitted).length === 0) {
      confirmation.note('No changes to save.');
      return;
    }
    setConflicts({});
    /*
     * D-14 (18-06's PATCH): each changed field's base, the value it was edited from, normalised as stored (text trimmed,
     * blank as null, a relation by id); a field kept or taken after a conflict carries the newer value as its base.
     */
    const savedFacts = savedRisk as unknown as Readonly<Record<string, unknown>> | undefined;
    const baseOf = (field: string): ServedCellValue => {
      if (field in rebased) return rebased[field] ?? null;
      const value = field in editedFrom ? editedFrom[field] : field === 'executiveApprover' ? savedApprover?.documentId ?? null : field in initial ? initial[field as keyof RiskUpdateInput] : savedFacts?.[field];
      if (typeof value === 'string') return value.trim() === '' ? null : value.trim();
      return typeof value === 'number' || typeof value === 'boolean' ? value : null;
    };
    const bases = Object.fromEntries(Object.keys(submitted).map((field) => [field, baseOf(field)]));
    const result = mode === 'create'
      ? await createRiskAction({ assessmentId, values: submitted })
      : await updateRiskAction({
        assessmentId,
        riskId: risk?.documentId,
        values: submitted,
        bases,
        ...(approverChanged && chosenApprover ? { approverName: chosenApprover.displayName, riskNumber: risk?.riskNumber ?? null } : {}),
      });

    if (!result.ok) {
      for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) {
        const message = messages?.[0];
        if (message && riskWritableFields.includes(field as keyof RiskUpdateInput)) {
          setError(field as keyof RiskUpdateInput, { message });
        }
      }
      setFormError(result.formError);
      /* 22-22 (§12 AA3): the type was retired after the form loaded; the field names it and keeps the choice. */
      if (result.reason === 'RISK_TYPE_RETIRED') {
        const chosen = typeof submitted.riskType === 'string' ? submitted.riskType : null;
        const message = riskTypeRetiredMessage(chosen ? riskTypeChoices.find((type) => type.documentId === chosen)?.name : null);
        setError('riskType', { message });
        setFormError(message);
      }
      if (result.reason === 'RISK_WITHDRAWN') onRiskWithdrawn?.();
      /* §3.5 (X-56): every edit stays, and each stale field says whose newer value it meets. */
      if (result.reason === 'RISK_CHANGES_CONFLICT') {
        setConflicts(Object.fromEntries((result.conflicts ?? []).map((conflict) => [conflict.field, conflict])));
        onConflict?.();
      }
      return;
    }
    setRebased({});
    setEditedFrom({});
    // Confirmed only after an ok result, so a save that did not persist never reads as saved (T-10-54).
    if (mode === 'create') onCreated?.({ ...normalized, ...result.data } as EditableRisk);
    else {
      // Strapi answers with the Risk summary (riskSchema); the fields it does not serve hold what was just saved.
      const { riskNumber, riskStatement, inherentRating, residualRating } = result.data;
      const saved = { ...savedRisk, ...submitted, riskNumber, riskStatement, inherentRating, residualRating } as EditableRisk;
      // Phase 18 (D-22): Strapi writes each stage's rating, so it may answer with the derived one; the form takes it now,
      // before confirming, so the in-place sync below changes no field and the save stays confirmed.
      for (const field of ['inherentRating', 'residualRating'] as const) {
        if (!Object.is(form.getValues(field) ?? null, saved[field] ?? null)) setValue(field, saved[field] ?? null);
      }
      // D-21 (WR-302): Strapi marked each AI field this save changed `edited`, in the AI facts it holds now.
      const changedFields = Object.keys(submitted).filter((field) => field !== 'executiveApprover');
      setSavedRisk((current) => ({ ...saved, aiProvenance: current?.aiProvenance ? withFieldStates(current.aiProvenance, changedFields, 'edited') : current?.aiProvenance }));
      if (clears) {
        setSavedApprover(null);
        setChosenApprover(null);
        setApproverCleared(true);
      } else if (approverChanged) setSavedApprover(chosenApprover);
      confirmation.saved();
      onUpdated?.(saved, changedFields);
    }
  }

  /*
   * X-56: a value as the form shows it: a person, a record or a Risk Type by name, an empty one `Not set`. WR-08 (D-34): never
   * by its id; one the page has not named yet is null, and its line waits for the page's next read (onConflict).
   */
  const personName = (id: string): string | null => options.users.find((user) => user.documentId === id)?.displayName ?? selectedOwners[id]?.displayName
    ?? [chosenApprover, savedApprover, servedApprover].find((person) => person?.documentId === id)?.displayName ?? null;
  const shownValue = (field: string, value: unknown): string | null => {
    if (value === null || value === undefined || value === '') return 'Not set';
    const text = String(value);
    if (field === 'riskOwner' || field === 'treatmentOwner' || field === 'executiveApprover') return personName(text);
    if (field === 'informationSystemImpacted' || field === 'informationAssetImpacted') return options.relationLabels[text] ?? [...options.requestSystems, ...options.requestAssets].find((item) => item.documentId === text)?.name ?? null;
    if (field === 'riskType') return riskTypeOptions.find((type) => type.value === text)?.label ?? null;
    return text;
  };
  const zone = (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
    } catch {
      return null;
    }
  })();
  const reasonStage = (field: string): RatingStage | null => (field === RATING_STAGE_FIELDS.inherent.overrideReason ? 'inherent' : field === RATING_STAGE_FIELDS.residual.overrideReason ? 'residual' : null);
  /* §3.5: a stale field's line under it; `Keep mine` rebases the edit on the newer value, `Take theirs` drops it. */
  const conflictFor = (field: string): ReactNode => {
    const conflict = conflicts[field];
    if (!conflict) return null;
    const stage = reasonStage(field);
    const yours = stage ? reasons[stage] : field === 'executiveApprover' ? chosenApprover?.documentId ?? null : form.getValues(field as keyof RiskUpdateInput);
    const settle = (take: boolean) => {
      if (take && stage) setReasons((current) => ({ ...current, [stage]: typeof conflict.current === 'string' ? conflict.current : null }));
      else if (take && field === 'executiveApprover') {
        /* WR-07 (R15): Take theirs takes their approver, so the pick matches the newer saved one and the next save sends none. */
        const theirs = typeof conflict.current === 'string' ? { documentId: conflict.current, displayName: personName(conflict.current) ?? '' } : null;
        setChosenApprover(theirs);
        setSavedApprover(theirs);
      } else if (take) setValue(field as keyof RiskUpdateInput, (conflict.current ?? null) as never, { shouldDirty: true });
      setRebased((current) => ({ ...current, [field]: conflict.current }));
      setConflicts((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== field)));
    };
    const yoursShown = shownValue(field, yours);
    const theirsShown = shownValue(field, conflict.current);
    return (
      <FieldConflict
        line={yoursShown !== null && theirsShown !== null ? conflictCellLine({ yours: yoursShown, theirs: theirsShown, changedBy: conflict.changedBy?.displayName ?? null, at: formatInstant(conflict.changedAt, { zone, style: 'date-time' }) }) : null}
        onKeep={() => settle(false)}
        onTake={() => settle(true)}
      />
    );
  };
  /* §4.1: Apply rating writes the stage's three fields as one change, and its override's reason. */
  const applyStage = (stage: RatingStage) => (write: Readonly<Record<string, string | null>>) => {
    const fields = RATING_STAGE_FIELDS[stage];
    for (const [field, value] of Object.entries(write)) {
      if (field === fields.overrideReason) setReasons((current) => ({ ...current, [stage]: value }));
      else setValue(field as keyof RiskUpdateInput, value as never, { shouldDirty: true });
    }
    if (!(fields.overrideReason in write)) setReasons((current) => ({ ...current, [stage]: null }));
  };
  const stageField = (stage: RatingStage, picked: ServedScale) => {
    const fields = RATING_STAGE_FIELDS[stage];
    const text = (value: unknown) => (typeof value === 'string' && value.trim() !== '' ? value : null);
    return (
      <StageRatingField
        after={<>{[fields.likelihood, fields.consequence, fields.rating, fields.overrideReason].map((field) => <div key={field}>{conflictFor(field)}</div>)}{stage === 'residual' && lowersBelowHigh ? <ExecutiveApproverClearingLine approver={savedApprover} neededAt={approver?.neededAt ?? []} rating={values.residualRating} /> : null}</>}
        current={{ likelihood: text(values[fields.likelihood as keyof RiskUpdateInput]), consequence: text(values[fields.consequence as keyof RiskUpdateInput]), rating: text(values[fields.rating as keyof RiskUpdateInput]), reason: reasons[stage] }}
        key={stage}
        marker={marker(fields.rating as keyof RiskUpdateInput, `${STAGE_LABELS[stage]} rating`)}
        onApply={applyStage(stage)}
        riskNumber={risk?.riskNumber ?? ''}
        scale={picked}
        stage={stage}
      />
    );
  };
  const heldTitle = heldBy ? `${heldBy.count} unsaved table ${heldBy.count === 1 ? 'change' : 'changes'} to ${risk?.riskNumber ?? ''}` : '';

  return (
    <form className="grid min-w-0 gap-6" noValidate onSubmit={handleSubmit(submit)} ref={formRef}>
      <AiReviewBar changedFields={changedFields} onConfirmRemaining={decisions.confirmRemaining} pending={decisions.isPending} place={{ kind: 'risk', number: risk?.riskNumber ?? '' }} provenance={provenance} />
      {provenance ? <AiUncitedClaims claims={provenance.uncitedClaims} reviewOutstanding={provenance.fields.some((fact) => fact.state === 'proposed')} riskNumber={risk?.riskNumber ?? ''} /> : null}
      {formError ? <Alert variant="destructive"><AlertTitle>Risk not saved</AlertTitle><AlertDescription>{formError}</AlertDescription></Alert> : null}
      {/* §6 (D-16; UI-D14): the table's unsaved changes to this risk hold the form; nothing is merged silently. */}
      {heldBy ? (
        <Alert>
          <InfoIcon aria-hidden="true" />
          <AlertTitle>{heldTitle}</AlertTitle>
          <AlertDescription>
            <p>Save or discard them to edit this risk here.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button onClick={heldBy.save} size="sm" type="button">Save changes</Button>
              <Button onClick={heldBy.discard} size="sm" type="button" variant="outline">{`Discard changes to ${risk?.riskNumber ?? ''}`}</Button>
            </div>
          </AlertDescription>
        </Alert>
      ) : null}
      <fieldset className="contents" disabled={heldBy !== null}>
      <div className="grid gap-5 md:grid-cols-2">
        {textFields.filter(([name]) => !(scale && SCALE_FIELDS.has(name))).map(([name, label, multiline]) => (
          <div className={multiline ? 'grid gap-2 md:col-span-2' : 'grid gap-2'} key={name}>
            <div className="flex flex-wrap items-center gap-2"><label className="text-sm font-medium" htmlFor={`risk-${risk?.documentId ?? 'new'}-${name}`}>{label}</label>{marker(name, label)}</div>
            {multiline
              ? <Textarea aria-describedby={describedBy(name, formState.errors[name]?.message)} aria-invalid={Boolean(formState.errors[name])} id={`risk-${risk?.documentId ?? 'new'}-${name}`} {...register(name)} />
              : <Input aria-describedby={describedBy(name, formState.errors[name]?.message)} aria-invalid={Boolean(formState.errors[name])} id={`risk-${risk?.documentId ?? 'new'}-${name}`} {...register(name)} />}
            {name === 'treatmentPlan' ? <p className="text-xs text-foreground-secondary" id={adviceHintId}>{ADVICE_HINT}</p> : null}
            <FieldError id={`${name}-error`} message={formState.errors[name]?.message} />
            {conflictFor(name)}
            {citations(name, label)}
          </div>
        ))}
        <div className="grid gap-1"><SelectField idPrefix={`risk-${risk?.documentId ?? 'new'}`} describedBy={describedBy('riskType', formState.errors.riskType?.message)} error={formState.errors.riskType?.message} label="Risk type" marker={marker('riskType', 'Risk type')} name="riskType" options={riskTypeOptions} register={register} /><FieldHint id={noteId('riskType')} text={notes.riskType ?? null} />{conflictFor('riskType')}</div>
        {approver?.required ? (
          <div><ExecutiveApproverField labelSuffix={contestSlot('executiveApprover')} notEligible={approver.notEligibleFor([values.riskOwner ?? null])} onValueChange={setChosenApprover} searchOwners={searchOwners} value={chosenApprover} {...(approver.suggested ? { suggested: approver.suggested } : {})} />{conflictFor('executiveApprover')}</div>
        ) : null}
        <div><OwnerCombobox errorId="riskOwner-error" invalid={Boolean(formState.errors.riskOwner)} label="Risk owner" labelSuffix={contestSlot('riskOwner')} onValueChange={(owner) => chooseOwner('riskOwner', owner)} searchOwners={searchOwners} value={selectedRiskOwner} {...(options.ownerSuggestions ? { hint: OWNER_PICKER_HINT, selectedLabel: 'risk owner', suggested: options.ownerSuggestions } : {})} {...(options.ownerNotEligible ? { notEligible: options.ownerNotEligible } : {})} /><FieldError id="riskOwner-error" message={formState.errors.riskOwner?.message} />{conflictFor('riskOwner')}</div>
        <div className="grid min-w-0 gap-2">
          <RelationPicker
            descriptionId={provenance?.fields.some((fact) => fact.field === 'informationSystemImpacted') ? markerId('informationSystemImpacted') : undefined}
            errorId={systemErrorId}
            hint="Search by name. Systems selected on the request come first."
            invalid={Boolean(formState.errors.informationSystemImpacted)}
            label="Information system impacted"
            labelSuffix={marker('informationSystemImpacted', 'Information system impacted')}
            noMatchText="No matching information systems. Try another name."
            noun="system"
            nounPlural="information systems"
            onValueChange={(item) => chooseRelation('informationSystemImpacted', item)}
            otherGroupLabel="Other information systems"
            pageSize={inventoryPickerPageSize}
            search={options.searchSystems}
            searchingText="Searching information systems…"
            suggested={requestRelationGroup(options.requestSystems)}
            value={selectedSystem}
          />
          <FieldError id={systemErrorId} message={formState.errors.informationSystemImpacted?.message} />
          {conflictFor('informationSystemImpacted')}
        </div>
        <div className="grid min-w-0 gap-2">
          <RelationPicker
            descriptionId={provenance?.fields.some((fact) => fact.field === 'informationAssetImpacted') ? markerId('informationAssetImpacted') : undefined}
            errorId={assetErrorId}
            hint="Search by name. Assets selected on the request come first."
            invalid={Boolean(formState.errors.informationAssetImpacted)}
            label="Information asset impacted"
            labelSuffix={marker('informationAssetImpacted', 'Information asset impacted')}
            noMatchText="No matching information assets. Try another name."
            noun="asset"
            nounPlural="information assets"
            onValueChange={(item) => chooseRelation('informationAssetImpacted', item)}
            otherGroupLabel="Other information assets"
            pageSize={inventoryPickerPageSize}
            search={options.searchAssets}
            searchingText="Searching information assets…"
            suggested={requestRelationGroup(options.requestAssets)}
            value={selectedAsset}
          />
          <FieldError id={assetErrorId} message={formState.errors.informationAssetImpacted?.message} />
          {conflictFor('informationAssetImpacted')}
        </div>
        {scale ? (['inherent', 'residual'] as const).map((stage) => stageField(stage, scale)) : null}
        {choiceFields.filter(([name]) => !(scale && SCALE_FIELDS.has(name))).map(([name, label, choices]) => (
          <div className="grid gap-1" key={name}>
            <SelectField idPrefix={`risk-${risk?.documentId ?? 'new'}`} describedBy={describedBy(name, formState.errors[name]?.message)} error={formState.errors[name]?.message} label={label} marker={marker(name, label)} name={name} options={choices.map((value) => ({ value, label: value }))} register={register} />
            <FieldHint id={noteId(name)} text={notes[name] ?? null} />
            {conflictFor(name)}
            {name === 'residualRating' && lowersBelowHigh ? <ExecutiveApproverClearingLine approver={savedApprover} neededAt={approver?.neededAt ?? []} rating={values.residualRating} /> : null}
          </div>
        ))}
        {/* §2.6 (D-20; Pitfall 17): the analyst's treatment is a recommendation, never `Accept`; its AI marker and note stay. */}
        <div className="grid gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl<RecommendationValue>
              describedBy={describedBy('treatmentAction', formState.errors.treatmentAction?.message)}
              label="Recommended treatment"
              onValueChange={(value) => setValue('treatmentAction', value === '' ? null : value, { shouldDirty: true })}
              options={recommendationOptions}
              stackBelowMd
              value={watch('treatmentAction') ?? ''}
            />
            {marker('treatmentAction', 'Recommended treatment')}
          </div>
          <FieldHint id={noteId('treatmentAction')} text={notes.treatmentAction ?? null} />
          <FieldError id="treatmentAction-error" message={formState.errors.treatmentAction?.message} />
          {conflictFor('treatmentAction')}
        </div>
        {dateFields.map(([name, label]) => (
          /* WC-07: a date's contest marker sits beside its label, outside it, so the label names only the date input. */
          contestSlot(name) ? (
            <div className="grid gap-2" key={name}><div className="flex flex-wrap items-center gap-2"><label className="text-sm font-medium" htmlFor={`risk-${risk?.documentId ?? 'new'}-${name}`}>{label}</label>{contestSlot(name)}</div><Input aria-describedby={formState.errors[name] ? `${name}-error` : undefined} aria-invalid={Boolean(formState.errors[name])} id={`risk-${risk?.documentId ?? 'new'}-${name}`} type="date" {...register(name)} /><FieldError id={`${name}-error`} message={formState.errors[name]?.message} />{conflictFor(name)}</div>
          ) : <label className="grid gap-2" key={name}><span className="text-sm font-medium">{label}</span><Input aria-describedby={formState.errors[name] ? `${name}-error` : undefined} aria-invalid={Boolean(formState.errors[name])} type="date" {...register(name)} /><FieldError id={`${name}-error`} message={formState.errors[name]?.message} />{conflictFor(name)}</label>
        ))}
        {/* §2.6 (D-44): no Exemption or Exemption review date before release; the released card shows them read-only. */}
        <div><OwnerCombobox errorId="treatmentOwner-error" invalid={Boolean(formState.errors.treatmentOwner)} label="Suggested treatment owner (optional)" labelSuffix={contestSlot('treatmentOwner')} onValueChange={(owner) => chooseOwner('treatmentOwner', owner)} searchOwners={searchOwners} value={selectedTreatmentOwner} /><FieldError id="treatmentOwner-error" message={formState.errors.treatmentOwner?.message} />{conflictFor('treatmentOwner')}</div>
      </div>
      {/* X-1: the confirmation sits beside Save from 640px and below it on a phone. */}
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:flex-wrap sm:items-center" data-slot="form-actions">
        <Button disabled={formState.isSubmitting} type="submit">{formState.isSubmitting ? 'Saving risk…' : mode === 'create' ? 'Add risk' : 'Save risk'}</Button>
        {mode === 'create' && onDiscard ? <Button data-print="hidden" disabled={formState.isSubmitting} onClick={discard} type="button" variant="ghost">Discard new risk</Button> : null}
        <SaveStatus savedLabel={(time) => (confirmation.verb === 'added' ? <>Risk added at {time}</> : <>Risk saved at {time}{approverCleared ? ' Executive approver cleared.' : null}</>)} status={confirmation.status} />
      </div>
      </fieldset>
    </form>
  );
}

/* §4.1: the fields a stage's matrix sets, which the form then does not offer as typed fields. */
const SCALE_FIELDS: ReadonlySet<string> = new Set(['inherentLikelihood', 'highestInherentConsequence', 'inherentRating', 'residualLikelihood', 'highestResidualConsequence', 'residualRating']);
const STAGE_LABELS: Readonly<Record<RatingStage, string>> = { inherent: 'Inherent', residual: 'Residual' };
const isRating = (value: string | null): value is 'Low' | 'Moderate' | 'High' | 'Critical' => value === 'Low' || value === 'Moderate' || value === 'High' || value === 'Critical';

/*
 * §4.1 (X-57): a stage's rating, read as §4.3 reads it, on a trigger named by the picker's title; pressed, the picker
 * opens under it and `Apply rating` writes the stage's likelihood, consequence and rating (and an override's reason).
 */
function StageRatingField({ after, current, marker, onApply, riskNumber, scale, stage }: {
  after: ReactNode;
  current: { likelihood: string | null; consequence: string | null; rating: string | null; reason: string | null };
  marker: ReactNode;
  onApply: (write: Readonly<Record<string, string | null>>) => void;
  riskNumber: string;
  scale: ServedScale;
  stage: RatingStage;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const reading = ratingReading(scale, { ...current, released: false });
  const title = `${STAGE_LABELS[stage]} rating for ${riskNumber}`;
  const close = () => {
    setOpen(false);
    requestAnimationFrame(() => trigger.current?.focus());
  };
  return (
    <div className="grid min-w-0 gap-2 md:col-span-2">
      <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-medium">{`${STAGE_LABELS[stage]} rating`}</span>{marker}</div>
      {/* Named by its content, the picker's title first, so the visible reading is part of its name (WCAG 2.5.3). */}
      <Button aria-expanded={open} className="h-auto min-h-9 justify-start gap-2 whitespace-normal py-2 text-left" onClick={() => setOpen((shown) => !shown)} ref={trigger} type="button" variant="outline">
        <span className="sr-only">{`${title}:`}</span>{' '}
        {isRating(reading.value) ? <><RiskRatingBadge rating={reading.value} />{' '}</> : null}
        <span className="text-sm text-foreground-secondary">{reading.line}</span>
      </Button>
      {open ? (
        <div className="min-w-0 overflow-x-auto rounded-lg border border-border p-3">
          <MatrixPickerPanel current={current} onApply={(write) => { onApply(write); close(); }} onCancel={close} riskNumber={riskNumber} scale={scale} stage={stage} />
        </div>
      ) : null}
      {after}
    </div>
  );
}

/* §3.5 (X-56): a stale field's line under it, `Keep mine` and `Take theirs`. */
/* WR-08: a line whose person or record is not named yet waits as a skeleton (no words, no id) until the page's read names it. */
function FieldConflict({ line, onKeep, onTake }: { line: string | null; onKeep: () => void; onTake: () => void }) {
  return (
    <div className="grid gap-2 rounded-md border border-warning-border bg-warning-subtle p-2" data-slot="field-conflict">
      {line === null ? <Skeleton aria-hidden="true" className="h-4 w-full" /> : <p className="text-sm text-foreground">{line}</p>}
      <div className="flex flex-wrap gap-2">
        <Button className="rounded-full" onClick={onKeep} size="sm" type="button" variant="outline">Keep mine</Button>
        <Button className="rounded-full" onClick={onTake} size="sm" type="button" variant="outline">Take theirs</Button>
      </div>
    </div>
  );
}

type SelectName = 'riskType' | 'dataClassification' | 'inherentRating' | 'residualRating' | 'controlEffectiveness'
  | 'riskVelocity' | 'treatmentAction' | 'treatmentStatus';

function SelectField({ describedBy, error, idPrefix, label, marker, name, options, register }: {
  describedBy?: string;
  error?: string;
  /** Unique per Risk form, so each label names its own select when several Risks are on the page. */
  idPrefix: string;
  label: string;
  marker?: ReactNode;
  name: SelectName;
  options: readonly { value: string; label: string }[];
  register: ReturnType<typeof useForm<RiskUpdateInput>>['register'];
}) {
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2"><label className="text-sm font-medium" htmlFor={`${idPrefix}-${name}`}>{label}</label>{marker}</div>
      <select aria-describedby={describedBy ?? (error ? `${name}-error` : undefined)} aria-invalid={Boolean(error)} className="h-9 min-w-0 rounded-md border border-input bg-surface px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring" id={`${idPrefix}-${name}`} {...register(name)}>
        <option value="">Not specified</option>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      <FieldError id={`${name}-error`} message={error} />
    </div>
  );
}

/* A note the field's description names (walk D13(c)), so a screen reader hears it with the marker. */
function FieldHint({ id, text }: { id: string; text: string | null }) {
  return text ? <p className="text-xs text-foreground-secondary" id={id}>{text}</p> : null;
}

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? <span className="flex items-start gap-1 text-sm text-destructive" id={id}><AlertCircleIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />{message}</span> : null;
}
