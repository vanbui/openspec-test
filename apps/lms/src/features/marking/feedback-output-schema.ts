import { z } from 'zod';

export const FEEDBACK_SCHEMA_VERSION = 'lms-writing-output-v1';
export const FEEDBACK_LIMITS = Object.freeze({
  maxStudentChars: 12_000,
  maxAssembledPromptChars: 48_000,
  maxFeedbackChars: 12_000,
  maxCorrectionChars: 100_000,
  maxCriteria: 100,
  maxResponseBytes: 524_288,
});

const nonBlank = (max: number) => z.string().min(1).max(max).refine(value => value.trim().length > 0, 'Non-blank text required');
const safePoints = z.number().int().nonnegative().refine(Number.isSafeInteger, 'Safe integer required');
const documentId = z.string().regex(/^[a-z0-9]{24}$/);
const criterionSchema = z.object({
  documentId,
  title: nonBlank(FEEDBACK_LIMITS.maxAssembledPromptChars),
  tiers: z.array(z.object({ points: safePoints, descriptor: nonBlank(FEEDBACK_LIMITS.maxAssembledPromptChars) }).strict()).min(1).max(100),
}).strict();

export const feedbackCriteriaSchema = z.array(criterionSchema).min(1).max(FEEDBACK_LIMITS.maxCriteria).superRefine((criteria, ctx) => {
  if (new Set(criteria.map(c => c.documentId)).size !== criteria.length || criteria.some(c => new Set(c.tiers.map(t => t.points)).size !== c.tiers.length)) {
    ctx.addIssue({ code: 'custom', message: 'Unique criterion IDs and unambiguous point choices required' });
  }
  // Non-negative choices make the sum of maxima a bound for every possible selection.
  const maximum = criteria.reduce((sum, c) => sum + Math.max(...c.tiers.map(t => t.points)), 0);
  if (!Number.isSafeInteger(maximum)) ctx.addIssue({ code: 'custom', message: 'Unsafe possible rubric total' });
});
export type FeedbackCriteria = z.infer<typeof feedbackCriteriaSchema>;
export type FeedbackGenerator = 'feedback' | 'correction' | 'rubric';

export function createFeedbackOutputSchemas(context: unknown) {
  const criteria = feedbackCriteriaSchema.parse(context);
  const allowed = new Map(criteria.map(c => [c.documentId, new Set(c.tiers.map(t => t.points))]));
  const feedback = z.object({ feedback: nonBlank(FEEDBACK_LIMITS.maxFeedbackChars) }).strict();
  const correction = z.object({ correction: nonBlank(FEEDBACK_LIMITS.maxCorrectionChars) }).strict();
  const rubric = z.object({
    rubric: z.array(z.object({ criterionId: documentId, points: safePoints }).strict()).min(1).max(FEEDBACK_LIMITS.maxCriteria),
  }).strict().superRefine(({ rubric: rows }, ctx) => {
    if (rows.length !== criteria.length || new Set(rows.map(r => r.criterionId)).size !== rows.length || rows.some(r => !allowed.get(r.criterionId)?.has(r.points))) {
      ctx.addIssue({ code: 'custom', message: 'Exact criteria and tier points required' });
    }
    if (!Number.isSafeInteger(rows.reduce((sum, row) => sum + row.points, 0))) {
      ctx.addIssue({ code: 'custom', message: 'Unsafe rubric total' });
    }
  });
  return { feedback, correction, rubric };
}

export function parseFeedbackBundle(criteria: unknown, output: unknown) {
  const schemas = createFeedbackOutputSchemas(criteria);
  return z.object(schemas).strict().parse(output);
}

// A local scripted envelope for corpus preparation, not a provider or HTTP contract.
const scriptedCompletionSchema = z.object({
  status: z.literal('completed'),
  finishReason: z.literal('stop'),
  content: z.string().min(1),
}).strict();

export function parseScriptedCompletion(criteria: unknown, generator: FeedbackGenerator, value: unknown) {
  const completion = scriptedCompletionSchema.parse(value);
  if (completion.content.length > FEEDBACK_LIMITS.maxResponseBytes || new TextEncoder().encode(completion.content).byteLength > FEEDBACK_LIMITS.maxResponseBytes) {
    throw new Error('Scripted response exceeds byte budget');
  }
  let decoded: unknown;
  try { decoded = JSON.parse(completion.content); } catch { throw new Error('Invalid scripted JSON response'); }
  return createFeedbackOutputSchemas(criteria)[generator].parse(decoded);
}
