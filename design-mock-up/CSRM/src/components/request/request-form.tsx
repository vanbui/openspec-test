'use client';

import * as React from 'react';
import { Check, ChevronLeft, ChevronRight, Pencil } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Fieldset, Input, RadioCards, Select, Switch, Textarea } from '@/components/ui/field';
import { Card, Facts } from '@/components/csrm/page';
import { critLabel, typeLabel } from '@/lib/domain';
import { fmtDate, TODAY } from '@/lib/format';
import type { RequestFields } from '@/lib/actions';
import type { DB } from '@/lib/types';

/*
  One form for new and edit. Four short steps instead of one long page;
  "Save draft" works from any step, and only Submit asks for every field.
*/

export const divisions: Record<string, string[]> = {
  Corporate: ['People and Culture', 'Property', 'Legal'],
  Customer: ['Customer Operations', 'Billing', 'Contact Centre'],
  Finance: ['Financial Control', 'Payroll', 'Procurement'],
  Operations: ['Grid Operations', 'Metering', 'Field Services'],
  Technology: ['Platforms', 'Digital', 'Security'],
};

export const emptyRequest = (): RequestFields => ({
  title: '',
  description: '',
  assessmentType: 'PROJECT',
  division: '',
  businessUnit: '',
  businessPurpose: '',
  businessCriticality: '' as RequestFields['businessCriticality'],
  thirdPartyInvolvement: false,
  thirdPartyDetails: '',
  regulatoryRequirements: '',
  systemIds: [],
  assetIds: [],
  dueDate: null,
});

const steps = [
  { key: 'about', label: 'About' },
  { key: 'business', label: 'Business' },
  { key: 'scope', label: 'Systems and data' },
  { key: 'check', label: 'Check' },
] as const;

type Errors = Partial<Record<keyof RequestFields, string>>;

/** Field id for each value, so validation can move focus to the first problem */
const fieldId: Partial<Record<keyof RequestFields, string>> = {
  title: 'rq-title',
  description: 'rq-description',
  division: 'rq-division',
  businessUnit: 'rq-unit',
  businessPurpose: 'rq-purpose',
  businessCriticality: 'rq-crit',
  thirdPartyDetails: 'rq-third',
  dueDate: 'rq-due',
};

function validate(f: RequestFields, step: number | 'all'): Errors {
  const e: Errors = {};
  const want = (s: number) => step === 'all' || step === s;
  if (want(0)) {
    if (!f.title.trim()) e.title = 'Give the request a title.';
    else if (f.title.trim().length < 6) e.title = 'Use at least 6 characters so security can find it.';
    if (!f.description.trim()) e.description = 'Describe the change in a sentence or two.';
    if (f.dueDate && f.dueDate.slice(0, 10) < TODAY.toISOString().slice(0, 10)) e.dueDate = 'Pick a date that has not passed.';
  }
  if (want(1)) {
    if (!f.division) e.division = 'Choose a division.';
    if (!f.businessUnit) e.businessUnit = 'Choose a business unit.';
    if (!f.businessPurpose.trim()) e.businessPurpose = 'Say what the business gets from the change.';
    if (!f.businessCriticality) e.businessCriticality = 'Choose how critical this is to the business.';
  }
  if (want(2)) {
    if (f.thirdPartyInvolvement && !f.thirdPartyDetails.trim()) e.thirdPartyDetails = 'Name the third party and what it will do.';
  }
  return e;
}

const stepOf = (k: keyof RequestFields) =>
  (['title', 'description', 'assessmentType', 'dueDate'] as string[]).includes(k)
    ? 0
    : (['division', 'businessUnit', 'businessPurpose', 'businessCriticality'] as string[]).includes(k)
      ? 1
      : 2;

export function RequestForm({
  db,
  initial,
  onSaveDraft,
  onSubmit,
  submitLabel = 'Submit',
}: {
  db: DB;
  initial: RequestFields;
  onSaveDraft: (f: RequestFields) => void;
  onSubmit: (f: RequestFields) => void;
  submitLabel?: string;
}) {
  const [f, setF] = React.useState<RequestFields>(initial);
  const [step, setStep] = React.useState(0);
  const [errors, setErrors] = React.useState<Errors>({});
  const [focusKey, setFocusKey] = React.useState<keyof RequestFields | null>(null);
  const top = React.useRef<HTMLDivElement>(null);
  const set = <K extends keyof RequestFields>(k: K, v: RequestFields[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  React.useEffect(() => {
    if (!focusKey) return;
    const id = fieldId[focusKey];
    const el = id ? document.getElementById(id) : null;
    el?.focus();
    setFocusKey(null);
  }, [focusKey, step]);

  const go = (n: number) => {
    setStep(n);
    top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    requestAnimationFrame(() => top.current?.querySelector<HTMLElement>('[data-step-heading]')?.focus());
  };

  const next = () => {
    const e = validate(f, step);
    setErrors(e);
    const first = Object.keys(e)[0] as keyof RequestFields | undefined;
    if (first) return setFocusKey(first);
    go(step + 1);
  };

  const submit = () => {
    const e = validate(f, 'all');
    setErrors(e);
    const first = Object.keys(e)[0] as keyof RequestFields | undefined;
    if (first) {
      setStep(stepOf(first));
      setFocusKey(first);
      return;
    }
    onSubmit(f);
  };

  const units = f.division ? divisions[f.division] ?? [] : [];

  return (
    <div ref={top} className="scroll-mt-24">
      <ol className="mb-6 grid grid-cols-4 gap-1.5" aria-label="Steps">
        {steps.map((s, i) => {
          const done = i < step;
          const current = i === step;
          return (
            <li key={s.key} aria-current={current ? 'step' : undefined}>
              <button
                type="button"
                onClick={() => (i < step ? go(i) : i > step ? next() : undefined)}
                className="group flex w-full flex-col items-start gap-2 rounded-md text-left"
              >
                <span aria-hidden="true" className={cn('block h-1 w-full rounded-full transition-colors duration-[250ms]', done ? 'bg-accent' : current ? 'bg-accent/45' : 'bg-line')} />
                <span className="flex items-center gap-1.5">
                  <span className={cn('font-mono text-[0.6875rem]', current ? 'text-accent' : 'text-muted')}>{String(i + 1).padStart(2, '0')}</span>
                  <span className={cn('truncate text-xs sm:text-[0.8125rem]', current ? 'font-medium text-ink' : done ? 'text-ink-2' : 'text-muted')}>
                    {s.label}
                  </span>
                  {done ? <Check className="size-3 text-accent" aria-hidden="true" /> : null}
                  <span className="sr-only">{done ? ', done' : current ? ', current' : ''}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <Card className="p-5 sm:p-7">
        <h2 data-step-heading tabIndex={-1} className="mb-5 font-serif text-xl font-medium tracking-tight text-ink outline-none">
          {['What is changing?', 'Who it is for', 'Systems and data', 'Check and submit'][step]}
        </h2>

        {step === 0 ? (
          <div key="s0" className="page-fade flex flex-col gap-5">
            <Field id={fieldId.title} label="Title" hint="A short name people will recognise." error={errors.title}>
              {(p) => <Input {...p} value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Field app offline mode" maxLength={120} />}
            </Field>
            <Field id={fieldId.description} label="Description" hint="What is changing, and when." error={errors.description}>
              {(p) => <Textarea {...p} rows={4} value={f.description} onChange={(e) => set('description', e.target.value)} />}
            </Field>
            <Fieldset legend="Type of assessment">
              <RadioCards
                ariaLabel="Type of assessment"
                columns={3}
                value={f.assessmentType}
                onValueChange={(v) => set('assessmentType', v)}
                options={[
                  { value: 'PROJECT', label: 'Project', description: 'A new system, supplier or change.' },
                  { value: 'BAU', label: 'BAU', description: 'A change to how something already runs.' },
                  { value: 'OTHER', label: 'Other', description: 'Anything else security should look at.' },
                ]}
              />
            </Fieldset>
            <Field id={fieldId.dueDate} label="Needed by" optional hint="When you need the assessment finished." error={errors.dueDate} className="sm:max-w-xs">
              {(p) => <Input {...p} type="date" value={f.dueDate?.slice(0, 10) ?? ''} onChange={(e) => set('dueDate', e.target.value || null)} />}
            </Field>
          </div>
        ) : null}

        {step === 1 ? (
          <div key="s1" className="page-fade flex flex-col gap-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id={fieldId.division} label="Division" error={errors.division}>
                {(p) => (
                  <Select
                    {...p}
                    value={f.division}
                    onValueChange={(v) => {
                      set('division', v);
                      set('businessUnit', '');
                    }}
                    options={Object.keys(divisions).map((d) => ({ value: d, label: d }))}
                  />
                )}
              </Field>
              <Field id={fieldId.businessUnit} label="Business unit" error={errors.businessUnit} hint={f.division ? undefined : 'Choose a division first.'}>
                {(p) => (
                  <Select
                    {...p}
                    value={units.includes(f.businessUnit) ? f.businessUnit : ''}
                    onValueChange={(v) => set('businessUnit', v)}
                    options={units.map((u) => ({ value: u, label: u }))}
                    placeholder={f.division ? 'Choose…' : 'No division yet'}
                  />
                )}
              </Field>
            </div>
            <Field id={fieldId.businessPurpose} label="Business purpose" hint="What the business gets from the change." error={errors.businessPurpose}>
              {(p) => <Textarea {...p} rows={3} value={f.businessPurpose} onChange={(e) => set('businessPurpose', e.target.value)} />}
            </Field>
            <Fieldset legend="How critical is it to the business?" error={errors.businessCriticality}>
              <div id={fieldId.businessCriticality} tabIndex={-1} className="outline-none">
                <RadioCards
                  ariaLabel="Business criticality"
                  columns={2}
                  value={f.businessCriticality}
                  onValueChange={(v) => set('businessCriticality', v)}
                  options={[
                    { value: 'LOW', label: 'Low', description: 'Work carries on if it stops for a few days.' },
                    { value: 'MODERATE', label: 'Moderate', description: 'A day without it is a nuisance.' },
                    { value: 'HIGH', label: 'High', description: 'Customers or staff notice within hours.' },
                    { value: 'CRITICAL', label: 'Critical', description: 'Safety, supply or legal duties depend on it.' },
                  ]}
                />
              </div>
            </Fieldset>
          </div>
        ) : null}

        {step === 2 ? (
          <div key="s2" className="page-fade flex flex-col gap-6">
            <Fieldset legend="Systems involved" hint="Choose any that apply. Leave blank if it is new.">
              <div className="grid gap-2 sm:grid-cols-2">
                {db.systems.map((s) => (
                  <Checkbox
                    key={s.id}
                    checked={f.systemIds.includes(s.id)}
                    onCheckedChange={(v) => set('systemIds', v ? [...f.systemIds, s.id] : f.systemIds.filter((x) => x !== s.id))}
                    label={s.name}
                  />
                ))}
              </div>
            </Fieldset>
            <Fieldset legend="Information involved" hint="The data the change touches.">
              <div className="grid gap-2 sm:grid-cols-2">
                {db.assets.map((s) => (
                  <Checkbox
                    key={s.id}
                    checked={f.assetIds.includes(s.id)}
                    onCheckedChange={(v) => set('assetIds', v ? [...f.assetIds, s.id] : f.assetIds.filter((x) => x !== s.id))}
                    label={s.name}
                  />
                ))}
              </div>
            </Fieldset>
            <div className="flex flex-col gap-3">
              <Switch checked={f.thirdPartyInvolvement} onCheckedChange={(v) => set('thirdPartyInvolvement', v)} label="A supplier or other third party is involved" />
              {f.thirdPartyInvolvement ? (
                <Field id={fieldId.thirdPartyDetails} label="Third party details" error={errors.thirdPartyDetails} className="page-fade">
                  {(p) => <Textarea {...p} rows={2} value={f.thirdPartyDetails} onChange={(e) => set('thirdPartyDetails', e.target.value)} placeholder="Who they are, what they will do, where they host." />}
                </Field>
              ) : null}
            </div>
            <Field label="Regulatory requirements" optional hint="e.g. Privacy Act, PCI DSS.">
              {(p) => <Input {...p} value={f.regulatoryRequirements} onChange={(e) => set('regulatoryRequirements', e.target.value)} />}
            </Field>
          </div>
        ) : null}

        {step === 3 ? (
          <div key="s3" className="page-fade flex flex-col gap-6">
            <CheckBlock title="About" onEdit={() => go(0)}>
              <Facts
                columns={2}
                items={[
                  { label: 'Title', value: f.title || <Missing />, wide: true },
                  { label: 'Description', value: f.description || <Missing />, wide: true },
                  { label: 'Type', value: typeLabel[f.assessmentType] },
                  { label: 'Needed by', value: f.dueDate ? fmtDate(f.dueDate) : 'No date' },
                ]}
              />
            </CheckBlock>
            <CheckBlock title="Business" onEdit={() => go(1)}>
              <Facts
                columns={2}
                items={[
                  { label: 'Division', value: f.division || <Missing /> },
                  { label: 'Business unit', value: f.businessUnit || <Missing /> },
                  { label: 'Criticality', value: f.businessCriticality ? critLabel[f.businessCriticality] : <Missing /> },
                  { label: 'Purpose', value: f.businessPurpose || <Missing />, wide: true },
                ]}
              />
            </CheckBlock>
            <CheckBlock title="Systems and data" onEdit={() => go(2)}>
              <Facts
                columns={2}
                items={[
                  { label: 'Systems', value: f.systemIds.map((id) => db.systems.find((s) => s.id === id)?.name).join(', ') || 'None' },
                  { label: 'Information', value: f.assetIds.map((id) => db.assets.find((s) => s.id === id)?.name).join(', ') || 'None' },
                  { label: 'Third party', value: f.thirdPartyInvolvement ? f.thirdPartyDetails || <Missing /> : 'None', wide: true },
                  { label: 'Regulation', value: f.regulatoryRequirements || 'None given', wide: true },
                ]}
              />
            </CheckBlock>
            <p className="text-sm text-ink-2">
              Once you submit, security picks the request up and usually sends you a short questionnaire within two working days.
            </p>
          </div>
        ) : null}

        <div className="mt-8 flex flex-wrap items-center gap-2 border-t border-line pt-5">
          {step > 0 ? (
            <Button variant="ghost" onClick={() => go(step - 1)}>
              <ChevronLeft aria-hidden="true" />
              Back
            </Button>
          ) : null}
          <span className="flex-1" />
          <Button
            variant="outline"
            onClick={() => {
              const e: Errors = {};
              if (!f.title.trim()) e.title = 'A draft needs a title.';
              setErrors(e);
              if (e.title) {
                setStep(0);
                setFocusKey('title');
                return;
              }
              onSaveDraft(f);
            }}
          >
            Save draft
          </Button>
          {step < 3 ? (
            <Button onClick={next}>
              Next
              <ChevronRight aria-hidden="true" />
            </Button>
          ) : (
            <Button onClick={submit}>{submitLabel}</Button>
          )}
        </div>
      </Card>
    </div>
  );
}

function Missing() {
  return <span className="text-danger-fg">Missing</span>;
}

function CheckBlock({ title, onEdit, children }: { title: string; onEdit: () => void; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">{title}</h3>
        <Button size="sm" variant="ghost" onClick={onEdit} aria-label={`Edit ${title.toLowerCase()}`}>
          <Pencil aria-hidden="true" />
          Edit
        </Button>
      </div>
      {children}
    </div>
  );
}
