import { z } from 'zod';
import { definitionSchema, introMetadata, startResponseSchema, type TestSummary } from '@/features/tests/test-schema';
export const examTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const examSessionSchema = z.strictObject({ data: z.strictObject({
  test: definitionSchema,
  attempt: startResponseSchema.shape.data.extend({ attemptStatus: z.literal('IN_PROGRESS'), answers: startResponseSchema.shape.data.shape.answers.unwrap() }).nullable(),
  expiresAt: z.iso.datetime({ offset: true }),
}) });
export const examSubmitSchema = z.strictObject({ data: z.strictObject({ attemptStatus: z.literal('SUBMITTED'), submittedAt: z.iso.datetime({ offset: true }) }) });
export const examScope = '0'.repeat(64);
/** Fresh-visit exam-link states (UIX-03, P10-14): only the token's shape can be told apart before a request. */
export const examLinkStates = {
  'not-valid': { title: 'This test link is not valid', body: 'Check that you opened the whole link from your message. If it still does not work, contact your learning centre for a new link.' },
  unusable: { title: 'This test link can’t be used', body: 'It may not be valid, may have expired, may already have been submitted, or the test may be closed. Contact your learning centre for a new link.' },
} as const;
export type ExamLinkStateKind = keyof typeof examLinkStates;
export const examRetryMessage = 'We could not reach the test service. Please try again in a moment.';
export const examUntimedDuration = 'No fixed duration. Finish by the time shown once you start.';
export const examTimedIntro = 'Once you start, time continues even if you leave or reload this page.';
export const examUntimedIntro = 'Once you start, finish before the time shown on the test page. Your answers save as you go.';
/** Exam intro rows; Students keep introMetadata unchanged. An untimed link still ends, so its end is shown. */
export function examIntroMetadata(test: TestSummary, expiresAt: string): string[][] {
  const rows = introMetadata(test);
  if (test.durationSeconds !== undefined) return rows;
  const until = new Intl.DateTimeFormat('en-AU', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(expiresAt)) + ' UTC';
  return [...rows.map(([label, value]) => label === 'Duration' ? [label, examUntimedDuration] : [label, value]), ['Link valid until', until]];
}
