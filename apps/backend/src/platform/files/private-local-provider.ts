import { createWriteStream } from "node:fs";
import { mkdir, open, unlink, writeFile, type FileHandle } from "node:fs/promises";
import path from "node:path";
import type { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

import { PrivateStorageError } from "./namespace";

/*
 * The shared private local provider (14-04; D-06). It replaces the upload plugin's local provider methods in the
 * application's register() (platform/files/register-storage.ts), so every file the plugin keeps locally, attachments and
 * the admin Media Library's alike, is written to a configured directory outside public/, which Strapi serves to
 * anyone. Its URL is `/csrm-private/{key}`, which no middleware routes: the bytes reach a caller only through Strapi
 * authorized server code that reads them.
 *
 * A key is CSRM's `csrm_` form or the plugin's own (`generateFileName`: the slug of the uploaded name and 10 hex
 * characters, a format name in front for a derived image), and an extension is a dot and letters or digits. Anything
 * else is refused before a path is joined, so no key can leave the directory.
 *
 * It leaves the stock provider's checkFileSize in place: the storage port never calls it (CSRM bounds attachments
 * itself, ATTACHMENT_LIMITS), and the admin Media Library keeps the plugin's own size limit.
 *
 * On the host the files are private too (IN-209): the directory is created 0700 and each file is written 0600, so no
 * other user of the host can read them under the usual umask, and with the `wx` flag, so a stored key is never
 * overwritten. Windows keeps ACLs instead of these modes.
 */

/** The directory's and each file's POSIX modes, and the flag that never overwrites a stored key (IN-209). */
const DIRECTORY_MODE = 0o700;
const FILE_MODE = 0o600;
const WRITE_NEW = "wx";

export type PrivateLocalFile = {
  hash: string;
  ext?: string;
  buffer?: Uint8Array;
  stream?: Readable;
  url?: string;
};

export type PrivateLocalProvider = {
  upload(file: PrivateLocalFile): Promise<void>;
  uploadStream(file: PrivateLocalFile): Promise<void>;
  replace(newFile: PrivateLocalFile, oldFile: PrivateLocalFile): Promise<void>;
  replaceStream(newFile: PrivateLocalFile, oldFile: PrivateLocalFile): Promise<void>;
  delete(file: PrivateLocalFile): Promise<void>;
  isPrivate(): boolean;
  getSignedUrl(file: PrivateLocalFile): { url: string | undefined };
};

/** The prefix of the URL the plugin records; nothing serves it. */
export const PRIVATE_URL_PREFIX = "/csrm-private/";

/** `@strapi/upload`'s own key form (and a derived format's), bounded; letters, digits, `_` and `-` only. */
const PLUGIN_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,199}$/;
const EXTENSION_PATTERN = /^(\.[A-Za-z0-9]{1,16})?$/;

function storedName(file: PrivateLocalFile): string {
  const ext = file.ext ?? "";
  const hash = typeof file.hash === "string" ? file.hash : "";
  // Existing csrm_ keys are a subset of the generated plugin key pattern.
  if (!PLUGIN_KEY_PATTERN.test(hash) || !EXTENSION_PATTERN.test(ext)) {
    throw new Error("Private storage refused a file key.");
  }
  return `${hash}${ext}`;
}

/**
 * A ranged, streaming read of one stored file (quick task 261119-cxl, D-02): the LMS video upload job sends a Media
 * Library video of up to its own size bound to the video provider without ever holding the whole file in memory. The
 * key is refused exactly as the provider methods refuse it, and no error carries a key or path.
 */
export async function openPrivateLocalStream(directory: string, file: { hash: string; ext?: string | null },
  options: { start: number; maxBytes: number }): Promise<{ size: number; body: Readable }> {
  let name: string;
  try { name = storedName({ hash: file.hash, ext: file.ext ?? "" }); }
  catch { throw new PrivateStorageError("STORAGE_KEY_INVALID"); }
  const { start, maxBytes } = options;
  if (!Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(maxBytes) || maxBytes < 0) {
    throw new PrivateStorageError("STORAGE_READ_FAILED");
  }
  let handle: FileHandle | undefined;
  try {
    handle = await open(path.join(path.resolve(directory), name), "r");
    const stats = await handle.stat();
    if (!stats.isFile() || stats.size > maxBytes || start > stats.size) throw new PrivateStorageError("STORAGE_READ_FAILED");
    const body = handle.createReadStream({ start, highWaterMark: 1_048_576, autoClose: true });
    return { size: stats.size, body };
  } catch (error) {
    await handle?.close().catch(() => undefined);
    if (error instanceof PrivateStorageError) throw error;
    if ((error as NodeJS.ErrnoException | null)?.code === "ENOENT") throw new PrivateStorageError("STORAGE_FILE_MISSING");
    throw new PrivateStorageError("STORAGE_READ_FAILED");
  }
}

export function createPrivateLocalProvider(directory: string): PrivateLocalProvider {
  const root = path.resolve(directory);
  const locate = (file: PrivateLocalFile): { name: string; location: string } => {
    const name = storedName(file);
    return { name, location: path.join(root, name) };
  };
  const remove = async (location: string): Promise<void> => {
    try {
      await unlink(location);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  };
  const upload = async (file: PrivateLocalFile): Promise<void> => {
    if (!file.buffer) throw new Error("Missing file buffer");
    const { name, location } = locate(file);
    await mkdir(root, { recursive: true, mode: DIRECTORY_MODE });
    await writeFile(location, file.buffer, { mode: FILE_MODE, flag: WRITE_NEW });
    file.url = `${PRIVATE_URL_PREFIX}${name}`;
  };
  const uploadStream = async (file: PrivateLocalFile): Promise<void> => {
    if (!file.stream) throw new Error("Missing file stream");
    const { name, location } = locate(file);
    await mkdir(root, { recursive: true, mode: DIRECTORY_MODE });
    await pipeline(file.stream, createWriteStream(location, { mode: FILE_MODE, flags: WRITE_NEW }));
    file.url = `${PRIVATE_URL_PREFIX}${name}`;
  };
  return {
    upload,
    uploadStream,
    // A replace: write the new file, then remove the old one when its key differs. Under the same key (the Media
    // Library keeps a replaced file's key), the old file is removed first, as the plugin's own replace does, because a
    // stored key is never overwritten.
    async replace(newFile, oldFile) {
      const previous = locate(oldFile).location;
      const same = previous === locate(newFile).location;
      if (same) await remove(previous);
      await upload(newFile);
      if (!same) await remove(previous);
    },
    async replaceStream(newFile, oldFile) {
      const previous = locate(oldFile).location;
      const same = previous === locate(newFile).location;
      if (same) await remove(previous);
      await uploadStream(newFile);
      if (!same) await remove(previous);
    },
    async delete(file) {
      await remove(locate(file).location);
    },
    isPrivate() {
      return true;
    },
    getSignedUrl(file) {
      return { url: file.url };
    },
  };
}
