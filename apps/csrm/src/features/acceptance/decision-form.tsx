'use client';

import { CircleCheckBigIcon, InfoIcon, MessageSquareWarning, RotateCcwIcon } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useId, useRef, useState, type KeyboardEvent, type Ref } from 'react';

import { SegmentedControl } from '@/components/csrm/segmented-control';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { successToast } from '@/components/ui/success-toast';
import { Textarea } from '@/components/ui/textarea';
import { toastAction } from '@/components/ui/toast-action';
import { OwnerCombobox, type OwnerSearchInput, type OwnerSearchResult } from '@/features/assessments/owner-combobox';
import { ResponseStageDialog } from '@/features/responses/response-dialog';
import { useIsWide } from '@/features/responses/use-response-layout';

import {
  acceptUnavailableLines,
  allowedActOf,
  APPROVAL_COMMENT_MAX_LENGTH,
  approvalLabel,
  authorityLine,
  choiceLabel,
  decideActionLabel,
  DECISION_TEXT_MAX_LENGTH,
  decisionWaitingLine,
  filledFromRoundToast,
  prepareActionLabel,
  standingDecisionLine,
  startFromRoundLabel,
  valuesFromVoidedDecision,
  voidedDecisionLine,
  voidedDecisionOf,
  waitingActOf,
  phoneSummaryLine,
  prefilledDecision,
  rationaleLabel,
  rationaleRequired,
  readyLine,
  recommendationLine,
  resetToast,
  todayUtcDate,
  validatePreparedDecision,
  type DecisionChoice,
  type DecisionField,
  type DecisionFieldErrors,
  type DecisionFormValues,
  type DecisionRisk,
} from './acceptance-domain';
import { requestRecordConfirmation, usePreparedDecisions, type PreparedDecisionsScope } from './use-prepared-decisions';
import type { ContestPreset, RaiseContestContext } from '@/features/contest-points/raise-contest-point';

/*
 * Phase 17.2 (17.2-12; D-23; UI-D5; 17.2-UI-SPEC §3.1): 17.1's decision-view seams open the raise form, on demand, pre-set:
 * `Contest the rating` on the residual rating; the approver's `Contest` on the whole risk and `Ask for another
 * approver` on its executive approver. They render only beside the served raise act (the page passes the context only then).
 */
const RaiseContestPoint = dynamic(() => import('@/features/contest-points/raise-contest-point').then((module) => module.RaiseContestPoint), {
  loading: () => null,
});
/*
 * Phase 17.2 (17.2-13; D-14; X-50; §8; F-B11): decide again shows the server's comparison of the voided decision with
 * the risk now, from the one decision comparison body, loaded on demand with its skeleton.
 */
const LoadedDecisionComparison = dynamic(() => import('./decision-comparison').then((module) => module.LoadedDecisionComparison), {
  loading: () => <div aria-label="Loading what changed" className="grid gap-2" role="status"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-16 w-full" /></div>,
});

/*
 * The decision area (X-44; 17.1-UI-SPEC §7.1; D-26 to D-30, D-34, D-63): the person named on a risk decides inside its
 * card. From 768px an X-5 well headed `Your decision`; below 768px a summary line and an outline full-width action opening
 * a full-screen sheet with `Close` and a pinned `Done` (X-37's phone pattern). It opens with the served authority line,
 * quotes the Security Analyst's recommendation and is pre-filled from it. `Prepare decision` checks the form and collapses
 * it to `Ready to record`; the prepared and unprepared input lives in the round's session store (use-prepared-decisions.ts),
 * and nothing is written until the record bar records. This is the second module named decision-form.tsx (17.1-PLAN-CHECK
 * iteration 2, I5): it is always imported by its full path, `@/features/acceptance/decision-form`, and the participant
 * page and the analyst page load it with next/dynamic (D-65), so it is zod-free. Who may act comes from the served acts
 * only; Strapi decides every act (T-17.1-54). No due marker is drawn on the resolve date (G-16).
 */

export type DecisionAreaProps = PreparedDecisionsScope & {
  risk: DecisionRisk;
  searchOwners: (input: OwnerSearchInput) => Promise<OwnerSearchResult>;
  /** Phase 17.2 (17.2-12): the raise form's context, only while the served raise act allows the viewer to raise. */
  contest?: RaiseContestContext | null;
};

/** The decision area for one risk, or nothing where the viewer may not act on it (§7.4). */
export function DecisionArea(props: DecisionAreaProps) {
  const headingId = useId();
  const wide = useIsWide();
  const act = allowedActOf(props.risk);
  /* §7.1, §7.3: where the viewer's act waits (the owner hasn't decided; the approver decided), one line and no control. */
  const waiting = act ? null : waitingActOf(props.risk);
  if (!act && !waiting) return null;
  return (
    <section
      aria-labelledby={headingId}
      className={wide ? 'grid min-w-0 gap-4 rounded-lg border border-border bg-surface-muted p-4' : 'grid min-w-0 gap-3'}
      id={`risk-${props.risk.documentId}-your-decision`}
    >
      <h5 className="text-heading-sm text-foreground" id={headingId}>Your decision</h5>
      {waiting ? <p className="text-sm text-foreground">{decisionWaitingLine(props.risk, waiting)}</p> : wide ? <DecisionForm {...props} /> : <DecisionSheet {...props} />}
    </section>
  );
}

/** §7.1: below 768px, the summary line and the action that opens the full-screen sheet; closing keeps every value. */
function DecisionSheet(props: DecisionAreaProps) {
  const { assessmentId, ownerKey, risk, roundNumber } = props;
  const store = usePreparedDecisions({ assessmentId, ownerKey, roundNumber });
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const act = allowedActOf(risk);
  if (!act) return null;
  const label = decideActionLabel(risk, act);
  return (
    <>
      <p className="text-sm text-foreground-secondary">{phoneSummaryLine(act, store.entries[risk.documentId]?.prepared ?? false)}</p>
      <Button className="h-auto min-h-11 w-full whitespace-normal" onClick={() => setOpen(true)} ref={opener} type="button" variant="outline">{label}</Button>
      <ResponseStageDialog
        actions={<Button onClick={() => setOpen(false)} type="button" variant="outline">Done</Button>}
        closeName="Close"
        onCloseAutoFocus={(event) => { event.preventDefault(); opener.current?.focus(); }}
        onOpenChange={setOpen}
        open={open}
        size="form"
        title={label}
      >
        <DecisionForm {...props} />
      </ResponseStageDialog>
    </>
  );
}

const choiceOptions = (acceptAvailable: boolean) => [
  ...(acceptAvailable ? [{ value: 'Accept' as const, label: 'Accept' }] : []),
  { value: 'Treat' as const, label: 'Treat' },
];

/** One labelled text field with its hint and its error, the error on blur and on Prepare (§7.1). */
function TextField({ error, fieldId, hint, label, onBlur, onChange, required, value, inputRef }: {
  error?: string;
  fieldId: string;
  hint?: string;
  label: string;
  onBlur: () => void;
  onChange: (value: string) => void;
  required: boolean;
  value: string;
  inputRef?: Ref<HTMLTextAreaElement>;
}) {
  const describedBy = [hint ? `${fieldId}-hint` : null, error ? `${fieldId}-error` : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className="grid min-w-0 gap-1.5">
      <label className="text-sm font-medium text-foreground" htmlFor={fieldId}>
        {label}{required ? <span aria-hidden="true" className="text-destructive"> *</span> : null}
      </label>
      <Textarea
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
        id={fieldId}
        maxLength={DECISION_TEXT_MAX_LENGTH + 1}
        onBlur={onBlur}
        onChange={(event) => onChange(event.target.value)}
        ref={inputRef}
        required={required}
        value={value}
      />
      {hint ? <p className="text-xs text-foreground-secondary" id={`${fieldId}-hint`}>{hint}</p> : null}
      {error ? <p className="text-sm text-destructive" id={`${fieldId}-error`}>{error}</p> : null}
    </div>
  );
}

/** §7.1's fields for the viewer's act, the prepare step and its collapsed summary. */
export function DecisionForm({ assessmentId, contest: contestContext = null, ownerKey, risk, roundNumber, searchOwners }: DecisionAreaProps) {
  const store = usePreparedDecisions({ assessmentId, ownerKey, roundNumber });
  const act = allowedActOf(risk);
  const [errors, setErrors] = useState<DecisionFieldErrors>({});
  const formId = useId();
  const fields = useRef<Partial<Record<DecisionField, HTMLElement | null>>>({});
  const [raising, setRaising] = useState<ContestPreset | null>(null);
  if (!act) return null;
  const entry = store.entries[risk.documentId];
  const prefill = prefilledDecision(risk, act);
  const values = entry?.values ?? prefill;
  const prepared = entry?.prepared ?? false;
  const voided = voidedDecisionLine(risk, act);
  /* §8 (17.2-13): the voided round-n decision the viewer decides again, and the standing one's round. */
  const voidedOf = voidedDecisionOf(risk, act);
  const voidedRound = voidedOf?.decision.roundNumber ?? null;
  const standsFrom = act.standsFromRound ?? null;
  const approving = act.act === 'approve';
  /* §7.3: a recorded decision shows `Revise decision`, which reopens the form pre-filled from it. */
  const revisable = act.revisesDecisionId !== null && !entry;
  const authority = authorityLine(risk, act);
  const recommendation = recommendationLine(risk.recommendation);
  const advice = risk.recommendation?.advice?.trim() || null;
  const contest = contestContext;
  const unavailableLines = acceptUnavailableLines(act, { canContest: contest !== null });
  const unavailable = unavailableLines?.line ?? null;
  const riskWhere = { riskId: risk.documentId };
  /* Accessibility contract 2.4.6: the repeated Prepare action is named `{label} on {risk number}`; its visible words stay (WCAG 2.5.3). */
  const prepareLabel = prepareActionLabel(risk, act);
  const fieldId = (field: string) => `${formId}-${field}`;
  const today = () => todayUtcDate();

  const update = (change: Partial<DecisionFormValues>) => store.setEntry(risk.documentId, { values: { ...values, ...change }, prepared: false });
  const check = (field: DecisionField, next: DecisionFormValues = values) => {
    const found = validatePreparedDecision(next, { risk, act, today: today() });
    setErrors((current) => ({ ...current, [field]: found[field] }));
  };
  const prepare = () => {
    const found = validatePreparedDecision(values, { risk, act, today: today() });
    setErrors(found);
    const first = (['choice', 'rationale', 'treatmentPlan', 'treatmentOwner', 'treatmentResolveDate', 'comment'] as const).find((field) => found[field]);
    if (first) {
      fields.current[first]?.focus();
      return;
    }
    store.setEntry(risk.documentId, { values, prepared: true });
  };
  /* §7.1: `Reset to recommendation` restores the pre-fill, with Undo (X-14). */
  const reset = () => {
    const previous = entry ?? null;
    if (!previous) return;
    store.setEntry(risk.documentId, null);
    setErrors({});
    successToast(resetToast(risk.riskNumber), { action: toastAction('Undo', () => store.setEntry(risk.documentId, previous)) });
  };
  /* §8: `Start from your round {n} decision` fills the form from the voided decision, with Undo (X-14). */
  const startFromRound = () => {
    if (!voidedOf || voidedRound === null) return;
    const previous = entry ?? null;
    store.setEntry(risk.documentId, { values: valuesFromVoidedDecision(voidedOf.decision, act), prepared: false });
    setErrors({});
    successToast(filledFromRoundToast(risk.riskNumber, voidedRound), { action: toastAction('Undo', () => store.setEntry(risk.documentId, previous)) });
  };
  /* §7.2: `Ctrl`/`⌘` `Enter` from any decision field opens the record confirmation. */
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      requestRecordConfirmation();
    }
  };

  /*
   * Accessibility contract 2.4.6 (WCAG 2.5.3): `Revise decision`, `Change` and `Reset to recommendation` repeat once per
   * risk, so each accessible name is its visible label followed by ` on {risk number}`.
   */
  return (
    <div className="grid min-w-0 gap-4" onKeyDown={onKeyDown}>
      {raising && contest ? <RaiseContestPoint {...contest} onClose={() => setRaising(null)} preset={raising} /> : null}
      {authority ? <p className="text-sm text-foreground">{authority}</p> : null}
      {recommendation ? (
        <div className="grid gap-1">
          <p className="text-sm text-foreground">{recommendation}</p>
          {advice ? <blockquote className="whitespace-pre-wrap text-sm text-foreground-secondary [overflow-wrap:anywhere]">{`“${advice}”`}</blockquote> : null}
        </div>
      ) : null}
      {voided ? <p className="flex items-start gap-2 text-sm font-medium text-foreground"><RotateCcwIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />{voided}</p> : null}
      {voided && voidedOf ? (
        /* §8: what changed since the voided decision, above the form (it stacks above it inside the phone sheet). */
        <section className="grid min-w-0 gap-2">
          <h5 className="text-sm font-medium text-foreground">What changed since you decided</h5>
          <LoadedDecisionComparison assessmentId={assessmentId} caption="What changed since you decided" decisionId={voidedOf.voidId} riskId={risk.documentId} />
        </section>
      ) : null}
      {approving ? (
        <div className="grid min-w-0 gap-3">
          <div className="flex items-start gap-2">
            <Checkbox
              checked={values.approve}
              className="mt-0.5"
              id={fieldId('approve')}
              onCheckedChange={(checked) => store.setEntry(risk.documentId, { values: { ...values, approve: checked === true }, prepared: checked === true })}
            />
            <label className="text-sm font-medium text-foreground" htmlFor={fieldId('approve')}>{approvalLabel(risk)}</label>
          </div>
          {contest ? (
            <div className="flex flex-wrap items-center gap-2" data-print="hidden">
              <Button className="max-md:min-h-11" onClick={() => setRaising({ where: riskWhere, what: { kind: 'risk' } })} size="sm" type="button" variant="outline"><MessageSquareWarning aria-hidden="true" />Contest</Button>
              <Button className="max-md:min-h-11" onClick={() => setRaising({ where: riskWhere, what: { kind: 'field', field: 'executiveApprover' }, anotherApprover: true })} size="sm" type="button" variant="ghost">Ask for another approver</Button>
            </div>
          ) : null}
          <div className="grid min-w-0 gap-1.5">
            <label className="text-sm font-medium text-foreground" htmlFor={fieldId('comment')}>Comment (optional)</label>
            <Textarea
              id={fieldId('comment')}
              maxLength={APPROVAL_COMMENT_MAX_LENGTH}
              onChange={(event) => store.setEntry(risk.documentId, { values: { ...values, comment: event.target.value }, prepared: values.approve })}
              value={values.comment}
            />
          </div>
        </div>
      ) : revisable ? (
        <>
        {standsFrom ? <p className="flex items-start gap-2 text-caption text-foreground"><CircleCheckBigIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />{standingDecisionLine(standsFrom)}</p> : null}
        <Button aria-label={`Revise decision on ${risk.riskNumber}`} className="h-auto min-h-8 justify-self-start whitespace-normal max-md:min-h-11" onClick={() => store.setEntry(risk.documentId, { values: prefill, prepared: false })} size="sm" type="button" variant="outline">Revise decision</Button>
        </>
      ) : prepared ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="min-w-0 text-sm font-medium text-foreground [overflow-wrap:anywhere]">{readyLine(values)}</p>
          <Button aria-label={`Change on ${risk.riskNumber}`} className="max-md:min-h-11" onClick={() => store.setEntry(risk.documentId, { values, prepared: false })} size="sm" type="button" variant="ghost">Change</Button>
        </div>
      ) : (
        <>
          {unavailable ? (
            <p className="flex items-start gap-2 text-sm text-foreground" ref={(element) => { fields.current.choice = element; }} tabIndex={-1}>
              <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />{unavailable}
            </p>
          ) : null}
          {unavailableLines?.contest && contest ? (
            <p className="flex flex-wrap items-center gap-x-2 text-sm text-foreground">
              {unavailableLines.contest}
              <Button className="h-auto px-0 max-md:min-h-11" data-print="hidden" onClick={() => setRaising({ where: riskWhere, what: { kind: 'field', field: 'residualRating' } })} size="sm" type="button" variant="link">Contest the rating</Button>
            </p>
          ) : null}
          {unavailable ? null : (
            <SegmentedControl<DecisionChoice>
              label={choiceLabel(act)}
              onValueChange={(choice) => update({ choice })}
              options={choiceOptions(act.acceptAvailable)}
              stackBelowMd
              value={values.choice}
            />
          )}
          {values.choice === 'Treat' ? (
            <>
              <TextField
                error={errors.treatmentPlan}
                fieldId={fieldId('plan')}
                hint="What will be done to reduce this risk."
                inputRef={(element) => { fields.current.treatmentPlan = element; }}
                label="Treatment plan"
                onBlur={() => check('treatmentPlan')}
                onChange={(treatmentPlan) => update({ treatmentPlan })}
                required
                value={values.treatmentPlan}
              />
              <div className="grid min-w-0 gap-1.5" ref={(element) => { fields.current.treatmentOwner = element?.querySelector('input') ?? null; }}>
                <OwnerCombobox
                  clearable
                  errorId={`${fieldId('owner')}-error`}
                  invalid={Boolean(errors.treatmentOwner)}
                  label="Treatment owner"
                  onValueChange={(person) => {
                    const next = { ...values, treatmentOwner: person ? { documentId: person.documentId, displayName: person.displayName } : null };
                    store.setEntry(risk.documentId, { values: next, prepared: false });
                    check('treatmentOwner', next);
                  }}
                  searchOwners={searchOwners}
                  selectedLabel="treatment owner"
                  value={values.treatmentOwner}
                />
                {errors.treatmentOwner ? <p className="text-sm text-destructive" id={`${fieldId('owner')}-error`}>{errors.treatmentOwner}</p> : null}
              </div>
              <div className="grid min-w-0 gap-1.5">
                <label className="text-sm font-medium text-foreground" htmlFor={fieldId('resolve')}>
                  Resolve by<span aria-hidden="true" className="text-destructive"> *</span>
                </label>
                <Input
                  aria-describedby={[`${fieldId('resolve')}-hint`, errors.treatmentResolveDate ? `${fieldId('resolve')}-error` : null].filter(Boolean).join(' ')}
                  aria-invalid={errors.treatmentResolveDate ? true : undefined}
                  className="max-md:min-h-11 md:max-w-56"
                  id={fieldId('resolve')}
                  onBlur={() => check('treatmentResolveDate')}
                  onChange={(event) => update({ treatmentResolveDate: event.target.value })}
                  ref={(element) => { fields.current.treatmentResolveDate = element; }}
                  required
                  type="date"
                  value={values.treatmentResolveDate}
                />
                <p className="text-xs text-foreground-secondary" id={`${fieldId('resolve')}-hint`}>A date after today, within five years.</p>
                {errors.treatmentResolveDate ? <p className="text-sm text-destructive" id={`${fieldId('resolve')}-error`}>{errors.treatmentResolveDate}</p> : null}
              </div>
            </>
          ) : null}
          <TextField
            error={errors.rationale}
            fieldId={fieldId('rationale')}
            hint="Plain text, up to 2,000 characters."
            inputRef={(element) => { fields.current.rationale = element; }}
            label={rationaleLabel(values, risk, act)}
            onBlur={() => check('rationale')}
            onChange={(rationale) => update({ rationale })}
            required={rationaleRequired(values, risk, act)}
            value={values.rationale}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button aria-label={`${prepareLabel} on ${risk.riskNumber}`} className="h-auto min-h-8 whitespace-normal max-md:min-h-11" onClick={prepare} size="sm" type="button" variant="outline">{prepareLabel}</Button>
            {voidedRound !== null ? (
              <Button aria-label={`${startFromRoundLabel(voidedRound)} on ${risk.riskNumber}`} className="h-auto min-h-8 whitespace-normal max-md:min-h-11" onClick={startFromRound} size="sm" type="button" variant="ghost">{startFromRoundLabel(voidedRound)}</Button>
            ) : null}
            <Button aria-label={`Reset to recommendation on ${risk.riskNumber}`} className="h-auto min-h-8 whitespace-normal max-md:min-h-11" onClick={reset} size="sm" type="button" variant="ghost">Reset to recommendation</Button>
          </div>
        </>
      )}
    </div>
  );
}
