import { z } from 'zod';
import { documentIdSchema } from './writing-schema';
import { writingTextSchema } from './editor-state';

const instant = z.iso.datetime({ offset: true });
const criterion = z.strictObject({
  documentId: documentIdSchema.optional(), name: z.string().optional(), description: z.string().optional(),
  tiers: z.array(z.strictObject({ points: z.number().finite().optional(), description: z.string().optional() })).optional(),
});
const homework = z.strictObject({
  documentId: documentIdSchema, title: z.string().optional(), promptText: z.string().optional(), writingType: z.string().optional(),
  startDate: instant.optional(), endDate: instant.optional(), dueDate: instant.optional(), criteria: z.array(criterion).optional(),
  promptImage: z.strictObject({ documentId: documentIdSchema.optional(), name: z.string().optional(), mime: z.string().optional(), size: z.number().nonnegative().optional(), downloadUrl: z.string().optional() }).optional(),
});
const reviewedKeys = ['tutorFeedback', 'tutorCorrection', 'tutorRubric', 'finalScore', 'markedAt'] as const;
export const ownWritingResponseSchema = z.strictObject({ data: z.strictObject({
  documentId: documentIdSchema, submissionText: writingTextSchema, submissionStatus: z.enum(['DRAFT', 'SUBMITTED']),
  submittedAt: instant.optional(), createdAt: instant.optional(), updatedAt: instant.optional(), writingHomework: homework,
  releasedAt: instant.optional(), markedAt: instant.optional(), finalScore: z.number().finite().nonnegative().nullable().optional(),
  tutorFeedback: z.string().nullable().optional(), tutorCorrection: z.string().nullable().optional(),
  tutorRubric: z.array(z.strictObject({ criterionId: documentIdSchema, points: z.number().finite().nonnegative() })).nullable().optional(),
}).superRefine((row, ctx) => {
  // Reviewed fields without the server's release proof invalidate the entire response.
  if ((!row.releasedAt && reviewedKeys.some(key => key in row)) || (row.releasedAt && row.submissionStatus !== 'SUBMITTED')) {
    ctx.addIssue({ code: 'custom', message: 'Invalid release projection' });
  }
}) });
export type ReleasedFeedback = { status: 'unreleased' } | {
  status: 'released'; releasedAt: string; score?: number | null; feedback?: string | null; correction?: string | null;
  rubric: { label: string; points: number }[];
};
export function releasedFeedback(row: z.infer<typeof ownWritingResponseSchema>['data']): ReleasedFeedback {
  if (!row.releasedAt) return { status: 'unreleased' };
  return { status: 'released', releasedAt: row.releasedAt, score: row.finalScore, feedback: row.tutorFeedback, correction: row.tutorCorrection,
    rubric: (row.tutorRubric ?? []).map((item, index) => ({
      label: row.writingHomework.criteria?.find(value => value.documentId === item.criterionId)?.name || `Criterion ${index + 1}`, points: item.points,
    })) };
}
