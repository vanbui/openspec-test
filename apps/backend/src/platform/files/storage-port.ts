import { open } from "node:fs/promises";
import path from "node:path";

import { createPrivateLocalProvider } from "./private-local-provider";
import { assertStorageKey, generatedStorageKey, PrivateStorageError, storageNamespace, storageObjectKey, type StorageNamespace } from "./namespace";

export { PrivateStorageError, type PrivateStorageErrorCode } from "./namespace";

export type StoredPrivateFile = { readonly fileId: number; readonly hash: string; readonly ext: string };
export type PrivateFileRecord = Record<string, unknown> & { hash: string; ext: string };
export type PrivateFileRepository = {
  create(input: { data: Record<string, unknown> }): Promise<{ id: number }>;
  findOne(input: { where: { id: number } }): Promise<Record<string, unknown> | null>;
  delete(input: { where: { id: number } }): Promise<unknown>;
};

/** Injected server transport. It must preserve private writes and never overwrite an existing object. */
export type PrivateObjectTransport = {
  put(record: PrivateFileRecord, objectKey: string, bytes: Buffer): Promise<void>;
  read(record: PrivateFileRecord, objectKey: string): Promise<Buffer>;
  remove(record: PrivateFileRecord, objectKey: string): Promise<void>;
};

export interface PrivateFileStorage {
  put(bytes: Uint8Array, options: { readonly ext: string; readonly mime: string }): Promise<StoredPrivateFile>;
  read(fileId: number): Promise<Buffer>;
  remove(fileId: number): Promise<void>;
}

export type PrivateFileStorageOptions = StorageNamespace & {
  readonly files: () => PrivateFileRepository;
  readonly transport: () => PrivateObjectTransport;
  readonly providerName: () => string;
  readonly extensions: ReadonlySet<string>;
  /** CSRM historically refuses a missing file even on remove. */
  readonly missingRemoval?: "refuse" | "ignore";
};

/**
 * Construct only in trusted server code after grant/record authorization; never derive expectedApplication from a
 * request. File IDs and keys are not access grants. Domain scan/quarantine/size policy remains with each caller.
 * Ownership is persisted in existing hash/domain references, without upload schema or owner metadata additions.
 */
export function createPrivateFileStorage(options: PrivateFileStorageOptions): PrivateFileStorage {
  const namespace = storageNamespace(options);
  const { files, transport, providerName, missingRemoval } = options;
  const extensions = new Set(options.extensions);

  async function storedRecord(fileId: number): Promise<PrivateFileRecord | null> {
    const record = Number.isSafeInteger(fileId) && fileId > 0 ? await files().findOne({ where: { id: fileId } }) : null;
    if (!record) return null;
    const { hash, ext } = record;
    assertStorageKey(namespace, hash, ext);
    if (typeof ext !== "string" || !extensions.has(ext)) throw new PrivateStorageError("STORAGE_KEY_INVALID");
    return { ...record, hash, ext };
  }

  const storage: PrivateFileStorage = {
    async put(bytes, input) {
      // The put contract has no owner, filename, hash, URL or provider metadata input, including at runtime.
      if (!input || Reflect.ownKeys(input).some((key) => key !== "ext" && key !== "mime")
        || !extensions.has(input.ext) || typeof input.mime !== "string" || input.mime.length > 255
        || !/^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/i.test(input.mime)) {
        throw new PrivateStorageError("STORAGE_KEY_INVALID");
      }
      const hash = generatedStorageKey(namespace);
      const { ext, mime } = input;
      const objectKey = storageObjectKey(namespace, hash, ext);
      const buffer = Buffer.from(bytes);
      const name = `${hash}${ext}`;
      const size = Math.round((buffer.length / 1000) * 100) / 100;
      const file: PrivateFileRecord = { name, hash, ext, mime, size, sizeInBytes: buffer.length };
      const objects = transport();
      await objects.put(file, objectKey, buffer);
      try {
        const record = await files().create({ data: {
          name, hash, ext, mime, size, url: file.url, provider: providerName(),
          provider_metadata: file.provider_metadata ?? null, folderPath: "/",
        } });
        return { fileId: record.id, hash, ext };
      } catch (error) {
        await objects.remove(file, objectKey).catch(() => undefined);
        throw error;
      }
    },
    async read(fileId) {
      const record = await storedRecord(fileId);
      if (!record) throw new PrivateStorageError("STORAGE_FILE_MISSING");
      return transport().read(record, storageObjectKey(namespace, record.hash, record.ext));
    },
    async remove(fileId) {
      const record = await storedRecord(fileId);
      if (!record) {
        if (missingRemoval === "refuse" || !Number.isSafeInteger(fileId) || fileId <= 0) throw new PrivateStorageError("STORAGE_FILE_MISSING");
        return;
      }
      await transport().remove(record, storageObjectKey(namespace, record.hash, record.ext));
      await files().delete({ where: { id: fileId } });
    },
  };

  // The compatibility adapter keeps historical provider/database errors. New consumers receive closed failures.
  if (namespace.legacyCsrm) return storage;
  async function closed<T>(action: () => Promise<T>): Promise<T> {
    try { return await action(); } catch (error) {
      throw error instanceof PrivateStorageError ? error : new PrivateStorageError("STORAGE_READ_FAILED");
    }
  }
  return {
    put: (bytes, input) => closed(() => storage.put(bytes, input)),
    read: (fileId) => closed(() => storage.read(fileId)),
    remove: (fileId) => closed(() => storage.remove(fileId)),
  };
}

/** Local tracer transport reuses the registered provider's private modes, key validation and exclusive writes. */
export function createLocalPrivateObjectTransport(directory: string, context: StorageNamespace, maxBytes: number): PrivateObjectTransport {
  const namespace = storageNamespace(context);
  if (namespace.kind !== "local" || !Number.isSafeInteger(maxBytes) || maxBytes <= 0) throw new PrivateStorageError("STORAGE_READ_FAILED");
  const root = path.resolve(directory);
  const object = (record: PrivateFileRecord, key: string) => {
    if (key !== storageObjectKey(namespace, record.hash, record.ext)) throw new PrivateStorageError("STORAGE_KEY_INVALID");
    const location = path.join(root, key);
    return { location, provider: createPrivateLocalProvider(path.dirname(location)), file: { hash: path.basename(record.hash), ext: record.ext } };
  };
  return {
    async put(record, key, buffer) {
      const { provider, file } = object(record, key);
      await provider.upload({ ...file, buffer });
      // A private sentinel, never a routable object URL.
      record.url = `/csrm-private/${key}`;
    },
    async read(record, key) {
      const { location } = object(record, key);
      let handle: Awaited<ReturnType<typeof open>>;
      try { handle = await open(location, "r"); } catch (error) {
        throw new PrivateStorageError((error as NodeJS.ErrnoException).code === "ENOENT" ? "STORAGE_FILE_MISSING" : "STORAGE_READ_FAILED");
      }
      try {
        const stats = await handle.stat();
        if (!stats.isFile() || stats.size > maxBytes) throw new PrivateStorageError("STORAGE_READ_FAILED");
        const bytes = Buffer.alloc(stats.size);
        for (let filled = 0; filled < bytes.length;) {
          const { bytesRead } = await handle.read(bytes, filled, bytes.length - filled, filled);
          if (bytesRead === 0) throw new PrivateStorageError("STORAGE_READ_FAILED");
          filled += bytesRead;
        }
        return bytes;
      } catch (error) {
        throw error instanceof PrivateStorageError ? error : new PrivateStorageError("STORAGE_READ_FAILED");
      } finally { await handle.close().catch(() => undefined); }
    },
    async remove(record, key) {
      const { provider, file } = object(record, key);
      await provider.delete(file);
    },
  };
}
