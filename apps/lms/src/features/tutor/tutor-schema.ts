import { z } from 'zod';
import type { components } from '@/lib/api/generated/schema';
import { documentIdSchema } from '@/features/classes/classes-schema';

/* lms-phase-17-tutor-workspace items 1, 2, 4 and 5: strict parses of the approved Tutor reads. */
const instant = z.iso.datetime({ offset: true });
const count = z.number().int().safe().nonnegative();
const named = z.strictObject({ documentId: documentIdSchema, name: z.string() });
export const personSchema = z.strictObject({ documentId: documentIdSchema, displayName: z.string().optional() });
const subjectLevelSchema = z.strictObject({
  documentId: documentIdSchema.optional(), displayName: z.string().optional(),
  subject: z.strictObject({ documentId: documentIdSchema.optional(), name: z.string().optional(), displayOrder: z.number().nullable().optional() }).optional(),
  level: z.strictObject({ documentId: documentIdSchema.optional(), name: z.string().optional(), value: z.number().nullable().optional() }).optional(),
});
export const gradebookColumnSchema = z.strictObject({
  columnId: documentIdSchema, kind: z.enum(['WRITING_HOMEWORK', 'ONLINE_TEST', 'OFFLINE_TEST']), title: z.string(),
  moduleId: documentIdSchema, dueAt: instant.nullable(), maxPoints: count.nullable(),
});
export const gradebookCellSchema = z.union([
  z.strictObject({ columnId: documentIdSchema, state: z.enum(['NOT_SUBMITTED', 'NOT_STARTED', 'IN_PROGRESS', 'MISSED', 'OFFLINE']) }),
  z.strictObject({ columnId: documentIdSchema, state: z.enum(['TO_MARK', 'READY_TO_PUBLISH']), submissionId: documentIdSchema, submittedAt: instant.nullable() }),
  z.strictObject({ columnId: documentIdSchema, state: z.literal('PUBLISHED'), submissionId: documentIdSchema, finalScore: count.nullable(), releasedAt: instant.nullable() }),
  z.strictObject({ columnId: documentIdSchema, state: z.literal('SUBMITTED'), score: z.number().min(0).max(100).nullable(), submittedAt: instant.nullable() }),
]);
const pagination = z.strictObject({ page: count.min(1), pageSize: count.min(1).max(100), pageCount: count, total: count });
export const gradebookResponseSchema = z.strictObject({
  data: z.strictObject({ class: named, columns: z.array(gradebookColumnSchema).max(500),
    rows: z.array(z.strictObject({ student: personSchema, cells: z.array(gradebookCellSchema) })).max(100) }),
  meta: z.strictObject({ pagination }),
}) satisfies z.ZodType<components['schemas']['LmsGetClassGradebookResponse']>;
export const tutoredStudentResponseSchema = z.strictObject({ data: z.strictObject({
  student: personSchema,
  classes: z.array(z.strictObject({ class: z.strictObject({ documentId: documentIdSchema, name: z.string(), subjectLevel: subjectLevelSchema.nullable() }),
    columns: z.array(gradebookColumnSchema), cells: z.array(gradebookCellSchema) })),
  testResults: z.array(z.strictObject({ subjectLevel: subjectLevelSchema.nullable(), results: z.array(z.strictObject({
    testId: documentIdSchema, title: z.string(), score: z.number().min(0).max(100).nullable(), submittedAt: instant.nullable() })) })),
}) });
export const insightsResponseSchema = z.strictObject({ data: z.strictObject({
  test: z.strictObject({ documentId: documentIdSchema, title: z.string(), class: named, questionCount: count, maxPoints: z.number().nonnegative().nullable() }),
  summary: z.strictObject({ submitted: count, notSubmitted: count, meanScore: z.number().min(0).max(100).nullable(), medianScore: z.number().min(0).max(100).nullable() }),
  distribution: z.array(z.strictObject({ from: count.max(90), to: count.min(10).max(100), count })).length(10),
  students: z.array(z.strictObject({ student: personSchema, state: z.enum(['NOT_STARTED', 'IN_PROGRESS', 'MISSED', 'SUBMITTED']),
    score: z.number().min(0).max(100).nullable(), submittedAt: instant.nullable() })),
  questions: z.array(z.strictObject({ questionId: documentIdSchema, order: count.min(1), stem: z.string().max(200),
    knowledgePoints: z.array(z.strictObject({ title: z.string(), code: z.string().nullable() })), correct: count, incorrect: count, unanswered: count })),
}) });
const criterion = z.strictObject({ documentId: documentIdSchema.optional(), name: z.string().optional(), description: z.string().optional(),
  tiers: z.array(z.strictObject({ points: count.optional(), description: z.string().optional() })).optional() });
export const tutorHomeworkSchema = z.strictObject({
  documentId: documentIdSchema, title: z.string().optional(), writingType: z.string().optional(), promptText: z.string().optional(),
  startDate: instant.optional(), endDate: instant.optional(), dueDate: instant.optional(), criteria: z.array(criterion).optional(),
  promptImage: z.strictObject({ documentId: documentIdSchema.optional(), name: z.string().optional(), mime: z.string().optional(), size: z.number().nonnegative().optional(), downloadUrl: z.string().optional() }).optional(),
});
export const tutorHomeworkResponseSchema = z.strictObject({ data: tutorHomeworkSchema });
export const tutorHomeworkListSchema = z.strictObject({ data: z.array(tutorHomeworkSchema).max(100), meta: z.strictObject({ pagination }) });
export type GradebookColumn = z.infer<typeof gradebookColumnSchema>;
export type GradebookCell = z.infer<typeof gradebookCellSchema>;
export type Gradebook = z.infer<typeof gradebookResponseSchema>;
export type TutoredStudent = z.infer<typeof tutoredStudentResponseSchema>['data'];
export type TestInsights = z.infer<typeof insightsResponseSchema>['data'];
export type TutorHomework = z.infer<typeof tutorHomeworkSchema>;

export const gradebookCapability = { menuPath: 'Classes:Gradebook', operation: 'GET:/api/v1/lms/classes/{classId}/gradebook' } as const;
export const tutoredStudentCapability = { menuPath: 'Classes:Gradebook', operation: 'GET:/api/v1/lms/tutor/students/{studentId}' } as const;
export const testInsightsCapability = { menuPath: 'Tests:Test Insights', operation: 'GET:/api/v1/lms/online_tests/{testId}/insights' } as const;
export const tutorHomeworkOperations = { list: 'GET:/api/v1/lms/writing_homeworks', detail: 'GET:/api/v1/lms/writing_homeworks/{homeworkId}' } as const;
