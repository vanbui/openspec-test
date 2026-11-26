import { createHash, timingSafeEqual } from "node:crypto";

import { storageNamespace, storageObjectKey, PrivateStorageError, type StorageNamespace } from "./namespace";
import { createPrivateFileStorage, type PrivateFileStorageOptions, type PrivateFileRecord } from "./storage-port";

export const PRIVATE_READ_MAX_BYTES = 26_214_400;
export const PRIVATE_READ_TIMEOUT_MS = 60_000;
export const PRIVATE_READ_TTL_SECONDS = 60;

export type VerifiedStoredFile = { readonly bytes: Buffer } | { readonly failure: "missing" | "integrity" };
const SHA256_HEX = /^[0-9a-f]{64}$/;

/** Checks bytes already read through an authorized, namespace-bound storage port. */
export function verifyStoredBytes(bytes: Buffer, sha256: unknown): VerifiedStoredFile {
  if (typeof sha256 !== "string" || !SHA256_HEX.test(sha256)) return { failure: "integrity" };
  const actual = createHash("sha256").update(bytes).digest();
  return timingSafeEqual(actual, Buffer.from(sha256, "hex")) ? { bytes } : { failure: "integrity" };
}

/** Trusted server composition only: grants, record scope and domain scan policy must precede every call. */
export function createPrivateFileDelivery(options: PrivateFileStorageOptions) {
  const storage = createPrivateFileStorage(options);
  return {
    async readVerifiedStoredFile(file: { readonly fileId: number | null; readonly sha256: unknown }): Promise<VerifiedStoredFile> {
      if (file.fileId === null) return { failure: "missing" };
      try {
        const bytes = await storage.read(file.fileId);
        if (bytes.length > PRIVATE_READ_MAX_BYTES) throw new PrivateStorageError("STORAGE_READ_FAILED");
        return verifyStoredBytes(bytes, file.sha256);
      } catch (error) {
        if (error instanceof PrivateStorageError && error.code === "STORAGE_FILE_MISSING") return { failure: "missing" };
        if (error instanceof PrivateStorageError && error.code === "STORAGE_KEY_INVALID") return { failure: "integrity" };
        throw error;
      }
    },
    sendStoredFile,
  };
}

export type SignedPrivateReadOptions = StorageNamespace & {
  readonly getSignedUrl: (record: PrivateFileRecord, objectKey: string, expiresIn: number) => Promise<{ url?: unknown }>;
  readonly http: (url: URL, options: { redirect: "error"; signal: AbortSignal }) => Promise<Response>;
};

/** A signed read URL: X-Amz-Signature present and https only. The URL never appears in an error. */
function signedReadUrl(value: unknown): URL {
  let url: URL;
  try { url = new URL(typeof value === "string" ? value : ""); }
  catch { throw new PrivateStorageError("STORAGE_URL_UNSIGNED"); }
  if (!url.searchParams.get("X-Amz-Signature") || (url.protocol !== "https:" && url.protocol !== "http:")) {
    throw new PrivateStorageError("STORAGE_URL_UNSIGNED");
  }
  if (url.protocol !== "https:") throw new PrivateStorageError("STORAGE_URL_INSECURE");
  return url;
}

/** Inject as PrivateObjectTransport.read. There is no default HTTP client or development HTTP exception. */
export function createSignedPrivateReader(options: SignedPrivateReadOptions) {
  const namespace = storageNamespace(options);
  const { getSignedUrl, http } = options;
  if (namespace.kind !== "s3") throw new PrivateStorageError("STORAGE_KEY_INVALID");
  return async (record: PrivateFileRecord, objectKey: string): Promise<Buffer> => {
    if (objectKey !== storageObjectKey(namespace, record.hash, record.ext)) throw new PrivateStorageError("STORAGE_KEY_INVALID");
    const controller = new AbortController();
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    const cancel = () => { void reader?.cancel().catch(() => undefined); };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        cancel();
        reject(new PrivateStorageError("STORAGE_READ_FAILED"));
      }, PRIVATE_READ_TIMEOUT_MS);
    });
    async function read(): Promise<Buffer> {
      const signed = await getSignedUrl(record, objectKey, PRIVATE_READ_TTL_SECONDS);
      if (controller.signal.aborted) throw new PrivateStorageError("STORAGE_READ_FAILED");
      const url = signedReadUrl(signed?.url);
      const response = await http(url, { redirect: "error", signal: controller.signal });
      reader = response.body?.getReader();
      if (controller.signal.aborted) { cancel(); throw new PrivateStorageError("STORAGE_READ_FAILED"); }
      const declared = response.headers.get("content-length");
      if (response.status !== 200 || !reader || (declared !== null && !(Number(declared) <= PRIVATE_READ_MAX_BYTES))) {
        throw new PrivateStorageError("STORAGE_READ_FAILED");
      }
      const chunks: Buffer[] = [];
      let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (controller.signal.aborted) throw new PrivateStorageError("STORAGE_READ_FAILED");
        if (done) break;
        total += value.byteLength;
        if (total > PRIVATE_READ_MAX_BYTES) throw new PrivateStorageError("STORAGE_READ_FAILED");
        chunks.push(Buffer.from(value));
      }
      return Buffer.concat(chunks, total);
    }
    try { return await Promise.race([read(), deadline]); }
    catch (error) {
      cancel();
      throw error instanceof PrivateStorageError ? error : new PrivateStorageError("STORAGE_READ_FAILED");
    } finally { clearTimeout(timer); }
  };
}

export type SignedRangeStreamOptions = {
  readonly url: unknown;
  readonly start: number;
  readonly maxBytes: number;
  readonly http: (url: URL, options: { method: "GET"; headers: Record<string, string>; redirect: "error"; signal?: AbortSignal }) => Promise<Response>;
  readonly signal?: AbortSignal;
};

/**
 * A ranged, streaming read through a signed object URL (quick task 261119-cxl, D-02): the LMS video upload job sends a
 * Media Library video stored on S3 to the video provider from `start`, without buffering it. A 206 must start at
 * `start` and report a total within `maxBytes`; a 200 is accepted only from offset 0 with a bounded length. Anything
 * else cancels the body and refuses with a closed code.
 */
export async function openSignedRangeStream(options: SignedRangeStreamOptions): Promise<{ size: number; body: AsyncIterable<Uint8Array>; cancel: () => void }> {
  const url = signedReadUrl(options.url);
  const { start, maxBytes, http, signal } = options;
  if (!Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(maxBytes) || maxBytes < 0) throw new PrivateStorageError("STORAGE_READ_FAILED");
  let response: Response;
  try { response = await http(url, { method: "GET", headers: { range: `bytes=${start}-` }, redirect: "error", ...(signal ? { signal } : {}) }); }
  catch { throw new PrivateStorageError("STORAGE_READ_FAILED"); }
  const reader = response.body?.getReader();
  const cancel = () => { void reader?.cancel().catch(() => undefined); };
  let size: number | null = null;
  if (response.status === 206) {
    const range = /^bytes ([0-9]{1,15})-([0-9]{1,15})\/([0-9]{1,15})$/.exec(response.headers.get("content-range") ?? "");
    if (range && Number(range[1]) === start && Number(range[2]) + 1 === Number(range[3]) && Number(range[3]) <= maxBytes) size = Number(range[3]);
  } else if (response.status === 200 && start === 0) {
    const length = response.headers.get("content-length");
    if (length !== null && /^[0-9]{1,15}$/.test(length) && Number(length) <= maxBytes) size = Number(length);
  }
  if (size === null || !reader) { cancel(); throw new PrivateStorageError("STORAGE_READ_FAILED"); }
  async function* body(): AsyncGenerator<Uint8Array> {
    for (;;) {
      let next: { done: boolean; value?: Uint8Array };
      try { next = await reader!.read(); } catch { throw new PrivateStorageError("STORAGE_READ_FAILED"); }
      if (next.done) return;
      if (next.value) yield next.value;
    }
  }
  return { size, body: body(), cancel };
}

/**
 * The `Content-Disposition` value for a download (RFC 6266, RFC 5987; 14-RESEARCH Pitfall 15): `attachment`, an ASCII
 * `filename` for older clients, with every non-ASCII character, `"` and `\` replaced by `_` so it can never end the
 * quoted string, and the exact name as `filename*=UTF-8''`, percent-encoded with `'()*` encoded too, since they are
 * not attribute characters.
 */
export function contentDispositionFor(name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]|["\\]/g, "_");
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

/** The part of Koa's context a download writes. */
export type DownloadContext = {
  set(field: string, value: string): void;
  body: unknown;
};

/**
 * Sends verified bytes as a download (D-23): never shown inline, never sniffed, never cached, and sandboxed should a
 * browser render it anyway. The media type is set as recorded, without the charset Koa's `ctx.type` would add to a
 * text type, because a text file's encoding is whatever its uploader used.
 */
export function sendStoredFile(ctx: DownloadContext, file: { readonly fileName: string; readonly mediaType: string; readonly bytes: Buffer }): void {
  ctx.set("Content-Disposition", contentDispositionFor(file.fileName));
  ctx.set("X-Content-Type-Options", "nosniff");
  ctx.set("Cache-Control", "no-store");
  ctx.set("Content-Security-Policy", "default-src 'none'; sandbox");
  ctx.set("Content-Type", file.mediaType);
  ctx.body = file.bytes;
}
