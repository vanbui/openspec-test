'use client';

import { ChevronRight, Download, SlidersHorizontal } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useMemo, useState, type ComponentType, type FormEvent } from 'react';

import { AlertUrgencyBadge } from '@/components/csrm/alert-urgency-badge';
import { DataTable, type DataTableColumn, type DataTableFilter } from '@/components/csrm/data-table';
import type { ExportButtonProps } from '@/components/csrm/export/export-button';
import { RecordLink } from '@/components/csrm/record-link';
import { RiskRatingBadge } from '@/components/csrm/risk-rating-badge';
import { SegmentedControl } from '@/components/csrm/segmented-control';
import { PresentedStatusBadge, StatusBadge, type TreatmentStatus } from '@/components/csrm/status-badge';
import { EmptyState, ErrorState, PermissionDeniedState } from '@/components/states/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { assessmentRatings } from '@/features/assessments/assessment-domain';
import type { ExportActionResult } from '@/features/exports/export-actions';
import { decisionReviewPresentation, riskPartLabels } from '@/features/treatment/treatment-status-presentation';

import {
  clearedMyRisksQuery,
  dueStateFilterLabels,
  isTracked,
  MY_RISK_DUE_STATES,
  MY_RISK_PARTS,
  MY_RISK_STAGES,
  MY_RISK_STATUSES,
  myRiskAssessmentHref,
  myRiskHref,
  myRisksExportQuery,
  myRisksFilterChips,
  myRisksFiltered,
  myRisksSearch,
  nextStepLabel,
  partsLabel,
  reviewByLabel,
  riskCountLabel,
  showLabels,
  sortingOf,
  sortOf,
  stageLabels,
  statusFilterLabels,
  treatmentCaption,
  type MyRiskItem,
  type MyRisksPagination,
  type MyRisksQuery,
  type MyRisksShow,
} from './my-risks-domain';

/*
 * Phase 20 (20-18; D-20, D-21, D-29; 20-UI-SPEC §2): "My risks and treatments", every person's list of the risks they
 * own, approve, treat or control. From 768px the DataTable with §2.2's columns and one link per row (UI-D4); below, a
 * block-link card per risk. The toolbar writes the URL's closed query, and the page reads the list again through the
 * typed server client; Strapi scopes every row to the viewer's parts, so nothing here decides who sees what (D-21).
 *
 * Export (X-30; F-W17) is a placeholder button: its press imports 19's export button and mounts it with openOnMount, as
 * 18-19's risk table does, so the export modules never load with the list.
 */
export const MY_RISKS_HEADING = 'My risks and treatments';
/** The export dialog's title (§2.1): `Export my risks and treatments`. */
const EXPORT_HEADING = 'my risks and treatments';
const EXPORT_LABEL = 'Export my risks and treatments';

export type MyRisksListState = 'populated' | 'empty' | 'error' | 'permission';

const ACCEPTED_CLASS = 'text-table text-foreground-secondary';

function TreatmentCell({ item, today }: { item: MyRiskItem; today: string }) {
  const caption = treatmentCaption(item, today);
  if (!isTracked(item) || !item.tracking) return <span className={ACCEPTED_CLASS}>{caption}</span>;
  const status = item.tracking.status as TreatmentStatus | null;
  const urgent = item.tracking.dueState === 'due-soon' && status !== 'Overdue' && status !== 'Complete';
  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex flex-wrap items-center gap-2">
        {status ? <StatusBadge family="treatment" value={status} /> : null}
        {urgent ? <AlertUrgencyBadge urgency="due-soon" /> : null}
      </div>
      <span className="text-xs text-foreground-secondary tabular-nums">{caption}</span>
    </div>
  );
}

function ReviewByCell({ item }: { item: MyRiskItem }) {
  const date = reviewByLabel(item);
  const state = item.decisionReview?.state;
  if (!date && !state) return null;
  const waiting = state === 'not-confirmed' || state === 'reviewer-missing' ? decisionReviewPresentation[state] : null;
  /* WT-22 (§1): a review due within its lead or on its date carries `Due soon`, and after it `Overdue`, as the urgency badge. */
  const urgency = state === 'overdue' ? 'overdue' : state === 'due' || state === 'due-soon' ? 'due-soon' : null;
  return (
    <div className="flex flex-col items-start gap-1">
      {date ? <span className="tabular-nums">{date}</span> : null}
      {waiting ? <PresentedStatusBadge presentation={waiting} /> : null}
      {urgency ? <AlertUrgencyBadge urgency={urgency} /> : null}
    </div>
  );
}

function NextStep({ item }: { item: MyRiskItem }) {
  const label = nextStepLabel(item.nextStep);
  return <span className={item.nextStep ? 'text-table font-medium text-foreground' : 'text-table text-foreground-secondary'}>{label}</span>;
}

const ownerText = (item: MyRiskItem): string => (item.treatmentOwner ? (item.treatmentOwner.isViewer ? 'You' : item.treatmentOwner.displayName ?? 'Not recorded') : '');

const isRating = (value: string | null): value is (typeof assessmentRatings)[number] => value !== null && (assessmentRatings as readonly string[]).includes(value);

const columns = (today: string, opensAnalystPage: boolean): DataTableColumn<MyRiskItem>[] => [
  { id: 'risk', accessorKey: 'riskNumber', header: 'Risk', enableSorting: true, numeric: 'identity', rowHeader: true, cell: (_value, item) => <RecordLink className="font-mono" href={myRiskHref(item, opensAnalystPage)}>{item.riskNumber ?? 'Not recorded'}</RecordLink> },
  { accessorKey: 'riskStatement', header: 'Risk statement', wrap: true, cell: (_value, item) => <span className="line-clamp-2">{item.riskStatement ?? 'Not recorded'}</span> },
  { accessorKey: 'parts', header: 'Your part', wrap: true, cell: (_value, item) => partsLabel(item.parts) },
  { id: 'residual-rating', accessorKey: 'residualRating', header: 'Residual rating', enableSorting: true, cell: (_value, item) => (isRating(item.residualRating) ? <RiskRatingBadge rating={item.residualRating} /> : <span className={ACCEPTED_CLASS}>Not rated</span>) },
  { id: 'resolve-by', accessorKey: 'tracking', header: 'Treatment', enableSorting: true, cell: (_value, item) => <TreatmentCell item={item} today={today} /> },
  { accessorKey: 'treatmentOwner', header: 'Treatment owner', cell: (_value, item) => ownerText(item) },
  { id: 'review-by', accessorKey: 'decisionReview', header: 'Review by', enableSorting: true, cell: (_value, item) => <ReviewByCell item={item} /> },
  { accessorKey: 'nextStep', header: 'Next step', cell: (_value, item) => <NextStep item={item} /> },
  {
    accessorKey: 'assessment',
    header: 'Assessment',
    cell: (_value, item) => (
      <div className="flex flex-col items-start gap-1">
        <RecordLink className="font-mono" href={myRiskAssessmentHref(item.assessment, opensAnalystPage)}>{item.assessment.assessmentNumber ?? 'Not recorded'}</RecordLink>
        <span className="text-xs text-foreground-secondary">{stageLabels[item.stage]}</span>
      </div>
    ),
  },
];

/*
 * §2.3: one block-link card per risk, to the row's one destination. The risk number is the one keyboard target, its
 * link stretched over the card, so the card's other lines are not underlined; the trailing chevron is the block link's
 * non-colour cue (design direction §4, block links).
 */
function RiskCard({ item, opensAnalystPage, today }: { item: MyRiskItem; opensAnalystPage: boolean; today: string }) {
  return (
    <div className="relative flex gap-3">
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <RecordLink className="font-mono text-sm after:absolute after:inset-0 after:content-['']" href={myRiskHref(item, opensAnalystPage)}>{item.riskNumber ?? 'Not recorded'}</RecordLink>
          {isRating(item.residualRating) ? <RiskRatingBadge rating={item.residualRating} /> : null}
        </div>
        <p className="line-clamp-3 break-words text-sm text-foreground">{item.riskStatement ?? 'Not recorded'}</p>
        <p className="text-xs text-foreground-secondary">Your part: {partsLabel(item.parts)}</p>
        <TreatmentCell item={item} today={today} />
        {item.nextStep ? <p className="text-sm font-medium text-foreground">Next step: {nextStepLabel(item.nextStep)}</p> : null}
      </div>
      <ChevronRight aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
    </div>
  );
}

const SHOW_OPTIONS = (['needs-you', 'open', 'closed'] as const).map((value) => ({ value, label: showLabels[value] }));
const selectClassName = 'block h-11 min-w-44 rounded-md border border-input bg-surface px-3 text-sm text-foreground md:h-9';

type SelectKey = 'part' | 'status' | 'dueState' | 'stage';
const SELECTS: ReadonlyArray<{ key: SelectKey; label: string; all: string; options: ReadonlyArray<readonly [string, string]> }> = [
  { key: 'part', label: 'Part', all: 'All parts', options: MY_RISK_PARTS.map((part) => [part, riskPartLabels[part]] as const) },
  { key: 'status', label: 'Status', all: 'All statuses', options: MY_RISK_STATUSES.map((status) => [status, statusFilterLabels[status]] as const) },
  { key: 'dueState', label: 'Due state', all: 'All', options: MY_RISK_DUE_STATES.map((state) => [state, dueStateFilterLabels[state]] as const) },
  { key: 'stage', label: 'Stage', all: 'All stages', options: MY_RISK_STAGES.map((stage) => [stage, stageLabels[stage]] as const) },
];

function FilterSelects({ query, onChange }: { query: MyRisksQuery; onChange: (changes: Partial<MyRisksQuery>) => void }) {
  return (
    <>
      {SELECTS.map((select) => (
        <label className="grid gap-1.5 text-sm font-medium text-foreground" key={select.key}>
          {select.label}
          <select
            aria-label={select.label}
            className={selectClassName}
            onChange={(event) => onChange({ [select.key]: event.target.value || undefined })}
            value={query[select.key] ?? ''}
          >
            <option value="">{select.all}</option>
            {select.options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      ))}
    </>
  );
}

type ExportButtonComponent = ComponentType<ExportButtonProps>;

export type MyRisksListProps = {
  items: readonly MyRiskItem[];
  pagination: MyRisksPagination;
  query: MyRisksQuery;
  /** The server's UTC calendar date, the day the due states were derived on (D-09). */
  today: string;
  state?: MyRisksListState;
  /** Whether the viewer may review assessments, so a risk before release opens on the analyst page; presentation only. */
  opensAnalystPage?: boolean;
  /** The list's export Server Action; absent hides Export. */
  exportAction?: (input: unknown) => Promise<ExportActionResult>;
};

export function MyRisksList({ exportAction, items, opensAnalystPage = false, pagination, query, state, today }: MyRisksListProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [ExportButton, setExportButton] = useState<ExportButtonComponent | null>(null);
  const tableColumns = useMemo(() => columns(today, opensAnalystPage), [opensAnalystPage, today]);
  const navigate = (next: MyRisksQuery) => {
    const search = myRisksSearch(next);
    router.replace(search ? `${pathname}?${search}` : pathname, { scroll: false });
  };
  const resetPage = (changes: Partial<MyRisksQuery>) => navigate({ ...query, ...changes, page: 1 });
  const chips = myRisksFilterChips(query);
  const filters: DataTableFilter[] = chips.map((chip) => ({ id: chip.id, label: chip.label, value: chip.value }));
  const filtered = myRisksFiltered(query);
  const clearFilters = () => navigate(clearedMyRisksQuery(query));
  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get('q');
    resetPage({ q: typeof value === 'string' ? value.trim().slice(0, 200) : '' });
  };
  const resolvedState: MyRisksListState = state ?? (items.length > 0 ? 'populated' : 'empty');
  const openExport = () => {
    void import('@/components/csrm/export/export-button').then((module) => setExportButton(() => module.ExportButton));
  };
  const exportQuery = myRisksExportQuery(query);
  const searchChip = chips.find((chip) => chip.id === 'q');

  const exportControl = !exportAction || resolvedState !== 'populated' ? null : ExportButton ? (
    <ExportButton
      action={exportAction}
      chips={chips.filter((chip) => chip.id !== 'q').map(({ label, value }) => ({ label, value }))}
      heading={EXPORT_HEADING}
      multiplePages={pagination.pageCount > 1}
      openOnMount
      query={exportQuery}
      {...(searchChip ? { search: searchChip.value } : {})}
      searchActive={Boolean(searchChip)}
      total={pagination.total}
      view="my-risks"
    />
  ) : (
    <Button aria-haspopup="dialog" aria-label={EXPORT_LABEL} onClick={openExport} type="button" variant="outline">
      <Download aria-hidden="true" className="size-4" />
      Export
    </Button>
  );

  const empty = query.show === 'needs-you' && !filtered
    ? <EmptyState description="Nothing is due, and no decision or review is waiting for you." kind="cleared" noun="risks need you" title="No risks need you" />
    : filtered
      ? <EmptyState filtered noun="risks" onClearFilters={clearFilters} title="No risks match these filters" />
      : <EmptyState description="Risks appear here when you’re named as a risk owner, executive approver, treatment owner or control owner on a risk assessment." noun="risks" title="No risks yet" />;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end" data-print="hidden">
        <form className="flex flex-1 gap-2" onSubmit={search} role="search">
          <label className="grid flex-1 gap-1.5 text-sm font-medium text-foreground">
            Search risks
            <Input aria-label="Search risks" defaultValue={query.q} key={query.q} maxLength={200} name="q" type="search" />
          </label>
          <Button className="self-end max-md:min-h-11" type="submit">Search</Button>
        </form>
        <SegmentedControl<MyRisksShow> label="Show" onValueChange={(show) => resetPage({ show })} options={SHOW_OPTIONS} value={query.show} />
        <div className="hidden gap-3 md:flex md:flex-wrap md:items-end"><FilterSelects onChange={resetPage} query={query} /></div>
        <Sheet>
          <SheetTrigger asChild>
            <Button className="min-h-11 md:hidden" size="sm" type="button" variant="outline"><SlidersHorizontal aria-hidden="true" />Filters</Button>
          </SheetTrigger>
          <SheetContent className="w-full overflow-y-auto sm:max-w-full" side="right">
            <SheetHeader>
              <SheetTitle>Filter my risks</SheetTitle>
              <SheetDescription>Choose which of your risks to show.</SheetDescription>
            </SheetHeader>
            <div className="grid gap-4 px-4"><FilterSelects onChange={resetPage} query={query} /></div>
            <div className="p-4">
              <SheetClose asChild><Button className="min-h-11 w-full" type="button">{`Show ${riskCountLabel(pagination.total)}`}</Button></SheetClose>
            </div>
          </SheetContent>
        </Sheet>
        {exportControl ? <div className="md:ml-auto">{exportControl}</div> : null}
      </div>
      <DataTable
        ariaLabel={MY_RISKS_HEADING}
        columns={tableColumns}
        countLabel={riskCountLabel}
        data={[...items]}
        densityUserId="my-risks"
        filters={filters}
        getRowId={(item) => item.id}
        loadingLabel="Loading your risks"
        onClearFilter={(id) => resetPage(id === 'q' ? { q: '' } : { [id]: undefined })}
        onClearFilters={clearFilters}
        onPageChange={(page) => navigate({ ...query, page })}
        onPageSizeChange={(pageSize) => resetPage({ pageSize })}
        onSortingChange={(sorting) => {
          /* §2.1: the Treatment column sorts by its resolve date; no sort returns to the server's default order. */
          const sort = sortOf(sorting);
          const { sort: _previous, ...rest } = query;
          navigate({ ...rest, ...(sort ? { sort } : {}), page: 1 });
        }}
        page={pagination.page}
        pageSize={pagination.pageSize}
        renderMobileCard={(item) => <RiskCard item={item} opensAnalystPage={opensAnalystPage} today={today} />}
        sorting={sortingOf(query.sort)}
        state={resolvedState}
        stateSlots={{
          empty,
          error: <ErrorState noun="your risks" retry={() => router.refresh()} />,
          permission: <PermissionDeniedState area="your risks" />,
        }}
        totalCount={pagination.total}
      />
    </div>
  );
}
