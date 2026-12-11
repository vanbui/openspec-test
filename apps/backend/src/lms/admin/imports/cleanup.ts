import type { Core } from "@strapi/strapi";
import { isApplicationEnabled } from "../../../platform/application-config";
import { LMS_IMPORT_PREVIEW_UID } from "../../model/people";

export const IMPORT_RETENTION_MS = 24 * 60 * 60 * 1000;
const BATCH = 500;
type PreviewAge = { status: unknown; createdAt: unknown; committedAt: unknown };
const instant = (value: unknown) => value instanceof Date ? value.getTime()
  : typeof value === "string" || typeof value === "number" ? new Date(value).getTime() : NaN;

/** Strictly older than 24 hours. Commit time starts the committed content's retention window. */
export function previewCleanupAction(row: PreviewAge, now: Date): "delete" | "purge" | null {
  const cutoff = now.getTime() - IMPORT_RETENTION_MS;
  if (row.status === "COMMITTED") return instant(row.committedAt) < cutoff ? "purge" : null;
  return ["READY", "INVALID", "EXPIRED"].includes(String(row.status)) && instant(row.createdAt) < cutoff ? "delete" : null;
}

/** Fixed maintenance statements only; no model-write capability or request-path bypass is issued. */
export async function cleanupImportPreviews(host: Core.Strapi, now = new Date()): Promise<{ removed: number; purged: number }> {
  const result = { removed: 0, purged: 0 };
  if (!isApplicationEnabled("lms")) return result;
  if (host.db.inTransaction() || host.requestContext?.get()) throw new Error("LMS_IMPORT_CLEANUP_BACKGROUND_REQUIRED");
  if (!Number.isFinite(now.getTime())) throw new Error("LMS_IMPORT_CLEANUP_TIME_INVALID");
  const meta = host.db.metadata.get(LMS_IMPORT_PREVIEW_UID);
  const column = (name: string) => {
    const value = (meta.attributes[name] as { columnName?: string } | undefined)?.columnName;
    if (!value) throw new Error("LMS_IMPORT_CLEANUP_METADATA_MISSING");
    return value;
  };
  const id = column("id"), status = column("status"), created = column("createdAt"), committed = column("committedAt");
  const rows = column("normalizedRows"), diagnostics = column("diagnostics");
  const actor = meta.attributes.actor as unknown as { joinTable?: { name: string; joinColumn: { name: string } }; columnName?: string };
  if (!actor.joinTable && !actor.columnName) throw new Error("LMS_IMPORT_CLEANUP_METADATA_MISSING");
  const cutoff = new Date(now.getTime() - IMPORT_RETENTION_MS);
  let cursor = 0;
  for (;;) {
    if (!isApplicationEnabled("lms")) break;
    const candidates = await host.db.connection(meta.tableName).where(id, ">", cursor)
      .where(builder => builder.where(created, "<", cutoff).orWhere(committed, "<", cutoff))
      .orderBy(id).limit(BATCH).select(id) as Record<string, number>[];
    if (!candidates.length) break;
    for (const candidate of candidates) {
      cursor = candidate[id];
      if (!isApplicationEnabled("lms")) return result;
      await host.db.transaction(async ({ trx }) => {
        // First statement reserves SQLite's writer; PostgreSQL locks this same preview row as commit.
        await trx(meta.tableName).where(id, cursor).update({ [id]: trx.ref(id) });
        const row = await trx(meta.tableName).where(id, cursor).first();
        if (!row || !isApplicationEnabled("lms")) return;
        const action = previewCleanupAction({ status: row[status], createdAt: row[created], committedAt: row[committed] }, now);
        if (action === "delete") {
          if (actor.joinTable) await trx(actor.joinTable.name).where(actor.joinTable.joinColumn.name, cursor).delete();
          result.removed += await trx(meta.tableName).where(id, cursor).delete();
        } else if (action === "purge") {
          // Required private JSON fields become empty arrays. Summary, digest, ids, dates and audit stay intact.
          const empty = (value: unknown) => value === "[]" || Array.isArray(value) && value.length === 0;
          if (!empty(row[rows]) || !empty(row[diagnostics])) {
            await trx(meta.tableName).where(id, cursor).update({ [rows]: "[]", [diagnostics]: "[]" });
            result.purged++;
          }
        }
      });
    }
    if (candidates.length < BATCH) break;
  }
  return result;
}

type Worker = { timer: NodeJS.Timeout; running?: Promise<void>; stopping: boolean; stopped?: Promise<void> };
const workers = new WeakMap<Core.Strapi, Worker>();
/** One nonoverlapping boot sweep and daily sweep per instance; disabled LMS starts nothing. */
export function startImportPreviewCleanup(host: Core.Strapi): void {
  if (!isApplicationEnabled("lms") || workers.has(host)) return;
  const worker: Worker = { timer: undefined as unknown as NodeJS.Timeout, stopping: false };
  const run = () => {
    if (worker.stopping || worker.running || !isApplicationEnabled("lms")) return;
    worker.running = cleanupImportPreviews(host).then(() => {}, () => {
      // Driver messages can contain source data; log only a fixed operational message.
      host.log.warn("lms.import_cleanup: sweep failed; retry on the next scheduled run.");
    }).finally(() => { worker.running = undefined; });
  };
  worker.timer = setInterval(run, IMPORT_RETENTION_MS);
  worker.timer.unref();
  workers.set(host, worker);
  run();
}

/** Stop scheduling first and drain the current sweep before the database is destroyed. */
export async function stopImportPreviewCleanup(host: Core.Strapi): Promise<void> {
  const worker = workers.get(host);
  if (!worker) return;
  if (!worker.stopped) {
    worker.stopping = true;
    clearInterval(worker.timer);
    worker.stopped = (async () => { await worker.running; workers.delete(host); })();
  }
  await worker.stopped;
}
