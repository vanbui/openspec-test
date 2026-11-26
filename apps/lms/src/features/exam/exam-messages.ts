import type { Failure } from '@/features/shell/result';

/** Exam-link wording: no sign-in, assigned-tests or Student language (P8-12). */
export const examConflictMessage = 'This test is closed to changes. Answers saved before now have been kept.';
export function examFailureMessage(failure: Failure): string {
  switch (failure.status) {
    case 'not-found': case 'expired': case 'refused': return 'This link is no longer valid. Answers saved before now have been kept.';
    case 'rate-limited': return 'Please wait a moment, then try again. Your answers are still on this page.';
    case 'unavailable': return 'We could not reach the test service. Your answers are still on this page; try again in a moment.';
  }
}
export const examMessages = { failure: examFailureMessage, saveConflict: examConflictMessage, submitConflict: examConflictMessage } as const;
