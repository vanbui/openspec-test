'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PrivateImage } from '@/features/media/private-image';
import { AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogDescription } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { saveMarking, readMarking, readMarkingControls, publishMarking, resetMarking, reauthorizeMarking, requestMarkingFeedback, readMarkingFeedbackStatus } from './marking-actions';
import { FeedbackControls } from './feedback-controls';
import { createFeedbackPoller, type FeedbackPoller } from './feedback-polling';
import { acknowledgeRequest, clearFeedback, confirmCompletion, feedbackPolling, initialFeedbackState, observeStatus, type FeedbackState } from './feedback-state';
import { markingSaveInputSchema, type MarkingSaveInput, type TutorMarking } from './marking-schema';
import { submittedLabel } from '@/features/writing/editor-state';
import { advisoryOnlyRevision, adoptSuggestion, undoAdoption, type Adoption, type AdoptionTarget, publishReady, transitionAcknowledged, maskMarking, type MarkingTransition, acknowledgeMarking, editMarking, initialMarkingState, markingAcknowledged, markingEditable, markingPersistence, reviewedDraft, rubricLines, rubricScore, sameMarkingContext, saveSnapshot, selectTier, type ReviewedDraft } from './marking-state';

function RubricSummary({ lines }: { lines: string[] }) {
  return lines.length ? <ul className="list-disc pl-6">{lines.map(line => <li key={line}>{line}</li>)}</ul> : <p>No rubric tiers selected.</p>;
}

export function MarkingWorkspace({ initial, scope, canSave, prompt }: { initial: TutorMarking; scope: string; canSave: boolean; prompt: ReactNode }) {
  const [state, setState] = useState(() => initialMarkingState(initial));
  const [activeScope, setActiveScope] = useState(scope);
  // Long-lived poller callbacks read the current scope, not the first render's.
  const scopeRef = useRef(scope); scopeRef.current = activeScope;
  const latestScope = useRef(scope);
  const [controls, setControls] = useState({ publish: false, reset: false, suggest: false });
  const [feedback, setFeedbackState] = useState<FeedbackState>(initialFeedbackState);
  const feedbackRef = useRef(feedback);
  const setFeedback = (next: FeedbackState) => { feedbackRef.current = next; setFeedbackState(next); };
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const feedbackFlight = useRef(false);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false); pausedRef.current = paused;
  const [replacing, setReplacing] = useState(false);
  const [adoption, setAdoption] = useState<Adoption>();
  const poller = useRef<FeedbackPoller | undefined>(undefined);
  const [review, setReview] = useState<MarkingTransition>();
  const [operation, setOperation] = useState<MarkingTransition>();
  const [notice, setNotice] = useState('');
  const [recovering, setRecovering] = useState(false);
  const [useInitialPrompt, setUseInitialPrompt] = useState(true);
  const [copyNotice, setCopyNotice] = useState('');
  const epoch = useRef(0);
  const pendingTransition = useRef<{ action: MarkingTransition; base: TutorMarking } | undefined>(undefined);
  const statusHeading = useRef<HTMLHeadingElement>(null);
  const current = useRef(state); current.current = state;
  const sentSnapshot = useRef<{ sequence: number; input: MarkingSaveInput } | undefined>(undefined);
  const departureOpener = useRef<HTMLAnchorElement | null>(null);
  const leaveAuthorized = useRef(false);
  const flight = useRef(false), mounted = useRef(true);
  const [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const [blocked, setBlocked] = useState<'refused' | 'expired' | 'conflict' | 'uncertain' | undefined>();
  const [latest, setLatest] = useState<TutorMarking>();
  const [destination, setDestination] = useState<string>();
  const error = useRef<HTMLDivElement>(null);
  const dirty = state.sequence !== state.acceptedSequence;
  const score = rubricScore(state.base.writingHomework.criteria, state.draft.tutorRubric);
  const overLimit = state.draft.tutorFeedback.length > 100000 || state.draft.tutorCorrection.length > 100000;
  const editable = canSave && markingEditable(state.base) && !blocked && !operation && !review;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  function accessLost(reason: 'expired' | 'refused') {
    poller.current?.halt(); setFeedback(clearFeedback(feedbackRef.current)); setAdoption(undefined); setReplacing(false);
    epoch.current += 1; setRecovering(true); setUseInitialPrompt(false); setDestination(undefined); setBlocked(reason); setLatest(undefined); setReview(undefined); setControls({ publish: false, reset: false, suggest: false });
    sentSnapshot.current = undefined; pendingTransition.current = undefined;
    setState(value => maskMarking(value)); setFailed(true);
  }
  useEffect(() => {
    let active = true;
    void readMarkingControls({ submissionId: initial.documentId, scope }).then(result => {
      if (!active || epoch.current !== 0) return;
      if (result?.status === 'available') setControls(result.data);
      else if (result?.status === 'expired' || result?.status === 'refused') accessLost(result.status);
    }).catch(() => {});
    return () => { active = false; };
  }, [initial.documentId, scope]);
  useEffect(() => {
    const instance = createFeedbackPoller({ check: () => checkFeedback(), visible: () => document.visibilityState === 'visible' });
    poller.current = instance;
    const visibility = () => instance.visibilityChanged();
    document.addEventListener('visibilitychange', visibility);
    return () => { instance.stop(); document.removeEventListener('visibilitychange', visibility); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial.documentId]);
  useEffect(() => {
    // Only with the confirmed suggestion capability; a status read never enqueues, it shows what already exists.
    if (!controls.suggest) return;
    void checkFeedback().then(active => { if (active) poller.current?.start(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controls.suggest]);
  useEffect(() => {
    const refuse = () => accessLost('refused');
    const storage = (event: StorageEvent) => { if (event.key === null || event.key.includes('auth')) refuse(); };
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('next-auth') : undefined;
    if (channel) channel.onmessage = refuse;
    window.addEventListener('pagehide', refuse); window.addEventListener('storage', storage);
    return () => { channel?.close(); window.removeEventListener('pagehide', refuse); window.removeEventListener('storage', storage); };
  }, []);
  useEffect(() => {
    const unload = (event: BeforeUnloadEvent) => { if (!leaveAuthorized.current && (dirty || flight.current)) { event.preventDefault(); event.returnValue = ''; } };
    const navigate = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest('a') : null;
      if (leaveAuthorized.current || (!dirty && !flight.current) || !link || link.target === '_blank' || link.hasAttribute('download') || link.getAttribute('href')?.startsWith('#') || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault(); event.stopPropagation(); departureOpener.current = link; setDestination(link.href);
    };
    const navigation = (window as Window & { navigation?: EventTarget }).navigation;
    const browserNavigate = (event: Event) => {
      const intent = event as Event & { canIntercept?: boolean; hashChange?: boolean; destination?: { url: string } };
      if (!intent.destination) return;
      // The router's own same-page history updates (refresh, revalidation) are not a departure.
      const target = new URL(intent.destination.url, window.location.href);
      if (target.origin === window.location.origin && target.pathname === window.location.pathname && target.search === window.location.search) return;
      if (!leaveAuthorized.current && (dirty || flight.current) && event.cancelable && intent.canIntercept && !intent.hashChange) {
        event.preventDefault(); setDestination(intent.destination.url);
      }
    };
    window.addEventListener('beforeunload', unload); document.addEventListener('click', navigate, true);
    navigation?.addEventListener('navigate', browserNavigate);
    return () => { window.removeEventListener('beforeunload', unload); document.removeEventListener('click', navigate, true); navigation?.removeEventListener('navigate', browserNavigate); };
  }, [dirty]);
  function edit(draft: ReviewedDraft) { setNotice(''); setState(value => editMarking(value, draft)); setFailed(false); }
  function focusError() { window.setTimeout(() => error.current?.focus(), 0); }
  async function save(leave?: string) {
    if (flight.current || !editable) return;
    const sent = current.current;
    const input = saveSnapshot(sent.base, activeScope, sent.draft);
    if (!input || !markingSaveInputSchema.safeParse(input).success) { setFailed(true); focusError(); return; }
    sentSnapshot.current = { sequence: sent.sequence, input };
    const started = epoch.current;
    flight.current = true; setBusy(true); setFailed(false); setNotice('');
    try {
      const result = await saveMarking(input);
      if (!mounted.current || epoch.current !== started) return;
      if (result.status === 'available' && markingAcknowledged(input, result.data) && result.data.student.documentId === sent.base.student.documentId && result.data.submissionText === sent.base.submissionText && result.data.writingHomework.documentId === sent.base.writingHomework.documentId) {
        setState(value => acknowledgeMarking(value, sent.sequence, input, result.data));
        if (leave && current.current.sequence === sent.sequence) { leaveAuthorized.current = true; window.location.assign(leave); }
        else if (leave) setDestination(undefined);
      } else {
        setFailed(true);
        if (result.status === 'refused' || result.status === 'expired' || result.status === 'not-found') accessLost(result.status === 'expired' ? 'expired' : 'refused');
        else setBlocked(result.status === 'conflict' ? 'conflict' : 'uncertain');
        focusError();
      }
    } catch { if (mounted.current && epoch.current === started) { setFailed(true); setBlocked('uncertain'); focusError(); } }
    finally { flight.current = false; if (mounted.current) setBusy(false); }
  }
  async function compare() {
    if (flight.current) return;
    const started = epoch.current;
    flight.current = true; setBusy(true);
    try {
      if (blocked === 'refused' || blocked === 'expired') {
        const result = await reauthorizeMarking({ submissionId: initial.documentId, scope: activeScope });
        if (!mounted.current || epoch.current !== started) return;
        if (result.status === 'available') {
          latestScope.current = result.data.scope; setControls(result.data.controls);
          setLatest(result.data.row); setBlocked('conflict');
        } else if (result.status === 'expired' || result.status === 'refused' || result.status === 'not-found') accessLost(result.status === 'expired' ? 'expired' : 'refused');
        else { setFailed(true); focusError(); }
        return;
      }
      const result = await readMarking({ submissionId: initial.documentId, scope: activeScope });
      if (!mounted.current || epoch.current !== started) return;
      if (result.status === 'available') {
        const transition = pendingTransition.current;
        if (transition && transitionAcknowledged(transition.action, transition.base, result.data)) {
          acceptTransition(transition.action, result.data); return;
        }
        const sent = sentSnapshot.current;
        if (blocked === 'uncertain' && sent && markingAcknowledged(sent.input, result.data)) {
          setState(value => acknowledgeMarking(value, sent.sequence, sent.input, result.data));
          setBlocked(undefined); setLatest(undefined); setFailed(false);
        } else { setLatest(result.data); if (pendingTransition.current) setNotice(pendingTransition.current.action === 'publish' ? 'Publish not confirmed. Check publication status before trying again.' : 'Marking was not reset. Your edits remain on this page. Check the latest marking before trying again.'); }
      }
      else if (result.status === 'refused' || result.status === 'not-found' || result.status === 'expired') { setLatest(undefined); accessLost(result.status === 'expired' ? 'expired' : 'refused'); }
      else { setFailed(true); focusError(); }
    } catch { if (mounted.current && epoch.current === started) { setFailed(true); focusError(); } }
    finally { flight.current = false; if (mounted.current) setBusy(false); }
  }
  function reconcile(discard: boolean) {
    if (!latest || (!discard && !sameMarkingContext(state.base, latest)) || flight.current) return;
    if (discard && !window.confirm('Discard your unsaved feedback, correction and rubric selections?')) return;
    setRecovering(false); setUseInitialPrompt(false); setActiveScope(latestScope.current);
    pendingTransition.current = undefined; sentSnapshot.current = undefined; setNotice('');
    setState(value => ({ ...initialMarkingState(latest), draft: discard ? reviewedDraft(latest) : value.draft,
      sequence: value.sequence + 1, acceptedSequence: discard ? value.sequence + 1 : value.acceptedSequence }));
    setBlocked(undefined); setLatest(undefined); setFailed(false);
  }
  function acceptTransition(action: MarkingTransition, row: TutorMarking) {
    poller.current?.halt(); setAdoption(undefined); setReplacing(false);
    if (action === 'reset') setFeedback(clearFeedback(feedbackRef.current));
    setState(initialMarkingState({ ...row, writingHomework: { ...current.current.base.writingHomework, ...row.writingHomework } }));
    pendingTransition.current = undefined; sentSnapshot.current = undefined;
    setBlocked(undefined); setLatest(undefined); setFailed(false); setReview(undefined);
    setNotice(action === 'publish' ? 'Published' : 'Marking reset. The essay remains submitted.');
    window.setTimeout(() => statusHeading.current?.focus(), 0);
  }
  async function mutate() {
    const action = review, base = current.current.base;
    if (!action || flight.current || blocked || !controls[action] || (action === 'publish' && !publishReady(current.current))) return;
    pendingTransition.current = { action, base };
    poller.current?.pause();
    const started = epoch.current;
    flight.current = true; setBusy(true); setOperation(action); setFailed(false); setNotice('');
    try {
      let result;
      try { result = await (action === 'publish' ? publishMarking : resetMarking)({ submissionId: base.documentId, scope: activeScope, expectedUpdatedAt: base.updatedAt }); }
      catch { result = { status: 'unavailable' as const, reason: 'network' as const }; }
      if (!mounted.current || epoch.current !== started) return;
      if (result.status === 'refused' || result.status === 'expired' || result.status === 'not-found') { accessLost(result.status === 'expired' ? 'expired' : 'refused'); return; }
      if (result.status !== 'available' && result.status !== 'conflict') {
        result = await readMarking({ submissionId: base.documentId, scope: activeScope });
        if (!mounted.current || epoch.current !== started) return;
      }
      if (result.status === 'available' && transitionAcknowledged(action, base, result.data)) acceptTransition(action, result.data);
      else if (result.status === 'expired' || result.status === 'refused' || result.status === 'not-found') accessLost(result.status === 'expired' ? 'expired' : 'refused');
      else { setReview(undefined); setBlocked(result.status === 'conflict' ? 'conflict' : 'uncertain'); setFailed(true);
        if (result.status === 'available') setLatest(result.data);
        setNotice(action === 'publish' ? 'Publish not confirmed. Check publication status before trying again.' : 'Marking was not reset. Your edits remain on this page. Check the latest marking before trying again.'); focusError(); }
    } catch {
      if (mounted.current && epoch.current === started) { setReview(undefined); setBlocked('uncertain'); setFailed(true);
        setNotice(action === 'publish' ? 'Publish not confirmed. Check publication status before trying again.' : 'Marking was not reset. Your edits remain on this page. Check the latest marking before trying again.'); focusError(); }
    } finally { flight.current = false; if (mounted.current) { setBusy(false); setOperation(undefined); if (!pausedRef.current) poller.current?.resume(); } }
  }
  /** One safe status read (and, once completed, one confirmed detail reread). Resolves whether checks should continue. */
  async function checkFeedback(): Promise<boolean> {
    if (feedbackFlight.current) return feedbackPolling(feedbackRef.current);
    const started = epoch.current, intent = feedbackRef.current.epoch;
    const stale = () => !mounted.current || epoch.current !== started || feedbackRef.current.epoch !== intent;
    feedbackFlight.current = true; setFeedbackBusy(true);
    try {
      const status = await readMarkingFeedbackStatus({ submissionId: initial.documentId, scope: scopeRef.current });
      if (stale()) return false;
      if (status.status === 'expired') { accessLost('expired'); return false; }
      // A refused status read closes suggestions only; detail, save and transitions keep their own refusal handling.
      if (status.status === 'refused' || status.status === 'not-found') { setFeedback({ ...clearFeedback(feedbackRef.current), phase: 'unavailable' }); return false; }
      if (status.status !== 'available') { setFeedback({ ...feedbackRef.current, phase: 'status-error' }); return false; }
      let next = observeStatus(feedbackRef.current, status.data);
      if (next.phase === 'completed' && !next.suggestions) {
        setFeedback(next);
        const detail = await readMarking({ submissionId: initial.documentId, scope: scopeRef.current });
        if (stale()) return false;
        if (detail.status !== 'available') {
          if (detail.status === 'refused' || detail.status === 'expired') accessLost(detail.status); else setFeedback({ ...next, phase: 'status-error' });
          return false;
        }
        // The job must still be the completed current one after the detail read.
        const after = await readMarkingFeedbackStatus({ submissionId: initial.documentId, scope: scopeRef.current });
        if (stale()) return false;
        if (after.status !== 'available') { setFeedback({ ...next, phase: 'status-error' }); return false; }
        next = confirmCompletion(next, detail.data, current.current.base.writingHomework.criteria, after.data);
        if (next.suggestions) {
          setReplacing(false);
          // Completion changed only advisory fields: take the new revision as base and keep the local draft untouched.
          const base = current.current.base, row = detail.data;
          if (advisoryOnlyRevision(base, row)) {
            setState(value => ({ ...value, base: { ...row, writingHomework: { ...value.base.writingHomework, ...row.writingHomework } } }));
          }
        }
      }
      setFeedback(next);
      return feedbackPolling(next);
    } catch { if (!stale()) setFeedback({ ...feedbackRef.current, phase: 'status-error' }); return false; }
    finally { feedbackFlight.current = false; if (mounted.current) setFeedbackBusy(false); }
  }
  async function requestSuggestions(retryOfJobId?: string) {
    if (feedbackFlight.current || !controls.suggest || !markingEditable(current.current.base) || blocked) return;
    const started = epoch.current, previous = feedbackRef.current;
    feedbackFlight.current = true; setFeedbackBusy(true); setPaused(false);
    setFeedback({ ...previous, phase: 'request-pending' });
    let reconcile = false;
    try {
      const result = await requestMarkingFeedback({ submissionId: initial.documentId, scope: scopeRef.current, ...(retryOfJobId ? { retryOfJobId } : {}) });
      if (!mounted.current || epoch.current !== started) return;
      if (result.status === 'available') {
        setReplacing(!!previous.suggestions && result.data.created);
        const next = acknowledgeRequest(previous, result.data.job, result.data.created);
        setFeedback(next);
        // A new intent moves the submission's revision (advisory link only): rebase so the next save does not conflict.
        if (result.data.created) await rebaseAdvisory(started);
        if (feedbackPolling(next)) poller.current?.start();
        else if (next.phase === 'completed') reconcile = true;
      } else if (result.status === 'refused' || result.status === 'expired' || result.status === 'not-found') accessLost(result.status === 'expired' ? 'expired' : 'refused');
      else if (result.status === 'unavailable' && result.reason === 'service') setFeedback({ ...previous, phase: 'unavailable' });
      // A conflict or an ambiguous outcome is reconciled from the latest status before anything else is requested.
      else { setFeedback(previous); reconcile = true; }
    } catch { if (mounted.current && epoch.current === started) { setFeedback(previous); reconcile = true; } }
    finally { feedbackFlight.current = false; if (mounted.current) setFeedbackBusy(false); }
    if (reconcile && mounted.current && epoch.current === started && await checkFeedback()) poller.current?.start();
  }
  async function rebaseAdvisory(started: number) {
    try {
      const detail = await readMarking({ submissionId: initial.documentId, scope: scopeRef.current });
      if (!mounted.current || epoch.current !== started || detail.status !== 'available') return;
      const row = detail.data;
      if (advisoryOnlyRevision(current.current.base, row)) {
        setState(value => ({ ...value, base: { ...row, writingHomework: { ...value.base.writingHomework, ...row.writingHomework } } }));
      }
    } catch { /* the normal comparison flow still covers a later conflict */ }
  }
  function adopt(target: AdoptionTarget) {
    const suggestions = feedbackRef.current.suggestions;
    if (!suggestions || !editable) return;
    const result = adoptSuggestion(current.current, target, suggestions);
    setNotice(''); setFailed(false); setState(result.state); setAdoption(result.adoption);
    window.setTimeout(() => (target === 'rubric' ? document.querySelector<HTMLInputElement>('#rubric input[type="radio"]') : document.getElementById(target))?.focus(), 0);
  }
  function undo() {
    if (!adoption) return;
    const restored = undoAdoption(current.current, adoption);
    if (restored) setState(restored);
    setAdoption(undefined);
  }
  async function copyDraft() {
    const draft = current.current.draft;
    const text = `Feedback for Student\n${draft.tutorFeedback}\nCorrected writing for Student\n${draft.tutorCorrection}\nRubric selections\n${rubricLines(undefined, draft.tutorRubric).join('\n')}`;
    try { await navigator.clipboard.writeText(text); setCopyNotice('Unsaved marking copied.'); }
    catch { setCopyNotice('Copy unavailable. Select the text in the read-only fields below and copy it.'); }
  }
  const masked = blocked === 'refused' || blocked === 'expired';
  const persistence = busy && blocked ? 'Loading latest marking…' : markingPersistence(state, busy, failed);
  return <div className="min-w-0 space-y-6 break-words">
    <h1 ref={statusHeading} tabIndex={-1} className="text-2xl font-medium">{masked ? 'Marking unavailable' : state.base.writingHomework.title || 'Marking'}</h1>
    <p role="status" aria-live="polite">{operation === 'publish' ? 'Publishing marking…' : operation === 'reset' ? 'Resetting marking…' : notice || persistence}</p>
    <p>Unsaved marking is kept only on this page. Closing or reloading this tab can lose your edits. Browser departure warnings are best effort.</p>
    {failed && <div ref={error} tabIndex={-1} role="alert" className="rounded-lg border border-border p-4 text-destructive">
      <p>{pendingTransition.current && notice ? notice : blocked === 'expired' ? 'Your session has ended. Your unsaved marking is still on this page. Keep this tab open while signing in.' : blocked === 'refused' ? 'Access ended. Your unsaved marking cannot be saved here.' : blocked === 'conflict' ? 'Marking changed on the server. Compare latest marking before saving.' : blocked === 'uncertain' ? 'The save outcome is uncertain. Compare latest marking before saving again.' : persistence}</p>
      {overLimit && <><a href="#feedback" className="lms-inline-link">Check feedback length</a><a href="#correction" className="lms-inline-link">Check correction length</a></>}
    </div>}
    {masked || recovering ? <section aria-label="Unsaved marking recovery" className="space-y-4">
      <h2 className="text-xl font-medium">Your unsaved marking</h2>
      <label htmlFor="recovery-feedback">Feedback for Student</label><textarea id="recovery-feedback" readOnly value={state.draft.tutorFeedback} className="w-full border border-input bg-background text-foreground" />
      <label htmlFor="recovery-correction">Corrected writing for Student</label><textarea id="recovery-correction" readOnly value={state.draft.tutorCorrection} className="w-full border border-input bg-background text-foreground" />
      <RubricSummary lines={rubricLines(undefined, state.draft.tutorRubric)} />
      <Button variant="outline" onClick={() => void copyDraft()}>Copy unsaved marking</Button><p role="status">{copyNotice}</p>
      {blocked === 'expired' && <a href="/sign-in?returnTo=%2Fmarking" target="_blank" rel="noopener noreferrer" className="lms-inline-link">Sign in again</a>}
      <Button variant="outline" disabled={busy} onClick={compare}>Reauthorize and compare marking</Button>
    </section> : <>
      <p>{state.base.student.displayName || 'Student name unavailable'} · {state.base.published && state.base.releasedAt ? 'Published' : 'Not published'}</p>
      {state.base.published && state.base.releasedAt && <p>Published at <time dateTime={state.base.releasedAt}>{submittedLabel(state.base.releasedAt)}</time></p>}
      <nav aria-label="Marking sections" className="flex flex-wrap gap-4"><a href="#essay" className="lms-inline-link">Go to essay</a><a href="#feedback" className="lms-inline-link">Go to feedback</a><a href="#rubric" className="lms-inline-link">Go to rubric</a></nav>
      <div className="grid min-w-0 gap-6 xl:grid-cols-2">
        <section aria-label="Submitted writing" className="min-w-0 space-y-4 rounded-lg border border-border p-4 md:p-6">
          <details open><summary className="cursor-pointer">Writing prompt</summary>{useInitialPrompt ? prompt : <p className="whitespace-pre-wrap">{state.base.writingHomework.promptText || 'Marking context incomplete. The prompt needed for publishing is unavailable.'}</p>}
            {state.base.writingHomework.promptImage && <PrivateImage fileId={state.base.writingHomework.promptImage.documentId || ''} scope={activeScope} alt="Writing prompt image" />}
          </details>
          <h2 id="essay" className="scroll-mt-24 text-xl font-medium">Submitted essay</h2>
          <div className="whitespace-pre-wrap [overflow-wrap:anywhere]">{state.base.submissionText}</div>
        </section>
        <form aria-label="Reviewed marking" className="min-w-0 space-y-6 rounded-lg border border-border p-4 md:p-6" onSubmit={event => { event.preventDefault(); void save(); }}>
          <h2 className="text-xl font-medium">Reviewed marking</h2>
          <p>Reviewed feedback and correction become visible to the Student after publish.</p>
          {(['tutorFeedback', 'tutorCorrection'] as const).map((field, index) => {
            const id = index === 0 ? 'feedback' : 'correction', label = index === 0 ? 'Feedback for Student' : 'Corrected writing for Student';
            const invalid = state.draft[field].length > 100000;
            return <div key={field} className="space-y-2">
              <label htmlFor={id} className="font-medium">{label}</label>
              <textarea id={id} value={state.draft[field]} readOnly={!editable} onChange={event => edit({ ...current.current.draft, [field]: event.target.value })} aria-invalid={invalid} aria-describedby={`${id}-count ${id}-help`} className="min-h-64 w-full resize-y scroll-mt-24 rounded-lg border border-input bg-background p-4 text-foreground focus-visible:outline-2 focus-visible:outline-ring" />
              <p id={`${id}-count`} className="text-sm tabular-nums">{state.draft[field].length.toLocaleString('en-AU')} of 100,000 characters</p>
              <p id={`${id}-help`}>{invalid ? `Keep ${id} to 100,000 characters or fewer before saving.` : !state.base[field] ? `No ${id} saved yet.` : 'Plain text reviewed marking.'}</p>
            </div>;
          })}
          <section id="rubric" aria-label="Rubric" className="scroll-mt-24 space-y-4">
            <h3 className="text-xl font-medium">Rubric</h3>
            {!score.valid && <p>Marking context incomplete. The rubric needed for publishing is unavailable.</p>}
            {state.base.writingHomework.criteria?.map((criterion, index) => <fieldset key={criterion.documentId || index} disabled={!editable || !score.valid} className="min-w-0 space-y-2">
              <legend className="font-medium">{criterion.name || `Criterion ${index + 1}`}</legend><p>{criterion.description}</p>
              {criterion.tiers?.map((tier, tierIndex) => {
                const checked = state.draft.tutorRubric.some(item => item.criterionId === criterion.documentId && item.points === tier.points);
                return <label key={tierIndex} className="flex min-h-12 cursor-pointer items-start gap-2 rounded-lg border border-border p-2">
                  <input type="radio" name={`criterion-${index}`} checked={checked} onChange={() => { if (criterion.documentId && tier.points !== undefined) edit(selectTier(current.current.draft, criterion.documentId, tier.points)); }} className="mt-1 accent-primary focus-visible:outline-2 focus-visible:outline-ring" />
                  <span>{tier.description || 'Descriptor unavailable'} · {tier.points ?? 'Unavailable'} points{checked && ' · Selected'}</span>
                </label>;
              })}
            </fieldset>)}
            <output className="block tabular-nums">{score.valid && score.complete ? `Final score: ${score.total} points` : `Subtotal: ${score.total} points · ${state.draft.tutorRubric.length} of ${state.base.writingHomework.criteria?.length ?? 0} criteria selected`}</output>
            {!score.complete && <p>Choose one tier for each criterion before publishing. Incomplete marking can be saved.</p>}
          </section>
          {!canSave && <p>You do not have permission to save marking.</p>}
          <Button type="submit" disabled={!editable || busy || overLimit || (!score.valid && state.draft.tutorRubric.length > 0)}>{busy && !blocked && !operation ? 'Saving marking…' : failed ? 'Retry marking save' : 'Save marking'}</Button>
        </form>
      </div>
      <section aria-label="Publication" className="space-y-4">
        {dirty && <p>Save marking before publishing</p>}
        <Button disabled={busy || !!blocked || !controls.publish || !publishReady(state)} onClick={() => setReview('publish')}>Review and publish</Button>
        <Button variant="outline" disabled={busy || !!blocked || !controls.reset || state.base.submissionStatus !== 'SUBMITTED'} onClick={() => setReview('reset')}>Reset marking</Button>
      </section>
      <FeedbackControls state={feedback} allowed={controls.suggest && editable} busy={feedbackBusy} paused={paused}
        draft={state.draft} criteria={state.base.writingHomework.criteria} replacing={replacing}
        undo={adoption && state.sequence === adoption.sequence && state.acceptedSequence !== adoption.sequence ? adoption.target : undefined}
        onRequest={() => void requestSuggestions()} onRetry={id => void requestSuggestions(id)}
        onCheck={() => void checkFeedback().then(active => { if (active) poller.current?.start(); })}
        onPause={() => { setPaused(true); poller.current?.pause(); }} onResume={() => { setPaused(false); poller.current?.resume(); }}
        onAdopt={adopt} onUndo={undo} />
    </>}
    {blocked === 'uncertain' && pendingTransition.current?.action === 'publish' && <Button variant="outline" disabled={busy} onClick={compare}>Check publication status</Button>}
    {blocked && !masked && !recovering && <Button variant="outline" disabled={busy} onClick={compare}>Compare latest marking</Button>}
    {latest && !masked && <section aria-label="Latest marking comparison" className="space-y-4 rounded-lg border border-border p-4">
      <h2 className="text-xl font-medium">Latest marking comparison</h2>
      <p>{latest.published || latest.releasedAt ? 'Published' : 'Not published'}</p>
      <h3>Your unsaved marking</h3><p className="whitespace-pre-wrap">{state.draft.tutorFeedback}</p><p className="whitespace-pre-wrap">{state.draft.tutorCorrection}</p><RubricSummary lines={rubricLines(state.base.writingHomework.criteria, state.draft.tutorRubric)} />
      <h3>Current server marking</h3><p className="whitespace-pre-wrap">{latest.tutorFeedback ?? 'No feedback saved yet.'}</p><p className="whitespace-pre-wrap">{latest.tutorCorrection ?? 'No correction saved yet.'}</p><RubricSummary lines={rubricLines(state.base.writingHomework.criteria, latest.tutorRubric)} />
      {!sameMarkingContext(state.base, latest) && <p>The server marking is closed or its context changed. Your draft cannot be reapplied here.</p>}
      <Button variant="outline" disabled={busy} onClick={() => reconcile(true)}>Use latest marking</Button>
      <Button variant="outline" disabled={busy || !sameMarkingContext(state.base, latest)} onClick={() => reconcile(false)}>Reapply my marking</Button>
    </section>}
    <a href="/marking" className="lms-inline-link">Return to marking</a>
    <AlertDialog open={!!destination} onOpenChange={open => { if (!open && !busy) setDestination(undefined); }}><AlertDialogContent className="max-h-[85dvh] overflow-y-auto" onOpenAutoFocus={event => { event.preventDefault(); window.setTimeout(() => document.getElementById('keep-editing')?.focus(), 0); }} onCloseAutoFocus={event => { event.preventDefault(); departureOpener.current?.focus(); }}>
      <AlertDialogTitle>Leave unsaved marking?</AlertDialogTitle><AlertDialogDescription>Your latest feedback, correction and rubric selections have not been saved. Leaving without saving discards these local edits.</AlertDialogDescription>
      <Button id="keep-editing" variant="outline" autoFocus onClick={() => setDestination(undefined)}>Keep editing</Button>
      <Button disabled={busy || !editable || overLimit} onClick={() => void save(destination)}>Save marking and leave</Button>
      <Button variant="outline" disabled={busy} onClick={() => { leaveAuthorized.current = true; window.location.assign(destination!); }}>Leave without saving</Button>
    </AlertDialogContent></AlertDialog>
    <AlertDialog open={!!review} onOpenChange={open => { if (!open && !busy) setReview(undefined); }}>
      <AlertDialogContent className="max-h-[85dvh] overflow-y-auto" onOpenAutoFocus={event => { event.preventDefault(); window.setTimeout(() => document.getElementById('keep-marking')?.focus(), 0); }} onCloseAutoFocus={event => { event.preventDefault(); statusHeading.current?.focus(); }}>
        <AlertDialogTitle>{review === 'publish' ? 'Publish marking?' : 'Reset marking?'}</AlertDialogTitle>
        <AlertDialogDescription>{review === 'publish' ? 'Publishing makes this saved feedback, correction, rubric and score visible to the Student.' : "This clears feedback, correction, rubric, score, suggestions and publication. Running suggestions are cancelled. Your unsaved marking will be discarded after reset. The Student's essay remains submitted."}</AlertDialogDescription>
        {review === 'publish' && <section aria-label="Saved marking to publish" className="min-w-0 break-words">
          <h2>Feedback for Student</h2><p className="whitespace-pre-wrap">{state.base.tutorFeedback || 'No feedback saved yet.'}</p>
          <h2>Corrected writing for Student</h2><p className="whitespace-pre-wrap">{state.base.tutorCorrection || 'No correction saved yet.'}</p>
          <RubricSummary lines={rubricLines(state.base.writingHomework.criteria, state.base.tutorRubric)} /><p>Final score: {state.base.finalScore} points</p>
        </section>}
        <Button id="keep-marking" variant="outline" disabled={busy} onClick={() => setReview(undefined)}>{review === 'publish' ? 'Keep reviewing' : 'Keep marking'}</Button>
        <Button variant={review === 'reset' ? 'outline' : 'default'} className={review === 'reset' ? 'border-destructive text-destructive' : undefined} disabled={busy} onClick={() => void mutate()}>{review === 'publish' ? 'Publish marking' : 'Reset marking'}</Button>
      </AlertDialogContent>
    </AlertDialog>
  </div>;
}
