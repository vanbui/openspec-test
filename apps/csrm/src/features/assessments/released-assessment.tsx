'use client';

import { CalendarDays, CheckCircle2, FileSearch, Hourglass } from 'lucide-react';
import dynamic from 'next/dynamic';

import { LocalInstant } from '@/components/csrm/local-time';
import { ParticipationStatusBadge, participationStatusIcons } from '@/components/csrm/participation-status-badge';
import { SegmentedControl } from '@/components/csrm/segmented-control';
import { PageHeader } from '@/components/csrm/page-header';
import { DataTable, type DataTableColumn, type DataTableFilter } from '@/components/csrm/data-table';
import { RecordLink } from '@/components/csrm/record-link';
import { RiskRatingBadge } from '@/components/csrm/risk-rating-badge';
import { StatusBadge, statusLabel, statusPresentation } from '@/components/csrm/status-badge';
import { EmptyState, ErrorState, PermissionDeniedState } from '@/components/states/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import type {
  AssessmentRiskListItem,
  ControlImplementation,
  ReleasedAssessmentDetailForActor,
  MyRiskAssessmentListItem,
} from './assessment-schema';
import { AiAssistanceNotice } from '@/features/ai-assistance/ai-assistance-notice';
import { assessmentRatings } from './assessment-domain';
import { AssessmentLifecycleStepper } from './assessment-lifecycle-stepper';
import { AssessmentRequestLink } from './assessment-request-link';
import { formatCalendarDate, ReleasedRiskDetails } from './released-risk-details';
import type { AssessmentCollectionQuery, CollectionPagination, MyRiskAssessmentQuery } from './assessment-service';
import type { ParticipantViewFacts } from './assessment-server-schema';
import { formatRequestDate } from '@/features/requests/request-domain';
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
import { type FormEvent, type ReactNode, useEffect, useMemo, useState } from 'react';

export type ReleasedAssessmentListState = 'populated' | 'loading' | 'empty' | 'error' | 'permission';
/*
 * UL-04, UL-05 (17-UI-SPEC §15, §6.5): a refused reader never reaches the view (the route raises the in-shell not-found),
 * so the view's only other states are a failed read and a contract mismatch, both §15's error with `Try again`.
 */
export type ReleasedAssessmentDetailState = 'populated' | 'error' | 'contract-mismatch';

type ControlsByRisk = Readonly<Record<string, readonly ControlImplementation[]>>;

function releasedAssessmentHref(documentId: string): string {
  return `/app/assessments/${encodeURIComponent(documentId)}`;
}

function displayText(value: string | null): string {
  return value?.trim() || 'Not recorded';
}

function Definition({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="grid gap-1"><dt className="micro-label text-muted-foreground">{label}</dt><dd className="text-sm text-foreground">{value}</dd></div>;
}

/*
 * UI-D29 and D-55: the request's title identifies each assessment, as on the analyst list, and the release instant reads
 * in the viewer's time zone in the long form (`27 September 2026`). Plan 17-18 (D-28; 17-UI-SPEC §14.1): every
 * participation lists with its stage, the viewer's part and, while their response is awaited, one step to it; the
 * rating and the release show once released.
 */
const NOT_RELEASED = 'Not released';
/* UL-04 (17-UI-SPEC R1 item 3): the participant page's empty risk list, at every stage. */
const NO_RISKS = 'No risks are available.';

/*
 * D-27 (17-UI-SPEC §14.1; WD-01): each row opens the page the viewer's capabilities choose. A viewer who may review
 * assessments opens the analyst page, which carries their participation and their own response panel (D-37); every
 * other viewer the participant page. Navigation is not authorisation: Strapi decides every read.
 */
type AssessmentHref = (documentId: string) => string;
const analystAssessmentHref: AssessmentHref = (documentId) => `/app/review/assessments/${encodeURIComponent(documentId)}`;

/** `Your part`: `Requestor`, `Risk owner · {k} {risk|risks}`, or both, as the My export writes it (17-08). */
function yourPartText(assessment: Pick<MyRiskAssessmentListItem, 'parts' | 'ownRiskCount'>): string {
  return assessment.parts.map((part) => (part === 'requestor' ? partLabel([part]) : `${partLabel([part])} · ${countOf(assessment.ownRiskCount, 'risk', 'risks')}`)).join(' · ');
}

/** `Respond to round {n}`, linking to the viewer's response, while their response in the open round is awaited. */
function respondLink(assessment: Pick<MyRiskAssessmentListItem, 'awaitingYourResponse' | 'documentId' | 'roundNumber'>, className: string, href: AssessmentHref) {
  if (!assessment.awaitingYourResponse || assessment.roundNumber === null) return null;
  return <RecordLink className={className} href={`${href(assessment.documentId)}#your-response`}>{`Respond to round ${assessment.roundNumber}`}</RecordLink>;
}

function OverallRating({ assessment }: { assessment: Pick<MyRiskAssessmentListItem, 'overallRating' | 'stage'> }) {
  if (assessment.stage !== 'released') return <span className="text-muted-foreground">{NOT_RELEASED}</span>;
  return assessment.overallRating ? <RiskRatingBadge rating={assessment.overallRating} /> : <Badge variant="outline">Rating not recorded</Badge>;
}

const releasedAssessmentColumns = (href: AssessmentHref): DataTableColumn<MyRiskAssessmentListItem>[] => [
  { accessorKey: 'assessmentNumber', header: 'Assessment', enableSorting: true, numeric: 'identity', cell: (_value, assessment) => <RecordLink href={href(assessment.documentId)}>{assessment.assessmentNumber}</RecordLink> },
  { accessorKey: 'requestTitle', header: 'Request title', wrap: true, cell: (_value, assessment) => <span className="line-clamp-2">{assessment.requestTitle ?? 'Not recorded'}</span> },
  { accessorKey: 'stage', header: 'Stage', cell: (_value, assessment) => <div className="flex flex-col items-start gap-1"><ParticipationStatusBadge family="stage" value={assessment.stage} />{respondLink(assessment, 'font-medium', href)}</div> },
  { accessorKey: 'parts', header: 'Your part', wrap: true, cell: (_value, assessment) => yourPartText(assessment) },
  { accessorKey: 'overallRating', header: 'Overall rating', cell: (_value, assessment) => <OverallRating assessment={assessment} /> },
  // UL-16: a released row whose release date is missing reads Not recorded, as its phone card does.
  { accessorKey: 'approvalDate', header: 'Released', enableSorting: true, cell: (_value, assessment) => <LocalInstant fallback={assessment.stage === 'released' ? 'Not recorded' : NOT_RELEASED} style="date-long" value={assessment.approvalDate} /> },
];

const clearedFilters = { q: '', status: undefined, overallRating: undefined, approvedFrom: undefined, approvedTo: undefined, part: undefined, stage: undefined, awaiting: undefined } as const;

/* §14.1's selects: the viewer's part, the stage (not-shared is never listed) and whether their response is awaited.
 * UL-08: each is a 44px touch target below 768px (design direction §4 sizing), 36px from 768px. */
const partOptions: readonly NonNullable<MyRiskAssessmentQuery['part']>[] = ['requestor', 'risk-owner'];
const stageOptions: readonly NonNullable<MyRiskAssessmentQuery['stage']>[] = ['released-for-response', 'with-security-analyst', 'released'];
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

export function ReleasedAssessmentListSkeleton() {
  return <ReleasedAssessmentList assessments={[]} state="loading" />;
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
    ...(query.awaiting ? [{ id: 'awaiting', label: 'Response', value: 'Awaiting your response' }] : []),
  ], [query.q, query.status, query.overallRating, query.approvedFrom, query.approvedTo, query.part, query.stage, query.awaiting]);
  const filtered = Boolean(query.q || query.status || query.overallRating || query.approvedFrom || query.approvedTo || query.part || query.stage || query.awaiting);
  const resolvedState = state ?? (assessments.length ? 'populated' : 'empty');
  const search = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const value = new FormData(event.currentTarget).get('q'); resetPage({ q: typeof value === 'string' ? value.trim() : '' }); };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end" data-print="hidden">
        <form className="flex flex-1 gap-2" role="search" onSubmit={search}><label className="grid flex-1 gap-1.5 text-sm font-medium text-foreground">Search risk assessments<Input aria-label="Search risk assessments" defaultValue={query.q} key={query.q} name="q" type="search" /></label><Button className="self-end" type="submit">Search</Button></form>
        <label className="grid gap-1.5 text-sm font-medium text-foreground">Part<select aria-label="Filter by part" className={selectClassName} value={query.part ?? ''} onChange={(event) => resetPage({ part: (event.target.value || undefined) as MyRiskAssessmentQuery['part'] })}><option value="">All parts</option>{partOptions.map((part) => <option key={part} value={part}>{partLabel([part])}</option>)}</select></label>
        <label className="grid gap-1.5 text-sm font-medium text-foreground">Stage<select aria-label="Filter by stage" className={selectClassName} value={query.stage ?? ''} onChange={(event) => resetPage({ stage: (event.target.value || undefined) as MyRiskAssessmentQuery['stage'] })}><option value="">All stages</option>{stageOptions.map((stage) => <option key={stage} value={stage}>{statusLabel('stage', stage)}</option>)}</select></label>
        <label className="grid gap-1.5 text-sm font-medium text-foreground">Response<select aria-label="Filter by response" className={selectClassName} value={query.awaiting ?? ''} onChange={(event) => resetPage({ awaiting: (event.target.value || undefined) as MyRiskAssessmentQuery['awaiting'] })}><option value="">All</option><option value="me">Awaiting your response</option></select></label>
        <label className="grid gap-1.5 text-sm font-medium text-foreground">Overall rating<select aria-label="Filter by overall rating" className={selectClassName} value={query.overallRating ?? ''} onChange={(event) => resetPage({ overallRating: (event.target.value || undefined) as AssessmentCollectionQuery['overallRating'] })}><option value="">All ratings</option>{assessmentRatings.map((rating) => <option key={rating} value={rating}>{rating}</option>)}</select></label>
      </div>
      <DataTable ariaLabel="My risk assessments" columns={columns} data={[...assessments]} densityUserId="released-assessments" filters={filters} getRowId={(assessment) => assessment.documentId} loadingLabel="Loading risk assessments" onClearFilter={(id) => resetPage(id === 'q' ? { q: '' } : { [id]: undefined })} onClearFilters={() => resetPage(clearedFilters)} onPageChange={(page) => navigate({ ...query, page })} onPageSizeChange={(pageSize) => resetPage({ pageSize: pageSize as AssessmentCollectionQuery['pageSize'] })} onSortingChange={(sorting) => resetPage({ sort: sortFor(sorting) })} page={resolvedPagination.page} pageSize={resolvedPagination.pageSize} renderMobileCard={(assessment) => {
        // The phone card (§14.1): the number with the stage; the request; the part; the response link; the release and rating.
        const respond = respondLink(assessment, 'inline-flex min-h-11 items-center text-sm font-medium md:min-h-6', href);
        return (
          <article className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-3"><RecordLink className="inline-flex min-h-6 items-center text-xs tabular-nums" href={href(assessment.documentId)}>{assessment.assessmentNumber}</RecordLink><ParticipationStatusBadge family="stage" value={assessment.stage} /></div>
            <p className="line-clamp-3 break-words text-sm text-foreground">{assessment.requestTitle ?? 'Not recorded'}</p>
            <p className="break-words text-sm text-muted-foreground">Your part: {yourPartText(assessment)}</p>
            {respond ? <p>{respond}</p> : null}
            {assessment.stage === 'released' ? <div className="flex flex-wrap items-center justify-between gap-3"><p className="flex items-center gap-2 text-sm text-muted-foreground"><CalendarDays aria-hidden="true" />Released <LocalInstant fallback="Not recorded" style="date-long" value={assessment.approvalDate} /></p><OverallRating assessment={assessment} /></div> : null}
          </article>
        );
      }} sorting={sortingFor(query.sort)} state={resolvedState} stateSlots={{ empty: <EmptyState description={filtered ? undefined : 'Risk assessments appear here when a Security Analyst releases one for your response, or releases one you requested.'} filtered={filtered} noun="risk assessments" onClearFilters={() => resetPage(clearedFilters)} />, error: <ErrorState noun="risk assessments" retry={() => router.refresh()} />, permission: <PermissionDeniedState area="risk assessments" /> }} totalCount={resolvedPagination.total} />
    </div>
  );
}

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

/** A risk as the view renders it: the released item, or (Phase 17, D-26) a participant item, masked while being prepared. */
type ViewRisk = AssessmentRiskListItem & { readonly beingPrepared?: boolean };

/* Phase 17 (D-26; 17-UI-SPEC §6.1): a risk the Security Analyst is still preparing: its number and one line, nothing else. */
function PreparingRisk({ risk }: { risk: ViewRisk }) {
  return (
    <Card role="listitem">
      <CardHeader className="gap-3">
        <CardTitle><h3 className="text-heading-sm text-foreground">{risk.riskNumber}</h3></CardTitle>
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Hourglass aria-hidden="true" className="size-4 shrink-0" />The Security Analyst is still preparing this risk. It shows here once it’s ready.</p>
      </CardHeader>
    </Card>
  );
}

/* §6.1 item 6 (X-39): `Your risk` beside the viewer's own; its response area and `Responses` after its read-only content. */
function ReleasedRisk({ children, controls, ownRisk = false, released, risk }: { children?: ReactNode; controls: readonly ControlImplementation[]; ownRisk?: boolean; released: boolean; risk: ViewRisk }) {
  if (risk.beingPrepared) return <PreparingRisk risk={risk} />;
  return (
    <Card role="listitem">
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* UI-SPEC §15.2: the Risk number is an h3, so a screen reader can move between Risks by heading. */}
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle><h3 className="text-heading-sm text-foreground">{risk.riskNumber}</h3></CardTitle>
            {ownRisk ? <Badge variant="outline">Your risk</Badge> : null}
          </div>
          {/* UL-04: the decorative released check (10 §15.2) only once the assessment is released, never before. */}
          {released ? <CheckCircle2 aria-label="Released risk" className="text-success" /> : null}
        </div>
        <p className="whitespace-pre-wrap text-sm text-foreground">{displayText(risk.riskStatement)}</p>
      </CardHeader>
      <CardContent className="grid gap-6">
        <ReleasedRiskDetails groupHeadingLevel={4} implementations={controls} risk={risk} />
        {children}
      </CardContent>
    </Card>
  );
}

/** Phase 17 (17-17): the participant's own response and the rounds, read by the page once a round has opened. */
export type ParticipantResponseProps = {
  assessmentId: string;
  myResponse: MyResponse | null;
  roundsView: ResponseRoundsView | null;
  searchOwners: (input: OwnerSearchInput) => Promise<OwnerSearchResult>;
};

export function ReleasedAssessmentDetailView({
  assessment,
  controlsByRisk = {},
  headerAction,
  response,
  risks = [],
  showMine = false,
  state,
}: {
  assessment?: ReleasedAssessmentDetailForActor;
  controlsByRisk?: ControlsByRisk;
  /** Phase 19 (19-UI-SPEC §1): `Print report`, then Export, rendered by the page after its reads. */
  headerAction?: ReactNode;
  /** Phase 17 (§6.3, §7, §8): the viewer's response and the rounds, once a round has opened. */
  response?: ParticipantResponseProps;
  risks?: readonly ViewRisk[];
  /** §6.2: the address asks for the viewer's own risks (`?risks=mine`). */
  showMine?: boolean;
  state: ReleasedAssessmentDetailState;
}) {
  if (state !== 'populated' || !assessment) return <AssessmentErrorNotice />;
  if (assessment.actor === 'participant' && assessment.participation) {
    return (
      <ParticipantAssessmentView
        assessment={assessment}
        controlsByRisk={controlsByRisk}
        headerAction={headerAction}
        participation={assessment.participation}
        response={response}
        risks={risks}
        showMine={showMine}
      />
    );
  }
  // Phase 17 (17-UI-SPEC §6.1, §6.6): Print report and Export once released, never before.
  const released = assessment.stage === 'released';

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
          <h2 className="text-heading-md text-foreground" id="released-risks">Identified risks</h2>
          <p className="mt-1 text-sm text-muted-foreground">Each Risk with its ratings, treatment and the controls that mitigate it.</p>
        </div>
        {risks.length > 0
          ? <div className="space-y-4" role="list">{risks.map((risk) => <ReleasedRisk controls={controlsByRisk[risk.documentId] ?? []} key={risk.documentId} released={released} risk={risk} />)}</div>
          : <p className="rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">{NO_RISKS}</p>}
      </section>
    </article>
  );
}

/*
 * UL-06 (17-UI-SPEC §15, R1 item 4): the route skeleton mirrors the participant page in its order (§6.1): the header's
 * eyebrow and h1, the stage notice line, the round panel's card, the overview's definition-list card and two risk cards.
 */
function SkeletonCard({ children, part }: { children: ReactNode; part: string }) {
  return <div className="grid gap-3 rounded-lg border border-border bg-card p-6" data-skeleton-part={part}>{children}</div>;
}

export function ReleasedAssessmentDetailSkeleton() {
  return (
    <section aria-label="Loading risk assessment" className="space-y-8" role="status">
      <span className="sr-only">Loading risk assessment</span>
      <div className="grid gap-2" data-skeleton-part="header"><Skeleton className="h-3 w-24" /><Skeleton className="h-8 w-2/3 max-w-md" /></div>
      <div data-skeleton-part="notice"><Skeleton className="h-4 w-full max-w-2xl" /></div>
      <SkeletonCard part="panel"><Skeleton className="h-6 w-48" /><Skeleton className="h-4 w-2/3" /><Skeleton className="h-9 w-40" /></SkeletonCard>
      <SkeletonCard part="definition-list">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => <div className="grid gap-1" key={index}><Skeleton className="h-3 w-24" /><Skeleton className="h-4 w-32" /></div>)}
        </div>
      </SkeletonCard>
      {['first', 'second'].map((key) => (
        <SkeletonCard key={key} part="risk"><Skeleton className="h-6 w-28" /><Skeleton className="h-4 w-full" /><Skeleton className="h-24 w-full" /></SkeletonCard>
      ))}
    </section>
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

/** §15: skeleton fields once loading has taken 300ms, so a quick load never flashes. */
function DelayedSkeleton({ label }: { label: string }) {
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

function ParticipantAssessmentView({ assessment, controlsByRisk, headerAction, participation, response, risks, showMine }: {
  assessment: ReleasedAssessmentDetailForActor;
  controlsByRisk: ControlsByRisk;
  headerAction?: ReactNode;
  participation: ParticipantViewFacts;
  response?: ParticipantResponseProps;
  risks: readonly ViewRisk[];
  showMine: boolean;
}) {
  const stage = assessment.stage;
  const released = stage === 'released';
  const notice = stageNoticeText(stage, participation);
  const StageIcon = participationStatusIcons[statusPresentation.stage[stage].iconName];
  const people = useMemo(() => participantsOf(participation, risks), [participation, risks]);
  const mine = response?.myResponse ?? null;
  const roundsView = response?.roundsView ?? null;
  const entries = useMemo(() => (roundsView ? responseEntriesByRisk(roundsView) : null), [roundsView]);
  const round = participation.responseRound;

  const body = (
    <>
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
        {assessment.aiAssisted ? <AiAssistanceNotice beforeRelease={!released} /> : null}
        <AssessmentOverviewFacts assessment={assessment} />
      </section>
      <ParticipantRisks
        assessmentId={response?.assessmentId ?? null}
        controlsByRisk={controlsByRisk}
        entries={entries}
        ownRiskIds={participation.ownRiskIds}
        released={released}
        requestId={assessment.assessmentRequest.documentId}
        responding={Boolean(mine)}
        risks={risks}
        showMine={showMine}
      />
    </>
  );

  return (
    <article aria-label={`Risk assessment ${assessment.assessmentNumber}`} className="space-y-8">
      <div className="grid gap-2">
        <p className="micro-label text-muted-foreground">{assessment.assessmentNumber}</p>
        <PageHeader
          action={released ? headerAction : undefined}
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
      <AssessmentLifecycleStepper status={assessment.assessmentStatus} />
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
function AssessmentOverviewFacts({ assessment }: { assessment: ReleasedAssessmentDetailForActor }) {
  return (
    <Card className="py-4"><CardContent className="px-4"><dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <div className="grid gap-1 sm:col-span-2 lg:col-span-3"><dt className="micro-label text-muted-foreground">Summary</dt><dd className="whitespace-pre-wrap text-sm text-foreground">{displayText(assessment.summary)}</dd></div>
      <Definition label="Assessment status" value={statusLabel('assessment', assessment.assessmentStatus)} />
      <Definition label="Overall rating" value={assessment.overallRating ? <RiskRatingBadge rating={assessment.overallRating} /> : 'Not recorded'} />
      <Definition label="Overall control effectiveness" value={assessment.overallControlEffectiveness ?? 'Not recorded'} />
      <Definition label="Assessment date" value={<LocalInstant fallback="Not recorded" style="date-long" value={assessment.assessmentDate} />} />
      <Definition label="Next review date" value={formatCalendarDate(assessment.nextReviewDate)} />
      {assessment.approvalDate ? <Definition label="Release date" value={<LocalInstant fallback="Not recorded" style="date-long" value={assessment.approvalDate} />} /> : null}
      <Definition label="Reviewed by" value={assessment.reviewedBy?.displayName ?? 'Not recorded'} />
      {assessment.approvedBy ? <Definition label="Released by" value={assessment.approvedBy.displayName} /> : null}
      <div className="grid gap-1 sm:col-span-2 lg:col-span-3"><dt className="micro-label text-muted-foreground">Overall risk rationale</dt><dd className="whitespace-pre-wrap text-sm text-foreground">{displayText(assessment.overallRiskRationale)}</dd></div>
      <div className="grid gap-1 sm:col-span-2 lg:col-span-3"><dt className="micro-label text-muted-foreground">Recommendations</dt><dd className="whitespace-pre-wrap text-sm text-foreground">{displayText(assessment.recommendationsSummary)}</dd></div>
    </dl></CardContent></Card>
  );
}

type ShowFilter = 'all' | 'mine';

/*
 * §6.1 item 6, §6.2: every active Risk, `Your risk` beside the number on the viewer's own, `Your response` where they
 * may respond, and `Responses` once one is submitted. `Show` appears only when the viewer owns some but not all, and is
 * kept in the address (`?risks=mine`) without a new read of the page.
 */
function ParticipantRisks({ assessmentId, controlsByRisk, entries, ownRiskIds, released, requestId, responding, risks, showMine }: {
  assessmentId: string | null;
  controlsByRisk: ControlsByRisk;
  entries: ReturnType<typeof responseEntriesByRisk> | null;
  ownRiskIds: readonly string[];
  released: boolean;
  requestId: string;
  responding: boolean;
  risks: readonly ViewRisk[];
  showMine: boolean;
}) {
  const own = useMemo(() => new Set(ownRiskIds), [ownRiskIds]);
  const ownCount = risks.filter((risk) => own.has(risk.documentId)).length;
  const offersFilter = ownCount > 0 && ownCount < risks.length;
  const [filter, setFilter] = useState<ShowFilter>(showMine && offersFilter ? 'mine' : 'all');
  const choose = (next: ShowFilter) => {
    setFilter(next);
    const url = new URL(window.location.href);
    if (next === 'mine') url.searchParams.set('risks', 'mine');
    else url.searchParams.delete('risks');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  };
  const shown = filter === 'mine' && offersFilter ? risks.filter((risk) => own.has(risk.documentId)) : risks;

  return (
    <section className="space-y-4" aria-labelledby="released-risks">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-heading-md text-foreground" id="released-risks">Identified risks</h2>
          <p className="mt-1 text-sm text-muted-foreground">Each Risk with its ratings, treatment and the controls that mitigate it.</p>
        </div>
        {offersFilter ? (
          <SegmentedControl
            label="Show"
            onValueChange={choose}
            options={[{ value: 'all', label: `All risks (${risks.length.toLocaleString('en-AU')})` }, { value: 'mine', label: `Your risks (${ownCount.toLocaleString('en-AU')})` }]}
            value={filter}
          />
        ) : null}
      </div>
      {shown.length > 0 ? (
        <div className="space-y-4" role="list">
          {shown.map((risk) => {
            const riskEntries = entries?.get(risk.documentId);
            return (
              <ReleasedRisk
                controls={controlsByRisk[risk.documentId] ?? []}
                key={risk.documentId}
                ownRisk={own.has(risk.documentId)}
                released={released}
                risk={risk}
              >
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
              </ReleasedRisk>
            );
          })}
        </div>
      ) : <p className="rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">{NO_RISKS}</p>}
    </section>
  );
}
