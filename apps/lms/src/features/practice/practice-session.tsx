'use client';
import { createContext, useActionState, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { recordPracticeAnswer, startPractice, type StartPracticeState } from './practice-actions';
import type { PracticeTopic, SelectionInput } from './practice-schema';
import { NativeSelect } from '@/components/ui/native-select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { questionMedia, type DueItem } from './practice-schema';
import { beginAnswer, choose, initialPracticeState, nextQuestion, settleAnswer } from './practice-state';
import { AnnouncementContent } from '@/features/announcements/announcement-content';
import { PrivateImage } from '@/features/media/private-image';
import { SafeMath } from '@/features/content/safe-math';
import { FailureNotice, LiveMessage } from '@/features/shell/states';
const subscribe = () => () => {};
/** True while the current question holds a selection the server hasn't acknowledged (R8 change-topic confirmation). */
const Dirty = createContext<{ dirty: boolean; set: (value: boolean) => void }>({ dirty: false, set: () => {} });
export function PracticeWorkspace({ children }: { children: ReactNode }) {
  const [dirty, set] = useState(false);
  return <Dirty value={{ dirty, set }}>{children}</Dirty>;
}

/** Topic and review choices are a read-only GET; changing them over an unacknowledged answer asks first. */
export function PracticeFilters({ action, levelId, topics, knowledgePointId, review }: {
  action: string; levelId: string; topics: PracticeTopic[]; knowledgePointId?: string; review: 'due' | 'all';
}) {
  const { dirty } = useContext(Dirty);
  const form = useRef<HTMLFormElement>(null);
  const [confirming, setConfirming] = useState(false);
  return <form ref={form} action={action} method="get" className="grid min-w-0 gap-4 md:grid-cols-2 md:items-end"
    onSubmit={event => { if (dirty) { event.preventDefault(); setConfirming(true); } }}>
    <input type="hidden" name="levelId" value={levelId} />
    <div className="grid min-w-0 gap-2">
      <label htmlFor="practice-topic" className="lms-label">Topic</label>
      <NativeSelect id="practice-topic" name="knowledgePointId" defaultValue={knowledgePointId ?? ''}>
        <option value="">All topics</option>
        {topics.map(topic => <option key={topic.knowledgePointId} value={topic.knowledgePointId} disabled={!topic.title.trim()}>
          {topic.title.trim() || 'Topic details unavailable'}{topic.questionCount === 0 ? ' (No questions available for this topic)' : ''}
        </option>)}
      </NativeSelect>
    </div>
    <fieldset className="grid min-w-0 gap-2"><legend className="lms-label mb-2">Questions</legend>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {([['due', 'Due for review'], ['all', 'All selected questions']] as const).map(([value, label]) => <label key={value} className="lms-choice-row">
          <input className="lms-native-choice" type="radio" name="review" value={value} defaultChecked={review === value} />{label}
        </label>)}
      </div>
    </fieldset>
    <Button type="submit" variant="outline" className="w-fit">Show questions</Button>
    <AlertDialog open={confirming} onOpenChange={setConfirming}>
      <AlertDialogContent>
        <AlertDialogTitle className="lms-section-title">Change topic?</AlertDialogTitle>
        <AlertDialogDescription>Your selected answer hasn't been checked yet.</AlertDialogDescription>
        <div className="flex flex-wrap gap-3"><AlertDialogCancel asChild><Button variant="outline">Keep practising</Button></AlertDialogCancel>
          <AlertDialogAction asChild><Button onClick={() => form.current?.submit()}>Change topic</Button></AlertDialogAction></div>
      </AlertDialogContent>
    </AlertDialog>
  </form>;
}

/** The only selection write: one explicit Start practice, pending in place, retry-safe on failure. */
export function StartPractice({ input }: { input: SelectionInput }) {
  const [state, action, pending] = useActionState<StartPracticeState, FormData>(startPractice.bind(null, input), { status: 'idle' });
  return <form action={action} className="grid min-w-0 gap-2">
    <Button type="submit" disabled={pending || state.status === 'refused'} className="w-full sm:w-fit">{pending ? 'Starting practice…' : 'Start practice'}</Button>
    <LiveMessage>{state.status === 'idle' ? '' : state.message}</LiveMessage>
  </form>;
}
export function PracticeSession(props: { scope: string; subjectId: string; items: DueItem[]; content: ReactNode[]; optionContent?: ReactNode[][]; more: boolean; finished?: ReactNode }) {
  return <AnnouncementContent title="Practice unavailable" message="This practice is not available to you. Reload to check your session and access."><Session key={`${props.scope}:${props.subjectId}:${props.items.map(due => due.item.documentId).join(',')}`} {...props} /></AnnouncementContent>;
}
function Session({ scope, subjectId, items, content, optionContent, more, finished }: { scope: string; subjectId: string; items: DueItem[]; content: ReactNode[]; optionContent?: ReactNode[][]; more: boolean; finished?: ReactNode }) {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const [state, setState] = useState(initialPracticeState);
  const { set: setDirty } = useContext(Dirty);
  const dirty = state.selected.length > 0 && state.phase !== 'acknowledged' && state.phase !== 'refused';
  useEffect(() => { setDirty(dirty); }, [dirty, setDirty]);
  useEffect(() => () => setDirty(false), [setDirty]);
  const [loaded, setLoaded] = useState<Set<string>>(() => new Set());
  const report = useCallback((id: string, success: boolean) => setLoaded(previous => { if (previous.has(`${state.index}:${id}`) === success) return previous; const next = new Set(previous); if (success) next.add(`${state.index}:${id}`); else next.delete(`${state.index}:${id}`); return next; }), [state.index]);
  const [now, setNow] = useState(0);
  const inFlight = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (state.index > 0) heading.current?.focus(); }, [state.index]);
  useEffect(() => {
    if (!state.retryAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [state.retryAt]);
  if (state.phase === 'refused') return <FailureNotice message="This practice is not available to you. Reload to check your session and access." />;
  // C8c once the complete selection is answered; the legacy paged list keeps its own completion copy.
  if (state.index >= items.length) return finished ? <section className="grid gap-3"><h2 ref={heading} tabIndex={-1} className="lms-section-title">Practice finished</h2><p>Your answers are saved.</p>{finished}</section>
    : <section><h2 ref={heading} tabIndex={-1} className="lms-section-title">Practice complete — {state.recorded} answers recorded{more ? ' on this page' : ''}.</h2>{more && <p>More practice pages are available below.</p>}<Link href="/practice" className="lms-inline-link">Return to practice</Link></section>;
  const due = items[state.index];
  const question = due.item.question;
  const media = questionMedia(question);
  const blocked = media.some(file => !loaded.has(`${state.index}:${file.documentId}`));
  async function check() {
    if (!ready || blocked || inFlight.current) return;
    const recording = beginAnswer(state, due, () => crypto.randomUUID(), Date.now(), !blocked);
    if (recording === state || !recording.pending) return;
    inFlight.current = true; setState(recording);
    try { setState(settleAnswer(recording, await recordPracticeAnswer({ scope, subjectId, answer: recording.pending }))); }
    catch { setState(settleAnswer(recording, { status: 'unavailable', reason: 'network' })); }
    finally { inFlight.current = false; }
  }
  const locked = !ready || state.phase !== 'choosing' || blocked;
  return <section className="min-w-0 space-y-6 rounded-lg border border-border bg-card p-6">
    <h2 ref={heading} tabIndex={-1} className="lms-section-title">Question {state.index + 1} of {items.length}{more ? ' on this page' : ''}</h2>
    {content[state.index]}
    {media.filter(file => !question.options.some(option => option.image?.documentId === file.documentId)).map(file => <PrivateImage key={`${due.item.documentId}:${file.documentId}`} fileId={file.documentId} scope={scope} alt={file.name || "Practice question image"} onReady={report} />)}
    {blocked && <LiveMessage urgent>Required question images are unavailable. Answering is blocked.</LiveMessage>}
    <fieldset disabled={!ready || state.phase !== 'choosing'} className="lms-choice-group" aria-describedby="practice-answer-status"><legend className="lms-label mb-2">{question.answerMode === 'SINGLE' ? 'Choose one answer' : 'Choose all answers that apply'}</legend>
      {question.options.map((option, index) => <div key={index} className="lms-choice-row items-start">
        <input disabled={locked} id={`practice-option-${index}`} className="lms-native-choice" type={question.answerMode === 'SINGLE' ? 'radio' : 'checkbox'} name="practice-answer" checked={state.selected.includes(index)} onChange={() => setState(current => choose(current, index, question.answerMode === 'MULTIPLE'))} />
        <label htmlFor={`practice-option-${index}`} className="min-w-0 break-words">{optionContent?.[state.index]?.[index] ?? option.text}</label>
        {option.image && <PrivateImage key={`${due.item.documentId}:${option.image.documentId}`} fileId={option.image.documentId} scope={scope} alt={option.image.name || `Answer ${index + 1} image`} onReady={report} />}
      </div>)}
    </fieldset>
    <LiveMessage id="practice-answer-status" aria-live="polite">{state.phase === 'recording' ? 'Checking answer…' : state.phase === 'acknowledged' ? state.correct ? 'Correct' : 'Incorrect' : state.phase === 'retry' ? 'Your answer was not recorded. Retry this answer before continuing.' : 'Choose an answer before checking.'}</LiveMessage>
    {state.phase === 'acknowledged' ? <>{state.explanationHtml ? <SafeMath label="Explanation" html={state.explanationHtml} /> : <p>There is no explanation for this question.</p>}<Button disabled={!ready} onClick={() => setState(nextQuestion)}>Next question</Button></>
      : <Button disabled={!ready || blocked || !state.selected.length || state.phase === 'recording' || !!(state.retryAt && now < state.retryAt)} onClick={check}>{state.phase === 'retry' ? 'Retry answer' : state.phase === 'recording' ? 'Checking answer…' : 'Check answer'}</Button>}
    {state.phase === 'retry' && state.retryAt && <p>Please wait before retrying this answer.</p>}
  </section>;
}
