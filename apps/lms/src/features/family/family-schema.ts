import { z } from 'zod';
import type { components } from '@/lib/api/generated/schema';
import { documentIdSchema } from '@/features/classes/classes-schema';
import { masteryRowSchema, trendPointSchema } from '@/features/progress/progress-schema';

/* lms-phase-20-families-consent items 7 to 9: strict parses of the approved Parent reads and the consent write. */
const instant = z.iso.datetime({ offset: true });
const named = z.strictObject({ documentId: documentIdSchema, name: z.string() });
export const consentKinds = ['AI_MARKING', 'MEDIA', 'COMMUNICATION'] as const;
export type ConsentKind = (typeof consentKinds)[number];
export const yearLevels = ['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'Y7', 'Y8', 'Y9', 'Y10', 'Y11', 'Y12'] as const;

export const childRowSchema = z.strictObject({
  documentId: documentIdSchema, firstName: z.string(), lastName: z.string(), yearLevel: z.string().nullable(),
  classes: z.array(z.strictObject({ documentId: documentIdSchema, name: z.string(), subjectLevelName: z.string().nullable() })).max(100),
}) satisfies z.ZodType<components['schemas']['LmsChildRow']>;
export type ChildRow = z.infer<typeof childRowSchema>;
export const childrenResponseSchema = z.strictObject({ data: z.array(childRowSchema).max(50) }) satisfies z.ZodType<components['schemas']['LmsListChildrenResponse']>;

export const workRowSchema = z.strictObject({
  kind: z.enum(['HOMEWORK', 'TEST']), documentId: documentIdSchema, title: z.string(), class: named, dueAt: instant.nullable(),
  state: z.enum(['NOT_STARTED', 'IN_PROGRESS', 'SUBMITTED', 'MARKED']),
});
export type WorkRow = z.infer<typeof workRowSchema>;
export const workResponseSchema = z.strictObject({ data: z.array(workRowSchema).max(2000) }) satisfies z.ZodType<components['schemas']['LmsChildWorkResponse']>;

export const resultRowSchema = z.strictObject({
  kind: z.enum(['WRITING', 'TEST']), documentId: documentIdSchema, title: z.string(), class: named,
  score: z.number().int().nonnegative().nullable(), maxScore: z.number().int().nonnegative().nullable(), feedback: z.string().nullable(),
  markVersion: z.number().int().min(1).nullable(), at: instant,
});
export type ResultRow = z.infer<typeof resultRowSchema>;
const count = z.number().int().safe().nonnegative();
export const resultsResponseSchema = z.strictObject({ data: z.array(resultRowSchema).max(100), meta: z.strictObject({
  pagination: z.strictObject({ page: count.min(1), pageSize: count.min(1).max(100), pageCount: count, total: count }) }) }) satisfies z.ZodType<components['schemas']['LmsChildResultsResponse']>;
export type ResultsPage = z.infer<typeof resultsResponseSchema>;

export const progressResponseSchema = z.strictObject({ data: z.strictObject({
  mastery: z.array(masteryRowSchema).max(5000), scoreTrend: z.array(trendPointSchema).max(5000) }) });
export type ChildProgress = z.infer<typeof progressResponseSchema>['data'];

export const consentRowSchema = z.strictObject({
  kind: z.enum(consentKinds), status: z.enum(['GIVEN', 'WITHDRAWN', 'NOT_RECORDED']), recordedAt: instant.nullable(),
  recordedVia: z.enum(['PARENT', 'ENROLMENT', 'CENTRE']).nullable(), updatedAt: instant.nullable(),
});
export type ConsentRow = z.infer<typeof consentRowSchema>;
export const consentsResponseSchema = z.strictObject({ data: z.array(consentRowSchema).length(3) }) satisfies z.ZodType<components['schemas']['LmsChildConsentsResponse']>;
export const consentChangeSchema = z.strictObject({ status: z.enum(['GIVEN', 'WITHDRAWN']), expectedUpdatedAt: instant.nullable() });
export const consentInputSchema = z.strictObject({
  studentId: documentIdSchema,
  changes: z.partialRecord(z.enum(consentKinds), consentChangeSchema).refine(value => Object.keys(value).length > 0),
});
export type ConsentInput = z.infer<typeof consentInputSchema>;
