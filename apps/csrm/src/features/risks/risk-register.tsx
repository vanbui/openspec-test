'use client';

import type { SortingState } from '@tanstack/react-table';
import { Archive, ChevronDown, Grid3x3, Table2, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AlertUrgencyBadge } from '@/components/csrm/alert-urgency-badge';
import { DataTable, type DataTableColumn, type DataTableFilter } from '@/components/csrm/data-table';
import { RecordLink } from '@/components/csrm/record-link';
import { RiskRatingBadge } from '@/components/csrm/risk-rating-badge';
import { SegmentedControl } from '@/components/csrm/segmented-control';
import { StatusBadge, statusLabel } from '@/components/csrm/status-badge';
import { EmptyState, ErrorState, PermissionDeniedState } from '@/components/states/states';
import { Button, buttonVariants } from '@/components/ui/button';
import { readStoredColumnChoice, resolveColumnChoice, writeStoredColumnChoice } from '@/components/csrm/column-choice-storage';
import { formatTreatmentDate, statusLine } from '@/features/treatment/treatment-domain';
import { decisionReviewStateLabels, riskPartLabels } from '@/features/treatment/treatment-status-presentation';
import type { ResolvedView, SavedViewSummary } from '@/features/risk-table/risk-table-view';
import type { RelationSearch } from './risk-relation-combobox';
import { loadViewsMenu } from '@/features/risk-table/views-menu-loader';
import { formatRiskTargetDate, isAcceptedRiskRow, riskRegisterCardMarker, riskRegisterClosedCaption, riskRegisterScopeLabel, riskRegisterSortValues, riskRegisterStageMarker, riskRegisterWithdrawnNotice, type RegisterDisplay, type RiskTreatmentDueState } from './risk-domain';
import { columnChoiceOfView, REGISTER_BUILT_IN_VIEWS, REGISTER_COLUMN_KEYS, REGISTER_COLUMN_LIST_KEY, REGISTER_OFFERED_KEYS, REGISTER_STANDARD_COLUMNS, REGISTER_VIEW_KEY, registerQueryOfView, registerViewModified, registerViewOfQuery, rememberedRegisterView, rememberRegisterView } from './register-views';
import type { RiskRegisterItem, RiskRegisterPayload, RiskRegisterQuery } from './risk-schema';
import { riskRegisterFilterChips } from './risk-register-chips';
import { RiskRegisterFilters, type RiskRegisterPickerOptions } from './risk-register-filters';

type RiskRegisterState = 'populated' | 'loading' | 'empty' | 'error' | 'permission';
type Pagination = RiskRegisterPayload['meta']['pagination'];

export type RiskRegisterTableProps = {
  densityUserId: string;
  pagination: Pagination;
  pickerOptions: RiskRegisterPickerOptions;
  query: RiskRegisterQuery;
  risks: readonly RiskRegisterItem[];
  selectedLabels: RiskRegisterPayload['meta']['selectedLabels'];
  searchRelations?: RelationSearch;
  state?: RiskRegisterState;
  /** Phase 20 (20-21; D-23): the analyst's own and shared views under `risk-register`, read against the register's keys. */
  savedViews?: readonly SavedViewSummary[];
  /** The server's UTC calendar date, for the treatment's due phrase (X-62); the client never works one out. */
  today?: string;
  /** The address carried no parameter at all, so the last view used may apply (a remembered view never replaces an address). */
  addressEmpty?: boolean;
  /** 21-13 (D-15; UI-D17): the page's display, kept in the address while the filters change; never part of a view. */
  display?: RegisterDisplay;
  /** The heat map the server page rendered, drawn in the table's place in the heat-map display (form 15). */
  heatMap?: ReactNode;
};

/*
 * Phase 18's views menu, loaded on demand (20-21; F-B19; E-1): the register's first load carries only the pill. A hover or
 * focus fetches its code; a press mounts it open in the pill's place once the code is in.
 */
const ViewsMenu = dynamic(() => loadViewsMenu().then((module) => module.ViewsMenu), { ssr: false });
const defaultChoice = REGISTER_COLUMN_KEYS.map((id) => ({ id, header: id, defaultVisible: REGISTER_STANDARD_COLUMNS.includes(id) }));

/* 21-13 (UI-SPEC §6; X-9): `Show as`'s two displays, the address's `display` values. */
const displayOptions = [{ value: 'table', label: 'Table', icon: Table2 }, { value: 'heat-map', label: 'Heat map', icon: Grid3x3 }] as const;

const filterKeys = ['q', 'treatmentStatus', 'inherentRating', 'residualRating', 'riskOwner', 'treatmentOwner', 'assessment', 'system', 'asset', 'mitigationStatus', 'state', 'stage', 'treatmentAction', 'dueState', 'assessmentType', 'division', 'businessUnit', 'control', 'riskType', 'progress', 'decisionReview', 'inherentLikelihood', 'inherentConsequence', 'residualLikelihood', 'residualConsequence', 'exception', 'mitigationEffectiveness', 'impactedSystem', 'targetDateFrom', 'targetDateTo'] as const;

function riskHref(documentId: string) { return `/app/risks/${encodeURIComponent(documentId)}`; }
function assessmentHref(documentId: string) { return `/app/review/assessments/${encodeURIComponent(documentId)}`; }

function searchParametersFor(query: RiskRegisterQuery, display?: RegisterDisplay): URLSearchParams {
  const params = new URLSearchParams();
  for (const key of filterKeys) {
    const value = query[key];
    if (value) params.set(key, String(value));
  }
  params.set('sort', query.sort);
  if (query.page > 1) params.set('page', String(query.page));
  params.set('pageSize', String(query.pageSize));
  if (display === 'heat-map') params.set('display', display);
  return params;
}

function sortingFor(sort: RiskRegisterQuery['sort']): SortingState {
  const [id, direction] = sort.split(':') as [string, 'asc' | 'desc'];
  return [{ id, desc: direction === 'desc' }];
}

function sortFor(sorting: SortingState): RiskRegisterQuery['sort'] {
  const first = sorting[0];
  const candidate = `${first?.id ?? 'targetDate'}:${first?.desc ? 'desc' : 'asc'}`;
  return riskRegisterSortValues.includes(candidate as RiskRegisterQuery['sort']) ? candidate as RiskRegisterQuery['sort'] : 'targetDate:asc';
}

/* The stored treatment status, verbatim, through the shared status mapping; Overdue is a clock, never a severity triangle. */
function TreatmentStatus({ status }: { status: RiskRegisterItem['treatmentStatus'] }) {
  if (!status) return <span>Not provided</span>;
  return <StatusBadge family="treatment" value={status} />;
}

/*
 * The treatment status, then for a tracked treatment X-62's caption `{progress} · {due phrase}` from the served due state
 * (20-21; 20-UI-SPEC §6.1), and Accepted on a caption line for a released Risk with Accept (D-41, D-44, UI-SPEC §9.5).
 */
function TreatmentStatusCell({ risk, today }: { risk: RiskRegisterItem; today: string }) {
  const line = risk.treatmentProgress && risk.treatmentStatus ? statusLine({ status: risk.treatmentStatus, progress: risk.treatmentProgress, dueState: risk.treatmentDueState, resolveDate: risk.resolveDate }, today) : null;
  return <div><TreatmentStatus status={risk.treatmentStatus} />{line ? <p className="max-w-28 whitespace-normal text-xs text-foreground-secondary">{line.caption}</p> : null}{isAcceptedRiskRow(risk) ? <p className="text-xs text-foreground-secondary">Accepted</p> : null}</div>;
}

const optionalDate = (value: string | null | undefined) => value ? <time className="tabular-nums" dateTime={value}>{formatTreatmentDate(value)}</time> : 'Not provided';

/*
 * The Overdue marker follows the server's treatment due state only; the client never compares dates
 * (D-04, D-26). It is the dense urgency form, so it reads as time-bound work and never as the High
 * severity triangle (UI-D13).
 */
function TargetDate({ value, dueState }: { value: string | null; dueState: RiskTreatmentDueState }) {
  if (!value) return <span>No target date</span>;
  return <span className="inline-flex flex-wrap items-center gap-1 tabular-nums"><time dateTime={value}>{formatRiskTargetDate(value)}</time>{dueState === 'overdue' ? <AlertUrgencyBadge density="dense" urgency="overdue" /> : null}</span>;
}

/*
 * The Related assessment link, then the Risk's stage in words on a caption line (D-44, UI-SPEC §9.5). The
 * stage is the server's; it is never shown by colour alone (UI-D36).
 */
function RelatedAssessment({ risk, linkClassName, marker }: { risk: RiskRegisterItem; linkClassName?: string; marker: string }) {
  return <div><RecordLink className={linkClassName} href={assessmentHref(risk.assessment.documentId)}>{risk.assessment.assessmentNumber}</RecordLink><p className="text-xs text-foreground-secondary">{marker}</p></div>;
}

export function RiskRegisterAccessDenied() {
  return <PermissionDeniedState area="the Risk register" />;
}

export function RiskRegisterInvalidFilterState() {
  return (
    <section className="space-y-2 rounded-lg border border-border bg-surface p-6 text-center" role="alert">
      <h2 className="text-heading-md text-foreground">Risk register filters are invalid</h2>
      <p className="text-sm text-muted-foreground">Check the Target date range, or clear the invalid filters to return to the register.</p>
      <Link className={buttonVariants({ variant: 'outline' })} href="/app/risks">Clear invalid filters</Link>
    </section>
  );
}

export function RiskRegisterTable({ addressEmpty = false, densityUserId, display, heatMap, pagination, pickerOptions, query, risks, savedViews = [], searchRelations, selectedLabels, state, today = '' }: RiskRegisterTableProps) {
  const pathname = usePathname();
  const router = useRouter();
  const outOfRange = pagination.total > 0 && query.page > Math.max(1, pagination.pageCount);
  const resolvedState = outOfRange ? 'loading' : state ?? (risks.length ? 'populated' : 'empty');
  const navigate = (next: RiskRegisterQuery) => router.replace(`${pathname}?${searchParametersFor(next, display).toString()}`, { scroll: false });
  const resetPage = (changes: Partial<RiskRegisterQuery>) => navigate({ ...query, ...changes, page: 1 });
  const clearFilters = () => resetPage({ q: '', treatmentStatus: undefined, inherentRating: undefined, residualRating: undefined, riskOwner: undefined, treatmentOwner: undefined, assessment: undefined, system: undefined, asset: undefined, mitigationStatus: undefined, state: undefined, stage: undefined, treatmentAction: undefined, dueState: undefined, assessmentType: undefined, division: undefined, businessUnit: undefined, control: undefined, riskType: undefined, progress: undefined, decisionReview: undefined, inherentLikelihood: undefined, inherentConsequence: undefined, residualLikelihood: undefined, residualConsequence: undefined, exception: undefined, mitigationEffectiveness: undefined, impactedSystem: undefined, targetDateFrom: undefined, targetDateTo: undefined });

  /*
   * Phase 20 (20-21; D-23; X-59, X-61): the register's views. The view in use is the one last chosen in this browser
   * (Standard by default, UI-D11); its filters and sort live in the address, its columns in the column choice. Choosing
   * one writes both, so a figure link and a view open the same exact set.
   */
  const [views, setViews] = useState<readonly SavedViewSummary[]>(savedViews);
  const [viewId, setViewId] = useState('builtin:standard');
  const [shownColumns, setShownColumns] = useState<readonly string[]>(REGISTER_STANDARD_COLUMNS);
  const [tableKey, setTableKey] = useState(0);
  const [menu, setMenu] = useState<'closed' | 'open'>('closed');
  const readColumns = () => setShownColumns(resolveColumnChoice(defaultChoice, readStoredColumnChoice(REGISTER_COLUMN_LIST_KEY)).visible);
  const resolve = (id: string): ResolvedView | null => {
    const builtIn = REGISTER_BUILT_IN_VIEWS.find((view) => view.id === id);
    if (builtIn) return { ...builtIn, builtIn: true, saved: null };
    const saved = views.find((view) => view.id === id);
    return saved?.definition ? { id: saved.id, name: saved.name, builtIn: false, definition: saved.definition, saved } : null;
  };
  const current = resolve(viewId) ?? { ...REGISTER_BUILT_IN_VIEWS[0]!, builtIn: true, saved: null };
  const working = registerViewOfQuery(query, shownColumns);
  const showView = (view: ResolvedView, options?: { keep?: boolean }) => {
    setViewId(view.id);
    rememberRegisterView(view.id);
    if (options?.keep) return;
    writeStoredColumnChoice(REGISTER_COLUMN_LIST_KEY, columnChoiceOfView(view.definition));
    readColumns();
    setTableKey((key) => key + 1);
    const params = new URLSearchParams(registerQueryOfView(view.definition));
    params.set('pageSize', String(query.pageSize));
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  useEffect(() => {
    readColumns();
    const remembered = resolve(rememberedRegisterView() ?? '');
    if (!remembered) return;
    if (addressEmpty && remembered.id !== 'builtin:standard') showView(remembered);
    else setViewId(remembered.id);
    // Once, on arrival.
  }, []);

  useEffect(() => {
    if (outOfRange) navigate({ ...query, page: Math.max(1, pagination.pageCount) });
  }, [outOfRange, pagination.pageCount, query]);

  // A chip names its record by the server's selected label, else the picker's option (D-32: an assessment by its number and request title).
  const pickerKinds = { riskOwner: 'owners', treatmentOwner: 'owners', assessment: 'assessments', system: 'systems', asset: 'assets', control: 'controls', riskType: 'riskTypes' } as const;
  // The register read labels its relation filters; a control or Risk Type is named from the page's options (20-21).
  const labelFor = (key: keyof typeof pickerKinds) => (key === 'control' || key === 'riskType' ? undefined : selectedLabels[key]?.label)
    ?? pickerOptions[pickerKinds[key]].find((option) => option.documentId === query[key])?.label
    ?? query[key] ?? '';
  const filters = useMemo<DataTableFilter[]>(() => riskRegisterFilterChips(query, labelFor), [pickerOptions, query, selectedLabels]);

  if (resolvedState === 'permission') return <RiskRegisterAccessDenied />;

  // D-08, D-45: only the explicit Withdrawn state lists withdrawn Risks, so every row it serves is one (16-UI-SPEC §11.2).
  const withdrawnList = query.state === 'withdrawn';
  const withdrawnBadge = withdrawnList ? <StatusBadge family="risk" value="withdrawn" /> : null;

  const columns: DataTableColumn<RiskRegisterItem>[] = [
    { accessorKey: 'riskNumber', header: 'Risk number', enableSorting: true, numeric: 'identity', cell: (_value, risk) => {
      const link = <RecordLink href={riskHref(risk.documentId)}>{risk.riskNumber}</RecordLink>;
      const closed = riskRegisterClosedCaption(risk.closedOn);
      return withdrawnList || closed ? <div className="grid justify-items-start gap-1">{link}{withdrawnBadge}{closed ? <p className="text-xs text-foreground-secondary">{closed}</p> : null}</div> : link;
    } },
    { accessorKey: 'riskStatement', header: 'Statement', enableSorting: true, wrap: true, cell: (_value, risk) => risk.riskStatement ? <RecordLink className="line-clamp-2" href={riskHref(risk.documentId)} title={risk.riskStatement}>{risk.riskStatement}</RecordLink> : 'Not provided' },
    { accessorKey: 'inherentRating', header: 'Inherent rating', enableSorting: true, cell: (_value, risk) => risk.inherentRating ? <RiskRatingBadge rating={risk.inherentRating} /> : 'Not provided' },
    { accessorKey: 'residualRating', header: 'Residual rating', enableSorting: true, cell: (_value, risk) => risk.residualRating ? <RiskRatingBadge rating={risk.residualRating} /> : 'Not provided' },
    { accessorKey: 'treatmentStatus', header: 'Treatment status', enableSorting: true, cell: (_value, risk) => <TreatmentStatusCell risk={risk} today={today} /> },
    { accessorKey: 'treatmentOwner', header: 'Treatment owner', enableSorting: true, cell: (_value, risk) => risk.treatmentOwner?.displayName ?? 'Unassigned' },
    { accessorKey: 'targetDate', header: 'Target date', enableSorting: true, cell: (_value, risk) => <TargetDate dueState={risk.treatmentDueState} value={risk.targetDate} /> },
    { accessorKey: 'assessment', header: 'Related assessment', enableSorting: true, cell: (_value, risk) => <RelatedAssessment marker={riskRegisterStageMarker(risk)} risk={risk} /> },
    { accessorKey: 'assessmentType', header: 'Assessment type', enableSorting: true, cell: (_value, risk) => riskRegisterScopeLabel(risk.assessmentType) },
    { accessorKey: 'division', header: 'Division', cell: (_value, risk) => riskRegisterScopeLabel(risk.division) },
    { accessorKey: 'businessUnit', header: 'Business unit', cell: (_value, risk) => riskRegisterScopeLabel(risk.businessUnit) },
    { accessorKey: 'treatmentProgress', header: 'Progress', cell: (_value, risk) => risk.treatmentProgress ? statusLabel('treatment', risk.treatmentProgress) : 'Not provided' },
    { accessorKey: 'resolveDate', header: 'Resolve by', enableSorting: true, cell: (_value, risk) => risk.resolveDate ? optionalDate(risk.resolveDate) : 'No resolve date' },
    { accessorKey: 'decisionReview', header: 'Decision review', cell: (_value, risk) => risk.decisionReview && risk.decisionReview.state !== 'later' ? decisionReviewStateLabels[risk.decisionReview.state] : null },
    { accessorKey: 'closedOn', header: 'Closed on', cell: (_value, risk) => optionalDate(risk.closedOn) },
    { id: 'decidedBy', accessorKey: 'decision', header: 'Decided by', cell: (_value, risk) => risk.decision?.decidedBy.displayName ?? 'Not provided' },
    { id: 'authority', accessorKey: 'decision', header: 'Authority', cell: (_value, risk) => risk.decision ? riskPartLabels[risk.decision.authority] : 'Not provided' },
    { id: 'reviewBy', accessorKey: 'decisionReview', header: 'Review by', enableSorting: true, cell: (_value, risk) => optionalDate(risk.decisionReview?.date) },
  ];
  const removeFilter = (id: string) => resetPage({ [id]: id === 'q' ? '' : undefined });
  const heatMapDisplay = display === 'heat-map';
  // Show as keeps every filter and the search; the table opens at its first page (UI-SPEC §6).
  const showAs = <SegmentedControl label="Show as" onValueChange={(next: RegisterDisplay) => router.replace(`${pathname}?${searchParametersFor({ ...query, page: 1 }, next).toString()}`, { scroll: false })} options={displayOptions} value={display ?? 'table'} />;
  const pill = <Button className="rounded-full" onClick={() => void loadViewsMenu().then(() => setMenu('open'), () => undefined)} onFocus={() => void loadViewsMenu().catch(() => undefined)} onPointerEnter={() => void loadViewsMenu().catch(() => undefined)} size="sm" type="button" variant="outline">View: {current.name}<ChevronDown aria-hidden="true" /></Button>;

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-2">
      {showAs}
      {/* The heat map has no View:, Columns, density or pagination (UI-SPEC §6); a view never sets the display (UI-D17). */}
      {heatMapDisplay ? null : <div className="max-md:hidden" onKeyDownCapture={readColumns} onPointerDownCapture={readColumns}>{menu === 'open' ? <ViewsMenu builtIns={REGISTER_BUILT_IN_VIEWS} current={current} defaultOpen definition={working} modified={registerViewModified(current.definition, working)} offeredKeys={REGISTER_OFFERED_KEYS} onReset={() => showView(current)} onSelect={showView} onViewsChange={(update) => setViews(update)} viewKey={REGISTER_VIEW_KEY} views={views} /> : pill}</div>}
    </div>
    <RiskRegisterFilters activeCount={filters.length} disabled={resolvedState === 'loading'} onChange={resetPage} pickerOptions={pickerOptions} query={query} searchRelations={searchRelations} />
    {withdrawnList ? <p className="flex items-start gap-2 text-sm text-foreground-secondary"><Archive aria-hidden="true" className="mt-0.5 size-4 shrink-0" />{riskRegisterWithdrawnNotice}</p> : null}
    {heatMapDisplay ? <>
      {/* The table's chips and Clear filters, drawn here so the shared data table is unchanged. */}
      {filters.length > 0 ? <div className="flex flex-wrap items-center gap-2">
        {filters.map((filter) => <span className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-surface-muted px-2 text-xs text-foreground" key={filter.id}>{filter.label}: {filter.value}<Button aria-label={`Remove ${filter.label} filter`} data-print="hidden" onClick={() => removeFilter(filter.id)} size="icon-xs" type="button" variant="ghost"><X aria-hidden="true" /></Button></span>)}
        <Button data-print="hidden" onClick={clearFilters} size="sm" type="button" variant="link">Clear filters</Button>
      </div> : null}
      {heatMap}
    </> : <DataTable key={tableKey} ariaLabel="Risk Register results" columnChoice={{ listKey: REGISTER_COLUMN_LIST_KEY, offered: columns.map((column) => ({ id: column.id ?? column.accessorKey, header: column.header, defaultVisible: REGISTER_STANDARD_COLUMNS.includes(column.id ?? column.accessorKey) })) }} columns={columns} data={[...risks]} densityUserId={densityUserId} filters={filters} getRowId={(risk) => risk.documentId} onClearFilter={removeFilter} onClearFilters={clearFilters} onPageChange={(page) => navigate({ ...query, page })} onPageSizeChange={(pageSize) => resetPage({ pageSize: pageSize as RiskRegisterQuery['pageSize'] })} onSortingChange={(sorting) => resetPage({ sort: sortFor(sorting) })} page={pagination.page} pageSize={pagination.pageSize} pageSizeOptions={[10, 25, 50]} renderMobileCard={(risk) => <article className="space-y-3"><div className="flex flex-wrap items-start justify-between gap-3"><span className="inline-flex min-w-0 grow basis-24 flex-wrap items-center gap-2"><RecordLink className="inline-flex min-h-11 items-center tabular-nums" href={riskHref(risk.documentId)}>{risk.riskNumber}</RecordLink>{withdrawnBadge}</span><TreatmentStatus status={risk.treatmentStatus} /></div><p className="line-clamp-3 text-sm text-foreground">{risk.riskStatement ?? 'Not provided'}</p><dl className="grid grid-cols-2 gap-2 text-sm"><div><dt className="text-muted-foreground">Inherent</dt><dd>{risk.inherentRating ? <RiskRatingBadge rating={risk.inherentRating} /> : 'Not provided'}</dd></div><div><dt className="text-muted-foreground">Residual</dt><dd>{risk.residualRating ? <RiskRatingBadge rating={risk.residualRating} /> : 'Not provided'}</dd></div><div><dt className="text-muted-foreground">Treatment owner</dt><dd>{risk.treatmentOwner?.displayName ?? 'Unassigned'}</dd></div><div><dt className="text-muted-foreground">Target date</dt><dd><TargetDate dueState={risk.treatmentDueState} value={risk.targetDate} /></dd></div></dl><RelatedAssessment linkClassName="inline-flex min-h-11 items-center text-sm" marker={riskRegisterCardMarker(risk)} risk={risk} /></article>} sorting={sortingFor(query.sort)} state={resolvedState} loadingLabel="Loading Risk Register" stateSlots={{ empty: <EmptyState filtered={filters.length > 0} noun="Risks" onClearFilters={clearFilters} />, error: <ErrorState noun="the Risk register" retry={() => router.refresh()} />, permission: <RiskRegisterAccessDenied /> }} totalCount={pagination.total} />}
  </div>;
}
