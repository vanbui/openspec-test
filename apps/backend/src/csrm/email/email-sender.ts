import { createMailer, stubEmailTransport, type Mailer } from "../../platform/mailer/service";
import { isMailbox } from "../../platform/mailer/contracts";
import { utcToday } from "../insights/utc-date";
import { reminderEmailLeaseMinutes, reminderEmailMaxAttempts } from "../reminders/reminder-policy";
import { PERIODIC_REMINDER_KINDS, type PeriodicReminderKind } from "../reminders/reminder-rules";
import { createCaptureTransport } from "./capture-transport";
import { CSRM_MAIL_CONTEXT, csrmMailerOptions, type CsrmEmailConfig } from "./email-config";
import { buildReminderEmail, reminderLink } from "./email-content";

/*
 * Reminder email (Phase 20 D-27, D-28 as amended 2026-11-23; ruling 4 (A); 19.1 D-13).
 *
 * The one sender per Strapi, created by startCsrmReminders on a CSRM-enabled boot and nowhere else. Every message goes
 * through the shared platform mailer with CSRM_MAIL_CONTEXT, as plain text with an empty HTML part; there is no second
 * mail path. In capture mode the mailer is given the capture mailbox (a transport named `stub`); in send mode the
 * mailer's own Resend transport sends; in mode none no mailer is built and each delivery records skipped,
 * not-configured, while the in-app reminder stands.
 *
 * A delivery is sent after its subject's transaction commits (the run's onCommit), never inside it. Each send is
 * claimed by a compare-and-set on the delivery row: pending, fewer attempts than the policy's bound, and no attempt
 * inside the lease, so two processes, or a flush racing a retry, send once. At send time the sender re-checks that the
 * recipient can still read the reminder (the notification read's own rule, for that one notification, with the
 * recipient's grants read fresh rather than from the request path's grant cache) and that the
 * reminder still applies (the run's rules over the current facts), and records skipped with not-readable, superseded
 * or no-address otherwise. A failure records the mailer's closed error name and leaves the row pending, for a later
 * run to retry, until its last attempt, which records it failed (record 2, "Delivery and Idempotency"; 20-review
 * BT-14). No address, subject or message is ever logged.
 *
 * The notification, authorization and run modules are loaded at the first send, never when this module loads, so the
 * order CSRM's modules load in at start is unchanged (20-14's lazy run import).
 */

export const EMAIL_ERROR_CODE_PATTERN = /^[A-Z0-9_]{1,64}$/;
const DELIVERY_UID = "api::csrm-reminder-delivery.csrm-reminder-delivery";
const DELIVERY_TABLE = "csrm_reminder_deliveries";
const PENDING_BATCH = 200;

type RecordValue = Record<string, unknown>;
type Builder = {
  where: (...args: unknown[]) => Builder;
  whereIn: (column: string, values: readonly unknown[]) => Builder;
  whereNull: (column: string) => Builder;
  orWhere: (...args: unknown[]) => Builder;
  select: (...columns: string[]) => Builder;
  orderBy: (column: string, direction: "asc" | "desc") => Builder;
  limit: (value: number) => Builder;
  update: (row: RecordValue) => Promise<unknown>;
  then: Promise<RecordValue[]>["then"];
};
type SenderStrapi = {
  db: {
    connection: ((table: string) => Builder) & { raw: (sql: string) => unknown };
    query: (uid: string) => { update: (query: RecordValue) => Promise<unknown> };
  };
  documents: (uid: string) => { findOne: (query: RecordValue) => Promise<RecordValue | null> };
  log?: { warn?: (message: string) => void; error?: (message: string) => void };
};

export type EmailSender = Readonly<{
  config: CsrmEmailConfig;
  /** Sends the given deliveries (documentIds); resolves when each is settled. */
  flush: (deliveryDocumentIds: readonly string[], now?: Date) => Promise<void>;
  /** Sends every delivery still pending within its bounds: the retries. */
  flushPending: (now: Date) => Promise<void>;
  /** Resolves when no send is in flight. */
  drain: () => Promise<void>;
}>;

const senders = new WeakMap<object, EmailSender>();

/** The sender startCsrmReminders created for this Strapi, or undefined (CSRM off, or not started). */
export function emailSender(strapi: unknown): EmailSender | undefined {
  return typeof strapi === "object" && strapi !== null ? senders.get(strapi) : undefined;
}

/** Removes this Strapi's sender and returns it, so claims stay pending until another is created (a test seam). */
export function detachEmailSender(strapi: unknown): EmailSender | undefined {
  const current = emailSender(strapi);
  if (current && typeof strapi === "object" && strapi !== null) senders.delete(strapi);
  return current;
}

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function text(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}
function affected(value: unknown): number {
  const count = Array.isArray(value) ? value.length : typeof value === "string" ? Number(value) : value;
  return typeof count === "number" && Number.isFinite(count) ? count : 0;
}

/** The mailer for a mode: capture through the capture mailbox, send through the mailer's own transport, none at all. */
function mailerFor(config: CsrmEmailConfig): Mailer | null {
  if (config.mode === "capture" && config.captureDir !== null) {
    return createMailer({ environment: process.env, ...csrmMailerOptions(config, createCaptureTransport(config.captureDir)) });
  }
  if (config.mode === "send") return createMailer({ environment: process.env, ...csrmMailerOptions(config, stubEmailTransport) });
  return null;
}

type Settlement =
  | { emailStatus: "sent"; emailSentAt: Date }
  | { emailStatus: "skipped"; emailSkipReason: "not-configured" | "no-address" | "not-readable" | "superseded" }
  | { emailStatus: "failed"; emailErrorCode: string }
  /* A failure before the last attempt: pending, for a later run's retry (BT-14). */
  | { emailStatus: "pending"; emailErrorCode: string };

type SendContext = Readonly<{
  /** Whether the reminder the delivery holds still applies to its subject now (the run's rules). */
  stillApplies: (strapi: unknown, delivery: Readonly<{ kind: string; reminderKey: string; riskDocumentId: string | null; assessmentDocumentId: string | null }>, now: Date) => Promise<boolean>;
}>;

/*
 * The reader a send admits its recipient through (20-review): this Strapi's documents and Query Engine with a grant
 * cache of its own, because grantCacheFor keeps the cache on the reader. Each check reads the recipient's grants fresh,
 * and background sends never fill, or evict from, the request path's cache (ADR 0007).
 */
function freshGrantReader(host: SenderStrapi): Readonly<{ documents: SenderStrapi["documents"]; db: Readonly<{ query: SenderStrapi["db"]["query"] }> }> {
  return { documents: (uid) => host.documents(uid), db: { query: (uid) => host.db.query(uid) } };
}

/** What the run needs to decide: loaded at the first send, so this module adds nothing to the start-up order. */
async function sendContext(): Promise<SendContext> {
  const run = await import("../reminders/reminder-run");
  return { stillApplies: run.reminderStillApplies };
}

export function createEmailSender(strapi: unknown, options: Readonly<{ config: CsrmEmailConfig; mailer?: Mailer; context?: SendContext }>): EmailSender {
  const host = strapi as SenderStrapi;
  const { config } = options;
  const mailer = options.mailer ?? mailerFor(config);
  const inFlight = new Set<Promise<void>>();
  let context: Promise<SendContext> | null = options.context ? Promise.resolve(options.context) : null;

  /** The compare-and-set claim: true when this process may attempt the send now. */
  async function claim(documentId: string, now: Date): Promise<boolean> {
    const leaseStart = new Date(now.getTime() - reminderEmailLeaseMinutes() * 60_000);
    const changed = await host.db.connection(DELIVERY_TABLE)
      .where("document_id", documentId)
      .where("email_status", "pending")
      .where("email_attempts", "<", reminderEmailMaxAttempts())
      .where((query: Builder) => query.whereNull("email_last_attempt_at").orWhere("email_last_attempt_at", "<", leaseStart))
      .update({ email_attempts: host.db.connection.raw("email_attempts + 1"), email_last_attempt_at: now, updated_at: now });
    return affected(changed) === 1;
  }

  /*
   * Through the Query Engine, not the Document Service (20-review): a Document Service write emits its entry event after
   * the commit as a deep-populate read that Strapi never awaits, so it would outlive drain(), and destroy() destroys the
   * database straight after drain(). The type has no route, so nothing listens for that event.
   */
  async function record(documentId: string, settled: Settlement): Promise<void> {
    await host.db.query(DELIVERY_UID).update({ where: { documentId }, data: { ...settled } });
  }

  /** Decides and, when everything still holds, sends one claimed delivery. */
  async function attempt(documentId: string, now: Date): Promise<Settlement> {
    if (config.mode === "none" || mailer === null || config.webOrigin === null || config.from === null) {
      return { emailStatus: "skipped", emailSkipReason: "not-configured" };
    }
    const delivery = await host.documents(DELIVERY_UID).findOne({
      documentId,
      fields: ["documentId", "kind", "reminderKey"],
      populate: {
        recipient: { fields: ["documentId", "email"] },
        notification: { fields: ["documentId", "kind", "recipientPart", "facts", "notifiedAt"], populate: { assessmentRequest: { fields: ["documentId", "requestNumber", "title", "requestStatus"] } } },
        risk: { fields: ["documentId", "riskNumber"] },
        assessment: { fields: ["documentId", "assessmentNumber"] },
      },
    });
    const kind = text(delivery?.kind);
    const recipient = isRecord(delivery?.recipient) ? delivery.recipient : null;
    const notification = isRecord(delivery?.notification) ? delivery.notification : null;
    const risk = isRecord(delivery?.risk) ? delivery.risk : null;
    const assessment = isRecord(delivery?.assessment) ? delivery.assessment : null;
    if (!delivery || kind === null || !(PERIODIC_REMINDER_KINDS as readonly string[]).includes(kind) || !recipient || !notification) {
      return { emailStatus: "skipped", emailSkipReason: "not-readable" };
    }
    const address = text(recipient.email);
    if (address === null || !isMailbox(address)) return { emailStatus: "skipped", emailSkipReason: "no-address" };

    const [{ isNotificationReadable }, { isHumanSecurityAnalyst, notificationAnalystKindsFor }, projection, facts, { CSRM_ASSESSMENT_OPERATIONS }] = await Promise.all([
      import("../../api/csrm-notification/services/notification-repository"),
      import("../../policies/csrm-authorization"),
      import("../../api/csrm-notification/services/notification-projection"),
      import("../../api/csrm-notification/notification-facts"),
      import("../../api/csrm-assessment/operations"),
    ]);
    const recipientDocumentId = String(recipient.documentId);
    const analystKinds = await notificationAnalystKindsFor(freshGrantReader(host) as never, recipientDocumentId);
    // BT-12: the one notification, by the list's own rule, never every notification the recipient can read.
    if (!(await isNotificationReadable(host.db.connection as never, { recipientDocumentId, analystKinds, asOf: now }, String(notification.documentId)))) {
      return { emailStatus: "skipped", emailSkipReason: "not-readable" };
    }

    context ??= sendContext();
    const stillApplies = await (await context).stillApplies(strapi, {
      kind, reminderKey: String(delivery.reminderKey), riskDocumentId: text(risk?.documentId), assessmentDocumentId: text(assessment?.documentId),
    }, now);
    if (!stillApplies) return { emailStatus: "skipped", emailSkipReason: "superseded" };

    const request = isRecord(notification.assessmentRequest) ? notification.assessmentRequest : null;
    const parsed = facts.parseNotificationFacts(kind as never, notification.facts) as RecordValue | null;
    const row = {
      documentId: String(notification.documentId), kind, recipientPart: String(notification.recipientPart), facts: notification.facts,
      notifiedAt: new Date(String(notification.notifiedAt)), readAt: null,
      request: { documentId: String(request?.documentId ?? ""), requestNumber: String(request?.requestNumber ?? ""), title: "", requestStatus: String(request?.requestStatus ?? "") },
      questionnaire: null,
      assessment: assessment ? { documentId: String(assessment.documentId), assessmentNumber: String(assessment.assessmentNumber ?? "") } : null,
      risk: risk ? { documentId: String(risk.documentId), riskNumber: String(risk.riskNumber ?? "") } : null,
    };
    // As the notification list links it: a human Security Analyst takes part on the analyst page before release.
    const recipientIsHumanAnalyst = await isHumanSecurityAnalyst(freshGrantReader(host) as never, { documentId: recipientDocumentId }, CSRM_ASSESSMENT_OPERATIONS.findOne);
    const destination = projection.notificationDestination(row, parsed as never, { recipientIsHumanAnalyst });
    const recordNumber = text(risk?.riskNumber) ?? text(assessment?.assessmentNumber);
    if (destination === null || recordNumber === null) return { emailStatus: "skipped", emailSkipReason: "not-readable" };
    const [path, anchor] = destination.split("#");
    const link = `${reminderLink(config.webOrigin, decodeURIComponent(path))}${anchor === undefined ? "" : `#${anchor}`}`;
    const date = text(parsed?.dueDate) ?? text(parsed?.reviewDate) ?? utcToday(now);
    const part = String(notification.recipientPart);
    const email = buildReminderEmail({
      kind: kind as PeriodicReminderKind,
      recordNumber,
      date,
      ...(typeof parsed?.daysWaiting === "number" ? { days: parsed.daysWaiting } : {}),
      ...(parsed?.stage === "lead" || parsed?.stage === "due" || parsed?.stage === "overdue" ? { stage: parsed.stage } : {}),
      ...(part === "risk-owner" || part === "security-analyst" ? { relation: part } : {}),
      link,
    });
    const result = await mailer.send({ to: address, from: config.from, subject: email.subject, text: email.text, html: "" }, CSRM_MAIL_CONTEXT);
    if (result.ok) return { emailStatus: "sent", emailSentAt: now };
    if (result.errorName === "MAIL_NOT_CONFIGURED") return { emailStatus: "skipped", emailSkipReason: "not-configured" };
    const code = typeof result.errorName === "string" && EMAIL_ERROR_CODE_PATTERN.test(result.errorName) ? result.errorName : "SEND_FAILED";
    return { emailStatus: "failed", emailErrorCode: code };
  }

  /** A failure stays pending for a later retry until the claim just taken was the last attempt (BT-14). */
  async function failure(documentId: string, emailErrorCode: string): Promise<Settlement> {
    const [row] = await host.db.connection(DELIVERY_TABLE).select("email_attempts").where("document_id", documentId).limit(1);
    const attempts = Number(row?.email_attempts);
    return Number.isFinite(attempts) && attempts < reminderEmailMaxAttempts() ? { emailStatus: "pending", emailErrorCode } : { emailStatus: "failed", emailErrorCode };
  }

  async function sendOne(documentId: string, now: Date): Promise<void> {
    if (!(await claim(documentId, now))) return;
    let settled: Settlement;
    try {
      settled = await attempt(documentId, now);
    } catch {
      settled = { emailStatus: "failed", emailErrorCode: "SEND_FAILED" };
    }
    if (settled.emailStatus === "failed") settled = await failure(documentId, settled.emailErrorCode);
    await record(documentId, settled);
  }

  function track(work: Promise<void>): Promise<void> {
    const settled = work.catch(() => {
      host.log?.error?.(JSON.stringify({ event: "csrm.reminders.email.failed" }));
    });
    inFlight.add(settled);
    void settled.finally(() => inFlight.delete(settled));
    return settled;
  }

  const sender: EmailSender = Object.freeze({
    config,
    flush(deliveryDocumentIds: readonly string[], now: Date = new Date()) {
      return track((async () => {
        for (const id of deliveryDocumentIds) await sendOne(id, now);
      })());
    },
    flushPending(now: Date) {
      return track((async () => {
        const leaseStart = new Date(now.getTime() - reminderEmailLeaseMinutes() * 60_000);
        const rows = await host.db.connection(DELIVERY_TABLE)
          .select("document_id")
          .where("email_status", "pending")
          .where("email_attempts", "<", reminderEmailMaxAttempts())
          .where((query: Builder) => query.whereNull("email_last_attempt_at").orWhere("email_last_attempt_at", "<", leaseStart))
          .orderBy("id", "asc")
          .limit(PENDING_BATCH) as unknown as RecordValue[];
        for (const row of rows) await sendOne(String(row.document_id), now);
      })());
    },
    async drain() {
      while (inFlight.size > 0) await Promise.all([...inFlight]);
    },
  });
  if (typeof strapi === "object" && strapi !== null) senders.set(strapi, sender);
  return sender;
}
