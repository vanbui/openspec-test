import { z } from 'zod';
import { documentIdSchema } from './writing-schema';
import { writingTextSchema } from './editor-state';
import { rubricLines, rubricMaximum, type RubricLine } from './rubric-presentation';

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
// lms-phase-17-amend-published-mark: the released version travels with the mark and never without it.
const reviewedKeys = ['tutorFeedback', 'tutorCorrection', 'tutorRubric', 'finalScore', 'markedAt', 'markVersion', 'amendedAt', 'amendmentNote'] as const;
export const ownWritingResponseSchema = z.strictObject({ data: z.strictObject({
  documentId: documentIdSchema, submissionText: writingTextSchema, submissionStatus: z.enum(['DRAFT', 'SUBMITTED']),
  submittedAt: instant.optional(), createdAt: instant.optional(), updatedAt: instant.optional(), writingHomework: homework,
  releasedAt: instant.optional(), markedAt: instant.optional(), finalScore: z.number().finite().nonnegative().nullable().optional(),
  tutorFeedback: z.string().nullable().optional(), tutorCorrection: z.string().nullable().optional(),
  tutorRubric: z.array(z.strictObject({ criterionId: documentIdSchema, points: z.number().finite().nonnegative() })).nullable().optional(),
  markVersion: z.number().int().min(1).nullable().optional(), amendedAt: instant.nullable().optional(), amendmentNote: z.string().max(500).nullable().optional(),
}).superRefine((row, ctx) => {
  // Reviewed fields without the server's release proof invalidate the entire response.
  if ((!row.releasedAt && reviewedKeys.some(key => key in row)) || (row.releasedAt && row.submissionStatus !== 'SUBMITTED')) {
    ctx.addIssue({ code: 'custom', message: 'Invalid release projection' });
  }
}) });
export type ReleasedFeedback = { status: 'unreleased' } | {
  status: 'released'; releasedAt: string; score?: number | null; maximum?: number; feedback?: string | null; correction?: string | null;
  rubric: RubricLine[];
  /** UI17-16: present only when a Tutor amended the mark (version 2 or later) with its date. */
  amendment?: { at: string; note?: string };
};
export function releasedFeedback(row: z.infer<typeof ownWritingResponseSchema>['data']): ReleasedFeedback {
  if (!row.releasedAt) return { status: 'unreleased' };
  // Only the published projection is read; the maximum and tier text come from the homework's own rubric (STU-14).
  const maximum = rubricMaximum(row.writingHomework.criteria);
  return { status: 'released', releasedAt: row.releasedAt, score: row.finalScore, ...(maximum === undefined ? {} : { maximum }),
    feedback: row.tutorFeedback, correction: row.tutorCorrection, rubric: rubricLines(row.writingHomework.criteria, row.tutorRubric),
    ...(row.markVersion && row.markVersion > 1 && row.amendedAt ? { amendment: { at: row.amendedAt, ...(row.amendmentNote?.trim() ? { note: row.amendmentNote.trim() } : {}) } } : {}) };
}
