import { formatDuration, centreDateText } from '@/lib/format';
import { z } from 'zod';
import { documentIdSchema as id, paginationSchema } from '@/features/classes/classes-schema';
import { questionSchema, subjectLevelSchema } from '@/features/practice/practice-schema';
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
/** lms-phase-16-student-clarity item 1: the caller's own attempt state on each test-list row. */
export const ownTestStateSchema = z.discriminatedUnion('state', [
  z.strictObject({ state: z.enum(['NOT_STARTED', 'MISSED']) }),
  z.strictObject({ state: z.literal('IN_PROGRESS'), attemptId: id }),
  z.strictObject({ state: z.literal('SUBMITTED'), attemptId: id, score: z.number().finite().min(0).max(100).nullable(), submittedAt: instant.nullable() }),
]);
export type OwnTestState = z.infer<typeof ownTestStateSchema>;
export const listedTestSchema = testSchema.extend({ ownAttempt: ownTestStateSchema });
export type ListedTest = z.infer<typeof listedTestSchema>;
export const listResponseSchema = z.strictObject({ data: z.array(listedTestSchema).max(100), meta: z.strictObject({ pagination: paginationSchema }).optional() });
const page = z.union([z.number(), z.string().regex(/^[1-9]\d{0,3}$/).transform(Number)]).pipe(z.number().int().min(1).max(9999));
export const testQuerySchema = z.strictObject({ page: page.default(1) });
export const startInputSchema = z.strictObject({ testId: id, scope: z.string().regex(/^[a-f0-9]{64}$/), attemptId: id.optional() });
export const startBodySchema = z.strictObject({ data: z.strictObject({}) });
/** Item 5: the submit origin; the server accepts TIMER_EXPIRED only when its own deadline agrees. */
export const submissionOriginSchema = z.enum(['EXPLICIT', 'TIMER_EXPIRED']);
export const submitBodySchema = z.strictObject({ data: z.strictObject({ submissionOrigin: submissionOriginSchema }) });
const answer = z.strictObject({ documentId: id.optional(), question: z.strictObject({ documentId: id }), selectedOptionIndices: z.array(z.number().int().min(0).max(99)).max(100), selectedOptionTexts: z.array(text).max(100).optional() });
const attemptFields = { documentId: id, startedAt: instant, elapsedSeconds: z.number().int().nonnegative(), answers: z.array(answer).max(1000).optional() };
export const startResponseSchema = z.strictObject({ data: z.strictObject({ ...attemptFields, attemptStatus: z.enum(['IN_PROGRESS', 'SUBMITTED']) }) });
const indices = z.array(z.number().int().nonnegative()).max(100);
const submittedFields = {
  ...attemptFields, attemptStatus: z.literal('SUBMITTED'), submittedAt: instant, score: z.number().finite().optional(),
  answers: z.array(answer.extend({ isCorrect: z.boolean().optional(), pointsAwarded: z.number().finite().optional(), correctOptionIndices: indices.optional(), correctOptionTexts: z.array(text).max(100).optional() })).max(1000).optional(),
  analysis: z.array(z.strictObject({ questionId: id, selectedOptionIndices: indices.optional(), correctOptionIndices: indices.optional(), pointsAwarded: z.number().finite().optional(), isCorrect: z.boolean().optional(), explanation: text.nullable().optional(), knowledgePoints: z.array(z.strictObject({ documentId: id.optional(), code: text.optional(), title: text.optional() })).max(1000).optional() })).max(1000).optional(),
};
/** The submit acknowledgement: the graded attempt without the result's own definition. */
export const submitResponseSchema = z.strictObject({ data: z.strictObject(submittedFields) });
/** Item 5: the result's own safe definition, readable after the test closes without the player definition. */
export const resultDefinitionSchema = testSchema.extend({ title: text, passages: z.array(passage).max(1000).default([]), questions: z.array(questionSchema).min(1).max(1000) })
  .refine(value => new Set(value.questions.map(q => q.documentId)).size === value.questions.length && new Set(value.passages.map(p => p.documentId)).size === value.passages.length);
/** The own result: its definition, subject-level and stored submit origin are required (approved item 5). */
export const resultResponseSchema = z.strictObject({ data: z.strictObject({
  ...submittedFields,
  definition: resultDefinitionSchema,
  subjectLevel: subjectLevelSchema,
  submissionOrigin: z.enum(['EXPLICIT', 'TIMER_EXPIRED', 'UNKNOWN']),
}) });
export type ResultDefinition = z.infer<typeof resultDefinitionSchema>;
export type SubmissionOrigin = z.infer<typeof submissionOriginSchema>;
export const submittedResponseSchema = resultResponseSchema.transform(({ data }) => ({ documentId: data.documentId, attemptStatus: data.attemptStatus }));
export type TestDefinition = z.infer<typeof definitionSchema>;
export type TestSummary = z.infer<typeof testSchema>;
export type StartInput = z.infer<typeof startInputSchema>;
/** linkExpiresAt is set only for exam-link admissions (the redeemed window's end); Student admissions never carry it. */
export type PlayerAdmission = { definition: TestDefinition; attemptId: string; answers: { questionId: string; selectedOptionIndices: number[] }[]; startedAt: string; elapsedSeconds: number; receivedAt: number; linkExpiresAt?: string };
export type AttemptReceipt = { documentId: string; attemptStatus: 'IN_PROGRESS' | 'SUBMITTED'; startedAt?: string; elapsedSeconds?: number; admission?: PlayerAdmission };
export function introMetadata(value: TestSummary): [string, string][] {
  // Empty fields are hidden, not printed as "Not provided"; durations read like "10 min" (P13-12).
  const date = (raw: string | undefined) => raw ? centreDateText(raw) : undefined;
  const rows: [string, string | undefined][] = [['Test type', value.testType === 'MODULE' ? 'Module' : 'Entrance'], ['Delivery', value.deliveryMode === 'ONLINE' ? 'Online' : 'Offline'], ['Duration', value.durationSeconds === undefined ? 'No time limit' : formatDuration(value.durationSeconds)], ['Starts', date(value.startDate)], ['Ends', date(value.endDate)], ['Due', date(value.dueDate)]];
  return rows.filter((row): row is [string, string] => row[1] !== undefined);
}
export type TestWindow = 'open' | 'upcoming' | 'closed' | 'offline';
/** Online tests are open inside startDate..endDate; a missing bound is open on that side (P13-04). */
export function testWindow(value: Pick<TestSummary, 'deliveryMode' | 'startDate' | 'endDate'>, now: Date): TestWindow {
  if (value.deliveryMode !== 'ONLINE') return 'offline';
  const start = value.startDate ? Date.parse(value.startDate) : Number.NaN;
  const end = value.endDate ? Date.parse(value.endDate) : Number.NaN;
  if (Number.isFinite(start) && now.getTime() < start) return 'upcoming';
  if (Number.isFinite(end) && now.getTime() > end) return 'closed';
  return 'open';
}
