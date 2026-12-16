import { AsyncLocalStorage } from "node:async_hooks";
import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { isWithinTransaction } from "../../platform/database-transaction";

const TOKEN = "api::lms-exam-attempt-token.lms-exam-attempt-token";
const ASSIGNMENT = "api::lms-online-test-assignment.lms-online-test-assignment";
export type ExamWritePurpose = "token-create" | "token-expire" | "token-redeem" | "assignment-send" | "assignment-placement-send" | "assignment-revoke" | "assignment-withdraw" | "assignment-placement-revoke";
export type ExamWriteBinding = Readonly<{
  host: Core.Strapi; trx: Knex.Transaction; assignmentId: number; purpose: ExamWritePurpose; targetId?: number;
}>;
type Data = Record<string, unknown>;
type Capability = ExamWriteBinding & { data: Data; snapshot: Data; active: boolean; consumed: boolean };
const store = new AsyncLocalStorage<Capability>();
const fields: Record<ExamWritePurpose, readonly string[]> = {
  "token-create": ["documentId", "tokenHash", "expiresAt", "usedAt", "assignment"],
  "token-expire": ["expiresAt"], "token-redeem": ["expiresAt", "usedAt"],
  "assignment-placement-send": ["sentAt", "sendCount"],
  "assignment-send": ["sentAt", "sendCount", "lastSentBy"], "assignment-revoke": ["revokedAt", "revokedBy"],
  "assignment-withdraw": ["revokedAt"], "assignment-placement-revoke": ["revokedAt"],
};
const positive = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value > 0;
const timestamp = (value: unknown) => typeof value === "string" && Number.isFinite(Date.parse(value));

function valid(binding: ExamWriteBinding, data: Data): boolean {
  const allowed = fields[binding.purpose];
  if (!allowed || Object.keys(data).length !== allowed.length || Object.keys(data).some(key => !allowed.includes(key))) return false;
  if (!timestamp(data.expiresAt ?? data.sentAt ?? data.revokedAt)) return false;
  switch (binding.purpose) {
    case "token-create": return /^[a-f0-9]{64}$/.test(String(data.tokenHash)) && /^[a-z0-9]{24}$/.test(String(data.documentId))
      && data.assignment === binding.assignmentId && data.usedAt === null && binding.targetId === undefined;
    case "token-redeem": return timestamp(data.usedAt) && positive(binding.targetId);
    case "token-expire": return positive(binding.targetId);
    case "assignment-placement-send": return positive(data.sendCount) && binding.targetId === binding.assignmentId;
    case "assignment-send": return positive(data.sendCount) && positive(data.lastSentBy) && binding.targetId === binding.assignmentId;
    case "assignment-placement-revoke":
    case "assignment-withdraw": return binding.targetId === binding.assignmentId;
    case "assignment-revoke": return positive(data.revokedBy) && binding.targetId === binding.assignmentId;
  }
}

/** Issue exactly one write, bound to the ambient transaction and one assignment. */
export async function runExamWrite<T>(binding: ExamWriteBinding, values: Data, write: (data: Data) => Promise<T>): Promise<T> {
  if (store.getStore() || !binding.host.db.inTransaction() || !positive(binding.assignmentId) || !valid(binding, values)) {
    throw new Error("LMS_EXAM_CAPABILITY_INVALID");
  }
  const cap: Capability = { ...binding, data: { ...values }, snapshot: Object.freeze({ ...values }), active: true, consumed: false };
  try {
    const result = await store.run(cap, () => write(cap.data));
    if (!cap.consumed) throw new Error("LMS_EXAM_WRITE_NOT_GUARDED");
    return result;
  } finally { cap.active = false; }
}

/** Database lifecycle allowance: exact data, exact row, same host, transaction and assignment. */
export async function consumeExamDatabaseWrite(host: Core.Strapi, event: {
  action: string; model: unknown; params: { where?: Data; data?: Data };
}): Promise<boolean> {
  const cap = store.getStore();
  if (!cap?.active || cap.consumed || cap.host !== host || event.params.data !== cap.data) return false;
  if (!await isWithinTransaction(host, cap.trx)) return false;
  const creating = cap.purpose === "token-create";
  const assignment = cap.purpose.startsWith("assignment-");
  const uid = assignment ? ASSIGNMENT : TOKEN;
  if (event.model !== host.db.metadata.get(uid) || event.action !== (creating ? "beforeCreate" : "beforeUpdate")) return false;
  const keys = Object.keys(cap.data).filter(key => key !== "createdAt" && key !== "updatedAt");
  if (keys.length !== Object.keys(cap.snapshot).length || keys.some(key => cap.snapshot[key] !== cap.data[key])) return false;
  if (!creating) {
    if (Object.keys(event.params.where ?? {}).length !== 1 || event.params.where?.id !== cap.targetId) return false;
    if (!assignment) {
      const row = await host.db.query(TOKEN).findOne({ where: { id: cap.targetId }, populate: { assignment: true } }) as { assignment?: { id?: unknown } } | null;
      if (row?.assignment?.id !== cap.assignmentId) return false;
    }
  }
  cap.consumed = true;
  return true;
}

/** Relation work must belong to the exact token create or update already consumed by the lifecycle. */
export function examTokenRelationWriteInProgress(host: Core.Strapi, id: unknown, data: unknown): boolean {
  const cap = store.getStore();
  return !!cap?.active && cap.consumed && cap.host === host && cap.purpose.startsWith("token-") && data === cap.data
    && (cap.purpose === "token-create" || id === cap.targetId);
}
