'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Field, Select, Textarea } from '@/components/ui/field';
import { Dialog } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { approveDecision, raiseContest, recordDecision } from '@/lib/actions';
import { decisionState, residual } from '@/lib/domain';
import { TODAY } from '@/lib/format';
import { mutate } from '@/lib/store';
import type { Assessment, Risk } from '@/lib/types';

/*
  The rules for deciding a risk, in one place. The Decision desk and the
  Question dialog both check and record through these, so a decision means
  the same thing wherever it is made.
*/

/** What a risk asks of this person: a decision of their own, or approval of the owner's */
export type Ask = 'decide' | 'approve';

/** Owner decides; an executive decides a Critical risk and approves a High one */
export function askOf(risk: Risk, a: Assessment | undefined, meId: string): Ask | null {
  if (risk.withdrawn) return null;
  const s = decisionState(risk, a);
  if (s === 'awaiting-owner' && risk.ownerId === meId) return 'decide';
  if (s === 'awaiting-executive' && risk.executiveId === meId) return residual(risk) === 'Critical' ? 'decide' : 'approve';
  return null;
}

export type Choice = 'ACCEPT' | 'TREAT' | 'APPROVE' | 'SEND_BACK' | 'QUESTION';

export type Draft = {
  choice: Choice | '';
  /** Reason for accept or treat; comment for approve or send back */
  rationale: string;
  plan: string;
  owner: string;
  /** yyyy-mm-dd */
  date: string;
  /** Contest: what is questioned, and why */
  field: string;
  reason: string;
};

export type ErrorKey = 'choice' | 'rationale' | 'plan' | 'date' | 'field' | 'reason';
export type Errors = Partial<Record<ErrorKey, string>>;

export const todayISO = TODAY.toISOString().slice(0, 10);

export const contestFields = ['Rating', 'Risk statement', 'Risk owner', 'Controls', 'Recommendation'];

/** A blank draft: security's proposed plan and treatment owner are offered, the date is the decider's to set */
export function newDraft(risk: Risk, meId: string): Draft {
  return { choice: '', rationale: '', plan: risk.treatmentPlan ?? '', owner: risk.treatmentOwnerId ?? meId, date: '', field: '', reason: '' };
}

export function checkContest(d: Pick<Draft, 'field' | 'reason'>): Errors {
  const e: Errors = {};
  if (!d.field) e.field = 'Choose what you are questioning.';
  if (d.reason.trim().length < 10) e.reason = 'Explain in at least 10 characters.';
  return e;
}

/** What still stops this draft being recorded, keyed by field, in the order the fields appear */
export function check(ask: Ask, d: Draft): Errors {
  if (d.choice === 'QUESTION') return checkContest(d);
  const e: Errors = {};
  if (ask === 'decide') {
    if (d.choice !== 'ACCEPT' && d.choice !== 'TREAT') return { choice: 'Choose accept or treat.' };
    if (d.rationale.trim().length < 10) e.rationale = 'Give a reason in at least 10 characters.';
    if (d.choice === 'TREAT') {
      if (!d.plan.trim()) e.plan = 'Say what will be done.';
      if (!d.date) e.date = 'Choose a date.';
      else if (d.date < todayISO) e.date = 'Choose a date that has not passed.';
    }
    return e;
  }
  if (d.choice !== 'APPROVE' && d.choice !== 'SEND_BACK') return { choice: 'Choose approve or send back.' };
  if (d.choice === 'SEND_BACK' && d.rationale.trim().length < 10) e.rationale = 'Say why, in at least 10 characters.';
  return e;
}

/** Record a checked draft. Call `check` first. */
export function commit(risk: Risk, meId: string, d: Draft) {
  if (d.choice === 'ACCEPT' || d.choice === 'TREAT') {
    const action = d.choice;
    mutate((db) =>
      recordDecision(
        db,
        risk.id,
        meId,
        action,
        d.rationale.trim(),
        action === 'TREAT' ? { treatmentPlan: d.plan.trim(), treatmentOwnerId: d.owner, treatmentResolveDate: new Date(d.date).toISOString() } : undefined,
      ),
    );
  } else if (d.choice === 'APPROVE' || d.choice === 'SEND_BACK') {
    const approved = d.choice === 'APPROVE';
    mutate((db) => approveDecision(db, risk.id, meId, approved, d.rationale.trim()));
  } else if (d.choice === 'QUESTION') {
    mutate((db) => raiseContest(db, risk.id, meId, d.field, d.reason.trim()));
  }
}

/* A participant with nothing to decide questions part of a risk; security answers */
export function ContestDialog({ open, onOpenChange, risk, meId }: { open: boolean; onOpenChange: (v: boolean) => void; risk: Risk; meId: string }) {
  const toast = useToast();
  const [field, setField] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [errors, setErrors] = React.useState<Errors>({});
  React.useEffect(() => {
    if (open) {
      setField('');
      setReason('');
      setErrors({});
    }
  }, [open]);
  const confirm = () => {
    const e = checkContest({ field, reason });
    setErrors(e);
    const first = Object.keys(e)[0];
    if (first) return document.getElementById(`ct-${first}`)?.focus();
    commit(risk, meId, { ...newDraft(risk, meId), choice: 'QUESTION', field, reason });
    onOpenChange(false);
    toast({ tone: 'success', title: 'Question sent to security', body: 'They reply on this risk.' });
  };
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Question ${risk.number}`}
      description="Tell security what you think is wrong. They reply here."
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" onClick={confirm}>
            Send question
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Field id="ct-field" label="What are you questioning?" error={errors.field || null}>
          {(p) => <Select {...p} value={field} onValueChange={(v) => (setField(v), setErrors((x) => ({ ...x, field: undefined })))} options={contestFields.map((f) => ({ value: f, label: f }))} />}
        </Field>
        <Field id="ct-reason" label="Why" error={errors.reason || null}>
          {(p) => <Textarea {...p} rows={4} value={reason} onChange={(e) => (setReason(e.target.value), setErrors((x) => ({ ...x, reason: undefined })))} />}
        </Field>
      </div>
    </Dialog>
  );
}
