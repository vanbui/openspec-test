import type { Core, UID } from "@strapi/strapi";
import { isApplicationEnabled } from "../../platform/application-config";
import { LEARNER_RECORD_OPENED } from "./access-events";

/*
 * docs/contract-gaps/lms-phase-20-families-consent.md item 11 and docs/privacy/lms-retention.md: record-opened events
 * are kept 24 calendar months and then deleted; every other LMS event is kept. This is the only deletion from the
 * otherwise append-only event log, so it is a fixed statement on the table that can match nothing but that one event
 * type older than the cut-off, run in batches. Subjectless centre events have no deletion schedule (§9 of the
 * approved Phase 21 operations record). It runs once at boot and then daily, only while LMS is enabled; it
 * needs no shared scheduler configuration.
 */
export const RETENTION_MONTHS = 24;
const EVENT = "api::lms-event-log.lms-event-log" as UID.ContentType;
const BATCH = 500;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The instant 24 calendar months before `now` (the same day of month, clamped to the month's last day). */
export function retentionCutoff(now: Date, months = RETENTION_MONTHS): Date {
  const target = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months, 1, now.getUTCHours(), now.getUTCMinutes(), now.getUTCSeconds(), now.getUTCMilliseconds()));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(now.getUTCDate(), last));
  return target;
}

/** Deletes expired record-opened events; returns how many went. */
export async function purgeExpiredAccessEvents(host: Core.Strapi, now = new Date()): Promise<number> {
  const meta = host.db.metadata.get(EVENT) as unknown as { tableName: string; attributes: Record<string, { columnName?: string }> };
  const id = meta.attributes.id?.columnName ?? "id", type = meta.attributes.eventType?.columnName, occurred = meta.attributes.occurredAt?.columnName;
  if (!type || !occurred) throw new Error("LMS_EVENT_LOG_METADATA_MISSING");
  const cutoff = retentionCutoff(now);
  const connection = host.db.connection;
  let removed = 0;
  for (;;) {
    const ids = (await connection(meta.tableName).where(type, LEARNER_RECORD_OPENED).where(occurred, "<", cutoff).orderBy(id).limit(BATCH).select(id) as Record<string, number>[]).map(row => row[id]);
    if (!ids.length) break;
    removed += await connection(meta.tableName).whereIn(id, ids).where(type, LEARNER_RECORD_OPENED).where(occurred, "<", cutoff).delete();
    if (ids.length < BATCH) break;
  }
  host.log.info(`lms.retention: removed ${removed} record-opened events older than ${cutoff.toISOString()}`);
  return removed;
}

const timers = new WeakMap<Core.Strapi, NodeJS.Timeout>();
export function startLmsRetention(host: Core.Strapi): void {
  if (!isApplicationEnabled("lms") || timers.has(host)) return;
  const run = () => { purgeExpiredAccessEvents(host).catch(error => host.log.warn(`lms.retention failed: ${error instanceof Error ? error.message : String(error)}`)); };
  run();
  const timer = setInterval(run, DAY_MS);
  timer.unref();
  timers.set(host, timer);
}
export function stopLmsRetention(host: Core.Strapi): void {
  const timer = timers.get(host);
  if (timer) clearInterval(timer);
  timers.delete(host);
}
