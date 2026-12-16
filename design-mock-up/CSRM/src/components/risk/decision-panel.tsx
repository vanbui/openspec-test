'use client';

import * as React from 'react';
import { RadioGroup as RRadio } from 'radix-ui';
import { AlertCircle, Check, CheckCircle2, MessageCircleQuestion, Undo2, Wrench, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { DecisionBadge, DecisionText } from '@/components/risk/risk-bits';
import { contestFields, todayISO, type Ask, type Choice, type Draft, type Errors } from '@/components/risk/decide';
import { personName, residual } from '@/lib/domain';
import { fmtDate } from '@/lib/format';
import type { Assessment, DB, Risk } from '@/lib/types';
import styles from './decision-desk.module.css';

/*
  The decision: the choices as large radio cards, the fields that choice
  needs and nothing else, and one button that says what it will do.
*/

export const choiceLabel: Record<Choice, string> = {
  ACCEPT: 'Accept the risk',
  TREAT: 'Treat it',
  APPROVE: 'Approve',
  SEND_BACK: 'Send back',
  QUESTION: 'Question something first',
};

export function confirmLabel(ask: Ask, choice: Choice | '') {
  if (choice === 'ACCEPT') return 'Accept this risk';
  if (choice === 'TREAT') return 'Commit to treating it';
  if (choice === 'APPROVE') return 'Approve the decision';
  if (choice === 'SEND_BACK') return 'Send it back';
  if (choice === 'QUESTION') return 'Send question';
  return ask === 'decide' ? 'Record decision' : 'Confirm';
}

/** What recording this choice sets in motion, when that is someone else's move */
export function thenText(db: DB, risk: Risk, choice: Choice | '') {
  if ((choice === 'ACCEPT' || choice === 'TREAT') && residual(risk) === 'High' && risk.executiveId) return `${personName(db, risk.executiveId)} approves next.`;
  if (choice === 'SEND_BACK') return `${personName(db, risk.ownerId)} will decide again.`;
  if (choice === 'QUESTION') return 'You can still decide while you wait for the answer.';
  return null;
}

type Option = { value: Choice; icon: LucideIcon; description: string };

const decideOptions: Option[] = [
  { value: 'ACCEPT', icon: CheckCircle2, description: 'Live with it as it is. You review it again in a year.' },
  { value: 'TREAT', icon: Wrench, description: 'Commit to work that brings it down, by a date.' },
];
const approveOptions: Option[] = [
  { value: 'APPROVE', icon: CheckCircle2, description: 'The decision stands.' },
  { value: 'SEND_BACK', icon: Undo2, description: 'The owner decides again.' },
];
const questionOption: Option = { value: 'QUESTION', icon: MessageCircleQuestion, description: 'Ask security about the rating, the wording or the controls.' };

function ChoiceCard({ option, recommended }: { option: Option; recommended?: boolean }) {
  const Icon = option.icon;
  return (
    <RRadio.Item
      value={option.value}
      className="group flex w-full items-start gap-3.5 rounded-2xl border border-line-strong bg-card p-3.5 text-left transition-[border-color,background-color] duration-150 ease-[var(--ease-out)] hover:border-field data-[state=checked]:border-accent data-[state=checked]:bg-accent-soft"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-full border border-line-strong text-ink-2 transition-[border-color,background-color,color] duration-150 ease-[var(--ease-out)] group-data-[state=checked]:border-accent group-data-[state=checked]:bg-accent group-data-[state=checked]:text-accent-ink">
        <Icon className="size-[1.125rem]" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[0.9375rem] font-medium leading-snug text-ink">{choiceLabel[option.value]}</span>
          {recommended ? <span className="inline-flex h-5 items-center whitespace-nowrap rounded-full border border-line-strong px-2 font-mono text-[0.6875rem] uppercase tracking-[0.06em] text-ink-2">Security recommends</span> : null}
        </span>
        <span className="mt-0.5 block text-[0.8125rem] text-muted group-data-[state=checked]:text-ink-2">{option.description}</span>
      </span>
      <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-field bg-card transition-[border-color,background-color] duration-150 group-data-[state=checked]:border-accent group-data-[state=checked]:bg-accent">
        <RRadio.Indicator>
          <Check className="size-3 text-accent-ink" strokeWidth={3} aria-hidden="true" />
        </RRadio.Indicator>
      </span>
    </RRadio.Item>
  );
}

const fieldSize = 'max-sm:h-11';

export function DecisionPanel({
  db,
  risk,
  meId,
  ask,
  draft,
  errors,
  asked,
  onChange,
  onConfirm,
  className,
}: {
  db: DB;
  risk: Risk;
  meId: string;
  ask: Ask;
  draft: Draft;
  errors: Errors;
  /** A question on this risk was sent from the desk */
  asked?: boolean;
  onChange: (patch: Partial<Draft>) => void;
  onConfirm: () => void;
  className?: string;
}) {
  const legendId = React.useId();
  const errorId = React.useId();
  const rating = residual(risk);
  const options = ask === 'decide' ? decideOptions : approveOptions;
  const people = db.people.filter((p) => p.role === 'requestor');
  const then = thenText(db, risk, draft.choice);
  const part = risk.ownerId === meId && ask === 'decide' ? 'As risk owner' : 'As executive approver';
  const readers = rating === 'High' && risk.executiveId ? 'the executive and security' : 'security';

  return (
    <section aria-labelledby={legendId} className={cn('flex min-h-0 flex-col rounded-2xl border border-line bg-card', className)}>
      <div data-scroll className="scroll-quiet flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4 @[60rem]:p-5">
        <div>
          <p className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">{part}</p>
          <h2 id={legendId} className="mt-0.5 font-serif text-xl font-medium tracking-tight text-ink">
            {ask === 'decide' ? 'Your decision' : 'Your call'}
          </h2>
        </div>

        {asked && draft.choice !== 'QUESTION' ? (
          <p role="status" className={cn('flex items-start gap-2 rounded-xl border border-success-line bg-success-bg p-3 text-[0.8125rem] text-success-fg', styles.reveal)}>
            <CheckCircle2 className="mt-px size-4 shrink-0" aria-hidden="true" />
            <span>
              <span className="font-medium">Question sent to security.</span> You can still decide while you wait for the answer.
            </span>
          </p>
        ) : null}

        {ask === 'approve' && risk.decision ? (
          <p className="-mt-2 text-sm text-ink-2">
            <span className="font-medium text-ink">{personName(db, risk.decision.by)}</span> chose to {risk.decision.action === 'ACCEPT' ? 'accept' : 'treat'} this {rating} risk.
          </p>
        ) : null}

        <div>
          <RRadio.Root
            id="dk-choice"
            value={draft.choice}
            onValueChange={(v) => onChange({ choice: v as Choice })}
            aria-labelledby={legendId}
            aria-describedby={errors.choice ? errorId : undefined}
            aria-invalid={errors.choice ? true : undefined}
            className={cn('flex flex-col gap-2.5', errors.choice && 'nudge')}
          >
            {options.map((o) => (
              <ChoiceCard key={o.value} option={o} recommended={ask === 'decide' && risk.treatmentAction === o.value} />
            ))}
            <div role="presentation" className="flex items-center gap-3 py-0.5 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
              <span className="h-px flex-1 bg-line" />
              or
              <span className="h-px flex-1 bg-line" />
            </div>
            <ChoiceCard option={questionOption} />
          </RRadio.Root>
          {errors.choice ? (
            <p id={errorId} className="mt-2 flex items-start gap-1.5 text-xs font-medium text-danger-fg">
              <AlertCircle className="mt-px size-3.5 shrink-0" aria-hidden="true" />
              {errors.choice}
            </p>
          ) : null}
        </div>

        {draft.choice === 'ACCEPT' || draft.choice === 'TREAT' ? (
          <div key="decide" className={cn('flex flex-col gap-5', styles.reveal)}>
            <Field id="dk-rationale" label="Reason" error={errors.rationale || null} hint={`Recorded with your name; ${readers} will read it.`}>
              {(p) => <Textarea {...p} rows={3} value={draft.rationale} onChange={(e) => onChange({ rationale: e.target.value })} />}
            </Field>
            {draft.choice === 'TREAT' ? (
              <div className={cn('flex flex-col gap-5', styles.reveal)}>
                <Field id="dk-plan" label="Treatment plan" error={errors.plan || null}>
                  {(p) => <Textarea {...p} rows={3} value={draft.plan} onChange={(e) => onChange({ plan: e.target.value })} />}
                </Field>
                <div className="grid gap-5 @[68rem]:grid-cols-2">
                  <Field label="Treatment owner">
                    {(p) => (
                      <Select
                        {...p}
                        className={fieldSize}
                        value={draft.owner}
                        onValueChange={(v) => onChange({ owner: v })}
                        options={people.map((x) => ({ value: x.id, label: x.id === meId ? `${x.name} (you)` : x.name }))}
                      />
                    )}
                  </Field>
                  <Field id="dk-date" label="Done by" error={errors.date || null}>
                    {(p) => <Input {...p} className={fieldSize} type="date" min={todayISO} value={draft.date} onChange={(e) => onChange({ date: e.target.value })} />}
                  </Field>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {draft.choice === 'APPROVE' || draft.choice === 'SEND_BACK' ? (
          <div key="approve" className={styles.reveal}>
            <Field id="dk-rationale" label="Comment" optional={draft.choice !== 'SEND_BACK'} error={errors.rationale || null}>
              {(p) => <Textarea {...p} rows={3} value={draft.rationale} onChange={(e) => onChange({ rationale: e.target.value })} />}
            </Field>
          </div>
        ) : null}

        {draft.choice === 'QUESTION' ? (
          <div key="question" className={cn('flex flex-col gap-5', styles.reveal)}>
            <Field id="dk-field" label="What are you questioning?" error={errors.field || null}>
              {(p) => <Select {...p} className={fieldSize} value={draft.field} onValueChange={(v) => onChange({ field: v })} options={contestFields.map((f) => ({ value: f, label: f }))} />}
            </Field>
            <Field id="dk-reason" label="Why" error={errors.reason || null} hint="Security replies on this risk.">
              {(p) => <Textarea {...p} rows={4} value={draft.reason} onChange={(e) => onChange({ reason: e.target.value })} />}
            </Field>
          </div>
        ) : null}
      </div>

      {/* On narrow layouts the sticky bar at the bottom of the screen confirms instead */}
      <div className="hidden flex-col gap-2 border-t border-line p-4 @[47rem]:flex @[60rem]:px-5">
        <Button variant="primary" size="lg" className="w-full" onClick={onConfirm}>
          {confirmLabel(ask, draft.choice)}
        </Button>
        {then ? <p className="text-center text-xs text-muted">{then}</p> : null}
      </div>
    </section>
  );
}

/* A risk in the queue that no longer waits on this person: what was recorded */
export function DecidedPanel({ db, risk, a, did, className }: { db: DB; risk: Risk; a: Assessment; did?: Choice; className?: string }) {
  const id = React.useId();
  return (
    <section aria-labelledby={id} className={cn('rounded-2xl border border-line bg-card p-4 @[60rem]:p-5', className)}>
      <p className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Recorded</p>
      <h2 id={id} className="mt-0.5 font-serif text-xl font-medium tracking-tight text-ink">
        {did === 'SEND_BACK' ? 'You sent this back' : did === 'APPROVE' ? 'You approved this' : did === 'ACCEPT' ? 'You accepted this risk' : did === 'TREAT' ? 'You chose to treat it' : 'Nothing waits on you here'}
      </h2>
      <div className="mt-3">
        <DecisionBadge risk={risk} assessment={a} />
      </div>
      <div className="mt-4 border-t border-line pt-4">
        {risk.decision ? (
          <DecisionText db={db} risk={risk} />
        ) : risk.executiveDecision && !risk.executiveDecision.approved ? (
          <div className="text-sm">
            <p className="text-ink">{personName(db, risk.ownerId)} decides again.</p>
            {risk.executiveDecision.rationale ? <p className="mt-1 text-ink-2">“{risk.executiveDecision.rationale}”</p> : null}
          </div>
        ) : (
          <p className="text-sm text-muted">No decision yet.</p>
        )}
        {risk.decision?.action === 'TREAT' ? (
          <div className="mt-4 text-sm">
            <p className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Treatment</p>
            <p className="mt-1 text-ink-2">{risk.treatmentPlan || '—'}</p>
            <p className="mt-1 text-xs text-muted">
              {personName(db, risk.treatmentOwnerId)} · by {fmtDate(risk.treatmentResolveDate)}
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
