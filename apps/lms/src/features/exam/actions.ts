'use server';
import { createExamService } from './exam-service';
import { examPlayer } from './player-content';
import type { SaveInput } from '@/features/tests/test-service';
export async function saveExamAnswers(token: string, input: SaveInput) {
  return createExamService(token, { baseUrl: process.env.LMS_API_BASE_URL }).save(input);
}
export async function submitExam(token: string) {
  return createExamService(token, { baseUrl: process.env.LMS_API_BASE_URL }).submit();
}
export async function startExam(token: string) {
  const result = await createExamService(token, { baseUrl: process.env.LMS_API_BASE_URL }).start();
  return result.status === 'available' ? { status: 'available' as const, player: await examPlayer(token, result.data) } : { status: 'not-found' as const };
}
