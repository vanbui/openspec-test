'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';

import { nativeSelectClassName } from '@/components/csrm/native-select';
import { RiskRatingBadge } from '@/components/csrm/risk-rating-badge';
import { ThreadComposer } from '@/components/csrm/thread';
import { useIsPhone } from '@/components/csrm/use-is-phone';
import { useUnloadWarning } from '@/components/csrm/use-unload-warning';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem, selectAdjacentRadio } from '@/components/ui/radio-group';
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { successToast } from '@/components/ui/success-toast';
import { toastAction } from '@/components/ui/toast-action';
import { contestRefusal } from '@/lib/api/refusal-copy';
import { cn } from '@/lib/utils';
import { assessmentRatings } from '@/features/assessments/assessment-domain';
import type { AssessmentRating } from '@/features/assessments/assessment-schema';

import { raiseContestPointAction, withdrawContestPointAction } from './contest-actions';
import {
  ANOTHER_APPROVER_HINT, ASSESSMENT_DETAILS, CONTEST_REASON_HINT, RESTORED_FROM_SESSION, contestDraftKey, contestReasonError, contestTargetCounts,
  contestTargetKeyOf, contestTargetLabel, earlierPointsLine, panelFilterHref, raiseUndoneToast, raisedToast, readSessionDraft, targetInput, targetOf,
  whatOf, whatValue, writeSessionDraft, type ContestCountFacts, type ContestPreset, type ContestTargetRef,
} from './contest-domain';
import type { ContestPointDetail } from './contest-schema';

export type { ContestPreset } from './contest-domain';

/*
 * Phase 17.2 (17.2-12; D-04, D-06, D-24, D-25; X-49; 17.2-UI-SPEC §3.2; orchestrator amendment 1): the raise form, a side
 * sheet from 768px and a full-screen sheet below, loaded on demand by each place that opens it. `Where` and `What are you
 * contesting?` offer only the served vocabulary's targets (`executiveApprover` only on a risk that has one), pre-set from
 * the opener. Raising applies at once: the sheet closes, the opener's page shows the point pending, and the Undo toast
 * withdraws it with viaUndo (D-06's fixed note). A refusal rolls back and reopens the form with the text and W1's copy.
 * The reason and the chosen target are kept per person, assessment and opener in the session store (13 §9.3). Strapi
 * decides who may raise what; nothing here is authorisation (T-17.2-36).
 */

/** ContestTargetVocabulary as served: field keys, the served labels and what each covers. */
export type ContestVocabulary = {
  readonly assessmentFields: readonly { key: string; label: string; covers: readonly string[] }[];
  readonly riskFields: readonly { key: string; label: string; covers: readonly string[] }[];
  readonly controlImplementationCovers: readonly string[];
};

export type RaiseControl = { readonly documentId: string; readonly name: string; readonly values: Readonly<Record<string, unknown>> };
export type RaiseRisk = {
  readonly documentId: string;
  readonly riskNumber: string;
  readonly riskStatement: string | null;
  readonly hasExecutiveApprover: boolean;
  readonly values: Readonly<Record<string, unknown>>;
  readonly controls: readonly RaiseControl[];
};

/** What the page tells the form when a raise is in flight, lands, rolls back, or is undone. */
export type RaiseEvent =
  | { kind: 'pending'; id: string; targetKey: string; targetLabel: string; reason: string }
  | { kind: 'raised'; id: string; point: ContestPointDetail }
  | { kind: 'rolled-back'; id: string }
  | { kind: 'withdrawn'; pointNumber: number };

export type RaiseContestContext = {
  assessmentId: string;
  assessmentNumber: string;
  /** The open acceptance round the page shows, which the raise carries. */
  roundNumber: number;
  vocabulary: ContestVocabulary;
  facts: ContestCountFacts | null;
  assessmentValues: Readonly<Record<string, unknown>>;
  risks: readonly RaiseRisk[];
  /** The signed-in person's opaque draft key (draft-owner-key.ts); without it the draft stays on the page only. */
  draftOwnerKey: string | null;
  /** The page whose panel `Show them` opens, filtered to the target. */
  panelPath: string;
  onApplied?: (event: RaiseEvent) => void;
};

export type RaiseContestPointProps = RaiseContestContext & {
  preset: ContestPreset;
  /** §3.1: an answered point's follow-up, with its answer quoted. */
  followsUp?: { pointNumber: number; answer: string | null } | null;
  onClose: () => void;
  /** Where focus returns when the form closes; without it, the control that had focus as it opened (WC-05). */
  opener?: HTMLElement | null;
};

type What = ContestPreset['what'];
type Draft = { reason: string; where: ContestPreset['where']; what: What };

const ratings: ReadonlySet<string> = new Set(assessmentRatings);
let raiseCount = 0;

/* The kept draft (13 §9.3) in the shared session store, as JSON: the reason and the chosen target. */
function readDraft(key: string | null): Draft | null {
  try {
    const raw = readSessionDraft(key);
    const parsed = raw ? JSON.parse(raw) as Partial<Draft> : null;
    return parsed && typeof parsed.reason === 'string' && parsed.reason ? { reason: parsed.reason, where: parsed.where ?? 'assessment', what: parsed.what ?? null } : null;
  } catch {
    return null;
  }
}
function writeDraft(key: string | null, draft: Draft | null): void {
  writeSessionDraft(key, draft && draft.reason ? JSON.stringify(draft) : '');
}

/* A value as the page renders it: a rating stays its badge, a person or record its name, text as typed. */
function shownValue(value: unknown): ReactNode {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'string') return ratings.has(value) ? <RiskRatingBadge rating={value as AssessmentRating} /> : value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (typeof value === 'object') {
    const named = value as { displayName?: unknown; name?: unknown };
    if (typeof named.displayName === 'string') return named.displayName;
    if (typeof named.name === 'string') return named.name;
  }
  return null;
}

export function RaiseContestPoint(props: RaiseContestPointProps) {
  const { assessmentId, assessmentNumber, draftOwnerKey, facts, followsUp = null, onApplied, onClose, preset, risks, roundNumber, vocabulary } = props;
  const formId = useId();
  /* WC-10 (§5): below 768px the full-screen sheet has a title row with Close at the touch-target height. */
  const isPhone = useIsPhone();
  /* Focus returns to the control that opened the form (§3.2). */
  const [opener] = useState<HTMLElement | null>(() => props.opener ?? (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement ? document.activeElement : null));
  const presetTarget = targetOf(preset.where, preset.what);
  const draftKey = draftOwnerKey
    ? contestDraftKey({ personId: draftOwnerKey, assessmentId, scope: { kind: 'raise', targetKey: presetTarget ? contestTargetKeyOf(presetTarget) : preset.where === 'assessment' ? 'assessment' : `risk:${preset.where.riskId}` } })
    : null;
  /* Assessment details is offered only with served assessment fields (both details serve them; 17.2-PLAN-CHECK ruling 31). */
  const assessmentOffered = vocabulary.assessmentFields.length > 0;
  const firstRisk = risks[0]?.documentId ?? null;
  const [where, setWhere] = useState<ContestPreset['where']>(preset.where === 'assessment' && !assessmentOffered && firstRisk ? { riskId: firstRisk } : preset.where);
  const [what, setWhat] = useState<What>(preset.what);
  const [reason, setReason] = useState('');
  const [restored, setRestored] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(true);
  const [fullAnswer, setFullAnswer] = useState(false);
  const whatGroup = useRef<HTMLFieldSetElement>(null);

  useEffect(() => {
    const kept = readDraft(draftKey);
    if (!kept) return;
    setReason(kept.reason);
    setWhere(kept.where);
    setWhat(kept.what);
    setRestored(true);
  }, [draftKey]);
  useUnloadWarning(reason.trim().length > 0);

  const risk = where === 'assessment' ? null : risks.find((candidate) => candidate.documentId === where.riskId) ?? null;
  const target = targetOf(where, what);
  const targetKey = target ? contestTargetKeyOf(target) : null;

  function keep(next: Partial<Draft>) {
    writeDraft(draftKey, { reason, where, what, ...next });
  }
  function returnFocus() {
    window.setTimeout(() => opener?.focus(), 0);
  }
  /* Orchestrator amendment 1: `Close and keep draft` and Escape keep the reason and the target. */
  function close() {
    keep({});
    onClose();
    returnFocus();
  }

  function labelOf(ref: ContestTargetRef): string {
    if (ref.kind === 'assessment-field') return contestTargetLabel(ref, { fieldLabel: vocabulary.assessmentFields.find((field) => field.key === ref.field)?.label ?? null });
    const owner = risks.find((candidate) => candidate.documentId === ref.riskId);
    if (ref.kind === 'risk-field') return contestTargetLabel(ref, { riskNumber: owner?.riskNumber, fieldLabel: vocabulary.riskFields.find((field) => field.key === ref.field)?.label ?? null });
    if (ref.kind === 'control-implementation') return contestTargetLabel(ref, { riskNumber: owner?.riskNumber, controlName: owner?.controls.find((control) => control.documentId === ref.controlImplementationId)?.name ?? null });
    return contestTargetLabel(ref, { riskNumber: owner?.riskNumber });
  }

  async function raise(text: string) {
    const invalid = contestReasonError(text);
    if (invalid) {
      setError(invalid);
      return;
    }
    if (!target) {
      whatGroup.current?.querySelector<HTMLElement>('[role="radio"]')?.focus();
      return;
    }
    setError(null);
    const id = `raise-${++raiseCount}`;
    const label = labelOf(target);
    onApplied?.({ kind: 'pending', id, targetKey: contestTargetKeyOf(target), targetLabel: label, reason: text.trim() });
    setOpen(false);
    let result: Awaited<ReturnType<typeof raiseContestPointAction>>;
    try {
      result = await raiseContestPointAction({ assessmentId, roundNumber, target: targetInput(target), reason: text, followsUpPointNumber: followsUp?.pointNumber ?? null, targetLabel: label });
    } catch {
      const { kind, message } = contestRefusal(undefined, undefined, { act: 'raise', roundNumber });
      result = { ok: false, refusal: { kind, message } };
    }
    if (!result.ok) {
      onApplied?.({ kind: 'rolled-back', id });
      setError(result.refusal.message);
      setOpen(true);
      return;
    }
    const point = result.data;
    onApplied?.({ kind: 'raised', id, point });
    writeDraft(draftKey, null);
    const shown = point.target.label ?? label;
    successToast(raisedToast(point.number, shown), {
      action: toastAction('Undo', () => {
        void withdrawContestPointAction({ assessmentId, pointNumber: point.number, expectedSequence: 0, viaUndo: true }).then(
          (undone) => {
            if (undone.ok) {
              onApplied?.({ kind: 'withdrawn', pointNumber: point.number });
              successToast(raiseUndoneToast(point.number));
            } else {
              toast.error(undone.refusal.message);
            }
          },
          () => toast.error(contestRefusal(undefined, undefined, { act: 'withdraw', pointNumber: point.number }).message),
        );
      }),
    });
    onClose();
    returnFocus();
  }

  const whereLabel = where === 'assessment' ? ASSESSMENT_DETAILS : risk?.riskNumber ?? '';
  const counts = targetKey ? contestTargetCounts(facts, targetKey) : null;
  const earlier = earlierPointsLine(whereLabel, counts ? counts.open + counts.answered + counts.closed : 0);
  const riskFields = risk ? vocabulary.riskFields.filter((field) => field.key !== 'executiveApprover' || risk.hasExecutiveApprover) : [];
  const options: { value: string; label: string }[] = where === 'assessment'
    ? vocabulary.assessmentFields.map((field) => ({ value: `field:${field.key}`, label: field.label }))
    : [
      { value: 'risk', label: 'The whole risk' },
      ...riskFields.map((field) => ({ value: `field:${field.key}`, label: field.label })),
      ...(risk?.controls ?? []).map((control) => ({ value: `control:${control.documentId}`, label: `Control: ${control.name}` })),
    ];

  /* What it shows now (§3.2): the target's current values by the vocabulary's `covers`, read-only. */
  let current: ReactNode[] = [];
  if (target?.kind === 'assessment-field') {
    current = (vocabulary.assessmentFields.find((field) => field.key === target.field)?.covers ?? []).map((key) => shownValue(props.assessmentValues[key]));
  } else if (target?.kind === 'risk' && risk) {
    current = [risk.riskStatement];
  } else if (target?.kind === 'risk-field' && risk) {
    current = (vocabulary.riskFields.find((field) => field.key === target.field)?.covers ?? []).map((key) => shownValue(risk.values[key]));
  } else if (target?.kind === 'control-implementation' && risk) {
    const control = risk.controls.find((candidate) => candidate.documentId === target.controlImplementationId);
    current = control ? [control.name, ...vocabulary.controlImplementationCovers.filter((key) => key !== 'control').map((key) => shownValue(control.values[key]))] : [];
  }
  current = current.filter((value) => value !== null && value !== undefined && value !== '');

  return (
    <Sheet onOpenChange={(next) => { if (!next) close(); }} open={open}>
      <SheetContent
        className="w-full gap-0 overflow-y-auto max-md:inset-0 max-md:h-dvh max-md:max-w-none md:max-w-xl"
        data-raise-contest-point=""
        onCloseAutoFocus={(event) => event.preventDefault()}
        showCloseButton={!isPhone}
        side="right"
      >
        <div className={isPhone ? 'grid gap-1 border-b border-border p-4' : 'grid gap-1 border-b border-border p-4 pe-12'}>
          <div className="flex items-center justify-between gap-3">
            <SheetTitle className="text-heading-sm text-foreground">Raise a contest point</SheetTitle>
            {isPhone ? <SheetClose asChild><Button className="min-h-11 shrink-0" type="button" variant="outline">Close</Button></SheetClose> : null}
          </div>
          <SheetDescription className="text-sm text-foreground-secondary">{`on ${assessmentNumber}`}</SheetDescription>
        </div>
        <div className="grid gap-4 p-4">
          <div className="grid gap-1.5">
            <Label className="text-sm font-medium text-foreground" htmlFor={`${formId}-where`}>Where</Label>
            <select
              className={cn(nativeSelectClassName, 'h-11 w-full truncate md:h-9')}
              id={`${formId}-where`}
              onChange={(event) => {
                const value = event.target.value;
                const nextWhere: ContestPreset['where'] = value === 'assessment' ? 'assessment' : { riskId: value };
                const nextWhat: What = value === 'assessment' ? null : { kind: 'risk' };
                setWhere(nextWhere);
                setWhat(nextWhat);
                keep({ where: nextWhere, what: nextWhat });
              }}
              value={where === 'assessment' ? 'assessment' : where.riskId}
            >
              {assessmentOffered ? <option value="assessment">{ASSESSMENT_DETAILS}</option> : null}
              {risks.map((candidate) => <option key={candidate.documentId} value={candidate.documentId}>{candidate.riskStatement ? `${candidate.riskNumber} · ${candidate.riskStatement}` : candidate.riskNumber}</option>)}
            </select>
          </div>
          <fieldset className="grid min-w-0 gap-2" ref={whatGroup}>
            <legend className="mb-2 text-sm font-medium text-foreground">What are you contesting?</legend>
            <RadioGroup
              aria-label="What are you contesting?"
              onValueChange={(value) => {
                const next = whatOf(value);
                setWhat(next);
                keep({ what: next });
              }}
              value={whatValue(what)}
            >
              {options.map((option) => (
                <div className="flex min-h-11 items-center gap-2 md:min-h-8" key={option.value}>
                  <RadioGroupItem id={`${formId}-${option.value}`} onKeyDown={selectAdjacentRadio} value={option.value} />
                  <Label className="min-w-0 text-sm text-foreground [overflow-wrap:anywhere]" htmlFor={`${formId}-${option.value}`}>{option.label}</Label>
                </div>
              ))}
            </RadioGroup>
          </fieldset>
          {target ? (
            <section aria-label="What you’re contesting" className="grid gap-1 rounded-lg border border-border bg-surface-muted p-3">
              <p className="micro-label text-foreground-secondary">What you’re contesting</p>
              {current.length > 0
                ? current.map((value, index) => <div className="whitespace-pre-wrap text-sm text-foreground [overflow-wrap:anywhere]" key={index}>{value}</div>)
                : <p className="text-sm text-foreground">Not recorded</p>}
            </section>
          ) : null}
          {earlier && targetKey ? (
            <p className="text-sm text-foreground tabular-nums">
              {earlier.line}{' '}
              <a className="record-link" href={panelFilterHref(props.panelPath, { points: 'all', target: targetKey })} onClick={() => { keep({}); onClose(); }}>{earlier.link}</a>
            </p>
          ) : null}
          {followsUp ? (
            <section className="grid gap-1">
              <p className="text-sm font-medium text-foreground tabular-nums">{`Follows up Point ${followsUp.pointNumber}`}</p>
              {followsUp.answer ? (
                <>
                  <blockquote className={cn('whitespace-pre-wrap text-sm text-foreground-secondary [overflow-wrap:anywhere]', !fullAnswer && 'line-clamp-2')}>{`“${followsUp.answer}”`}</blockquote>
                  {fullAnswer ? null : <Button className="w-fit px-0 max-md:min-h-11" onClick={() => setFullAnswer(true)} size="sm" type="button" variant="link">Show full answer</Button>}
                </>
              ) : null}
            </section>
          ) : null}
          <ThreadComposer
            actionLabel="Raise contest point"
            afterHint={restored ? <p className="text-xs text-foreground-secondary">{RESTORED_FROM_SESSION}</p> : null}
            error={error}
            hint={preset.anotherApprover ? `${CONTEST_REASON_HINT} ${ANOTHER_APPROVER_HINT}` : CONTEST_REASON_HINT}
            id={`${formId}-reason`}
            label="Reason"
            onChange={(value) => {
              setReason(value);
              if (!value) setRestored(false);
              keep({ reason: value });
            }}
            onSubmit={(value) => void raise(value)}
            secondaryAction={<Button className="max-md:min-h-11 max-md:w-full" onClick={close} type="button" variant="outline">Close and keep draft</Button>}
            value={reason}
            wrapperProps={{ onBlur: (event) => { if ((event.target as HTMLElement).tagName === 'TEXTAREA' && reason) setError(contestReasonError(reason)); } }}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}
