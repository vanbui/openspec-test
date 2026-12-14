import type { AnswerSnapshot } from './answer-snapshot';
import type { AutosaveQueue } from './autosave-queue';
import type { Outcome } from './result-service';
import type { SubmissionOrigin } from './test-schema';
export type SubmitOutcome = Outcome<{ documentId: string }> | { status: 'save-failed' } | { status: 'busy' };
/** One mounted player has one submit flight. Expiry cancels writes without extending time. */
export function createSubmitState(queue: AutosaveQueue, submit: (origin: SubmissionOrigin) => Promise<Outcome<{ documentId: string }>>, expired: () => boolean) {
  let busy = false, submitted = false;
  /** The origin is the caller's: EXPLICIT for the Student's submit, TIMER_EXPIRED only for the timer path and its retry. */
  return async function send(origin: SubmissionOrigin = 'EXPLICIT'): Promise<SubmitOutcome> {
    if (busy || submitted) return { status: 'busy' };
    busy = true;
    try {
      if (expired()) { queue.cancel(); await queue.flush(); }
      else {
        const saved = await queue.flush();
        if (expired()) { queue.cancel(); await queue.flush(); }
        else if (!saved) return { status: 'save-failed' };
      }
      const result = await submit(origin);
      submitted = result.status === 'available';
      return result;
    } catch { return { status: 'unavailable', reason: 'network' }; }
    finally { busy = false; }
  };
}

export function submissionReview(answers: AnswerSnapshot) {
  const unanswered = answers.flatMap((answer, index) => answer.selectedOptionIndices.length ? [] : [index]);
  return { answered: answers.length - unanswered.length, unanswered, total: answers.length };
}
