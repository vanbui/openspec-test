'use client';

import { CalendarDays } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { type FormEvent, useMemo } from 'react';

import { DataTable, type DataTableColumn, type DataTableFilter } from '@/components/csrm/data-table';
import { LocalInstant } from '@/components/csrm/local-time';
import { ParticipationStatusBadge } from '@/components/csrm/participation-status-badge';
import { RecordLink } from '@/components/csrm/record-link';
import { RiskRatingBadge } from '@/components/csrm/risk-rating-badge';
import { statusLabel } from '@/components/csrm/status-badge';
import { EmptyState, ErrorState, PermissionDeniedState } from '@/components/states/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { decisionActsPhrase } from '@/features/acceptance/participant-acceptance-lines';
import { answeredOfYoursLabel, openPointsLabel, panelFilterHref } from '@/features/contest-points/contest-domain';
import { formatRequestDate } from '@/features/requests/request-domain';
import { countOf, partLabel } from '@/features/responses/response-domain';

import { assessmentRatings } from './assessment-domain';
import type { MyRiskAssessmentListItem } from './assessment-schema';
import type { AssessmentCollectionQuery, CollectionPagination, MyRiskAssessmentQuery } from './assessment-service';

/*
 * My risk assessments (17-UI-SPEC §14.1; 17.1-UI-SPEC §11.1): the participant's list. It lived in the 'use client'
 * `released-assessment.tsx`, whose every export the participant page's first load carries whole, so the list's code went
 * to `/app/assessments/{documentId}` too. Here only the list route loads it (17.2-PLAN-CHECK ruling 33; 17.2-14).
 */

export type ReleasedAssessmentListState = 'populated' | 'loading' | 'empty' | 'error' | 'permission';

function releasedAssessmentHref(documentId: string): string {
  return `/app/assessments/${encodeURIComponent(documentId)}`;
}

/*
 * UI-D29 and D-55: the request's title identifies each assessment, as on the analyst list, and the release instant reads
 * in the viewer's time zone in the long form (`27 September 2026`). Plan 17-18 (D-28; 17-UI-SPEC §14.1): every
 * participation lists with its stage, the viewer's part and, while their response is awaited, one step to it; the
 * rating and the release show once released.
 */
const NOT_RELEASED = 'Not released';

/*
 * D-27 (17-UI-SPEC §14.1; WD-01): each row opens the page the viewer's capabilities choose. A viewer who may review
 * assessments opens the analyst page, which carries their participation and their own response panel (D-37); every
 * other viewer the participant page. Navigation is not authorisation: Strapi decides every read.
 */
type AssessmentHref = (documentId: string) => string;
const analystAssessmentHref: AssessmentHref = (documentId) => `/app/review/assessments/${encodeURIComponent(documentId)}`;

/*
 * `Your part`: `Requestor`, `Risk owner · {k} {risk|risks}`, or both, as the My export writes it (17-08). Plan 17.1-16
 * (D-50) adds `Executive approver`; 17.2-14 (17.1-UI-SPEC §11.1; ruling 7) counts its risks, `Executive approver · {k}
 * {risk|risks}`, from the served executiveApproverRiskCount, and shows the part alone where the list serves no count.
 */
function yourPartText(assessment: Pick<MyRiskAssessmentListItem, 'parts' | 'ownRiskCount' | 'executiveApproverRiskCount'>): string {
  return assessment.parts.map((part) => {
    if (part === 'risk-owner') return `${partLabel([part])} · ${countOf(assessment.ownRiskCount, 'risk', 'risks')}`;
    if (part === 'executive-approver' && assessment.executiveApproverRiskCount !== undefined) return `${partLabel([part])} · ${countOf(assessment.executiveApproverRiskCount, 'risk', 'risks')}`;
    return partLabel([part]);
  }).join(' · ');
}

/*
 * 17.2-UI-SPEC §11 (17.2-14; D-16): under the Stage badge, the assessment's open contest points (a caption) and the viewer's
 * own answered points, linking to the panel filtered to them with the query before the fragment (pilot amendment 2).
 * Answered points never enter Needs your action. Nothing renders at zero.
 */
function ContestCaptions({ assessment, className, href }: { assessment: Pick<MyRiskAssessmentListItem, 'documentId' | 'openContestPointCount' | 'viewerAnsweredPointCount'>; className?: string; href: AssessmentHref }) {
  const { openContestPointCount: open, viewerAnsweredPointCount: answered } = assessment;
  if (open === 0 && answered === 0) return null;
  return (
    <>
      {/* 17.2-UI-SPEC Typography: `tabular-nums` on every count (WH-12). */}
      {open > 0 ? <span className="text-xs text-muted-foreground tabular-nums">{openPointsLabel(open)}</span> : null}
      {answered > 0 ? <RecordLink className={className ? `${className} tabular-nums` : 'tabular-nums'} href={panelFilterHref(href(assessment.documentId), { mine: true, points: 'answered' })}>{answeredOfYoursLabel(answered)}</RecordLink> : null}
    </>
  );
}

/** `Respond to round {n}`, linking to the viewer's response, while their response in the open round is awaited. */
function respondLink(assessment: Pick<MyRiskAssessmentListItem, 'awaitingYourResponse' | 'documentId' | 'roundNumber'>, className: string, href: AssessmentHref) {
  if (!assessment.awaitingYourResponse || assessment.roundNumber === null) return null;
  return <RecordLink className={className} href={`${href(assessment.documentId)}#your-response`}>{`Respond to round ${assessment.roundNumber}`}</RecordLink>;
}

/*
 * 17.1-UI-SPEC §11.1 (17.1-16): while the open acceptance round waits on the viewer, `Decide {k} {risk|risks}` or
 * `Approve {k} {decision|decisions}` (both, joined by `and`, in one link and one phrase), linking to their decisions.
 */
function decisionLink(assessment: Pick<MyRiskAssessmentListItem, 'documentId' | 'pendingDecideCount' | 'pendingApproveCount'>, className: string, href: AssessmentHref) {
  const { pendingDecideCount: decide, pendingApproveCount: approve } = assessment;
  if (decide + approve === 0) return null;
  return <RecordLink className={className} href={`${href(assessment.documentId)}#your-decisions`}>{decisionActsPhrase(decide, approve)}</RecordLink>;
}

function OverallRating({ assessment }: { assessment: Pick<MyRiskAssessmentListItem, 'overallRating' | 'stage'> }) {
  if (assessment.stage !== 'released') return <span className="text-muted-foreground">{NOT_RELEASED}</span>;
  return assessment.overallRating ? <RiskRatingBadge rating={assessment.overallRating} /> : <Badge variant="outline">Rating not recorded</Badge>;
}

const releasedAssessmentColumns = (href: AssessmentHref): DataTableColumn<MyRiskAssessmentListItem>[] => [
  { accessorKey: 'assessmentNumber', header: 'Assessment', enableSorting: true, numeric: 'identity', cell: (_value, assessment) => <RecordLink href={href(assessment.documentId)}>{assessment.assessmentNumber}</RecordLink> },
  { accessorKey: 'requestTitle', header: 'Request title', wrap: true, cell: (_value, assessment) => <span className="line-clamp-2">{assessment.requestTitle ?? 'Not recorded'}</span> },
  { accessorKey: 'stage', header: 'Stage', cell: (_value, assessment) => <div className="flex flex-col items-start gap-1"><ParticipationStatusBadge family="stage" value={assessment.stage} />{respondLink(assessment, 'font-medium', href) ?? decisionLink(assessment, 'font-medium', href)}<ContestCaptions assessment={assessment} className="text-xs" href={href} /></div> },
  { accessorKey: 'parts', header: 'Your part', wrap: true, cell: (_value, assessment) => yourPartText(assessment) },
  { accessorKey: 'overallRating', header: 'Overall rating', cell: (_value, assessment) => <OverallRating assessment={assessment} /> },
  // UL-16: a released row whose release date is missing reads Not recorded, as its phone card does.
  { accessorKey: 'approvalDate', header: 'Released', enableSorting: true, cell: (_value, assessment) => <LocalInstant fallback={assessment.stage === 'released' ? 'Not recorded' : NOT_RELEASED} style="date-long" value={assessment.approvalDate} /> },
];

const clearedFilters = { q: '', status: undefined, overallRating: undefined, approvedFrom: undefined, approvedTo: undefined, part: undefined, stage: undefined, awaiting: undefined } as const;

/* §14.1's selects: the viewer's part, the stage (not-shared is never listed) and whether their response is awaited.
 * UL-08: each is a 44px touch target below 768px (design direction §4 sizing), 36px from 768px. 17.1-UI-SPEC §11.1
 * (17.1-16): the executive approver's part, the acceptance stage in lifecycle order, and Waiting for you. */
const partOptions: readonly NonNullable<MyRiskAssessmentQuery['part']>[] = ['requestor', 'risk-owner', 'executive-approver'];
const stageOptions: readonly NonNullable<MyRiskAssessmentQuery['stage']>[] = ['released-for-response', 'with-security-analyst', 'awaiting-acceptance', 'released'];
/* Waiting for you's single kinds; awaiting=me (the sidebar's and Home's link) is both, shown as both chips. */
const awaitingOptions = [['response', 'Awaiting your response'], ['decision', 'Awaiting your decision']] as const;
type AwaitingKind = (typeof awaitingOptions)[number][0];
function awaitingKinds(awaiting: MyRiskAssessmentQuery['awaiting']): readonly AwaitingKind[] {
  return awaiting === 'me' ? ['response', 'decision'] : awaiting ? [awaiting] : [];
}
/* Removing one chip of awaiting=me leaves the other kind; removing a single kind's chip clears the filter. */
function withoutAwaitingKind(awaiting: MyRiskAssessmentQuery['awaiting'], kind: AwaitingKind): MyRiskAssessmentQuery['awaiting'] {
  return awaiting === 'me' ? (kind === 'response' ? 'decision' : 'response') : undefined;
}
const selectClassName = 'block h-11 min-w-48 rounded-md border border-input bg-surface px-3 text-sm text-foreground md:h-9';

function sortingFor(sort: AssessmentCollectionQuery['sort']) {
  const [id, direction] = sort.split(':') as [string, 'asc' | 'desc'];
  return [{ id, desc: direction === 'desc' }];
}

function sortFor(sorting: { id: string; desc: boolean }[]): AssessmentCollectionQuery['sort'] {
  const first = sorting[0];
  const candidate = `${first?.id ?? 'generatedDate'}:${first?.desc === false ? 'asc' : 'desc'}`;
  const allowed: readonly AssessmentCollectionQuery['sort'][] = ['generatedDate:asc', 'generatedDate:desc', 'approvalDate:asc', 'approvalDate:desc', 'assessmentNumber:asc', 'assessmentNumber:desc', 'assessmentStatus:asc', 'assessmentStatus:desc'];
  return allowed.includes(candidate as AssessmentCollectionQuery['sort'])
    ? candidate as AssessmentCollectionQuery['sort']
    : 'generatedDate:desc';
}

/* The address a query writes: every set filter, the sort, the page past the first and the page size. */
function listSearch(next: MyRiskAssessmentQuery): string {
  const params = new URLSearchParams();
  for (const key of ['q', 'status', 'overallRating', 'approvedFrom', 'approvedTo', 'part', 'stage', 'awaiting'] as const) {
    const value = next[key];
    if (value) params.set(key, value);
  }
  params.set('sort', next.sort);
  if (next.page > 1) params.set('page', String(next.page));
  params.set('pageSize', String(next.pageSize));
  return params.toString();
}

export function ReleasedAssessmentList({ assessments, opensAnalystPage = false, pagination, query = { q: '', sort: 'generatedDate:desc', page: 1, pageSize: 25 }, state }: { assessments: readonly MyRiskAssessmentListItem[]; /** The viewer may review assessments (D-27). */ opensAnalystPage?: boolean; pagination?: CollectionPagination; query?: MyRiskAssessmentQuery; state?: ReleasedAssessmentListState }) {
  const href: AssessmentHref = opensAnalystPage ? analystAssessmentHref : releasedAssessmentHref;
  const columns = useMemo(() => releasedAssessmentColumns(href), [href]);
  const pathname = usePathname();
  const router = useRouter();
  const resolvedPagination = pagination ?? { page: query.page, pageSize: query.pageSize, pageCount: assessments.length ? 1 : 0, total: assessments.length };
  const navigate = (next: MyRiskAssessmentQuery) => router.replace(`${pathname}?${listSearch(next)}`, { scroll: false });
  const resetPage = (changes: Partial<MyRiskAssessmentQuery>) => navigate({ ...query, ...changes, page: 1 });
  const filters = useMemo<DataTableFilter[]>(() => [
    ...(query.q ? [{ id: 'q', label: 'Search', value: query.q }] : []),
    // A status in the address (an older link) still narrows the list, so it shows as its chip: approved reads Released.
    ...(query.status ? [{ id: 'status', label: 'Status', value: statusLabel('assessment', query.status) }] : []),
    // A Home rating chip opens this list by overall rating (UI-SPEC §5.2); a released date range has no control here,
    // so it shows only as chips, as on the analyst list, and the list never looks unfiltered.
    ...(query.overallRating ? [{ id: 'overallRating', label: 'Overall rating', value: query.overallRating }] : []),
    ...(query.approvedFrom ? [{ id: 'approvedFrom', label: 'Released from (UTC)', value: formatRequestDate(query.approvedFrom) ?? query.approvedFrom }] : []),
    ...(query.approvedTo ? [{ id: 'approvedTo', label: 'Released to (UTC)', value: formatRequestDate(query.approvedTo) ?? query.approvedTo }] : []),
    // 17-UI-SPEC §14.1: the part, the stage and the awaited response, as the Export's chips name them.
    ...(query.part ? [{ id: 'part', label: 'Part', value: partLabel([query.part]) }] : []),
    ...(query.stage ? [{ id: 'stage', label: 'Stage', value: statusLabel('stage', query.stage) }] : []),
    ...awaitingKinds(query.awaiting).map((kind) => ({ id: `awaiting-${kind}`, label: 'Waiting for you', value: awaitingOptions.find(([value]) => value === kind)?.[1] ?? '' })),
  ], [query.q, query.status, query.overallRating, query.approvedFrom, query.approvedTo, query.part, query.stage, query.awaiting]);
  const clearFilter = (id: string) => {
    if (id === 'q') return resetPage({ q: '' });
    const kind = awaitingOptions.find(([value]) => id === `awaiting-${value}`)?.[0];
    return resetPage(kind ? { awaiting: withoutAwaitingKind(query.awaiting, kind) } : { [id]: undefined });
  };
  const filtered = Boolean(query.q || query.status || query.overallRating || query.approvedFrom || query.approvedTo || query.part || query.stage || query.awaiting);
  const resolvedState = state ?? (assessments.length ? 'populated' : 'empty');
  const search = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const value = new FormData(event.currentTarget).get('q'); resetPage({ q: typeof value === 'string' ? value.trim() : '' }); };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end" data-print="hidden">
        <form className="flex flex-1 gap-2" role="search" onSubmit={search}><label className="grid flex-1 gap-1.5 text-sm font-medium text-foreground">Search risk assessments<Input aria-label="Search risk assessments" defaultValue={query.q} key={query.q} name="q" type="search" /></label><Button className="self-end" type="submit">Search</Button></form>
        <label className="grid gap-1.5 text-sm font-medium text-foreground">Part<select aria-label="Filter by part" className={selectClassName} value={query.part ?? ''} onChange={(event) => resetPage({ part: (event.target.value || undefined) as MyRiskAssessmentQuery['part'] })}><option value="">All parts</option>{partOptions.map((part) => <option key={part} value={part}>{partLabel([part])}</option>)}</select></label>
        <label className="grid gap-1.5 text-sm font-medium text-foreground">Stage<select aria-label="Filter by stage" className={selectClassName} value={query.stage ?? ''} onChange={(event) => resetPage({ stage: (event.target.value || undefined) as MyRiskAssessmentQuery['stage'] })}><option value="">All stages</option>{stageOptions.map((stage) => <option key={stage} value={stage}>{statusLabel('stage', stage)}</option>)}</select></label>
        <label className="grid gap-1.5 text-sm font-medium text-foreground">Waiting for you<select aria-label="Waiting for you" className={selectClassName} value={query.awaiting ?? ''} onChange={(event) => resetPage({ awaiting: (event.target.value || undefined) as MyRiskAssessmentQuery['awaiting'] })}><option value="">All</option>{awaitingOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}{query.awaiting === 'me' ? <option hidden value="me" /> : null}</select></label>
        <label className="grid gap-1.5 text-sm font-medium text-foreground">Overall rating<select aria-label="Filter by overall rating" className={selectClassName} value={query.overallRating ?? ''} onChange={(event) => resetPage({ overallRating: (event.target.value || undefined) as AssessmentCollectionQuery['overallRating'] })}><option value="">All ratings</option>{assessmentRatings.map((rating) => <option key={rating} value={rating}>{rating}</option>)}</select></label>
      </div>
      <DataTable ariaLabel="My risk assessments" columns={columns} data={[...assessments]} densityUserId="released-assessments" filters={filters} getRowId={(assessment) => assessment.documentId} loadingLabel="Loading risk assessments" onClearFilter={clearFilter} onClearFilters={() => resetPage(clearedFilters)} onPageChange={(page) => navigate({ ...query, page })} onPageSizeChange={(pageSize) => resetPage({ pageSize: pageSize as AssessmentCollectionQuery['pageSize'] })} onSortingChange={(sorting) => resetPage({ sort: sortFor(sorting) })} page={resolvedPagination.page} pageSize={resolvedPagination.pageSize} renderMobileCard={(assessment) => {
        // The phone card (§14.1): the number with the stage; the request; the part; the response or (17.1-16) decision
        // link; the release and rating.
        const actionClassName = 'inline-flex min-h-11 items-center text-sm font-medium md:min-h-6';
        const respond = respondLink(assessment, actionClassName, href) ?? decisionLink(assessment, actionClassName, href);
        return (
          <article className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-3"><RecordLink className="inline-flex min-h-6 items-center text-xs tabular-nums" href={href(assessment.documentId)}>{assessment.assessmentNumber}</RecordLink><ParticipationStatusBadge family="stage" value={assessment.stage} /></div>
            <p className="line-clamp-3 break-words text-sm text-foreground">{assessment.requestTitle ?? 'Not recorded'}</p>
            <p className="break-words text-sm text-muted-foreground">Your part: {yourPartText(assessment)}</p>
            {respond ? <p>{respond}</p> : null}
            {assessment.openContestPointCount > 0 || assessment.viewerAnsweredPointCount > 0
              ? <p className="flex flex-wrap items-center gap-x-3 gap-y-1"><ContestCaptions assessment={assessment} className="inline-flex min-h-11 items-center text-sm md:min-h-6" href={href} /></p>
              : null}
            {assessment.stage === 'released' ? <div className="flex flex-wrap items-center justify-between gap-3"><p className="flex items-center gap-2 text-sm text-muted-foreground"><CalendarDays aria-hidden="true" />Released <LocalInstant fallback="Not recorded" style="date-long" value={assessment.approvalDate} /></p><OverallRating assessment={assessment} /></div> : null}
          </article>
        );
      }} sorting={sortingFor(query.sort)} state={resolvedState} stateSlots={{ empty: <EmptyState description={filtered ? undefined : 'Risk assessments appear here when a Security Analyst releases one for your response, or releases one you requested.'} filtered={filtered} noun="risk assessments" onClearFilters={() => resetPage(clearedFilters)} />, error: <ErrorState noun="risk assessments" retry={() => router.refresh()} />, permission: <PermissionDeniedState area="risk assessments" /> }} totalCount={resolvedPagination.total} />
    </div>
  );
}
