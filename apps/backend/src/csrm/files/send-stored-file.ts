import { verifyStoredBytes } from "../../platform/files/send-stored-file";

export { contentDispositionFor, sendStoredFile, type DownloadContext, type VerifiedStoredFile } from "../../platform/files/send-stored-file";
import type { VerifiedStoredFile } from "../../platform/files/send-stored-file";

import { AttachmentStorageError, createAttachmentStorage, type AttachmentStorageStrapi } from "./storage-port";

/*
 * The verified read and the hardened download response (14-07; D-23, D-37; Phase 20's evidence files reuse it).
 *
 * - readVerifiedStoredFile: reads the stored bytes through the storage port and compares their SHA-256 with the one
 *   recorded at upload before anything is sent, so bytes altered or replaced in storage never leave Strapi.
 * - contentDispositionFor: `attachment` with an ASCII `filename` and an RFC 5987 `filename*`.
 * - sendStoredFile: the four hardening headers, the recorded type's media type and the verified bytes as the body.
 */

/**
 * Reads a stored file and checks it against its recorded digest. A missing plugin file record or stored object is
 * `missing`; a digest that differs, a recorded digest that is not one, or a file record whose storage key was altered
 * is `integrity`. Any other storage failure is thrown: it is an operational fault, never a reason to send unverified
 * bytes.
 */
export async function readVerifiedStoredFile(
  strapi: AttachmentStorageStrapi,
  file: { readonly fileId: number | null; readonly sha256: unknown },
): Promise<VerifiedStoredFile> {
  if (file.fileId === null) return { failure: "missing" };
  let bytes: Buffer;
  try {
    bytes = await createAttachmentStorage(strapi).read(file.fileId);
  } catch (error) {
    if (error instanceof AttachmentStorageError && error.code === "STORAGE_FILE_MISSING") return { failure: "missing" };
    // The plugin file record no longer names a key CSRM generated: it was altered outside CSRM, so it is tamper evidence.
    if (error instanceof AttachmentStorageError && error.code === "STORAGE_KEY_INVALID") return { failure: "integrity" };
    throw error;
  }
  return verifyStoredBytes(bytes, file.sha256);
}
