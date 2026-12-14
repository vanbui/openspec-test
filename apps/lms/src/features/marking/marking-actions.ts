'use server';
import { revalidatePath } from 'next/cache';
import { createMarkingWorkspaceService } from './marking-service';

export async function saveMarking(input: unknown) {
  return createMarkingWorkspaceService({ baseUrl: process.env.LMS_API_BASE_URL }).save(input);
}
export async function readMarking(input: unknown) {
  return createMarkingWorkspaceService({ baseUrl: process.env.LMS_API_BASE_URL }).refresh(input);
}

export async function readMarkingControls(input: unknown) {
  return createMarkingWorkspaceService({ baseUrl: process.env.LMS_API_BASE_URL }).controls(input);
}
async function transition(action: 'publish' | 'reset', input: unknown) {
  const result = await createMarkingWorkspaceService({ baseUrl: process.env.LMS_API_BASE_URL })[action](input);
  if (result.status === 'available') revalidatePath('/', 'layout');
  return result;
}
export async function publishMarking(input: unknown) { return transition('publish', input); }
export async function resetMarking(input: unknown) { return transition('reset', input); }
export async function amendMarking(input: unknown) {
  const result = await createMarkingWorkspaceService({ baseUrl: process.env.LMS_API_BASE_URL }).amend(input);
  if (result.status === 'available') revalidatePath('/', 'layout');
  return result;
}

export async function reauthorizeMarking(input: unknown) {
  return createMarkingWorkspaceService({ baseUrl: process.env.LMS_API_BASE_URL }).reauthorize(input);
}

/** Explicit Tutor request or retry; reads and status checks never call this. */
export async function requestMarkingFeedback(input: unknown) {
  return createMarkingWorkspaceService({ baseUrl: process.env.LMS_API_BASE_URL }).requestFeedback(input);
}
export async function readMarkingFeedbackStatus(input: unknown) {
  return createMarkingWorkspaceService({ baseUrl: process.env.LMS_API_BASE_URL }).feedbackStatus(input);
}
