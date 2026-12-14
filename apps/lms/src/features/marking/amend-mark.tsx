'use client';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/form/field';
import { Textarea } from '@/components/ui/textarea';
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { LocalTime } from '@/components/page/local-time';
import { FailureNotice, LiveMessage } from '@/features/shell/states';
import { amendMarking } from './marking-actions';
import { rubricScore } from './marking-state';
import type { TutorMarking } from './marking-schema';

const NOTE_LIMIT = 500;
type Draft = { tutorFeedback: string; tutorCorrection: string; points: Record<string, number | undefined>; note: string };

/**
 * TUT-12 (UI17-15, UI17-16): amend a published mark. The published values stay released and read-only until the
 * single amend transition succeeds; edits live only in this form, guarded against leaving with unsaved changes.
 */
export function AmendMark({ initial, scope }: { initial: TutorMarking; scope: string }) {
  const [base, setBase] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => fromBase(initial));
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const opener = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const criteria = base.writingHomework.criteria ?? [];
  const rubric = criteria.flatMap(criterion => criterion.documentId && draft.points[criterion.documentId] !== undefined
    ? [{ criterionId: criterion.documentId, points: draft.points[criterion.documentId]! }] : []);
  const score = rubricScore(criteria, rubric);
  const dirty = editing && JSON.stringify(draft) !== JSON.stringify(fromBase(base));
  const note = draft.note.trim();
  const ready = score.valid && score.complete && note.length > 0 && note.length <= NOTE_LIMIT && draft.tutorFeedback.length <= 100000 && draft.tutorCorrection.length <= 100000;
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  async function submit() {
    if (!ready || busy) return;
    setBusy(true); setError('');
    try {
      const result = await amendMarking({ submissionId: base.documentId, scope, expectedUpdatedAt: base.updatedAt,
        tutorFeedback: draft.tutorFeedback, tutorCorrection: draft.tutorCorrection, tutorRubric: rubric, finalScore: score.total, amendmentNote: note });
      if (result.status === 'available') {
        setBase(result.data); setDraft(fromBase(result.data)); setEditing(false); setConfirming(false);
        setNotice('Amendment published. The Student sees the updated mark and your note.');
        window.setTimeout(() => heading.current?.focus(), 0);
        // The workspace above holds the previous version; reload it so every panel shows the published amendment.
        window.setTimeout(() => window.location.reload(), 1500);
        return;
      }
      setConfirming(false);
      setError(result.status === 'conflict' ? 'This mark changed since you opened it. Reload the page to see the latest mark, then amend again.'
        : result.status === 'expired' ? 'Your session has ended. Your amendment is still on this page; sign in again in another tab.'
          : result.status === 'refused' || result.status === 'not-found' ? 'You can no longer amend this mark.'
            : 'The amendment was not confirmed. Check the published mark before trying again.');
    } catch {
      setConfirming(false);
      setError('The amendment was not confirmed. Check the published mark before trying again.');
    } finally { setBusy(false); }
  }
  const version = base.markVersion ?? 1;
  return <section aria-labelledby="amend-mark-title" className="grid min-w-0 gap-4 rounded-lg border border-border bg-surface p-4">
    <h2 id="amend-mark-title" ref={heading} tabIndex={-1} className="lms-section-title">Published mark</h2>
    <p>{version > 1 && base.amendedAt ? <>Version {version}, updated <LocalTime value={base.amendedAt} /></> : `Version ${version}`}</p>
    {version > 1 && base.amendmentNote?.trim() && <p className="whitespace-pre-wrap wrap-anywhere">Note to the Student: {base.amendmentNote}</p>}
    {notice && <LiveMessage>{notice}</LiveMessage>}
    {error && <FailureNotice message={error} />}
    {!editing ? <div><Button ref={opener} variant="outline" onClick={() => { setDraft(fromBase(base)); setEditing(true); setNotice(''); }}>Amend mark</Button></div> : <form className="grid gap-4" onSubmit={event => { event.preventDefault(); if (ready) setConfirming(true); }}>
      <Field id="amend-feedback" label="Feedback">{control => <Textarea {...control} value={draft.tutorFeedback} rows={6} onChange={event => setDraft({ ...draft, tutorFeedback: event.target.value })} />}</Field>
      <Field id="amend-correction" label="Correction">{control => <Textarea {...control} value={draft.tutorCorrection} rows={6} onChange={event => setDraft({ ...draft, tutorCorrection: event.target.value })} />}</Field>
      {criteria.map(criterion => criterion.documentId ? <fieldset key={criterion.documentId} className="grid gap-2">
        <legend className="font-medium">{criterion.name?.trim() || 'Criterion'}</legend>
        {(criterion.tiers ?? []).map(tier => <label key={tier.points} className="flex min-h-11 items-center gap-3">
          <input type="radio" className="lms-radio" name={`amend-${criterion.documentId}`} checked={draft.points[criterion.documentId!] === tier.points}
            onChange={() => setDraft({ ...draft, points: { ...draft.points, [criterion.documentId!]: tier.points } })} />
          <span>{tier.points} points{tier.description?.trim() ? ` · ${tier.description.trim()}` : ''}</span>
        </label>)}
      </fieldset> : null)}
      <p>{score.valid && score.complete ? `Score: ${score.total}${score.maximum !== undefined ? ` out of ${score.maximum}` : ''}` : 'Choose a tier for every criterion.'}</p>
      <Field id="amend-note" label="Note to the Student" hint={`${note.length} of ${NOTE_LIMIT} characters. Required: say what changed.`}>{control =>
        <Textarea {...control} value={draft.note} rows={3} maxLength={NOTE_LIMIT} required onChange={event => setDraft({ ...draft, note: event.target.value })} />}</Field>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" aria-disabled={!ready} disabled={busy}>Publish amendment</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={() => { setEditing(false); setDraft(fromBase(base)); setError(''); window.setTimeout(() => opener.current?.focus(), 0); }}>Cancel</Button>
      </div>
    </form>}
    <AlertDialog open={confirming} onOpenChange={open => { if (!open && !busy) setConfirming(false); }}>
      <AlertDialogContent>
        <AlertDialogTitle>Publish amendment?</AlertDialogTitle>
        <AlertDialogDescription>The Student will see the updated mark and your note.</AlertDialogDescription>
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="outline" disabled={busy} onClick={() => setConfirming(false)}>Keep editing</Button>
          <Button disabled={busy} onClick={() => void submit()}>{busy ? 'Publishing…' : 'Publish amendment'}</Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  </section>;
}

function fromBase(row: TutorMarking): Draft {
  return { tutorFeedback: row.tutorFeedback ?? '', tutorCorrection: row.tutorCorrection ?? '',
    points: Object.fromEntries((row.tutorRubric ?? []).map(item => [item.criterionId, item.points])), note: '' };
}
