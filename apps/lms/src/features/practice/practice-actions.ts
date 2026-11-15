'use server';
import { createPracticeService } from './practice-service';
import type { PracticeInput } from './practice-schema';
export async function recordPracticeAnswer(input: PracticeInput) {
  return createPracticeService({ baseUrl: process.env.LMS_API_BASE_URL }).answer(input);
}
