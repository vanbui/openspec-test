import { randomBytes, randomUUID } from "node:crypto";
import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { isApplicationEnabled, KNOWN_APPLICATIONS, type ApplicationSlug } from "../application-config";
import { assertJobRecord, JOB_INTEGER_MAX, JOB_UID, scopedJobDedupeKey, type JobRecord } from "./contracts";
import { jobDatabaseLayout } from "./database-invariants";
import { validateJobPayload } from "./payload";

type DatabaseHost = Pick<Core.Strapi, "db">;
function databaseFailure(error: unknown): Error {
  if (error instanceof Error && /^JOB_[A-Z_]+$/.test(error.message)) return error;
  // Driver exceptions can embed SQL bindings, including the private payload.
  return new Error("JOB_DATABASE_OPERATION_FAILED");
}
export type StoredJob = JobRecord & { id: number };
export type EnqueueJob = Pick<JobRecord, "application" | "type" | "dedupeKey" | "payload" | "payloadVersion">
  & Partial<Pick<JobRecord, "maxAttempts" | "nextAttemptAt" | "userDocumentId">>;
export type JobClaimResult = { status: "claimed"; job: StoredJob & { leaseOwner: string } }
  | { status: "exhausted"; id: number } | null;
/** The job types one worker claims: only the named ones, or every type except them. */
export type JobClaimScope = Readonly<{ only: readonly string[] } | { except: readonly string[] }>;
export type JobStoreSeams = {
  enabled?: (application: ApplicationSlug) => boolean;
  now?: (trx: Knex.Transaction, offsetMs: number) => Knex.Raw;
};

/** Match Strapi's timestamp-without-zone writes in the process's wall-time zone. */
export function jobDatabaseNow(host: DatabaseHost, trx: Knex.Transaction, offsetMs = 0): Knex.Raw {
  if (!Number.isSafeInteger(offsetMs) || offsetMs < 0 || offsetMs > 600_000) throw new Error("JOB_TIME_OFFSET_INVALID");
  if (host.db.dialect.client === "sqlite") {
    return trx.raw("cast(round((julianday('now') - 2440587.5) * 86400000) as integer) + ?", [offsetMs]);
  }
  if (host.db.dialect.client === "postgres") {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!zone || !/^[A-Za-z0-9_+\-/]{1,64}$/.test(zone)) throw new Error("JOB_PROCESS_TIME_ZONE_INVALID");
    return trx.raw("(clock_timestamp() + (? * interval '1 millisecond')) at time zone ?", [offsetMs, zone]);
  }
  throw new Error("JOB_DATABASE_DIALECT_UNSUPPORTED");
}

/** Candidate reads grant nothing. Claims commit before handler/user locking. */
export function createJobStore(host: DatabaseHost, seams: JobStoreSeams = {}) {
  const layout = jobDatabaseLayout(host);
  const c = layout.columns;
  const enabled = seams.enabled ?? isApplicationEnabled;
  const now = (trx: Knex.Transaction, offset = 0) => seams.now ? seams.now(trx, offset) : jobDatabaseNow(host, trx, offset);
  const selection = Object.fromEntries(Object.entries(c).map(([field, column]) => [field, column]));
  function decode(row: Record<string, unknown>): StoredJob {
    // Both engines return JSON text to raw queries: SQLite stores text, and Strapi disables pg's jsonb parser.
    if (typeof row.payload === "string") {
      try { row.payload = JSON.parse(row.payload); } catch { throw new Error("JOB_INVALID_RECORD"); }
    }
    const id = row.id;
    assertJobRecord(row);
    if (!Number.isSafeInteger(id) || Number(id) < 1) throw new Error("JOB_INVALID_RECORD");
    return row as StoredJob;
  }
  function physical(values: Record<string, unknown>) {
    return Object.fromEntries(Object.entries(values).map(([field, value]) => [c[field as keyof typeof c], value]));
  }
  async function transaction<T>(work: (trx: Knex.Transaction) => Promise<T>): Promise<T> {
    if (host.db.inTransaction()) throw new Error("JOB_STORE_SEPARATE_TRANSACTION_REQUIRED");
    for (let attempt = 0; ; attempt++) {
      try {
        return await host.db.connection.transaction(async (trx) => {
          if (host.db.dialect.client === "sqlite") {
            // Reserve SQLite writes before deciding reads, even on an empty queue.
            await trx(layout.table).whereRaw("1 = 0").update({ [c.id]: trx.ref(c.id) });
          }
          return work(trx);
        });
      } catch (error) {
        const code = (error as { code?: unknown } | null)?.code;
        if (host.db.dialect.client !== "sqlite" || attempt >= 4 || (code !== "SQLITE_BUSY" && code !== "SQLITE_LOCKED")) throw databaseFailure(error);
        await new Promise((resolve) => setTimeout(resolve, 10 * 2 ** attempt));
      }
    }
  }
  async function enqueue(input: EnqueueJob, coordinatedTransaction?: Knex.Transaction): Promise<StoredJob> {
    // Copy untrusted payload before any asynchronous work; never mutate an existing tuple on replay.
    const payload = validateJobPayload(input.payload, input.payloadVersion);
    const proposed = { application: input.application, type: input.type, dedupeKey: input.dedupeKey,
      payloadVersion: input.payloadVersion, userDocumentId: input.userDocumentId ?? null, payload, scopedDedupeKey: scopedJobDedupeKey(input.application, input.type, input.dedupeKey),
      status: "pending" as const, attempts: 0, generation: 1, maxAttempts: input.maxAttempts ?? 10,
      nextAttemptAt: input.nextAttemptAt ?? new Date(0) };
    assertJobRecord(proposed);
    const due = input.nextAttemptAt === undefined ? undefined : new Date(
      typeof proposed.nextAttemptAt === "string" && !/(?:Z|\+00:00)$/.test(proposed.nextAttemptAt)
        ? `${proposed.nextAttemptAt.replace(" ", "T")}Z` : proposed.nextAttemptAt);
    const persist = async (trx: Knex.Transaction): Promise<StoredJob> => {
      const data = physical({ ...proposed, payload: JSON.stringify(payload), nextAttemptAt: due === undefined ? now(trx) : due });
      // Strapi's internal document identity is also metadata-resolved; no public document API is exposed.
      const attribute = host.db.metadata.get(JOB_UID).attributes.documentId;
      if (!attribute || !("columnName" in attribute) || !attribute.columnName) throw new Error("JOB_DATABASE_COLUMN_METADATA_MISSING");
      data[attribute.columnName] = randomBytes(12).toString("hex");
      if (host.db.dialect.client === "sqlite" && due !== undefined) data[c.nextAttemptAt] = due.getTime();
      const inserted = await trx(layout.table).insert(data).onConflict(c.scopedDedupeKey).ignore().returning(c.id);
      const raw = await trx(layout.table).select(selection).where(c.scopedDedupeKey, proposed.scopedDedupeKey).first();
      if (!raw) throw new Error("JOB_ENQUEUE_FAILED");
      if (raw.application !== proposed.application || raw.type !== proposed.type || raw.dedupeKey !== proposed.dedupeKey) {
        throw new Error("JOB_DEDUPE_COLLISION");
      }
      const job = decode(raw);
      if (inserted.length && job.userDocumentId) {
        const users = await trx(layout.userTable).select(layout.userId).where(layout.userDocumentId, job.userDocumentId);
        if (users.length !== 1) throw new Error("JOB_DATABASE_USER_MISMATCH");
        await trx(layout.link.name).insert({ [layout.link.joinColumn.name]: job.id,
          [layout.link.inverseJoinColumn.name]: users[0][layout.userId] });
      }
      return job;
    };
    // Domain callers may supply their user-first transaction so an enqueue failure rolls back the domain write.
    // They own write reservation, lock ordering and retries for that entire outer transaction.
    return coordinatedTransaction ? persist(coordinatedTransaction).catch((error: unknown) => { throw databaseFailure(error); }) : transaction(persist);
  }
  /**
   * Starts a finished job again as new work on its own row: its generation moves on, its attempts start from zero and
   * the payload is the new intent. Returns null when the row is missing or not finished. The caller owns the
   * transaction and the ordering of everything else that work depends on.
   */
  async function restart(input: Pick<EnqueueJob, "application" | "type" | "dedupeKey" | "payload" | "payloadVersion">,
    trx: Knex.Transaction): Promise<StoredJob | null> {
    const payload = validateJobPayload(input.payload, input.payloadVersion);
    const key = scopedJobDedupeKey(input.application, input.type, input.dedupeKey);
    try {
      const count = await trx(layout.table).where(c.scopedDedupeKey, key).whereIn(c.status, ["completed", "cancelled", "dead-letter"])
        .where(c.generation, "<", JOB_INTEGER_MAX)
        .update(physical({ status: "pending", attempts: 0, generation: trx.raw("?? + 1", [c.generation]), payload: JSON.stringify(payload),
          payloadVersion: input.payloadVersion, nextAttemptAt: now(trx), leaseOwner: null, leaseExpiresAt: null, completedAt: null, lastErrorCode: null }));
      if (count !== 1) return null;
      return decode(await trx(layout.table).select(selection).where(c.scopedDedupeKey, key).first());
    } catch (error) { throw databaseFailure(error); }
  }
  async function claim(leaseMs = 60_000, scope?: JobClaimScope): Promise<JobClaimResult> {
    if (!Number.isSafeInteger(leaseMs) || leaseMs < 1000 || leaseMs > 600_000) throw new Error("JOB_LEASE_INVALID");
    return transaction(async (trx) => {
      const applications = () => KNOWN_APPLICATIONS.filter((application) => enabled(application));
      const eligible = (q: Knex.QueryBuilder) => q.where((pending) => pending.where(c.status, "pending")
        .where(c.nextAttemptAt, "<=", now(trx)))
        .orWhere((expired) => expired.where(c.status, "processing").where(c.leaseExpiresAt, "<=", now(trx)));
      const inScope = (q: Knex.QueryBuilder) => {
        if (scope && "only" in scope) q.whereIn(c.type, [...scope.only]);
        else if (scope?.except.length) q.whereNotIn(c.type, [...scope.except]);
      };
      const candidateQuery = trx(layout.table).select(selection).whereIn(c.application, applications()).where(inScope).where(eligible)
        .orderBy(c.nextAttemptAt).orderBy(c.id).first();
      // Finish any row-lock wait before the final process-local application check. The later
      // conditional UPDATE still grants authority; the row lock alone never does.
      if (host.db.dialect.client === "postgres") candidateQuery.forUpdate();
      const row = await candidateQuery;
      if (!row) return null;
      const candidate = decode(row);
      validateJobPayload(candidate.payload, candidate.payloadVersion);
      if (!enabled(candidate.application)) return null;
      const exhausted = candidate.attempts === candidate.maxAttempts;
      if (!exhausted && candidate.generation >= JOB_INTEGER_MAX) throw new Error("JOB_GENERATION_OVERFLOW");
      const owner = randomUUID();
      const update = trx(layout.table).where(c.id, candidate.id).where(c.generation, candidate.generation)
        .whereIn(c.application, applications()).where(eligible);
      let count: number;
      if (exhausted) {
        count = await update.whereRaw("?? >= ??", [c.attempts, c.maxAttempts]).update(physical({ status: "dead-letter",
          leaseOwner: null, leaseExpiresAt: null, completedAt: now(trx), lastErrorCode: "JOB_ATTEMPTS_EXHAUSTED" }));
        return count === 1 ? { status: "exhausted", id: candidate.id } : null;
      }
      count = await update.whereRaw("?? < ??", [c.attempts, c.maxAttempts]).where(c.generation, "<", JOB_INTEGER_MAX)
        .update(physical({ status: "processing", generation: trx.raw("?? + 1", [c.generation]),
          attempts: trx.raw("?? + 1", [c.attempts]), leaseOwner: owner, leaseExpiresAt: now(trx, leaseMs), completedAt: null }));
      if (count !== 1) return null;
      const owned = decode(await trx(layout.table).select(selection).where(c.id, candidate.id).first());
      if (owned.leaseOwner !== owner || owned.status !== "processing") throw new Error("JOB_CLAIM_LOST");
      return { status: "claimed", job: { ...owned, leaseOwner: owner } };
    });
  }
  return { enqueue, restart, claim };
}
