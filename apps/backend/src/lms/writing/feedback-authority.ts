import { AsyncLocalStorage } from "node:async_hooks";
import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";

/**
 * Single-use advisory write capabilities (approved record lms-writing-feedback-completion.md). Two purposes exist:
 * `request-link` (link a newly enqueued job and clear old drafts) and `advisory-complete` (store the three validated
 * drafts). Each is bound to one host, one transaction, one submission row and revision, one job and intent, and one
 * exact data object, and it is consumed by exactly one database update. Nothing here can write reviewed marking or
 * release fields, and no caller-supplied flag or exported token can stand in for it.
 */
export type AdvisoryPurpose = "request-link" | "advisory-complete";
export const ADVISORY_FIELDS = Object.freeze(["aiDraftFeedback", "aiDraftCorrection", "aiDraftRubric", "aiRequestedAt", "aiDraftJob"] as const);
const PURPOSE_FIELDS: Readonly<Record<AdvisoryPurpose, readonly string[]>> = Object.freeze({
  "request-link": Object.freeze(["aiDraftJob", "aiRequestedAt", "aiDraftFeedback", "aiDraftCorrection", "aiDraftRubric"]),
  "advisory-complete": Object.freeze(["aiDraftFeedback", "aiDraftCorrection", "aiDraftRubric"]),
});
const SUBMISSION = "api::lms-writing-submission.lms-writing-submission";
const issuer = Symbol("lms-writing-advisory-authority");

export type AdvisoryBinding = Readonly<{
  purpose: AdvisoryPurpose;
  host: Core.Strapi;
  trx: Knex.Transaction;
  target: Readonly<{ id: number; documentId: string; updatedAt: unknown }>;
  jobId: number;
  intent: string;
}>;
type Capability = AdvisoryBinding & {
  issuer: symbol; data: Record<string, unknown>; fields: Readonly<Record<string, unknown>>; active: boolean; consumed: boolean;
};
const store = new AsyncLocalStorage<Capability>();

function validFields(purpose: AdvisoryPurpose, fields: Record<string, unknown>, jobId: number): boolean {
  const allowed = PURPOSE_FIELDS[purpose];
  const keys = Object.keys(fields);
  if (keys.length !== allowed.length || keys.some(key => !allowed.includes(key))) return false;
  if (purpose === "request-link") {
    return fields.aiDraftJob === jobId && fields.aiDraftFeedback === null && fields.aiDraftCorrection === null && fields.aiDraftRubric === null
      && typeof fields.aiRequestedAt === "string" && Number.isFinite(Date.parse(fields.aiRequestedAt));
  }
  return ["aiDraftFeedback", "aiDraftCorrection", "aiDraftRubric"].every(key => typeof fields[key] === "string" && (fields[key] as string).trim().length > 0);
}

/**
 * Run one advisory update with a fresh capability. The caller must already hold the coordinated locks and have
 * re-checked authority; this function only binds, issues and closes. The update must consume the capability.
 */
export async function runAdvisoryWrite(binding: AdvisoryBinding, fields: Record<string, unknown>,
  write: (data: Record<string, unknown>) => Promise<unknown>): Promise<void> {
  if (store.getStore()) throw new Error("LMS_ADVISORY_CAPABILITY_NESTED");
  if (!binding.host.db.inTransaction()) throw new Error("LMS_ADVISORY_CAPABILITY_TRANSACTION_REQUIRED");
  if (!Number.isSafeInteger(binding.target.id) || !Number.isSafeInteger(binding.jobId) || !/^[a-f0-9]{64}$/.test(binding.intent)
    || !validFields(binding.purpose, fields, binding.jobId)) throw new Error("LMS_ADVISORY_CAPABILITY_INVALID");
  const data = { ...fields };
  const capability: Capability = { ...binding, issuer, data, fields: Object.freeze({ ...fields }), active: true, consumed: false };
  try {
    await store.run(capability, () => write(data));
    if (!capability.consumed) throw new Error("LMS_ADVISORY_WRITE_NOT_GUARDED");
  } finally {
    capability.active = false;
  }
}

/** Document Service check: recognizes the in-flight advisory write without consuming the database allowance. */
export function isAdvisoryDocumentWrite(context: { strapi: unknown; uid: string; action: string; params: { data?: unknown } },
  current: { documentId?: unknown; updatedAt?: unknown } | null): boolean {
  const cap = store.getStore();
  return !!cap && cap.issuer === issuer && cap.active && !cap.consumed && context.strapi === cap.host && context.uid === SUBMISSION
    && context.action === "update" && current?.documentId === cap.target.documentId && current.updatedAt === cap.target.updatedAt
    && context.params.data === cap.data;
}

/** Database lifecycle: consume exactly one exact single-row update in the bound transaction, or refuse. */
export async function consumeAdvisoryDatabaseWrite(event: {
  action?: string; model?: unknown; params: { where?: Record<string, unknown>; data?: Record<string, unknown> };
}): Promise<boolean> {
  const cap = store.getStore();
  if (!cap || cap.issuer !== issuer || !cap.active || cap.consumed || event.action !== "beforeUpdate"
    || event.model !== cap.host.db.metadata.get(SUBMISSION) || event.params.data !== cap.data
    || Object.keys(event.params.where ?? {}).length !== 1 || event.params.where?.id !== cap.target.id
    || !cap.host.db.inTransaction()) return false;
  const transaction = await cap.host.db.transaction();
  if (transaction.get() !== cap.trx) return false;
  // The framework timestamp subscriber may add updatedAt; nothing else may appear or change.
  const keys = Object.keys(cap.data).filter(key => key !== "updatedAt");
  if (keys.length !== Object.keys(cap.fields).length || keys.some(key => cap.data[key] !== cap.fields[key])) return false;
  const current = await cap.host.db.query(SUBMISSION).findOne({ where: { documentId: cap.target.documentId } }) as { id?: unknown; updatedAt?: unknown } | null;
  if (!current || current.id !== cap.target.id || String(current.updatedAt) !== String(cap.target.updatedAt)) return false;
  cap.data.updatedAt = new Date(Math.max(Date.now(), Date.parse(String(cap.target.updatedAt)) + 1));
  cap.consumed = true;
  return true;
}

/** Relation-level writes of aiDraftJob inside the already consumed advisory update of the same target. */
export function advisoryRelationWriteInProgress(host: unknown, id: unknown): boolean {
  const cap = store.getStore();
  return !!cap && cap.issuer === issuer && cap.active && cap.consumed && cap.host === host && cap.target.id === id;
}
