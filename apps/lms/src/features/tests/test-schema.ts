import { z } from 'zod';
import { documentIdSchema as id, paginationSchema } from '@/features/classes/classes-schema';
import { questionSchema } from '@/features/practice/practice-schema';
export { documentIdSchema } from '@/features/classes/classes-schema';
const text = z.string().max(100_000);
const instant = z.iso.datetime({ offset: true });
const file = z.strictObject({ documentId: id, name: text.optional(), mime: text.optional(), size: z.number().finite().nonnegative().optional(), downloadUrl: text.optional() }).transform(({ downloadUrl: _url, ...file }) => file);
const passage = z.strictObject({ documentId: id, body: text.optional(), images: z.array(file).max(100).optional() });
const fields = {
  documentId: id, title: text.optional(), testType: z.enum(['MODULE', 'ENTRANCE']), deliveryMode: z.enum(['ONLINE', 'OFFLINE']),
  durationSeconds: z.number().int().positive().optional(), startDate: instant.optional(), endDate: instant.optional(), dueDate: instant.optional(),
  passages: z.array(passage).max(1000).optional(), questions: z.array(questionSchema).max(1000).optional(),
};
export const testSchema = z.strictObject(fields);
export const definitionSchema = testSchema.extend({ deliveryMode: z.literal('ONLINE'), passages: z.array(passage).max(1000), questions: z.array(questionSchema).min(1).max(1000) })
  .refine(value => new Set(value.questions.map(q => q.documentId)).size === value.questions.length && new Set(value.passages.map(p => p.documentId)).size === value.passages.length);
export const detailResponseSchema = z.strictObject({ data: definitionSchema });
export const listResponseSchema = z.strictObject({ data: z.array(testSchema).max(25), meta: z.strictObject({ pagination: paginationSchema }).optional() });
const page = z.union([z.number(), z.string().regex(/^[1-9]\d{0,3}$/).transform(Number)]).pipe(z.number().int().min(1).max(9999));
export const testQuerySchema = z.strictObject({ page: page.default(1) });
export const startInputSchema = z.strictObject({ testId: id, scope: z.string().regex(/^[a-f0-9]{64}$/), attemptId: id.optional() });
export const startBodySchema = z.strictObject({ data: z.strictObject({}) });
const answer = z.strictObject({ documentId: id.optional(), question: z.strictObject({ documentId: id }), selectedOptionIndices: z.array(z.number().int().min(0).max(99)).max(100), selectedOptionTexts: z.array(text).max(100).optional() });
const attemptFields = { documentId: id, startedAt: instant, elapsedSeconds: z.number().int().nonnegative(), answers: z.array(answer).max(1000).optional() };
export const startResponseSchema = z.strictObject({ data: z.strictObject({ ...attemptFields, attemptStatus: z.enum(['IN_PROGRESS', 'SUBMITTED']) }) });
const indices = z.array(z.number().int().nonnegative()).max(100);
export const resultResponseSchema = z.strictObject({ data: z.strictObject({
  ...attemptFields, attemptStatus: z.literal('SUBMITTED'), submittedAt: instant, score: z.number().finite().optional(),
  answers: z.array(answer.extend({ isCorrect: z.boolean().optional(), pointsAwarded: z.number().finite().optional(), correctOptionIndices: indices.optional(), correctOptionTexts: z.array(text).max(100).optional() })).max(1000).optional(),
  analysis: z.array(z.strictObject({ questionId: id, selectedOptionIndices: indices.optional(), correctOptionIndices: indices.optional(), pointsAwarded: z.number().finite().optional(), isCorrect: z.boolean().optional(), explanation: text.nullable().optional(), knowledgePoints: z.array(z.strictObject({ documentId: id.optional(), code: text.optional(), title: text.optional() })).max(1000).optional() })).max(1000).optional(),
}) });
export const submittedResponseSchema = resultResponseSchema.transform(({ data }) => ({ documentId: data.documentId, attemptStatus: data.attemptStatus }));
export type TestDefinition = z.infer<typeof definitionSchema>;
export type TestSummary = z.infer<typeof testSchema>;
export type StartInput = z.infer<typeof startInputSchema>;
export type PlayerAdmission = { definition: TestDefinition; attemptId: string; answers: { questionId: string; selectedOptionIndices: number[] }[]; startedAt: string; elapsedSeconds: number; receivedAt: number };
export type AttemptReceipt = { documentId: string; attemptStatus: 'IN_PROGRESS' | 'SUBMITTED'; startedAt?: string; elapsedSeconds?: number; admission?: PlayerAdmission };
export function introMetadata(value: TestSummary) {
  const date = (raw: string | undefined) => raw ? new Intl.DateTimeFormat('en-AU', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(raw)) + ' UTC' : 'Not provided';
  return [['Test type', value.testType === 'MODULE' ? 'Module' : 'Entrance'], ['Delivery', value.deliveryMode === 'ONLINE' ? 'Online' : 'Offline'], ['Duration', value.durationSeconds === undefined ? 'No time limit' : `${value.durationSeconds} seconds`], ['Starts', date(value.startDate)], ['Ends', date(value.endDate)], ['Due', date(value.dueDate)]];
}
