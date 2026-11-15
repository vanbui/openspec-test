import { z } from 'zod';
import { definitionSchema, startResponseSchema } from '@/features/tests/test-schema';
export const examTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const examSessionSchema = z.strictObject({ data: z.strictObject({
  test: definitionSchema,
  attempt: startResponseSchema.shape.data.extend({ attemptStatus: z.literal('IN_PROGRESS'), answers: startResponseSchema.shape.data.shape.answers.unwrap() }).nullable(),
  expiresAt: z.iso.datetime({ offset: true }),
}) });
export const examSubmitSchema = z.strictObject({ data: z.strictObject({ attemptStatus: z.literal('SUBMITTED'), submittedAt: z.iso.datetime({ offset: true }) }) });
export const examScope = '0'.repeat(64);
export const invalidExamMessage = 'This link is not valid or has expired';
