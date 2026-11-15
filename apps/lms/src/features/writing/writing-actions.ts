'use server';
import type { DraftInput } from './editor-state';
import { createSubmissionService } from './submission-service';

export async function saveWritingDraft(input: DraftInput) {
  return createSubmissionService({ baseUrl: process.env.LMS_API_BASE_URL }).mutate(input, 'save');
}
export async function submitWriting(input: DraftInput) {
  return createSubmissionService({ baseUrl: process.env.LMS_API_BASE_URL }).mutate(input, 'submit');
}
