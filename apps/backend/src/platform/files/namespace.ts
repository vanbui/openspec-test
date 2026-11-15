import { randomUUID } from "node:crypto";

import { isKnownApplication, type ApplicationSlug } from "../application-config";

export const LEGACY_CSRM_STORAGE_KEY_PATTERN = /^csrm_[0-9a-f]{32}$/;
const OPAQUE_KEY_PATTERN = /^[0-9a-f]{32}$/;
const EXTENSION_PATTERN = /^\.[a-z0-9]{1,16}$/;

export type PrivateStorageErrorCode =
  | "STORAGE_FILE_MISSING"
  | "STORAGE_KEY_INVALID"
  | "STORAGE_URL_UNSIGNED"
  | "STORAGE_URL_INSECURE"
  | "STORAGE_READ_FAILED";

/** Closed diagnostics never carry a key, path, URL or provider response. */
export class PrivateStorageError extends Error {
  constructor(readonly code: PrivateStorageErrorCode) {
    super(code);
    this.name = "PrivateStorageError";
  }
}

export type StorageNamespace = {
  readonly expectedApplication: ApplicationSlug;
  readonly kind: "local" | "s3";
  /** Only the CSRM compatibility adapter selects this mode; it also preserves new CSRM writes. */
  readonly legacyCsrm?: boolean;
};

export function storageNamespace(context: StorageNamespace): Readonly<StorageNamespace> {
  if (!context || !isKnownApplication(context.expectedApplication)
    || (context.kind !== "local" && context.kind !== "s3")
    || (context.legacyCsrm !== undefined && typeof context.legacyCsrm !== "boolean")
    || (context.legacyCsrm && context.expectedApplication !== "csrm")) {
    throw new PrivateStorageError("STORAGE_KEY_INVALID");
  }
  return Object.freeze({ expectedApplication: context.expectedApplication, kind: context.kind, legacyCsrm: context.legacyCsrm === true });
}

export function generatedStorageKey(context: StorageNamespace): string {
  const opaque = randomUUID().replace(/-/g, "");
  if (context.legacyCsrm) return `csrm_${opaque}`;
  return `${context.expectedApplication}/${context.kind === "s3" ? "files/" : ""}${opaque}`;
}

/**
 * No normalization: only canonical, unencoded keys are accepted. Decoded separators, traversal, double encoding,
 * mixed case and extra path segments therefore cannot acquire authority. URLs and metadata are never ownership.
 */
export function assertStorageKey(context: StorageNamespace, hash: unknown, ext: unknown): asserts hash is string {
  if (typeof hash !== "string" || typeof ext !== "string" || ext !== ext.trim() || !EXTENSION_PATTERN.test(ext) || hash.includes("%")) {
    throw new PrivateStorageError("STORAGE_KEY_INVALID");
  }
  if (context.legacyCsrm) {
    if (context.expectedApplication === "csrm" && hash.length === 37 && LEGACY_CSRM_STORAGE_KEY_PATTERN.test(hash)) return;
  } else {
    const prefix = `${context.expectedApplication}/${context.kind === "s3" ? "files/" : ""}`;
    if (hash.startsWith(prefix) && hash.length === prefix.length + 32 && OPAQUE_KEY_PATTERN.test(hash.slice(prefix.length))) return;
  }
  throw new PrivateStorageError("STORAGE_KEY_INVALID");
}

/** The transport receives a complete object key, including the unchanged legacy S3 root. */
export function storageObjectKey(context: StorageNamespace, hash: string, ext: string): string {
  assertStorageKey(context, hash, ext);
  return `${context.legacyCsrm && context.kind === "s3" ? "csrm/attachments/" : ""}${hash}${ext}`;
}
