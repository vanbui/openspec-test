import type { Core, UID } from "@strapi/strapi";
import { isApplicationEnabled } from "../../platform/application-config";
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

const PROFILE = "api::lms-learner-profile.lms-learner-profile" as UID.ContentType;
const ENROLMENT = "api::lms-enrolment.lms-enrolment" as UID.ContentType;
type Row = { id: number; documentId: string; [key: string]: unknown };

/**
 * Item 11: a content-manager read of a learner profile or of an approved enrolment is recorded in the learner's history
 * (actor role CentreStaff, the admin user id in the payload). Only admin content-manager requests are recorded, never
 * the service's own reads.
 */
export function registerLearnerRecordReadHook(host: Core.Strapi): void {
  if (!isApplicationEnabled("lms")) return;
  host.documents.use(async (context, next) => {
    const result = await next();
    if (context.action !== "findOne" || (context.uid !== PROFILE && context.uid !== ENROLMENT)) return result;
    const request = (host as unknown as { requestContext?: { get: () => { request?: { url?: string }; state?: { user?: { id?: number } } } | undefined } }).requestContext?.get();
    const adminId = request?.state?.user?.id;
    if (!request?.request?.url?.startsWith("/content-manager/") || !Number.isSafeInteger(adminId)) return result;
    const documentId = (result as { documentId?: unknown } | null)?.documentId;
    if (typeof documentId !== "string") return result;
    const row = await host.db.query(context.uid as UID.ContentType).findOne({ where: { documentId }, populate: context.uid === PROFILE ? { idamboxUser: true } : { provisionedUser: true } }) as Row | null;
    const student = ((context.uid === PROFILE ? row?.idamboxUser : row?.provisionedUser) as Row | null | undefined)?.documentId;
    if (student) await appendLearnerRecordOpened(host, { actorDocumentId: null, actorRole: "CentreStaff", studentDocumentId: student,
      resource: context.uid === PROFILE ? "learner-profile" : "enrolment", operation: "content-manager.findOne", adminUserId: adminId });
    return result;
  });
}
