import type { Core } from "@strapi/strapi";
import { appendLmsEvent } from "../audit/event-log";

/*
 * docs/contract-gaps/lms-phase-20-families-consent.md item 11: who opened a learner's records. One event per actor,
 * learner and resource per centre-time hour (the dedupe key), so a refresh loop does not flood the log. A failed append
 * never fails the read it records; it is logged instead.
 */
export const LEARNER_RECORD_OPENED = "LEARNER_RECORD_OPENED";
const hourFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });

/** The centre-time hour of an instant, as `YYYY-MM-DDTHH`. */
export function centreHour(at: Date): string {
  const parts = Object.fromEntries(hourFormat.formatToParts(at).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}`;
}

export type RecordOpened = {
  actorDocumentId: string | null; actorRole: string; studentDocumentId: string; resource: string; operation: string;
  /** Strapi admin user id, for centre staff who are not IdamBox Users. */
  adminUserId?: number;
};

export async function appendLearnerRecordOpened(host: Core.Strapi, opened: RecordOpened, at = new Date()): Promise<void> {
  const actor = opened.actorDocumentId ?? `admin-${opened.adminUserId ?? "unknown"}`;
  try {
    await appendLmsEvent(host, {
      eventType: LEARNER_RECORD_OPENED, occurredAt: at, userDocumentId: opened.studentDocumentId,
      actorDocumentId: opened.actorDocumentId, actorRole: opened.actorRole, sourceType: "learner", sourceDocumentId: opened.studentDocumentId,
      dedupeKey: `opened:${actor}:${opened.studentDocumentId}:${opened.resource}:${centreHour(at)}`,
      payload: { studentDocumentId: opened.studentDocumentId, resource: opened.resource, operation: opened.operation,
        ...(opened.adminUserId !== undefined ? { adminUserId: opened.adminUserId } : {}) },
    });
  } catch (error) {
    host.log?.warn?.(`LMS access event not recorded: ${error instanceof Error ? error.message : String(error)}`);
  }
}
