import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { jobDatabaseNow } from "../../platform/jobs/store";
import { jobDatabaseLayout } from "../../platform/jobs/database-invariants";
import { createJobTransitions, type JobAuthority, type JobTransitionSeams } from "../../platform/jobs/transitions";
import { runAdvisoryWrite } from "./feedback-authority";
import type { WritingFeedbackConfig } from "./feedback-config";
import { FeedbackContextError, parseFeedbackContext } from "./feedback-context";
import { WritingCoordinationRefusal, canonicalJson, lockWritingFeedbackContext, writingFeedbackInputDigest, type CoordinationRefusal } from "./feedback-coordination";
import { parseFeedbackBundle } from "./feedback-schemas";

import { WRITING_FEEDBACK_JOB, writingFeedbackDedupeKey, writingFeedbackPayloadSchema, type WritingFeedbackPayload } from "./feedback-payload";

export { WRITING_FEEDBACK_JOB, writingFeedbackDedupeKey, writingFeedbackPayloadSchema, type WritingFeedbackPayload } from "./feedback-payload";

export type CompletionRefusal = CoordinationRefusal | FeedbackContextError["code"]
  | "cancelled" | "config-changed" | "input-changed" | "not-eligible" | "superseded" | "lost-authority" | "output-invalid";
export type CompletionResult = { status: "completed" } | { status: "refused"; reason: CompletionRefusal };

class Refused extends Error {
  constructor(readonly reason: CompletionRefusal) { super(`Writing feedback completion refused: ${reason}`); }
}
const refuse = (reason: CompletionRefusal): never => { throw new Refused(reason); };
const SUBMISSION = "api::lms-writing-submission.lms-writing-submission";
type Row = { id: number; documentId: string; [key: string]: unknown };

/** Lock the exact job last and check its fence, identity and payload against fresh database time. */
async function lockOwnedJob(host: Core.Strapi, trx: Knex.Transaction, authority: JobAuthority, payload: WritingFeedbackPayload) {
  const layout = jobDatabaseLayout(host);
  const { table, columns: c, link, userTable, userDocumentId } = layout;
  const query = trx(table).where(c.id, authority.id).first({
    status: c.status, generation: c.generation, leaseOwner: c.leaseOwner, application: c.application, type: c.type,
    payload: c.payload, payloadVersion: c.payloadVersion, dedupeKey: c.dedupeKey, userDocumentId: c.userDocumentId,
    live: trx.raw(`case when ?? > ? then 1 else 0 end`, [c.leaseExpiresAt, jobDatabaseNow(host, trx)]),
  });
  if (host.db.dialect.client === "postgres") query.forUpdate();
  const job = await query as Record<string, unknown> | undefined;
  if (!job || job.status !== "processing" || Number(job.generation) !== authority.generation || job.leaseOwner !== authority.leaseOwner
    || Number(job.live) !== 1) return refuse("lost-authority");
  let stored: unknown = job.payload;
  if (typeof stored === "string") { try { stored = JSON.parse(stored); } catch { return refuse("lost-authority"); } }
  if (job.application !== WRITING_FEEDBACK_JOB.application || job.type !== WRITING_FEEDBACK_JOB.type
    || Number(job.payloadVersion) !== WRITING_FEEDBACK_JOB.payloadVersion || job.dedupeKey !== writingFeedbackDedupeKey(payload)
    || job.userDocumentId !== payload.actorDocumentId || !writingFeedbackPayloadSchema.safeParse(stored).success
    || canonicalJson(stored) !== canonicalJson(payload)) return refuse("lost-authority");
  // The job's own user relation must name the original requesting actor.
  const owner = await trx(link.name).join(userTable, `${userTable}.${layout.userId}`, `${link.name}.${link.inverseJoinColumn.name}`)
    .where(`${link.name}.${link.joinColumn.name}`, authority.id).select(`${userTable}.${userDocumentId} as documentId`);
  if (owner.length !== 1 || owner[0].documentId !== payload.actorDocumentId) return refuse("lost-authority");
}

/**
 * Atomically store one validated advisory bundle and settle the exact job, or change nothing. Runs after generation,
 * in its own short transaction; it never calls a provider. Re-resolves the full context under the coordinated locks,
 * so reset, publication, supersession, lease loss, revocation or any input/config change refuses.
 */
export async function completeWritingFeedback(host: Core.Strapi, input: {
  authority: JobAuthority; payload: unknown; bundle: unknown; config: WritingFeedbackConfig; signal: AbortSignal; deadline: number;
  transitions?: JobTransitionSeams;
  /** Test barrier: runs inside the transaction after every deciding read and check, before the advisory write. */
  beforeWrite?: () => Promise<void>;
}): Promise<CompletionResult> {
  const parsedPayload = writingFeedbackPayloadSchema.safeParse(input.payload);
  if (!parsedPayload.success) return { status: "refused", reason: "lost-authority" };
  const payload = parsedPayload.data;
  const authority = { id: input.authority.id, generation: input.authority.generation, leaseOwner: input.authority.leaseOwner };
  const live = () => { if (input.signal.aborted || Date.now() >= input.deadline) refuse("cancelled"); };
  if (payload.configDigest !== input.config.digest) return { status: "refused", reason: "config-changed" };

  for (let attempt = 0; ; attempt++) {
    try {
      live();
      await host.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
        const snapshot = await lockWritingFeedbackContext(host, trx, { submissionDocumentId: payload.submissionDocumentId, actorDocumentId: payload.actorDocumentId });
        live();
        const submission = snapshot.submission;
        if (submission.submissionStatus !== "SUBMITTED" || submission.published === true || submission.releasedAt != null
          || (submission.publishedBy as Row | null)) refuse("not-eligible");
        // Only the current linked intent can complete; a reset or successor link supersedes this job.
        if ((submission.aiDraftJob as Row | null)?.id !== authority.id) refuse("superseded");
        const prepared = parseFeedbackContext(snapshot.stored, { configDigest: input.config.digest, limits: input.config.limits });
        if (writingFeedbackInputDigest(snapshot.stored, input.config.digest) !== payload.inputDigest) refuse("input-changed");
        await lockOwnedJob(host, trx, authority, payload);
        let bundle;
        try { bundle = parseFeedbackBundle(prepared.input.criteria, input.bundle, input.config.limits); } catch { return refuse("output-invalid"); }
        await input.beforeWrite?.();
        live();
        await runAdvisoryWrite({
          purpose: "advisory-complete", host, trx, jobId: authority.id, intent: payload.intent,
          target: { id: submission.id, documentId: submission.documentId, updatedAt: submission.updatedAt },
        }, {
          aiDraftFeedback: bundle.feedback.feedback, aiDraftCorrection: bundle.correction.correction,
          aiDraftRubric: JSON.stringify(bundle.rubric.rubric),
        }, data => host.db.query(SUBMISSION).update({ where: { id: submission.id }, data }));
        // Settle in the same transaction: anything but completed rolls every advisory delta back.
        const settled = await createJobTransitions(host, input.transitions).complete(authority, trx);
        if (settled.status !== "completed") refuse("lost-authority");
        live();
      });
      return { status: "completed" };
    } catch (error) {
      if (error instanceof Refused) return { status: "refused", reason: error.reason };
      if (error instanceof WritingCoordinationRefusal) return { status: "refused", reason: error.reason };
      if (error instanceof FeedbackContextError) return { status: "refused", reason: error.code };
      const code = (error as { code?: unknown } | null)?.code;
      // Rerun the whole transaction on a busy SQLite writer; never a single deciding statement.
      if (host.db.dialect.client === "sqlite" && attempt < 4 && (code === "SQLITE_BUSY" || code === "SQLITE_LOCKED")) {
        await new Promise(resolve => setTimeout(resolve, 10 * 2 ** attempt));
        continue;
      }
      throw error;
    }
  }
}
