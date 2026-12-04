'use client';

import { useRouter } from 'next/navigation';
import { useId, useState, useTransition, type FormEvent } from 'react';

import { useLeaveGuard } from '@/components/csrm/navigation-guard';
import { RiskRatingBadge } from '@/components/csrm/risk-rating-badge';
import { nativeSelectClassName } from '@/components/csrm/native-select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { successToast } from '@/components/ui/success-toast';
import { Textarea } from '@/components/ui/textarea';
import { MatrixPickerPanel } from '@/features/risk-table/matrix-picker';
import { RATING_STAGE_FIELDS, ratingReading, type ServedScale } from '@/features/risk-table/risk-scale-domain';
import { treatmentRefusal, type TreatmentRefusal } from '@/lib/api/treatment-refusal-copy';

import { recordResidualReviewAction } from '../risk-actions';
import type { RiskDetail } from '../risk-schema';
import { residualReviewLines } from './post-release-domain';

/*
 * Phase 20 (20-22; D-14; X-57; 20-UI-SPEC §7.1, §4.5, §15 Y2): the analyst's residual review of a released risk, a recorded
 * review in a side sheet (full screen on phones). The rating is 18's matrix picker with its derived rating and override
 * rule, opened on the risk's current residual values; `Apply rating` takes the picked values into the review. The
 * optional control effectiveness and the required rationale follow, then the lines the change brings. Strapi decides
 * the act and records it, so a review has no Undo; a refusal keeps every typed value, and a stale base shows §4.5's alert.
 */
const RATIONALE_LIMIT = 2000;
const RATIONALE_HINT = 'Why the residual rating is what it is now. Plain text, up to 2,000 characters.';
const RATIONALE_REQUIRED = 'Write the rationale for this review.';
const EFFECTIVENESS: ReadonlyArray<readonly [value: 'Effective' | 'Partially Effective' | 'Ineffective' | 'Not Assessed', label: string]> = [
  ['Effective', 'Effective'],
  ['Partially Effective', 'Partially effective'],
  ['Ineffective', 'Ineffective'],
  ['Not Assessed', 'Not assessed'],
];
const FIELDS = RATING_STAGE_FIELDS.residual;

type Stage = { likelihood: string | null; consequence: string | null; rating: string | null; reason: string | null };

const isRating = (value: string | null): value is 'Low' | 'Moderate' | 'High' | 'Critical' => value === 'Low' || value === 'Moderate' || value === 'High' || value === 'Critical';

export function ResidualReviewSheet({ detail, onClose, scale }: { detail: RiskDetail; scale: ServedScale; onClose: () => void }) {
  const router = useRouter();
  const read: Stage = { likelihood: detail.residualLikelihood, consequence: detail.highestResidualConsequence, rating: detail.residualRating, reason: null };
  /*
   * WT-05 (§4.5): until the analyst applies a pick, the review follows the values read, so after a stale base it sends
   * the current values the page read again, never the ones it opened on.
   */
  const [picked, setPicked] = useState<Stage | null>(null);
  const stage = picked ?? read;
  const [picking, setPicking] = useState(true);
  const [effectiveness, setEffectiveness] = useState('');
  const [rationale, setRationale] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<TreatmentRefusal | null>(null);
  const [pending, startTransition] = useTransition();
  const ids = { title: useId(), rating: useId(), effectiveness: useId(), rationale: useId(), hint: useId(), error: useId() };
  useLeaveGuard(rationale.trim().length > 0 && !pending);
  const reading = ratingReading(scale, { ...stage, released: false });
  const lines = residualReviewLines(detail, stage.rating);

  function apply(write: Readonly<Record<string, string | null>>) {
    setPicked({
      likelihood: FIELDS.likelihood in write ? write[FIELDS.likelihood] ?? null : stage.likelihood,
      consequence: FIELDS.consequence in write ? write[FIELDS.consequence] ?? null : stage.consequence,
      rating: FIELDS.rating in write ? write[FIELDS.rating] ?? null : stage.rating,
      reason: FIELDS.overrideReason in write ? write[FIELDS.overrideReason] ?? null : null,
    });
    setPicking(false);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = rationale.trim();
    const problem = trimmed.length === 0 || trimmed.length > RATIONALE_LIMIT ? RATIONALE_REQUIRED : null;
    setError(problem);
    if (problem) return;
    setRefusal(null);
    startTransition(async () => {
      let result: Awaited<ReturnType<typeof recordResidualReviewAction>>;
      try {
        result = await recordResidualReviewAction({
          riskId: detail.documentId,
          residualLikelihood: stage.likelihood ?? '',
          highestResidualConsequence: stage.consequence ?? '',
          ...(stage.rating ? { residualRating: stage.rating } : {}),
          ...(stage.reason?.trim() ? { residualRatingOverrideReason: stage.reason.trim() } : {}),
          residualRatingRationale: trimmed,
          ...(effectiveness ? { controlEffectiveness: effectiveness } : {}),
          base: { residualLikelihood: read.likelihood, highestResidualConsequence: read.consequence, residualRating: read.rating },
        });
      } catch {
        /* WT-07 (§15 Y1): a send that fails on the way is retryable, and everything typed is kept. */
        setRefusal(treatmentRefusal({}));
        return;
      }
      if (!result.ok) {
        setRefusal(treatmentRefusal({ ...(result.status === undefined ? {} : { status: result.status }), ...(result.reason === undefined ? {} : { reason: result.reason }) }, { riskNumber: detail.riskNumber }));
        // §4.5: the page reads the current values again; the sheet keeps everything typed.
        if (result.reason === 'TREATMENT_CHANGED') router.refresh();
        return;
      }
      successToast(`Residual review of ${detail.riskNumber} recorded.`);
      onClose();
      router.refresh();
    });
  }

  const title = `Record a residual review of ${detail.riskNumber}`;
  return (
    <Sheet onOpenChange={(open) => { if (!open) onClose(); }} open>
      <SheetContent aria-labelledby={ids.title} className="w-full max-w-none gap-0 overflow-y-auto md:w-3/4 md:max-w-xl" side="right">
        <form className="grid gap-4 p-4" noValidate onSubmit={submit}>
          <SheetHeader className="p-0">
            <SheetTitle className="tabular-nums" id={ids.title}>{title}</SheetTitle>
            <SheetDescription className="sr-only">{title}</SheetDescription>
          </SheetHeader>

          <div className="grid min-w-0 gap-2">
            <span className="text-sm font-medium text-foreground" id={ids.rating}>Residual rating</span>
            {picking ? (
              <div className="min-w-0 overflow-x-auto rounded-lg border border-border p-4">
                <MatrixPickerPanel current={stage} key={picked ? 'picked' : `${read.likelihood}|${read.consequence}|${read.rating}`} onApply={apply} onCancel={() => setPicking(false)} riskNumber={detail.riskNumber} scale={scale} stage="residual" />
              </div>
            ) : (
              <Button aria-describedby={ids.rating} aria-expanded={false} className="h-auto min-h-9 justify-start gap-2 whitespace-normal py-2 text-left" onClick={() => setPicking(true)} type="button" variant="outline">
                <span className="sr-only">{`Residual rating for ${detail.riskNumber}:`}</span>{' '}
                {isRating(reading.value) ? <><RiskRatingBadge rating={reading.value} />{' '}</> : null}
                <span className="text-sm text-foreground-secondary">{reading.line}</span>
              </Button>
            )}
            {lines.map((line) => <p className="text-caption text-foreground-secondary" key={line}>{line}</p>)}
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor={ids.effectiveness}>Control effectiveness (optional)</Label>
            <select className={nativeSelectClassName} id={ids.effectiveness} onChange={(event) => setEffectiveness(event.target.value)} value={effectiveness}>
              <option value="">Not specified</option>
              {EFFECTIVENESS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor={ids.rationale}>Rationale</Label>
            <p className="text-caption text-foreground-secondary" id={ids.hint}>{RATIONALE_HINT}</p>
            <Textarea aria-describedby={error ? `${ids.hint} ${ids.error}` : ids.hint} aria-invalid={error ? true : undefined} id={ids.rationale} onChange={(event) => setRationale(event.target.value)} rows={4} value={rationale} />
            {error ? <p className="text-sm text-destructive" id={ids.error}>{error}</p> : null}
          </div>

          {refusal ? (
            <Alert role="alert" variant={refusal.kind === 'conflict' ? 'warning' : 'destructive'}>
              {refusal.title ? <AlertTitle>{refusal.title}</AlertTitle> : null}
              <AlertDescription>{refusal.body}</AlertDescription>
            </Alert>
          ) : null}

          <SheetFooter className="flex-row flex-wrap gap-2 p-0">
            <Button disabled={pending} type="submit">Record review</Button>
            <Button onClick={onClose} type="button" variant="outline">Keep current rating</Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
