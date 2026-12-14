import type { LucideIcon } from 'lucide-react';
import {
  AlarmClockIcon,
  CalendarClockIcon,
  CalendarDaysIcon,
  CalendarX2Icon,
  ChartBarIcon,
  FlagIcon,
  HistoryIcon,
  InboxIcon,
  Table2Icon,
  TimerIcon,
  UserRoundCheckIcon,
} from 'lucide-react';

import type { BarChartSecondaryLink, BarChartTone } from '@/components/csrm/bar-chart';
import type { KpiTileIconTone } from '@/components/csrm/kpi-tile';
import { alertsClearedDescription } from '../alerts/alert-presentation';
import { assessmentRequestHref } from '../assessments/assessment-domain';
import type { AssessmentRating } from '../assessments/assessment-schema';
import { formatHistoryLine } from '../reports/metrics-format';
import { REPORT_DEFAULT_PERIODS } from '../reports/report-periods';
import { aiRunsHref, queueAgeingViews, type AgeingTableView } from '../reports/report-presentation';
import { formatRiskTargetDate } from '../risks/risk-domain';
import type {
  ActivityItem,
  ActivityKind,
  ActivityRecordType,
  DashboardFailedAiRuns,
  DashboardQueueAgeing,
  DashboardReviewQueue,
  DashboardReviewsDue,
  DashboardRiskExposure,
  DashboardSummary,
} from './analyst-dashboard-schema';
import type {
  AnalystDashboard,
  AnalystDashboardUnits,
  DashboardAlertList,
  DashboardKpiCounts,
  DashboardUnit,
} from './analyst-dashboard-service';

/*
 * Every word, link and row the analyst dashboard shows (UI-SPEC §2, §7.2). Strapi computes every
 * figure, due state, order and date (D-02, D-34); these functions only word, link and format what
 * the dashboard carries, so no copy is assembled in JSX and the browser never re-derives a count.
 */

const countFormat = new Intl.NumberFormat('en-AU');

function formatCount(value: number): string {
  return countFormat.format(value);
}

/** "{n} {noun}", singular for exactly one. */
function counted(value: number, one: string, other: string): string {
  return `${formatCount(value)} ${value === 1 ? one : other}`;
}

/** The due-soon window in words: "1 day", "14 days". */
function days(window: number): string {
  return counted(window, 'day', 'days');
}

/*
 * The analyst Home's own words (UI-SPEC §5.4). Its heading and description are Home's, shared with the
 * Requestor Home (home-page-header.tsx), so the review summary names no page of its own.
 */
export const analystDashboardCopy = {
  loadingLabel: 'Loading Home',
  /** The noun the page error names and the area the permission state identifies. */
  area: 'the review summary',
  needsAction: 'Needs action',
  /** The KPI strip's error noun (§7.2). */
  summaryCountsNoun: 'the summary counts',
} as const;

/** The permission state's way out. It renders on Home, so a link back to Home would loop (UI-D19). */
export const analystHomePermissionAction = { label: 'Return to sign in', href: '/sign-in' } as const;

/* ---------------------------------------------------------------- KPI strip */

export type DashboardKpiTile = {
  key: 'needs-your-action' | 'overdue' | 'due-soon' | 'attention';
  caption: string;
  value: number;
  supportingText: string;
  href: string;
  icon: LucideIcon;
  iconTone: KpiTileIconTone;
};

/**
 * The four Needs action tiles (UI-SPEC §2.3). Each opens a list whose total is computed with the
 * tile's own predicate (D-18, D-24); the caption icons are the urgency set, so a tile matches the
 * badges on the list it opens. No tile carries a delta (UI-D6).
 *
 * Phase 13 (D-15; UI-SPEC §3): tile 1 is the viewer's own work, the requests assigned to them that require
 * attention, and opens Assigned to me on that queue, whose total it equals.
 */
export function dashboardKpiTiles(counts: DashboardKpiCounts, dueSoonWindowDays: number): DashboardKpiTile[] {
  return [
    {
      key: 'needs-your-action',
      caption: 'Needs your action',
      value: counts.needsYourAction,
      supportingText: 'Requests assigned to you that need analyst action',
      href: '/app/review/assigned?queue=requires-attention',
      icon: UserRoundCheckIcon,
      iconTone: 'muted',
    },
    {
      key: 'overdue',
      caption: 'Overdue',
      value: counts.overdue,
      supportingText: 'Past a due, target or review date',
      href: '/app/alerts?urgency=overdue',
      icon: CalendarX2Icon,
      iconTone: 'danger',
    },
    {
      key: 'due-soon',
      caption: `Due within ${days(dueSoonWindowDays)}`,
      value: counts.dueSoon,
      supportingText: 'Upcoming due, target or review dates',
      href: '/app/alerts?urgency=due-soon',
      icon: CalendarClockIcon,
      iconTone: 'warning',
    },
    {
      key: 'attention',
      caption: 'Needs attention',
      value: counts.attention,
      // UI-D33: "mitigation controls" is the display term for Control Implementations.
      supportingText: 'Untreated Critical Risks and ineffective mitigation controls',
      href: '/app/alerts?urgency=attention',
      icon: FlagIcon,
      iconTone: 'info',
    },
  ];
}

/* ------------------------------------------------------------------- widgets */

// Phase 20 (20-19): exposureByType is part of the Risk exposure widget, not a widget of its own.
export type DashboardWidgetKey = Exclude<keyof AnalystDashboardUnits, 'kpi' | 'exposureByType' | 'failedAiRuns'>;

/**
 * The widgets in DOM and reading order (D-18, Phase 11 UI-SPEC §5.3): the queue first, then the
 * deadlines and alerts, then exposure, then activity.
 */
export const dashboardWidgetOrder = [
  'reviewQueue',
  // Phase 21 (21-15; 21-UI-SPEC §8): Queue ageing follows Review queue, its pair in the two-column grid.
  'queueAgeing',
  'treatmentsDue',
  // Phase 21 (21-15; 21-UI-SPEC §8): Reviews due follows Treatments due, its pair in the two-column grid.
  'reviewsDue',
  'upcomingDueDates',
  'topAlerts',
  'riskExposure',
  'highCritical',
  'recentActivity',
] as const satisfies readonly DashboardWidgetKey[];

export type DashboardLink = { label: string; href: string };

export type DashboardWidgetCopy = {
  heading: string;
  headingId: string;
  icon: LucideIcon;
  /** One line stating the widget's predicate. */
  description: string;
  /** Completes "We couldn’t load {noun}" (§7.2). */
  errorNoun: string;
  /** The cleared state, or null for the Review queue, whose zero rows are data. */
  empty: { noun: string; description: string } | null;
  /** Footer links, each opening exactly the widget's predicate. */
  links: readonly DashboardLink[];
};

/** Each widget's heading, icon, description, error noun, cleared copy and footer links (UI-SPEC §2.5, §7.2). */
export function dashboardWidgetCopy(dueSoonWindowDays: number): Record<DashboardWidgetKey, DashboardWidgetCopy> {
  const window = days(dueSoonWindowDays);

  return {
    reviewQueue: {
      heading: 'Review queue',
      headingId: 'analyst-dashboard-review-queue-heading',
      icon: InboxIcon,
      // Phase 13 (D-15; UI-SPEC §3): the viewer's own work leads, then the team's queue.
      description: 'Your assigned requests first, then the team’s queue.',
      errorNoun: 'the review queue',
      empty: null,
      links: [],
    },
    // Phase 21 (21-15; D-12, D-18; 21-UI-SPEC §8): the team's and the viewer's open requests by stage and working days.
    queueAgeing: {
      heading: 'Queue ageing',
      headingId: 'analyst-dashboard-queue-ageing-heading',
      icon: TimerIcon,
      description: 'Open requests by stage and working days in it. Drafts aren’t counted.',
      errorNoun: 'queue ageing',
      // The island draws its own cleared state for the table shown (Team or Yours), so this copy is that state's.
      empty: { noun: 'open requests', description: 'Submitted requests appear here by stage.' },
      links: [{ label: 'Open cycle times', href: '/app/reports/cycle-times' }],
    },
    riskExposure: {
      heading: 'Risk exposure',
      headingId: 'analyst-dashboard-risk-exposure-heading',
      icon: ChartBarIcon,
      // D-42, UI-SPEC §9.2: the widget says in words which stage it counts.
      description: 'Released Risks only. Open Risks by residual rating, with accepted Risks marked.',
      errorNoun: 'Risk exposure',
      // The cleared released state; the under-assessment row still renders beneath it (UI-SPEC §9.2).
      empty: { noun: 'released open Risks', description: 'Risks count here once their risk assessment is released.' },
      links: [],
    },
    highCritical: {
      heading: 'High and Critical residual Risks',
      headingId: 'analyst-dashboard-high-critical-heading',
      icon: Table2Icon,
      // D-42: released Risks only, and the description says so.
      description: 'Released open Risks rated High or Critical after treatment, highest first.',
      errorNoun: 'High and Critical residual Risks',
      empty: { noun: 'released High or Critical residual Risks', description: 'Released open Risks rated High or Critical after treatment appear here.' },
      // D-37, UI-SPEC §8.2: the list's total stays plain; each rating opens its own released open list.
      links: [
        { label: 'View Critical Risks', href: releasedExposureHref('Critical') },
        { label: 'View High Risks', href: releasedExposureHref('High') },
      ],
    },
    treatmentsDue: {
      heading: 'Treatments due',
      headingId: 'analyst-dashboard-treatments-due-heading',
      icon: TimerIcon,
      // Phase 20 (D-09; 20-UI-SPEC §9.3): tracked treatments only, by their resolve date, so released Risks only.
      description: `Tracked treatments past their resolve date or due within ${window}, most overdue first. Released Risks only.`,
      errorNoun: 'treatments due',
      // 20-review WA-13 (the pilot's approved copy, 2026-12-02): the empty state names the resolve date too.
      empty: { noun: 'treatments due', description: `Treatments past their resolve date, or due within ${window}, appear here.` },
      links: [
        { label: 'View overdue treatments', href: '/app/alerts?kind=risk-treatment-overdue' },
        { label: 'View treatments due soon', href: '/app/alerts?kind=risk-treatment-due-soon' },
      ],
    },
    // Phase 21 (21-15; D-18, D-20; 21-UI-SPEC §8): acceptances whose decision review needs attention, released only.
    reviewsDue: {
      heading: 'Reviews due',
      headingId: 'analyst-dashboard-reviews-due-heading',
      icon: CalendarClockIcon,
      description: 'Accepted risks and exceptions whose review is overdue, due soon or not confirmed. Released Risks only.',
      errorNoun: 'reviews due',
      empty: { noun: 'reviews due', description: 'Accepted risks appear here as their review date nears.' },
      links: [],
    },
    upcomingDueDates: {
      heading: 'Upcoming due dates',
      headingId: 'analyst-dashboard-upcoming-due-dates-heading',
      icon: CalendarDaysIcon,
      description: `Due, target and review dates in the next ${window}, soonest first. Includes Risks under assessment.`,
      errorNoun: 'upcoming due dates',
      empty: { noun: 'upcoming due dates', description: `Due, target and review dates in the next ${window} appear here.` },
      links: [{ label: 'View everything due soon', href: '/app/alerts?urgency=due-soon' }],
    },
    topAlerts: {
      heading: 'Top alerts',
      headingId: 'analyst-dashboard-top-alerts-heading',
      // Phase 19.1 (UI-D1; pilot ruling 2026-10-18): the Alerts item's clock; the bell only ever means notifications.
      icon: AlarmClockIcon,
      description: 'The most urgent alerts across your scope, including Risks under assessment.',
      errorNoun: 'alerts',
      empty: { noun: 'alerts', description: alertsClearedDescription(dueSoonWindowDays) },
      links: [{ label: 'View all alerts', href: '/app/alerts' }],
    },
    recentActivity: {
      heading: 'Recent activity',
      headingId: 'analyst-dashboard-recent-activity-heading',
      icon: HistoryIcon,
      description: 'Workflow events across your review scope, newest first.',
      errorNoun: 'recent activity',
      empty: { noun: 'recent activity', description: 'Submissions, generated drafts, releases and returns to draft appear here.' },
      // There is no activity page, so there is no link (UI-SPEC §2.5).
      links: [],
    },
  };
}

/* -------------------------------------------------------------- review queue */

export type ReviewQueueRow = {
  key: string;
  label: string;
  count: number;
  countText: string;
  href: string;
  /** "{label}: {n} {record noun}" (§7.2), which contains the visible label and count. */
  accessibleName: string;
};

/** A group's rows; `unavailableNoun` names a row whose own read failed, shown as its compact error after the rows. */
export type ReviewQueueGroup = { key: string; caption: string; rows: ReviewQueueRow[]; unavailableNoun?: string };

export function queueRow(key: string, label: string, count: number, href: string, noun: { one: string; other: string }): ReviewQueueRow {
  return { key, label, count, countText: formatCount(count), href, accessibleName: `${label}: ${counted(count, noun.one, noun.other)}` };
}

const requestNoun = { one: 'Assessment Request', other: 'Assessment Requests' };
/** The With new notes row names whose requests it counts (UI-SPEC §3). */
const assignedRequestNoun = { one: 'Assessment Request assigned to you', other: 'Assessment Requests assigned to you' };
const questionnaireNoun = { one: 'Questionnaire', other: 'Questionnaires' };
const aiRunNoun = { one: 'AI run', other: 'AI runs' };

/** Completes "We couldn’t load {noun}" for the failed runs row alone (§7.2). */
export const failedAiRunsErrorNoun = 'failed AI runs';

/*
 * Phase 21 (21-15; D-18, D-21, D-26; 21-UI-SPEC §8, §10): the team's failed AI runs of the last seven days, opening the
 * runs drill-down where the AI assistance report's own Failed in the last 7 days tile links at its default period (one
 * builder, so the two are equal). Zero renders, as every Home row does (11 §8.1 rule 2).
 */
function failedAiRunsRow(figure: DashboardFailedAiRuns): ReviewQueueRow {
  return queueRow('failed-ai-runs', 'Failed in the last 7 days', figure.count, aiRunsHref({}, REPORT_DEFAULT_PERIODS['ai-assistance']), aiRunNoun);
}
export const assessmentNoun = { one: 'Risk Assessment', other: 'Risk Assessments' };

/**
 * Each analyst review list's count (UI-SPEC §2.5, widget 1). Every row opens its list with exactly
 * the figure's predicate: the D-21 buckets for Assessment Requests, the submitted-answer filter for
 * Questionnaires and the status filters for Risk Assessments. Zero rows still render.
 *
 * Answers stay submitted after the Risk Assessment is drafted, reviewed and released, so the
 * Questionnaires figure includes finished work. It is labelled `Submitted`, as the list's Status
 * filter names it, and never as work awaiting review: the actionable request-level work is
 * `Needs your action` and the team's `Requires attention`. The contract keeps the field's name,
 * `questionnairesReadyForReview`.
 *
 * Phase 13 (D-15, D-13; UI-SPEC §3): `Assigned to you` leads with the viewer's own counts, each opening Assigned
 * to me with the same queue (or its new notes over the open queue); the team's group starts with the requests
 * nobody holds, `Waiting for pick-up`. Every figure is the summary's, computed with its list's own predicate.
 *
 * Plan 17.1-16 (UI-D14): the Home may end `Assigned to you` with rows of its own reads (Peer approvals for you), each
 * the total of the list it opens.
 *
 * Phase 21 (21-15; 21-UI-SPEC §8): the team's group ends, after `Generation in progress`, with `Failed in the last 7
 * days` when the summary carries the figure: absent for a viewer without the AI run read, and its own compact error when
 * its read failed.
 */
export function reviewQueueGroups(
  queue: DashboardReviewQueue,
  assignedRows: readonly ReviewQueueRow[] = [],
  failedAiRuns?: DashboardUnit<DashboardFailedAiRuns>,
): ReviewQueueGroup[] {
  return [
    {
      key: 'assigned-to-you',
      caption: 'Assigned to you',
      rows: [
        queueRow('needs-your-action', 'Needs your action', queue.mine.requiresAttention, '/app/review/assigned?queue=requires-attention', requestNoun),
        queueRow('with-new-notes', 'With new notes', queue.mine.withUnreadNotes, '/app/review/assigned?notes=unread', assignedRequestNoun),
        queueRow('awaiting-requestor', 'Awaiting the business', queue.mine.awaitingRequestor, '/app/review/assigned?queue=awaiting-requestor', requestNoun),
        queueRow('generation-in-progress', 'Generation in progress', queue.mine.generationInProgress, '/app/review/assigned?queue=generation-in-progress', requestNoun),
        ...assignedRows,
      ],
    },
    {
      key: 'assessment-requests',
      caption: 'Assessment Requests',
      rows: [
        queueRow('waiting-for-pick-up', 'Waiting for pick-up', queue.unassigned, '/app/review/requests?assignee=unassigned', requestNoun),
        queueRow('requires-attention', 'Requires attention', queue.requiresAttention, '/app/review/requests', requestNoun),
        queueRow('awaiting-requestor', 'Awaiting the business', queue.awaitingRequestor, '/app/review/requests?queue=awaiting-requestor', requestNoun),
        queueRow('generation-in-progress', 'Generation in progress', queue.generationInProgress, '/app/review/requests?queue=generation-in-progress', requestNoun),
        ...(failedAiRuns?.status === 'ready' ? [failedAiRunsRow(failedAiRuns.data)] : []),
      ],
      ...(failedAiRuns?.status === 'unavailable' ? { unavailableNoun: failedAiRunsErrorNoun } : {}),
    },
    {
      key: 'questionnaires',
      caption: 'Questionnaires',
      rows: [
        queueRow('submitted', 'Submitted', queue.questionnairesReadyForReview, '/app/review/questionnaires?status=submitted', questionnaireNoun),
      ],
    },
    {
      key: 'risk-assessments',
      caption: 'Risk Assessments',
      rows: [
        queueRow('draft', 'Draft', queue.assessmentsDraft, '/app/review/assessments?status=draft', assessmentNoun),
        queueRow('in-review', 'In review', queue.assessmentsInReview, '/app/review/assessments?status=in-review', assessmentNoun),
      ],
    },
  ];
}

/* ------------------------------------------------------------- risk exposure */

export type RiskExposureRow = {
  key: AssessmentRating | 'notRated';
  /** The rating whose badge labels the row, or null for Risks with none. */
  rating: AssessmentRating | null;
  labelText: string;
  value: number;
  /** The released open register list of the row's rating; Not rated opens the `none` value (D-35). */
  href: string;
  tone: BarChartTone;
  /** `{n} accepted`, only when the row's accepted figure is above zero (D-41, UI-D34). */
  accepted?: BarChartSecondaryLink;
};

/** Vertical severity lists run Critical to Low (UI-D5). */
const exposureOrder = ['Critical', 'High', 'Moderate', 'Low'] as const satisfies readonly AssessmentRating[];

/* A severity mark fills with the rating's own fg token; an unrated Risk is ink (§3.14). */
const exposureTones = {
  Critical: 'risk-critical',
  High: 'risk-high',
  Moderate: 'risk-moderate',
  Low: 'risk-low',
} as const satisfies Record<AssessmentRating, BarChartTone>;

/*
 * Names each exposure link "{Rating}: {n} released open {Risk|Risks} by residual rating". The Phase 7 wording
 * (§7.2) put "residual rating" between the rating and its count, so the link's visible words ("Critical
 * 2") were not the start of its name, which WCAG 2.5.3 Label in Name asks for (axe
 * label-content-name-mismatch, 08-12). The context now follows the count.
 */
export const riskExposureUnit = { one: 'released open Risk by residual rating', other: 'released open Risks by residual rating' } as const;

/** The exposure list's name: what its rows count (UI-SPEC §9.2). */
export const riskExposureListLabel = 'Released open Risks by residual rating';

/** The register list a released exposure row opens: its residual rating (`none` for not rated), open and released. */
function releasedExposureHref(residualRating: AssessmentRating | 'none'): string {
  return `/app/risks?residualRating=${residualRating}&state=open&stage=released`;
}

/**
 * "{n} accepted", opening the row's released list of confirmed acceptances, the Accepted risks view's own filters
 * (`treatmentAction=Accept&decisionReview=confirmed`; 21-15, the follow-up amendment's item 1, ruling 17), named
 * "{n} accepted {Rating} {Risk|Risks}"; null at zero, so an accepted link shows only above zero (UI-SPEC §9.2).
 */
function acceptedLink(count: number, residualRating: AssessmentRating | 'none', labelText: string): BarChartSecondaryLink | null {
  if (count <= 0) return null;
  const label = `${formatCount(count)} accepted`;
  return {
    label,
    href: `${releasedExposureHref(residualRating)}&treatmentAction=Accept&decisionReview=confirmed`,
    accessibleName: `${label} ${labelText} ${count === 1 ? 'Risk' : 'Risks'}`,
  };
}

function withAccepted(row: Omit<RiskExposureRow, 'accepted'>, accepted: BarChartSecondaryLink | null): RiskExposureRow {
  return accepted ? { ...row, accepted } : row;
}

/**
 * Released open Risks by residual rating (D-40, D-42). Each row opens the register with its own rating,
 * `state=open` and `stage=released`, so the row and the list count the same Risks; a Risk under
 * assessment is never in a released row. Not rated links to the `none` value and appears only when it
 * counts something. A row whose released Risks include accepted ones carries their link (D-41).
 */
export function riskExposureRows(exposure: DashboardRiskExposure): RiskExposureRow[] {
  const { released, releasedAccepted } = exposure;
  const rows: RiskExposureRow[] = exposureOrder.map((rating) => withAccepted({
    key: rating,
    rating,
    // The badge's visible word, so the link's name opens with what it shows.
    labelText: rating,
    value: released[rating],
    href: releasedExposureHref(rating),
    tone: exposureTones[rating],
  }, acceptedLink(releasedAccepted[rating], rating, rating)));
  if (released.notRated === 0) return rows;
  const notRated = { key: 'notRated', rating: null, labelText: 'Not rated', value: released.notRated, href: releasedExposureHref('none'), tone: 'ink' } as const;
  return [...rows, withAccepted(notRated, acceptedLink(releasedAccepted.notRated, 'none', notRated.labelText))];
}

export type UnderAssessmentRow = {
  label: 'Under assessment';
  count: number;
  countText: string;
  href: string;
  /** "Under assessment: {n} open {Risk|Risks} not yet released", which begins with the visible label and count. */
  accessibleName: string;
  caption: string;
};

/**
 * The open Risks under assessment, apart from the released rows (D-41, D-42, UI-SPEC §9.2): one link row to
 * the register's `stage=under-assessment` list, with a caption saying why they are not counted above. It
 * renders at zero too.
 */
export function underAssessmentRow(exposure: DashboardRiskExposure): UnderAssessmentRow {
  const count = exposure.underAssessment.total;
  return {
    label: 'Under assessment',
    count,
    countText: formatCount(count),
    href: '/app/risks?state=open&stage=under-assessment',
    accessibleName: `Under assessment: ${counted(count, 'open Risk', 'open Risks')} not yet released`,
    caption: 'Not yet released, so not counted above.',
  };
}

/* ------------------------------------------------------ Exposure by assessment type (Phase 20) */

export type ExposureByTypeCell = {
  value: number;
  text: string;
  /** The register list whose total equals the figure; null at zero, which stays plain (11 §8.1 rule 3). */
  href: string | null;
  /** `{n} {Risk|Risks}: {type}, {rating}`, which begins with the visible figure (SC 2.5.3). */
  accessibleName: string;
};

export type ExposureByTypeRow = { key: string; label: string; critical: ExposureByTypeCell; high: ExposureByTypeCell; all: ExposureByTypeCell };

/** The table's caption and its columns (20-UI-SPEC §9.3). */
export const exposureByTypeCopy = {
  heading: 'By assessment type',
  caption: 'Released open Risks by assessment type',
  columns: ['Assessment type', 'Critical', 'High', 'All ratings'],
} as const;

const EXPOSURE_TYPES = [['Project', 'Project'], ['BAU', 'BAU'], ['Other', 'Other'], [null, 'Not set']] as const;

function exposureByTypeCell(value: number, type: string, label: string, rating: 'Critical' | 'High' | null): ExposureByTypeCell {
  const text = formatCount(value);
  const ratingText = rating ?? 'All ratings';
  return {
    value,
    text,
    href: value > 0 ? `/app/risks?state=open&stage=released&assessmentType=${type}${rating ? `&residualRating=${rating}` : ''}` : null,
    accessibleName: `${text} ${value === 1 ? 'Risk' : 'Risks'}: ${label}, ${ratingText}`,
  };
}

/**
 * Phase 20 (20-11, 20-19; D-22; 20-UI-SPEC §9.3): released open Risks by assessment type, Project, BAU, Other and Not
 * set, each with Critical, High and All ratings. A non-zero cell opens the register with `state=open&stage=released`,
 * the type (`none` for Not set) and the rating, so the list counts the same Risks; All ratings sends no rating.
 */
export function exposureByTypeRows(list: DashboardSummary['exposureByAssessmentType']): ExposureByTypeRow[] {
  return EXPOSURE_TYPES.map(([type, label]) => {
    const entry = list.find((row) => row.assessmentType === type);
    const value = (key: 'critical' | 'high' | 'all') => entry?.[key] ?? 0;
    const param = type ?? 'none';
    return {
      key: param,
      label,
      critical: exposureByTypeCell(value('critical'), param, label, 'Critical'),
      high: exposureByTypeCell(value('high'), param, label, 'High'),
      all: exposureByTypeCell(value('all'), param, label, null),
    };
  });
}

/* ------------------------------------------------------ High and Critical Risks */

/** The row's governing date in 20-UI-SPEC's due phrases (21-UI-SPEC pilot amendment item 3). */
export type DashboardResolveDate =
  | { kind: 'dated'; lead: 'Resolve by'; text: string; dateTime: string }
  | { kind: 'undated'; text: 'No resolve date' };

export type HighCriticalRiskRow = {
  documentId: string;
  riskNumber: string;
  href: string;
  statement: string | null;
  rating: 'Critical' | 'High';
  /** Null only when the server did not serve the governing date: the row then states no date. */
  resolveDate: DashboardResolveDate | null;
  /** The server's D-04 due state says overdue: the row carries the dense urgency marker. */
  overdue: boolean;
};

/**
 * The High and Critical residual Risks in the server's order: Critical first, then the soonest governing date. 21-15 (the
 * follow-up amendment's item 2, WA-07 option (a); G-16): each row reads the governing date the summary serves, the
 * resolve date where recorded, else the target date: `Resolve by {date}` or `No resolve date`. A row served without it
 * states no date, so the target date is never read as a resolve date.
 */
function resolveDate(governingDate: string | null | undefined): DashboardResolveDate | null {
  if (governingDate === undefined) return null;
  return governingDate === null
    ? { kind: 'undated', text: 'No resolve date' }
    : { kind: 'dated', lead: 'Resolve by', text: formatRiskTargetDate(governingDate), dateTime: governingDate };
}

/** The High and Critical rows in the server's order, each with its governing date and its overdue marker. */
export function highCriticalRiskRows(list: DashboardSummary['highCriticalRisks']): HighCriticalRiskRow[] {
  return list.rows.map((risk) => ({
    documentId: risk.documentId,
    riskNumber: risk.riskNumber,
    href: `/app/risks/${encodeURIComponent(risk.documentId)}`,
    statement: risk.riskStatement,
    rating: risk.residualRating,
    resolveDate: resolveDate(risk.governingDate),
    overdue: risk.treatmentDueState === 'overdue',
  }));
}

/** "Showing {n} of {total}" (D-03). */
function showingNote(shown: number, total: number): string {
  return `Showing ${formatCount(shown)} of ${formatCount(total)}`;
}

/** The High and Critical note, only when the server marks the list truncated. */
export function highCriticalNote(list: DashboardSummary['highCriticalRisks']): string | null {
  return list.truncated ? showingNote(list.rows.length, list.total) : null;
}

/** A bounded alert page's note, only when the list it opens holds more than the rows shown. */
export function alertWidgetNote(list: DashboardAlertList): string | null {
  return list.total > list.rows.length ? showingNote(list.rows.length, list.total) : null;
}

/* ----------------------------------------------------------- recent activity */

const recordTypeLabels = {
  'assessment-request': 'Assessment Request',
  questionnaire: 'Questionnaire',
  assessment: 'Risk Assessment',
} as const satisfies Record<ActivityRecordType, string>;

/* A generated draft is advisory (AI output never releases anything), so its phrase names no one. */
const generatedDraftPhrase = 'draft generated for Security Analyst review';

const activityVerbs = {
  'request-submitted': 'submitted',
  'request-returned-to-draft': 'returned to draft',
  'questionnaire-generated': null,
  // 22-15 Task 3 (22-UI-SPEC pilot amendment 11): the analyst who started it is named when served.
  'questionnaire-started': 'started without AI',
  'questionnaire-released': 'released to the Requestor',
  'questionnaire-returned-to-draft': 'returned to draft',
  'assessment-draft-generated': null,
  'assessment-released': 'released',
} as const satisfies Record<ActivityKind, string | null>;

/**
 * What happened, after the identifier (UI-SPEC §2.5.1). " by {name}" follows only when the server
 * recorded who acted; a generated draft is never attributed, approved or released.
 */
export function activityPhrase(item: Pick<ActivityItem, 'kind' | 'actorDisplayName'>): string {
  const verb = activityVerbs[item.kind];
  if (verb === null) return generatedDraftPhrase;
  const actor = item.actorDisplayName?.trim();
  return actor ? `${verb} by ${actor}` : verb;
}

function activityHref(item: Pick<ActivityItem, 'recordType' | 'documentId'>): string {
  switch (item.recordType) {
    case 'assessment-request':
      return assessmentRequestHref('analyst', item.documentId);
    case 'questionnaire':
      return `/app/review/questionnaires/${encodeURIComponent(item.documentId)}`;
    case 'assessment':
      return `/app/review/assessments/${encodeURIComponent(item.documentId)}`;
  }
}

export type ActivityRow = {
  key: string;
  /** The record's number, else its title, else its type: the row's one link. */
  linkText: string;
  href: string;
  phrase: string;
  /** The event's instant; the row renders it as a date in the viewer's time zone (D-55, X-3). */
  dateTime: string;
  /** "{record type} · {title}", the type alone when the title is the link or absent, or null when the link is the type. */
  secondary: string | null;
};

/** The feed as rows, newest first as the server ordered it, each linked to the analyst route for its record. */
export function activityRows(activity: DashboardSummary['recentActivity']): ActivityRow[] {
  return activity.rows.map((item) => {
    const type = recordTypeLabels[item.recordType];
    const title = item.title?.trim() || null;
    const identifier = item.identifier;
    const linkText = identifier ?? title ?? type;
    const secondary = identifier ? (title ? `${type} · ${title}` : type) : title ? type : null;

    return {
      key: `${item.kind}:${item.documentId}:${item.occurredAt}`,
      linkText,
      href: activityHref(item),
      phrase: activityPhrase(item),
      dateTime: item.occurredAt,
      secondary,
    };
  });
}

/** "Showing the {n} most recent events", only when the server marks the feed truncated. */
export function recentActivityNote(activity: DashboardSummary['recentActivity']): string | null {
  return activity.truncated ? `Showing the ${formatCount(activity.rows.length)} most recent events` : null;
}

/* ------------------------------------------------------------- reviews due */

const reviewNoun = { one: 'review', other: 'reviews' };

/** The four review states in the register's filter order, each with its summary figure and its row label (20-UI-SPEC). */
const reviewsDueStates = [
  { key: 'overdue', label: 'Overdue', figure: 'overdue' },
  { key: 'due-soon', label: 'Due soon', figure: 'dueSoon' },
  { key: 'not-confirmed', label: 'Not confirmed', figure: 'notConfirmed' },
  { key: 'reviewer-missing', label: 'Reviewer needed', figure: 'reviewerMissing' },
] as const satisfies readonly { key: string; label: string; figure: keyof DashboardReviewsDue }[];

/**
 * Phase 21 (21-15; D-20, D-26; 21-UI-SPEC §8): one link row per review state, zero included, each opening the register's
 * released open acceptances in that state, the list whose total Strapi counted. Named `{state}: {n} {review|reviews}`.
 */
export function reviewsDueRows(reviewsDue: DashboardReviewsDue): ReviewQueueRow[] {
  return reviewsDueStates.map((state) => queueRow(
    state.key,
    state.label,
    reviewsDue[state.figure],
    `/app/risks?stage=released&state=open&treatmentAction=Accept&decisionReview=${state.key}`,
    reviewNoun,
  ));
}

/** Reviews due is cleared when no review state counts a Risk. */
export function reviewsDueIsEmpty(reviewsDue: DashboardReviewsDue): boolean {
  return reviewsDueStates.every((state) => reviewsDue[state.figure] === 0);
}

/* ------------------------------------------------------------ queue ageing */

/** Queue ageing as the Home widget draws it: the history line, and 21-08's team and Yours tables (D-12, D-26). */
export type DashboardQueueAgeingView = { history: string | null; team: AgeingTableView; yours: AgeingTableView };

/**
 * Phase 21 (21-15; D-12, D-26): the summary's queue ageing in 21-08's views, every href and name computed here on the
 * server, each non-zero cell opening the open review queue by its stage and band (Yours with `assignee=me`). The history
 * line is the Cycle times report's, and none before the stage history starts.
 */
export function dashboardQueueAgeingView(ageing: DashboardQueueAgeing): DashboardQueueAgeingView {
  const { recordedFrom, predatingOpen } = ageing;
  return {
    history: recordedFrom === null ? null : formatHistoryLine({ recordedFrom, predatingOpen }),
    ...queueAgeingViews(ageing),
  };
}

/* ------------------------------------------------------ guarded empty fixture */

/**
 * The dashboard with every count at zero and no row: the safe data the guarded E2E `empty` fixture
 * renders after a successful, authorised read. The server's window is kept, so the cleared copy
 * still states it.
 */
export function emptyAnalystDashboard(dueSoonWindowDays: number): AnalystDashboard {
  const noRisks = { Critical: 0, High: 0, Moderate: 0, Low: 0, notRated: 0, total: 0 };
  return {
    dueSoonWindowDays,
    units: {
      kpi: { status: 'ready', data: { needsYourAction: 0, overdue: 0, dueSoon: 0, attention: 0 } },
      reviewQueue: {
        status: 'ready',
        data: {
          requiresAttention: 0,
          awaitingRequestor: 0,
          generationInProgress: 0,
          questionnairesReadyForReview: 0,
          assessmentsDraft: 0,
          assessmentsInReview: 0,
          mine: { requiresAttention: 0, awaitingRequestor: 0, generationInProgress: 0, withUnreadNotes: 0 },
          unassigned: 0,
        },
      },
      queueAgeing: { status: 'ready', data: { recordedFrom: null, predatingOpen: 0, team: { rows: [], total: 0, notRecorded: 0 }, yours: { rows: [], total: 0, notRecorded: 0 } } },
      reviewsDue: { status: 'ready', data: { overdue: 0, dueSoon: 0, notConfirmed: 0, reviewerMissing: 0 } },
      riskExposure: { status: 'ready', data: { released: noRisks, releasedAccepted: noRisks, underAssessment: noRisks } },
      highCritical: { status: 'ready', data: { rows: [], total: 0, truncated: false } },
      treatmentsDue: { status: 'ready', data: { rows: [], total: 0 } },
      upcomingDueDates: { status: 'ready', data: { rows: [], total: 0 } },
      topAlerts: { status: 'ready', data: { rows: [], total: 0 } },
      recentActivity: { status: 'ready', data: { rows: [], truncated: false } },
    },
  };
}
