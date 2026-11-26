'use client';
import { useRequiredMedia } from '@/features/media/required-media';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { draftAcknowledged, writingCount, writingTextSchema, type OwnWriting, type WritingOutcome } from './editor-state';
import { saveThenSubmit } from './submit-state';
import { saveWritingDraft, submitWriting } from './writing-actions';
import { LiveMessage } from '@/features/shell/states';
import { LocalTime } from '@/components/page/local-time';

const noSubscription = () => () => {};

export function WritingEditor({ homeworkId, scope, initial }: { homeworkId: string; scope: string; initial?: OwnWriting }) {
  const router = useRouter();
  // Input stays disabled until the editor is interactive, so early typing is never dropped or merged.
  const ready = useSyncExternalStore(noSubscription, () => true, () => false);
  const [text, setText] = useState(initial?.submissionText ?? '');
  const [submissionId, setSubmissionId] = useState(initial?.documentId);
  const [submitted, setSubmitted] = useState(initial?.submissionStatus === 'SUBMITTED');
  const [submittedAt, setSubmittedAt] = useState(initial?.submittedAt);
  const [pending, setPending] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState(false);
  const [message, setMessage] = useState(initial ? initial.submissionStatus === 'DRAFT' ? 'Draft saved' : 'Submitted' : 'Editing — changes not saved');
  const [recovery, setRecovery] = useState<Extract<WritingOutcome, { status: 'recovery' }> | undefined>();
  const [blocked, setBlocked] = useState(false);
  const media = useRequiredMedia();
  const [saveFailed, setSaveFailed] = useState(false);
  const revision = useRef(0);
  const acceptedRevision = useRef(initial ? 0 : -1);
  const busy = useRef(false);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const [invalid, setInvalid] = useState(false);
  useEffect(() => { if (invalid) statusRef.current?.focus(); }, [invalid]);
  const uncertainCreate = useRef(false);
  const dirty = revision.current !== acceptedRevision.current;
  const count = writingCount(text);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (revision.current !== acceptedRevision.current && !submitted) { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [submitted]);
  async function persist(transition: boolean) {
    if (!media.ready || busy.current || blocked || submitted) return;
    if (!writingTextSchema.safeParse(text).success) { setInvalid(true); setMessage('Keep your writing to 100,000 characters or fewer before saving.'); return; }
    if (transition && !text.trim()) { setInvalid(true); setMessage('Write your response before submitting.'); return; }
    setInvalid(false); setSaveFailed(false);
    busy.current = true; setPending(true); setSubmitting(transition);
    const sentRevision = revision.current;
    const input = { homeworkId, scope, submissionId, text, recover: uncertainCreate.current };
    if (!submissionId) uncertainCreate.current = true;
    setMessage(transition ? 'Submitting…' : 'Saving draft…');
    try {
      // During confirmation/submit the textarea is frozen; saves allow later local edits.
      const outcome = transition ? await saveThenSubmit(input, saveWritingDraft, submitWriting) : await saveWritingDraft(input);
      if (outcome.status === 'saved' || outcome.status === 'submitted') {
        setSubmissionId(outcome.writing.documentId); uncertainCreate.current = false; setRecovery(undefined);
        if (outcome.status === 'submitted' && outcome.writing.submissionText === text && revision.current === sentRevision) {
          acceptedRevision.current = sentRevision; setSubmittedAt(outcome.writing.submittedAt); setSubmitted(true); setMessage('Submitted'); router.refresh();
        } else if (draftAcknowledged(text, revision.current, sentRevision, outcome)) {
          acceptedRevision.current = sentRevision; setMessage('Draft saved');
        } else setMessage('Editing — changes not saved');
      } else if (outcome.status === 'recovery') {
        setRecovery(outcome); setMessage('We could not confirm the new draft. Choose an existing submission to recover, or reload to check your homework. Your current writing is still here.');
      } else {
        setMessage(outcome.message); setSaveFailed(outcome.status === 'failed');
        if (outcome.status === 'refused' || outcome.status === 'expired' || outcome.status === 'replaced') setBlocked(true);
        if (outcome.status === 'replaced') { setText(''); setSubmissionId(undefined); setRecovery(undefined); acceptedRevision.current = revision.current; }
        if (outcome.status === 'expired' && outcome.reload) { acceptedRevision.current = revision.current; setText(''); setSubmissionId(undefined); setRecovery(undefined); window.location.assign(outcome.reload); }
      }
    } catch { setSaveFailed(true); setMessage('We could not confirm the save or submission. Your writing is still here. Retry to check the server before continuing.'); }
    finally { busy.current = false; setPending(false); setSubmitting(false); }
  }
  if (submitted) return <section className="grid min-w-0 content-start gap-4" aria-label="Your submitted writing">
    <h2 className="lms-section-title">Your writing</h2><LiveMessage>Submitted</LiveMessage>
    {submittedAt && <p><LocalTime value={submittedAt} prefix="Submitted" /></p>}
    <p className="whitespace-pre-wrap wrap-anywhere rounded-md border border-border bg-card p-4 text-card-foreground">{text}</p><p>Feedback is not available until your Tutor releases it.</p>
  </section>;
  return <AlertDialog open={confirmation} onOpenChange={setConfirmation}><section className="grid min-w-0 content-start gap-4" aria-label="Writing editor">
    <Label htmlFor="writing-text" className="lms-section-title">Your writing</Label>
    {!text.trim() && <p>Start your writing here. Save a draft when you are ready.</p>}
    <Textarea id="writing-text" value={text} disabled={!ready || !media.ready || blocked || submitting || confirmation}
      aria-invalid={invalid || undefined} aria-describedby="writing-count writing-help writing-status" className="min-h-64 p-4"
      onChange={event => { setInvalid(false); setSaveFailed(false); revision.current += 1; setText(event.target.value); setMessage('Editing — changes not saved'); }} />
    <p id="writing-count">{count.words} words · {count.characters.toLocaleString('en-AU')} of 100,000 characters</p>
    <p id="writing-help">Save your draft before leaving. Unsaved edits may be lost if you reload or your session ends.</p>
    <div className="flex flex-wrap gap-3">
      <Button disabled={!ready || !media.ready || pending || blocked || !!recovery} onClick={() => void persist(false)}>{saveFailed ? 'Retry draft save' : 'Save draft'}</Button>
      <AlertDialogTrigger asChild><Button variant="outline" disabled={!ready || !media.ready || pending || blocked || !!recovery}>Submit writing</Button></AlertDialogTrigger>
    </div>
    <LiveMessage id="writing-status" ref={statusRef} tabIndex={-1} aria-live="polite">{message}</LiveMessage>
    {dirty && pending && <p>Newer edits remain unsaved until acknowledged.</p>}
    {recovery && <div className="grid gap-3">
      {recovery.candidates.map((candidate, index) => candidate.submissionStatus === 'DRAFT'
        ? <Button variant="outline" key={candidate.documentId} onClick={() => { setSubmissionId(candidate.documentId); uncertainCreate.current = false; setRecovery(undefined); setMessage('Recovered draft selected. Save your current writing to this draft.'); }}>Use draft {index + 1}</Button>
        : <Link key={candidate.documentId} className="lms-inline-link" href={`/submissions/${candidate.documentId}`}>Check submitted writing {index + 1}</Link>)}
      <Link href={`/homework/${homeworkId}`} className="lms-inline-link">Reload homework to check drafts</Link>
    </div>}
    <AlertDialogContent>
      <AlertDialogTitle className="lms-section-title">Submit your writing?</AlertDialogTitle>
      <AlertDialogDescription>Your latest writing will be saved and submitted. You will not be able to edit it afterwards.</AlertDialogDescription>
      <div className="flex flex-wrap gap-3"><AlertDialogCancel asChild><Button variant="outline">Keep writing</Button></AlertDialogCancel>
        <AlertDialogAction asChild><Button onClick={() => void persist(true)}>Submit writing</Button></AlertDialogAction></div>
    </AlertDialogContent>
  </section></AlertDialog>;
}
