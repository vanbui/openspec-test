'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { RatingBadge } from '@/components/ui/badge';
import { Checkbox, Field, Fieldset, Input, RadioCards, Select, Textarea } from '@/components/ui/field';
import { Sheet } from '@/components/ui/overlay';
import { effLabel, ratingFor, velocityLabel } from '@/lib/domain';
import type { ControlLink, DB, Effectiveness, Level, Risk } from '@/lib/types';
import { consequenceOptions, likelihoodOptions } from './risk-bits';

/*
  Analyst risk editor in a side sheet: the register stays visible behind it.
  The rating preview updates as the levels change; an executive approver is
  asked for only when the residual rating needs one.
*/

export type RiskDraft = Pick<
  Risk,
  | 'title'
  | 'riskStatement'
  | 'riskCause'
  | 'potentialImpact'
  | 'riskTypeId'
  | 'systemId'
  | 'assetId'
  | 'inherentL'
  | 'inherentC'
  | 'residualL'
  | 'residualC'
  | 'residualRationale'
  | 'velocity'
  | 'ownerId'
  | 'executiveId'
  | 'treatmentAction'
  | 'controls'
>;

export const blankRisk = (): RiskDraft => ({
  title: '',
  riskStatement: '',
  riskCause: '',
  potentialImpact: '',
  riskTypeId: '',
  systemId: null,
  assetId: null,
  inherentL: 3,
  inherentC: 3,
  residualL: 2,
  residualC: 3,
  residualRationale: '',
  velocity: 'MODERATE',
  ownerId: null,
  executiveId: null,
  treatmentAction: null,
  controls: [],
});

export function draftOf(r: Risk): RiskDraft {
  const { title, riskStatement, riskCause, potentialImpact, riskTypeId, systemId, assetId, inherentL, inherentC, residualL, residualC, residualRationale, velocity, ownerId, executiveId, treatmentAction, controls } = r;
  return { title, riskStatement, riskCause, potentialImpact, riskTypeId, systemId, assetId, inherentL, inherentC, residualL, residualC, residualRationale, velocity, ownerId, executiveId, treatmentAction, controls };
}

type Errors = Partial<Record<keyof RiskDraft, string>>;

export function RiskEditor({
  open,
  onOpenChange,
  db,
  initial,
  title,
  onSave,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  db: DB;
  initial: RiskDraft;
  title: string;
  onSave: (d: RiskDraft) => void;
}) {
  const [f, setF] = React.useState<RiskDraft>(initial);
  const [errors, setErrors] = React.useState<Errors>({});
  React.useEffect(() => {
    if (open) {
      setF(initial);
      setErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const set = <K extends keyof RiskDraft>(k: K, v: RiskDraft[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };
  const inh = ratingFor(f.inherentL, f.inherentC);
  const res = ratingFor(f.residualL, f.residualC);
  const needsExec = res === 'High' || res === 'Critical';
  const people = db.people.filter((p) => p.role === 'requestor');

  const save = () => {
    const e: Errors = {};
    if (!f.title.trim()) e.title = 'Give the risk a short title.';
    if (!f.riskStatement.trim()) e.riskStatement = 'State the risk in a sentence.';
    if (!f.riskTypeId) e.riskTypeId = 'Choose a risk type.';
    if (f.residualL * f.residualC > f.inherentL * f.inherentC) e.residualL = 'After controls cannot be worse than before controls.';
    if (needsExec && f.executiveId && f.executiveId === f.ownerId) e.executiveId = 'The executive approver must be someone other than the owner.';
    setErrors(e);
    const first = Object.keys(e)[0];
    if (first) {
      document.getElementById(`rk-${first}`)?.focus();
      return;
    }
    onSave(f);
  };

  const ctlLink = (id: string) => f.controls.find((c) => c.controlId === id);
  const toggleCtl = (id: string, on: boolean) =>
    set('controls', on ? [...f.controls, { controlId: id, status: 'EXISTING', effectiveness: 'NOT_ASSESSED' } as ControlLink] : f.controls.filter((c) => c.controlId !== id));

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      width="lg"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={save}>Save</Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Field id="rk-title" label="Title" error={errors.title}>
          {(p) => <Input {...p} value={f.title} onChange={(e) => set('title', e.target.value)} />}
        </Field>
        <Field id="rk-riskStatement" label="Risk statement" hint="What could happen, to what, and why it matters." error={errors.riskStatement}>
          {(p) => <Textarea {...p} rows={3} value={f.riskStatement} onChange={(e) => set('riskStatement', e.target.value)} />}
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Cause" optional>
            {(p) => <Textarea {...p} rows={2} value={f.riskCause} onChange={(e) => set('riskCause', e.target.value)} />}
          </Field>
          <Field label="Potential impact" optional>
            {(p) => <Textarea {...p} rows={2} value={f.potentialImpact} onChange={(e) => set('potentialImpact', e.target.value)} />}
          </Field>
        </div>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field id="rk-riskTypeId" label="Risk type" error={errors.riskTypeId}>
            {(p) => <Select {...p} value={f.riskTypeId} onValueChange={(v) => set('riskTypeId', v)} options={db.riskTypes.map((t) => ({ value: t.id, label: t.name }))} />}
          </Field>
          <Field label="System" optional>
            {(p) => <Select {...p} value={f.systemId ?? 'none'} onValueChange={(v) => set('systemId', v === 'none' ? null : v)} options={[{ value: 'none', label: 'None' }, ...db.systems.map((t) => ({ value: t.id, label: t.name }))]} />}
          </Field>
          <Field label="Information" optional>
            {(p) => <Select {...p} value={f.assetId ?? 'none'} onValueChange={(v) => set('assetId', v === 'none' ? null : v)} options={[{ value: 'none', label: 'None' }, ...db.assets.map((t) => ({ value: t.id, label: t.name }))]} />}
          </Field>
        </div>

        <fieldset className="rounded-xl border border-line p-4">
          <legend className="px-1 text-sm font-medium text-ink">Rating</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <div role="group" aria-labelledby="rk-before" className="flex flex-col gap-3">
              <p className="flex items-center justify-between text-xs text-muted">
                <span id="rk-before">Before controls</span> <RatingBadge rating={inh} />
              </p>
              <Field label="Likelihood">{(p) => <Select {...p} value={String(f.inherentL)} onValueChange={(v) => set('inherentL', Number(v) as Level)} options={likelihoodOptions} />}</Field>
              <Field label="Consequence">{(p) => <Select {...p} value={String(f.inherentC)} onValueChange={(v) => set('inherentC', Number(v) as Level)} options={consequenceOptions} />}</Field>
            </div>
            <div role="group" aria-labelledby="rk-after" className="flex flex-col gap-3">
              <p className="flex items-center justify-between text-xs text-muted">
                <span id="rk-after">After controls</span> <RatingBadge rating={res} />
              </p>
              <Field id="rk-residualL" label="Likelihood" error={errors.residualL}>
                {(p) => <Select {...p} value={String(f.residualL)} onValueChange={(v) => (set('residualL', Number(v) as Level), setErrors((e) => ({ ...e, residualL: undefined })))} options={likelihoodOptions} />}
              </Field>
              <Field label="Consequence">{(p) => <Select {...p} value={String(f.residualC)} onValueChange={(v) => (set('residualC', Number(v) as Level), setErrors((e) => ({ ...e, residualL: undefined })))} options={consequenceOptions} />}</Field>
            </div>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_12rem]">
            <Field label="Why it is lower after controls" optional>
              {(p) => <Textarea {...p} rows={2} value={f.residualRationale} onChange={(e) => set('residualRationale', e.target.value)} />}
            </Field>
            <Field label="Velocity">
              {(p) => <Select {...p} value={f.velocity} onValueChange={(v) => set('velocity', v)} options={Object.entries(velocityLabel).map(([value, label]) => ({ value: value as RiskDraft['velocity'], label }))} />}
            </Field>
          </div>
        </fieldset>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Risk owner" hint={res === 'Critical' ? 'Critical risks are decided by the executive.' : 'Decides to accept or treat.'}>
            {(p) => <Select {...p} value={f.ownerId ?? ''} onValueChange={(v) => set('ownerId', v)} options={people.map((x) => ({ value: x.id, label: `${x.name} · ${x.title}` }))} />}
          </Field>
          <Field id="rk-executiveId" label="Executive approver" optional={!needsExec} hint={needsExec ? `Needed for a ${res} risk.` : 'Only needed for High or Critical.'} error={errors.executiveId}>
            {(p) => <Select {...p} value={f.executiveId ?? ''} onValueChange={(v) => set('executiveId', v)} options={people.map((x) => ({ value: x.id, label: `${x.name} · ${x.title}` }))} />}
          </Field>
        </div>

        <Fieldset legend="Your recommendation">
          <RadioCards
            ariaLabel="Recommendation"
            columns={2}
            value={f.treatmentAction ?? ''}
            onValueChange={(v) => set('treatmentAction', v)}
            options={[
              { value: 'ACCEPT', label: 'Accept', description: 'Within appetite with the controls in place.' },
              { value: 'TREAT', label: 'Treat', description: 'Needs more work to bring it down.' },
            ]}
          />
        </Fieldset>

        <Fieldset legend="Controls" hint="Tick the controls that apply and rate how well each works.">
          <ul className="flex max-h-72 flex-col divide-y divide-line overflow-y-auto rounded-xl border border-line scroll-quiet">
            {db.controls.map((c) => {
              const link = ctlLink(c.id);
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <Checkbox checked={!!link} onCheckedChange={(v) => toggleCtl(c.id, v)} label={<span className="text-sm">{c.name}</span>} />
                  </div>
                  {link ? (
                    <Select
                      size="sm"
                      aria-label={`How well ${c.name} works`}
                      value={link.effectiveness}
                      onValueChange={(v) => set('controls', f.controls.map((x) => (x.controlId === c.id ? { ...x, effectiveness: v as Effectiveness } : x)))}
                      options={Object.entries(effLabel).map(([value, label]) => ({ value: value as Effectiveness, label }))}
                      className="w-40"
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
        </Fieldset>
      </div>
    </Sheet>
  );
}
