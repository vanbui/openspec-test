import { createHash } from "node:crypto";
import { isKnownApplication, type ApplicationSlug } from "../application-config";

export const JOB_UID = "api::idambox-job.idambox-job";
export const JOB_INTEGER_MAX = 2_147_483_647;
export const JOB_STATUSES = ["pending", "processing", "completed", "cancelled", "dead-letter"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];
export type JobInstant = string | number | Date;
export type JobRecord = {
  application: ApplicationSlug; type: string; dedupeKey: string; scopedDedupeKey: string;
  payload: unknown; payloadVersion: number; status: JobStatus; attempts: number; maxAttempts: number;
  generation: number; nextAttemptAt: JobInstant; leaseOwner?: string | null; leaseExpiresAt?: JobInstant | null;
  completedAt?: JobInstant | null; lastErrorCode?: string | null; userDocumentId?: string | null;
};

/** Decimal UTF-8 byte lengths and raw bytes, in the approved order, without normalization. */
export function scopedJobDedupeKey(application: string, type: string, dedupeKey: string): string {
  const hash = createHash("sha256");
  for (const value of [application, type, dedupeKey]) {
    const bytes = Buffer.from(value, "utf8");
    hash.update(`${bytes.length}:`);
    hash.update(bytes);
  }
  return hash.digest("hex");
}

function refuse(): never { throw new Error("JOB_INVALID_RECORD"); }
function boundedString(value: unknown, max: number): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= max;
}
function integer(value: unknown, min: number, max = JOB_INTEGER_MAX): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}
function instant(value: unknown): boolean {
  if (value instanceof Date) return Number.isFinite(value.getTime());
  if (typeof value === "number") return Number.isFinite(value) && Number.isFinite(new Date(value).getTime());
  // Strapi stores UTC strings (some database drivers return Date or epoch milliseconds).
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|\+00:00)?$/.test(value)) return false;
  const parsed = new Date(value.endsWith("Z") || value.endsWith("+00:00") ? value : `${value}Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value.slice(0, 10);
}
function jsonValue(value: unknown, seen = new Set<object>()): boolean {
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value !== "object" || seen.has(value)) return false;
  if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype) return false;
  seen.add(value);
  const valid = Object.values(value).every((entry) => jsonValue(entry, seen));
  seen.delete(value);
  return valid;
}

/** Shared internal input/persisted-row boundary. Errors contain no field values or payload. */
export function assertJobRecord(value: unknown): asserts value is JobRecord {
  if (typeof value !== "object" || value === null) refuse();
  const row = value as Record<string, unknown>;
  if (!isKnownApplication(row.application) || !boundedString(row.type, 120) || !boundedString(row.dedupeKey, 255)) refuse();
  if (row.scopedDedupeKey !== scopedJobDedupeKey(row.application, row.type, row.dedupeKey)) {
    throw new Error("JOB_SCOPED_DEDUPE_KEY_MISMATCH");
  }
  try {
    if (!jsonValue(row.payload) || Buffer.byteLength(JSON.stringify(row.payload), "utf8") > 65_536) refuse();
  } catch { refuse(); }
  if (!integer(row.payloadVersion, 1) || !integer(row.generation, 1) || !integer(row.maxAttempts, 1, 100)
    || !integer(row.attempts, 0, row.maxAttempts) || !instant(row.nextAttemptAt)) refuse();
  if (!JOB_STATUSES.includes(row.status as JobStatus)) refuse();
  if (row.userDocumentId != null && !boundedString(row.userDocumentId, 24)) refuse();
  if (row.lastErrorCode != null && (!boundedString(row.lastErrorCode, 120) || !/^[A-Z][A-Z0-9_]*$/.test(row.lastErrorCode))) refuse();
  if (row.status === "processing") {
    if (typeof row.leaseOwner !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(row.leaseOwner)
      || !instant(row.leaseExpiresAt) || row.completedAt != null) refuse();
  } else {
    if (row.leaseOwner != null || row.leaseExpiresAt != null) refuse();
    if (row.status === "pending") {
      if (row.completedAt != null || row.attempts >= row.maxAttempts) refuse();
    } else if (!instant(row.completedAt) || (row.status === "dead-letter" && row.attempts < row.maxAttempts)) refuse();
  }
}
