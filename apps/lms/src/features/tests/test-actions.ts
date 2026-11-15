'use server';
import { createTestService, type SaveInput } from './test-service';
import type { StartInput } from './test-schema';
export async function startOrResumeTest(input: StartInput) {
  return createTestService({ baseUrl: process.env.LMS_API_BASE_URL }).start(input);
}

export async function saveTestAnswers(input: SaveInput) {
  return createTestService({ baseUrl: process.env.LMS_API_BASE_URL }).save(input);
}

export async function submitTest(input: import('./result-schema').ResultInput) {
  const { createResultService } = await import('./result-service');
  try { return await createResultService({ baseUrl: process.env.LMS_API_BASE_URL }).submit(input); }
  catch { return { status: 'unavailable' as const, reason: 'network' as const }; }
}

export async function addTestToPractice(input: import('./result-schema').ResultInput) {
  const { createResultService } = await import('./result-service');
  try { return await createResultService({ baseUrl: process.env.LMS_API_BASE_URL }).materialize(input); }
  catch { return { status: 'unavailable' as const, reason: 'network' as const }; }
}
