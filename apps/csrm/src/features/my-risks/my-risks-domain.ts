import { duePhrase, formatTreatmentDate, type TreatmentDueState, type TreatmentProgress } from '../treatment/treatment-domain';
import { riskPartLabels } from '../treatment/treatment-status-presentation';

/*
 * Phase 20 (20-18; D-20, D-21; 20-UI-SPEC §2): "My risks and treatments", the words and the query, kept out of JSX.
 * Plain TypeScript with no directive and no zod, so the list's client component reads it without the validation library.
 * Strapi scopes every row to the viewer's parts (20-09); nothing here decides who may read a risk.
 */

/**
 * §2.2's list headers, in order, for the loading skeleton (a server module, F-W16). The list writes each header literally
 * (the export vocabulary's guard reads them there), and its test holds the two lists equal (WC-10).
 */
export const MY_RISKS_COLUMN_HEADERS = ['Risk', 'Risk statement', 'Your part', 'Residual rating', 'Treatment', 'Treatment owner', 'Review by', 'Next step', 'Assessment'] as const;

export const MY_RISK_PARTS = ['risk-owner', 'executive-approver', 'treatment-owner', 'control-owner'] as const;
export type MyRiskPart = (typeof MY_RISK_PARTS)[number];

export const MY_RISKS_SHOW = ['needs-you', 'open', 'closed'] as const;
export type MyRisksShow = (typeof MY_RISKS_SHOW)[number];

export const MY_RISK_STATUSES = ['Not Started', 'In Progress', 'Overdue', 'Complete', 'not-tracked'] as const;
export type MyRiskStatusFilter = (typeof MY_RISK_STATUSES)[number];

export const MY_RISK_DUE_STATES = ['overdue', 'due-soon', 'later', 'no-target-date'] as const;
export type MyRiskDueStateFilter = (typeof MY_RISK_DUE_STATES)[number];

export const MY_RISK_STAGES = ['under-assessment', 'released'] as const;
export type MyRiskStage = (typeof MY_RISK_STAGES)[number];

export const MY_RISK_SORT_FIELDS = ['needs-you', 'risk', 'residual-rating', 'resolve-by', 'review-by'] as const;
export type MyRiskSortField = (typeof MY_RISK_SORT_FIELDS)[number];
export type MyRisksSort = MyRiskSortField | `${MyRiskSortField}:${'asc' | 'desc'}`;

export const MY_RISK_PAGE_SIZES = [10, 25, 50, 100] as const;

export const MY_RISK_NEXT_STEPS = ['decide', 'approve', 'decide-again', 'update-treatment', 'review-acceptance', 'renew-exception'] as const;
export type MyRiskNextStep = (typeof MY_RISK_NEXT_STEPS)[number];

export type MyRiskDecisionReviewState = 'not-confirmed' | 'reviewer-missing' | 'overdue' | 'due' | 'due-soon' | 'later';

/** One row of the list (the contract's MyRiskItem), typed here so client modules import no schema. */
export type MyRiskItem = {
  readonly id: string;
  readonly riskNumber: string | null;
  readonly riskStatement: string | null;
  readonly parts: readonly MyRiskPart[];
  readonly residualRating: string | null;
  readonly stage: MyRiskStage;
  readonly closed: boolean;
  readonly tracking: {
    readonly applicable: boolean;
    readonly status: string | null;
    readonly progress: TreatmentProgress;
    readonly dueState: TreatmentDueState;
    readonly resolveDate: string | null;
  } | null;
  readonly treatmentOwner: { readonly documentId: string; readonly displayName: string | null; readonly isViewer: boolean } | null;
  readonly decisionReview: { readonly date: string | null; readonly state: MyRiskDecisionReviewState } | null;
  readonly nextStep: MyRiskNextStep | null;
  readonly assessment: { readonly id: string; readonly assessmentNumber: string | null };
  readonly destination: 'owner-page' | 'decision-view';
};

export type MyRisksPagination = { readonly page: number; readonly pageSize: number; readonly pageCount: number; readonly total: number };

/** The list's query, closed to the operation's parameters; `show` defaults to `open` (§2.1). */
export type MyRisksQuery = {
  readonly q: string;
  readonly show: MyRisksShow;
  readonly part?: MyRiskPart;
  readonly status?: MyRiskStatusFilter;
  readonly dueState?: MyRiskDueStateFilter;
  readonly stage?: MyRiskStage;
  /** Absent: the server's default, needs the viewer first, then the resolve date soonest (§2.1). */
  readonly sort?: MyRisksSort;
  readonly page: number;
  readonly pageSize: number;
};

export const DEFAULT_MY_RISKS_QUERY: MyRisksQuery = Object.freeze({ q: '', show: 'open', page: 1, pageSize: 25 });

/* ---- Words (§2.1 to §2.3) ---- */

const counts = new Intl.NumberFormat('en-AU');

/** `{n} {risk|risks}` (§2.1), with written plurals. */
export function riskCountLabel(count: number): string {
  return `${counts.format(count)} ${count === 1 ? 'risk' : 'risks'}`;
}

/** The viewer's parts on a risk, joined by ` · ` (§2.2 `Your part`). */
export function partsLabel(parts: readonly MyRiskPart[]): string {
  return parts.map((part) => riskPartLabels[part]).join(' · ');
}

const NEXT_STEP_LABELS: Readonly<Record<MyRiskNextStep, string>> = Object.freeze({
  decide: 'Decide',
  approve: 'Approve',
  'decide-again': 'Decide again',
  'update-treatment': 'Update the treatment',
  'review-acceptance': 'Review acceptance',
  'renew-exception': 'Renew exception',
});

export const NOTHING_NOW = 'Nothing now';

/** The server's next step in words, or `Nothing now` (§2.2 `Next step`). */
export function nextStepLabel(step: MyRiskNextStep | null): string {
  return step === null ? NOTHING_NOW : NEXT_STEP_LABELS[step];
}

export const showLabels: Readonly<Record<MyRisksShow, string>> = Object.freeze({ 'needs-you': 'Needs you', open: 'Open', closed: 'Closed' });

export const statusFilterLabels: Readonly<Record<MyRiskStatusFilter, string>> = Object.freeze({
  'Not Started': 'Not started',
  'In Progress': 'In progress',
  Overdue: 'Overdue',
  Complete: 'Complete',
  'not-tracked': 'Not tracked',
});

export const dueStateFilterLabels: Readonly<Record<MyRiskDueStateFilter, string>> = Object.freeze({
  overdue: 'Overdue',
  'due-soon': 'Due soon',
  later: 'Due later',
  'no-target-date': 'No resolve date',
});

export const stageLabels: Readonly<Record<MyRiskStage, string>> = Object.freeze({ 'under-assessment': 'Under assessment', released: 'Released' });

const PROGRESS_LABELS: Readonly<Record<TreatmentProgress, string>> = Object.freeze({ 'Not Started': 'Not started', 'In Progress': 'In progress', Complete: 'Complete' });

/** Whether the row's treatment is tracked: released, Treat, with tracking facts (D-07). */
export function isTracked(item: Pick<MyRiskItem, 'stage' | 'tracking'>): boolean {
  return item.stage === 'released' && item.tracking !== null && item.tracking.applicable;
}

/**
 * The Treatment cell's caption (§2.2): before release `Not tracked yet`; an accepted risk (released, no tracking)
 * `Accepted`; an overdue treatment `{progress} · Overdue by {n} {day|days}` (the one due phrase); otherwise `Resolve by
 * {date}`, or `No resolve date`.
 */
export function treatmentCaption(item: Pick<MyRiskItem, 'stage' | 'tracking'>, today: string): string {
  if (item.stage !== 'released') return 'Not tracked yet';
  const tracking = item.tracking;
  if (!tracking || !tracking.applicable) return 'Accepted';
  if (tracking.dueState === 'overdue' || tracking.status === 'Overdue') {
    return `${PROGRESS_LABELS[tracking.progress]} · ${duePhrase('overdue', tracking.resolveDate, today)}`;
  }
  return tracking.resolveDate ? `Resolve by ${formatTreatmentDate(tracking.resolveDate)}` : 'No resolve date';
}

/** The `Review by` date (§2.2), for accepted risks and exceptions; null leaves the cell empty. */
export function reviewByLabel(item: Pick<MyRiskItem, 'decisionReview'>): string | null {
  const date = item.decisionReview?.date;
  return date ? formatTreatmentDate(date) : null;
}

/**
 * The row's assessment. The participant page reads as missing to a Security Analyst before release, so a viewer who may
 * review assessments opens the analyst page, as My risk assessments does (17 D-27). Presentation only.
 */
export function myRiskAssessmentHref(assessment: MyRiskItem['assessment'], opensAnalystPage = false): string {
  return `${opensAnalystPage ? '/app/review/assessments' : '/app/assessments'}/${encodeURIComponent(assessment.id)}`;
}

/** The row's one destination (UI-D4): the owner page once released, 17.1's decision view before. */
export function myRiskHref(item: Pick<MyRiskItem, 'id' | 'destination' | 'assessment'>, opensAnalystPage = false): string {
  return item.destination === 'owner-page'
    ? `/app/my-risks/${encodeURIComponent(item.id)}`
    : `${myRiskAssessmentHref(item.assessment, opensAnalystPage)}#your-decisions`;
}

/* ---- The query (§2.1) ---- */

type SearchParams = Readonly<Record<string, string | readonly string[] | undefined>>;

function first(value: string | readonly string[] | undefined): string | undefined {
  return typeof value === 'string' ? value : Array.isArray(value) ? value[0] : undefined;
}

function oneOf<T extends string>(values: readonly T[], value: string | undefined): T | undefined {
  return value !== undefined && (values as readonly string[]).includes(value) ? (value as T) : undefined;
}

function isSort(value: string | undefined): value is MyRisksSort {
  return value !== undefined && /^(needs-you|risk|residual-rating|resolve-by|review-by)(:(asc|desc))?$/.test(value);
}

function positiveInteger(value: string | undefined, fallback: number, max: number): number {
  if (value === undefined || !/^\d{1,7}$/.test(value)) return fallback;
  const parsed = Number(value);
  return parsed >= 1 && parsed <= max ? parsed : fallback;
}

/**
 * The URL's query as the list reads it, closed to the operation's parameters: an unknown parameter or value is dropped,
 * never sent, so a hand-edited address reads the default list rather than Strapi's 400.
 */
export function buildMyRisksQuery(params: SearchParams): MyRisksQuery {
  const q = (first(params.q) ?? '').trim().slice(0, 200);
  const part = oneOf(MY_RISK_PARTS, first(params.part));
  const status = oneOf(MY_RISK_STATUSES, first(params.status));
  const dueState = oneOf(MY_RISK_DUE_STATES, first(params.dueState));
  const stage = oneOf(MY_RISK_STAGES, first(params.stage));
  const sort = first(params.sort);
  const pageSize = positiveInteger(first(params.pageSize), 25, 100);
  return {
    q,
    show: oneOf(MY_RISKS_SHOW, first(params.show)) ?? 'open',
    ...(part ? { part } : {}),
    ...(status ? { status } : {}),
    ...(dueState ? { dueState } : {}),
    ...(stage ? { stage } : {}),
    ...(isSort(sort) ? { sort } : {}),
    page: positiveInteger(first(params.page), 1, 1_000_000),
    pageSize: (MY_RISK_PAGE_SIZES as readonly number[]).includes(pageSize) ? pageSize : 25,
  };
}

/** The address a query writes: every set filter, `show` past its default, the sort, the page past the first and its size. */
export function myRisksSearch(query: MyRisksQuery): string {
  const params = new URLSearchParams();
  if (query.q) params.set('q', query.q);
  if (query.show !== 'open') params.set('show', query.show);
  for (const key of ['part', 'status', 'dueState', 'stage', 'sort'] as const) {
    const value = query[key];
    if (value) params.set(key, value);
  }
  if (query.page > 1) params.set('page', String(query.page));
  if (query.pageSize !== 25) params.set('pageSize', String(query.pageSize));
  return params.toString();
}

/** The query without its page and size, and with no unset value: what the export sends (an export is every page). */
export function myRisksExportQuery(query: MyRisksQuery): Record<string, string> {
  const out: Record<string, string> = { show: query.show };
  if (query.q) out.q = query.q;
  for (const key of ['part', 'status', 'dueState', 'stage', 'sort'] as const) {
    const value = query[key];
    if (value) out[key] = value;
  }
  return out;
}

export type MyRisksChip = { readonly id: 'q' | 'part' | 'status' | 'dueState' | 'stage'; readonly label: string; readonly value: string };

/** The chips (§2.1): `Part: Treatment owner`, `Status: Overdue`, `Due state: Due soon`, `Stage: Released`, and the search. */
export function myRisksFilterChips(query: MyRisksQuery): MyRisksChip[] {
  return [
    ...(query.q ? [{ id: 'q' as const, label: 'Search', value: query.q }] : []),
    ...(query.part ? [{ id: 'part' as const, label: 'Part', value: riskPartLabels[query.part] }] : []),
    ...(query.status ? [{ id: 'status' as const, label: 'Status', value: statusFilterLabels[query.status] }] : []),
    ...(query.dueState ? [{ id: 'dueState' as const, label: 'Due state', value: dueStateFilterLabels[query.dueState] }] : []),
    ...(query.stage ? [{ id: 'stage' as const, label: 'Stage', value: stageLabels[query.stage] }] : []),
  ];
}

/** Whether the search or any select narrows the list (the filtered empty state, §2.4). */
export function myRisksFiltered(query: MyRisksQuery): boolean {
  return myRisksFilterChips(query).length > 0;
}

/** The query with every filter and the search cleared, keeping the Show choice, the sort and the page size. */
export function clearedMyRisksQuery(query: MyRisksQuery): MyRisksQuery {
  return { q: '', show: query.show, ...(query.sort ? { sort: query.sort } : {}), page: 1, pageSize: query.pageSize };
}

/** The DataTable's sorting from the query: none for the server's default order. */
export function sortingOf(sort: MyRisksSort | undefined): { id: string; desc: boolean }[] {
  if (!sort || sort.startsWith('needs-you')) return [];
  const [id, direction] = sort.split(':') as [MyRiskSortField, 'asc' | 'desc' | undefined];
  return [{ id, desc: direction === 'desc' }];
}

/** The query's sort from the DataTable's sorting: a column the list does not sort by returns to the default order. */
export function sortOf(sorting: readonly { id: string; desc: boolean }[]): MyRisksSort | undefined {
  const head = sorting[0];
  if (!head || !(['risk', 'residual-rating', 'resolve-by', 'review-by'] as readonly string[]).includes(head.id)) return undefined;
  return `${head.id as MyRiskSortField}:${head.desc ? 'desc' : 'asc'}`;
}
