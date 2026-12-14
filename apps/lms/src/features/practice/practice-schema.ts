import { z } from 'zod';
import { documentIdSchema as id, paginationSchema } from '@/features/classes/classes-schema';
export { documentIdSchema } from '@/features/classes/classes-schema';
const instant = z.iso.datetime({ offset: true });
const text = z.string().max(100_000);
const named = z.strictObject({ documentId: id, name: text.optional() });
const file = z.strictObject({ documentId: id, name: text.optional(), mime: z.string().optional(), size: z.number().nonnegative().optional(), downloadUrl: z.string().optional() }).transform(({ downloadUrl: _url, ...value }) => value);
export const questionSchema = z.strictObject({
  documentId: id, body: text.min(1), answerMode: z.enum(['SINGLE', 'MULTIPLE']),
  points: z.number().finite().optional(), order: z.number().int().optional(),
  images: z.array(file).max(100).optional(),
  passage: z.strictObject({ documentId: id, body: text.optional(), images: z.array(file).max(100).optional() }).optional(),
  options: z.array(z.strictObject({ text: text.min(1), image: file.optional() })).min(2).max(100),
});
/** The safe subject-level projection every LMS read shares. */
export const subjectLevelSchema = z.strictObject({ documentId: id, displayName: text.optional(), subject: named.extend({ displayOrder: z.number().int().optional() }), level: named.extend({ value: z.number().finite().optional() }).optional() });
export const setSchema = z.strictObject({
  documentId: id, name: text.optional(),
  subjectLevel: subjectLevelSchema,
  items: z.array(z.strictObject({ documentId: id, order: z.number().int().optional(), addedAt: instant.optional(), resolvedAt: instant.nullable().optional(), masteryStreak: z.number().int().nonnegative().optional(), nextReviewAt: instant.nullable().optional(), question: questionSchema })).max(1000),
});
export const setsResponseSchema = z.strictObject({ data: z.array(setSchema).max(25), meta: z.strictObject({ pagination: paginationSchema }).optional() });
export const practiceQuerySchema = z.strictObject({ page: z.union([z.number(), z.string().regex(/^[1-9]\d{0,3}$/).transform(Number)]).pipe(z.number().int().safe().min(1).max(9999)).default(1) });
export const answerSchema = z.strictObject({ requestId: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/), questionSetId: id, itemId: id, questionId: id, selectedOptionIndices: z.array(z.number().int().min(0).max(99)).min(1).max(100).refine(values => new Set(values).size === values.length) });
export const actionInputSchema = z.strictObject({ scope: z.string().regex(/^[a-f0-9]{64}$/), subjectId: id, answer: answerSchema });
export const acknowledgementSchema = z.strictObject({ data: z.strictObject({ documentId: id, isCorrect: z.boolean(), attemptedAt: instant, selectedOptionIndices: z.array(z.number().int().nonnegative()).max(100), selectedOptionTexts: z.array(text).max(100).optional(), explanation: z.string().nullable() }) });
export type PracticeSet = z.infer<typeof setSchema>;
export type PracticeAnswer = z.infer<typeof answerSchema>;
export type PracticeInput = z.infer<typeof actionInputSchema>;
export type Acknowledgement = z.infer<typeof acknowledgementSchema>['data'];
export type DueItem = { questionSetId: string; item: PracticeSet['items'][number] };
export function dueItems(sets: PracticeSet[]): DueItem[] { return sets.flatMap(set => set.items.map(item => ({ questionSetId: set.documentId, item }))); }
export function hasRequiredMedia(question: z.infer<typeof questionSchema>): boolean { return !!(question.images?.length || question.passage?.images?.length || question.options.some(option => option.image)); }

export function questionMedia(question: z.infer<typeof questionSchema>) {
  return [...(question.passage?.images ?? []), ...(question.images ?? []), ...question.options.flatMap(option => option.image ? [option.image] : [])].filter((file, index, rows) => rows.findIndex(row => row.documentId === file.documentId) === index);
}

/** lms-phase-16-student-clarity item 2: one catalogue row, a reference topic with its count of eligible questions. */
export const topicSchema = z.strictObject({ knowledgePointId: id, title: z.string().max(10_000), code: z.string().max(10_000).nullable(), subjectLevel: subjectLevelSchema, questionCount: z.number().int().nonnegative() });
export const topicsResponseSchema = z.strictObject({ data: z.array(topicSchema).max(100), meta: z.strictObject({ pagination: paginationSchema }) });
export type PracticeTopic = z.infer<typeof topicSchema>;
/** Item 2 shape B: the explicit selection request; only Start practice sends it. */
export const selectionInputSchema = z.strictObject({ scope: z.string().regex(/^[a-f0-9]{64}$/), subjectId: id, levelId: id, subjectLevelId: id, knowledgePointId: id.optional() });
export type SelectionInput = z.infer<typeof selectionInputSchema>;
export const selectionResponseSchema = z.strictObject({ data: z.strictObject({ documentId: id.optional(), name: text.optional(), subjectLevel: subjectLevelSchema.optional(), items: z.array(z.unknown()).max(1000).optional() }) });
