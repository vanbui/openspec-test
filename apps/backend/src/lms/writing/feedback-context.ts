import { createHash } from "node:crypto";
import { z, ZodError } from "zod";
import { FEEDBACK_LIMITS, FEEDBACK_SCHEMA_VERSION, documentIdSchema, feedbackLimits, type FeedbackLimits } from "./feedback-schemas";
import {
  FEEDBACK_PROMPT_VERSION, FEEDBACK_WRITING_TYPES, FeedbackPromptError, feedbackPromptInputSchema, prepareFeedbackPrompts,
  type FeedbackPromptInput, type FeedbackWritingType, type PreparedFeedbackPrompts,
} from "./feedback-prompts";

/**
 * Pure preparation of one Writing submission's advisory-feedback context (approved records
 * lms-writing-feedback-provider.md and lms-writing-feedback-request.md). Storage access is a caller-supplied
 * adapter; this module reads no settings, source checkout, tokens or logs, and starts no generation.
 */
export type FeedbackContextCode =
  | "missing-context" | "not-eligible" | "image-dependent" | "unsupported-writing-type" | "invalid-level"
  | "invalid-criteria" | "invalid-template" | "over-budget";

export class FeedbackContextError extends Error {
  constructor(readonly code: FeedbackContextCode) {
    super(`Writing feedback context refused: ${code}`);
    this.name = "FeedbackContextError";
  }
}

// Stored rows carry more attributes than this; unlisted ones (reviewed marks, timestamps, people) are dropped here.
const storedTierSchema = z.object({ points: z.unknown(), description: z.unknown() });
const storedCriterionSchema = z.object({ documentId: documentIdSchema, name: z.unknown(), tiers: z.array(storedTierSchema).nullish() });
const storedContextSchema = z.object({
  submission: z.object({
    documentId: documentIdSchema,
    submissionText: z.string().nullish(),
    submissionStatus: z.string().nullish(),
    published: z.boolean().nullish(),
    releasedAt: z.unknown(),
    writingHomework: z.object({
      documentId: documentIdSchema,
      writingType: z.string().nullish(),
      promptText: z.string().nullish(),
      promptImage: z.unknown(),
      criteria: z.array(storedCriterionSchema).nullish(),
      module: z.object({
        documentId: documentIdSchema,
        lmsClass: z.object({
          documentId: documentIdSchema,
          subjectLevel: z.object({
            documentId: documentIdSchema,
            level: z.object({ documentId: documentIdSchema, value: z.unknown() }),
          }),
        }),
      }),
    }),
  }),
  settings: z.object({ feedbackPrompt: z.string().nullish(), correctionPrompt: z.string().nullish(), rubricPrompt: z.string().nullish() }).nullish(),
});
export type StoredFeedbackContext = z.input<typeof storedContextSchema>;

/** Reads the submission (with homework → criteria/tiers and module → class → subjectLevel → level) and the writing settings. */
export type FeedbackContextReader = (submissionDocumentId: string) => Promise<unknown>;

export type PreparedFeedbackContext = Readonly<{
  submissionDocumentId: string;
  writingHomeworkDocumentId: string;
  input: Readonly<FeedbackPromptInput>;
  prompts: PreparedFeedbackPrompts;
  configDigest: string;
  identity: string;
}>;

const configDigestSchema = z.string().regex(/^[a-f0-9]{64}$/);

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

/** Canonical JSON: object keys sorted at every level, arrays in their (already canonical) order. */
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonicalJson((value as Record<string, unknown>)[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

/**
 * Input identity for dedupe and completion fencing: exact essay, task, writing type, year path, criterion IDs,
 * descriptors and tiers, the three templates, the prompt adaptation and schema versions and the effective
 * configuration digest. Reviewed Tutor fields and update timestamps are not inputs and cannot change it.
 */
export function feedbackInputIdentity(prepared: { submissionDocumentId: string; writingHomeworkDocumentId: string; input: FeedbackPromptInput; configDigest: string }): string {
  return createHash("sha256").update(canonicalJson({
    schemaVersion: FEEDBACK_SCHEMA_VERSION,
    promptVersion: FEEDBACK_PROMPT_VERSION,
    submission: prepared.submissionDocumentId,
    writingHomework: prepared.writingHomeworkDocumentId,
    input: prepared.input,
    configDigest: prepared.configDigest,
  }), "utf8").digest("hex");
}

/** Parse stored context into one immutable, validated prompt input, or refuse; nothing is inferred or truncated. */
export function parseFeedbackContext(stored: unknown, options: { configDigest: string; limits?: FeedbackLimits }): PreparedFeedbackContext {
  const limits = feedbackLimits(options.limits ?? FEEDBACK_LIMITS);
  const configDigest = configDigestSchema.safeParse(options.configDigest);
  if (!configDigest.success) throw new FeedbackContextError("missing-context");
  const parsed = storedContextSchema.safeParse(stored);
  if (!parsed.success) throw new FeedbackContextError("missing-context");
  const { submission, settings } = parsed.data;
  const homework = submission.writingHomework;

  // Only submitted, unreleased work is eligible; publication is the only release and is never undone here.
  if (submission.submissionStatus !== "SUBMITTED" || submission.published === true
    || (submission.releasedAt !== null && submission.releasedAt !== undefined)) throw new FeedbackContextError("not-eligible");
  // No stored proof that the task is complete without its image, so any prompt image refuses (G7-12).
  if (homework.promptImage !== null && homework.promptImage !== undefined
    && !(Array.isArray(homework.promptImage) && homework.promptImage.length === 0)) throw new FeedbackContextError("image-dependent");

  const writingType = homework.writingType?.toLowerCase();
  if (!writingType || !(FEEDBACK_WRITING_TYPES as readonly string[]).includes(writingType)) throw new FeedbackContextError("unsupported-writing-type");
  const subjectLevel = homework.module.lmsClass.subjectLevel;
  const level = subjectLevel.level.value;
  if (typeof level !== "number" || !Number.isSafeInteger(level) || level < 1 || level > 12) throw new FeedbackContextError("invalid-level");

  const studentWork = submission.submissionText ?? "";
  const task = homework.promptText ?? "";
  if (!studentWork.trim() || !task.trim()) throw new FeedbackContextError("missing-context");
  if (studentWork.length > limits.maxStudentChars) throw new FeedbackContextError("over-budget");
  const templates = { feedback: settings?.feedbackPrompt ?? "", correction: settings?.correctionPrompt ?? "", rubric: settings?.rubricPrompt ?? "" };
  if (Object.values(templates).some(template => !template.trim())) throw new FeedbackContextError("invalid-template");

  // Canonical order: criteria by document ID, tiers by points; titles stay labels only.
  const criteria = [...(homework.criteria ?? [])].sort((a, b) => a.documentId < b.documentId ? -1 : a.documentId > b.documentId ? 1 : 0)
    .map(criterion => ({
      documentId: criterion.documentId,
      title: criterion.name,
      tiers: [...(criterion.tiers ?? [])].map(tier => ({ points: tier.points, descriptor: tier.description }))
        .sort((a, b) => (typeof a.points === "number" && typeof b.points === "number" ? a.points - b.points : 0)),
    }));
  if (!criteria.length) throw new FeedbackContextError("invalid-criteria");

  const levelPath = [`writingHomework:${homework.documentId}`, `module:${homework.module.documentId}`,
    `lmsClass:${homework.module.lmsClass.documentId}`, `subjectLevel:${subjectLevel.documentId}`, `level:${subjectLevel.level.documentId}`].join("/");
  const candidate = { writingType: writingType as FeedbackWritingType, level, levelPath, task, studentWork, criteria, templates };
  const input = feedbackPromptInputSchema(limits).safeParse(candidate);
  if (!input.success) {
    const criteriaFault = input.error.issues.some(issue => issue.path[0] === "criteria");
    throw new FeedbackContextError(criteriaFault ? "invalid-criteria" : input.error.issues.some(issue => issue.path[0] === "templates") ? "invalid-template" : "over-budget");
  }

  let prompts: PreparedFeedbackPrompts;
  try {
    prompts = prepareFeedbackPrompts(input.data, limits);
  } catch (error) {
    if (error instanceof FeedbackPromptError) throw new FeedbackContextError(error.code === "over-budget" ? "over-budget" : "invalid-template");
    if (error instanceof ZodError) throw new FeedbackContextError("missing-context");
    throw error;
  }
  const prepared = {
    submissionDocumentId: submission.documentId,
    writingHomeworkDocumentId: homework.documentId,
    input: input.data,
    prompts,
    configDigest: configDigest.data,
  };
  return deepFreeze({ ...prepared, identity: feedbackInputIdentity(prepared) });
}

/** Read through the caller's adapter, then prepare. A read failure is the adapter's to report; absence refuses. */
export async function prepareFeedbackContext(read: FeedbackContextReader, submissionDocumentId: string, options: { configDigest: string; limits?: FeedbackLimits }) {
  if (!documentIdSchema.safeParse(submissionDocumentId).success) throw new FeedbackContextError("missing-context");
  const stored = await read(submissionDocumentId);
  if (stored === null || stored === undefined) throw new FeedbackContextError("missing-context");
  const prepared = parseFeedbackContext(stored, options);
  // The adapter must return the submission it was asked for.
  if (prepared.submissionDocumentId !== submissionDocumentId) throw new FeedbackContextError("missing-context");
  return prepared;
}
