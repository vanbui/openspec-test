import { describe, expect, it } from 'vitest';
import { acknowledgeRequest, clearFeedback, confirmCompletion, feedbackActions, feedbackMessage, feedbackPolling, initialFeedbackState, observeStatus, phaseFromLatest, suggestionsFrom } from './feedback-state';
import type { TutorMarking } from './marking-schema';

const a = 'a'.repeat(24), b = 'b'.repeat(24), c1 = 'c'.repeat(24), c2 = 'd'.repeat(24);
const at = '2026-11-14T01:00:00.000Z', done = '2026-11-14T01:00:05.000Z';
type Status = 'pending' | 'processing' | 'completed' | 'cancelled' | 'dead-letter';
const job = (status: Status, documentId = a) => ({ documentId, status, createdAt: at, completedAt: ['pending', 'processing'].includes(status) ? null : done });
const criteria = [{ documentId: c1, name: 'Ideas', tiers: [{ points: 0 }, { points: 2 }] }, { documentId: c2, name: 'Language', tiers: [{ points: 0 }, { points: 3 }] }];
const row = (patch: Partial<TutorMarking> = {}): TutorMarking => ({ documentId: 's'.repeat(24), submissionText: 'Essay', submissionStatus: 'SUBMITTED', updatedAt: at,
  student: { documentId: 'p'.repeat(24) }, writingHomework: { documentId: 'h'.repeat(24), criteria },
  aiDraftFeedback: 'Kind feedback.', aiDraftCorrection: 'Corrected.', aiDraftRubric: [{ criterionId: c1, points: 2 }, { criterionId: c2, points: 0 }], ...patch });

describe('suggestion lifecycle', () => {
  it('maps every actual status and no-job; unknown or inconsistent summaries fail closed', () => {
    expect(phaseFromLatest(null)).toEqual({ phase: 'not-requested' });
    for (const status of ['pending', 'processing', 'completed', 'cancelled', 'dead-letter'] as const) expect(phaseFromLatest(job(status)).phase).toBe(status);
    for (const latest of [{ ...job('pending'), status: 'failed' }, { ...job('pending'), status: undefined }, { ...job('completed'), completedAt: null },
      { ...job('pending'), completedAt: done }, { status: 'pending' }]) expect(phaseFromLatest(latest).phase).toBe('inconsistent');
  });
  it('polls only active work and offers the approved actions per state', () => {
    expect(feedbackPolling(observeStatus(initialFeedbackState, job('pending')))).toBe(true);
    expect(feedbackPolling(observeStatus(initialFeedbackState, job('processing')))).toBe(true);
    for (const status of ['completed', 'cancelled', 'dead-letter'] as const) expect(feedbackPolling(observeStatus(initialFeedbackState, job(status)))).toBe(false);
    expect(feedbackActions(initialFeedbackState)).toMatchObject({ request: true, retry: undefined, adopt: false });
    // Terminal work retries only through its own current id; an empty request would be refused.
    expect(feedbackActions(observeStatus(initialFeedbackState, job('dead-letter')))).toMatchObject({ request: false, retry: a });
    expect(feedbackActions(observeStatus(initialFeedbackState, job('cancelled')))).toMatchObject({ request: false, retry: a });
    expect(feedbackActions(observeStatus(initialFeedbackState, { status: 'x' }))).toMatchObject({ request: false, check: true, adopt: false });
  });
  it('uses sanitized copy only, never internal detail', () => {
    expect(feedbackMessage(observeStatus(initialFeedbackState, job('dead-letter')))).toBe('AI suggestions could not be prepared. Your marking has not changed.');
    expect(feedbackMessage({ phase: 'unavailable', epoch: 0 })).toBe('AI suggestions are unavailable. You can continue marking manually.');
    expect(feedbackMessage(observeStatus(initialFeedbackState, job('processing')))).toBe('AI suggestions in progress');
  });
  it('adopts suggestions only when all three are complete and valid against the exact tiers', () => {
    expect(suggestionsFrom(row(), criteria)).toEqual({ feedback: 'Kind feedback.', correction: 'Corrected.', rubric: [{ criterionId: c1, points: 2 }, { criterionId: c2, points: 0 }] });
    for (const patch of [{ aiDraftFeedback: null }, { aiDraftCorrection: '  ' }, { aiDraftRubric: null }, { aiDraftRubric: [{ criterionId: c1, points: 2 }] },
      { aiDraftRubric: [{ criterionId: c1, points: 1 }, { criterionId: c2, points: 0 }] }, { aiDraftRubric: [{ criterionId: c1, points: 2, note: 'x' }, { criterionId: c2, points: 0 }] }]) {
      expect(suggestionsFrom(row(patch as Partial<TutorMarking>), criteria)).toBeUndefined();
    }
  });
  it('confirms completion only for the still-current completed job; partial output is withheld', () => {
    const completed = observeStatus(initialFeedbackState, job('completed'));
    expect(confirmCompletion(completed, row(), criteria, job('completed')).suggestions).toBeDefined();
    // Superseded between status and detail: no suggestions, follow the new job.
    expect(confirmCompletion(completed, row(), criteria, job('pending', b))).toMatchObject({ phase: 'pending', job: { documentId: b } });
    expect(confirmCompletion(completed, row(), criteria, job('pending', b)).suggestions).toBeUndefined();
    expect(confirmCompletion(completed, row({ aiDraftRubric: [] }), criteria, job('completed'))).toMatchObject({ phase: 'inconsistent' });
  });
  it('a new intent hides older suggestions and invalidates late responses; reset clears everything', () => {
    const ready = confirmCompletion(observeStatus(initialFeedbackState, job('completed')), row(), criteria, job('completed'));
    const renewed = acknowledgeRequest(ready, job('pending', b), true);
    expect(renewed.suggestions).toBeUndefined();
    expect(renewed.epoch).toBe(ready.epoch + 1);
    const reconciled = acknowledgeRequest(ready, job('completed'), false);
    expect(reconciled.suggestions).toEqual(ready.suggestions);
    expect(clearFeedback(ready)).toEqual({ phase: 'not-requested', epoch: ready.epoch + 1 });
  });
});
