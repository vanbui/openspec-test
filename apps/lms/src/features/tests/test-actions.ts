'use server';
import { revalidatePath } from 'next/cache';
import { createTestService, type SaveInput } from './test-service';
import type { StartInput, SubmissionOrigin } from './test-schema';
import type { ResultInput } from './result-schema';
export async function startOrResumeTest(input: StartInput) {
  return createTestService({ baseUrl: process.env.LMS_API_BASE_URL }).start(input);
}

export async function saveTestAnswers(input: SaveInput) {
  return createTestService({ baseUrl: process.env.LMS_API_BASE_URL }).save(input);
}

/**
 * Only an acknowledged submit invalidates this browser's cached Student views (tests, class modules, dashboard, To do,
 * result, practice and mastery), so each shows the new state on its next visit. Nothing is cached across users.
 */
export async function submitTest(input: ResultInput, origin: SubmissionOrigin = 'EXPLICIT') {
  const { createResultService } = await import('./result-service');
  try {
    const outcome = await createResultService({ baseUrl: process.env.LMS_API_BASE_URL }).submit(input, origin);
    if (outcome.status === 'available') revalidatePath('/', 'layout');
    return outcome;
  } catch { return { status: 'unavailable' as const, reason: 'network' as const }; }
}

export async function addTestToPractice(input: ResultInput) {
  const { createResultService } = await import('./result-service');
  try {
    const outcome = await createResultService({ baseUrl: process.env.LMS_API_BASE_URL }).materialize(input);
    if (outcome.status === 'available') revalidatePath('/', 'layout');
    return outcome;
  } catch { return { status: 'unavailable' as const, reason: 'network' as const }; }
}
