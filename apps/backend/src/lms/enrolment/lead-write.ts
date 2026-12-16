import { AsyncLocalStorage } from "node:async_hooks";
import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { isWithinTransaction } from "../../platform/database-transaction";

type Intent = { host: Core.Strapi; trx: Knex.Transaction; data: Record<string, unknown>; consumed: boolean; active: boolean };
const intent = new AsyncLocalStorage<Intent>();
const UID = "api::lms-enrolment.lms-enrolment";

/** Only a new, unlinked applicant can cross this narrow transaction-bound lead boundary. */
export async function createApplicant(host: Core.Strapi, data: Record<string, unknown>): Promise<unknown> {
  if (!host.db.inTransaction() || data.enrolmentStatus !== "PENDING" || data.lifecycleStatus !== "APPLICANT"
    || data.provisionedUser != null) throw new Error("LMS_APPLICANT_WRITE_FORBIDDEN");
  const cap: Intent = { host, trx: (await host.db.transaction()).get(), data, consumed: false, active: true };
  try {
    const row = await intent.run(cap, () => host.documents(UID).create({ data } as never));
    if (!cap.consumed) throw new Error("LMS_APPLICANT_WRITE_NOT_GUARDED");
    return row;
  } finally { cap.active = false; }
}

export async function applicantWrite(host: Core.Strapi, data: Record<string, unknown>, consume = false): Promise<boolean> {
  const cap = intent.getStore();
  if (!cap || !cap.active || cap.consumed || cap.host !== host || !await isWithinTransaction(host, cap.trx) || data.lifecycleStatus !== "APPLICANT"
    || data.enrolmentStatus !== "PENDING" || data.provisionedUser != null
    || ["firstName", "lastName", "contactEmail"].some(key => data[key] !== cap.data[key])) return false;
  if (consume) cap.consumed = true;
  return true;
}
