'use client';

import { UserX } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { toast } from 'sonner';

import { DataTable, type DataTableColumn } from '@/components/csrm/data-table';
import { LocalInstant, useViewerTimeZone } from '@/components/csrm/local-time';
import { EmptyState, ErrorState, PermissionDeniedState } from '@/components/states/states';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { successToast } from '@/components/ui/success-toast';
import { toastAction } from '@/components/ui/toast-action';
import { searchActiveUsersAction } from '@/features/assessments/assessment-actions';
import type { ActiveUser } from '@/features/assessments/assessment-schema';
import { OwnerCombobox } from '@/features/assessments/owner-combobox';
import { CONFIGURATION_PERMISSION_DESCRIPTION, CONFIGURATION_PERMISSION_TITLE } from '@/features/configuration/configuration-domain';
import { sharedViewRefusal, type SharedViewRefusal, type SharedViewRefusalFacts } from '@/lib/api/refusal-copy';
import { formatInstant } from '@/lib/time/format-instant';
import {
  renameSharedViewAction,
  restoreSharedViewSharingAction,
  transferSharedViewAction,
  unshareSharedViewAction,
  type SharedViewActionResult,
} from './shared-views-actions';
import {
  NEW_OWNER_HINT,
  NEW_OWNER_LABEL,
  NOT_AN_ACTIVE_SECURITY_ANALYST,
  OWNER_FILTER,
  SHARED_VIEW_PAGE_SIZES,
  SHARED_VIEWS_PATH,
  ownerNote,
  renamedMessage,
  sharedViewsSearch,
  stoppedSharingMessage,
  transferTitle,
  transferredMessage,
  withOwner,
  type SharedView,
  type SharedViewsPagination,
  type SharedViewsQuery,
} from './shared-views-domain';

/*
 * Phase 22 (22-23; D-20, D-25; UI-D13; 22-UI-SPEC §8, §12 AA3, §13): the Admin keeps the team's shared register views in
 * order. A view's metadata only: no link opens a view, because the register is the analysts'. Rename, stop sharing and
 * transfer apply at once and roll back on a refusal (direction §5 Optimistic UI), then confirm with Undo, which reverses
 * exactly that act: a rename back, or the act's change sent as `undoOf`. A refusal the dialog can fix (a name the owner
 * already uses, an ineligible new owner) reopens it with the input kept; a view that changed meanwhile says so with
 * Refresh page (family AA3). A small, zod-free island: the page parses the list on the server.
 */

const densityUserId = 'admin-shared-views';

/* §8's first-use state, with no action. The filtered and error states are the shared states' own, noun `shared views`. */
const SHARED_VIEWS_EMPTY_TITLE = 'No shared views yet';
const SHARED_VIEWS_EMPTY_DESCRIPTION = 'Security Analysts share views from the Risk register. Shared views appear here.';

type RenameDialogue = { kind: 'rename'; view: SharedView; name: string; error: string | null };
type TransferDialogue = { kind: 'transfer'; view: SharedView; owner: ActiveUser | null; error: string | null };
type Dialogue = RenameDialogue | TransferDialogue;

function OwnerCell({ owner }: { owner: SharedView['owner'] }) {
  const note = ownerNote(owner);
  return (
    <span className="grid gap-0.5">
      <span>{owner.displayName}</span>
      {note ? (
        <span className="inline-flex items-center gap-1 text-xs text-foreground-secondary">
          <UserX aria-hidden className="size-3.5" />
          {note}
        </span>
      ) : null}
    </span>
  );
}

/** `Shared`: the instant, or `Before {date}` for a view shared before sharing was recorded (its last change bounds it). */
function SharedCell({ view }: { view: SharedView }) {
  const zone = useViewerTimeZone();
  if (view.sharedAt) return <span className="tabular-nums"><LocalInstant style="date-time" value={view.sharedAt} /></span>;
  const date = formatInstant(view.updatedAt, { zone, style: 'date' });
  return <span className="tabular-nums">{`Before ${date ?? view.updatedAt}`}</span>;
}

type Acts = { rename: (view: SharedView) => void; stopSharing: (view: SharedView) => void; transfer: (view: SharedView) => void };

/** The three acts: ghost small in the table, outline small pills on a phone card (§8); each name says which view. */
function ActButtons({ acts, pill = false, view }: { acts: Acts; pill?: boolean; view: SharedView }) {
  const variant = pill ? 'outline' : 'ghost';
  const className = pill ? 'max-md:min-h-11' : undefined;
  return (
    <span className="flex flex-wrap gap-1">
      <Button aria-label={`Rename ${view.name}`} className={className} onClick={() => acts.rename(view)} size="sm" type="button" variant={variant}>Rename</Button>
      <Button aria-label={`Stop sharing ${view.name}`} className={className} onClick={() => acts.stopSharing(view)} size="sm" type="button" variant={variant}>Stop sharing</Button>
      <Button aria-label={`Transfer ${view.name}`} className={className} onClick={() => acts.transfer(view)} size="sm" type="button" variant={variant}>Transfer</Button>
    </span>
  );
}

function columns(acts: Acts): DataTableColumn<SharedView>[] {
  return [
    { id: 'view', accessorKey: 'name', header: 'View', wrap: true, rowHeader: true },
    { id: 'owner', accessorKey: 'owner', header: 'Owner', wrap: true, cell: (_value, view) => <OwnerCell owner={view.owner} /> },
    { id: 'shared', accessorKey: 'sharedAt', header: 'Shared', cell: (_value, view) => <SharedCell view={view} /> },
    {
      id: 'lastChanged',
      accessorKey: 'updatedAt',
      header: 'Last changed',
      cell: (_value, view) => <span className="tabular-nums"><LocalInstant style="date-time" value={view.updatedAt} /></span>,
    },
    { id: 'actions', accessorKey: 'id', header: 'Actions', headerHidden: true, cell: (_value, view) => <ActButtons acts={acts} view={view} /> },
  ];
}

function ViewCard({ acts, view }: { acts: Acts; view: SharedView }) {
  return (
    <div className="grid gap-1 text-sm">
      <p className="font-medium text-foreground [overflow-wrap:anywhere]">{view.name}</p>
      <OwnerCell owner={view.owner} />
      <p className="text-xs text-foreground-secondary">Shared <SharedCell view={view} /></p>
      <div className="pt-2"><ActButtons acts={acts} pill view={view} /></div>
    </div>
  );
}

export type SharedViewsProps = {
  views: readonly SharedView[] | null;
  pagination: SharedViewsPagination;
  query: SharedViewsQuery;
  /** The active Security Analysts the transfer picker offers; null when they could not be read (no one is marked). */
  eligibleOwnerIds: readonly string[] | null;
  state?: 'error';
};

export function SharedViews({ eligibleOwnerIds, pagination, query, state, views }: SharedViewsProps) {
  const router = useRouter();
  const [rows, setRows] = useState<SharedView[]>(() => [...(views ?? [])]);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const [dialogue, setDialogue] = useState<Dialogue | null>(null);
  const nameId = useId();
  const nameErrorId = useId();
  const ownerErrorId = useId();

  useEffect(() => setRows([...(views ?? [])]), [views]);

  const eligible = useMemo(() => (eligibleOwnerIds ? new Set(eligibleOwnerIds) : null), [eligibleOwnerIds]);
  const notEligible = eligible ? (person: ActiveUser) => (eligible.has(person.documentId) ? null : NOT_AN_ACTIVE_SECURITY_ANALYST) : undefined;

  const navigate = (next: SharedViewsQuery) => router.replace(`${SHARED_VIEWS_PATH}?${sharedViewsSearch(next)}`, { scroll: false });
  const clearFilters = () => navigate({ page: 1, pageSize: query.pageSize });
  const setOwnerFilter = (on: boolean) => navigate(on ? { owner: 'needs-replacing', page: 1, pageSize: query.pageSize } : { page: 1, pageSize: query.pageSize });

  function setRowsNow(next: SharedView[]) {
    rowsRef.current = next;
    setRows(next);
  }

  function replaceRow(next: SharedView) {
    setRowsNow(rowsRef.current.map((row) => (row.id === next.id ? next : row)));
  }

  /** A blocked or retryable refusal as a lasting toast: Refresh page for a view that changed, else Try again. */
  function refusalToast(refusal: SharedViewRefusal, retry?: () => void) {
    const action = refusal.refresh
      ? toastAction('Refresh page', () => router.refresh())
      : refusal.kind === 'retryable' && retry ? toastAction('Try again', retry) : undefined;
    toast.error(refusal.message, { duration: Infinity, ...(action ? { action } : {}) });
  }

  /**
   * Puts the rows back and says why: a refusal the dialog can fix reopens it with what the Admin chose or typed; any
   * other is a toast.
   */
  function refused(before: SharedView[], outcome: Extract<SharedViewActionResult, { ok: false }>, facts: SharedViewRefusalFacts, reopen: (error: string) => Dialogue | null, retry: () => void) {
    setRowsNow(before);
    const refusal = sharedViewRefusal(outcome, facts);
    const again = refusal.kind === 'field' ? reopen(refusal.message) : null;
    if (again) setDialogue(again);
    else refusalToast(refusal, retry);
  }

  /** An Undo: it waits for Strapi, puts the answered view in place, and says nothing more when it succeeds. */
  async function undo(view: SharedView, act: () => Promise<SharedViewActionResult>, place: (served: SharedView) => void) {
    const outcome = await act();
    if (outcome.ok) {
      place(outcome.data);
      return;
    }
    refusalToast(sharedViewRefusal(outcome, { act: 'undo', name: view.name }), () => void undo(view, act, place));
  }

  /** Renames at once, then confirms with Undo, which renames it back from the version the rename answered. */
  async function rename(view: SharedView, name: string) {
    const before = rowsRef.current;
    setRowsNow(before.map((row) => (row.id === view.id ? { ...row, name } : row)));
    setDialogue(null);

    const outcome = await renameSharedViewAction({ id: view.id, name, expectedUpdatedAt: view.updatedAt });
    if (!outcome.ok) {
      refused(before, outcome, { act: 'rename', name: view.name, typedName: name, ownerName: view.owner.displayName },
        (error) => ({ kind: 'rename', view, name, error }), () => void rename(view, name));
      return;
    }
    replaceRow(outcome.data);
    if (outcome.changeId === null) return;
    const renamed = outcome.data;
    successToast(renamedMessage(renamed.name), {
      action: toastAction('Undo', () => void undo(renamed, () => renameSharedViewAction({ id: view.id, name: view.name, expectedUpdatedAt: renamed.updatedAt }), replaceRow)),
    });
  }

  /** Stops sharing at once (the view leaves the list), then confirms with Undo, which shares it again exactly. */
  async function stopSharing(view: SharedView) {
    const before = rowsRef.current;
    const index = before.findIndex((row) => row.id === view.id);
    setRowsNow(before.filter((row) => row.id !== view.id));

    const outcome = await unshareSharedViewAction({ id: view.id, expectedUpdatedAt: view.updatedAt });
    if (!outcome.ok) {
      refused(before, outcome, { act: 'stop-sharing', name: view.name }, () => null, () => void stopSharing(view));
      return;
    }
    const changeId = outcome.changeId;
    const message = stoppedSharingMessage(view.name, view.owner.displayName);
    if (changeId === null) {
      successToast(message);
      return;
    }
    const putBack = (served: SharedView) => {
      const current = rowsRef.current.filter((row) => row.id !== served.id);
      setRowsNow([...current.slice(0, index), served, ...current.slice(index)]);
    };
    successToast(message, { action: toastAction('Undo', () => void undo(view, () => restoreSharedViewSharingAction({ id: view.id, undoOf: changeId }), putBack)) });
  }

  /** Transfers at once (the row shows the new owner), then confirms with Undo back to the exact previous owner. */
  async function transfer(view: SharedView, owner: ActiveUser) {
    const before = rowsRef.current;
    setRowsNow(before.map((row) => (row.id === view.id ? withOwner(row, owner) : row)));
    setDialogue(null);

    const outcome = await transferSharedViewAction({ id: view.id, ownerId: owner.documentId, expectedUpdatedAt: view.updatedAt });
    if (!outcome.ok) {
      refused(before, outcome, { act: 'transfer', name: view.name, newOwnerName: owner.displayName },
        (error) => ({ kind: 'transfer', view, owner, error }), () => void transfer(view, owner));
      return;
    }
    replaceRow(outcome.data);
    const message = transferredMessage(outcome.data.name, outcome.data.owner.displayName);
    const changeId = outcome.changeId;
    if (changeId === null) {
      successToast(message);
      return;
    }
    successToast(message, {
      action: toastAction('Undo', () => void undo(outcome.data, () => transferSharedViewAction({ id: view.id, ownerId: view.owner.documentId, undoOf: changeId }), replaceRow)),
    });
  }

  const acts: Acts = {
    rename: (view) => setDialogue({ kind: 'rename', view, name: view.name, error: null }),
    stopSharing: (view) => void stopSharing(view),
    transfer: (view) => setDialogue({ kind: 'transfer', view, owner: null, error: null }),
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (dialogue?.kind === 'rename') {
      const name = dialogue.name.trim();
      if (name !== '') void rename(dialogue.view, name);
    } else if (dialogue?.kind === 'transfer' && dialogue.owner) {
      void transfer(dialogue.view, dialogue.owner);
    }
  };

  const filters = query.owner ? [{ ...OWNER_FILTER }] : [];
  const resolvedState = state ?? (rows.length ? 'populated' : 'empty');
  const renaming = dialogue?.kind === 'rename' ? dialogue : null;
  const transferring = dialogue?.kind === 'transfer' ? dialogue : null;

  return (
    <div className="space-y-4">
      <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-foreground md:min-h-9" data-print="hidden">
        <Checkbox checked={query.owner === 'needs-replacing'} disabled={resolvedState === 'error'} onCheckedChange={(checked) => setOwnerFilter(checked === true)} />
        {`${OWNER_FILTER.label}: ${OWNER_FILTER.value}`}
      </label>
      <DataTable
        ariaLabel="Shared views"
        columns={columns(acts)}
        countLabel={(count) => `${count} ${count === 1 ? 'shared view' : 'shared views'}`}
        data={rows}
        densityUserId={densityUserId}
        filters={filters}
        getRowId={(view) => view.id}
        loadingLabel="Loading shared views"
        onClearFilter={() => clearFilters()}
        onClearFilters={clearFilters}
        onPageChange={(page) => navigate({ ...query, page })}
        onPageSizeChange={(pageSize) => navigate({ ...query, page: 1, pageSize: SHARED_VIEW_PAGE_SIZES.find((size) => size === pageSize) ?? 25 })}
        page={pagination.page}
        pageSize={pagination.pageSize}
        pageSizeOptions={SHARED_VIEW_PAGE_SIZES}
        renderMobileCard={(view) => <ViewCard acts={acts} view={view} />}
        state={resolvedState}
        stateSlots={{
          empty: query.owner
            ? <EmptyState filtered noun="shared views" onClearFilters={clearFilters} />
            : <EmptyState description={SHARED_VIEWS_EMPTY_DESCRIPTION} title={SHARED_VIEWS_EMPTY_TITLE} />,
          error: <ErrorState noun="shared views" retry={() => router.refresh()} />,
          permission: <PermissionDeniedState description={CONFIGURATION_PERMISSION_DESCRIPTION} title={CONFIGURATION_PERMISSION_TITLE} />,
        }}
        totalCount={pagination.total}
      />
      <Dialog onOpenChange={(open) => (open ? undefined : setDialogue(null))} open={dialogue !== null}>
        <DialogContent>
          <form className="grid gap-4" onSubmit={submit}>
            <DialogHeader>
              <DialogTitle>{renaming ? 'Rename view' : transferring ? transferTitle(transferring.view.name) : null}</DialogTitle>
            </DialogHeader>
            {renaming ? (
              /* 18 §5.2's view dialog without the share switch (§8). */
              <div className="grid gap-2">
                <Label htmlFor={nameId}>View name</Label>
                <Input
                  aria-describedby={renaming.error ? nameErrorId : undefined}
                  aria-invalid={renaming.error ? true : undefined}
                  autoComplete="off"
                  id={nameId}
                  maxLength={80}
                  onChange={(event) => setDialogue((open) => (open?.kind === 'rename' ? { ...open, name: event.target.value, error: null } : open))}
                  required
                  value={renaming.name}
                />
                {renaming.error ? <p className="text-sm text-destructive" id={nameErrorId}>{renaming.error}</p> : null}
              </div>
            ) : null}
            {transferring ? (
              <div className="grid gap-2">
                <OwnerCombobox
                  clearable
                  errorId={transferring.error ? ownerErrorId : undefined}
                  hint={NEW_OWNER_HINT}
                  invalid={Boolean(transferring.error)}
                  label={NEW_OWNER_LABEL}
                  {...(notEligible ? { notEligible } : {})}
                  onValueChange={(owner) => setDialogue((open) => (open?.kind === 'transfer' ? { ...open, owner, error: null } : open))}
                  searchOwners={searchActiveUsersAction}
                  selectedLabel="new owner"
                  value={transferring.owner}
                />
                {transferring.error ? <p className="text-sm text-destructive" id={ownerErrorId}>{transferring.error}</p> : null}
              </div>
            ) : null}
            <DialogFooter>
              <Button onClick={() => setDialogue(null)} type="button" variant="outline">Cancel</Button>
              {renaming ? <Button disabled={renaming.name.trim() === ''} type="submit">Save view</Button> : null}
              {transferring ? <Button disabled={!transferring.owner} type="submit">Transfer view</Button> : null}
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
