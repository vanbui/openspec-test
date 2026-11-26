import { describe, expect, it } from 'vitest';
import { examConflictMessage, examFailureMessage, examMessages } from './exam-messages';
import type { Failure } from '@/features/shell/result';

const failures: Failure[] = [{ status: 'not-found' }, { status: 'expired' }, { status: 'refused' }, { status: 'rate-limited', retryAt: 1 },
  { status: 'unavailable', reason: 'network' }, { status: 'unavailable', reason: 'malformed' }, { status: 'unavailable', reason: 'service' }];

describe('exam messages', () => {
  it('names a dead link, a pause and an outage without Student or sign-in wording', () => {
    for (const status of ['not-found', 'expired', 'refused'] as const) expect(examFailureMessage({ status })).toBe('This link is no longer valid. Answers saved before now have been kept.');
    expect(examFailureMessage({ status: 'rate-limited' })).toBe('Please wait a moment, then try again. Your answers are still on this page.');
    expect(examFailureMessage({ status: 'unavailable', reason: 'network' })).toBe('We could not reach the test service. Your answers are still on this page; try again in a moment.');
    expect(examConflictMessage).toBe('This test is closed to changes. Answers saved before now have been kept.');
    expect(examMessages.saveConflict).toBe(examConflictMessage); expect(examMessages.submitConflict).toBe(examConflictMessage);
    for (const text of [...failures.map(examFailureMessage), examConflictMessage]) expect(text).not.toMatch(/sign in|assigned tests|Return to|Reload to check|student/i);
  });
});
