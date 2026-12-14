
import { centreDateText } from '@/lib/format';
import { z } from 'zod';
import type { components } from '@/lib/api/generated/schema';
import { documentIdSchema } from '@/features/classes/classes-schema';
const count = z.number().int().safe().nonnegative();
export const markingCountsSchema = z.strictObject({
  data: z.strictObject({ submitted: count, unreleased: count, released: count, toMark: count, readyToPublish: count })
    .refine(value => value.unreleased + value.released === value.submitted && value.toMark + value.readyToPublish === value.unreleased),
}) satisfies z.ZodType<components['schemas']['LmsGetWritingSubmissionCountsResponse']>;
const queryKeys = (keys: readonly string[]) => z.custom<Record<string, unknown>>(value => value !== null && typeof value === 'object' && !Array.isArray(value)
  && [Object.prototype, null].includes(Object.getPrototypeOf(value)) && Object.keys(value).every(key => keys.includes(key)));
export const markingCountsQuerySchema = queryKeys(['classId']).pipe(z.strictObject({ classId: documentIdSchema.optional() }));
const integer = z.string().regex(/^[1-9]\d{0,3}$/).transform(Number);
/** TUT-10 (lms-phase-17-tutor-workspace item 3): the queue views and orders a Tutor can choose. */
export const MARKING_QUEUE_STATES = ['to-mark', 'ready-to-publish', 'published'] as const;
export const MARKING_QUEUE_SORTS = ['submitted-asc', 'submitted-desc', 'due-asc', 'due-desc'] as const;
export type MarkingQueueState = typeof MARKING_QUEUE_STATES[number];
export type MarkingQueueSort = typeof MARKING_QUEUE_SORTS[number];
/** Closed, bounded URL intent shared by queue navigation and safe returns. */
export const markingReturnQuerySchema = queryKeys(['page', 'pageSize', 'classId', 'state', 'homeworkId', 'studentId', 'sort']).pipe(z.strictObject({
  page: integer.pipe(z.number().max(9999)).optional(),
  pageSize: integer.pipe(z.number().max(100)).optional(),
  classId: documentIdSchema.optional(),
  state: z.enum(MARKING_QUEUE_STATES).optional(),
  homeworkId: documentIdSchema.optional(),
  studentId: documentIdSchema.optional(),
  sort: z.enum(MARKING_QUEUE_SORTS).optional(),
}).refine(value => (value.homeworkId === undefined && value.studentId === undefined) || value.classId !== undefined));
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
  markVersion: z.number().int().min(1).nullable().optional(), amendedAt: instant.nullable().optional(), amendmentNote: z.string().max(500).nullable().optional(),
  // lms-phase-20-families-consent item 10: the learner's guardian consent for AI-assisted marking.
  aiConsent: z.enum(['GIVEN', 'NOT_GIVEN']).optional(),
}) });
export const markingSaveInputSchema = z.strictObject({
  submissionId: documentIdSchema, scope: z.string().min(1).max(128), expectedUpdatedAt: instant,
  tutorFeedback: markingTextSchema, tutorCorrection: markingTextSchema, tutorRubric: markingRubricSchema,
  finalScore: points.optional(),
});
export const markingReadInputSchema = z.strictObject({ submissionId: documentIdSchema, scope: z.string().min(1).max(128) });
/** TUT-12 (lms-phase-17-amend-published-mark): the complete new mark and the required note to the Student. */
export const markingAmendInputSchema = markingSaveInputSchema.extend({ finalScore: points, amendmentNote: z.string().trim().min(1).max(500) });
export type MarkingAmendInput = z.infer<typeof markingAmendInputSchema>;
export type TutorMarking = z.infer<typeof tutorMarkingResponseSchema>['data'];
export type MarkingCriterion = z.infer<typeof markingCriterionSchema>;
export type MarkingSaveInput = z.infer<typeof markingSaveInputSchema>;


export const markingQueueQuerySchema = markingReturnQuerySchema.transform(value => ({ ...value, page: value.page ?? 1, pageSize: value.pageSize ?? 25,
  state: value.state ?? 'to-mark' as MarkingQueueState, sort: value.sort ?? 'submitted-asc' as MarkingQueueSort }));
const queueRowSchema = tutorMarkingResponseSchema.shape.data.partial().extend({
  documentId: documentIdSchema,
  student: z.strictObject({ documentId: documentIdSchema.optional(), displayName: z.string().optional() }),
  writingHomework: markingHomeworkSchema.partial().optional(),
  lmsClass: z.strictObject({ documentId: documentIdSchema, name: z.string() }),
  markVersion: z.number().int().min(1).nullable().optional(), amendedAt: instant.nullable().optional(), amendmentNote: z.string().nullable().optional(),
}).refine(row => row.submissionStatus === undefined || row.submissionStatus === 'SUBMITTED');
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
export type MarkingQueueIntent = { page?: number; pageSize?: number; classId?: string; state?: MarkingQueueState; homeworkId?: string; studentId?: string; sort?: MarkingQueueSort };
/** One canonical URL per queue intent; defaults (page 1, 25 rows, To mark, oldest first) are omitted. */
export function markingQueueHref(query: MarkingQueueIntent, path = '/marking') {
  const params = new URLSearchParams();
  if (query.page && query.page !== 1) params.set('page', String(query.page));
  if (query.pageSize && query.pageSize !== 25) params.set('pageSize', String(query.pageSize));
  if (query.classId) params.set('classId', query.classId);
  if (query.state && query.state !== 'to-mark') params.set('state', query.state);
  if (query.classId && query.homeworkId) params.set('homeworkId', query.homeworkId);
  if (query.classId && query.studentId) params.set('studentId', query.studentId);
  if (query.sort && query.sort !== 'submitted-asc') params.set('sort', query.sort);
  return `${path}${params.size ? `?${params}` : ''}`;
}
/** The queue context a workspace carries, without paging: Publish and next restarts at the first row. */
export function markingQueueContext(query: MarkingQueueIntent): MarkingQueueIntent {
  return { classId: query.classId, state: query.state, homeworkId: query.homeworkId, studentId: query.studentId, sort: query.sort };
}
export const MARKING_QUEUE_STATE_LABELS: Record<MarkingQueueState, string> = { 'to-mark': 'To mark', 'ready-to-publish': 'Ready to publish', published: 'Published' };
export const MARKING_QUEUE_SORT_LABELS: Record<MarkingQueueSort, string> = {
  'submitted-asc': 'Oldest submitted first', 'submitted-desc': 'Newest submitted first', 'due-asc': 'Due soonest', 'due-desc': 'Due latest',
};
export function markingQueueLastPage(data: MarkingQueueData) { return Math.max(1, data.pagination.pageCount); }
export function markingQueueRowModel(row: MarkingQueueRow, context: MarkingQueueIntent = {}) {
  const student = row.student.displayName?.trim() || 'Student name unavailable';
  const homework = row.writingHomework?.title?.trim() || 'Homework title unavailable';
  const lmsClass = row.lmsClass.name.trim() || 'Class name unavailable';
  const date = centreDateText(row.submittedAt);
  const published = row.published === true && !!row.releasedAt;
  // TUT-07: the row labels match the counts: saved marking is Ready to publish, no marking is To mark.
  const status = published ? { label: 'Published', tone: 'success' as const } : row.markedAt ? { label: 'Ready to publish', tone: 'info' as const } : { label: 'To mark' };
  return { student, homework, lmsClass, date, submittedAt: row.submittedAt, status, saved: !published && row.markedAt ? 'Marking saved' : undefined,
    href: markingQueueHref(markingQueueContext(context), `/marking/${row.documentId}`), action: published ? 'Review' : 'Mark',
    link: `${published ? 'Review marking' : 'Open marking'} for ${student}: ${homework}` };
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
