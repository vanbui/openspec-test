import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { assertJobRecord, JOB_INTEGER_MAX } from "./contracts";
import { jobDatabaseLayout } from "./database-invariants";
import { JOB_PAYLOAD_VERSION, validateJobPayload } from "./payload";
import { jobDatabaseNow, type StoredJob } from "./store";

export type JobAuthority = Pick<StoredJob, "id" | "generation"> & { leaseOwner: string };
export type JobTransitionResult = { status: "lost-authority" | "renewed" | "completed" | "cancelled" | "pending" | "dead-letter" };
/** What an owner records with its transition: the payload it leaves, and why it gave the job up. */
export type JobOutcome = Readonly<{ payload?: unknown; errorCode?: string }>;
export type JobTransitionSeams = {
  now?: (trx: Knex.Transaction, offsetMs: number) => Knex.Raw;
  random?: () => number;
};

export function retryDelayMs(attempts: number, random: () => number = Math.random): number {
  if (!Number.isSafeInteger(attempts) || attempts < 1 || attempts > 100) throw new Error("JOB_ATTEMPTS_INVALID");
  const sample = random();
  if (!Number.isFinite(sample) || sample < 0 || sample > 1) throw new Error("JOB_RANDOM_INVALID");
  return Math.floor(sample * Math.min(3_600_000, 1000 * 2 ** Math.min(attempts - 1, 12)));
}

function assertErrorCode(value: unknown): void {
  if (typeof value !== "string" || value.length > 120 || !/^[A-Z][A-Z0-9_]*$/.test(value)) throw new Error("JOB_ERROR_CODE_INVALID");
}

/** Each owner mutation locks before checking fresh database time; reads alone confer no authority. */
export function createJobTransitions(host: Pick<Core.Strapi, "db">, seams: JobTransitionSeams = {}) {
  const layout = jobDatabaseLayout(host);
  const c = layout.columns;
  const selection = Object.fromEntries(Object.entries(c).map(([field, column]) => [field, column]));
  const now = (trx: Knex.Transaction, offset = 0) => seams.now ? seams.now(trx, offset) : jobDatabaseNow(host, trx, offset);
  const physical = (values: Record<string, unknown>) => Object.fromEntries(
    Object.entries(values).map(([field, value]) => [c[field as keyof typeof c], value]));
  function validateAuthority(authority: JobAuthority) {
    if (typeof authority !== "object" || authority === null || !Number.isSafeInteger(authority.id) || authority.id < 1 || authority.id > JOB_INTEGER_MAX
      || !Number.isSafeInteger(authority.generation) || authority.generation < 1 || authority.generation > JOB_INTEGER_MAX
      || typeof authority.leaseOwner !== "string" || authority.leaseOwner.length !== 36
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(authority.leaseOwner)) {
      throw new Error("JOB_AUTHORITY_INVALID");
    }
  }
  function failure(error: unknown): Error {
    if (error instanceof Error && /^JOB_[A-Z_]+$/.test(error.message)) return error;
    return new Error("JOB_DATABASE_OPERATION_FAILED");
  }
  async function transaction<T>(work: (trx: Knex.Transaction) => Promise<T>, coordinated?: Knex.Transaction): Promise<T> {
    // A handler holding the user lock supplies that transaction, preserving user-before-job order.
    // Its caller owns reservation and retries of the entire outer transaction.
    if (coordinated) return work(coordinated).catch((error: unknown) => { throw failure(error); });
    if (host.db.inTransaction()) throw new Error("JOB_TRANSITION_SEPARATE_TRANSACTION_REQUIRED");
    for (let attempt = 0; ; attempt++) {
      try {
        return await host.db.connection.transaction(async (trx) => {
          if (host.db.dialect.client === "sqlite") {
            await trx(layout.table).whereRaw("1 = 0").update({ [c.id]: trx.ref(c.id) });
          }
          return work(trx);
        });
      } catch (error) {
        const code = (error as { code?: unknown } | null)?.code;
        if (host.db.dialect.client !== "sqlite" || attempt >= 4 || (code !== "SQLITE_BUSY" && code !== "SQLITE_LOCKED")) throw failure(error);
        await new Promise((resolve) => setTimeout(resolve, 10 * 2 ** attempt));
      }
    }
  }
  function fenced(trx: Knex.Transaction, authority: JobAuthority) {
    return trx(layout.table).where(c.id, authority.id).where(c.generation, authority.generation)
      .where(c.status, "processing").where(c.leaseOwner, authority.leaseOwner).where(c.leaseExpiresAt, ">", now(trx));
  }
  function retryAt(trx: Knex.Transaction, delay: number) {
    // The shared clock bounds lease offsets to ten minutes; retry offsets may reach one hour.
    const clock = now(trx);
    return host.db.dialect.client === "sqlite" ? trx.raw("(?) + ?", [clock, delay])
      : trx.raw("cast(? as timestamp) + (? * interval '1 millisecond')", [clock, delay]);
  }
  async function mutate(authority: JobAuthority, operation: "renew" | "complete" | "cancel" | "retry",
    leaseMs?: number, outcome: JobOutcome = {}, coordinated?: Knex.Transaction): Promise<JobTransitionResult> {
    validateAuthority(authority);
    // Copied before any wait, as the enqueue copies it.
    const payload = outcome.payload === undefined ? undefined : JSON.stringify(validateJobPayload(outcome.payload, JOB_PAYLOAD_VERSION));
    // Snapshot caller authority before awaiting a connection or lock.
    const owned = { id: authority.id, generation: authority.generation, leaseOwner: authority.leaseOwner };
    return transaction(async (trx) => {
      const lock = trx(layout.table).select(selection).where(c.id, owned.id).first();
      if (host.db.dialect.client === "postgres") lock.forUpdate();
      const row: Record<string, unknown> | undefined = await lock;
      if (!row) return { status: "lost-authority" };
      // Strapi disables pg's JSONB parser; both engines return JSON text to raw queries.
      if (typeof row.payload === "string") {
        try { row.payload = JSON.parse(row.payload); } catch { throw new Error("JOB_INVALID_RECORD"); }
      }
      assertJobRecord(row);
      const job = row;
      if (job.generation !== owned.generation || job.status !== "processing" || job.leaseOwner !== owned.leaseOwner) {
        return { status: "lost-authority" };
      }
      let status: JobTransitionResult["status"];
      let values: Record<string, unknown>;
      if (operation === "renew") {
        status = "renewed";
        values = { leaseExpiresAt: now(trx, leaseMs) };
      } else {
        status = operation === "complete" ? "completed" : operation === "cancel" ? "cancelled"
          : job.attempts >= job.maxAttempts ? "dead-letter" : "pending";
        values = { status, leaseOwner: null, leaseExpiresAt: null,
          completedAt: status === "pending" ? null : now(trx),
          lastErrorCode: outcome.errorCode ?? null };
        if (status === "pending") values.nextAttemptAt = retryAt(trx, retryDelayMs(job.attempts, seams.random));
      }
      if (payload !== undefined) values.payload = payload;
      // The lock wait has finished. Every operation uses this same fresh-time authority fence.
      const count = await fenced(trx, owned).update(physical(values));
      return { status: count === 1 ? status : "lost-authority" };
    }, coordinated);
  }
  return {
    renew: (authority: JobAuthority, leaseMs = 60_000, trx?: Knex.Transaction, payload?: unknown) => {
      if (!Number.isSafeInteger(leaseMs) || leaseMs < 1000 || leaseMs > 600_000) throw new Error("JOB_LEASE_INVALID");
      return mutate(authority, "renew", leaseMs, { payload }, trx);
    },
    complete: (authority: JobAuthority, trx?: Knex.Transaction, payload?: unknown) => mutate(authority, "complete", undefined, { payload }, trx),
    /** Ends the job without another attempt. A handler whose failure waits for a person gives the error code. */
    cancel: (authority: JobAuthority, trx?: Knex.Transaction, outcome?: JobOutcome) => {
      if (outcome?.errorCode !== undefined) assertErrorCode(outcome.errorCode);
      return mutate(authority, "cancel", undefined, outcome, trx);
    },
    retry: (authority: JobAuthority, errorCode: string, trx?: Knex.Transaction) => {
      assertErrorCode(errorCode);
      return mutate(authority, "retry", undefined, { errorCode }, trx);
    },
  };
}
