import { z } from "zod";

/**
 * Advisory writing-feedback output contract (approved record lms-writing-feedback-provider.md).
 * Backend-owned: it imports no frontend code and no shared provider configuration. Criteria and limits
 * arrive as immutable arguments, so one prepared context validates all three generators identically.
 */
export const FEEDBACK_SCHEMA_VERSION = "lms-writing-output-v1";

export type FeedbackLimits = Readonly<{
  maxStudentChars: number;
  maxAssembledPromptChars: number;
  maxFeedbackChars: number;
  maxCorrectionChars: number;
  maxCriteria: number;
  maxTiersPerCriterion: number;
  maxResponseBytes: number;
}>;

/** Version-one ceilings (AI-SPEC §4). Configuration may lower them; raising them needs a reviewed amendment. */
export const FEEDBACK_LIMITS: FeedbackLimits = Object.freeze({
  maxStudentChars: 12_000,
  maxAssembledPromptChars: 48_000,
  maxFeedbackChars: 12_000,
  maxCorrectionChars: 100_000,
  maxCriteria: 100,
  maxTiersPerCriterion: 100,
  maxResponseBytes: 524_288,
});

export type FeedbackGenerator = "feedback" | "correction" | "rubric";
export const FEEDBACK_GENERATORS: readonly FeedbackGenerator[] = Object.freeze(["feedback", "correction", "rubric"]);

export const documentIdSchema = z.string().regex(/^[a-z0-9]{24}$/);
export const nonBlank = (max: number) => z.string().min(1).max(max).refine(value => value.trim().length > 0, "Non-blank text required");
const safePoints = z.number().int().nonnegative().refine(Number.isSafeInteger, "Safe integer required");

const limitsSchema = z.strictObject({
  maxStudentChars: z.number().int().positive().max(FEEDBACK_LIMITS.maxStudentChars),
  maxAssembledPromptChars: z.number().int().positive().max(FEEDBACK_LIMITS.maxAssembledPromptChars),
  maxFeedbackChars: z.number().int().positive().max(FEEDBACK_LIMITS.maxFeedbackChars),
  maxCorrectionChars: z.number().int().positive().max(FEEDBACK_LIMITS.maxCorrectionChars),
  maxCriteria: z.number().int().positive().max(FEEDBACK_LIMITS.maxCriteria),
  maxTiersPerCriterion: z.number().int().positive().max(FEEDBACK_LIMITS.maxTiersPerCriterion),
  maxResponseBytes: z.number().int().positive().max(FEEDBACK_LIMITS.maxResponseBytes),
});

/** Refuse limits above the version-one ceilings; lower values are allowed. */
export function feedbackLimits(value: unknown = FEEDBACK_LIMITS): FeedbackLimits {
  return Object.freeze(limitsSchema.parse(value));
}

export function feedbackCriteriaSchema(limits: FeedbackLimits = FEEDBACK_LIMITS) {
  const criterion = z.strictObject({
    documentId: documentIdSchema,
    title: nonBlank(limits.maxAssembledPromptChars),
    tiers: z.array(z.strictObject({ points: safePoints, descriptor: nonBlank(limits.maxAssembledPromptChars) }))
      .min(1).max(limits.maxTiersPerCriterion),
  });
  return z.array(criterion).min(1).max(limits.maxCriteria).superRefine((criteria, ctx) => {
    // Titles are labels and may repeat; document IDs are identity, and each point choice must be unambiguous.
    if (new Set(criteria.map(c => c.documentId)).size !== criteria.length
      || criteria.some(c => new Set(c.tiers.map(t => t.points)).size !== c.tiers.length)) {
      ctx.addIssue({ code: "custom", message: "Unique criterion IDs and unambiguous point choices required" });
    }
    // Non-negative choices make the sum of maxima a bound for every possible selection.
    const maximum = criteria.reduce((sum, c) => sum + Math.max(...c.tiers.map(t => t.points)), 0);
    if (!Number.isSafeInteger(maximum)) ctx.addIssue({ code: "custom", message: "Unsafe possible rubric total" });
  });
}
export type FeedbackCriteria = z.infer<ReturnType<typeof feedbackCriteriaSchema>>;

/** The structural (transport-representable) shapes, before dynamic criterion membership is applied. */
function structuralShapes(limits: FeedbackLimits) {
  return {
    feedback: z.strictObject({ feedback: z.string().min(1).max(limits.maxFeedbackChars) }),
    correction: z.strictObject({ correction: z.string().min(1).max(limits.maxCorrectionChars) }),
    rubric: z.strictObject({
      rubric: z.array(z.strictObject({ criterionId: documentIdSchema, points: z.number().int().nonnegative() }))
        .min(1).max(limits.maxCriteria),
    }),
  };
}

/** Strict output schemas bound to one prepared criteria set; any invalid generator output refuses. */
export function createFeedbackOutputSchemas(criteriaValue: unknown, limitsValue: unknown = FEEDBACK_LIMITS) {
  const limits = feedbackLimits(limitsValue);
  const criteria = feedbackCriteriaSchema(limits).parse(criteriaValue);
  const allowed = new Map(criteria.map(c => [c.documentId, new Set(c.tiers.map(t => t.points))]));
  const shapes = structuralShapes(limits);
  const feedback = shapes.feedback.extend({ feedback: nonBlank(limits.maxFeedbackChars) });
  const correction = shapes.correction.extend({ correction: nonBlank(limits.maxCorrectionChars) });
  const rubric = z.strictObject({
    rubric: z.array(z.strictObject({ criterionId: documentIdSchema, points: safePoints })).min(1).max(limits.maxCriteria),
  }).superRefine(({ rubric: rows }, ctx) => {
    if (rows.length !== criteria.length || new Set(rows.map(r => r.criterionId)).size !== rows.length
      || rows.some(r => !allowed.get(r.criterionId)?.has(r.points))) {
      ctx.addIssue({ code: "custom", message: "Exact criteria and tier points required" });
    }
    if (!Number.isSafeInteger(rows.reduce((sum, row) => sum + row.points, 0))) {
      ctx.addIssue({ code: "custom", message: "Unsafe rubric total" });
    }
  });
  return { feedback, correction, rubric };
}
export type FeedbackBundle = {
  feedback: { feedback: string };
  correction: { correction: string };
  rubric: { rubric: { criterionId: string; points: number }[] };
};

/** A complete three-output bundle, or a refusal: partial output never looks like a recommendation. */
export function parseFeedbackBundle(criteria: unknown, output: unknown, limits: unknown = FEEDBACK_LIMITS): FeedbackBundle {
  return z.strictObject(createFeedbackOutputSchemas(criteria, limits)).parse(output);
}

/**
 * Strict transport JSON schemas derived from the same zod shapes (additionalProperties false, same bounds).
 * Non-blank text, exact tier membership and the safe total are not representable here, so every
 * transported value is still parsed by createFeedbackOutputSchemas.
 */
export function feedbackTransportSchemas(limitsValue: unknown = FEEDBACK_LIMITS) {
  const shapes = structuralShapes(feedbackLimits(limitsValue));
  return Object.freeze({
    feedback: z.toJSONSchema(shapes.feedback),
    correction: z.toJSONSchema(shapes.correction),
    rubric: z.toJSONSchema(shapes.rubric),
  });
}

// A local scripted envelope for deterministic evaluation, not a provider or HTTP contract.
const scriptedCompletionSchema = z.strictObject({
  status: z.literal("completed"),
  finishReason: z.literal("stop"),
  content: z.string().min(1),
});

export function parseScriptedCompletion(criteria: unknown, generator: FeedbackGenerator, value: unknown, limitsValue: unknown = FEEDBACK_LIMITS) {
  const limits = feedbackLimits(limitsValue);
  const completion = scriptedCompletionSchema.parse(value);
  if (completion.content.length > limits.maxResponseBytes || Buffer.byteLength(completion.content, "utf8") > limits.maxResponseBytes) {
    throw new Error("Scripted response exceeds byte budget");
  }
  let decoded: unknown;
  try { decoded = JSON.parse(completion.content); } catch { throw new Error("Invalid scripted JSON response"); }
  return createFeedbackOutputSchemas(criteria, limits)[generator].parse(decoded);
}
