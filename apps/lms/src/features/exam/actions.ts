'use server';
import { createExamService } from './exam-service';
import { examPlayer } from './player-content';
import { requestClientAddress } from '@/lib/api/client-address';
import type { ReactNode } from 'react';
import type { SaveInput } from '@/features/tests/test-service';

export type StartExamResult = { status: 'available'; player: ReactNode } | { status: 'not-found' } | { status: 'retry' };

async function service(token: string) {
  return createExamService(token, { baseUrl: process.env.LMS_API_BASE_URL, clientAddress: await requestClientAddress() });
}
export async function saveExamAnswers(token: string, input: SaveInput) {
  return (await service(token)).save(input);
}
export async function submitExam(token: string) {
  return (await service(token)).submit();
}
/** A temporary failure is retryable; only a dead link becomes the uniform invalid state (P8-11). No detail leaves the server. */
export async function startExam(token: string): Promise<StartExamResult> {
  const result = await (await service(token)).start();
  if (result.status === 'available') return { status: 'available', player: await examPlayer(token, result.data) };
  return result.status === 'rate-limited' || result.status === 'unavailable' ? { status: 'retry' } : { status: 'not-found' };
}

export async function loadExamImage(token: string, fileId: unknown) {
  return (await service(token)).image(fileId);
}
