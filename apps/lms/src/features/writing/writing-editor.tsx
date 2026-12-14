'use client';
import { useRequiredMedia } from '@/features/media/required-media';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { characterNotice, draftAcknowledged, writingCount, writingTextSchema, type OwnWriting, type WritingOutcome } from './editor-state';
import { saveThenSubmit } from './submit-state';
import { saveWritingDraft, submitWriting } from './writing-actions';
import { departureTarget, type Departure } from './departure';
import { LiveMessage } from '@/features/shell/states';
import { LocalTime } from '@/components/page/local-time';

const noSubscription = () => () => {};
/** STU-10 / P15-P2-01: save after 1 s without typing, and at least every 5 s while typing continues. */
export const AUTOSAVE_IDLE_MS = 1000;
export const AUTOSAVE_MAX_MS = 5000;
const SAVE_FAILED = "We couldn't save your writing. Try again.";

type NavigationLike = EventTarget & { traverseTo?: (key: string) => unknown };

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
  const [message, setMessage] = useState(initial ? initial.submissionStatus === 'DRAFT' ? 'Saved' : 'Submitted' : '');
  const [recovery, setRecovery] = useState<Extract<WritingOutcome, { status: 'recovery' }> | undefined>();
  const [blocked, setBlocked] = useState(false);
  const media = useRequiredMedia();
  const [saveFailed, setSaveFailed] = useState(false);
  const [departure, setDeparture] = useState<Departure | undefined>();
  const [leaving, setLeaving] = useState(false);
  // Refs hold the newest values for timers, guards and in-flight saves; state drives rendering.
  const textRef = useRef(text);
  const submissionRef = useRef(submissionId);
  const revision = useRef(0);
  // A pristine editor is clean: opening an empty homework never creates a submission.
  const acceptedRevision = useRef(0);
  const flight = useRef<Promise<boolean> | null>(null);
  const queued = useRef(false);
  const autoStopped = useRef(false);
  const leaveAuthorized = useRef(false);
  const mounted = useRef(true);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const maxTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const [invalid, setInvalid] = useState(false);
  useEffect(() => { if (invalid) statusRef.current?.focus(); }, [invalid]);
  const uncertainCreate = useRef(false);
  const dirty = revision.current !== acceptedRevision.current;
  const count = writingCount(text);
  const notice = characterNotice(count.characters);

  const unsaved = () => !submitted && (revision.current !== acceptedRevision.current || flight.current !== null);
  function clearTimers() {
    clearTimeout(idleTimer.current); clearTimeout(maxTimer.current);
    idleTimer.current = undefined; maxTimer.current = undefined;
  }
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; clearTimers(); }; }, []);

  // Every exit while work is unsaved or still saving asks first (STU-10). Clean or submitted writing leaves freely.
  useEffect(() => {
    if (submitted) return;
    const unload = (event: BeforeUnloadEvent) => {
      if (!leaveAuthorized.current && unsaved()) { event.preventDefault(); event.returnValue = ''; }
    };
    const click = (event: MouseEvent) => {
      if (leaveAuthorized.current || !unsaved() || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest('a') : null;
      const target = link && departureTarget(link, window.location);
      if (!target) return;
      event.preventDefault(); event.stopPropagation();
      setDeparture({ kind: 'url', href: target });
    };
    // Forms outside the editor (sign-out, the menu's actions) are departures too; they must not run before the choice.
    const submit = (event: SubmitEvent) => {
      const form = event.target instanceof HTMLFormElement ? event.target : null;
      if (leaveAuthorized.current || !unsaved() || !form || form.closest('[data-writing-editor]')) return;
      event.preventDefault(); event.stopPropagation();
      setDeparture({ kind: 'form', form, submitter: event.submitter instanceof HTMLElement ? event.submitter : null });
    };
    // Router pushes and browser Back/Forward arrive as Navigation API events where the browser supports them.
    const navigation = (window as Window & { navigation?: NavigationLike }).navigation;
    const navigate = (event: Event) => {
      const intent = event as Event & { canIntercept?: boolean; hashChange?: boolean; navigationType?: string; destination?: { url: string; key?: string } };
      if (leaveAuthorized.current || !unsaved() || !intent.destination || intent.hashChange || !event.cancelable) return;
      const url = new URL(intent.destination.url, window.location.href);
      if (url.origin === window.location.origin && url.pathname === window.location.pathname && url.search === window.location.search) return;
      event.preventDefault();
      setDeparture(intent.navigationType === 'traverse' && intent.destination.key
        ? { kind: 'traverse', key: intent.destination.key, href: url.href } : { kind: 'url', href: url.href });
    };
    window.addEventListener('beforeunload', unload);
    document.addEventListener('click', click, true);
    document.addEventListener('submit', submit, true);
    navigation?.addEventListener('navigate', navigate);
    return () => {
      window.removeEventListener('beforeunload', unload);
      document.removeEventListener('click', click, true);
      document.removeEventListener('submit', submit, true);
      navigation?.removeEventListener('navigate', navigate);
    };
  }, [submitted]);

  /** One request at a time. Resolves true only when the server acknowledged the exact current text. */
  function persist(transition: boolean, automatic = false): Promise<boolean> {
    if (flight.current) {
      if (!transition) { queued.current = true; return flight.current.then(() => revision.current === acceptedRevision.current); }
      return flight.current.then(() => persist(true));
    }
    const run = (async () => {
      if (!media.ready || blocked || submitted || (automatic && autoStopped.current)) return false;
      const current = textRef.current;
      // Nothing is stored for a homework that was opened and left empty.
      if (!transition && !submissionRef.current && !current.trim()) { acceptedRevision.current = revision.current; setMessage(''); return true; }
      if (!writingTextSchema.safeParse(current).success) { setInvalid(true); setMessage('Your writing is too long to save. Keep it to 100,000 characters or fewer.'); return false; }
      if (transition && !current.trim()) { setInvalid(true); setMessage('Write something before you submit.'); return false; }
      setInvalid(false); setSaveFailed(false); autoStopped.current = false;
      setPending(true); setSubmitting(transition);
      const sentRevision = revision.current;
      const input = { homeworkId, scope, submissionId: submissionRef.current, text: current, recover: uncertainCreate.current };
      if (!submissionRef.current) uncertainCreate.current = true;
      setMessage(transition ? 'Submitting…' : 'Saving…');
      try {
        // During confirmation/submit the textarea is frozen; draft saves keep it editable.
        const outcome = transition ? await saveThenSubmit(input, saveWritingDraft, submitWriting) : await saveWritingDraft(input);
        if (!mounted.current) return false;
        if (outcome.status === 'saved' || outcome.status === 'submitted') {
          submissionRef.current = outcome.writing.documentId; setSubmissionId(outcome.writing.documentId); uncertainCreate.current = false; setRecovery(undefined);
          if (outcome.status === 'submitted' && outcome.writing.submissionText === current && revision.current === sentRevision) {
            acceptedRevision.current = sentRevision; clearTimers(); setSubmittedAt(outcome.writing.submittedAt); setSubmitted(true); setMessage('Submitted'); router.refresh();
            return true;
          }
          if (draftAcknowledged(textRef.current, revision.current, sentRevision, outcome)) { acceptedRevision.current = sentRevision; setMessage('Saved'); return true; }
          // An older acknowledgement never clears newer edits.
          if (outcome.writing.submissionText === current) acceptedRevision.current = Math.max(acceptedRevision.current, sentRevision);
          setMessage('Unsaved changes');
          return false;
        }
        autoStopped.current = true;
        if (outcome.status === 'recovery') {
          setRecovery(outcome); setMessage("We couldn't check your new draft. Choose a draft below, or reload the homework. Your writing is still here.");
          return false;
        }
        setMessage(outcome.status === 'failed' && !transition ? SAVE_FAILED : outcome.message); setSaveFailed(outcome.status === 'failed');
        if (outcome.status === 'refused' || outcome.status === 'expired' || outcome.status === 'replaced') { setBlocked(true); clearTimers(); }
        // A changed or ended sign-in never keeps the previous person's text on the page.
        if (outcome.status === 'replaced') { setText(''); textRef.current = ''; submissionRef.current = undefined; setSubmissionId(undefined); setRecovery(undefined); acceptedRevision.current = revision.current; }
        if (outcome.status === 'expired' && outcome.reload) { acceptedRevision.current = revision.current; leaveAuthorized.current = true; setText(''); textRef.current = ''; submissionRef.current = undefined; setSubmissionId(undefined); setRecovery(undefined); window.location.assign(outcome.reload); }
        return false;
      } catch {
        if (mounted.current) { autoStopped.current = true; setSaveFailed(true); setMessage(transition ? 'We could not confirm submission. Check your writing before trying again.' : SAVE_FAILED); }
        return false;
      } finally {
        if (mounted.current) { setPending(false); setSubmitting(false); }
      }
    })();
    flight.current = run;
    void run.finally(() => {
      flight.current = null;
      // Save the newest edits made while the last request was running.
      if (queued.current && mounted.current && revision.current !== acceptedRevision.current && !autoStopped.current) { queued.current = false; void persist(false, true); }
      else queued.current = false;
    });
    return run;
  }

  function flushAutosave() {
    clearTimers();
    if (revision.current !== acceptedRevision.current) void persist(false, true);
  }
  function edit(value: string) {
    setInvalid(false); revision.current += 1; textRef.current = value; setText(value);
    if (!autoStopped.current) setSaveFailed(false);
    setMessage(autoStopped.current ? SAVE_FAILED : 'Unsaved changes');
    if (autoStopped.current) return;
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(flushAutosave, AUTOSAVE_IDLE_MS);
    maxTimer.current ??= setTimeout(flushAutosave, AUTOSAVE_MAX_MS);
  }
  function leave(target: Departure) {
    leaveAuthorized.current = true; setDeparture(undefined);
    if (target.kind === 'form') { target.form.requestSubmit(target.submitter ?? undefined); return; }
    const navigation = (window as Window & { navigation?: NavigationLike }).navigation;
    if (target.kind === 'traverse' && navigation?.traverseTo) { navigation.traverseTo(target.key); return; }
    window.location.assign(target.href);
  }
  async function saveAndLeave() {
    const target = departure;
    if (!target) return;
    setLeaving(true);
    clearTimers(); autoStopped.current = false;
    // Editing is frozen while leaving; wait for any running or queued save, then save the newest revision.
    const settle = async () => { while (flight.current) await flight.current; };
    await settle();
    for (let attempt = 0; attempt < 3 && mounted.current && !autoStopped.current && revision.current !== acceptedRevision.current; attempt++) {
      await persist(false); await settle();
    }
    if (!mounted.current) return;
    setLeaving(false);
    // Only an acknowledged current revision permits leaving; a failure keeps the Student and the text here.
    if (revision.current === acceptedRevision.current) leave(target);
    else setDeparture(undefined);
  }

  if (submitted) return <section className="grid min-w-0 content-start gap-4" aria-label="Your submitted writing">
    <h2 className="lms-section-title">Your writing</h2><LiveMessage>Submitted</LiveMessage>
    {submittedAt && <p><LocalTime value={submittedAt} prefix="Submitted" /></p>}
    <p className="whitespace-pre-wrap wrap-anywhere rounded-md border border-border bg-card p-4 text-card-foreground">{text}</p><p>Your Tutor is checking your writing.</p>
  </section>;
  return <AlertDialog open={confirmation} onOpenChange={setConfirmation}><section data-writing-editor className="grid min-w-0 content-start gap-4" aria-label="Writing editor">
    <Label htmlFor="writing-text" className="lms-section-title">Your writing</Label>
    {!text.trim() && <p>Start your writing here.</p>}
    <Textarea id="writing-text" value={text} disabled={!ready || !media.ready || blocked || submitting || confirmation || leaving}
      aria-invalid={invalid || undefined} aria-describedby="writing-count writing-help writing-status" className="min-h-64 p-4"
      onChange={event => edit(event.target.value)} />
    <p id="writing-count">{count.words} {count.words === 1 ? 'word' : 'words'}{notice ? ` · ${notice}` : ''}</p>
    <p id="writing-help">Your writing saves by itself as you type.</p>
    <div className="flex flex-wrap gap-3">
      <Button disabled={!ready || !media.ready || pending || blocked || !!recovery} onClick={() => { clearTimers(); autoStopped.current = false; void persist(false); }}>{saveFailed ? 'Retry save' : 'Save draft'}</Button>
      <AlertDialogTrigger asChild><Button variant="outline" disabled={!ready || !media.ready || pending || blocked || !!recovery}>Submit writing</Button></AlertDialogTrigger>
    </div>
    <LiveMessage id="writing-status" ref={statusRef} tabIndex={-1} aria-live="polite">{message}</LiveMessage>
    {dirty && pending && <p>Your newest changes will save next.</p>}
    {recovery && <div className="grid gap-3">
      {recovery.candidates.map((candidate, index) => candidate.submissionStatus === 'DRAFT'
        ? <Button variant="outline" key={candidate.documentId} onClick={() => { submissionRef.current = candidate.documentId; setSubmissionId(candidate.documentId); uncertainCreate.current = false; autoStopped.current = false; setRecovery(undefined); setMessage('Draft chosen. Save your writing to keep it there.'); }}>Use draft {index + 1}</Button>
        : <Link key={candidate.documentId} className="lms-inline-link" href={`/submissions/${candidate.documentId}`}>Check submitted writing {index + 1}</Link>)}
      <Link href={`/homework/${homeworkId}`} className="lms-inline-link">Reload homework to check drafts</Link>
    </div>}
    <AlertDialogContent>
      <AlertDialogTitle className="lms-section-title">Submit your writing?</AlertDialogTitle>
      <AlertDialogDescription>Your Tutor will be able to read your writing. You won't be able to change it after you submit.</AlertDialogDescription>
      <div className="flex flex-wrap gap-3"><AlertDialogCancel asChild><Button variant="outline">Keep writing</Button></AlertDialogCancel>
        <AlertDialogAction asChild><Button onClick={() => { clearTimers(); void persist(true); }}>Submit writing</Button></AlertDialogAction></div>
    </AlertDialogContent>
    <AlertDialog open={departure !== undefined} onOpenChange={open => { if (!open && !leaving) setDeparture(undefined); }}>
      <AlertDialogContent>
        <AlertDialogTitle className="lms-section-title">Leave your writing?</AlertDialogTitle>
        <AlertDialogDescription>Your latest changes are not saved yet.</AlertDialogDescription>
        <div className="flex flex-wrap gap-3">
          <AlertDialogCancel asChild><Button variant="outline" disabled={leaving}>Keep writing</Button></AlertDialogCancel>
          <Button disabled={leaving} onClick={() => void saveAndLeave()}>{leaving ? 'Saving…' : 'Save and leave'}</Button>
          <Button variant="outline" disabled={leaving} onClick={() => departure && leave(departure)}>Leave without saving</Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  </section></AlertDialog>;
}
