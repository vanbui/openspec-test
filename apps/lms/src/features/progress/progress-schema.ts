import { z } from 'zod';
import { documentIdSchema as id } from '@/features/classes/classes-schema';
const optional = <T extends z.ZodType>(schema: T) => z.preprocess(value => value === '' ? undefined : value, schema.optional());
const filterKeys = ['subjectId', 'levelId', 'from', 'to'];
const queryObject = z.custom<Record<string, unknown>>(value => value !== null && typeof value === 'object' && !Array.isArray(value)
  && [Object.prototype, null].includes(Object.getPrototypeOf(value)) && Object.keys(value).every(key => filterKeys.includes(key)));
export const progressQuerySchema = queryObject.pipe(z.strictObject({
  subjectId: optional(id), levelId: optional(id), from: optional(z.iso.date()), to: optional(z.iso.date()),
})).refine(value => !value.from || !value.to || value.from <= value.to, { path: ['to'], message: 'Choose an end date on or after the start date.' });
export type ProgressQuery = z.infer<typeof progressQuerySchema>;
export function aggregateQuery(query: ProgressQuery) {
  return { ...query, from: query.from ? `${query.from}T00:00:00.000Z` : undefined, to: query.to ? `${query.to}T23:59:59.999Z` : undefined };
}
const percentage = z.number().finite().min(0).max(100);
const count = z.number().int().safe().nonnegative();
export const trendPointSchema = z.strictObject({ date: z.iso.datetime({ offset: true }), score: percentage.nullable(), totalPoints: z.number().finite().nonnegative().nullable() })
  .refine(row => row.totalPoints !== 0 || row.score === null);
export const masteryRowSchema = z.strictObject({ knowledgePointId: id, correct: count, total: count, mastery: z.number().finite().min(0).max(1).nullable() })
  .refine(row => row.correct <= row.total && (row.total === 0 ? row.mastery === null : row.mastery !== null && Math.abs(row.mastery - row.correct / row.total) < 1e-10));
export const statsSchema = z.strictObject({ subjectId: id.optional(), levelId: id.optional(), count, meanScore: percentage.nullable() })
  .refine(row => row.count === 0 ? row.meanScore === null : row.meanScore !== null);
export const trendResponseSchema = z.strictObject({ data: z.array(trendPointSchema) });
export const masteryResponseSchema = z.strictObject({ data: z.array(masteryRowSchema) }).refine(value => new Set(value.data.map(row => row.knowledgePointId)).size === value.data.length);
export const statsResponseSchema = z.strictObject({ data: statsSchema });
export type TrendPoint = z.infer<typeof trendPointSchema>;
export type MasteryRow = z.infer<typeof masteryRowSchema>;
export type SubjectStats = z.infer<typeof statsSchema>;
