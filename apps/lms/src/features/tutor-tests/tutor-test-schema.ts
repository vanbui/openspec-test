import { z } from 'zod';
import { testSchema } from '@/features/tests/test-schema';
import { questionSchema } from '@/features/practice/practice-schema';
import type { components } from '@/lib/api/generated/schema';
import { knowledgePointNameSchema } from '@/features/progress/progress-schema';

const nonblank = (value: string) => value.trim().length > 0;
const option = questionSchema.shape.options.element.extend({
  text: questionSchema.shape.options.element.shape.text.refine(nonblank),
  isCorrect: z.boolean().optional(),
});
const question = questionSchema.extend({
  body: questionSchema.shape.body.refine(nonblank),
  options: z.array(option).min(2).max(100),
  explanation: z.string().max(100_000).nullable().optional(),
});
export const previewSchema = testSchema.extend({
  testType: z.literal('MODULE'),
  passages: z.array(questionSchema.shape.passage.unwrap()).max(1000),
  questions: z.array(question).max(1000),
}).refine(value => new Set(value.questions.map(row => row.documentId)).size === value.questions.length
  && new Set(value.passages.map(row => row.documentId)).size === value.passages.length);
export const previewResponseSchema = z.strictObject({ data: previewSchema }) satisfies z.ZodType<components['schemas']['LmsPreviewOnlineTestResponse']>;
export type TutorPreview = z.infer<typeof previewSchema>;
export type PreviewGroup = { passage?: TutorPreview['passages'][number]; missingPassage: boolean; questions: { question: TutorPreview['questions'][number]; ordinal: number }[] };
/** Keep server order within each passage, with ordinals from the original question list. */
export function previewGroups(preview: TutorPreview): PreviewGroup[] {
  const groups = new Map<string, PreviewGroup>();
  preview.questions.forEach((question, index) => {
    const key = question.passage?.documentId ?? `question-${question.documentId}`;
    let group = groups.get(key);
    if (!group) {
      const passage = question.passage && preview.passages.find(row => row.documentId === question.passage!.documentId);
      group = { passage, missingPassage: !!question.passage && (!passage || (!passage.body?.trim() && !passage.images?.length)), questions: [] };
      groups.set(key, group);
    }
    group.questions.push({ question, ordinal: index + 1 });
  });
  return [...groups.values()];
}
export function hasCorrectAnswers(question: TutorPreview['questions'][number]): boolean {
  const count = question.options.filter(option => option.isCorrect === true).length;
  return question.options.every(option => typeof option.isCorrect === 'boolean') && (question.answerMode === 'SINGLE' ? count === 1 : count > 0);
}
export function previewQuestionState(question: TutorPreview['questions'][number], group: PreviewGroup) {
  return {
    correctAvailable: hasCorrectAnswers(question),
    hasMedia: !!(question.images?.length || question.options.some(option => option.image) || group.passage?.images?.length),
  };
}

const percentage = z.number().finite().min(0).max(100);
const aggregateCount = z.number().int().safe().nonnegative();
export const scoreSummarySchema = z.strictObject({
  count: aggregateCount, meanScore: percentage.nullable(), minScore: percentage.nullable(), maxScore: percentage.nullable(),
}).refine(row => (row.count !== 0 || [row.meanScore, row.minScore, row.maxScore].every(value => value === null))
  && (row.minScore === null || row.maxScore === null || row.minScore <= row.maxScore)
  && (row.meanScore === null || ((row.minScore === null || row.meanScore >= row.minScore - 0.005000001) && (row.maxScore === null || row.meanScore <= row.maxScore + 0.005000001))));
export const scoreSummaryResponseSchema = z.strictObject({ data: z.array(scoreSummarySchema).length(1) }) satisfies z.ZodType<components['schemas']['LmsGetTestScoreStatsResponse']>;
export const cohortRowSchema = z.strictObject({ knowledgePointId: questionSchema.shape.documentId, knowledgePoint: knowledgePointNameSchema, correct: aggregateCount, total: aggregateCount, mastery: z.number().finite().min(0).max(1).nullable() })
  .refine(row => row.correct <= row.total && (row.total === 0 ? row.mastery === null : row.mastery !== null && Math.abs(row.mastery - row.correct / row.total) < 1e-10));
export const cohortResponseSchema = z.strictObject({ data: z.array(cohortRowSchema) }).refine(value => new Set(value.data.map(row => row.knowledgePointId)).size === value.data.length) satisfies z.ZodType<components['schemas']['LmsGetTestKpCohortResponse']>;
export type ScoreSummary = z.infer<typeof scoreSummarySchema>;
export type CohortRow = z.infer<typeof cohortRowSchema>;
export const insightsOperations = ['GET:/api/v1/lms/online_tests/{testId}/score_stats', 'GET:/api/v1/lms/online_tests/{testId}/kp_cohort'] as const;
