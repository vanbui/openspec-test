'use client';

import { AlertCircleIcon } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';

import { ConfirmDialog } from '@/components/csrm/confirm-dialog';
import { RelationPicker, type RelationPickerItem } from '@/components/csrm/relation-picker';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { applicableControlGroup, controlImplementationWritableFields, controlPickerPageSize } from '@/features/assessments/assessment-domain';
import type {
  ActiveUser,
  ControlImplementation,
  ControlImplementationCreateInput,
  ControlImplementationUpdateInput,
} from '@/features/assessments/assessment-schema';
import { controlLabel } from '@/features/assessments/control-label';
import { OwnerCombobox } from '@/features/assessments/owner-combobox';
import { chooseRelationMessage } from '@/lib/schemas/validation-messages';
import {
  createMitigationControlAction,
  deleteMitigationControlAction,
  updateMitigationControlAction,
  type RiskDetailServerActionResult,
} from './risk-actions';
import type { RiskDetailsOptions, RiskOwnerSearch } from './risk-detail-editor';
import type { RiskDetail } from './risk-schema';

type Mitigation = RiskDetail['controlImplementations'][number];
type Conflict = Extract<RiskDetailServerActionResult<never>, { conflict: true }>;

export type MitigationControlListProps = {
  implementations: readonly Mitigation[];
  mutable: boolean;
  onChanged: (implementations: readonly Mitigation[], message: string) => void;
  onConflict: (result: Conflict) => void;
  options?: RiskDetailsOptions;
  riskId: string;
  /** The Risk's saved Risk Type, whose applicable controls the Control picker offers first (D-31). */
  riskTypeId?: string | null;
  /** Searches every active user for the control owner (D-28); the page's active-user search. */
  searchOwners?: RiskOwnerSearch;
  /** 20-22 (D-16; 20-UI-SPEC §7.3): after release, the row's `Record delivery`, drawn only when the server allows it. */
  /** The pressed button is passed too, so the sheet hands focus back to it on close (WT-08). */
  onRecordDelivery?: (implementation: Mitigation, opener: HTMLButtonElement) => void;
};

const emptyValues: ControlImplementationCreateInput = {
  control: '', controlOwner: null, controlStatus: null, effectivenessRating: null,
  evidence: null, implementationDueDate: null, implementedDate: null, reviewDate: null,
};

function valuesFor(implementation: Mitigation): ControlImplementationCreateInput {
  return {
    control: implementation.control.documentId,
    controlOwner: implementation.controlOwner?.documentId ?? null,
    controlStatus: implementation.controlStatus,
    effectivenessRating: implementation.effectivenessRating,
    evidence: implementation.evidence,
    implementationDueDate: implementation.implementationDueDate,
    implementedDate: implementation.implementedDate,
    reviewDate: implementation.reviewDate,
  };
}

function normalize(values: ControlImplementationCreateInput): ControlImplementationCreateInput {
  return Object.fromEntries(controlImplementationWritableFields.map((field) => [field, values[field] === '' ? null : values[field]])) as ControlImplementationCreateInput;
}

function delta(values: ControlImplementationCreateInput, initial: ControlImplementationCreateInput): ControlImplementationUpdateInput {
  return Object.fromEntries(controlImplementationWritableFields.filter((field) => values[field] !== initial[field]).map((field) => [field, values[field]])) as ControlImplementationUpdateInput;
}

/**
 * The card for a saved mitigation control. The control is named by the response's served summary (10-15), else
 * by the card's current control when the choice did not change, else by the analyst's own choice: the write has
 * succeeded, so it is never reported as a failure (WR-306). A choice with no name reads `Name not available`
 * (§16.4), never an id. The owner is the saved control implementation's own `controlOwner`, so anyone found by
 * the owner search is named (D-28), never looked up among the names already on the Risk.
 */
function mergeImplementation(
  current: Mitigation | undefined,
  values: ControlImplementationCreateInput,
  result: ControlImplementation,
  chosen: RelationPickerItem | null,
): Mitigation {
  const summary = result.controlSummary;
  const control = summary
    ? { documentId: summary.documentId, controlNumber: summary.controlNumber, name: summary.name }
    : current?.control.documentId === values.control
      ? current.control
      // The choice's label is already the control label, so it stands as the number with no title of its own.
      : { documentId: values.control, controlNumber: chosen?.documentId === values.control ? chosen.name : 'Name not available', name: '' };
  return {
    documentId: result.documentId || current?.documentId || '',
    control,
    controlOwner: result.controlOwner,
    controlStatus: values.controlStatus ?? null,
    effectivenessRating: values.effectivenessRating ?? null,
    evidence: values.evidence ?? null,
    implementationDueDate: values.implementationDueDate ?? null,
    implementedDate: values.implementedDate ?? null,
    reviewDate: values.reviewDate ?? null,
  };
}

export function MitigationControlList({ implementations, mutable, onChanged, onConflict, options, riskId, riskTypeId = null, searchOwners, onRecordDelivery }: MitigationControlListProps) {
  const [mode, setMode] = useState<{ kind: 'create' } | { kind: 'edit'; id: string } | null>(null);
  const [removeErrors, setRemoveErrors] = useState<Record<string, string>>({});
  const addRef = useRef<HTMLButtonElement>(null);
  const editButtons = useRef(new Map<string, HTMLButtonElement>());
  // X-5: discarding a form returns focus to the control that opened it, once that control is back on the page.
  const [returnFocus, setReturnFocus] = useState<{ kind: 'add' } | { kind: 'edit'; id: string } | null>(null);
  useEffect(() => {
    if (!returnFocus) return;
    const target = returnFocus.kind === 'add' ? addRef.current : editButtons.current.get(returnFocus.id);
    if (!target) return;
    target.focus();
    setReturnFocus(null);
  }, [mode, returnFocus]);
  // Editing needs the page's pickers and its owner search; a released Risk receives neither.
  const editing = mutable && options && searchOwners ? { options, searchOwners } : undefined;

  if (implementations.length === 0 && !mutable) {
    return (
      <div className="grid gap-2">
        <h3 className="text-heading-sm">No mitigation controls added</h3>
        <p className="text-sm text-muted-foreground">No mitigation controls were recorded before this assessment was released.</p>
      </div>
    );
  }

  async function remove(implementation: Mitigation) {
    setRemoveErrors((current) => ({ ...current, [implementation.documentId]: '' }));
    const result = await deleteMitigationControlAction({ riskId, implementationId: implementation.documentId });
    if (!result.ok) {
      if ('conflict' in result && result.conflict) {
        onConflict(result as Conflict);
        return;
      }
      setRemoveErrors((current) => ({ ...current, [implementation.documentId]: result.formError }));
      throw new Error('Removal failed.');
    }
    onChanged(implementations.filter((item) => item.documentId !== implementation.documentId), 'Mitigation control removed.');
    requestAnimationFrame(() => addRef.current?.focus());
  }

  return (
    <div className="grid gap-4">
      {implementations.length === 0 ? (
        <div className="grid gap-2">
          <h3 className="text-heading-sm">No mitigation controls added</h3>
          <p className="text-sm text-muted-foreground">Add a control from the library to record how this Risk is mitigated.</p>
        </div>
      ) : null}
      {implementations.map((implementation) => (
        <article className="grid gap-4 rounded-lg border border-border p-4" key={implementation.documentId}>
          {mode?.kind === 'edit' && mode.id === implementation.documentId && editing ? (
            <MitigationControlEditor implementation={implementation} mode="edit" onCancel={() => { setMode(null); setReturnFocus({ kind: 'edit', id: implementation.documentId }); }} onChanged={(updated) => { setMode(null); onChanged(implementations.map((item) => item.documentId === updated.documentId ? updated : item), 'Mitigation control changes saved.'); }} onConflict={onConflict} options={editing.options} riskId={riskId} riskTypeId={riskTypeId} searchOwners={editing.searchOwners} />
          ) : (
            <>
              <h3 className="text-heading-sm">{controlLabel(implementation.control)}</h3>
              <dl className="grid gap-4 md:grid-cols-2">
                <Value label="Control" value={controlLabel(implementation.control)} />
                <Value label="Control owner" value={implementation.controlOwner?.displayName} />
                <Value label="Control status" value={implementation.controlStatus} />
                <Value label="Effectiveness rating" value={implementation.effectivenessRating} />
                <Value label="Evidence" value={implementation.evidence} wide />
                <Value label="Implementation due date" value={formatDate(implementation.implementationDueDate)} />
                <Value label="Implemented date" value={formatDate(implementation.implementedDate)} />
                <Value label="Review date" value={formatDate(implementation.reviewDate)} />
              </dl>
              {onRecordDelivery ? <div><Button aria-haspopup="dialog" aria-label={`Record delivery of ${controlLabel(implementation.control)}`} className="max-md:min-h-11" onClick={(event) => onRecordDelivery(implementation, event.currentTarget)} size="sm" type="button" variant="ghost">Record delivery</Button></div> : null}
              {editing ? <div className="flex flex-wrap gap-3"><Button onClick={() => setMode({ kind: 'edit', id: implementation.documentId })} ref={(element) => { if (element) editButtons.current.set(implementation.documentId, element); else editButtons.current.delete(implementation.documentId); }} type="button" variant="outline">Edit mitigation control</Button><ConfirmDialog cancelLabel="Keep mitigation control" confirmLabel="Remove mitigation control" confirmVariant="destructive" description="This removes the control from this Risk. The control stays in the library." errorMessage={removeErrors[implementation.documentId]} onConfirm={() => remove(implementation)} pendingLabel="Removing mitigation control…" title="Remove this mitigation control?" trigger={<Button type="button" variant="outline">Remove mitigation control</Button>} /></div> : null}
            </>
          )}
        </article>
      ))}
      {editing && mode === null ? <Button ref={addRef} className="w-fit" type="button" onClick={() => setMode({ kind: 'create' })}>Add mitigation control</Button> : null}
      {editing && mode?.kind === 'create' ? <MitigationControlEditor mode="create" onCancel={() => { setMode(null); setReturnFocus({ kind: 'add' }); }} onChanged={(created) => { setMode(null); onChanged([...implementations, created], 'Mitigation control added.'); }} onConflict={onConflict} options={editing.options} riskId={riskId} riskTypeId={riskTypeId} searchOwners={editing.searchOwners} /> : null}
    </div>
  );
}

function MitigationControlEditor({ implementation, mode, onCancel, onChanged, onConflict, options, riskId, riskTypeId, searchOwners }: {
  implementation?: Mitigation;
  mode: 'create' | 'edit';
  onCancel: () => void;
  onChanged: (implementation: Mitigation) => void;
  onConflict: (result: Conflict) => void;
  options: RiskDetailsOptions;
  riskId: string;
  riskTypeId: string | null;
  searchOwners: RiskOwnerSearch;
}) {
  const initial = useMemo(() => implementation ? valuesFor(implementation) : emptyValues, [implementation]);
  const form = useForm<ControlImplementationCreateInput>({ defaultValues: initial, mode: 'onBlur' });
  const [error, setError] = useState<string | null>(null);
  // The chosen control, named by the control label (D-36); the Risk Register's control carries no framework.
  const [selectedControl, setSelectedControl] = useState<RelationPickerItem | null>(() => (
    implementation ? { documentId: implementation.control.documentId, name: controlLabel(implementation.control) } : null
  ));
  // The served owner names the choice until the analyst picks another active user (D-28).
  const [selectedOwner, setSelectedOwner] = useState<ActiveUser | null>(() => implementation?.controlOwner ?? null);
  const controlInput = useRef<HTMLInputElement>(null);
  const controlErrorId = useId();
  const ownerErrorId = useId();

  // UI-SPEC §13.1: the form opens with focus in its Control input.
  useEffect(() => { controlInput.current?.focus(); }, []);

  function chooseControl(control: RelationPickerItem | null) {
    setSelectedControl(control);
    form.setValue('control', control?.documentId ?? '', { shouldDirty: true });
    form.clearErrors('control');
  }

  function chooseOwner(owner: ActiveUser | null) {
    setSelectedOwner(owner);
    form.setValue('controlOwner', owner?.documentId ?? null, { shouldDirty: true });
    form.clearErrors('controlOwner');
  }

  async function submit(raw: ControlImplementationCreateInput) {
    setError(null);
    const normalized = normalize(raw);
    // A mitigation control needs a control: `Choose a control.` under the picker (UI-SPEC §13.1).
    if (!normalized.control) {
      form.setError('control', { message: chooseRelationMessage('control') });
      controlInput.current?.focus();
      return;
    }
    const changed = mode === 'create' ? normalized : delta(normalized, initial);
    if (mode === 'edit' && Object.keys(changed).length === 0) {
      onCancel();
      return;
    }
    const result = mode === 'create'
      ? await createMitigationControlAction({ riskId, values: changed })
      : await updateMitigationControlAction({ riskId, implementationId: implementation?.documentId, values: changed });
    if (!result.ok) {
      if ('conflict' in result && result.conflict) {
        onConflict(result as Conflict);
        return;
      }
      const fieldErrors = 'fieldErrors' in result ? result.fieldErrors : undefined;
      for (const [field, messages] of Object.entries(fieldErrors ?? {})) {
        const message = messages?.[0];
        if (message && controlImplementationWritableFields.includes(field as keyof ControlImplementationCreateInput)) form.setError(field as keyof ControlImplementationCreateInput, { message });
      }
      setError(result.formError);
      return;
    }
    onChanged(mergeImplementation(implementation, normalized, result.data, selectedControl));
  }

  return (
    <form aria-label={mode === 'create' ? 'Add mitigation control' : 'Edit mitigation control'} className="grid max-w-[640px] gap-5 rounded-lg border border-border bg-surface-muted p-4" noValidate onSubmit={form.handleSubmit(submit)}>
      {error ? <Alert variant="destructive"><AlertTitle>Mitigation control not changed</AlertTitle><AlertDescription>{error}</AlertDescription></Alert> : null}
      <div className="grid min-w-0 gap-2">
        <RelationPicker
          errorId={controlErrorId}
          hint="Search by control number, name or framework. Controls that apply to the Risk Type come first."
          inputRef={controlInput}
          invalid={Boolean(form.formState.errors.control)}
          label="Control"
          noMatchText="No matching controls. Try a control number, name or framework."
          noun="control"
          onValueChange={chooseControl}
          otherGroupLabel="Other controls"
          pageSize={controlPickerPageSize}
          search={options.searchControls}
          searchingText="Searching controls…"
          suggested={applicableControlGroup(options.riskTypes, riskTypeId)}
          value={selectedControl}
        />
        <FieldError id={controlErrorId} message={form.formState.errors.control?.message} />
      </div>
      <div className="grid min-w-0 gap-2">
        <OwnerCombobox errorId={ownerErrorId} invalid={Boolean(form.formState.errors.controlOwner)} label="Control owner" onValueChange={chooseOwner} searchOwners={searchOwners} value={selectedOwner} />
        <FieldError id={ownerErrorId} message={form.formState.errors.controlOwner?.message} />
      </div>
      <SelectField error={form.formState.errors.controlStatus?.message} label="Control status" name="controlStatus" options={['Existing', 'Planned', 'Implemented', 'Retired'].map((value) => ({ label: value, value }))} register={form.register} />
      <SelectField error={form.formState.errors.effectivenessRating?.message} label="Effectiveness rating" name="effectivenessRating" options={['Effective', 'Partially Effective', 'Ineffective', 'Not Assessed'].map((value) => ({ label: value, value }))} register={form.register} />
      <label className="grid gap-2"><span className="text-sm font-medium">Evidence</span><Textarea aria-describedby="evidence-error" aria-invalid={Boolean(form.formState.errors.evidence)} {...form.register('evidence', { maxLength: { value: 65_535, message: 'Evidence must be 65,535 characters or fewer.' } })} /><FieldError id="evidence-error" message={form.formState.errors.evidence?.message} /></label>
      {([['implementationDueDate', 'Implementation due date'], ['implementedDate', 'Implemented date'], ['reviewDate', 'Review date']] as const).map(([name, label]) => <label className="grid gap-2" key={name}><span className="text-sm font-medium">{label}</span><Input aria-describedby={`${name}-error`} aria-invalid={Boolean(form.formState.errors[name])} type="date" {...form.register(name)} /><FieldError id={`${name}-error`} message={form.formState.errors[name]?.message} /></label>)}
      <div className="flex flex-wrap gap-3"><Button type="submit">Save mitigation control</Button><Button type="button" variant="outline" onClick={onCancel}>Discard mitigation changes</Button></div>
    </form>
  );
}

type SelectName = 'controlStatus' | 'effectivenessRating';
function SelectField({ error, label, name, options, register }: { error?: string; label: string; name: SelectName; options: readonly { label: string; value: string }[]; register: ReturnType<typeof useForm<ControlImplementationCreateInput>>['register'] }) {
  return <label className="grid gap-2"><span className="text-sm font-medium">{label}</span><select aria-describedby={`${name}-error`} aria-invalid={Boolean(error)} className="h-9 rounded-md border border-input bg-surface px-3 text-sm" {...register(name)}><option value="">Not specified</option>{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select><FieldError id={`${name}-error`} message={error} /></label>;
}

function FieldError({ id, message }: { id: string; message?: string }) {
  return <span className="min-h-0 text-sm text-destructive" id={id}>{message ? <><AlertCircleIcon aria-hidden="true" className="mr-1 inline size-4" />{message}</> : null}</span>;
}

function formatDate(value: string | null): string | null {
  return value ? new Intl.DateTimeFormat('en-AU', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00.000Z`)) : null;
}

function Value({ label, value, wide }: { label: string; value: string | null | undefined; wide?: boolean }) {
  return <div className={wide ? 'md:col-span-2' : undefined}><dt className="text-sm font-semibold text-foreground">{label}</dt><dd className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{value || 'Not provided'}</dd></div>;
}
