'use client';

import { useId, useState, useTransition, type FormEvent } from 'react';

import { useLeaveGuard } from '@/components/csrm/navigation-guard';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { successToast } from '@/components/ui/success-toast';
import { Textarea } from '@/components/ui/textarea';
import { OwnerCombobox, type OwnerSearchInput, type OwnerSearchResult, type SuggestedPerson } from '@/features/assessments/owner-combobox';
import type { ActiveUser } from '@/features/assessments/assessment-schema';
import { ownerNotEligibleField, TREATMENT_REASON_REQUIRED_FIELD, TREATMENT_REASON_TOO_LONG_FIELD, treatmentRefusal, type TreatmentRefusal } from '@/lib/api/treatment-refusal-copy';

import { changeTreatmentAction } from './treatment-actions';
import { formatTreatmentDate, progressOptions, type TrackingFacts } from './treatment-domain';

/*
 * Phase 20 (20-17; D-12; UI-D7; 20-UI-SPEC §4.4, §4.5): the three reasoned changes of a tracked treatment, each in a side
 * sheet (full screen on phones) with the current value read-only, the new value, a required reason and a primary naming
 * the act. The panel draws a change only when the server allows it; Strapi decides. A change has no Undo: it and its
 * reason are recorded. Typed input is kept on every refusal, and a stale base shows §4.5's alert with the current values.
 */
export type TreatmentChangeKind = 'resolve-date' | 'plan' | 'owner';

const REASON_HINT = 'Plain text, up to 500 characters. Everyone who works on this risk can read it.';
const REASON_LIMIT = 500;
const PLAN_LIMIT = 2000;

const TITLES: Readonly<Record<TreatmentChangeKind, (riskNumber: string) => string>> = {
  'resolve-date': (riskNumber) => `Change the resolve date for ${riskNumber}`,
  plan: (riskNumber) => `Change the treatment plan for ${riskNumber}`,
  owner: (riskNumber) => `Change the treatment owner for ${riskNumber}`,
};
const ACTIONS: Readonly<Record<TreatmentChangeKind, readonly [primary: string, keep: string]>> = {
  'resolve-date': ['Change resolve date', 'Keep current date'],
  plan: ['Change plan', 'Keep current plan'],
  owner: ['Change treatment owner', 'Keep current owner'],
};
const FIELDS = { 'resolve-date': 'treatmentResolveDate', plan: 'treatmentPlan', owner: 'treatmentOwner' } as const;

function addYears(date: string, years: number): string {
  const [year, month, day] = date.split('-').map(Number);
  return `${String(year + years).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** The value the sheet's base names: the facts the person read. */
function baseValue(kind: TreatmentChangeKind, tracking: TrackingFacts): string | null {
  if (kind === 'resolve-date') return tracking.resolveDate;
  if (kind === 'plan') return tracking.plan;
  return tracking.treatmentOwner?.documentId ?? null;
}

export function TreatmentChangeSheet({ kind, onChanged, onClose, onStale, riskId, riskNumber, searchOwners, suggested, today, tracking }: {
  kind: TreatmentChangeKind;
  riskId: string;
  riskNumber: string;
  tracking: TrackingFacts;
  /** The server's UTC calendar date: a new resolve date is after it and within five years of it. */
  today: string;
  /** The person search the owner change uses; a resolve date or plan change needs none (WT-23). */
  searchOwners?: (input: OwnerSearchInput) => Promise<OwnerSearchResult>;
  /** §4.5 (WT-06): the current facts a stale base answered with, for the panel's read-only facts. */
  onStale?: (tracking: TrackingFacts) => void;
  suggested?: { label: string; people: readonly SuggestedPerson[] };
  onChanged: (tracking: TrackingFacts) => void;
  onClose: () => void;
}) {
  const [current, setCurrent] = useState<TrackingFacts>(tracking);
  const [date, setDate] = useState('');
  const [plan, setPlan] = useState(tracking.plan ?? '');
  const [owner, setOwner] = useState<ActiveUser | null>(null);
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<{ value?: string; reason?: string }>({});
  const [refusal, setRefusal] = useState<TreatmentRefusal | null>(null);
  const [pending, startTransition] = useTransition();
  const ids = { title: useId(), value: useId(), valueHint: useId(), valueError: useId(), reason: useId(), reasonHint: useId(), reasonError: useId() };
  const typed = reason.trim().length > 0 || (kind === 'resolve-date' ? date !== '' : kind === 'plan' ? plan !== (tracking.plan ?? '') : owner !== null);
  useLeaveGuard(typed && !pending);
  const [primary, keep] = ACTIONS[kind];
  const progressLabel = progressOptions().find((option) => option.value === current.progress)?.label ?? current.progress;

  function valueError(): string | undefined {
    if (kind === 'resolve-date') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date <= today) return 'Choose a resolve date after today.';
      if (date > addYears(today, 5)) return 'Choose a resolve date within five years.';
      return undefined;
    }
    if (kind === 'plan') return plan.trim().length === 0 || plan.trim().length > PLAN_LIMIT ? 'Write the treatment plan.' : undefined;
    return owner ? undefined : 'Choose a treatment owner.';
  }

  function reasonError(): string | undefined {
    const trimmed = reason.trim();
    if (trimmed.length === 0) return TREATMENT_REASON_REQUIRED_FIELD;
    return trimmed.length > REASON_LIMIT ? TREATMENT_REASON_TOO_LONG_FIELD : undefined;
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = { value: valueError(), reason: reasonError() };
    setErrors(next);
    if (next.value || next.reason) return;
    const value = kind === 'resolve-date' ? date : kind === 'plan' ? plan.trim() : (owner as ActiveUser).documentId;
    setRefusal(null);
    startTransition(async () => {
      let result: Awaited<ReturnType<typeof changeTreatmentAction>>;
      try {
        result = await changeTreatmentAction({ riskId, field: FIELDS[kind], value, reason: reason.trim(), base: { value: baseValue(kind, current) } });
      } catch {
        /* WT-07 (§15 Y1): a send that fails on the way is retryable, and everything typed is kept. */
        setRefusal(treatmentRefusal({}, { riskNumber }));
        return;
      }
      if (!result.ok) {
        if (result.reason === 'TREATMENT_CHANGED' && result.current) {
          setCurrent(result.current);
          onStale?.(result.current);
        }
        if (result.reason === 'OWNER_NOT_ELIGIBLE' && owner) {
          setErrors({ value: ownerNotEligibleField(owner.displayName) });
          return;
        }
        setRefusal(treatmentRefusal({ ...(result.status === undefined ? {} : { status: result.status }), ...(result.reason === undefined ? {} : { reason: result.reason }) }, { riskNumber }));
        return;
      }
      onChanged(result.data);
      if (kind === 'resolve-date') successToast(`Resolve date for ${riskNumber} moved to ${formatTreatmentDate(date)}.`);
      else if (kind === 'plan') successToast(`Treatment plan for ${riskNumber} changed.`);
      else successToast(`${(owner as ActiveUser).displayName} is now the treatment owner for ${riskNumber}.`);
    });
  }

  const overdue = current.status === 'Overdue';
  // §4.4: a date moved inside the seven-day lead reminds the treatment owner today (20-14's per-act evaluation).
  const insideSevenDays = /^\d{4}-\d{2}-\d{2}$/.test(date) && date > today && Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`) <= 7 * 86_400_000;

  return (
    <Sheet onOpenChange={(open) => { if (!open) onClose(); }} open>
      <SheetContent aria-labelledby={ids.title} className="w-full max-w-none gap-0 overflow-y-auto md:w-3/4 md:max-w-lg" side="right">
        <form className="grid gap-4 p-4" noValidate onSubmit={submit}>
          <SheetHeader className="p-0">
            <SheetTitle className="tabular-nums" id={ids.title}>{TITLES[kind](riskNumber)}</SheetTitle>
            <SheetDescription className="sr-only">{TITLES[kind](riskNumber)}</SheetDescription>
          </SheetHeader>

          <dl className="grid gap-1">
            <dt className="text-sm font-medium text-foreground">{kind === 'resolve-date' ? 'Current resolve date' : kind === 'plan' ? 'Current plan' : 'Current treatment owner'}</dt>
            <dd className="whitespace-pre-wrap break-words text-body text-foreground-secondary">
              {kind === 'resolve-date' ? (current.resolveDate ? formatTreatmentDate(current.resolveDate) : 'No resolve date') : kind === 'plan' ? (current.plan?.trim() || 'Not recorded') : (current.treatmentOwner?.displayName?.trim() || 'Not recorded')}
            </dd>
          </dl>

          {kind === 'resolve-date' ? (
            <div className="grid gap-1.5">
              <Label htmlFor={ids.value}>New resolve date</Label>
              <p className="text-caption text-foreground-secondary" id={ids.valueHint}>A date after today, within five years.</p>
              <Input aria-describedby={errors.value ? `${ids.valueHint} ${ids.valueError}` : ids.valueHint} aria-invalid={errors.value ? true : undefined} id={ids.value} onChange={(event) => setDate(event.target.value)} type="date" value={date} />
              {errors.value ? <p className="text-sm text-destructive" id={ids.valueError}>{errors.value}</p> : null}
              {overdue ? <p className="text-caption text-foreground-secondary">{`Moving the date clears Overdue, and the treatment shows ${progressLabel} again.`}</p> : null}
              {insideSevenDays ? <p className="text-caption text-foreground-secondary">The treatment owner is reminded today.</p> : null}
            </div>
          ) : null}

          {kind === 'plan' ? (
            <div className="grid gap-1.5">
              <Label htmlFor={ids.value}>New treatment plan</Label>
              <Textarea aria-describedby={errors.value ? ids.valueError : undefined} aria-invalid={errors.value ? true : undefined} id={ids.value} onChange={(event) => setPlan(event.target.value)} rows={5} value={plan} />
              {errors.value ? <p className="text-sm text-destructive" id={ids.valueError}>{errors.value}</p> : null}
            </div>
          ) : null}

          {kind === 'owner' && searchOwners ? (
            <div className="grid gap-1.5">
              <OwnerCombobox
                errorId={errors.value ? ids.valueError : undefined}
                invalid={Boolean(errors.value)}
                label="New treatment owner"
                onValueChange={setOwner}
                searchOwners={searchOwners}
                selectedLabel="treatment owner"
                {...(suggested ? { suggested } : {})}
                value={owner}
              />
              {errors.value ? <p className="text-sm text-destructive" id={ids.valueError}>{errors.value}</p> : null}
              {owner ? <p className="text-caption text-foreground-secondary">{`${owner.displayName} is told in CSRM.`}</p> : null}
            </div>
          ) : null}

          <div className="grid gap-1.5">
            <Label htmlFor={ids.reason}>Reason for the change</Label>
            <p className="text-caption text-foreground-secondary" id={ids.reasonHint}>{REASON_HINT}</p>
            <Textarea aria-describedby={errors.reason ? `${ids.reasonHint} ${ids.reasonError}` : ids.reasonHint} aria-invalid={errors.reason ? true : undefined} id={ids.reason} onChange={(event) => setReason(event.target.value)} rows={3} value={reason} />
            {errors.reason ? <p className="text-sm text-destructive" id={ids.reasonError}>{errors.reason}</p> : null}
          </div>

          {refusal ? (
            <Alert role="alert" variant={refusal.kind === 'conflict' ? 'warning' : 'destructive'}>
              {refusal.title ? <AlertTitle>{refusal.title}</AlertTitle> : null}
              <AlertDescription>{refusal.body}</AlertDescription>
            </Alert>
          ) : null}

          <SheetFooter className="flex-row flex-wrap gap-2 p-0">
            <Button disabled={pending} type="submit">{primary}</Button>
            <Button onClick={onClose} type="button" variant="outline">{keep}</Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
