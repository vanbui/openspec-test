import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import type { KeycloakSyncErrorCode } from "../../keycloak/admin-client";
import { assertJobRecord, JOB_INTEGER_MAX, JOB_UID, scopedJobDedupeKey } from "../../platform/jobs/contracts";
import { jobDatabaseLayout } from "../../platform/jobs/database-invariants";
import { createJobStore, jobDatabaseNow } from "../../platform/jobs/store";
import { createJobTransitions } from "../../platform/jobs/transitions";
import { readJobRunnerConfig } from "../../platform/jobs/config";
import { checkCoordination, type IdentityCoordination } from "../identity/user-lock";

export type DeactivationPayload = {
  operation: "disableAndEndSessions"; externalSubject: string | null; userDocumentId: string; generation: number;
};
export function parseDeactivationPayload(input: unknown): DeactivationPayload {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("JOB_PAYLOAD_SCHEMA_INVALID");
  const value = input as Record<string, unknown>;
  if (Object.keys(value).length !== 4 || value.operation !== "disableAndEndSessions"
    || !(value.externalSubject === null || typeof value.externalSubject === "string" && value.externalSubject.length > 0)
    || typeof value.userDocumentId !== "string" || !value.userDocumentId.length || value.userDocumentId.length > 24
    || !Number.isSafeInteger(value.generation) || Number(value.generation) < 0 || Number(value.generation) > JOB_INTEGER_MAX) {
    throw new Error("JOB_PAYLOAD_SCHEMA_INVALID");
  }
  return value as DeactivationPayload;
}

/** Fresh database time after user/job lock waits, shared with the generic store. */
export async function databaseTime(strapi: Core.Strapi, trx: Knex.Transaction): Promise<string> {
  const row = await trx.select({ now: jobDatabaseNow(strapi, trx) }).first();
  const raw: unknown = row.now;
  const value = raw instanceof Date ? raw : typeof raw === "number" ? new Date(raw)
    : new Date(typeof raw === "string" && !/(?:Z|[+-]\d\d:\d\d)$/.test(raw) ? `${raw.replace(" ", "T")}Z` : String(raw));
  if (!Number.isFinite(value.getTime())) throw new Error("IAM_OUTBOX_DATABASE_TIME_INVALID");
  return value.toISOString();
}

/** Caller holds the user lock first; all persistence belongs to that same transaction. */
async function readLockedWork(strapi: Core.Strapi, trx: Knex.Transaction, userDocumentId: string) {
  if (!strapi.db.inTransaction()) throw new Error("IAM_OUTBOX_TRANSACTION_REQUIRED");
  const { table, columns: c } = jobDatabaseLayout(strapi);
  const lock = trx(table).select(c.id).where(c.application, "iam").where(c.type, "keycloak-sync").where(c.dedupeKey, userDocumentId);
  if (strapi.db.dialect.client === "postgres") lock.forUpdate();
  await lock;
  const row = await strapi.documents(JOB_UID).findFirst({
    filters: { application: "iam", type: "keycloak-sync", dedupeKey: userDocumentId }, populate: { idamboxUser: true },
  });
  if (row && (row.userDocumentId !== userDocumentId || row.idamboxUser?.documentId !== userDocumentId
    || parseDeactivationPayload(row.payload).userDocumentId !== userDocumentId)) throw new Error("IAM_DATABASE_JOB_USER_MISMATCH");
  return row;
}

/** One current identity intent per user. Inactive replay retains attempts, backoff and leases. */
export async function enqueueDeactivation(strapi: Core.Strapi, trx: Knex.Transaction,
  user: { documentId: string; externalSubject?: string | null; grantsGeneration?: number }, newDeactivation: boolean): Promise<void> {
  const current = await strapi.documents("api::idambox-user.idambox-user").findOne({ documentId: user.documentId });
  if (!current || current.accountStatus !== "inactive") throw new Error("IAM_JOB_USER_NOT_INACTIVE");
  const payload = parseDeactivationPayload({ operation: "disableAndEndSessions", externalSubject: current.externalSubject ?? null,
    userDocumentId: current.documentId, generation: current.grantsGeneration });
  const row = await readLockedWork(strapi, trx, user.documentId);
  if (row && !newDeactivation) {
    const before = parseDeactivationPayload(row.payload);
    if (before.generation === payload.generation && before.externalSubject === payload.externalSubject) return;
  }
  if (row && (typeof row.generation !== "number" || !Number.isSafeInteger(row.generation) || row.generation < 1 || row.generation >= JOB_INTEGER_MAX)) {
    throw new Error("IAM_OUTBOX_GENERATION_OVERFLOW");
  }
  // Generated optional inputs omit null even though runtime cleanup accepts it.
  const cleanup: Record<string, unknown> = { leaseOwner: null, leaseExpiresAt: null, completedAt: null, lastErrorCode: null };
  const data = {
    ...cleanup,
    application: "iam" as const, type: "keycloak-sync", dedupeKey: user.documentId,
    scopedDedupeKey: scopedJobDedupeKey("iam", "keycloak-sync", user.documentId),
    payload, payloadVersion: 1, userDocumentId: user.documentId, idamboxUser: user.documentId,
    generation: row ? row.generation! + 1 : 1, status: "pending" as const, attempts: 0,
    maxAttempts: row?.maxAttempts ?? readJobRunnerConfig().maxAttempts,
    nextAttemptAt: await databaseTime(strapi, trx),
  };
  assertJobRecord(data);
  // The user-first lock serializes this singleton. Document Service keeps relation writes
  // inside the same transaction and preserves the queue middleware's failure boundary.
  if (row) await strapi.documents(JOB_UID).update({ documentId: row.documentId, data });
  else await strapi.documents(JOB_UID).create({ data });
}

export type DeactivationClaim = { id: number; generation: number; leaseOwner: string; userDocumentId: string; attempts: number };
/** Compatibility seam for existing identity proofs; ownership is granted only by the generic store. */
export async function claimDueDeactivation(strapi: Core.Strapi, leaseMs = 60_000, bounds?: IdentityCoordination): Promise<DeactivationClaim | null> {
  checkCoordination(bounds?.signal);
  if (strapi.db.inTransaction()) throw new Error("IAM_OUTBOX_CLAIM_MUST_COMMIT_SEPARATELY");
  let result;
  try { result = await createJobStore(strapi).claim(leaseMs); }
  catch (error) {
    if (error instanceof Error && error.message === "JOB_GENERATION_OVERFLOW") throw new Error("IAM_OUTBOX_GENERATION_OVERFLOW");
    throw error;
  }
  checkCoordination(bounds?.signal);
  if (!result || result.status !== "claimed") return null;
  const job = result.job;
  if (job.application !== "iam" || job.type !== "keycloak-sync" || !job.userDocumentId) throw new Error("IAM_JOB_TYPE_MISMATCH");
  return { id: job.id, generation: job.generation, leaseOwner: job.leaseOwner, userDocumentId: job.userDocumentId, attempts: job.attempts };
}
export async function renewClaim(strapi: Core.Strapi, trx: Knex.Transaction, claim: DeactivationClaim, leaseMs: number): Promise<boolean> {
  return (await createJobTransitions(strapi).renew(claim, leaseMs, trx)).status === "renewed";
}
export async function completeClaim(strapi: Core.Strapi, trx: Knex.Transaction, claim: DeactivationClaim): Promise<boolean> {
  return (await createJobTransitions(strapi).complete(claim, trx)).status === "completed";
}
export async function cancelClaim(strapi: Core.Strapi, trx: Knex.Transaction, claim: DeactivationClaim): Promise<boolean> {
  return (await createJobTransitions(strapi).cancel(claim, trx)).status === "cancelled";
}
export { retryDelayMs } from "../../platform/jobs/transitions";
export async function retryClaim(strapi: Core.Strapi, trx: Knex.Transaction, claim: DeactivationClaim,
  errorCode: KeycloakSyncErrorCode, random: () => number = Math.random): Promise<boolean> {
  const result = await createJobTransitions(strapi, { random }).retry(claim, errorCode, trx);
  return result.status === "pending" || result.status === "dead-letter";
}

/** Domain cancellation overrides live claims under the user-first lock, retaining attempt history. */
export async function cancelPendingDeactivation(strapi: Core.Strapi, trx: Knex.Transaction, userDocumentId: string): Promise<void> {
  const row = await readLockedWork(strapi, trx, userDocumentId);
  if (!row || (row.status !== "pending" && row.status !== "processing")) return;
  const { table, columns: c } = jobDatabaseLayout(strapi);
  const count = await trx(table).where(c.id, row.id).where(c.generation, row.generation).whereIn(c.status, ["pending", "processing"])
    .update({ [c.status]: "cancelled", [c.leaseOwner]: null, [c.leaseExpiresAt]: null, [c.completedAt]: jobDatabaseNow(strapi, trx) });
  if (count !== 1) throw new Error("IAM_OUTBOX_CANCELLATION_FENCE_LOST");
}
