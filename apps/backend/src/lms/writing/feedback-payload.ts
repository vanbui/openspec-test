import { z } from "zod";

/**
 * Private writing-feedback job payload, version 1 (approved runner, request and completion records). Identifiers and
 * digests only: no essay, prompt, template, output, name, secret or generic updatedAt. The platform envelope keeps its
 * 65536-byte JSON bound and its JOB_PAYLOAD_* refusal codes.
 */
export const WRITING_FEEDBACK_JOB = Object.freeze({ application: "lms", type: "writing-feedback", payloadVersion: 1 } as const);
const documentId = z.string().regex(/^[a-z0-9]{24}$/);
const hex64 = z.string().regex(/^[a-f0-9]{64}$/);
export const writingFeedbackPayloadSchema = z.strictObject({
  submissionDocumentId: documentId,
  actorDocumentId: documentId,
  intent: hex64,
  inputDigest: hex64,
  configDigest: hex64,
  adaptationVersion: z.literal(1),
  schemaVersion: z.literal(1),
  retriedFromJobId: documentId.optional(),
});
export type WritingFeedbackPayload = z.infer<typeof writingFeedbackPayloadSchema>;

export const writingFeedbackDedupeKey = (payload: Pick<WritingFeedbackPayload, "submissionDocumentId" | "intent">) =>
  `writing-feedback:${payload.submissionDocumentId}:${payload.intent}`;

/** Handler schema: refuse with the platform's safe code, never echoing payload values. */
export const writingFeedbackPayloadParser = Object.freeze({
  parse(value: unknown): WritingFeedbackPayload {
    const parsed = writingFeedbackPayloadSchema.safeParse(value);
    if (!parsed.success) throw new Error("JOB_PAYLOAD_SCHEMA_INVALID");
    return Object.freeze(parsed.data);
  },
});
