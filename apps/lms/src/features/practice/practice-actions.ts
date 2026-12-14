'use server';
import { redirect } from 'next/navigation';
import { createPracticeService } from './practice-service';
import { practiceHref } from './practice-links';
import type { PracticeInput, SelectionInput } from './practice-schema';
export async function recordPracticeAnswer(input: PracticeInput) {
  return createPracticeService({ baseUrl: process.env.LMS_API_BASE_URL }).answer(input);
}
export type StartPracticeState = { status: 'idle' } | { status: 'failed' | 'refused' | 'rate-limited'; message: string };
/**
 * UI16-18: the one write in practice selection. After the server acknowledges, show every selected question (review=all)
 * in the same verified context, so newly selected questions that are not due yet are reachable. Retrying is safe: the
 * server reuses set and item keys for a repeated selection.
 */
export async function startPractice(input: SelectionInput, _previous: StartPracticeState, _form: FormData): Promise<StartPracticeState> {
  const result = await createPracticeService({ baseUrl: process.env.LMS_API_BASE_URL }).select(input);
  if (result.status === 'available') redirect(practiceHref({ subjectId: input.subjectId, levelId: input.levelId, knowledgePointId: input.knowledgePointId, review: 'all' }) ?? '/practice');
  if (result.status === 'expired') redirect(`/sign-in?reason=session-ended&returnTo=${encodeURIComponent(practiceHref({ subjectId: input.subjectId, levelId: input.levelId, knowledgePointId: input.knowledgePointId }) ?? '/practice')}`);
  if (result.status === 'refused' || result.status === 'not-found') return { status: 'refused', message: 'This practice is not available to you. Reload to check your session and access.' };
  if (result.status === 'rate-limited') return { status: 'rate-limited', message: 'Please wait before trying again.' };
  return { status: 'failed', message: "We couldn't start practice. Please try again." };
}
