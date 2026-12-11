import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { requireAdminActor, type AdminActor } from "./admin-context";
import { appendAdminEvent, type AdminEventInput, LMS_EVENT_LOG_UID } from "./event-log";
import { LmsDomainError } from "../model/rules";

type Scalar = string | number | boolean | null;
/** References/recipes only. Services reconstruct their current safe DTO; no identity or work snapshots. */
export type ReplayOutcome = Partial<Record<"documentId" | "enrolmentId" | "successorId" | "previewId" | "assignmentId" | "classId" | "eventIds"
  | "createdIds" | "skipped" | "guardianId" | "status" | "lifecycleStatus" | "createdCount" | "rowCount" | "format" | "kind" | "updatedAt" | "expiresAt" | "deliveryOutcome", Scalar | string[]>>;
const OUTCOME_KEYS = new Set(["createdIds", "skipped", "guardianId", "documentId", "enrolmentId", "successorId", "previewId", "assignmentId", "classId", "eventIds", "status", "lifecycleStatus",
  "createdCount", "rowCount", "format", "kind", "updatedAt", "expiresAt", "deliveryOutcome"]);
const conflict = (message: string): never => { throw Object.assign(new LmsDomainError("REQUEST_REPLAY_CONFLICT", message), { status: 409, details: { code: "REQUEST_REPLAY_CONFLICT" }, expose: true }); };

export function safeReplayOutcome(value: ReplayOutcome): ReplayOutcome {
  if (!value || typeof value !== "object" || Array.isArray(value) || !Object.keys(value).length) throw new Error("LMS_REPLAY_OUTCOME_INVALID");
  for (const [key, entry] of Object.entries(value)) {
    if (!OUTCOME_KEYS.has(key)) throw new Error("LMS_REPLAY_OUTCOME_INVALID");
    if (key === "eventIds" || key === "createdIds") {
      if (!Array.isArray(entry) || entry.length > 1000 || entry.some(id => typeof id !== "string" || !/^[a-z0-9]{24}$/.test(id))) throw new Error("LMS_REPLAY_OUTCOME_INVALID");
    } else if (entry !== null && !(typeof entry === "string" && entry.length <= 120) && typeof entry !== "boolean"
      && !(typeof entry === "number" && Number.isFinite(entry))) throw new Error("LMS_REPLAY_OUTCOME_INVALID");
    if (key.endsWith("Id") && entry !== null && (typeof entry !== "string" || !/^[a-z0-9]{24}$/.test(entry))) throw new Error("LMS_REPLAY_OUTCOME_INVALID");
    if (["createdCount", "rowCount", "skipped"].includes(key) && (!Number.isInteger(entry) || (entry as number) < 0)) throw new Error("LMS_REPLAY_OUTCOME_INVALID");
  }
  return JSON.parse(JSON.stringify(value)) as ReplayOutcome;
}

/** Canonical JSON rejects unsupported values rather than silently dropping request fields. */
export function canonicalRequest(value: unknown): string {
  if (value === null || typeof value === "boolean" || typeof value === "string" || (typeof value === "number" && Number.isFinite(value))) return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalRequest).join(",")}]`;
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonicalRequest((value as Record<string, unknown>)[key])}`).join(",")}}`;
  }
  throw new Error("LMS_REPLAY_BODY_INVALID");
}
const hash = (text: string) => createHash("sha256").update(text).digest("hex");
type Metadata = { actor: string; operation: string; requestId: string; digest: string; outcome: ReplayOutcome; delivery: "none" | "unknown" };
type Pending = { host: Core.Strapi; trx: Knex.Transaction; key: string; event: AdminEventInput; metadata: Metadata; consumed: boolean; active: boolean };
const pending = new AsyncLocalStorage<Pending>();
const issuedMetadata = new WeakMap<Metadata, { host: Core.Strapi; key: string }>();

export function consumeReplayMetadata(host: Core.Strapi, key: string, metadata: Metadata): void {
  const issued = issuedMetadata.get(metadata);
  if (issued?.host !== host || issued.key !== key) throw new Error("LMS_REPLAY_APPEND_FORBIDDEN");
  issuedMetadata.delete(metadata);
}

/** Only the exact append selected by runAdminRequest can attach private replay metadata. */
export async function replayMetadataForAppend(host: Core.Strapi, event: AdminEventInput): Promise<Metadata | null> {
  const cap = pending.getStore();
  if (!cap) return null;
  if (!cap.active || cap.consumed || cap.host !== host || cap.event !== event || cap.key !== event.dedupeKey
    || !host.db.inTransaction() || (await host.db.transaction()).get() !== cap.trx) throw new Error("LMS_REPLAY_APPEND_FORBIDDEN");
  cap.consumed = true;
  const metadata = structuredClone(cap.metadata);
  issuedMetadata.set(metadata, { host, key: cap.key });
  return metadata;
}

/**
 * A second event of the same request (for example a transfer's received side), appended from afterAppend
 * in the request's transaction. It shares the correlation id and carries no replay metadata of its own.
 */
const linkedAppend = new AsyncLocalStorage<Pending>();
export async function appendLinkedAdminEvent(host: Core.Strapi, actor: AdminActor, event: Omit<AdminEventInput, "requestId" | "dedupeKey">, suffix: string) {
  const cap = linkedAppend.getStore();
  if (!cap || !cap.active || !cap.consumed || cap.host !== host || !/^[a-z0-9-]{1,64}$/.test(suffix) || !host.db.inTransaction()
    || (await host.db.transaction()).get() !== cap.trx) throw new Error("LMS_REPLAY_APPEND_FORBIDDEN");
  const linked: AdminEventInput = { ...event, requestId: cap.event.requestId, dedupeKey: `${cap.key}:${suffix}` };
  return linkedAppend.exit(() => appendAdminEvent(host, actor, linked));
}

export type AdminRequest ={ requestId: string; body: unknown; target: { type: string; documentId: string | null } };
export type AdminRequestHandlers = {
  /** Recheck locked stored eligibility/self targets, including recorded created ids, even on replay. */
  admit: (prior: ReplayOutcome | null) => Promise<void>;
  /** Called only after replay lookup. Services perform their expectedUpdatedAt check here. */
  checkVersion: () => Promise<void>;
  /** Reconstruct current safe downloads after the digest matches, inside the serialized transaction. */
  replay?: () => Promise<void>;
  mutate: () => Promise<{ outcome: ReplayOutcome; event: Omit<AdminEventInput, "requestId" | "dedupeKey"> }>;
  afterAppend?: (event: { documentId: string }, outcome: ReplayOutcome) => Promise<void>;
  /** Post-commit only. A crash/unknown result is never automatically resent on request retry. */
  deliver?: (outcome: ReplayOutcome) => Promise<"sent" | "failed" | "unknown" | "not-configured">;
};

type Mutation = { host: Core.Strapi; actor: AdminActor; target: AdminRequest["target"]; trx: Knex.Transaction; active: boolean };
const mutation = new AsyncLocalStorage<Mutation>();
/** Family services may defer their legacy append only to the enclosing audited request transaction. */
export async function requireAdminRequestMutation(host: Core.Strapi, actor: AdminActor, target?: AdminRequest["target"]): Promise<void> {
  const cap = mutation.getStore();
  if (!cap?.active || cap.host !== host || cap.actor !== actor
    || (target && (target.type !== cap.target.type || target.documentId !== cap.target.documentId)) || !host.db.inTransaction()
    || (await host.db.transaction()).get() !== cap.trx) throw new Error("LMS_ADMIN_REQUEST_MUTATION_REQUIRED");
  await requireAdminActor(host, actor);
}

/** Actor-row serialization works across processes/restarts; the existing dedupe unique key is the backstop. */
export async function runAdminRequest(host: Core.Strapi, actor: AdminActor, request: AdminRequest, handlers: AdminRequestHandlers) {
  if (host.db.inTransaction()) throw new Error("LMS_REPLAY_REQUIRES_OUTER_TRANSACTION");
  await requireAdminActor(host, actor);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(request.requestId)) throw new Error("LMS_REPLAY_REQUEST_ID_INVALID");
  const key = `admin:${hash(canonicalRequest([actor.documentId, actor.operation, request.requestId]))}`;
  const digest = hash(canonicalRequest({ target: request.target, body: request.body }));
  const execute = () => host.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
    const meta = host.db.metadata.get("api::idambox-user.idambox-user");
    const column = (meta.attributes.documentId as { columnName: string }).columnName;
    // First SQL statement reserves SQLite's writer and serializes this actor on PostgreSQL, without changing data.
    await host.db.getConnection(meta.tableName).transacting(trx).where(column, actor.documentId).update({ [column]: trx.ref(column) });
    await requireAdminActor(host, actor);
    const prior = await host.db.query(LMS_EVENT_LOG_UID).findOne({ where: { dedupeKey: key } });
    const saved = (prior?.payload as { _request?: Metadata } | undefined)?._request;
    await handlers.admit(saved ? safeReplayOutcome(saved.outcome) : null);
    if (prior) {
      if (!saved || saved.actor !== actor.documentId || saved.operation !== actor.operation || saved.requestId !== request.requestId || saved.digest !== digest) {
        return conflict("The request identity has already been used with different data.");
      }
      await handlers.replay?.();
      return { outcome: safeReplayOutcome(saved.outcome), replayed: true as const, event: null };
    }
    await handlers.checkVersion();
    const mutationCap: Mutation = { host, actor, target: { ...request.target }, trx, active: true };
    let changed: Awaited<ReturnType<AdminRequestHandlers["mutate"]>>;
    try { changed = await mutation.run(mutationCap, handlers.mutate); }
    finally { mutationCap.active = false; }
    const outcome = safeReplayOutcome(changed.outcome);
    const event: AdminEventInput = { ...changed.event, requestId: request.requestId, dedupeKey: key };
    if (event.targetType !== request.target.type || (request.target.documentId !== null && event.targetDocumentId !== request.target.documentId)) {
      throw new Error("LMS_REPLAY_TARGET_MISMATCH");
    }
    const cap: Pending = { host, trx, key, event, active: true, consumed: false,
      metadata: { actor: actor.documentId, operation: actor.operation, requestId: request.requestId, digest, outcome, delivery: handlers.deliver ? "unknown" : "none" } };
    try {
      const appended = await pending.run(cap, () => appendAdminEvent(host, actor, event));
      // Only appendLinkedAdminEvent reads this scope; an ordinary append here still carries no replay metadata.
      await linkedAppend.run(cap, async () => handlers.afterAppend?.(appended, outcome));
    }
    finally { cap.active = false; }
    if (!cap.consumed) throw new Error("LMS_REPLAY_APPEND_NOT_GUARDED");
    return { outcome, replayed: false as const, event };
  });
  let result: Awaited<ReturnType<typeof execute>>;
  try { result = await execute(); }
  catch (error) {
    // Recovery is outside the failed transaction. Re-enter admission/locking in a fresh transaction.
    const driver = error as { code?: string; details?: { code?: string }; message?: string };
    if (!(driver.code === "23505" || driver.code === "LMS_DUPLICATE_KEY" || driver.details?.code === "LMS_DUPLICATE_KEY" || /UNIQUE constraint failed/.test(driver.message ?? ""))
      || !await host.db.query(LMS_EVENT_LOG_UID).findOne({ where: { dedupeKey: key } })) throw error;
    result = await execute();
  }
  if (!result.replayed && handlers.deliver && result.event) {
    let delivery: "sent" | "failed" | "unknown" | "not-configured" = "unknown";
    try { delivery = await handlers.deliver(structuredClone(result.outcome)); }
    catch { /* The committed unknown outcome prevents an automatic second send. */ }
    try {
      await host.db.transaction(() => appendAdminEvent(host, actor, { ...result.event!, dedupeKey: `${key}:delivery`,
        eventType: result.event!.eventType === "PLACEMENT_LINK_REQUESTED" ? delivery === "sent" ? "PLACEMENT_LINK_SENT" : "PLACEMENT_LINK_FAILED" : result.event!.eventType,
        payload: { deliveryOutcome: delivery } }));
    } catch { host.log.warn("LMS delivery outcome could not be recorded; the original action remains committed."); }
  }
  return { outcome: structuredClone(result.outcome), replayed: result.replayed };
}
