'use client';

import { ArrowDown, ArrowUp, Inbox, Plus } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { toast } from 'sonner';

import { useLeaveGuard, type LeaveCopy } from '@/components/csrm/navigation-guard';
import { PageHeader } from '@/components/csrm/page-header';
import { SegmentedControl } from '@/components/csrm/segmented-control';
import { StatusBadge } from '@/components/csrm/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { successToast } from '@/components/ui/success-toast';
import { toastAction } from '@/components/ui/toast-action';
import { listRefusal, type ListRefusal, type ListRefusalFacts } from '@/lib/api/refusal-copy';

import {
  createBusinessUnitAction,
  createDivisionAction,
  reinstateBusinessUnitAction,
  reinstateDivisionAction,
  retireBusinessUnitAction,
  retireDivisionAction,
  updateBusinessUnitAction,
  updateDivisionAction,
  type ListActionResult,
} from './lists-actions';
import {
  LIST_LABEL_MAX_LENGTH,
  activeDivisions,
  activeUnits,
  entryLabel,
  listCounts,
  listLabelProblem,
  moveDivision,
  moveUnit,
  normaliseListLabel,
  placeDivision,
  retiredGroups,
  setEntryActive,
  usedOnLine,
  type EntryRef,
  type ListBusinessUnit,
  type ListDivision,
  type ListShow,
  type MoveDirection,
} from './lists-domain';

/*
 * Phase 22 (22-21; D-19, D-25; X-76, X-77; 22-UI-SPEC §7.1, §7.2; orchestrator amendment 1): the two-level list editor.
 * One card per active division in list order, its business units as rows; adding and renaming use the In-place edit
 * form (X-5), one open at a time, and wait for the server. Moving, retiring and reinstating apply at once and roll back
 * whole on a refusal (direction §5 Optimistic UI); retiring and reinstating confirm with Undo, which calls the inverse
 * act. A small, zod-free island: the page parses the lists on the server, and every act goes through a Server Action
 * that Strapi's Admin-only Function decides (22-10).
 */

const PAGE_CAPTION = 'A name in use on requests can’t be renamed, so requests keep what they recorded. Retire it and add the new name instead.';

/* The leave warning while a name is typed and unsaved (10 §6.3), in 22-20's words. */
const LEAVE_COPY: LeaveCopy = {
  title: 'Leave Divisions and business units without saving?',
  description: 'The name you typed isn’t saved. If you leave now, it’ll be lost.',
  cancelLabel: 'Keep editing',
  confirmLabel: 'Leave page',
  pendingLabel: 'Leaving page…',
};

type FormTarget =
  | { kind: 'add-division' }
  | { kind: 'add-unit'; divisionId: string }
  | { kind: 'rename'; entry: EntryRef };

/** What a refused add or rename says (family AA2), and where: beside the field, or for the form, with Refresh page. */
type LabelFailure = ListRefusal;

const entryNameId = (id: string) => `list-entry-${id}`;
const retiredNameId = (id: string) => `list-retired-${id}`;
const addUnitId = (divisionId: string) => `list-add-unit-${divisionId}`;
const moveId = (id: string, direction: MoveDirection) => `list-move-${direction}-${id}`;
const renameId = (id: string) => `list-rename-${id}`;
const reinstateId = (id: string) => `list-reinstate-${id}`;
const ADD_DIVISION_ID = 'list-add-division';
const FIRST_USE_ADD_ID = 'list-add-division-first';

const opposite = (direction: MoveDirection): MoveDirection => (direction === 'up' ? 'down' : 'up');

export type ListEditorProps = {
  divisions: readonly ListDivision[];
  show: ListShow;
  title?: string;
  description?: string;
};

export function ListEditor({ divisions, show, title = 'Divisions and business units', description = 'The divisions and business units people choose from when they raise a request.' }: ListEditorProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [list, setList] = useState<ListDivision[]>(() => [...divisions]);
  const [showing, setShowing] = useState<ListShow>(show);
  const [form, setForm] = useState<FormTarget | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const listRef = useRef(list);
  listRef.current = list;
  const opener = useRef<string | null>(null);
  const pendingFocus = useRef<string | null>(null);
  /*
   * 22 review F LW-04: one move at a time. While a move waits for the server the move controls say they are unavailable
   * (aria-disabled, so focus stays on them), so a refusal never rolls back over a later stored move, and a refreshed
   * list read while it waits does not replace its optimistic place.
   */
  const movePending = useRef(false);
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    if (!movePending.current) setList([...divisions]);
  }, [divisions]);
  useEffect(() => setShowing(show), [show]);

  useEffect(() => {
    if (!pendingFocus.current) return;
    const target = document.getElementById(pendingFocus.current);
    if (!target) return;
    pendingFocus.current = null;
    target.focus();
  });

  function changeShow(next: ListShow) {
    setShowing(next);
    setForm(null);
    router.replace(next === 'retired' ? `${pathname}?show=retired` : pathname, { scroll: false });
  }

  /* The control that opened the form, by id: an Add business unit button gives way to its form and comes back after it. */
  function openForm(target: FormTarget, triggerId: string) {
    opener.current = triggerId;
    setForm(target);
  }

  function cancelForm() {
    pendingFocus.current = opener.current;
    opener.current = null;
    setForm(null);
  }

  async function add(result: Promise<ListActionResult>, facts: ListRefusalFacts, added: (division: ListDivision) => { id: string; label: string } | undefined): Promise<LabelFailure | null> {
    const outcome = await result;
    if (!outcome.ok) return listRefusal(outcome, facts);
    const entry = added(outcome.data);
    setList((current) => placeDivision(current, outcome.data));
    setForm(null);
    opener.current = null;
    if (entry) {
      pendingFocus.current = entryNameId(entry.id);
      successToast(`Added “${entry.label}”.`);
    }
    return null;
  }

  async function rename(target: EntryRef, label: string): Promise<LabelFailure | null> {
    if (label === entryLabel(listRef.current, target)) {
      cancelForm();
      return null;
    }
    const current = listRef.current;
    const currentName = entryLabel(current, target);
    const facts: ListRefusalFacts = target.kind === 'division'
      ? { entry: 'division', name: label, currentName }
      : { entry: 'unit', name: label, currentName, divisionName: entryLabel(current, { kind: 'division', id: target.divisionId }) };
    const outcome = await (target.kind === 'division' ? updateDivisionAction({ id: target.id, label }) : updateBusinessUnitAction({ id: target.id, label }));
    if (!outcome.ok) return listRefusal(outcome, facts);
    setList((current) => placeDivision(current, outcome.data));
    setForm(null);
    opener.current = null;
    pendingFocus.current = entryNameId(target.id);
    successToast(`Renamed to “${label}”.`);
    return null;
  }

  /** Moves at once, keeps focus on the moved control and announces the place; a refusal puts it back (§7.2). */
  async function move(target: EntryRef, direction: MoveDirection) {
    if (movePending.current) return;
    const before = listRef.current;
    const label = entryLabel(before, target);
    const moved = target.kind === 'division' ? moveDivision(before, target.id, direction) : moveUnit(before, target.divisionId, target.id, direction);
    if (!moved) return;
    const { position, total } = moved;
    const stillMoves = direction === 'up' ? position > 0 : position < total - 1;
    listRef.current = moved.entries;
    setList(moved.entries);
    pendingFocus.current = moveId(target.id, stillMoves ? direction : opposite(direction));
    setAnnouncement(`${label} moved to position ${position + 1} of ${total}.`);

    movePending.current = true;
    setMoving(true);
    const outcome = await (target.kind === 'division' ? updateDivisionAction({ id: target.id, position }) : updateBusinessUnitAction({ id: target.id, position }))
      .finally(() => {
        movePending.current = false;
        setMoving(false);
      });
    if (outcome.ok) {
      setList((current) => placeDivision(current, outcome.data));
      return;
    }
    listRef.current = before;
    setList(before);
    if (document.activeElement === document.body || document.activeElement?.id === moveId(target.id, stillMoves ? direction : opposite(direction))) {
      pendingFocus.current = moveId(target.id, direction);
    }
    toast.error(`We couldn’t move “${label}”. It’s back where it was.`, {
      duration: Infinity,
      action: toastAction('Try again', () => void move(target, direction)),
    });
  }

  /**
   * Retires or reinstates at once (orchestrator amendment 1: a division takes its units with it, and its reinstatement
   * brings back only those), then confirms with Undo, which calls the inverse act; Undo's own confirmation has none.
   */
  async function setActive(target: EntryRef, isActive: boolean, { undo = false }: { undo?: boolean } = {}) {
    const before = listRef.current;
    const label = entryLabel(before, target);
    const next = setEntryActive(before, target, isActive);
    pendingFocus.current = undo ? null : focusAfterLeaving(before, target, showing);
    listRef.current = next;
    setList(next);

    const act = target.kind === 'division'
      ? (isActive ? reinstateDivisionAction : retireDivisionAction)
      : (isActive ? reinstateBusinessUnitAction : retireBusinessUnitAction);
    const outcome = await act({ id: target.id });
    if (!outcome.ok) {
      listRef.current = before;
      setList(before);
      /* 22 review F LW-05: family AA's served reason; Try again only where a retry can succeed. */
      const facts: ListRefusalFacts = target.kind === 'division'
        ? { entry: 'division', name: label }
        : { entry: 'unit', name: label, divisionName: entryLabel(before, { kind: 'division', id: target.divisionId }) };
      const refusal = listRefusal(outcome, facts);
      if (refusal.kind === 'retryable') {
        toast.error(`We couldn’t ${isActive ? 'reinstate' : 'retire'} “${label}”. It’s back where it was.`, {
          duration: Infinity,
          action: toastAction('Try again', () => void setActive(target, isActive, { undo })),
        });
      } else {
        toast.error(`${refusal.message} It’s back where it was.`, {
          duration: Infinity,
          ...(refusal.refresh ? { action: toastAction('Refresh page', () => router.refresh()) } : {}),
        });
      }
      return;
    }
    setList((current) => placeDivision(current, outcome.data));
    const message = isActive
      ? `Reinstated “${label}”.`
      : target.kind === 'division'
        ? `Retired “${label}”. It and its business units are no longer offered on requests.`
        : `Retired “${label}”. It’s no longer offered on requests.`;
    if (undo) successToast(message);
    else successToast(message, { action: toastAction('Undo', () => void setActive(target, !isActive, { undo: true })) });
  }

  const active = activeDivisions(list);
  const counts = listCounts(list);
  const addingDivision = form?.kind === 'add-division';
  const renaming = form?.kind === 'rename' ? form.entry : null;

  const renameForm = (target: EntryRef) => renaming?.id === target.id ? (
    <LabelForm
      fieldLabel="Name"
      initialValue={entryLabel(list, target)}
      onCancel={cancelForm}
      onRefresh={() => router.refresh()}
      onSubmit={(label) => rename(target, label)}
      submitLabel="Save name"
    />
  ) : null;

  const handlers: EntryHandlers = {
    move: (target, direction) => void move(target, direction),
    moving,
    rename: (target) => openForm({ kind: 'rename', entry: target }, renameId(target.id)),
    retire: (target) => void setActive(target, false),
    reinstate: (target) => void setActive(target, true),
  };

  return (
    <>
      <PageHeader
        action={<Button id={ADD_DIVISION_ID} onClick={() => { if (showing !== 'active') changeShow('active'); openForm({ kind: 'add-division' }, ADD_DIVISION_ID); }} type="button"><Plus aria-hidden="true" />Add division</Button>}
        description={description}
        title={title}
      />
      <p className="-mt-2 text-xs text-foreground-secondary">{PAGE_CAPTION}</p>
      <p aria-live="polite" className="sr-only" role="status">{announcement}</p>

      <SegmentedControl
        label="Show"
        onValueChange={changeShow}
        options={[
          { value: 'active', label: `Active (${counts.active.toLocaleString('en-AU')})` },
          { value: 'retired', label: `Retired (${counts.retired.toLocaleString('en-AU')})` },
        ]}
        value={showing}
      />

      {showing === 'retired' ? <RetiredView divisions={list} handlers={handlers} /> : (
        <div className="grid gap-4">
          {active.length === 0 && !addingDivision ? (
            <FirstUse onAdd={() => openForm({ kind: 'add-division' }, FIRST_USE_ADD_ID)} />
          ) : null}
          {active.length > 0 ? (
            <ul aria-label="Divisions" className="grid gap-4" role="list">
              {active.map((division, index) => (
                <DivisionCard
                  division={division}
                  first={index === 0}
                  handlers={handlers}
                  key={division.id}
                  last={index === active.length - 1}
                  onAddUnit={() => openForm({ kind: 'add-unit', divisionId: division.id }, addUnitId(division.id))}
                  renameForm={renameForm}
                  unitForm={form?.kind === 'add-unit' && form.divisionId === division.id ? (
                    <LabelForm
                      fieldLabel="Business unit name"
                      onCancel={cancelForm}
                      onRefresh={() => router.refresh()}
                      onSubmit={(label) => add(createBusinessUnitAction({ divisionId: division.id, label }), { entry: 'unit', name: label, divisionName: division.label }, (answered) => newUnit(division, answered))}
                      submitLabel="Add business unit"
                    />
                  ) : null}
                />
              ))}
            </ul>
          ) : null}
          {addingDivision ? (
            <LabelForm
              fieldLabel="Division name"
              onCancel={cancelForm}
              onRefresh={() => router.refresh()}
              onSubmit={(label) => add(createDivisionAction({ label }), { entry: 'division', name: label }, (answered) => answered)}
              submitLabel="Add division"
            />
          ) : null}
        </div>
      )}
    </>
  );
}

/** The unit an add answered: the one the division did not hold before. */
function newUnit(before: ListDivision, answered: ListDivision): ListBusinessUnit | undefined {
  const held = new Set(before.businessUnits.map((unit) => unit.id));
  return answered.businessUnits.find((unit) => !held.has(unit.id));
}

/**
 * Where focus goes when an entry leaves the view it was in: the next entry at its level, else the one before, else the
 * division's Add business unit (a unit) or the page's Add division.
 */
function focusAfterLeaving(divisions: readonly ListDivision[], target: EntryRef, showing: ListShow): string {
  const wanted = showing === 'active';
  const nameId = wanted ? entryNameId : reinstateId;
  const siblings = target.kind === 'division'
    ? divisions.filter((division) => division.isActive === wanted)
    : (divisions.find((division) => division.id === target.divisionId)?.businessUnits ?? []).filter((unit) => unit.isActive === wanted);
  const index = siblings.findIndex((entry) => entry.id === target.id);
  const neighbour = siblings[index + 1] ?? siblings[index - 1];
  if (neighbour) return nameId(neighbour.id);
  return target.kind === 'unit' && wanted ? addUnitId(target.divisionId) : ADD_DIVISION_ID;
}

type EntryHandlers = {
  move: (target: EntryRef, direction: MoveDirection) => void;
  moving: boolean;
  rename: (target: EntryRef) => void;
  retire: (target: EntryRef) => void;
  reinstate: (target: EntryRef) => void;
};

function FirstUse({ onAdd }: { onAdd: () => void }) {
  return (
    <section className="space-y-3 rounded-lg border border-border bg-surface px-6 py-12 text-center" data-slot="state" data-state-kind="empty">
      <Inbox aria-hidden="true" className="mx-auto size-5 text-muted-foreground" />
      <h2 className="text-heading-sm text-foreground">No divisions yet</h2>
      <p className="mx-auto max-w-prose text-sm text-foreground-secondary">Add the divisions people choose from when they raise a request.</p>
      <Button id={FIRST_USE_ADD_ID} onClick={onAdd} type="button" variant="outline"><Plus aria-hidden="true" />Add division</Button>
    </section>
  );
}

const moveButtonClass = 'max-md:size-11 aria-disabled:opacity-50';

function EntryActions({ target, label, usedOn, first, last, handlers }: {
  target: EntryRef;
  label: string;
  usedOn: number;
  first: boolean;
  last: boolean;
  handlers: EntryHandlers;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {first ? null : (
        <Button aria-disabled={handlers.moving || undefined} aria-label={`Move ${label} up`} className={moveButtonClass} id={moveId(target.id, 'up')} onClick={() => handlers.move(target, 'up')} size="icon-sm" type="button" variant="ghost">
          <ArrowUp aria-hidden="true" />
        </Button>
      )}
      {last ? null : (
        <Button aria-disabled={handlers.moving || undefined} aria-label={`Move ${label} down`} className={moveButtonClass} id={moveId(target.id, 'down')} onClick={() => handlers.move(target, 'down')} size="icon-sm" type="button" variant="ghost">
          <ArrowDown aria-hidden="true" />
        </Button>
      )}
      {usedOn === 0 ? (
        <Button aria-label={`Rename ${label}`} className="max-md:min-h-11" id={renameId(target.id)} onClick={() => handlers.rename(target)} size="sm" type="button" variant="ghost">Rename</Button>
      ) : null}
      <Button aria-label={`Retire ${label}`} className="max-md:min-h-11" onClick={() => handlers.retire(target)} size="sm" type="button" variant="ghost">Retire</Button>
    </div>
  );
}

function DivisionCard({ division, first, last, handlers, renameForm, unitForm, onAddUnit }: {
  division: ListDivision;
  first: boolean;
  last: boolean;
  handlers: EntryHandlers;
  renameForm: (target: EntryRef) => ReactNode;
  unitForm: ReactNode;
  onAddUnit: () => void;
}) {
  const headingId = entryNameId(division.id);
  const units = activeUnits(division);
  const divisionRef: EntryRef = { kind: 'division', id: division.id };
  const divisionRename = renameForm(divisionRef);
  return (
    <li aria-labelledby={headingId} className="grid gap-3 rounded-lg border border-border bg-surface p-4 md:p-6">
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <div className="grid gap-1">
          <h2 className="text-heading-sm text-foreground outline-none" id={headingId} tabIndex={-1}>{division.label}</h2>
          <p className="text-xs tabular-nums text-foreground-secondary">{usedOnLine(division.usedOn)}</p>
        </div>
        {divisionRename ? null : <EntryActions first={first} handlers={handlers} label={division.label} last={last} target={divisionRef} usedOn={division.usedOn} />}
      </div>
      {divisionRename}
      {units.length === 0 ? <p className="text-xs text-foreground-secondary">No business units yet</p> : (
        <ul aria-label={`Business units in ${division.label}`} className="divide-y divide-border border-y border-border" role="list">
          {units.map((unit, index) => {
            const unitRef: EntryRef = { kind: 'unit', id: unit.id, divisionId: division.id };
            const unitRename = renameForm(unitRef);
            return (
              <li className="grid gap-2 py-3" key={unit.id}>
                <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                  <div className="grid gap-1">
                    <span className="text-sm text-foreground outline-none" id={entryNameId(unit.id)} tabIndex={-1}>{unit.label}</span>
                    <span className="text-xs tabular-nums text-foreground-secondary">{usedOnLine(unit.usedOn)}</span>
                  </div>
                  {unitRename ? null : <EntryActions first={index === 0} handlers={handlers} label={unit.label} last={index === units.length - 1} target={unitRef} usedOn={unit.usedOn} />}
                </div>
                {unitRename}
              </li>
            );
          })}
        </ul>
      )}
      {unitForm ?? (
        <div>
          <Button className="max-md:min-h-11" id={addUnitId(division.id)} onClick={onAddUnit} size="sm" type="button" variant="outline"><Plus aria-hidden="true" />Add business unit</Button>
        </div>
      )}
    </li>
  );
}

/** X-77: retired divisions and retired units, grouped under their division's name, each with the badge and Reinstate. */
function RetiredView({ divisions, handlers }: { divisions: readonly ListDivision[]; handlers: EntryHandlers }) {
  const groups = retiredGroups(divisions);
  if (groups.length === 0) {
    return (
      <section className="space-y-3 rounded-lg border border-border bg-surface px-6 py-12 text-center" data-slot="state" data-state-kind="empty">
        <Inbox aria-hidden="true" className="mx-auto size-5 text-muted-foreground" />
        <h2 className="text-heading-sm text-foreground">No retired entries</h2>
      </section>
    );
  }
  return (
    <ul aria-label="Retired entries" className="grid gap-4" role="list">
      {groups.map(({ division, units }) => {
        const headingId = retiredNameId(division.id);
        return (
          <li aria-labelledby={headingId} className="grid gap-3 rounded-lg border border-border bg-surface p-4 md:p-6" key={division.id}>
            <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-heading-sm text-foreground" id={headingId}>{division.label}</h2>
                {division.isActive ? null : <StatusBadge family="referenceEntry" value="retired" />}
              </div>
              {division.isActive ? null : <ReinstateButton handlers={handlers} label={division.label} target={{ kind: 'division', id: division.id }} />}
            </div>
            {units.length > 0 ? (
              <ul aria-label={`Retired business units in ${division.label}`} className="divide-y divide-border border-y border-border" role="list">
                {units.map((unit) => (
                  <li className="flex flex-col gap-2 py-3 md:flex-row md:items-center md:justify-between" key={unit.id}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm text-foreground">{unit.label}</span>
                      <StatusBadge family="referenceEntry" value="retired" />
                    </div>
                    <ReinstateButton handlers={handlers} label={unit.label} target={{ kind: 'unit', id: unit.id, divisionId: division.id }} />
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function ReinstateButton({ target, label, handlers }: { target: EntryRef; label: string; handlers: EntryHandlers }) {
  return (
    <Button aria-label={`Reinstate ${label}`} className="self-start max-md:min-h-11" id={reinstateId(target.id)} onClick={() => handlers.reinstate(target)} size="sm" type="button" variant="outline">Reinstate</Button>
  );
}

const labelProblemCopy = {
  required: 'Enter a name.',
  'too-long': `Keep this to ${LIST_LABEL_MAX_LENGTH} characters or fewer.`,
} as const;

/**
 * The In-place edit form (X-5) for one name: required, up to 100 characters, hint `Shown on the request form.`. Focus
 * moves to the field; `Ctrl`/`⌘` `Enter` saves and `Escape` cancels. It waits for the server; the leave warning guards
 * typed input, and a refusal keeps it.
 */
function LabelForm({ fieldLabel, submitLabel, initialValue = '', onSubmit, onCancel, onRefresh }: {
  fieldLabel: string;
  submitLabel: string;
  initialValue?: string;
  onSubmit: (label: string) => Promise<LabelFailure | null>;
  onCancel: () => void;
  onRefresh: () => void;
}) {
  const [value, setValue] = useState(initialValue);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<LabelFailure | null>(null);
  const [pending, setPending] = useState(false);
  const fieldId = useId();
  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useLeaveGuard(normaliseListLabel(value) !== normaliseListLabel(initialValue), 'waiting', LEAVE_COPY);
  useEffect(() => inputRef.current?.focus(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const problem = listLabelProblem(value);
    if (problem) {
      setFieldError(labelProblemCopy[problem]);
      inputRef.current?.focus();
      return;
    }
    setFieldError(null);
    setFormError(null);
    setPending(true);
    const failure = await onSubmit(normaliseListLabel(value));
    setPending(false);
    if (!failure) return;
    if (failure.kind === 'field') {
      setFieldError(failure.message);
      inputRef.current?.focus();
    } else setFormError(failure);
  }

  function keys(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onCancel();
    } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      formRef.current?.requestSubmit();
    }
  }

  return (
    <form aria-label={submitLabel} className="grid gap-3 rounded-lg border border-border bg-surface-muted p-4" noValidate onKeyDown={keys} onSubmit={submit} ref={formRef}>
      <div className="grid gap-1.5">
        <label className="text-sm font-medium text-foreground" htmlFor={fieldId}>{fieldLabel}</label>
        <Input
          aria-describedby={fieldError ? `${hintId} ${errorId}` : hintId}
          aria-invalid={fieldError ? true : undefined}
          aria-required="true"
          autoComplete="off"
          id={fieldId}
          onChange={(event) => setValue(event.target.value)}
          ref={inputRef}
          value={value}
        />
        <p className="text-xs text-foreground-secondary" id={hintId}>Shown on the request form.</p>
        {fieldError ? <p className="text-xs text-destructive" id={errorId}>{fieldError}</p> : null}
      </div>
      {formError ? (
        <div className="grid justify-items-start gap-2" role="alert">
          <p className="text-sm text-destructive">{formError.message}</p>
          {formError.refresh ? <Button className="max-md:min-h-11" onClick={onRefresh} size="sm" type="button" variant="outline">Refresh page</Button> : null}
        </div>
      ) : null}
      <div className="flex flex-col gap-2 md:flex-row">
        <Button className="max-md:min-h-11" disabled={pending} size="sm" type="submit">{submitLabel}</Button>
        <Button className="max-md:min-h-11" onClick={onCancel} size="sm" type="button" variant="ghost">Cancel</Button>
      </div>
    </form>
  );
}
