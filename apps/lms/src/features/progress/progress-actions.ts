'use server';
import { z } from 'zod';
import { progressQuerySchema } from './progress-schema';
import { createProgressService, type ProgressData } from './progress-service';
import type { Result } from '@/features/shell/result';
const retrySchema = z.strictObject({ scope: z.string().regex(/^[a-f0-9]{64}$/), query: progressQuerySchema, section: z.enum(['trend', 'mastery', 'stats']) });
export async function retryProgress(raw: unknown): Promise<Result<ProgressData>> {
  const parsed = retrySchema.safeParse(raw);
  if (!parsed.success) return { status: 'refused' };
  const { query, section, scope } = parsed.data;
  return createProgressService({ baseUrl: process.env.LMS_API_BASE_URL }).read(query, section, scope);
}
