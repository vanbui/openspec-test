import type { LucideIcon } from 'lucide-react';
import {
  ArchiveIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  CircleDotIcon,
  CircleIcon,
  ClipboardListIcon,
  ClipboardPenLineIcon,
  Clock3Icon,
  ClockAlertIcon,
  FilePenLineIcon,
  FileWarningIcon,
  LockKeyholeIcon,
  SearchCheckIcon,
  SendIcon,
  SparklesIcon,
  UnlinkIcon,
  HistoryIcon,
} from 'lucide-react';
import type { VariantProps } from 'class-variance-authority';

import { Badge, type badgeVariants } from '@/components/ui/badge';
import type { AssessmentStage, AssessmentStatus } from '@/features/assessments/assessment-schema';
import type { RequestAttachment } from '@/features/attachments/attachments-schema';
import type { QuestionnaireStatus as QuestionnaireServedState } from '@/features/questionnaires/questionnaire-service';
import type { RequestStatus } from '@/features/requests/request-domain';
import type { riskRegisterTreatmentStatuses } from '@/features/risks/risk-schema';
import { cn } from '@/lib/utils';

/**
 * What a status tone means, whatever the record type (direction section 4 Status & risk badges, Tone
 * vocabulary): neutral is not yet started or terminal, info is work in progress with or waiting on the
 * Requestor, warning is work waiting on a Security Analyst, success is submitted, approved or released,
 * danger is a recorded overdue state.
 */
export type StatusTone = 'neutral' | 'info' | 'warning' | 'success' | 'danger';

export type { AssessmentStatus, QuestionnaireServedState, RequestStatus };
/** The served questionnaire state plus the release fact: an unreleased questionnaire is in analyst review. */
export type QuestionnaireStatusValue = 'analyst-review' | QuestionnaireServedState;
/** `CsrmTreatmentStatus`, displayed verbatim. */
export type TreatmentStatus = (typeof riskRegisterTreatmentStatuses)[number];

type StatusValues = {
  request: RequestStatus;
  assessment: AssessmentStatus;
  questionnaire: QuestionnaireStatusValue;
  treatment: TreatmentStatus;
  aiReview: 'proposed' | 'uncited' | 'stale';
  risk: 'withdrawn';
  /* Phase 22 (22-UI-SPEC §4.2, §7.1; X-77): a reference entry, such as a list entry or a Risk Type, no longer offered. */
  referenceEntry: 'retired';
  attachment: RequestAttachment['state'];
  stage: AssessmentStage;
  response: 'requested' | 'draft' | 'submitted' | 'not-submitted';
  proposal: 'undecided';
  aiCitation: 'uncited';
  /* Phase 17.1 (17.1-UI-SPEC §1, X-42): the review's currency, the peer approval, a risk's decision state and the viewer's. */
  review: 'not-reviewed' | 'current' | 'withdrawn' | 'reviewed-before-reassignment' | 'reviewed-before-recall';
  peerApproval: 'not-asked' | 'asked' | 'approved';
  decisionState: 'awaiting-owner' | 'awaiting-executive' | 'decided';
  viewerDecisionState: 'awaiting-your-decision' | 'awaiting-your-approval' | 'awaiting-your-exception-decision';
  /* Phase 17.2 (17.2-UI-SPEC §1, X-48): a contest point's status, and the one round outcome that takes a badge. */
  contestPoint: 'open' | 'answered' | 'resolved' | 'withdrawn';
  acceptanceRoundOutcome: 'returned';
};
export type StatusFamily = keyof StatusValues;
export type StatusValue<F extends StatusFamily> = StatusValues[F];

export type StatusPresentation = {
  icon: LucideIcon;
  label: string;
  tone: StatusTone;
};

/** The icons of the file states (14-UI-SPEC §3.4), by name: the attachments feature resolves them (IN-506). */
export type AttachmentStatusIconName = 'ShieldCheck' | 'ShieldEllipsis' | 'ShieldX' | 'FileX' | 'ArchiveX';

/**
 * The icons of the stage, response and proposal states (17-UI-SPEC §1), by name: the participation badge module
 * resolves them (17-15, IN-506's pattern).
 */
export type ParticipationStatusIconName =
  | 'EyeOff'
  | 'MessageSquareReply'
  | 'Hourglass'
  | 'CircleCheck'
  | 'CircleDashed'
  | 'FilePenLine'
  | 'CircleSlash'
  | 'Scale'
  /* Phase 17.1 (D-53; new decision 19): the stage awaiting-acceptance. */
  | 'Gavel'
  /* Phase 17.1 (D-53; new decision 20; X-42): the review, peer approval and decision states. */
  | 'BadgeCheck'
  | 'FileDiff'
  | 'BadgeAlert'
  | 'UserRoundSearch'
  | 'UsersRound'
  | 'CircleDot'
  | 'Stamp'
  | 'CircleCheckBig';

/**
 * The families whose icons are named: Phase 17's assessment stage, a participant's response and an undecided proposal,
 * and Phase 17.1's review, peer approval, decision state and the viewer's decision state (new decision 20), which render
 * on the participant and request routes, so they ship no icon component of their own (IN-506).
 */
export type ParticipationStatusFamily = 'stage' | 'response' | 'proposal' | 'review' | 'peerApproval' | 'decisionState' | 'viewerDecisionState';

/**
 * Phase 17.2 (17.2-UI-SPEC §1; X-48; 17.2-07): the contest point and round outcome icons, by name. The editor loads this
 * module statically, so the five icons live only in contest-status-badge.tsx, which resolves them (IN-506's pattern).
 */
export type ContestStatusIconName = 'MessageSquareWarning' | 'MessageSquareQuote' | 'MessageSquareCheck' | 'MessageSquareOff' | 'CornerDownLeft';
export type ContestStatusFamily = 'contestPoint' | 'acceptanceRoundOutcome';

/** A presentation whose icon is named rather than held, so this module ships no component for it (IN-506). */
export type NamedIconStatusPresentation<N extends string = AttachmentStatusIconName> = {
  iconName: N;
  label: string;
  tone: StatusTone;
};

/** The file and participation families name their icons; every other family holds its icon. */
type PresentationOf<F extends StatusFamily> = F extends 'attachment'
  ? NamedIconStatusPresentation
  : F extends ParticipationStatusFamily
    ? NamedIconStatusPresentation<ParticipationStatusIconName>
    : F extends ContestStatusFamily
      ? NamedIconStatusPresentation<ContestStatusIconName>
      : StatusPresentation;

type AnyStatusPresentation = StatusPresentation | NamedIconStatusPresentation<AttachmentStatusIconName | ParticipationStatusIconName | ContestStatusIconName>;

/*
 * Icons never repeat a severity shape (direction section 3.6) or an urgency icon (section 4 Urgency). A draft
 * is work in progress with the Requestor and a submitted request is submitted, so the two take the tones the
 * questionnaire's draft and submitted states take.
 */
const requestFamily = {
  draft: { icon: FilePenLineIcon, label: 'Draft', tone: 'info' },
  submitted: { icon: SendIcon, label: 'Submitted', tone: 'success' },
  'questionnaire-in-progress': { icon: ClipboardListIcon, label: 'Questionnaire in progress', tone: 'info' },
  'risk-assessment-drafted': { icon: FileWarningIcon, label: 'Risk assessment drafted', tone: 'warning' },
  'under-review': { icon: SearchCheckIcon, label: 'Under review', tone: 'warning' },
  approved: { icon: CircleCheckIcon, label: 'Released', tone: 'success' },
  closed: { icon: LockKeyholeIcon, label: 'Closed', tone: 'neutral' },
} satisfies Record<RequestStatus, StatusPresentation>;

/*
 * Both families label the stored value approved Released (CONTEXT.md, D-46): only the label changes, so the
 * stored value and the status=approved query value stay approved. Drafted and in review are analyst work.
 */
const assessmentFamily = {
  draft: { icon: CircleDashedIcon, label: 'Draft', tone: 'warning' },
  'in-review': { icon: CircleDotIcon, label: 'In review', tone: 'warning' },
  approved: { icon: CircleCheckIcon, label: 'Released', tone: 'success' },
  closed: { icon: LockKeyholeIcon, label: 'Closed', tone: 'neutral' },
} satisfies Record<AssessmentStatus, StatusPresentation>;

const questionnaireFamily = {
  'analyst-review': { icon: ClipboardPenLineIcon, label: 'Analyst review', tone: 'warning' },
  'not-started': { icon: CircleDashedIcon, label: 'Not started', tone: 'neutral' },
  draft: { icon: FilePenLineIcon, label: 'Draft', tone: 'info' },
  submitted: { icon: CircleCheckIcon, label: 'Submitted', tone: 'success' },
} satisfies Record<QuestionnaireStatusValue, StatusPresentation>;

const treatmentFamily = {
  'Not Started': { icon: CircleDashedIcon, label: 'Not started', tone: 'neutral' },
  'In Progress': { icon: Clock3Icon, label: 'In progress', tone: 'info' },
  Overdue: { icon: ClockAlertIcon, label: 'Overdue', tone: 'danger' },
  Complete: { icon: CircleCheckIcon, label: 'Complete', tone: 'success' },
} satisfies Record<TreatmentStatus, StatusPresentation>;

/*
 * A CSV import row's state lives in an import-only module of the Administration import feature (19-13; B4, B5), so
 * its six states and their icons never ship on a route that renders no import; it renders through PresentedStatusBadge.
 */

const aiReviewFamily = {
  proposed: { icon: SparklesIcon, label: 'AI proposed', tone: 'warning' },
  uncited: { icon: UnlinkIcon, label: 'No source cited', tone: 'warning' },
  /* Phase 15 (15-UI-SPEC §4.4; D-20): a proposal its question or questionnaire has moved past; Reject only. */
  stale: { icon: HistoryIcon, label: 'Changed since proposed', tone: 'warning' },
} satisfies Record<StatusValues['aiReview'], StatusPresentation>;

/*
 * A Risk's own state (16-UI-SPEC §6.4; X-27; S-14, D-46): a Risk a Security Analyst took out of its assessment without
 * deleting it. Neutral, because it waits on nobody while it stays withdrawn; the Archive icon and the word carry it. An
 * active Risk shows no badge.
 */
const riskFamily = {
  withdrawn: { icon: ArchiveIcon, label: 'Withdrawn', tone: 'neutral' },
} satisfies Record<StatusValues['risk'], StatusPresentation>;

/*
 * Phase 22 (X-77): a reference entry that stops being offered for new choices is retired, never deleted. Neutral with the
 * Archive icon, as withdrawn records read; an active entry shows no badge.
 */
const referenceEntryFamily = {
  retired: { icon: ArchiveIcon, label: 'Retired', tone: 'neutral' },
} satisfies Record<StatusValues['referenceEntry'], StatusPresentation>;

/*
 * A file's state (14-UI-SPEC §3.4; X-21). Every value is neutral, because none is work waiting on a person and none is
 * overdue (UI-D14): the icon and the words tell Blocked from Waiting for malware check, never a colour. `Available` is
 * in the mapping for completeness; an available file shows no badge.
 *
 * IN-506 (D-27, R-08-34): the labels and tones stay in this one mapping, but the icons are named, and the attachments
 * feature resolves them (AttachmentStatusBadge), so a route that renders a badge but no file, the assessment editor's
 * included, ships none of the five file icons.
 */
const attachmentFamily = {
  available: { iconName: 'ShieldCheck', label: 'Available', tone: 'neutral' },
  pending: { iconName: 'ShieldEllipsis', label: 'Waiting for malware check', tone: 'neutral' },
  blocked: { iconName: 'ShieldX', label: 'Blocked', tone: 'neutral' },
  unavailable: { iconName: 'FileX', label: 'File unavailable', tone: 'neutral' },
  removed: { iconName: 'ArchiveX', label: 'Removed', tone: 'neutral' },
} satisfies Record<StatusValues['attachment'], NamedIconStatusPresentation>;

/*
 * Phase 17's three participation families name their icons, as the file family does (17-15; IN-506's pattern; the
 * pilot's batch B route-budget ruling): no product surface rendered them when they were added, yet every route with a
 * badge carried their five own icons. The labels and tones stay here; ParticipationStatusBadge
 * (participation-status-badge.tsx) resolves the names, so only a route that renders one of these badges carries them.
 */

/*
 * Phase 17 (17-UI-SPEC §1; X-39; D-05, D-06): the assessment's derived stage, never stored. Not shared renders only on
 * analyst surfaces; released for response waits on the Requestor and the risk owners (info), with the Security Analyst
 * waits on the analyst (warning). Phase 17.1 adds `awaiting-acceptance` here (the G-13 seam), and Phase 19's label
 * vocabulary holds the same labels (its parity test).
 */
const stageFamily = {
  'not-shared': { iconName: 'EyeOff', label: 'Not shared', tone: 'neutral' },
  'released-for-response': { iconName: 'MessageSquareReply', label: 'Released for response', tone: 'info' },
  'with-security-analyst': { iconName: 'Hourglass', label: 'With the Security Analyst', tone: 'warning' },
  released: { iconName: 'CircleCheck', label: 'Released', tone: 'success' },
  // Phase 17.1 (D-47, D-53; 17.1-UI-SPEC §1): while an acceptance round is open.
  'awaiting-acceptance': { iconName: 'Gavel', label: 'Awaiting acceptance', tone: 'info' },
} satisfies Record<StatusValues['stage'], NamedIconStatusPresentation<ParticipationStatusIconName>>;

/* Phase 17 (§1): a participant's response in a round. */
const responseFamily = {
  requested: { iconName: 'CircleDashed', label: 'Not started', tone: 'neutral' },
  draft: { iconName: 'FilePenLine', label: 'Draft', tone: 'info' },
  submitted: { iconName: 'CircleCheck', label: 'Submitted', tone: 'success' },
  'not-submitted': { iconName: 'CircleSlash', label: 'Not submitted', tone: 'neutral' },
} satisfies Record<StatusValues['response'], NamedIconStatusPresentation<ParticipationStatusIconName>>;

/* Phase 17 (§1): a proposed control or owner the analyst has not decided; a decided one shows a provenance note instead. */
const proposalFamily = {
  undecided: { iconName: 'Scale', label: 'Awaiting decision', tone: 'warning' },
} satisfies Record<StatusValues['proposal'], NamedIconStatusPresentation<ParticipationStatusIconName>>;

/*
 * Phase 17.1 (17.1-UI-SPEC §1, X-42; D-08, D-09, D-53): the review's currency. A review recorded before a reassignment
 * or a recalled round no longer counts, and both read Review needed again; the reason is a line beside the badge.
 */
const reviewFamily = {
  'not-reviewed': { iconName: 'CircleDashed', label: 'Not reviewed', tone: 'neutral' },
  current: { iconName: 'BadgeCheck', label: 'Reviewed', tone: 'success' },
  withdrawn: { iconName: 'FileDiff', label: 'Changed since review', tone: 'warning' },
  'reviewed-before-reassignment': { iconName: 'BadgeAlert', label: 'Review needed again', tone: 'warning' },
  'reviewed-before-recall': { iconName: 'BadgeAlert', label: 'Review needed again', tone: 'warning' },
} satisfies Record<StatusValues['review'], NamedIconStatusPresentation<ParticipationStatusIconName>>;

/* Phase 17.1 (§1; D-11 to D-14): the peer approval; `not-required` has no badge (§2.3's line instead). */
const peerApprovalFamily = {
  'not-asked': { iconName: 'UserRoundSearch', label: 'Peer approval needed', tone: 'warning' },
  asked: { iconName: 'Hourglass', label: 'Awaiting peer approval', tone: 'warning' },
  approved: { iconName: 'UsersRound', label: 'Peer approved', tone: 'success' },
} satisfies Record<StatusValues['peerApproval'], NamedIconStatusPresentation<ParticipationStatusIconName>>;

/*
 * Phase 17.1 (§1; D-33, D-53): a risk's decision state. The person waited on is never inside the badge: a caption line
 * beside it names them (`Waits on {name}`), so the labels stay static.
 */
const decisionStateFamily = {
  'awaiting-owner': { iconName: 'CircleDot', label: 'Awaiting risk owner', tone: 'info' },
  'awaiting-executive': { iconName: 'Stamp', label: 'Awaiting executive approver', tone: 'info' },
  decided: { iconName: 'CircleCheckBig', label: 'Decided', tone: 'success' },
} satisfies Record<StatusValues['decisionState'], NamedIconStatusPresentation<ParticipationStatusIconName>>;

/*
 * Phase 17.1 (§1): the decision state as the person it waits on reads it: the risk owner's decision (awaiting-owner's
 * CircleDot), or the executive approver's approval (High) or decision (Critical), each with awaiting-executive's Stamp
 * (code review WL-02).
 */
const viewerDecisionStateFamily = {
  'awaiting-your-decision': { iconName: 'CircleDot', label: 'Awaiting your decision', tone: 'info' },
  'awaiting-your-approval': { iconName: 'Stamp', label: 'Awaiting your approval', tone: 'info' },
  'awaiting-your-exception-decision': { iconName: 'Stamp', label: 'Awaiting your decision', tone: 'info' },
} satisfies Record<StatusValues['viewerDecisionState'], NamedIconStatusPresentation<ParticipationStatusIconName>>;

/*
 * Phase 17.2 (17.2-UI-SPEC §1; D-13; X-48): a contest point waits on the Security Analyst while open (warning) and on its
 * raiser once answered (info); resolved and withdrawn are terminal (neutral). Withdrawn names MessageSquareOff, never
 * X-27's withdrawn-risk Archive, so the two never read alike.
 */
const contestPointFamily = {
  open: { iconName: 'MessageSquareWarning', label: 'Open', tone: 'warning' },
  answered: { iconName: 'MessageSquareQuote', label: 'Answered', tone: 'info' },
  resolved: { iconName: 'MessageSquareCheck', label: 'Resolved', tone: 'neutral' },
  withdrawn: { iconName: 'MessageSquareOff', label: 'Withdrawn', tone: 'neutral' },
} satisfies Record<StatusValues['contestPoint'], NamedIconStatusPresentation<ContestStatusIconName>>;

/*
 * Phase 17.2 (17.2-UI-SPEC §1; D-13): a round sent back waits on the Security Analyst. Only `returned` takes a badge;
 * recalled and completed keep 17.1's unbadged lines (17.1-UI-SPEC §6.3), so this family names no value for them.
 */
const acceptanceRoundOutcomeFamily = {
  returned: { iconName: 'CornerDownLeft', label: 'Returned', tone: 'warning' },
} satisfies Record<StatusValues['acceptanceRoundOutcome'], NamedIconStatusPresentation<ContestStatusIconName>>;

/* Phase 17 (§1): a residual rationale the AI wrote that cites none of the controls it relies on. */
const aiCitationFamily = {
  uncited: { icon: UnlinkIcon, label: 'No control cited', tone: 'warning' },
} satisfies Record<StatusValues['aiCitation'], StatusPresentation>;

/**
 * The one mapping from a status value to its label, tone and icon: the workflow, review, risk, file and participation families
 * (the file and participation families name their icon; the attachments feature and ParticipationStatusBadge resolve it).
 * Badges, filter options, chips and cards all read it; feature code passes a family and a value
 * and never chooses any of the three.
 */
export const statusPresentation: {
  readonly [F in StatusFamily]: Readonly<Record<StatusValue<F>, PresentationOf<F>>>;
} = {
  request: requestFamily,
  assessment: assessmentFamily,
  questionnaire: questionnaireFamily,
  treatment: treatmentFamily,
  aiReview: aiReviewFamily,
  risk: riskFamily,
  referenceEntry: referenceEntryFamily,
  attachment: attachmentFamily,
  stage: stageFamily,
  response: responseFamily,
  proposal: proposalFamily,
  aiCitation: aiCitationFamily,
  review: reviewFamily,
  peerApproval: peerApprovalFamily,
  decisionState: decisionStateFamily,
  viewerDecisionState: viewerDecisionStateFamily,
  contestPoint: contestPointFamily,
  acceptanceRoundOutcome: acceptanceRoundOutcomeFamily,
};

/*
 * A value a family does not yet label: its words in sentence case, the neutral tone and a plain circle. Closed
 * parsers refuse unknown values at the boundary, so this guards a value added to a vocabulary before its label
 * (the G-13 seam); it never renders anything but the status value itself.
 */
export function unknownStatusPresentation(value: string): StatusPresentation {
  const words = value.replaceAll('-', ' ').trim();
  return {
    icon: CircleIcon,
    label: words.charAt(0).toUpperCase() + words.slice(1),
    tone: 'neutral',
  };
}

function presentationOf<F extends StatusFamily>(family: F, value: StatusValue<F>): AnyStatusPresentation {
  const entries: Readonly<Record<string, AnyStatusPresentation>> = statusPresentation[family];
  return Object.hasOwn(entries, value) ? entries[value] : unknownStatusPresentation(String(value));
}

/** The label a status value displays, for filter options and chips that are not badges. */
export function statusLabel<F extends StatusFamily>(family: F, value: StatusValue<F>): string {
  return presentationOf(family, value).label;
}

/**
 * The questionnaire status every surface shows. Only an explicit `null` release reads as unreleased (analyst
 * review); a projection that carries no release field at all is released by construction, so an absent
 * field passes the served state through.
 */
export function deriveQuestionnaireStatus(
  state: QuestionnaireServedState,
  release: { readonly releasedAt: string } | null | undefined,
): QuestionnaireStatusValue {
  return release === null ? 'analyst-review' : state;
}

type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>['variant']>;

/* The subtle tier of direction section 4: tinted status variants, and the tinted recipe in neutrals. */
const toneBadges = {
  neutral: { className: 'border border-border bg-surface-muted text-foreground-secondary', variant: 'outline' },
  info: { variant: 'info' },
  warning: { variant: 'warning' },
  success: { variant: 'success' },
  danger: { variant: 'danger' },
} satisfies Record<StatusTone, { className?: string; variant: BadgeVariant }>;

type HeldIconFamily = Exclude<StatusFamily, 'attachment' | ParticipationStatusFamily | ContestStatusFamily>;

type FamilyBadgeProps = {
  [F in HeldIconFamily]: { family: F; status?: never; value: StatusValue<F>; icons?: never };
}[HeldIconFamily];

/** The file family names its icons, so its caller passes the components (the attachments feature; IN-506). */
type AttachmentBadgeProps = {
  family: 'attachment';
  status?: never;
  value: StatusValue<'attachment'>;
  icons: Readonly<Record<AttachmentStatusIconName, LucideIcon>>;
};

/** The participation families name their icons, so their caller passes the components (ParticipationStatusBadge; 17-15). */
type ParticipationBadgeProps = {
  [F in ParticipationStatusFamily]: {
    family: F;
    status?: never;
    value: StatusValue<F>;
    icons: Readonly<Record<ParticipationStatusIconName, LucideIcon>>;
  };
}[ParticipationStatusFamily];

/** The contest families name their icons, so their caller passes the components (ContestStatusBadge; 17.2-07). */
type ContestBadgeProps = {
  [F in ContestStatusFamily]: {
    family: F;
    status?: never;
    value: StatusValue<F>;
    icons: Readonly<Record<ContestStatusIconName, LucideIcon>>;
  };
}[ContestStatusFamily];

type RequestBadgeProps = { family?: never; status: RequestStatus; value?: never; icons?: never };

export type StatusBadgeProps = (FamilyBadgeProps | AttachmentBadgeProps | ParticipationBadgeProps | ContestBadgeProps | RequestBadgeProps) & {
  className?: string;
  /** Announce status changes politely, for a badge that updates in place. */
  live?: boolean;
  /** Read before the label by assistive technology only, where a list mixes families (17.2-UI-SPEC §1). */
  noun?: string;
};

/**
 * A presented status: a tinted rounded-rect with a leading icon and its label, never colour alone. The one tone
 * rendering, which StatusBadge and a feature's own presentation map (the import rows, 19-13) both render through.
 */
export function PresentedStatusBadge({ presentation, className, live = false, noun }: {
  presentation: StatusPresentation;
  className?: string;
  /** Announce status changes politely, for a badge that updates in place. */
  live?: boolean;
  /** Read before the label by assistive technology only, where a list mixes families (17.2-UI-SPEC §1). */
  noun?: string;
}) {
  const tone: { className?: string; variant: BadgeVariant } = toneBadges[presentation.tone];
  const Icon = presentation.icon;

  return (
    <Badge
      aria-live={live ? 'polite' : undefined}
      className={cn(tone.className, className)}
      data-tone={presentation.tone}
      variant={tone.variant}
    >
      <Icon aria-hidden="true" />
      {noun ? <span className="sr-only">{`${noun}: `}</span> : null}
      {presentation.label}
    </Badge>
  );
}

/**
 * A workflow status, presented from the one mapping. The request family keeps its original `status` prop; every
 * other family passes `family` and `value`.
 */
export function StatusBadge(props: StatusBadgeProps) {
  const { className, live = false, noun } = props;
  const presentation = props.status === undefined
    ? presentationOf(props.family, props.value)
    : presentationOf('request', props.status);
  const icons: Readonly<Record<string, LucideIcon>> | undefined = props.icons;
  const icon = 'icon' in presentation
    ? presentation.icon
    : icons !== undefined && Object.hasOwn(icons, presentation.iconName) ? icons[presentation.iconName] : CircleIcon;

  return <PresentedStatusBadge className={className} live={live} noun={noun} presentation={{ icon, label: presentation.label, tone: presentation.tone }} />;
}
