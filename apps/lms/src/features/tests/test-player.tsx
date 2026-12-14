'use client';

import { centreDateText } from '@/lib/format';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogDescription, AlertDialogCancel } from '@/components/ui/alert-dialog';
import { createSubmitState, submissionReview, type SubmitOutcome } from './submit-state';
import type { ResultInput } from './result-schema';
import type { Outcome } from './result-service';
import { Button } from '@/components/ui/button';
import { PrivateImage } from '@/features/media/private-image';
import { AnnouncementContent } from '@/features/announcements/announcement-content';
import { questionMedia } from '@/features/practice/practice-schema';
import type { SaveInput } from './test-service';
import type { PlayerAdmission } from './test-schema';
import { selectOption } from './answer-snapshot';
import { createAutosaveQueue, type AutosaveQueue, type QueueState, type SaveOutcome } from './autosave-queue';
import { crossesWarning, effectiveRemainingSeconds, formatRemaining, LINK_SUBMIT_MARGIN_SECONDS, warningText, warningThreshold } from './timer';
import type { SubmissionOrigin } from './test-schema';
import { QuestionNavigation } from './question-navigation';
import { testFailureMessage } from './test-messages';
import type { Failure } from '@/features/shell/result';
import { PageHeader } from '@/components/page/page-header';
import { LiveMessage } from '@/features/shell/states';
const subscribe = () => () => {};
export type PlayerControls = { queue: AutosaveQueue; expired: boolean; remaining: number };
export function TestPlayer(props: { scope: string; admission: PlayerAdmission; content: ReactNode[]; optionContent: ReactNode[][]; saveAction: (input: SaveInput) => Promise<SaveOutcome>; submitAction?: (input: ResultInput, origin: SubmissionOrigin) => Promise<Outcome<{ documentId: string }>>; onControls?: (controls: PlayerControls) => void }) {
  const router = useRouter();
  const id = props.admission.definition.documentId;
  const transport: PlayerTransport = {
    save: props.saveAction, submit: props.submitAction, warning: 'single',
    onSubmitted: unsaved => { if (!unsaved) router.push(`/tests/${id}/result`); },
    confirmation: unsaved => <LiveMessage>Test submitted. {unsaved ? 'Open your result when you are ready. Some local selections were not confirmed saved; only server-accepted answers were submitted.' : 'Opening your result…'} <Link className="lms-inline-link" href={`/tests/${id}/result`} prefetch={false}>View your result</Link></LiveMessage>,
    expired: <Link className="lms-inline-link" href={`/sign-in?returnTo=${encodeURIComponent(`/tests/${id}/result`)}`} prefetch={false}>Sign in to check your result</Link>,
    exit: { href: '/tests', label: 'Return to assigned tests' },
    image: (fileId, alt, report) => <PrivateImage key={fileId} fileId={fileId} scope={props.scope} alt={alt} onReady={report} />,
    boundary: children => <AnnouncementContent title="Test unavailable" message="This test is not available. Your local selections remain in this page until you leave or reload.">{children}</AnnouncementContent>,
  };
  return <SharedTestPlayer {...props} transport={transport} />;
}
export type PlayerTransport = {
  save: (input: SaveInput) => Promise<SaveOutcome>;
  /** The second argument is the submit origin; a transport whose endpoint has none ignores it. */
  submit?: (input: ResultInput, origin: SubmissionOrigin) => Promise<Outcome<{ documentId: string }>>;
  /** 'single' (the Student test): one warning on crossing min(5 min, duration/4). Absent: the five- and one-minute warnings. */
  warning?: 'single';
  onSubmitted?: (unsaved: boolean) => void;
  confirmation: (unsaved: boolean) => ReactNode;
  expired?: ReactNode;
  exit?: { href: string; label: string };
  image: (fileId: string, alt: string, report: (id: string, success: boolean) => void) => ReactNode;
  boundary: (children: ReactNode) => ReactNode;
  /** Replaces the Student failure and conflict wording (the exam link); absent, the Student texts are unchanged. */
  messages?: { failure: (failure: Failure) => string; saveConflict: string; submitConflict: string };
};
export function SharedTestPlayer({ scope, admission, content, optionContent, onControls, transport }: { scope: string; admission: PlayerAdmission; content: ReactNode[]; optionContent: ReactNode[][]; onControls?: (controls: PlayerControls) => void; transport: PlayerTransport }) {
  const { save: saveAction, submit: submitAction } = transport;
  const { definition, attemptId } = admission;
  // A test without a duration is untimed: the server applies no deadline, so none is shown or enforced here.
  // An exam link ends anyway, so an exam-link admission counts down to its end (less the submit margin).
  const linkEnd = admission.linkExpiresAt;
  const timed = definition.durationSeconds !== undefined || linkEnd !== undefined;
  const timing = { ...admission, durationSeconds: definition.durationSeconds };
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const [loaded, setLoaded] = useState<Set<string>>(() => new Set());
  const report = useCallback((id: string, success: boolean) => setLoaded(previous => { if (previous.has(id) === success) return previous; const next = new Set(previous); if (success) next.add(id); else next.delete(id); return next; }), []);
  const [state, setState] = useState<QueueState>({ desired: admission.answers, accepted: admission.answers, revision: 0, acceptedRevision: 0, saving: false });
  const queueRef = useRef<AutosaveQueue | null>(null);
  const [remaining, setRemaining] = useState(() => effectiveRemainingSeconds(timing, admission.receivedAt));
  const [warning, setWarning] = useState('');
  const [retryAllowed, setRetryAllowed] = useState(true);
  const serverNow = useRef<() => number>(() => admission.receivedAt);
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitOutcome, setSubmitOutcome] = useState<SubmitOutcome>();
  const expiryRef = useRef(false);
  const submitRef = useRef<((origin: SubmissionOrigin) => Promise<SubmitOutcome>) | null>(null);
  const expirySent = useRef(false);
  const submissionBusy = useRef(false);
  const unsavedAtExpiry = useRef(false);
  const [leaving, setLeaving] = useState(false);
  const [leaveFailed, setLeaveFailed] = useState(false);
  const expired = timed && remaining === 0;
  expiryRef.current = expired;
  const dirty = state.revision !== state.acceptedRevision;
  const terminal = (!!state.failure && ['expired', 'refused', 'not-found', 'conflict'].includes(state.failure.status)) || (!!submitOutcome && ['expired', 'refused', 'not-found'].includes(submitOutcome.status));
  useEffect(() => {
    let active = true;
    const queue = createAutosaveQueue(admission.answers, (answers, revision) => saveAction({ testId: definition.documentId, scope, attemptId, answers, revision }), value => { if (active) setState(value); });
    queueRef.current = queue;
    submitRef.current = submitAction ? createSubmitState(queue, origin => submitAction({ testId: definition.documentId, scope, attemptId }, origin), () => expiryRef.current) : null;
    return () => { active = false; queue.cancel(); queueRef.current = null; };
  }, [admission, attemptId, definition.documentId, scope, saveAction, submitAction]);
  useEffect(() => {
    let highWater = admission.receivedAt;
    let previous = Infinity;
    let reading: number | undefined;
    const single = transport.warning === 'single', threshold = warningThreshold(definition.durationSeconds);
    let lastMonotonic = performance.now();
    // Admission time is the server's; measure passage on this device so a wrong device clock neither removes nor adds time.
    const offset = admission.receivedAt - Date.now();
    if (!timed) return;
    serverNow.current = () => highWater;
    const update = () => {
      const monotonic = performance.now();
      highWater = Math.max(highWater + Math.max(0, monotonic - lastMonotonic), Date.now() + offset);
      lastMonotonic = monotonic;
      const next = effectiveRemainingSeconds({ ...admission, durationSeconds: definition.durationSeconds }, highWater);
      setRemaining(value => Math.min(value, next));
      if (next === 0) { expiryRef.current = true; const current = queueRef.current?.getState(); if (current && current.revision !== current.acceptedRevision) unsavedAtExpiry.current = true; queueRef.current?.cancel(); }
      else if (single) { if (crossesWarning(reading, next, threshold)) setWarning(warningText(threshold)); }
      else if (previous > 60 && next <= 60) setWarning('One minute or less remaining.');
      else if (previous > 300 && next <= 300 && next > 60) setWarning('Five minutes or less remaining.');
      previous = next; reading = next;
    };
    update(); const interval = window.setInterval(update, 250);
    document.addEventListener('visibilitychange', update); window.addEventListener('pageshow', update); window.addEventListener('focus', update);
    return () => { clearInterval(interval); document.removeEventListener('visibilitychange', update); window.removeEventListener('pageshow', update); window.removeEventListener('focus', update); };
  }, [admission, definition.durationSeconds, timed, transport.warning]);
  useEffect(() => { if (queueRef.current) onControls?.({ queue: queueRef.current, expired, remaining }); }, [onControls, expired, remaining]);
  async function send(origin: SubmissionOrigin) {
    const sending = submitRef.current; if (!sending || submissionBusy.current) return;
    submissionBusy.current = true;
    setConfirming(false); setSubmitting(true); setSubmitOutcome(undefined);
    const outcome = await sending(origin);
    if (outcome.status !== 'busy') setSubmitOutcome(outcome);
    submissionBusy.current = false; setSubmitting(false);
    if (outcome.status === 'available') { queueRef.current?.cancel(); transport.onSubmitted?.(unsavedAtExpiry.current); }
  }
  useEffect(() => {
    if (expired && submitRef.current && !expirySent.current) { expirySent.current = true; void send('TIMER_EXPIRED'); }
  });
  useEffect(() => { heading.current?.focus(); }, [index]);
  useEffect(() => {
    if (!dirty || submitOutcome?.status === 'available') return;
    const unload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', unload);
    // Capture internal links so shell navigation also waits for the queue.
    const navigate = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!(target instanceof HTMLAnchorElement) || target.origin !== location.origin || target.target || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0 || event.defaultPrevented) return;
      event.preventDefault(); event.stopPropagation(); void leave(target.pathname + target.search + target.hash);
    };
    document.addEventListener('click', navigate, true);
    return () => { window.removeEventListener('beforeunload', unload); document.removeEventListener('click', navigate, true); };
  });
  async function leave(href: string) {
    if (leaving) return; setLeaving(true); setLeaveFailed(false);
    const saved = !dirty || await queueRef.current?.flush();
    if (saved) { queueRef.current?.cancel(); router.push(href); }
    else { setLeaveFailed(true); setLeaving(false); }
  }
  const review = submissionReview(state.desired);
  const question = definition.questions[index];
  const passage = definition.passages.find(passage => passage.documentId === question.passage?.documentId) ?? question.passage;
  const media = [...questionMedia(question), ...(passage?.images ?? [])].filter((file, index, files) => files.findIndex(other => other.documentId === file.documentId) === index);
  const mediaBlocked = media.some(file => !loaded.has(file.documentId));
  const locked = !ready || expired || terminal || mediaBlocked || leaving || submitting || confirming || submitOutcome?.status === 'available';
  const retryAt = Math.max(state.failure?.status === 'rate-limited' ? state.failure.retryAt ?? 0 : 0, submitOutcome?.status === 'rate-limited' ? submitOutcome.retryAt ?? 0 : 0);
  const retryBlocked = !retryAllowed || Date.now() < retryAt;
  useEffect(() => {
    setRetryAllowed(Date.now() >= retryAt);
    if (Date.now() >= retryAt) return;
    const interval = window.setInterval(() => { if (Date.now() >= retryAt) { setRetryAllowed(true); clearInterval(interval); } }, 250);
    return () => clearInterval(interval);
  }, [retryAt]);
  // An unconfirmed submit (lost response, outage, conflict) retries the same attempt; it never starts another or claims success.
  const uncertain = !!submitOutcome && ['unavailable', 'conflict', 'rate-limited'].includes(submitOutcome.status);
  const canEdit = () => !locked && (!timed || effectiveRemainingSeconds(timing, serverNow.current()) > 0);
  if (submitOutcome?.status === 'available' && !transport.exit) return transport.confirmation(unsavedAtExpiry.current);
  return transport.boundary(<><QueueLifetime cancel={() => queueRef.current?.cancel()} /><section aria-label="Online test player" className="min-w-0 space-y-6 wrap-anywhere">
    {/* No breadcrumb while an attempt is open (P14-02, review F-4): leaving goes through the exit control, which saves first. */}
    <PageHeader title={terminal ? 'Test unavailable' : definition.title?.trim() || 'Assigned test'} />
    <div className="flex flex-wrap items-center gap-4">{linkEnd !== undefined && definition.durationSeconds === undefined && ready && <p>Complete this test by {centreDateText(new Date(Date.parse(linkEnd) - LINK_SUBMIT_MARGIN_SECONDS * 1000).toISOString())}</p>}{timed ? <p role="timer" aria-live="off" className="font-mono tabular-nums">Time left: {formatRemaining(remaining)}</p> : <p>No time limit</p>}<LiveMessage>{state.saving ? 'Saving answers…' : state.failure || dirty ? 'Unsaved changes' : 'Saved'}</LiveMessage></div>
    {!expired && <LiveMessage>{warning}</LiveMessage>}
    {expired && <LiveMessage urgent>Time is up. You can’t change your answers now. {submitAction ? 'We are checking your test.' : 'Your test has not been sent yet.'}{(dirty || unsavedAtExpiry.current) ? ' Some answers may not be saved.' : ''}</LiveMessage>}
    {submitOutcome && submitOutcome.status !== 'available' && submitOutcome.status !== 'busy' && <LiveMessage urgent>{submitOutcome.status === 'save-failed' ? 'We couldn’t save your latest answers. They are still here. Save again before you submit.' : submitOutcome.status === 'conflict' ? transport.messages?.submitConflict ?? 'Submission could not be confirmed. Reload to check your own attempt.' : (transport.messages?.failure ?? testFailureMessage)(submitOutcome)} We couldn't confirm your submission. Try again to check it.</LiveMessage>}
    {submitOutcome?.status === 'available' && transport.confirmation(unsavedAtExpiry.current)}
    {submitOutcome?.status === 'expired' && transport.expired}
    {submitting && <LiveMessage>Checking your test…</LiveMessage>}
    {state.failure && <LiveMessage urgent>{state.failure.status === 'conflict' ? transport.messages?.saveConflict ?? 'The server refused this save because the attempt is no longer editable. Reload to check its state.' : (transport.messages?.failure ?? testFailureMessage)(state.failure)} Your answers are still here. Answers that are not saved may be lost if you reload or leave.</LiveMessage>}
    <p>{timed ? 'Time continues if you leave. ' : ''}Your answers save as you go. Use this test in one tab only: answers saved in another tab replace these.</p>
    {!terminal && <><QuestionNavigation definition={definition} answers={state.desired} current={index} navigate={setIndex} />
    <div className="min-w-0 space-y-4 rounded-lg border border-border bg-card p-4 md:p-6">
      <h2 id="test-question-heading" ref={heading} tabIndex={-1} className="lms-section-title">Question {index + 1} of {definition.questions.length}</h2>
      {content[index]}
      {media.filter(file => !question.options.some(option => option.image?.documentId === file.documentId)).map(file => transport.image(file.documentId, file.name || 'Question image', report))}
      {mediaBlocked && <LiveMessage urgent>Required question images are unavailable. Answering is blocked until they load.</LiveMessage>}
      <fieldset disabled={locked} className="lms-choice-group"><legend className="lms-label mb-2">{question.answerMode === 'SINGLE' ? 'Choose one answer' : 'Choose all answers that apply'}</legend>
        {question.options.map((option, optionIndex) => <div key={optionIndex} className="lms-choice-row flex-wrap items-start"><input id={`test-${question.documentId}-${optionIndex}`} name={`test-${question.documentId}`} type={question.answerMode === 'SINGLE' ? 'radio' : 'checkbox'} className="lms-native-choice" checked={state.desired[index].selectedOptionIndices.includes(optionIndex)} onChange={() => { if (canEdit()) queueRef.current?.edit(selectOption(queueRef.current?.getState().desired ?? state.desired, question.documentId, optionIndex, question.answerMode === 'MULTIPLE')); }} /><label htmlFor={`test-${question.documentId}-${optionIndex}`} className="min-w-0 flex-1">{optionContent[index][optionIndex]}</label>{option.image && transport.image(option.image.documentId, option.image.name || `Option ${optionIndex + 1} image`, report)}</div>)}
      </fieldset>
      <div className="flex flex-wrap gap-3"><Button variant="outline" disabled={locked || !state.desired[index].selectedOptionIndices.length} onClick={() => { if (canEdit()) queueRef.current?.edit((queueRef.current?.getState().desired ?? state.desired).map((answer, answerIndex) => answerIndex === index ? { ...answer, selectedOptionIndices: [] } : answer)); }}>Clear answer</Button><Button variant="outline" disabled={!ready || expired || terminal || !dirty || state.saving || submitting || confirming || retryBlocked} onClick={() => { void queueRef.current?.flush(); }}>{state.failure ? 'Retry save' : 'Save answers now'}</Button></div>
      <div className="flex flex-wrap gap-3"><Button variant="outline" disabled={index === 0} onClick={() => setIndex(value => value - 1)}>Previous question</Button><Button variant="outline" disabled={index === definition.questions.length - 1} onClick={() => setIndex(value => value + 1)}>Next question</Button></div>
    </div>
    </>}{leaveFailed && <LiveMessage urgent>We couldn’t save before you left. Your answers are still here. Save again, or choose Leave with unsaved changes.</LiveMessage>}
    {submitAction && !terminal && <div className="space-y-3"><Button disabled={!ready || submitting || confirming || submitOutcome?.status === 'available' || retryBlocked} onClick={() => { if (expired) void send('TIMER_EXPIRED'); else if (uncertain) void send('EXPLICIT'); else setConfirming(true); }}>{expired || uncertain ? 'Retry submission' : 'Submit test'}</Button>
    <AlertDialog open={confirming} onOpenChange={setConfirming}><AlertDialogContent><AlertDialogTitle>Submit this test?</AlertDialogTitle><AlertDialogDescription>{review.answered} answered; {review.unanswered.length} unanswered. {review.total} questions in total. We will save your answers, then send them. You can’t change them after this.</AlertDialogDescription>{review.unanswered.length > 0 && <ul className="flex max-h-48 flex-wrap gap-3 overflow-y-auto">{review.unanswered.map(index => <li key={index}><Button variant="outline" onClick={() => { setConfirming(false); setIndex(index); }}>Review unanswered question {index + 1}</Button></li>)}</ul>}<div className="flex flex-wrap gap-3"><AlertDialogCancel asChild><Button variant="outline">Keep answering</Button></AlertDialogCancel><Button disabled={submitting} onClick={() => { void send('EXPLICIT'); }}>Confirm submit</Button></div></AlertDialogContent></AlertDialog></div>}
    {transport.exit && <div className="flex flex-wrap gap-4"><Button variant="outline" disabled={leaving || submitting} onClick={() => { void leave(transport.exit!.href); }}>{transport.exit.label}</Button>{(leaveFailed || (expired && dirty) || terminal) && <Button variant="outline" disabled={submitting} onClick={() => { queueRef.current?.cancel(); router.push(transport.exit!.href); }}>Leave with unsaved changes</Button>}</div>}
  </section></>);
}

function QueueLifetime({ cancel }: { cancel: () => void }) {
  const cancelRef = useRef(cancel); cancelRef.current = cancel;
  useEffect(() => () => cancelRef.current(), []);
  return null;
}
