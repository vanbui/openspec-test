'use client';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { recordPracticeAnswer } from './practice-actions';
import { questionMedia, type DueItem } from './practice-schema';
import { beginAnswer, choose, initialPracticeState, nextQuestion, settleAnswer } from './practice-state';
import { AnnouncementContent } from '@/features/announcements/announcement-content';
import { PrivateImage } from '@/features/media/private-image';
import { FailureNotice, LiveMessage } from '@/features/shell/states';
const subscribe = () => () => {};
export function PracticeSession(props: { scope: string; subjectId: string; items: DueItem[]; content: ReactNode[]; optionContent?: ReactNode[][]; more: boolean }) {
  return <AnnouncementContent title="Practice unavailable" message="This practice is not available to you. Reload to check your session and access."><Session key={`${props.scope}:${props.subjectId}:${props.items.map(due => due.item.documentId).join(',')}`} {...props} /></AnnouncementContent>;
}
function Session({ scope, subjectId, items, content, optionContent, more }: { scope: string; subjectId: string; items: DueItem[]; content: ReactNode[]; optionContent?: ReactNode[][]; more: boolean }) {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const [state, setState] = useState(initialPracticeState);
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
  if (state.index >= items.length) return <section><h2 ref={heading} tabIndex={-1} className="lms-section-title">Practice complete — {state.recorded} answers recorded{more ? ' on this page' : ''}.</h2>{more && <p>More practice pages are available below.</p>}<Link href="/practice" className="lms-inline-link">Return to practice</Link></section>;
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
    <h2 ref={heading} tabIndex={-1} className="lms-section-title">Question {state.index + 1} of {items.length} on this page</h2>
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
    {state.phase === 'acknowledged' ? <><p>Explanation not provided.</p><Button disabled={!ready} onClick={() => setState(nextQuestion)}>Next question</Button></>
      : <Button disabled={!ready || blocked || !state.selected.length || state.phase === 'recording' || !!(state.retryAt && now < state.retryAt)} onClick={check}>{state.phase === 'retry' ? 'Retry answer' : state.phase === 'recording' ? 'Checking answer…' : 'Check answer'}</Button>}
    {state.phase === 'retry' && state.retryAt && <p>Please wait before retrying this answer.</p>}
  </section>;
}
