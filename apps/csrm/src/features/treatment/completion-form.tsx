'use client';

import { useId, useRef, useState, useTransition, type FormEvent, type KeyboardEvent } from 'react';

import { useLeaveGuard } from '@/components/csrm/navigation-guard';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { successToast } from '@/components/ui/success-toast';
import { Textarea } from '@/components/ui/textarea';
import { toastAction } from '@/components/ui/toast-action';
import { TREATMENT_EVIDENCE_REQUIRED_FIELD, TREATMENT_REASON_REQUIRED_FIELD, TREATMENT_REASON_TOO_LONG_FIELD, treatmentRefusal, type TreatmentRefusal } from '@/lib/api/treatment-refusal-copy';

import { CompletionEvidenceFiles, type EvidenceChip } from './evidence-file-chips';
import { sendEvidenceFiles } from './evidence-uploads';
import type { NotAddedFile } from './not-added-files';
import { completeTreatmentAction, reopenTreatmentAction, type TreatmentActionResult } from './treatment-actions';
import type { TrackingFacts } from './treatment-domain';

/*
 * Phase 20 (20-16; D-10; 20-UI-SPEC §4.2, §4.3): marking a treatment complete on evidence, and reopening it, as in-place
 * forms (X-5), loaded on demand by the tracking panel. The form is its own confirmation; the completer may undo within
 * the toast's life (the server's 120 seconds), and later anyone allowed reopens it with a reason. Typed input is kept on
 * every refusal, and leaving with typed text asks first (Phase 10's guard).
 */
const STATEMENT_LIMIT = 2000;
const REASON_LIMIT = 500;

function submitOnModEnter(event: KeyboardEvent<HTMLTextAreaElement>) {
  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }
}

function refusalOf(result: Extract<TreatmentActionResult, { ok: false }>, riskNumber: string): TreatmentRefusal {
  return treatmentRefusal({ ...(result.status === undefined ? {} : { status: result.status }), ...(result.reason === undefined ? {} : { reason: result.reason }) }, { riskNumber });
}

function RefusalAlert({ refusal }: { refusal: TreatmentRefusal | null }) {
  if (!refusal || refusal.kind === 'field') return null;
  return (
    <Alert role="alert" variant={refusal.kind === 'conflict' ? 'warning' : 'destructive'}>
      {refusal.title ? <AlertTitle>{refusal.title}</AlertTitle> : null}
      <AlertDescription>{refusal.body}</AlertDescription>
    </Alert>
  );
}

export function CompletionForm({ base, evidenceRoom, onCancel, onCompleted, onFilesNotAdded, onStale, onUndoRefused, onUndone, riskId, riskNumber }: {
  base: TrackingFacts;
  /**
   * WT-11 (§4.2): where the viewer may add evidence, how many more files the risk may hold; the form then offers
   * `Evidence files (optional)`, sent once Strapi has recorded the completion. Absent, it offers none.
   */
  evidenceRoom?: number;
  /** WT-11: the chosen files that weren't added after the completion, by name and why, for the panel to show. */
  onFilesNotAdded?: (files: readonly NotAddedFile[]) => void;
  riskId: string;
  riskNumber: string;
  onCancel: () => void;
  onCompleted: (tracking: TrackingFacts) => void;
  onUndone: (tracking: TrackingFacts) => void;
  /** §4.5 (WT-06): the current facts a stale base answered with, for the panel's read-only facts. */
  onStale?: (tracking: TrackingFacts) => void;
  /** WT-07: an Undo the server refused, or that failed on the way, in family Y's words for the panel to show. */
  onUndoRefused?: (refusal: TreatmentRefusal) => void;
}) {
  const [statement, setStatement] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<TreatmentRefusal | null>(null);
  const [current, setCurrent] = useState<TrackingFacts>(base);
  const [chips, setChips] = useState<readonly EvidenceChip[]>([]);
  const [pending, startTransition] = useTransition();
  const ids = { field: useId(), hint: useId(), error: useId(), title: useId() };
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  useLeaveGuard((statement.trim().length > 0 || chips.length > 0) && !pending);

  /* X-20: each chosen file waits, then is added one at a time, its chip showing where it is. */
  async function sendFiles(): Promise<readonly NotAddedFile[]> {
    const sending = evidenceRoom === undefined ? [] : chips.filter((chip) => chip.stage === 'chosen');
    if (sending.length === 0) return [];
    const stage = (key: string, next: Pick<EvidenceChip, 'stage' | 'message'>) => setChips((rows) => rows.map((row) => (row.key === key ? { ...row, ...next } : row)));
    for (const chip of sending) stage(chip.key, { stage: 'waiting' });
    const notAdded: NotAddedFile[] = [];
    for (const chip of sending) {
      stage(chip.key, { stage: 'adding' });
      const [refused] = await sendEvidenceFiles(riskId, [chip.file]);
      if (refused) notAdded.push(refused);
      stage(chip.key, refused ? { stage: 'refused', message: refused.message } : { stage: 'added' });
    }
    return notAdded;
  }

  function check(value: string): string | null {
    const trimmed = value.trim();
    if (trimmed.length === 0) return TREATMENT_EVIDENCE_REQUIRED_FIELD;
    if (trimmed.length > STATEMENT_LIMIT) return 'Keep this to 2,000 characters or fewer.';
    return null;
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const error = check(statement);
    setFieldError(error);
    if (error) {
      fieldRef.current?.focus();
      return;
    }
    setRefusal(null);
    startTransition(async () => {
      let result: TreatmentActionResult;
      try {
        result = await completeTreatmentAction({ riskId, evidenceStatement: statement, base: { progress: current.progress } });
      } catch {
        /* WT-07 (§15 Y1): a send that fails on the way is retryable, and the statement is kept. */
        setRefusal(treatmentRefusal({}, { riskNumber }));
        return;
      }
      if (!result.ok) {
        if (result.reason === 'TREATMENT_CHANGED' && result.current) {
          setCurrent(result.current);
          onStale?.(result.current);
        }
        const next = refusalOf(result, riskNumber);
        if (next.kind === 'field') {
          setFieldError(next.body);
          fieldRef.current?.focus();
        }
        setRefusal(next);
        return;
      }
      const completed = result.data;
      /* §4.2 (WT-11): the files go once the completion is recorded; a completion that is refused sends none. */
      const notAdded = await sendFiles();
      onCompleted(completed);
      if (notAdded.length > 0) onFilesNotAdded?.(notAdded);
      const completedAt = completed.completion?.at;
      successToast(`${riskNumber} marked complete.`, completedAt ? {
        action: toastAction('Undo', () => {
          void reopenTreatmentAction({ riskId, undo: true, base: { completedAt } }).then((undone) => {
            if (undone.ok) onUndone(undone.data);
            else onUndoRefused?.(refusalOf(undone, riskNumber));
          }, () => onUndoRefused?.(treatmentRefusal({}, { riskNumber })));
        }),
      } : {});
    });
  }

  return (
    <form aria-labelledby={ids.title} className="grid gap-4 rounded-lg border border-border bg-surface p-4" noValidate onSubmit={submit}>
      <h3 className="text-heading-sm font-display tabular-nums" id={ids.title}>Mark {riskNumber} complete</h3>
      <div className="grid gap-1.5">
        <Label htmlFor={ids.field}>Evidence statement</Label>
        <p className="text-caption text-foreground-secondary" id={ids.hint}>Say what shows the treatment is done, such as a test result or a change record. Plain text, up to 2,000 characters.</p>
        <Textarea
          aria-describedby={fieldError ? `${ids.hint} ${ids.error}` : ids.hint}
          aria-invalid={fieldError ? true : undefined}
          autoFocus
          id={ids.field}
          onBlur={() => { if (statement.length > 0 || fieldError) setFieldError(check(statement)); }}
          onChange={(event) => {
            const next = event.target.value;
            setStatement(next);
            // A shown error follows the typing, so it never leaves on blur and moves Mark complete from under the pointer.
            if (fieldError) setFieldError(check(next));
          }}
          onKeyDown={submitOnModEnter}
          ref={fieldRef}
          rows={4}
          value={statement}
        />
        {fieldError ? <p className="text-sm text-destructive" id={ids.error}>{fieldError}</p> : null}
      </div>
      {evidenceRoom === undefined ? null : <CompletionEvidenceFiles chips={chips} disabled={pending} onChange={setChips} remaining={evidenceRoom} />}
      <p className="text-caption text-foreground-secondary">Your name and the time are recorded. A Security Analyst then reviews the risk.</p>
      <RefusalAlert refusal={refusal} />
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending} type="submit">{pending ? 'Marking complete…' : 'Mark complete'}</Button>
        <Button onClick={onCancel} type="button" variant="outline">Cancel completion</Button>
      </div>
    </form>
  );
}

export function ReopenForm({ completedAt, onCancel, onReopened, onStale, riskId, riskNumber }: {
  /**
   * The completion the base names: the panel's current facts, so a retry after a stale base sends the current one; null
   * when no completion is served (an earlier release stored Complete).
   */
  completedAt: string | null;
  riskId: string;
  riskNumber: string;
  onCancel: () => void;
  onReopened: (tracking: TrackingFacts) => void;
  /** §4.5 (WT-06): the current facts a stale base answered with, which the panel shows and the retry takes as its base. */
  onStale?: (tracking: TrackingFacts) => void;
}) {
  const [reason, setReason] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<TreatmentRefusal | null>(null);
  const [pending, startTransition] = useTransition();
  const ids = { field: useId(), hint: useId(), error: useId(), title: useId() };
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  useLeaveGuard(reason.trim().length > 0 && !pending);

  function check(value: string): string | null {
    const trimmed = value.trim();
    if (trimmed.length === 0) return TREATMENT_REASON_REQUIRED_FIELD;
    if (trimmed.length > REASON_LIMIT) return TREATMENT_REASON_TOO_LONG_FIELD;
    return null;
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const error = check(reason);
    setFieldError(error);
    if (error) {
      fieldRef.current?.focus();
      return;
    }
    setRefusal(null);
    startTransition(async () => {
      let result: TreatmentActionResult;
      try {
        result = await reopenTreatmentAction({ riskId, reason, base: { completedAt } });
      } catch {
        /* WT-07 (§15 Y1): a send that fails on the way is retryable, and the reason is kept. */
        setRefusal(treatmentRefusal({}, { riskNumber }));
        return;
      }
      if (!result.ok) {
        if (result.reason === 'TREATMENT_CHANGED' && result.current) onStale?.(result.current);
        setRefusal(refusalOf(result, riskNumber));
        return;
      }
      onReopened(result.data);
      successToast(`Treatment on ${riskNumber} reopened.`);
    });
  }

  return (
    <form aria-labelledby={ids.title} className="grid gap-4 rounded-lg border border-border bg-surface p-4" noValidate onSubmit={submit}>
      <h3 className="text-heading-sm font-display tabular-nums" id={ids.title}>Reopen the treatment on {riskNumber}</h3>
      <div className="grid gap-1.5">
        <Label htmlFor={ids.field}>Reason for reopening</Label>
        <p className="text-caption text-foreground-secondary" id={ids.hint}>Plain text. Everyone who works on this risk can read it.</p>
        <Textarea
          aria-describedby={fieldError ? `${ids.hint} ${ids.error}` : ids.hint}
          aria-invalid={fieldError ? true : undefined}
          autoFocus
          id={ids.field}
          onChange={(event) => setReason(event.target.value)}
          onKeyDown={submitOnModEnter}
          ref={fieldRef}
          rows={3}
          value={reason}
        />
        {fieldError ? <p className="text-sm text-destructive" id={ids.error}>{fieldError}</p> : null}
      </div>
      <p className="text-caption text-foreground-secondary">The completion record stays in the history.</p>
      <RefusalAlert refusal={refusal} />
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending} type="submit">Reopen treatment</Button>
        <Button onClick={onCancel} type="button" variant="outline">Keep it complete</Button>
      </div>
    </form>
  );
}
