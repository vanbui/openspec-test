import { z } from 'zod';
import { classesQuerySchema, documentIdSchema, paginationSchema } from '@/features/classes/classes-schema';

export { documentIdSchema };
export const writingQuerySchema = classesQuerySchema.extend({ page: z.number().int().safe().min(1).default(1), classId: documentIdSchema.optional() });
const queryInteger = z.union([z.number().int().safe(), z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int().safe())]);
export const writingRouteQuerySchema = z.object({ page: queryInteger.optional(), pageSize: queryInteger.optional(), classId: documentIdSchema.optional() }).pipe(writingQuerySchema);
const instant = z.iso.datetime({ offset: true });
const criterion = z.object({
  documentId: documentIdSchema.optional(), name: z.string().optional(), description: z.string().optional(),
  tiers: z.array(z.object({ points: z.number().finite().optional(), description: z.string().optional() })).optional(),
});
const submissionLink = z.object({
  documentId: documentIdSchema, submissionStatus: z.enum(['DRAFT', 'SUBMITTED']).optional(),
  submittedAt: instant.optional(), writingHomework: z.object({ documentId: documentIdSchema.optional() }).optional(),
  // Strapi supplies releasedAt only after a Tutor publishes; it is a status signal, never a mark (P13-11).
  releasedAt: instant.optional(),
}).transform(row => ({ ...row, href: `/submissions/${row.documentId}` }));
// The own projection has no student relation or Tutor-only fields. Never forward essay/mark data
// through discovery models; the dedicated own-submission route reauthorizes the supplied link.
const ownSubmission = z.unknown().transform((value, ctx) => {
  if (value && typeof value === 'object' && ('student' in value || 'published' in value || Object.keys(value).some(key => key.startsWith('ai')))) return undefined;
  const parsed = submissionLink.safeParse(value);
  if (!parsed.success) { ctx.addIssue({ code: 'custom', message: 'Invalid submission reference' }); return z.NEVER; }
  return parsed.data;
});
export const homeworkSchema = z.object({
  documentId: documentIdSchema, title: z.string().optional(), promptText: z.string().optional(), writingType: z.string().optional(),
  startDate: instant.optional(), endDate: instant.optional(), dueDate: instant.optional(),
  promptImage: z.object({ documentId: documentIdSchema.optional(), name: z.string().optional(), mime: z.string().optional(), size: z.number().nonnegative().optional(), downloadUrl: z.string().optional() }).optional()
    .transform(value => value === undefined ? undefined : { required: true as const, documentId: value.documentId, name: value.name }),
  criteria: z.array(criterion).optional(),
  submissions: z.array(ownSubmission).optional().transform(rows => rows?.filter(row => row !== undefined) ?? []),
}).transform(row => ({ ...row, submissions: row.submissions.filter(submission => !submission.writingHomework?.documentId || submission.writingHomework.documentId === row.documentId) }));
export const homeworkResponseSchema = z.object({ data: homeworkSchema });
export const homeworksResponseSchema = z.object({
  data: z.array(homeworkSchema).max(100), meta: z.object({ pagination: paginationSchema.optional() }).optional(),
});
export type Homework = z.infer<typeof homeworkSchema>;
export type WritingQuery = z.input<typeof writingQuerySchema>;
