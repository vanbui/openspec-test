'use client';

import { AlertCircleIcon, ListXIcon, PlusIcon, UserRoundCheckIcon, XIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Dialog as SheetPrimitive } from 'radix-ui';
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { toast } from 'sonner';

import { RelationPicker, type RelationPickerItem } from '@/components/csrm/relation-picker';
import { SegmentedControl } from '@/components/csrm/segmented-control';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetClose, SheetContent } from '@/components/ui/sheet';
import { successToast } from '@/components/ui/success-toast';
import { Textarea } from '@/components/ui/textarea';
import { toastAction } from '@/components/ui/toast-action';
import type { ControlImplementationEditorOptions } from '@/features/assessments/control-implementation-editor';
import { controlPickerPageSize } from '@/features/assessments/assessment-domain';
import { OwnerCombobox } from '@/features/assessments/owner-combobox';
import type { ActiveUser } from '@/features/assessments/assessment-schema';
import { clearSessionDraft, readSessionDraft, writeSessionDraft } from '@/lib/session-drafts/session-drafts';

import { decideResponseItemsAction } from './response-actions';
import {
  ADD_UNDONE,
  addedToast,
  alreadyOnRiskError,
  alreadyRecordedReason,
  appliedDecision,
  CONTROL_NOT_ADDED,
  isUndecided,
  ownerMadeToast,
  ownerUndoneToast,
  PROPOSAL_NOT_REJECTED,
  PROPOSAL_REJECTED,
  proposalChanged,
  PROPOSALS_NOT_REJECTED,
  proposalsRejectedToast,
  proposedValues,
  REJECTION_UNDONE,
  REJECTIONS_UNDONE,
  RISK_OWNER_NOT_CHANGED,
  TEXT_DISCARDED,
  TEXT_RESTORED,
  type AddFormValues,
  type DecisionStore,
} from './response-decision-domain';
import type { ResponseActionResult, ResponseDecision, ResponseDecisionResult, ResponseItemDecision, RiskResponseEntry } from './response-domain';
import { CHANGE_REASON_REQUIRED, CONTROL_REQUIRED, REJECT_REASON_REQUIRED } from './response-refusal-copy';
import { useIsWide } from './use-response-layout';

/*
 * The analyst's decisions on submitted proposals (17-UI-SPEC §9; D-38, D-39, D-70, D-73): `Add to {risk number}` opens the
 * add form in place (a bottom sheet below 768px), prefilled from the proposal, and waits for the server because it creates
 * a mitigation control; `Make {name} risk owner` and `Reject` apply at once at the pending opacity; `Reject remaining ({k})`
 * rejects a Risk's undecided proposals with one reason. Every decision goes through one batch Server Action,
 * decideResponseItemsAction, and confirms with §9.3's toast and Undo; Undo stays on the decision note until the server
 * refuses it. A refusal rolls back with family U4. Escape never discards typed text (orchestrator amendment 1): the add
 * form and the reject rows keep it in the tab's session store until `Discard text` (with Undo) or a decision. Loaded on
 * demand from `Responses`, only for an analyst the page lets decide (D-72). The visible word for an analyst's act is never
 * the one 12 UI-D1 retired. Strapi decides every act again (17-13).
 */

type Person = { readonly documentId: string; readonly displayName: string };

/* §9's action and field labels. */
const addActionLabel = (riskNumber: string): string => `Add to ${riskNumber}`;
const makeOwnerLabel = (name: string): string => `Make ${name} risk owner`;
const rejectRemainingLabel = (count: number): string => `Reject remaining (${count.toLocaleString('en-AU')})`;
const DECISION_HINT = 'Shown to the participants with the decision.';
const REJECT_REASON_LABEL = 'Reason';
const CHANGE_REASON_LABEL = 'Reason for changes';
const REJECT_AS_RECORDED = 'Reject as already recorded';
const DISCARD_TEXT = 'Discard text';

type Shared = {
  assessmentId: string;
  requestId: string;
  riskNumber: string;
  store: DecisionStore;
  ownerKey: string | null;
  viewer: Person | null;
};

export type DecisionFormProps =
  | (Shared & {
    target?: 'item';
    entry: RiskResponseEntry;
    /** The item's decision is on its way to the server. */
    pending: boolean;
    controlOptions: ControlImplementationEditorOptions;
    controlsOnRisk: readonly { readonly controlId: string; readonly label: string }[];
    /** The Risk's owner now, whom `Make {name} risk owner` replaces and its decision names as the previous owner. */
    currentOwner: Person | null;
    /** U4's sentence on the note when an Undo was refused, or null. */
    undoRefusal: string | null;
  })
  | (Shared & {
    /** §9's group action: `Reject remaining ({k})` for a Risk's undecided proposals. */
    target: 'group';
    riskId: string;
    entries: readonly RiskResponseEntry[];
  });

type SendInput = {
  assessmentId: string;
  requestId: string;
  riskNumber: string;
  act: 'add' | 'owner' | 'reject' | 'undo';
  decisions: ResponseDecision[];
  controlLabel?: string;
  ownerName?: string;
  undo?: 'control' | 'owner' | 'rejection';
};

/* One batch per act. A thrown action (the network) reads as U4's retryable sentence, like a failed call. */
async function send(input: SendInput): Promise<ResponseActionResult<ResponseDecisionResult>> {
  try {
    return await decideResponseItemsAction(input);
  } catch {
    return { ok: false, kind: 'retryable', message: 'We couldn’t record your decision. Try again.' };
  }
}

type Refused = Extract<ResponseActionResult<unknown>, { ok: false }>;

/* A refusal's toast: U4's sentence, with Try again when retrying may help and Refresh page when it cannot. */
function refusedToast(title: string, result: Refused, retry: () => void, refresh: () => void) {
  toast.error(title, {
    description: result.message,
    duration: Infinity,
    action: result.kind === 'retryable' ? toastAction('Try again', retry) : toastAction('Refresh page', refresh),
  });
}

/*
 * §9.3 (D-39; UR-08, UR-09): a refused Undo. The refused act is the Undo, so no decision's failure title names it: a
 * refusal that retrying may fix keeps the note's Undo and offers U4's retryable sentence with `Try again`; any other is
 * U4's sentence on each note, in place of its Undo.
 */
/*
 * UR-09 (§9.3; D-39): a decision's success toast offers Undo only for the decision it confirmed. The note's Undo, or a new
 * decision on the item, withdraws the offer and dismisses the toast, so the toast's Undo never reverses a later state.
 */
const offeredUndo = new Map<string, { readonly token: symbol; readonly toastId: string | undefined }>();

function offerUndo(message: string, itemIds: readonly string[], run: () => void) {
  const token = Symbol('undo');
  const toastId = successToast(message, {
    action: toastAction('Undo', () => {
      if (!itemIds.every((itemId) => offeredUndo.get(itemId)?.token === token)) return;
      for (const itemId of itemIds) offeredUndo.delete(itemId);
      run();
    }),
  });
  for (const itemId of itemIds) offeredUndo.set(itemId, { token, toastId });
}

function withdrawUndo(itemIds: readonly string[]) {
  for (const itemId of itemIds) {
    const offered = offeredUndo.get(itemId);
    if (!offered) continue;
    offeredUndo.delete(itemId);
    if (offered.toastId) toast.dismiss(offered.toastId);
  }
}

function refusedUndo(itemIds: readonly string[], result: Refused, store: DecisionStore, retry: () => void) {
  if (result.kind === 'retryable') {
    toast.error(result.message, { duration: Infinity, action: toastAction('Try again', retry) });
    return;
  }
  for (const itemId of itemIds) store.refuseUndo(itemId, result.message);
}

export function DecisionForm(props: DecisionFormProps) {
  return props.target === 'group' ? <RejectRemaining {...props} /> : <ItemDecision {...props} />;
}

/* ---- One proposal ---- */

function ItemDecision(props: Extract<DecisionFormProps, { entry: RiskResponseEntry }>) {
  const { entry, ownerKey, riskNumber, store } = props;
  const { item } = entry;
  const router = useRouter();
  const wide = useIsWide();
  const titleId = useId();
  const [mode, setMode] = useState<'idle' | 'add' | 'reject'>('idle');
  const addButton = useRef<HTMLButtonElement>(null);
  const rejectButton = useRef<HTMLButtonElement>(null);
  const itemId = item.documentId;
  const base = { assessmentId: props.assessmentId, requestId: props.requestId, riskNumber };
  const reasonDraft = { kind: 'response-reject-reason' as const, ownerKey, recordId: itemId };

  /* §9.3: Undo takes the item back to undecided while the server allows it; a refusal stays on the note. */
  async function undo(previous: ResponseItemDecision) {
    const kind = previous.decision === 'rejected' ? 'rejection' : item.kind === 'proposed-owner' ? 'owner' : 'control';
    store.apply([itemId], null);
    const result = await send({
      ...base,
      act: 'undo',
      decisions: [{ itemId, action: 'restore' }],
      undo: kind,
      ...(previous.controlLabel ? { controlLabel: previous.controlLabel } : {}),
    });
    if (!result.ok) {
      store.rollback([itemId]);
      refusedUndo([itemId], result, store, () => { void undo(previous); });
      return;
    }
    store.refuseUndo(itemId, null);
    store.settle([itemId], null);
    successToast(kind === 'rejection'
      ? REJECTION_UNDONE
      /* §9.3: the owner the acceptance replaced (ResponseItemDecisionView.previousOwner; amendment item 3), else §9.3's own sentence. */
      : kind === 'owner' && previous.previousOwner ? ownerUndoneToast(previous.previousOwner.displayName, riskNumber) : ADD_UNDONE);
    store.changed();
  }

  function reject(reason: string) {
    withdrawUndo([itemId]);
    const decision = appliedDecision('rejected', props.viewer, { reason });
    setMode('idle');
    store.apply([itemId], decision);
    store.focusAfter([itemId]);
    void (async () => {
      const result = await send({ ...base, act: 'reject', decisions: [{ itemId, action: 'reject', reason }] });
      if (!result.ok) {
        store.rollback([itemId]);
        refusedToast(PROPOSAL_NOT_REJECTED, result, () => reject(reason), () => router.refresh());
        return;
      }
      if (ownerKey) clearSessionDraft(reasonDraft.kind, ownerKey, itemId);
      if (ownerKey) clearSessionDraft('response-add-form', ownerKey, itemId);
      store.settle([itemId], decision);
      offerUndo(PROPOSAL_REJECTED, [itemId], () => { void undo(decision); });
      store.changed();
    })();
  }

  /* §9: `Make {name} risk owner` applies at once and confirms with Undo naming the owner it replaced. */
  function makeOwner() {
    const name = item.owner?.displayName ?? '';
    withdrawUndo([itemId]);
    const decision = appliedDecision('accepted', props.viewer, { previousOwner: props.currentOwner });
    store.apply([itemId], decision);
    store.focusAfter([itemId]);
    void (async () => {
      const result = await send({ ...base, act: 'owner', ownerName: name, decisions: [{ itemId, action: 'accept' }] });
      if (!result.ok) {
        store.rollback([itemId]);
        refusedToast(RISK_OWNER_NOT_CHANGED, result, makeOwner, () => router.refresh());
        return;
      }
      store.settle([itemId], decision);
      offerUndo(ownerMadeToast(name, riskNumber), [itemId], () => { void undo(decision); });
      store.changed();
    })();
  }

  async function add(values: AddInput): Promise<AddRefusal | null> {
    const changed = changedValues(item, values);
    const accept = {
      controlId: values.control.documentId,
      controlStatus: values.controlStatus,
      ...(changed.includes('ownerId') ? { ownerId: values.ownerId } : {}),
      ...(changed.includes('dueDate') ? { dueDate: values.dueDate || null } : {}),
      ...(changed.includes('evidence') ? { evidence: values.evidence.trim() || null } : {}),
      effectivenessRating: values.effectiveness,
    };
    const reason = values.reason.trim();
    const result = await send({ ...base, act: 'add', controlLabel: values.control.name, decisions: [{ itemId, action: 'accept', accept, ...(reason ? { reason } : {}) }] });
    if (!result.ok) {
      if (result.kind === 'field') return { message: result.message, alreadyOnRisk: result.reason === 'CONTROL_ALREADY_ON_RISK' };
      refusedToast(CONTROL_NOT_ADDED, result, () => { void add(values); }, () => router.refresh());
      return null;
    }
    const implementationId = result.data.applied.find((applied) => applied.itemId === itemId)?.controlImplementationId ?? null;
    const decision = appliedDecision('accepted', props.viewer, {
      ...(reason ? { reason } : {}),
      changed,
      controlImplementationId: implementationId,
      controlLabel: values.control.name,
    });
    if (ownerKey) clearSessionDraft('response-add-form', ownerKey, itemId);
    setMode('idle');
    store.settle([itemId], decision);
    store.focusAfter([itemId]);
    withdrawUndo([itemId]);
    offerUndo(addedToast(values.control.name, riskNumber), [itemId], () => { void undo(decision); });
    store.changed();
    return null;
  }

  const keepAdd = () => { setMode('idle'); requestAnimationFrame(() => addButton.current?.focus()); };

  /* A decided proposal: Undo on its note, until the server refuses it (D-39). */
  if (item.decision !== null) {
    const decided = item.decision;
    if (decided.decision === 'lapsed') return null;
    if (props.undoRefusal) return <p className="text-sm text-foreground" role="status">{props.undoRefusal}</p>;
    return (
      <div data-print="hidden">
        <Button className="max-md:min-h-11" disabled={props.pending} onClick={() => { withdrawUndo([itemId]); void undo(decided); }} size="sm" type="button" variant="ghost">Undo</Button>
      </div>
    );
  }

  const addForm = mode === 'add' ? (
    <AddForm
      controlOptions={props.controlOptions}
      controlsOnRisk={props.controlsOnRisk}
      entry={entry}
      onAdd={add}
      onKeep={keepAdd}
      onRejectRecorded={(label) => reject(alreadyRecordedReason(label))}
      ownerKey={ownerKey}
      riskNumber={riskNumber}
    />
  ) : null;

  return (
    <div className="grid min-w-0 gap-3" data-print="hidden">
      {mode !== 'reject' && (mode !== 'add' || !wide) ? (
        <div className="flex flex-col gap-2 md:flex-row md:flex-wrap">
          {item.kind === 'proposed-control' ? (
            <Button aria-expanded={mode === 'add'} className="max-md:min-h-11" data-response-primary={itemId} disabled={props.pending} onClick={() => setMode('add')} ref={addButton} size="sm" type="button" variant="outline">
              <PlusIcon aria-hidden="true" />{addActionLabel(riskNumber)}
            </Button>
          ) : (
            <Button className="max-md:min-h-11" data-response-primary={itemId} disabled={props.pending || !item.owner} onClick={makeOwner} size="sm" type="button" variant="outline">
              <UserRoundCheckIcon aria-hidden="true" />{makeOwnerLabel(item.owner?.displayName ?? '')}
            </Button>
          )}
          <Button className="max-md:min-h-11" disabled={props.pending} onClick={() => setMode('reject')} ref={rejectButton} size="sm" type="button" variant="ghost">
            <XIcon aria-hidden="true" />Reject
          </Button>
        </div>
      ) : null}
      {wide ? addForm : (
        /* §9.1: below 768px the add form is a bottom sheet with a title row and Close. */
        <Sheet onOpenChange={(open) => { if (!open) keepAdd(); }} open={mode === 'add'}>
          <SheetContent aria-describedby={undefined} aria-labelledby={titleId} className="gap-0 border-0 bg-surface outline-none" onOpenAutoFocus={(event) => event.preventDefault()} showCloseButton={false} side="bottom">
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2">
              <SheetPrimitive.Title asChild><h2 className="text-heading-sm text-foreground" id={titleId}>{addActionLabel(riskNumber)}</h2></SheetPrimitive.Title>
              <SheetClose asChild><Button className="h-11 shrink-0" type="button" variant="outline">Close</Button></SheetClose>
            </div>
            <div className="max-h-[80vh] overflow-y-auto p-4">{addForm}</div>
          </SheetContent>
        </Sheet>
      )}
      {mode === 'reject' ? (
        <ReasonRow
          draft={reasonDraft}
          keepLabel="Keep proposal"
          onKeep={() => { setMode('idle'); requestAnimationFrame(() => rejectButton.current?.focus()); }}
          onReject={reject}
          rejectLabel="Reject proposal"
        />
      ) : null}
    </div>
  );
}

/* ---- §9: Reject remaining ({k}) ---- */

function RejectRemaining({ assessmentId, entries, ownerKey, requestId, riskId, riskNumber, store, viewer }: Extract<DecisionFormProps, { target: 'group' }>) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const undecided = entries.filter((entry) => entry.roundClosed && isUndecided(entry.item));
  const count = undecided.length;
  const draft = { kind: 'response-reject-reason' as const, ownerKey, recordId: `reject-remaining:${riskId}` };
  const base = { assessmentId, requestId, riskNumber };
  /* UR-25 (§9): the row is for two or more; once fewer remain it closes, so it never names one proposal or sends none. */
  const offered = count >= 2;
  useEffect(() => { if (!offered) setOpen(false); }, [offered]);
  if (!offered) return null;

  async function undoAll(itemIds: readonly string[]) {
    store.apply(itemIds, null);
    const result = await send({ ...base, act: 'undo', undo: 'rejection', decisions: itemIds.map((itemId) => ({ itemId, action: 'restore' as const })) });
    if (!result.ok) {
      store.rollback(itemIds);
      refusedUndo(itemIds, result, store, () => { void undoAll(itemIds); });
      return;
    }
    for (const itemId of itemIds) store.refuseUndo(itemId, null);
    store.settle(itemIds, null);
    successToast(REJECTIONS_UNDONE);
    store.changed();
  }

  function rejectAll(reason: string) {
    const itemIds = undecided.map((entry) => entry.item.documentId);
    withdrawUndo(itemIds);
    const decision = appliedDecision('rejected', viewer, { reason });
    setOpen(false);
    store.apply(itemIds, decision);
    store.focusAfter(itemIds);
    void (async () => {
      const result = await send({ ...base, act: 'reject', decisions: itemIds.map((itemId) => ({ itemId, action: 'reject' as const, reason })) });
      if (!result.ok) {
        store.rollback(itemIds);
        refusedToast(PROPOSALS_NOT_REJECTED, result, () => rejectAll(reason), () => router.refresh());
        return;
      }
      if (ownerKey) clearSessionDraft(draft.kind, ownerKey, draft.recordId);
      store.settle(itemIds, decision);
      offerUndo(proposalsRejectedToast(itemIds.length), itemIds, () => { void undoAll(itemIds); });
      store.changed();
    })();
  }

  return (
    <div className="grid min-w-0 gap-2" data-print="hidden">
      {open ? (
        <ReasonRow
          draft={draft}
          keepLabel="Keep proposals"
          onKeep={() => { setOpen(false); requestAnimationFrame(() => button.current?.focus()); }}
          onReject={rejectAll}
          rejectLabel={`Reject ${count.toLocaleString('en-AU')} proposals`}
        />
      ) : (
        <Button className="justify-self-start max-md:min-h-11" onClick={() => setOpen(true)} ref={button} size="sm" type="button" variant="outline">
          <ListXIcon aria-hidden="true" />{rejectRemainingLabel(count)}
        </Button>
      )}
    </div>
  );
}

/* ---- Kept text (amendment 1): read, write and discard with Undo ---- */

type Draft = { kind: 'response-reject-reason' | 'response-add-form'; ownerKey: string | null; recordId: string };

const readDraft = (draft: Draft): string | null => (draft.ownerKey ? readSessionDraft(draft.kind, draft.ownerKey, draft.recordId) : null);
const writeDraft = (draft: Draft, value: string) => { if (draft.ownerKey) writeSessionDraft(draft.kind, draft.ownerKey, draft.recordId, value); };

/** `Discard text`: clears the kept text at once, with an Undo that puts it back (Phase 13 §9.4). */
function discardWithUndo(draft: Draft, kept: string, restore: (value: string) => void) {
  writeDraft(draft, '');
  successToast(TEXT_DISCARDED, {
    action: toastAction('Undo', () => {
      writeDraft(draft, kept);
      restore(kept);
      successToast(TEXT_RESTORED);
    }),
  });
}

/* ---- §9.1: the add form ---- */

type Effectiveness = 'Not Assessed' | 'Effective' | 'Partially Effective' | 'Ineffective';
const effectivenessOptions: readonly { value: Effectiveness; label: string }[] = [
  { value: 'Not Assessed', label: 'Not assessed' },
  { value: 'Effective', label: 'Effective' },
  { value: 'Partially Effective', label: 'Partially effective' },
  { value: 'Ineffective', label: 'Ineffective' },
];

type AddInput = AddFormValues & { control: RelationPickerItem; effectiveness: Effectiveness; reason: string };
type AddRefusal = { message: string; alreadyOnRisk: boolean };

/** What the add form keeps for the session: every value, the control and the owner by name. */
type AddDraft = AddFormValues & { control: RelationPickerItem | null; owner: ActiveUser | null; effectiveness: Effectiveness; reason: string };

function parseAddDraft(value: string | null): AddDraft | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Partial<AddDraft> | null;
    if (!parsed || (parsed.controlStatus !== 'Existing' && parsed.controlStatus !== 'Planned')) return null;
    const text = (field: unknown) => (typeof field === 'string' ? field : '');
    const person = (field: unknown) => (field && typeof field === 'object' && typeof (field as ActiveUser).documentId === 'string' && typeof (field as ActiveUser).displayName === 'string' ? field as ActiveUser : null);
    const control = parsed.control && typeof parsed.control.documentId === 'string' && typeof parsed.control.name === 'string' ? { documentId: parsed.control.documentId, name: parsed.control.name } : null;
    const owner = person(parsed.owner);
    return {
      controlStatus: parsed.controlStatus,
      ownerId: owner?.documentId ?? null,
      owner,
      dueDate: text(parsed.dueDate),
      evidence: text(parsed.evidence),
      control,
      effectiveness: effectivenessOptions.some((option) => option.value === parsed.effectiveness) ? parsed.effectiveness as Effectiveness : 'Not Assessed',
      reason: text(parsed.reason),
    };
  } catch {
    return null;
  }
}

/** The proposed values the analyst changed, in the contract's order (17-13 executor decision 6). */
function changedValues(item: RiskResponseEntry['item'], values: AddFormValues): ResponseItemDecision['changed'][number][] {
  const proposed = proposedValues(item);
  const changed: ResponseItemDecision['changed'][number][] = [];
  if (proposed.controlStatus !== values.controlStatus) changed.push('controlStatus');
  if (proposed.ownerId !== values.ownerId) changed.push('ownerId');
  if (values.controlStatus === 'Planned' && proposed.dueDate !== values.dueDate) changed.push('dueDate');
  if (proposed.evidence.trim() !== values.evidence.trim()) changed.push('evidence');
  return changed;
}

function AddForm({ controlOptions, controlsOnRisk, entry, onAdd, onKeep, onRejectRecorded, ownerKey, riskNumber }: {
  entry: RiskResponseEntry;
  riskNumber: string;
  ownerKey: string | null;
  controlOptions: ControlImplementationEditorOptions;
  controlsOnRisk: readonly { readonly controlId: string; readonly label: string }[];
  onAdd: (values: AddInput) => Promise<AddRefusal | null>;
  onKeep: () => void;
  onRejectRecorded: (label: string) => void;
}) {
  const { item } = entry;
  const ids = useId();
  const controlInput = useRef<HTMLInputElement>(null);
  const draft: Draft = { kind: 'response-add-form', ownerKey, recordId: item.documentId };
  const initial = (): AddDraft => ({ ...proposedValues(item), owner: item.owner ?? null, control: null, effectiveness: 'Not Assessed', reason: '' });
  const [form, setForm] = useState<AddDraft>(() => parseAddDraft(readDraft(draft)) ?? initial());
  const [errors, setErrors] = useState<{ control?: string; reason?: string; form?: string }>({});
  const [serverOnRisk, setServerOnRisk] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const changed = proposalChanged(item, form);
  const label = addActionLabel(riskNumber);
  const onRisk = form.control && (controlsOnRisk.some((control) => control.controlId === form.control?.documentId) || serverOnRisk === form.control.documentId)
    ? form.control
    : null;
  const pristine = form.control === null && !changed && form.effectiveness === 'Not Assessed' && form.reason === '';

  useEffect(() => { controlInput.current?.focus(); }, []);

  function update(next: Partial<AddDraft>) {
    setForm((current) => {
      const value = { ...current, ...next };
      writeDraft(draft, JSON.stringify(value));
      return value;
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (adding) return;
    const next: typeof errors = {};
    if (!form.control) next.control = CONTROL_REQUIRED;
    if (changed && form.reason.trim() === '') next.reason = CHANGE_REASON_REQUIRED;
    setErrors(next);
    if (!form.control || next.reason || onRisk) {
      if (next.control || onRisk) controlInput.current?.focus();
      return;
    }
    setAdding(true);
    const refusal = await onAdd({ ...form, control: form.control, reason: changed ? form.reason : '' });
    setAdding(false);
    if (refusal?.alreadyOnRisk) setServerOnRisk(form.control.documentId);
    else if (refusal) setErrors({ form: refusal.message });
  }

  function keyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    event.preventDefault();
    onKeep();
  }

  function discard() {
    const kept = JSON.stringify(form);
    setForm(initial());
    setErrors({});
    discardWithUndo(draft, kept, (value) => setForm(parseAddDraft(value) ?? initial()));
  }

  const fieldError = (id: string, message?: string) => (message ? <p className="flex items-start gap-1.5 text-xs text-destructive" id={id} role="alert"><AlertCircleIcon aria-hidden="true" className="mt-px size-3.5 shrink-0" />{message}</p> : null);

  return (
    <form aria-label={label} className="grid min-w-0 gap-4 rounded-lg border border-border bg-surface-muted p-3" noValidate onKeyDown={keyDown} onSubmit={submit}>
      <div className="grid min-w-0 gap-2">
        <RelationPicker
          errorId={`${ids}-control-error`}
          hint="Search by control number, name or framework. Controls that apply to the Risk Type come first."
          inputRef={controlInput}
          invalid={Boolean(errors.control || onRisk)}
          label="Control"
          noMatchText="No matching controls. Try a control number, name or framework."
          noun="control"
          onValueChange={(next) => { update({ control: next }); setErrors((current) => ({ ...current, control: undefined })); }}
          otherGroupLabel="Other controls"
          pageSize={controlPickerPageSize}
          search={controlOptions.searchControls}
          searchingText="Searching controls…"
          suggested={controlOptions.suggestedControls}
          value={form.control}
        />
        {fieldError(`${ids}-control-error`, errors.control ?? (onRisk ? alreadyOnRiskError(onRisk.name, riskNumber) : undefined))}
        {onRisk ? (
          <Button className="justify-self-start max-md:min-h-11" disabled={adding} onClick={() => { if (ownerKey) clearSessionDraft(draft.kind, ownerKey, draft.recordId); onRejectRecorded(onRisk.name); }} size="sm" type="button" variant="ghost">
            {REJECT_AS_RECORDED}
          </Button>
        ) : null}
      </div>
      <SegmentedControl
        label="Status"
        onValueChange={(controlStatus) => update({ controlStatus })}
        options={[{ value: 'Existing', label: 'Existing' }, { value: 'Planned', label: 'Planned' }]}
        value={form.controlStatus}
      />
      <div className="grid min-w-0 gap-4 md:grid-cols-2">
        <OwnerCombobox label="Control owner" onValueChange={(next) => update({ owner: next, ownerId: next?.documentId ?? null })} searchOwners={controlOptions.searchOwners} value={form.owner} />
        {form.controlStatus === 'Planned' ? (
          <div className="grid gap-2">
            <Label htmlFor={`${ids}-due`}>Due date</Label>
            <Input id={`${ids}-due`} onChange={(event) => update({ dueDate: event.target.value })} type="date" value={form.dueDate} />
          </div>
        ) : null}
        <div className="grid gap-2">
          <Label htmlFor={`${ids}-effectiveness`}>Effectiveness</Label>
          <select className="h-9 min-w-0 rounded-md border border-input bg-surface px-3 text-sm max-md:min-h-11" id={`${ids}-effectiveness`} onChange={(event) => update({ effectiveness: event.target.value as Effectiveness })} value={form.effectiveness}>
            {effectivenessOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${ids}-evidence`}>Evidence</Label>
        <Textarea id={`${ids}-evidence`} maxLength={2_000} onChange={(event) => update({ evidence: event.target.value })} value={form.evidence} />
      </div>
      {changed ? (
        <div className="grid gap-2">
          <Label htmlFor={`${ids}-reason`}>{CHANGE_REASON_LABEL}</Label>
          <p className="text-xs text-foreground-secondary" id={`${ids}-reason-hint`}>{DECISION_HINT}</p>
          <Textarea aria-describedby={`${ids}-reason-hint${errors.reason ? ` ${ids}-reason-error` : ''}`} aria-invalid={errors.reason ? true : undefined} id={`${ids}-reason`} maxLength={500} onChange={(event) => update({ reason: event.target.value })} value={form.reason} />
          {fieldError(`${ids}-reason-error`, errors.reason)}
        </div>
      ) : null}
      {errors.form ? fieldError(`${ids}-form-error`, errors.form) : null}
      <div className="flex flex-col gap-2 md:flex-row">
        <Button className="max-md:min-h-11" disabled={adding} size="sm" type="submit">{adding ? 'Adding…' : label}</Button>
        <Button className="max-md:min-h-11" disabled={adding} onClick={onKeep} size="sm" type="button" variant="ghost">Keep undecided</Button>
        {pristine ? null : <Button className="max-md:min-h-11" disabled={adding} onClick={discard} size="sm" type="button" variant="ghost">{DISCARD_TEXT}</Button>}
      </div>
    </form>
  );
}

/* ---- §9.2 and §9's group: the reason row ---- */

function ReasonRow({ draft, keepLabel, onKeep, onReject, rejectLabel }: { draft: Draft; rejectLabel: string; keepLabel: string; onReject: (reason: string) => void; onKeep: () => void }) {
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const [reason, setReason] = useState(() => readDraft(draft) ?? '');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { field.current?.focus(); }, []);

  function change(value: string) {
    setReason(value);
    setError(null);
    writeDraft(draft, value);
  }

  function reject() {
    const trimmed = reason.trim();
    if (trimmed === '') {
      setError(REJECT_REASON_REQUIRED);
      field.current?.focus();
      return;
    }
    onReject(trimmed);
  }

  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault();
      reject();
    } else if (event.key === 'Escape') {
      /* Amendment 1: the row closes and the text stays in the session store. */
      event.preventDefault();
      onKeep();
    }
  }

  function discard() {
    const kept = reason;
    setReason('');
    setError(null);
    discardWithUndo(draft, kept, setReason);
    field.current?.focus();
  }

  return (
    <div className="grid min-w-0 gap-2 rounded-lg border border-border bg-surface-muted p-3">
      <Label htmlFor={id}>{REJECT_REASON_LABEL}</Label>
      <p className="text-xs text-foreground-secondary" id={`${id}-hint`}>{DECISION_HINT}</p>
      <Input aria-describedby={`${id}-hint${error ? ` ${id}-error` : ''}`} aria-invalid={error ? true : undefined} aria-required="true" className="max-w-[640px]" id={id} maxLength={500} onChange={(event) => change(event.target.value)} onKeyDown={keyDown} ref={field} value={reason} />
      {error ? <p className="flex items-start gap-1.5 text-xs text-destructive" id={`${id}-error`} role="alert"><AlertCircleIcon aria-hidden="true" className="mt-px size-3.5 shrink-0" />{error}</p> : null}
      <div className="flex flex-col gap-2 md:flex-row">
        <Button className="max-md:min-h-11" onClick={reject} size="sm" type="button" variant="outline">{rejectLabel}</Button>
        <Button className="max-md:min-h-11" onClick={onKeep} size="sm" type="button" variant="ghost">{keepLabel}</Button>
        {reason ? <Button className="max-md:min-h-11" onClick={discard} size="sm" type="button" variant="ghost">{DISCARD_TEXT}</Button> : null}
      </div>
    </div>
  );
}
