import { z } from 'zod';
import type { components } from '@/lib/api/generated/schema';
import { documentIdSchema } from '@/features/classes/classes-schema';
const count = z.number().int().safe().nonnegative();
export const markingCountsSchema = z.strictObject({
  data: z.strictObject({ submitted: count, unreleased: count, released: count })
    .refine(value => value.unreleased + value.released === value.submitted),
}) satisfies z.ZodType<components['schemas']['LmsGetWritingSubmissionCountsResponse']>;
const queryKeys = (keys: readonly string[]) => z.custom<Record<string, unknown>>(value => value !== null && typeof value === 'object' && !Array.isArray(value)
  && [Object.prototype, null].includes(Object.getPrototypeOf(value)) && Object.keys(value).every(key => keys.includes(key)));
export const markingCountsQuerySchema = queryKeys(['classId']).pipe(z.strictObject({ classId: documentIdSchema.optional() }));
const integer = z.string().regex(/^[1-9]\d{0,3}$/).transform(Number);
/** Closed, bounded URL intent shared by queue navigation and safe returns. */
export const markingReturnQuerySchema = queryKeys(['page', 'pageSize', 'classId']).pipe(z.strictObject({
  page: integer.pipe(z.number().max(9999)).optional(),
  pageSize: integer.pipe(z.number().max(100)).optional(),
  classId: documentIdSchema.optional(),
}));
export type MarkingCounts = z.infer<typeof markingCountsSchema>['data'];

const instant = z.iso.datetime({ offset: true });
export const markingTextSchema = z.string().max(100000);
const points = z.number().int().safe().nonnegative();
export const markingRubricSchema = z.array(z.strictObject({ criterionId: documentIdSchema, points }));
const markingCriterionSchema = z.strictObject({
  documentId: documentIdSchema.optional(), name: z.string().optional(), description: z.string().optional(),
  tiers: z.array(z.strictObject({ points: points.optional(), description: z.string().optional() })).optional(),
});
const markingHomeworkSchema = z.strictObject({
  documentId: documentIdSchema, title: z.string().optional(), promptText: z.string().optional(), writingType: z.string().optional(),
  startDate: instant.optional(), endDate: instant.optional(), dueDate: instant.optional(), criteria: z.array(markingCriterionSchema).optional(),
  promptImage: z.strictObject({ documentId: documentIdSchema.optional(), name: z.string().optional(), mime: z.string().optional(), size: z.number().nonnegative().optional(), downloadUrl: z.string().optional() }).optional(),
});
/** Presence of the non-owner person projection is required; Student projections never enable marking. */
export const tutorMarkingResponseSchema = z.strictObject({ data: z.strictObject({
  documentId: documentIdSchema, submissionText: markingTextSchema, submissionStatus: z.enum(['DRAFT', 'SUBMITTED']),
  updatedAt: instant, createdAt: instant.optional(), submittedAt: instant.optional(),
  writingHomework: markingHomeworkSchema,
  student: z.strictObject({ documentId: documentIdSchema, displayName: z.string().optional() }),
  tutorFeedback: markingTextSchema.nullable().optional(), tutorCorrection: markingTextSchema.nullable().optional(),
  tutorRubric: markingRubricSchema.nullable().optional(), finalScore: points.nullable().optional(),
  markedAt: instant.nullable().optional(), published: z.boolean().optional(), releasedAt: instant.optional(),
  aiDraftFeedback: markingTextSchema.nullable().optional(), aiDraftCorrection: markingTextSchema.nullable().optional(),
  aiDraftRubric: z.array(z.record(z.string(), z.unknown())).nullable().optional(), aiRequestedAt: instant.nullable().optional(),
}) });
export const markingSaveInputSchema = z.strictObject({
  submissionId: documentIdSchema, scope: z.string().min(1).max(128), expectedUpdatedAt: instant,
  tutorFeedback: markingTextSchema, tutorCorrection: markingTextSchema, tutorRubric: markingRubricSchema,
  finalScore: points.optional(),
});
export const markingReadInputSchema = z.strictObject({ submissionId: documentIdSchema, scope: z.string().min(1).max(128) });
export type TutorMarking = z.infer<typeof tutorMarkingResponseSchema>['data'];
export type MarkingCriterion = z.infer<typeof markingCriterionSchema>;
export type MarkingSaveInput = z.infer<typeof markingSaveInputSchema>;


export const markingQueueQuerySchema = markingReturnQuerySchema.transform(value => ({ ...value, page: value.page ?? 1, pageSize: value.pageSize ?? 25 }));
const queueRowSchema = tutorMarkingResponseSchema.shape.data.partial().extend({
  documentId: documentIdSchema,
  student: z.strictObject({ documentId: documentIdSchema.optional(), displayName: z.string().optional() }),
  writingHomework: markingHomeworkSchema.partial().optional(),
}).refine(row => (row.submissionStatus === undefined || row.submissionStatus === 'SUBMITTED') && !(row.published && row.releasedAt));
const queueInteger = z.number().int().safe().nonnegative();
export const markingQueueResponseSchema = z.strictObject({
  data: z.array(queueRowSchema).max(100),
  meta: z.strictObject({ pagination: z.strictObject({
    page: queueInteger.min(1), pageSize: queueInteger.min(1).max(100), pageCount: queueInteger, total: queueInteger,
  }) }),
});
export type MarkingQueueRow = z.infer<typeof queueRowSchema>;
export type MarkingQueueQuery = z.infer<typeof markingQueueQuerySchema>;
export type MarkingQueueData = { rows: MarkingQueueRow[]; pagination: z.infer<typeof markingQueueResponseSchema>['meta']['pagination']; classId?: string };
export function markingQueueHref(query: { page?: number; pageSize?: number; classId?: string }) {
  const params = new URLSearchParams();
  if (query.page && query.page !== 1) params.set('page', String(query.page));
  if (query.pageSize && query.pageSize !== 25) params.set('pageSize', String(query.pageSize));
  if (query.classId) params.set('classId', query.classId);
  return `/marking${params.size ? `?${params}` : ''}`;
}
export function markingQueueLastPage(data: MarkingQueueData) { return Math.max(1, data.pagination.pageCount); }
export function markingQueueRowModel(row: MarkingQueueRow) {
  const student = row.student.displayName?.trim() || 'Student name unavailable';
  const homework = row.writingHomework?.title?.trim() || 'Homework title unavailable';
  const date = row.submittedAt ? new Intl.DateTimeFormat('en-AU', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(row.submittedAt)) + ' UTC' : undefined;
  // The queue holds unpublished work only; a saved mark is a draft until publish (P13-14).
  const status = row.markedAt ? { label: 'Draft marks', tone: 'info' as const } : { label: 'Not marked' };
  return { student, homework, date, submittedAt: row.submittedAt, status, saved: row.markedAt ? 'Marking saved' : undefined,
    href: `/marking/${row.documentId}`, link: `Open marking for ${student}: ${homework}` };
}

/** Safe feedback job summary (approved request record): exactly four fields, five actual platform statuses. */
export const FEEDBACK_JOB_STATUSES = ['pending', 'processing', 'completed', 'cancelled', 'dead-letter'] as const;
export const feedbackJobSchema = z.strictObject({
  documentId: documentIdSchema, status: z.enum(FEEDBACK_JOB_STATUSES), createdAt: instant, completedAt: instant.nullable(),
});
export const feedbackRequestResponseSchema = z.strictObject({ data: feedbackJobSchema }) satisfies z.ZodType<components['schemas']['LmsRequestWritingFeedbackResponse']>;
/** The latest read keeps its looser published schema; anything short of a full safe summary is inconsistent, not ready. */
export const feedbackLatestResponseSchema = z.strictObject({ data: z.strictObject({
  documentId: documentIdSchema.optional(), status: z.string().optional(), createdAt: instant.optional(), completedAt: instant.nullable().optional(),
}).nullable() }) satisfies z.ZodType<components['schemas']['LmsGetLatestWritingFeedbackResponse']>;
export const feedbackRequestInputSchema = z.strictObject({ submissionId: documentIdSchema, scope: z.string().min(1).max(128), retryOfJobId: documentIdSchema.optional() });
export type FeedbackJob = z.infer<typeof feedbackJobSchema>;
export type FeedbackLatest = z.infer<typeof feedbackLatestResponseSchema>['data'];
