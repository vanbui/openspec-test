import type { Core, UID } from "@strapi/strapi";
import type { Knex } from "knex";
import { createJobTransitions, type JobAuthority } from "../../platform/jobs/transitions";
import { completeWritingFeedback, type CompletionResult } from "./feedback-completion";
import type { WritingFeedbackConfig } from "./feedback-config";
import { FeedbackContextError, parseFeedbackContext, type PreparedFeedbackContext } from "./feedback-context";
import { WritingCoordinationRefusal, lockWritingFeedbackContext, reserveWritingWriter, writingFeedbackInputDigest } from "./feedback-coordination";
import type { WritingCompletionTransport } from "./feedback-deterministic";
import type { WritingFeedbackPayload } from "./feedback-payload";
import { WritingFeedbackProviderError, generateWritingFeedback } from "./feedback-provider";
import type { FeedbackBundle } from "./feedback-schemas";

/**
 * One writing-feedback attempt (approved runner record): resolve one immutable snapshot under coordination and
 * release every lock; start feedback, correction and rubric together; validate all three; then hand the bundle to the
 * atomic completion. Transport or validation failure throws, so the platform's bounded retry, backoff and dead-letter
 * stay the only automatic retry. A stale decision (reset, release, supersession, changed input, scope or configuration)
 * is not retried: the exact still-owned job is cancelled under submission-before-job locks. Lease loss writes nothing.
 */
export type AttemptOutcome = "completed" | "discarded" | "lost-authority";
export type AttemptObservation = Readonly<{ outcome: AttemptOutcome | "failed"; category?: string; durationMs: number }>;

const SUBMISSION = "api::lms-writing-submission.lms-writing-submission";
type Row = { id: number; documentId: string; [key: string]: unknown };
/** Refusals that mean the work is stale; anything about the lease or cancellation is a no-write outcome instead. */
const NO_WRITE = new Set(["lost-authority", "cancelled"]);

export type SnapshotResult = { status: "ready"; prepared: PreparedFeedbackContext } | { status: "stale"; reason: string };

/** Resolve the immutable generation input under coordination, then release every lock before any provider call. */
export async function resolveWritingFeedbackSnapshot(host: Core.Strapi, input: {
  jobId: number; payload: WritingFeedbackPayload; config: WritingFeedbackConfig;
}): Promise<SnapshotResult> {
  const { jobId, payload, config } = input;
  if (payload.configDigest !== config.digest) return { status: "stale", reason: "config-changed" };
  try {
    return await host.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
      const snapshot = await lockWritingFeedbackContext(host, trx, { submissionDocumentId: payload.submissionDocumentId, actorDocumentId: payload.actorDocumentId });
      const submission = snapshot.submission;
      if (submission.submissionStatus !== "SUBMITTED" || submission.published === true || submission.releasedAt != null || submission.publishedBy) {
        return { status: "stale" as const, reason: "not-eligible" };
      }
      if ((submission.aiDraftJob as Row | null)?.id !== jobId) return { status: "stale" as const, reason: "superseded" };
      if (writingFeedbackInputDigest(snapshot.stored, config.digest) !== payload.inputDigest) return { status: "stale" as const, reason: "input-changed" };
      return { status: "ready" as const, prepared: parseFeedbackContext(snapshot.stored, { configDigest: config.digest, limits: config.limits }) };
    });
  } catch (error) {
    if (error instanceof WritingCoordinationRefusal) return { status: "stale", reason: error.reason };
    if (error instanceof FeedbackContextError) return { status: "stale", reason: error.code };
    throw error;
  }
}

/** Cancel only this exact still-owned job, locking the submission before the job as reset does. */
export async function cancelStaleWritingFeedbackJob(host: Core.Strapi, authority: JobAuthority, payload: WritingFeedbackPayload): Promise<void> {
  await host.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
    await reserveWritingWriter(host, trx);
    if (host.db.dialect.client === "postgres") {
      const meta = host.db.metadata.get(SUBMISSION as UID.ContentType) as unknown as { tableName: string; attributes: { documentId: { columnName?: string } } };
      const column = meta.attributes.documentId.columnName;
      if (!column) throw new Error("LMS_WRITING_RELATION_METADATA_MISSING");
      await trx(meta.tableName).where(column, payload.submissionDocumentId).forUpdate().first("id");
    }
    // A lost authority here means another owner or a reset already settled it; nothing to do.
    await createJobTransitions(host).cancel(authority, trx);
  });
}

export type AttemptDependencies = {
  resolve?: typeof resolveWritingFeedbackSnapshot;
  generate?: (prepared: PreparedFeedbackContext, options: { config: WritingFeedbackConfig; signal: AbortSignal; deadline: number; transport?: WritingCompletionTransport }) => Promise<FeedbackBundle>;
  complete?: (host: Core.Strapi, input: Parameters<typeof completeWritingFeedback>[1]) => Promise<CompletionResult>;
  cancel?: typeof cancelStaleWritingFeedbackJob;
  transport?: WritingCompletionTransport;
  observe?: (observation: AttemptObservation) => void;
  now?: () => number;
};

export async function runWritingFeedbackAttempt(host: Core.Strapi, input: {
  authority: JobAuthority; payload: WritingFeedbackPayload; config: WritingFeedbackConfig; signal: AbortSignal; deadline: number;
}, dependencies: AttemptDependencies = {}): Promise<AttemptOutcome> {
  const now = dependencies.now ?? Date.now;
  const started = now();
  const observe = (outcome: AttemptObservation["outcome"], category?: string) =>
    dependencies.observe?.(Object.freeze({ outcome, ...(category ? { category } : {}), durationMs: Math.max(0, now() - started) }));
  const { authority, payload, config, signal, deadline } = input;
  const cancel = dependencies.cancel ?? cancelStaleWritingFeedbackJob;
  try {
    if (signal.aborted || now() >= deadline) { observe("lost-authority", "cancelled"); return "lost-authority"; }
    const snapshot = await (dependencies.resolve ?? resolveWritingFeedbackSnapshot)(host, { jobId: authority.id, payload, config });
    if (snapshot.status === "stale") {
      await cancel(host, authority, payload);
      observe("discarded", snapshot.reason);
      return "discarded";
    }
    const bundle = await (dependencies.generate ?? generateWritingFeedback)(snapshot.prepared,
      { config, signal, deadline, ...(dependencies.transport ? { transport: dependencies.transport } : {}) });
    // A cancelled or expired attempt never reaches completion, however late its generators settle.
    if (signal.aborted || now() >= deadline) { observe("lost-authority", "cancelled"); return "lost-authority"; }
    const result = await (dependencies.complete ?? completeWritingFeedback)(host, { authority, payload, bundle, config, signal, deadline });
    if (result.status === "completed") { observe("completed"); return "completed"; }
    if (NO_WRITE.has(result.reason)) { observe("lost-authority", result.reason); return "lost-authority"; }
    if (result.reason === "output-invalid") throw new WritingFeedbackProviderError("PROVIDER_OUTPUT_INVALID");
    await cancel(host, authority, payload);
    observe("discarded", result.reason);
    return "discarded";
  } catch (error) {
    observe("failed", error instanceof WritingFeedbackProviderError ? error.code : "WRITING_FEEDBACK_FAILED");
    // Only an allowlisted code leaves this boundary; the runner records its own generic retry code.
    throw new Error(error instanceof WritingFeedbackProviderError ? error.code : "WRITING_FEEDBACK_FAILED");
  }
}
