'use client';

import { useRouter } from 'next/navigation';
import { useId, useState, useTransition, type FormEvent } from 'react';

import { useLeaveGuard } from '@/components/csrm/navigation-guard';
import { nativeSelectClassName } from '@/components/csrm/native-select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { successToast } from '@/components/ui/success-toast';
import { Textarea } from '@/components/ui/textarea';
import { controlLabel } from '@/features/assessments/control-label';
import { formatTreatmentDate } from '@/features/treatment/treatment-domain';
import { treatmentRefusal, type TreatmentRefusal } from '@/lib/api/treatment-refusal-copy';

import { recordControlDeliveryAction } from '../risk-actions';
import type { RiskDetail } from '../risk-schema';
import { deliveryMovesOf } from './post-release-domain';

/*
 * Phase 20 (20-22; D-16; UAT-046; 20-UI-SPEC §7.3, §4.5): a mitigation control's delivery after release, recorded by the
 * analyst in a side sheet (full screen on phones). The control, its owner and its due date are read-only; the status
 * offers only the allowed moves (Implemented or Retired from Planned, Retired from Existing), and the implemented date,
 * effectiveness, evidence and review date follow. Only the changed facts are sent, on the values the analyst read; Strapi
 * decides the act and records it, a refusal keeps every typed value and a stale base shows §4.5's alert.
 */
type Implementation = RiskDetail['controlImplementations'][number];
type Effectiveness = 'Effective' | 'Partially Effective' | 'Ineffective' | 'Not Assessed';

const EVIDENCE_LIMIT = 2000;
const EFFECTIVENESS: ReadonlyArray<readonly [value: Effectiveness, label: string]> = [
  ['Effective', 'Effective'],
  ['Partially Effective', 'Partially effective'],
  ['Ineffective', 'Ineffective'],
  ['Not Assessed', 'Not assessed'],
];

type Values = { controlStatus: string | null; implementedDate: string | null; effectivenessRating: string | null; evidence: string | null; reviewDate: string | null };

function readValues(implementation: Implementation): Values {
  return {
    controlStatus: implementation.controlStatus,
    implementedDate: implementation.implementedDate,
    effectivenessRating: implementation.effectivenessRating,
    evidence: implementation.evidence,
    reviewDate: implementation.reviewDate,
  };
}

const blankToNull = (value: string): string | null => (value.trim() === '' ? null : value.trim());

export function ControlDeliverySheet({ implementation, onClose, riskId, riskNumber }: {
  implementation: Implementation;
  riskId: string;
  riskNumber: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const base = readValues(implementation);
  const label = controlLabel(implementation.control);
  const moves = deliveryMovesOf(implementation.controlStatus);
  const [status, setStatus] = useState(implementation.controlStatus ?? '');
  const [implementedDate, setImplementedDate] = useState(implementation.implementedDate ?? '');
  const [effectiveness, setEffectiveness] = useState(implementation.effectivenessRating ?? '');
  const [evidence, setEvidence] = useState(implementation.evidence ?? '');
  const [reviewDate, setReviewDate] = useState(implementation.reviewDate ?? '');
  const [error, setError] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<TreatmentRefusal | null>(null);
  const [pending, startTransition] = useTransition();
  const ids = { title: useId(), status: useId(), implemented: useId(), effectiveness: useId(), evidence: useId(), evidenceError: useId(), review: useId() };
  const next: Values = {
    controlStatus: blankToNull(status),
    implementedDate: blankToNull(implementedDate),
    effectivenessRating: blankToNull(effectiveness),
    evidence: blankToNull(evidence),
    reviewDate: blankToNull(reviewDate),
  };
  const changed = (Object.keys(next) as (keyof Values)[]).filter((key) => next[key] !== base[key]);
  useLeaveGuard(changed.length > 0 && !pending);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if ((next.evidence?.length ?? 0) > EVIDENCE_LIMIT) {
      setError('Keep this to 2,000 characters or fewer.');
      return;
    }
    setError(null);
    if (changed.length === 0) {
      onClose();
      return;
    }
    setRefusal(null);
    startTransition(async () => {
      let result: Awaited<ReturnType<typeof recordControlDeliveryAction>>;
      try {
        result = await recordControlDeliveryAction({
          riskId,
          implementationId: implementation.documentId,
          ...Object.fromEntries(changed.map((key) => [key, next[key]])),
          base,
        });
      } catch {
        /* WT-07 (§15 Y1): a send that fails on the way is retryable, and everything typed is kept. */
        setRefusal(treatmentRefusal({}, { riskNumber }));
        return;
      }
      if (!result.ok) {
        setRefusal(treatmentRefusal({ ...(result.status === undefined ? {} : { status: result.status }), ...(result.reason === undefined ? {} : { reason: result.reason }) }, { riskNumber }));
        // §4.5: the page reads the current values again; the sheet keeps everything typed.
        if (result.reason === 'TREATMENT_CHANGED') router.refresh();
        return;
      }
      successToast(`Delivery of ${label} recorded.`);
      onClose();
      router.refresh();
    });
  }

  const title = `Record delivery of ${label}`;
  return (
    <Sheet onOpenChange={(open) => { if (!open) onClose(); }} open>
      <SheetContent aria-labelledby={ids.title} className="w-full max-w-none gap-0 overflow-y-auto md:w-3/4 md:max-w-lg" side="right">
        <form className="grid gap-4 p-4" noValidate onSubmit={submit}>
          <SheetHeader className="p-0">
            <SheetTitle id={ids.title}>{title}</SheetTitle>
            <SheetDescription className="sr-only">{title}</SheetDescription>
          </SheetHeader>

          <dl className="grid gap-4 sm:grid-cols-2">
            <div className="grid min-w-0 gap-1 sm:col-span-2"><dt className="text-sm font-medium text-foreground">Control</dt><dd className="break-words text-body text-foreground-secondary">{label}</dd></div>
            <div className="grid min-w-0 gap-1"><dt className="text-sm font-medium text-foreground">Control owner</dt><dd className="text-body text-foreground-secondary">{implementation.controlOwner?.displayName?.trim() || 'Not recorded'}</dd></div>
            <div className="grid min-w-0 gap-1"><dt className="text-sm font-medium text-foreground">Implementation due date</dt><dd className="text-body text-foreground-secondary tabular-nums">{implementation.implementationDueDate ? formatTreatmentDate(implementation.implementationDueDate) : 'Not recorded'}</dd></div>
          </dl>

          {moves.length > 0 ? (
            <div className="grid gap-1.5">
              <Label htmlFor={ids.status}>Status</Label>
              <select className={nativeSelectClassName} id={ids.status} onChange={(event) => setStatus(event.target.value)} value={status}>
                {implementation.controlStatus ? <option value={implementation.controlStatus}>{implementation.controlStatus}</option> : null}
                {moves.map((move) => <option key={move} value={move}>{move}</option>)}
              </select>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor={ids.implemented}>Implemented on</Label>
              <Input id={ids.implemented} onChange={(event) => setImplementedDate(event.target.value)} type="date" value={implementedDate} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={ids.review}>Review by</Label>
              <Input id={ids.review} onChange={(event) => setReviewDate(event.target.value)} type="date" value={reviewDate} />
            </div>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor={ids.effectiveness}>Effectiveness</Label>
            <select className={nativeSelectClassName} id={ids.effectiveness} onChange={(event) => setEffectiveness(event.target.value)} value={effectiveness}>
              <option value="">Not specified</option>
              {EFFECTIVENESS.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
            </select>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor={ids.evidence}>Evidence</Label>
            <Textarea aria-describedby={error ? ids.evidenceError : undefined} aria-invalid={error ? true : undefined} id={ids.evidence} onChange={(event) => setEvidence(event.target.value)} rows={4} value={evidence} />
            {error ? <p className="text-sm text-destructive" id={ids.evidenceError}>{error}</p> : null}
          </div>

          {refusal ? (
            <Alert role="alert" variant={refusal.kind === 'conflict' ? 'warning' : 'destructive'}>
              {refusal.title ? <AlertTitle>{refusal.title}</AlertTitle> : null}
              <AlertDescription>{refusal.body}</AlertDescription>
            </Alert>
          ) : null}

          <SheetFooter className="flex-row flex-wrap gap-2 p-0">
            <Button disabled={pending} type="submit">Save delivery</Button>
            <Button onClick={onClose} type="button" variant="outline">Keep as it is</Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
