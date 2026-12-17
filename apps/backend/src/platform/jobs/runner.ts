import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { isApplicationEnabled } from "../application-config";
import type { JobRunnerConfig } from "./config";
import { jobDatabaseLayout } from "./database-invariants";
import { createJobStore, jobDatabaseNow, type EnqueueJob, type JobStoreSeams, type StoredJob } from "./store";
import { createJobTransitions, type JobAuthority, type JobTransitionResult } from "./transitions";
import { productionJobRegistry, type JobRegistry } from "./registry";

type DatabaseHost = Pick<Core.Strapi, "db">;
export type JobRunnerSeams = JobStoreSeams & {
  /** The lane this runner claims for; without one it takes every type no lane owns. */
  lane?: string;
  random?: () => number;
  /** Deterministic interleavings after the claim has committed; no database lock is carried into a handler. */
  afterClaim?: (job: Readonly<StoredJob>) => Promise<void>;
};
export type JobRunResult = JobTransitionResult | { status: "idle" | "deferred" | "exhausted" };
const payloadCodes = new Set(["JOB_PAYLOAD_INVALID", "JOB_PAYLOAD_VERSION_UNSUPPORTED", "JOB_PAYLOAD_SCHEMA_INVALID"]);
function payloadCode(error: unknown): string {
  return error instanceof Error && payloadCodes.has(error.message) ? error.message : "JOB_PAYLOAD_SCHEMA_INVALID";
}

/** Restore a dispatch reservation only while the exact claimed generation still has live authority. */
async function releaseReservation(host: DatabaseHost, authority: JobAuthority, pollMs: number, seams: JobStoreSeams): Promise<JobRunResult> {
  if (host.db.inTransaction()) throw new Error("JOB_RUNNER_SEPARATE_TRANSACTION_REQUIRED");
  const { id, generation, leaseOwner } = authority;
  const { table, columns: c } = jobDatabaseLayout(host);
  for (let attempt = 0; ; attempt++) {
    try {
      return await host.db.connection.transaction(async (trx) => {
        if (host.db.dialect.client === "sqlite") {
          await trx(table).whereRaw("1 = 0").update({ [c.id]: trx.ref(c.id) });
        }
        const lock = trx(table).select(c.id).where(c.id, id).first();
        if (host.db.dialect.client === "postgres") lock.forUpdate();
        await lock;
        // Time is evaluated after any lock wait, and again within the conditional mutation.
        const now = seams.now ? seams.now(trx, 0) : jobDatabaseNow(host, trx);
        // Defer the ineligible head job so eligible work behind it cannot starve.
        const nextAttemptAt = seams.now ? seams.now(trx, pollMs) : jobDatabaseNow(host, trx, pollMs);
        const count = await trx(table).where(c.id, id).where(c.generation, generation)
          .where(c.status, "processing").where(c.leaseOwner, leaseOwner).where(c.leaseExpiresAt, ">", now)
          .where(c.attempts, ">", 0).update({ [c.status]: "pending", [c.attempts]: trx.raw("?? - 1", [c.attempts]),
            [c.nextAttemptAt]: nextAttemptAt, [c.leaseOwner]: null, [c.leaseExpiresAt]: null, [c.completedAt]: null });
        return { status: count === 1 ? "deferred" : "lost-authority" };
      });
    } catch (error) {
      const code = (error as { code?: unknown } | null)?.code;
      if (host.db.dialect.client !== "sqlite" || attempt >= 4 || (code !== "SQLITE_BUSY" && code !== "SQLITE_LOCKED")) {
        throw new Error("JOB_DATABASE_OPERATION_FAILED");
      }
      await new Promise((resolve) => setTimeout(resolve, 10 * 2 ** attempt));
    }
  }
}

/** One poll, with no boot wiring or scheduling. Lifecycle owns non-overlap and shutdown. */
export function createJobRunner(host: DatabaseHost, config: JobRunnerConfig, registry: JobRegistry = productionJobRegistry,
  seams: JobRunnerSeams = {}) {
  const store = createJobStore(host, seams);
  const transitions = createJobTransitions(host, seams);
  const enabled = seams.enabled ?? isApplicationEnabled;
  async function runOne(signal?: AbortSignal): Promise<JobRunResult> {
    if (signal?.aborted) return { status: "idle" };
    try {
      const claim = await store.claim(config.leaseMs, registry.claims(seams.lane));
      if (!claim) return { status: "idle" };
      if (claim.status === "exhausted") return { status: "exhausted" };
      const job = claim.job;
      const authority = { id: job.id, generation: job.generation, leaseOwner: job.leaseOwner };
      await seams.afterClaim?.(Object.freeze({ ...job }));
      const handler = registry.resolve(job.application, job.type);
      const eligible = () => {
        try { return enabled(job.application) === true && (!handler || handler.eligible() === true); }
        catch { return false; }
      };
      // Claim checks application flags, but type-specific eligibility is known only after resolution.
      if (!eligible()) return await releaseReservation(host, authority, config.pollMs, seams);
      if (signal?.aborted) return { status: "lost-authority" }; // Retain the recoverable lease on shutdown.
      if (!handler) return await transitions.retry(authority, "JOB_HANDLER_UNKNOWN");
      let dispatch: ReturnType<typeof handler.prepare>;
      try { dispatch = handler.prepare(job.payload, job.payloadVersion); }
      catch (error) { return await transitions.retry(authority, payloadCode(error)); }
      // Refresh authority after validation/coordination and before starting the bounded remote attempt.
      if ((await transitions.renew(authority, config.leaseMs)).status === "lost-authority") return { status: "lost-authority" };
      if (!eligible()) return await releaseReservation(host, authority, config.pollMs, seams);
      if (signal?.aborted) return { status: "lost-authority" };
      const attemptMs = Math.min(config.attemptMs, handler.attemptMs);
      const controller = new AbortController();
      const abort = () => controller.abort();
      signal?.addEventListener("abort", abort, { once: true });
      const timer = setTimeout(abort, attemptMs);
      const deadline = Date.now() + attemptMs;
      let handlerFailed = false;
      try {
        await dispatch({ job: Object.freeze({ ...job }), signal: controller.signal, deadline, ...(signal ? { shutdown: signal } : {}) });
      } catch {
        handlerFailed = true;
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
      }
      if (signal?.aborted) return { status: "lost-authority" };
      if (controller.signal.aborted || Date.now() >= deadline) return await transitions.retry(authority, "JOB_ATTEMPT_TIMEOUT");
      if (handlerFailed) return await transitions.retry(authority, "JOB_HANDLER_FAILED");
      return await transitions.complete(authority);
    } catch (error) {
      // Neither SQL bindings nor provider/schema exceptions cross the runner boundary.
      throw new Error(error instanceof Error && payloadCodes.has(error.message) ? error.message : "JOB_RUNNER_FAILED");
    }
  }
  return {
    runOne,
    enqueue: async (input: Omit<EnqueueJob, "maxAttempts">, trx?: Knex.Transaction): Promise<StoredJob> => {
      const handler = registry.resolve(input.application, input.type);
      if (!handler) throw new Error("JOB_HANDLER_UNKNOWN");
      handler.prepare(input.payload, input.payloadVersion);
      return store.enqueue({ ...input, maxAttempts: config.maxAttempts }, trx);
    },
  };
}
