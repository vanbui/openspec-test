'use client';

import { CircleAlert, Info, Link2, Link2Off } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo } from 'react';

import { DataTable, type DataTableColumn } from '@/components/csrm/data-table';
import { useViewerTimeZone } from '@/components/csrm/local-time';
import { nativeSelectClassName } from '@/components/csrm/native-select';
import { RecordLink } from '@/components/csrm/record-link';
import { EmptyState, ErrorState } from '@/components/states/states';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';
import { formatInstant } from '@/lib/time/format-instant';
import {
  REQUESTOR_ONLY,
  ROLE_FILTERS,
  ROLE_HOLDERS_NOTICE,
  ROLE_HOLDERS_NOTICE_TITLE,
  STATUS_FILTERS,
  hasRoleHoldersFilters,
  heldSinceLine,
  reviewNoteText,
  roleFilterLabels,
  roleHoldersChips,
  roleHoldersHref,
  roleHoldersSearch,
  statusFilterLabels,
  type RoleHoldersQuery,
} from './access-review-domain';
import type { AccessReviewPagination, RoleHolderPerson as ParsedPerson, RoleHolders as RoleHoldersData } from './access-review-schema';
import { AccessReviewPermissionState } from './change-log';

/*
 * Role holders (22-19; D-07, D-09; X-79; 22-UI-SPEC §9): who holds each CSRM role, read from the identity records. The
 * page is read-only by design: roles are assigned in the identity platform, so nothing here changes a role.
 */

const ROLE_HOLDERS_PATH = '/app/admin/role-holders';

/** The parsed review, read-only all the way down: the page shows it and changes nothing. */
type DeepReadonly<T> = T extends readonly (infer U)[] ? readonly DeepReadonly<U>[] : T extends object ? { readonly [K in keyof T]: DeepReadonly<T[K]> } : T;
type RoleHolderPerson = DeepReadonly<ParsedPerson>;
type RoleHoldersView = DeepReadonly<RoleHoldersData['data']>;
const pageSizeOptions = [10, 25, 50, 100] as const;

function useDateLine() {
  const zone = useViewerTimeZone();
  return (value: string) => formatInstant(value, { zone, style: 'date' });
}

function RoleTags({ person }: { person: RoleHolderPerson }) {
  const names = person.roles.length ? person.roles.map((role) => role.name) : [REQUESTOR_ONLY];
  return (
    <span className="flex flex-wrap gap-1">
      {names.map((name) => <Badge key={name} variant="muted">{name}</Badge>)}
    </span>
  );
}

function HeldSince({ person }: { person: RoleHolderPerson }) {
  const dateLine = useDateLine();
  if (!person.roles.length) return <span className="text-foreground-secondary">{REQUESTOR_ONLY}</span>;
  return (
    <span className="grid gap-0.5 tabular-nums">
      {person.roles.map((role) => <span key={role.key}>{heldSinceLine(role, dateLine)}</span>)}
    </span>
  );
}

function IdentityLink({ linked }: { linked: boolean }) {
  const Icon = linked ? Link2 : Link2Off;
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon aria-hidden className="size-4 text-foreground-secondary" />
      {linked ? 'Linked' : 'Not linked'}
    </span>
  );
}

function ReviewNotes({ person }: { person: RoleHolderPerson }) {
  if (!person.reviewNotes.length) return null;
  return (
    <span className="grid gap-0.5">
      {/* X-79 (22 review F LW-08): a 12px CircleAlert and the note in caption type at 500, one per line. */}
      {person.reviewNotes.map((note) => (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-foreground" key={note.code}>
          <CircleAlert aria-hidden="true" className="size-3 shrink-0" />
          {reviewNoteText(note)}
        </span>
      ))}
    </span>
  );
}

function statusText(person: RoleHolderPerson): string {
  return person.accountStatus === 'active' ? 'Active' : 'Inactive';
}

const peopleColumns: DataTableColumn<RoleHolderPerson>[] = [
  { id: 'name', accessorKey: 'displayName', header: 'Name', wrap: true },
  { id: 'username', accessorKey: 'username', header: 'Username' },
  { id: 'email', accessorKey: 'email', header: 'Email' },
  { id: 'status', accessorKey: 'accountStatus', header: 'Status', cell: (_value, person) => statusText(person) },
  { id: 'roles', accessorKey: 'roles', header: 'Roles', cell: (_value, person) => <RoleTags person={person} /> },
  { id: 'heldSince', accessorKey: 'roles', header: 'Held since', wrap: true, cell: (_value, person) => <HeldSince person={person} /> },
  { id: 'identityLink', accessorKey: 'identityLinked', header: 'Identity link', cell: (_value, person) => <IdentityLink linked={person.identityLinked} /> },
  { id: 'reviewNotes', accessorKey: 'reviewNotes', header: 'Review notes', wrap: true, cell: (_value, person) => <ReviewNotes person={person} /> },
];

function PersonCard({ person }: { person: RoleHolderPerson }) {
  return (
    <div className="grid gap-1 text-sm">
      <p className="font-medium text-foreground">{person.displayName}</p>
      <p className="text-xs text-foreground-secondary [overflow-wrap:anywhere]">{`${person.username} · ${person.email}`}</p>
      <RoleTags person={person} />
      <p className="text-xs text-foreground-secondary">{statusText(person)}</p>
      <HeldSince person={person} />
      <ReviewNotes person={person} />
    </div>
  );
}

function RoleSummary({ roles }: { roles: RoleHoldersView['roles'] }) {
  const roleKey = (key: string) => ROLE_FILTERS.find((filter) => filter === key) ?? 'any-explicit';
  return (
    <section aria-labelledby="role-holders-roles" className="space-y-3">
      <h2 className="text-heading-sm text-foreground" id="role-holders-roles">Roles</h2>
      <div className="overflow-x-auto">
        <table aria-label="Roles" className="w-full text-left text-sm">
          <thead className="max-md:sr-only">
            <tr className="border-b border-border">
              <th className="py-2 pr-4 font-medium" scope="col">Role</th>
              <th className="py-2 pr-4 font-medium" scope="col">Description</th>
              <th className="py-2 text-right font-medium" scope="col">Holders</th>
            </tr>
          </thead>
          <tbody>
            {roles.map((role) => (
              <tr className="border-b border-border align-top max-md:grid max-md:gap-1 max-md:py-3" key={role.key}>
                <th className="py-2 pr-4 font-medium max-md:py-0" scope="row">{role.name}</th>
                <td className="py-2 pr-4 text-foreground-secondary max-md:py-0">{role.description}</td>
                <td className="py-2 text-right tabular-nums max-md:py-0 max-md:text-left">
                  <RecordLink aria-label={`${role.holders} ${role.name} holders`} href={roleHoldersHref(roleKey(role.key))}>
                    {role.holders}
                  </RecordLink>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

const filterSelectClassName = cn('block w-full sm:w-auto sm:min-w-44', nativeSelectClassName, 'h-11 md:h-9');

function RoleHoldersFilters({ disabled, onChange, query }: { disabled: boolean; onChange: (next: Partial<RoleHoldersQuery>) => void; query: RoleHoldersQuery }) {
  return (
    <div className="flex flex-col flex-wrap gap-2 sm:flex-row sm:items-end" data-print="hidden">
      <label className="grid gap-1.5 text-sm font-medium text-foreground">
        Role
        <select className={filterSelectClassName} disabled={disabled} onChange={(event) => onChange({ role: ROLE_FILTERS.find((role) => role === event.target.value) ?? 'any-explicit' })} value={query.role}>
          {ROLE_FILTERS.map((role) => <option key={role} value={role}>{roleFilterLabels[role]}</option>)}
        </select>
      </label>
      <label className="grid gap-1.5 text-sm font-medium text-foreground">
        Status
        <select className={filterSelectClassName} disabled={disabled} onChange={(event) => onChange({ status: STATUS_FILTERS.find((status) => status === event.target.value) ?? 'any' })} value={query.status}>
          {STATUS_FILTERS.map((status) => <option key={status} value={status}>{statusFilterLabels[status]}</option>)}
        </select>
      </label>
      <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-foreground md:min-h-9">
        <Checkbox checked={query.notes === 'any'} disabled={disabled} onCheckedChange={(checked) => onChange({ notes: checked === true ? 'any' : undefined })} />
        Review notes: any
      </label>
    </div>
  );
}

export type RoleHoldersProps = {
  data: RoleHoldersView | null;
  pagination: AccessReviewPagination;
  query: RoleHoldersQuery;
  state?: 'loading' | 'error';
};

export function RoleHolders({ data, pagination, query, state }: RoleHoldersProps) {
  const router = useRouter();
  const navigate = (next: RoleHoldersQuery) => router.replace(`${ROLE_HOLDERS_PATH}?${roleHoldersSearch(next)}`, { scroll: false });
  const resetPage = (next: Partial<RoleHoldersQuery>) => navigate({ ...query, ...next, page: 1 });
  const clearFilters = () => navigate({ role: 'any-explicit', status: 'any', page: 1, pageSize: query.pageSize });
  const people = useMemo(() => [...(data?.people ?? [])], [data]);
  /* A page past the last (after notes are resolved, say) goes back to the last page, as the change log does (22 review F LW-08). */
  const outOfRange = pagination.total > 0 && query.page > Math.max(1, pagination.pageCount);
  const resolvedState = outOfRange ? 'loading' : state ?? (people.length ? 'populated' : 'empty');
  useEffect(() => {
    if (outOfRange) navigate({ ...query, page: Math.max(1, pagination.pageCount) });
  }, [outOfRange, pagination.pageCount, query]);
  const filters = useMemo(() => roleHoldersChips(query, people), [query, people]);

  const clearChip = (id: string) => {
    if (id === 'role') navigate({ ...query, role: 'any-explicit', page: 1 });
    else if (id === 'status') navigate({ ...query, status: 'any', page: 1 });
    else if (id === 'person') {
      const { person: _person, ...rest } = query;
      navigate({ ...rest, page: 1 });
    } else {
      const { notes: _notes, ...rest } = query;
      navigate({ ...rest, page: 1 });
    }
  };

  return (
    <div className="space-y-6">
      <Alert variant="info">
        <Info aria-hidden />
        <AlertTitle>{ROLE_HOLDERS_NOTICE_TITLE}</AlertTitle>
        <AlertDescription>{ROLE_HOLDERS_NOTICE}</AlertDescription>
      </Alert>
      {data ? <RoleSummary roles={data.roles} /> : null}
      <section aria-labelledby="role-holders-people" className="space-y-3">
        <h2 className="text-heading-sm text-foreground" id="role-holders-people">People</h2>
        <RoleHoldersFilters disabled={resolvedState === 'loading'} onChange={resetPage} query={query} />
        <DataTable
          ariaLabel="People"
          columns={peopleColumns}
          countLabel={(count) => `${count} ${count === 1 ? 'person' : 'people'}`}
          data={people}
          densityUserId="admin-role-holders"
          filters={filters}
          getRowId={(person) => person.documentId}
          loadingLabel="Loading role holders"
          onClearFilter={clearChip}
          onClearFilters={clearFilters}
          onPageChange={(page) => navigate({ ...query, page })}
          onPageSizeChange={(pageSize) => resetPage({ pageSize: pageSizeOptions.find((size) => size === pageSize) ?? 25 })}
          page={pagination.page}
          pageSize={pagination.pageSize}
          pageSizeOptions={pageSizeOptions}
          renderMobileCard={(person) => <PersonCard person={person} />}
          state={resolvedState}
          stateSlots={{
            empty: hasRoleHoldersFilters(query)
              ? <EmptyState filtered noun="people" onClearFilters={clearFilters} />
              : <EmptyState description="Nobody holds a CSRM role yet." title="No role holders" />,
            error: <ErrorState noun="role holders" retry={() => router.refresh()} />,
            permission: <AccessReviewPermissionState />,
          }}
          totalCount={pagination.total}
        />
      </section>
    </div>
  );
}
