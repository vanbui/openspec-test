'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';

import { DataTable, type DataTableColumn, type DataTableFilter } from '@/components/csrm/data-table';
import { LocalInstant, useViewerTimeZone } from '@/components/csrm/local-time';
import { nativeSelectClassName } from '@/components/csrm/native-select';
import { RecordLink } from '@/components/csrm/record-link';
import { EmptyState, ErrorState, PermissionDeniedState } from '@/components/states/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { OwnerCombobox, type OwnerSearchInput, type OwnerSearchResult } from '@/features/assessments/owner-combobox';
import type { ActiveUser } from '@/features/assessments/assessment-schema';
import { cn } from '@/lib/utils';
import { formatInstant } from '@/lib/time/format-instant';
import {
  CHANGE_AREAS,
  CHANGED_BY_ORIGINS,
  COULD_NOT_BE_READ,
  NOT_RECORDED,
  UNREADABLE_SHEET_LINE,
  changeActionLabel,
  changeAreaLabel,
  changeCellLines,
  changeLogChipNames,
  changeLogChips,
  changeLogSearch,
  changeFieldLabel,
  changeFieldValue,
  changedByLabel,
  fieldCountLine,
  hasChangeLogFilters,
  isUnreadableChange,
  readChangeLogQuery,
  subjectHref,
  unreadableChangeCells,
  unreadablePageNote,
  withoutChangeLogFilter,
  type ChangeArea,
  type ChangeLogQuery,
} from './access-review-domain';
import type { AccessReviewPagination, ConfigurationChange, ConfigurationChangeItem, ConfigurationChangeUnreadable } from './access-review-schema';

/*
 * The change log (22-19; D-12; X-78; 22-UI-SPEC §10 and pilot amendment 10): a DataTable, newest first, both densities,
 * the sticky `When` first, and a card per change below 768px. An unreadable change keeps its place with `Couldn’t be
 * read` and `Not recorded` cells, and the page note above the table counts them, so the total equals the rows shown.
 * Filters live in the address and replace it; the route reads again on the server.
 */

export const ACCESS_REVIEW_PERMISSION_TITLE = 'You don’t have permission to view the access review';
export const ACCESS_REVIEW_PERMISSION_DESCRIPTION = 'Role holders and the change log are for the Admin.';

export function AccessReviewPermissionState() {
  return <PermissionDeniedState description={ACCESS_REVIEW_PERMISSION_DESCRIPTION} title={ACCESS_REVIEW_PERMISSION_TITLE} />;
}

type Row = { id: string; item: ConfigurationChangeItem };

const densityUserId = 'admin-change-log';
const pageSizeOptions = [10, 25, 50, 100] as const;

function Lines({ lines }: { lines: readonly string[] }) {
  return (
    <div className="grid gap-0.5 py-2">
      {lines.map((line, index) => <span className="line-clamp-2 block" key={`${index}-${line}`}>{line}</span>)}
    </div>
  );
}

function SubjectCell({ change }: { change: ConfigurationChange }) {
  const href = subjectHref(change);
  return href ? <RecordLink href={href}>{change.subjectLabel}</RecordLink> : <span>{change.subjectLabel}</span>;
}

function readable(row: Row): ConfigurationChange | null {
  return isUnreadableChange(row.item) ? null : row.item;
}

function unreadableCells(row: Row) {
  return unreadableChangeCells(row.item as ConfigurationChangeUnreadable);
}

function DetailsButton({ onOpen, row }: { onOpen: (row: Row) => void; row: Row }) {
  const zone = useViewerTimeZone();
  const instant = formatInstant(row.item.createdAt, { zone, style: 'date-time' });
  return (
    <Button onClick={() => onOpen(row)} size="sm" type="button" variant="ghost">
      Details{instant ? <span className="sr-only">{` of the change on ${instant}`}</span> : null}
    </Button>
  );
}

function columns(onOpen: (row: Row) => void): DataTableColumn<Row>[] {
  return [
    {
      id: 'when',
      accessorKey: 'id',
      header: 'When',
      cell: (_value, row) => <span className="tabular-nums"><LocalInstant fallback={NOT_RECORDED} style="date-time" value={row.item.createdAt} /></span>,
    },
    {
      id: 'changedBy',
      accessorKey: 'item',
      header: 'Changed by',
      cell: (_value, row) => {
        const change = readable(row);
        return change ? changedByLabel(change.changedBy) : unreadableCells(row).changedBy;
      },
    },
    {
      id: 'area',
      accessorKey: 'item',
      header: 'Area',
      cell: (_value, row) => {
        const change = readable(row);
        return change ? changeAreaLabel(change.area) : unreadableCells(row).area;
      },
    },
    {
      id: 'subject',
      accessorKey: 'item',
      header: 'Subject',
      wrap: true,
      cell: (_value, row) => {
        const change = readable(row);
        return change ? <SubjectCell change={change} /> : unreadableCells(row).subject;
      },
    },
    {
      id: 'change',
      accessorKey: 'item',
      header: 'Change',
      cell: (_value, row) => {
        const change = readable(row);
        return change ? changeActionLabel(change.action) : unreadableCells(row).change;
      },
    },
    {
      id: 'before',
      accessorKey: 'item',
      header: 'Before',
      wrap: true,
      cell: (_value, row) => {
        const change = readable(row);
        return <Lines lines={change ? changeCellLines(change.fields, 'before', change) : [unreadableCells(row).before]} />;
      },
    },
    {
      id: 'after',
      accessorKey: 'item',
      header: 'After',
      wrap: true,
      cell: (_value, row) => {
        const change = readable(row);
        return <Lines lines={change ? changeCellLines(change.fields, 'after', change) : [unreadableCells(row).after]} />;
      },
    },
    {
      id: 'reason',
      accessorKey: 'item',
      header: 'Reason',
      wrap: true,
      cell: (_value, row) => {
        const change = readable(row);
        const reason = change ? change.reason : unreadableCells(row).reason;
        return reason === null ? <span className="text-foreground-secondary">{NOT_RECORDED}</span> : <span className="line-clamp-2">{reason}</span>;
      },
    },
    {
      id: 'details',
      accessorKey: 'id',
      header: 'Details',
      headerHidden: true,
      cell: (_value, row) => <DetailsButton onOpen={onOpen} row={row} />,
    },
  ];
}

function ChangeCard({ onOpen, row }: { onOpen: (row: Row) => void; row: Row }) {
  const change = readable(row);
  if (!change) {
    return (
      <div className="grid gap-1">
        <p className="text-sm font-medium text-foreground">{COULD_NOT_BE_READ}</p>
        <p className="text-xs tabular-nums text-foreground-secondary"><LocalInstant fallback={NOT_RECORDED} style="date-time" value={row.item.createdAt} /></p>
        <DetailsButton onOpen={onOpen} row={row} />
      </div>
    );
  }
  return (
    <div className="grid gap-1">
      <p className="text-sm font-medium text-foreground">{changeActionLabel(change.action)} · <SubjectCell change={change} /></p>
      <p className="text-xs tabular-nums text-foreground-secondary"><LocalInstant style="date-time" value={change.createdAt} /> · {changedByLabel(change.changedBy)}</p>
      <p className="text-xs text-foreground-secondary">{fieldCountLine(change.fields.length)}</p>
      {change.reason ? <p className="line-clamp-3 text-sm text-foreground">{change.reason}</p> : null}
      <DetailsButton onOpen={onOpen} row={row} />
    </div>
  );
}

/** The details sheet (X-13; X-78): the entry as a definition list and every field whole, or one line for an unreadable change. */
export function ChangeDetailsSheet({ item, onClose }: { item: ConfigurationChangeItem; onClose: () => void }) {
  const zone = useViewerTimeZone();
  const titleId = useId();
  const instant = formatInstant(item.createdAt, { zone, style: 'date-time' }) ?? NOT_RECORDED;
  const title = `Change on ${instant}`;
  const change = isUnreadableChange(item) ? null : item;
  const entries: [string, ReactNode][] = change
    ? [
        ['When', <LocalInstant key="when" style="date-time" value={change.createdAt} />],
        ['Changed by', changedByLabel(change.changedBy)],
        ['Area', changeAreaLabel(change.area)],
        ['Subject', <SubjectCell change={change} key="subject" />],
        ['Change', changeActionLabel(change.action)],
        ['Reason', change.reason ?? NOT_RECORDED],
        ['Import batch', change.batchId ?? NOT_RECORDED],
      ]
    : [['When', <LocalInstant fallback={NOT_RECORDED} key="when" style="date-time" value={item.createdAt} />]];
  return (
    <Sheet onOpenChange={(open) => { if (!open) onClose(); }} open>
      <SheetContent aria-labelledby={titleId} className="w-full max-w-none gap-0 overflow-y-auto md:w-3/4 md:max-w-xl" side="right">
        <div className="grid gap-4 p-4">
          <SheetHeader className="p-0">
            <SheetTitle className="tabular-nums" id={titleId}>{title}</SheetTitle>
            <SheetDescription className="sr-only">{title}</SheetDescription>
          </SheetHeader>
          <dl className="grid gap-x-4 gap-y-2 text-sm md:grid-cols-[minmax(0,10rem)_minmax(0,1fr)]">
            {entries.map(([term, detail]) => (
              <div className="contents" key={term}>
                <dt className="font-medium text-foreground">{term}</dt>
                <dd className="whitespace-pre-wrap text-foreground [overflow-wrap:anywhere]">{detail}</dd>
              </div>
            ))}
          </dl>
          {change ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="py-2 pr-4 font-medium" scope="col">Field</th>
                    <th className="py-2 pr-4 font-medium" scope="col">Before</th>
                    <th className="py-2 font-medium" scope="col">After</th>
                  </tr>
                </thead>
                <tbody>
                  {change.fields.map((field) => (
                    <tr className="border-b border-border align-top" key={field.field}>
                      <th className="py-2 pr-4 font-normal [overflow-wrap:anywhere]" scope="row">{changeFieldLabel(field.field, change)}</th>
                      <td className="whitespace-pre-wrap py-2 pr-4 [overflow-wrap:anywhere]">{changeFieldValue(field, 'before', change)}</td>
                      <td className="whitespace-pre-wrap py-2 [overflow-wrap:anywhere]">{changeFieldValue(field, 'after', change)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="text-sm text-foreground">{UNREADABLE_SHEET_LINE}</p>}
          {change?.batchId ? <RecordLink className="w-fit text-sm" href={`/app/admin/change-log?${changeLogSearch({ batch: change.batchId, page: 1, pageSize: 25 })}`}>Show this import’s changes</RecordLink> : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}

const filterSelectClassName = cn('block w-full sm:w-auto sm:min-w-44', nativeSelectClassName, 'h-11 md:h-9');
const PERSON = 'person';

function ChangeLogFilters({ disabled, onChange, personName, query, searchPeople }: {
  disabled: boolean;
  onChange: (changes: Partial<ChangeLogQuery>) => void;
  personName?: string;
  query: ChangeLogQuery;
  searchPeople?: (input: OwnerSearchInput) => Promise<OwnerSearchResult>;
}) {
  const origin = CHANGED_BY_ORIGINS.find((entry) => entry.value === query.changedBy)?.value;
  const [choosingPerson, setChoosingPerson] = useState(Boolean(query.changedBy && !origin));
  const [person, setPerson] = useState<ActiveUser | null>(query.changedBy && !origin ? { documentId: query.changedBy, displayName: personName ?? query.changedBy } as ActiveUser : null);
  const changedByValue = origin ?? (choosingPerson ? PERSON : '');
  return (
    <div className="flex flex-col flex-wrap gap-2 sm:flex-row sm:items-end" data-print="hidden">
      <label className="grid gap-1.5 text-sm font-medium text-foreground">
        Area
        <select className={filterSelectClassName} disabled={disabled} onChange={(event) => onChange({ area: CHANGE_AREAS.find((area) => area === event.target.value) as ChangeArea | undefined })} value={query.area ?? ''}>
          <option value="">All areas</option>
          {CHANGE_AREAS.map((area) => <option key={area} value={area}>{changeAreaLabel(area)}</option>)}
        </select>
      </label>
      <form
        className="grid gap-1.5"
        onSubmit={(event) => {
          event.preventDefault();
          const value = String(new FormData(event.currentTarget).get('subject') ?? '').trim();
          onChange({ subject: value === '' ? undefined : value.slice(0, 100) });
        }}
        role="search"
      >
        <label className="grid gap-1.5 text-sm font-medium text-foreground">
          Subject
          <Input className="h-11 sm:w-56 md:h-9" defaultValue={query.subject ?? ''} disabled={disabled} key={query.subject ?? ''} maxLength={100} name="subject" type="search" />
        </label>
      </form>
      <label className="grid gap-1.5 text-sm font-medium text-foreground">
        Changed by
        <select
          className={filterSelectClassName}
          disabled={disabled}
          onChange={(event) => {
            const value = event.target.value;
            if (value === PERSON) {
              setChoosingPerson(true);
              return;
            }
            setChoosingPerson(false);
            setPerson(null);
            onChange({ changedBy: value === '' ? undefined : value });
          }}
          value={changedByValue}
        >
          <option value="">Anyone</option>
          {searchPeople ? <option value={PERSON}>A person</option> : null}
          {CHANGED_BY_ORIGINS.map((entry) => <option key={entry.value} value={entry.value}>{entry.label}</option>)}
        </select>
      </label>
      {searchPeople && choosingPerson ? (
        <div className="sm:w-64">
          <OwnerCombobox
            label="Person"
            onValueChange={(value) => {
              setPerson(value);
              onChange({ changedBy: value?.documentId });
            }}
            searchOwners={searchPeople}
            selectedLabel="person"
            value={person}
          />
        </div>
      ) : null}
      <label className="grid gap-1.5 text-sm font-medium text-foreground">
        From
        <Input className="h-11 sm:w-40 md:h-9" disabled={disabled} max={query.to} onChange={(event) => onChange({ from: event.target.value || undefined })} type="date" value={query.from ?? ''} />
      </label>
      <label className="grid gap-1.5 text-sm font-medium text-foreground">
        To
        <Input className="h-11 sm:w-40 md:h-9" disabled={disabled} min={query.from} onChange={(event) => onChange({ to: event.target.value || undefined })} type="date" value={query.to ?? ''} />
      </label>
    </div>
  );
}

export type ChangeLogProps = {
  changes: readonly ConfigurationChangeItem[];
  pagination: AccessReviewPagination;
  query: ChangeLogQuery;
  /** The served page's unreadable count (`meta.unreadable`). */
  unreadable: number;
  /** A state the route already knows; otherwise populated or empty follows from the changes. */
  state?: 'loading' | 'error';
  /** The person picker's search, the Requestor's active-user search the Admin holds. */
  searchPeople?: (input: OwnerSearchInput) => Promise<OwnerSearchResult>;
};

export function ChangeLog({ changes, pagination, query, searchPeople, state, unreadable }: ChangeLogProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState<Row | null>(null);
  const outOfRange = pagination.total > 0 && query.page > Math.max(1, pagination.pageCount);
  const resolvedState = outOfRange ? 'loading' : state ?? (changes.length ? 'populated' : 'empty');
  const navigate = (next: ChangeLogQuery) => router.replace(`${pathname}?${changeLogSearch(next)}`, { scroll: false });
  const resetPage = (next: Partial<ChangeLogQuery>) => navigate({ ...query, ...next, page: 1 });
  const clearFilters = () => navigate({ page: 1, pageSize: query.pageSize });

  useEffect(() => {
    if (outOfRange) navigate({ ...query, page: Math.max(1, pagination.pageCount) });
  }, [outOfRange, pagination.pageCount, query]);

  const rows = useMemo<Row[]>(() => changes.map((item, index) => ({ id: item.id ?? `unreadable-${index}`, item })), [changes]);
  const names = useMemo(
    () => changeLogChipNames(changes, { changedBy: query.changedBy, subjectType: query.subjectType, subjectRef: query.subjectRef }),
    [changes, query.changedBy, query.subjectRef, query.subjectType],
  );
  const filters = useMemo<DataTableFilter[]>(() => changeLogChips(query, names), [names, query]);
  const tableColumns = useMemo(() => columns(setOpen), []);
  const note = unreadablePageNote(unreadable);

  const emptyState = hasChangeLogFilters(query)
    ? <EmptyState filtered noun="changes" onClearFilters={clearFilters} />
    : <EmptyState description="Changes appear here from the first change after this release. Earlier changes weren’t recorded." title="No changes recorded yet" />;

  return (
    <div className="space-y-4">
      <ChangeLogFilters
        disabled={resolvedState === 'loading'}
        key={changeLogSearch({ ...query, page: 1 })}
        onChange={resetPage}
        query={query}
        {...(names.person ? { personName: names.person } : {})}
        {...(searchPeople ? { searchPeople } : {})}
      />
      {note ? <p className="text-xs text-foreground-secondary">{note}</p> : null}
      <DataTable
        ariaLabel="Change log"
        columns={tableColumns}
        countLabel={(count) => `${count} ${count === 1 ? 'change' : 'changes'}`}
        data={rows}
        densityUserId={densityUserId}
        filters={filters}
        getRowId={(row) => row.id}
        loadingLabel="Loading the change log"
        onClearFilter={(id) => navigate(withoutChangeLogFilter(query, id))}
        onClearFilters={clearFilters}
        onPageChange={(page) => navigate({ ...query, page })}
        onPageSizeChange={(pageSize) => resetPage({ pageSize: pageSizeOptions.find((size) => size === pageSize) ?? 25 })}
        page={pagination.page}
        pageSize={pagination.pageSize}
        pageSizeOptions={pageSizeOptions}
        renderMobileCard={(row) => <ChangeCard onOpen={setOpen} row={row} />}
        state={resolvedState}
        stateSlots={{
          empty: emptyState,
          error: <ErrorState noun="the change log" retry={() => router.refresh()} />,
          permission: <AccessReviewPermissionState />,
        }}
        totalCount={pagination.total}
      />
      {open ? <ChangeDetailsSheet item={open.item} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}

/** The change log's loading layout under the current address's filters, which stay disabled until the log arrives. */
export function ChangeLogLoading() {
  const searchParams = useSearchParams();
  const query = readChangeLogQuery(Object.fromEntries(searchParams.entries()));
  return <ChangeLog changes={[]} pagination={{ page: query.page, pageSize: query.pageSize, pageCount: 0, total: 0 }} query={query} state="loading" unreadable={0} />;
}
