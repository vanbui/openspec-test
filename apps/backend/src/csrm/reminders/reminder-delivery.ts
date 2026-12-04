import { randomUUID } from "node:crypto";

/*
 * Phase 20 (D-26, D-27; research §R3): the reminder's one claim. A delivery row is inserted with
 * `INSERT … ON CONFLICT (reminder_key) DO NOTHING RETURNING id` inside the subject's transaction, so a repeated run and
 * two concurrent runs write each reminder once: the second insert claims nothing and sends nothing. The notification is
 * linked to its claim after it is written; a claim whose recipient could not be told is marked skipped.
 */
export const DELIVERY_UID = "api::csrm-reminder-delivery.csrm-reminder-delivery";
const DELIVERY_TABLE = "csrm_reminder_deliveries";

type RecordValue = Record<string, unknown>;
type InsertBuilder = {
  insert: (row: RecordValue) => InsertBuilder;
  onConflict: (column: string) => { ignore: () => InsertBuilder };
  returning: (column: string) => InsertBuilder;
  transacting: (trx: unknown) => Promise<unknown>;
};
type Connection = (table: string) => InsertBuilder;
type DeliveryStrapi = {
  db: { connection: Connection };
  documents: (uid: string) => { update: (params: RecordValue) => Promise<unknown> };
};

export type ReminderClaim = Readonly<{ reminderKey: string; kind: string; periodKey: string; email: boolean }>;

function rowIdOf(value: unknown): number | null {
  const row = Array.isArray(value) ? value[0] : null;
  const id = typeof row === "object" && row !== null ? (row as RecordValue).id : row;
  const number = typeof id === "string" ? Number(id) : id;
  return typeof number === "number" && Number.isSafeInteger(number) && number > 0 ? number : null;
}

/** Claims `claim.reminderKey` in `trx`: the new row's documentId, or null when a run has claimed it already. */
export async function claimReminderDelivery(strapi: unknown, trx: unknown, claim: ReminderClaim): Promise<string | null> {
  const now = new Date();
  const documentId = randomUUID().replace(/-/g, "").slice(0, 24);
  const inserted = await (strapi as DeliveryStrapi).db.connection(DELIVERY_TABLE)
    .insert({
      document_id: documentId,
      reminder_key: claim.reminderKey,
      kind: claim.kind,
      period_key: claim.periodKey,
      email_status: claim.email ? "pending" : "skipped",
      email_attempts: 0,
      created_at: now,
      updated_at: now,
      published_at: now,
    })
    .onConflict("reminder_key").ignore()
    .returning("id")
    .transacting(trx);
  return rowIdOf(inserted) === null ? null : documentId;
}

/** Links the claim to the notification it produced and the records it is about. */
export async function linkDeliveryNotification(strapi: unknown, deliveryDocumentId: string, input: Readonly<{
  notificationDocumentId: string; recipientDocumentId: string; riskDocumentId?: string; assessmentDocumentId?: string;
}>): Promise<void> {
  await (strapi as DeliveryStrapi).documents(DELIVERY_UID).update({
    documentId: deliveryDocumentId,
    data: {
      notification: input.notificationDocumentId,
      recipient: input.recipientDocumentId,
      ...(input.riskDocumentId === undefined ? {} : { risk: input.riskDocumentId }),
      ...(input.assessmentDocumentId === undefined ? {} : { assessment: input.assessmentDocumentId }),
    },
  });
}

/** Marks a claim whose recipient could not be told (no longer eligible or readable): never sent, never retried. */
export async function skipDelivery(strapi: unknown, deliveryDocumentId: string, reason: string): Promise<void> {
  await (strapi as DeliveryStrapi).documents(DELIVERY_UID).update({ documentId: deliveryDocumentId, data: { emailStatus: "skipped", emailSkipReason: reason } });
}
