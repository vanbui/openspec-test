import { FEEDBACK_JOB_STATUSES, type FeedbackJob, type FeedbackLatest, type MarkingCriterion, type TutorMarking } from './marking-schema';
import { rubricScore, type ReviewedDraft } from './marking-state';

/**
 * Advisory suggestion lifecycle (UI-SPEC "Advisory AI suggestions"). Only the safe four-field job summary and the
 * admitted Tutor detail are inputs; there is no invented status, progress, attempt or error field.
 */
export type FeedbackPhase = 'not-requested' | 'request-pending' | 'pending' | 'processing' | 'completed' | 'cancelled'
  | 'dead-letter' | 'unavailable' | 'inconsistent' | 'status-error';
export type Suggestions = Readonly<{ feedback: string; correction: string; rubric: ReviewedDraft['tutorRubric'] }>;
export type FeedbackState = Readonly<{
  phase: FeedbackPhase;
  /** The current linked job, as last confirmed by the server. */
  job?: FeedbackJob;
  /** Complete, valid suggestions for `job`; present only once completion is confirmed. */
  suggestions?: Suggestions;
  /** Increments on reset, refusal and every new intent; late responses from an older epoch are ignored. */
  epoch: number;
}>;

export const initialFeedbackState: FeedbackState = Object.freeze({ phase: 'not-requested', epoch: 0 });
const ACTIVE: readonly FeedbackPhase[] = ['pending', 'processing'];

/** Map a safe latest read; anything short of a complete known summary is inconsistent and fails closed. */
export function phaseFromLatest(latest: FeedbackLatest): { phase: FeedbackPhase; job?: FeedbackJob } {
  if (latest === null) return { phase: 'not-requested' };
  const { documentId, status, createdAt, completedAt } = latest;
  if (!documentId || !createdAt || completedAt === undefined || !FEEDBACK_JOB_STATUSES.includes(status as FeedbackJob['status'])) return { phase: 'inconsistent' };
  const job: FeedbackJob = { documentId, status: status as FeedbackJob['status'], createdAt, completedAt };
  const terminal = job.status === 'completed' || job.status === 'cancelled' || job.status === 'dead-letter';
  // Terminal work carries a completion time and active work none; any other pairing is not trusted.
  if (terminal !== (completedAt !== null)) return { phase: 'inconsistent' };
  return { phase: job.status, job };
}

/** Apply a status read to the state, keeping confirmed suggestions only for the same completed job. */
export function observeStatus(state: FeedbackState, latest: FeedbackLatest): FeedbackState {
  const next = phaseFromLatest(latest);
  const keep = next.phase === 'completed' && state.suggestions && state.job?.documentId === next.job?.documentId;
  return { epoch: state.epoch, phase: next.phase, ...(next.job ? { job: next.job } : {}), ...(keep ? { suggestions: state.suggestions } : {}) };
}

/** A committed request acknowledgement. A new intent hides any older suggestions until it is resolved. */
export function acknowledgeRequest(state: FeedbackState, job: FeedbackJob, created: boolean): FeedbackState {
  const sameJob = !created && state.job?.documentId === job.documentId;
  const observed = observeStatus(sameJob ? state : { epoch: state.epoch, phase: state.phase }, job);
  return { ...observed, epoch: created ? state.epoch + 1 : state.epoch };
}

/**
 * The three advisory drafts become adoptable only together, complete and valid against the exact criteria tiers.
 * A completed job whose drafts are missing, blank or malformed stays withheld (partial is an error, not ready).
 */
export function suggestionsFrom(row: TutorMarking, criteria: MarkingCriterion[] | undefined): Suggestions | undefined {
  const feedback = row.aiDraftFeedback, correction = row.aiDraftCorrection, raw = row.aiDraftRubric;
  if (typeof feedback !== 'string' || !feedback.trim() || typeof correction !== 'string' || !correction.trim() || !Array.isArray(raw)) return undefined;
  const rubric: ReviewedDraft['tutorRubric'] = [];
  for (const item of raw) {
    const keys = Object.keys(item);
    if (keys.length !== 2 || typeof item.criterionId !== 'string' || typeof item.points !== 'number') return undefined;
    rubric.push({ criterionId: item.criterionId, points: item.points });
  }
  const score = rubricScore(criteria, rubric);
  return score.valid && score.complete ? Object.freeze({ feedback, correction, rubric: Object.freeze(rubric) as ReviewedDraft['tutorRubric'] }) : undefined;
}

/** Confirm completion: suggestions only when the job is still the completed current one. */
export function confirmCompletion(state: FeedbackState, row: TutorMarking, criteria: MarkingCriterion[] | undefined, latest: FeedbackLatest): FeedbackState {
  const after = phaseFromLatest(latest);
  if (after.phase !== 'completed' || after.job?.documentId !== state.job?.documentId) return observeStatus(state, latest);
  const suggestions = suggestionsFrom(row, criteria);
  return suggestions ? { ...state, phase: 'completed', job: after.job, suggestions } : { epoch: state.epoch, phase: 'inconsistent', job: after.job };
}

/** Reset or refusal: clear every cached suggestion and invalidate all in-flight responses. */
export function clearFeedback(state: FeedbackState): FeedbackState {
  return { phase: 'not-requested', epoch: state.epoch + 1 };
}

export const feedbackPolling = (state: FeedbackState) => ACTIVE.includes(state.phase);

export function feedbackMessage(state: FeedbackState): string {
  switch (state.phase) {
    case 'not-requested': return 'No AI suggestions requested.';
    case 'request-pending': return 'Requesting AI suggestions…';
    case 'pending': return 'AI suggestions queued';
    case 'processing': return 'AI suggestions in progress';
    case 'completed': return state.suggestions ? 'AI suggestions ready — review before adopting.' : 'Checking AI suggestions…';
    case 'cancelled': return 'AI suggestions cancelled.';
    case 'dead-letter': return 'AI suggestions could not be prepared. Your marking has not changed.';
    case 'unavailable': return 'AI suggestions are unavailable. You can continue marking manually.';
    case 'inconsistent': return 'Suggestion status unavailable. Check again before requesting new suggestions.';
    case 'status-error': return 'Suggestion status could not be checked. Your marking has not changed.';
  }
}

/** Which explicit actions the current state permits; the caller adds capability and editability. */
export function feedbackActions(state: FeedbackState) {
  const { phase } = state;
  return {
    request: phase === 'not-requested',
    // Terminal work is retried only through its own current job id (approved retry semantics).
    retry: (phase === 'cancelled' || phase === 'dead-letter') && state.job ? state.job.documentId : undefined,
    check: phase === 'pending' || phase === 'processing' || phase === 'inconsistent' || phase === 'status-error' || (phase === 'completed' && !state.suggestions),
    adopt: phase === 'completed' && !!state.suggestions,
  };
}
