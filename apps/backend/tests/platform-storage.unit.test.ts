import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import test, { type TestContext } from "node:test";

import { ATTACHMENT_CONFIG_KEY } from "../src/csrm/files/attachment-config";
import { AttachmentStorageError, createAttachmentStorage, type AttachmentStorageStrapi } from "../src/csrm/files/storage-port";
import { storageNamespace, storageObjectKey, type StorageNamespace } from "../src/platform/files/namespace";
import { createLocalPrivateObjectTransport, createPrivateFileStorage, PrivateStorageError, type PrivateFileRepository, type PrivateObjectTransport } from "../src/platform/files/storage-port";

const OPAQUE = "a".repeat(32);
const BYTES = Buffer.from("private file bytes");
const EXTENSIONS = new Set([".txt", ".pdf"]);

function repository() {
  const rows = new Map<number, Record<string, unknown>>();
  let next = 0;
  const files: PrivateFileRepository = {
    async create({ data }) { const id = ++next; rows.set(id, { ...data, id }); return { id }; },
    async findOne({ where }) { return rows.get(where.id) ?? null; },
    async delete({ where }) { rows.delete(where.id); },
  };
  return { rows, files };
}

function refusal(code = "STORAGE_KEY_INVALID") {
  return (error: unknown) => error instanceof PrivateStorageError && error.code === code && error.message === code;
}

async function fixture(t: TestContext) {
  const parent = path.resolve(".tmp");
  await mkdir(parent, { recursive: true });
  const directory = await mkdtemp(path.join(parent, "platform-storage-unit-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const repo = repository();
  const context = { expectedApplication: "lms", kind: "local" } as const;
  const objects = createLocalPrivateObjectTransport(directory, context, 26_214_400);
  const storage = createPrivateFileStorage({ ...context, files: () => repo.files, transport: () => objects, providerName: () => "local", extensions: EXTENSIONS });
  return { ...repo, directory, storage, objects, context };
}

test("local put/read/remove stays under the expected root, persists no owner field and removes idempotently", async (t) => {
  const { storage, directory, rows } = await fixture(t);
  const stored = await storage.put(BYTES, { ext: ".txt", mime: "text/plain" });
  assert.match(stored.hash, /^lms\/[0-9a-f]{32}$/);
  assert.deepEqual(await readdir(directory), ["lms"]);
  assert.deepEqual(await readFile(path.join(directory, `${stored.hash}.txt`)), BYTES);
  assert.deepEqual(await storage.read(stored.fileId), BYTES);
  assert.deepEqual(Object.keys(rows.get(stored.fileId)!).sort(), ["ext", "folderPath", "hash", "id", "mime", "name", "provider", "provider_metadata", "size", "url"].sort());
  await storage.remove(stored.fileId);
  await storage.remove(stored.fileId);
  assert.equal(rows.size, 0);
  assert.deepEqual(await readdir(path.join(directory, "lms")), []);
  await assert.rejects(storage.read(stored.fileId), refusal("STORAGE_FILE_MISSING"));
});

test("concurrent writes have distinct generated keys and preserve every payload", async (t) => {
  const { storage } = await fixture(t);
  const payloads = Array.from({ length: 32 }, (_, index) => Buffer.from(`private ${index}`));
  const stored = await Promise.all(payloads.map((bytes) => storage.put(bytes, { ext: ".txt", mime: "text/plain" })));
  assert.equal(new Set(stored.map((file) => file.hash)).size, payloads.length);
  for (const [index, file] of stored.entries()) assert.deepEqual(await storage.read(file.fileId), payloads[index]);
});

test("local exclusive writes refuse a collision without overwriting or deleting the first object", async (t) => {
  const { objects } = await fixture(t);
  const record = { hash: `lms/${OPAQUE}`, ext: ".txt" };
  const outcomes = await Promise.allSettled([
    objects.put(record, `${record.hash}.txt`, BYTES),
    objects.put(record, `${record.hash}.txt`, Buffer.from("second")),
  ]);
  assert.equal(outcomes.filter((result) => result.status === "fulfilled").length, 1);
  const winner = outcomes[0].status === "fulfilled" ? BYTES : Buffer.from("second");
  assert.deepEqual(await objects.read(record, `${record.hash}.txt`), winner);
});

test("foreign, legacy, malformed and encoded keys refuse before transport lookup, reads or deletes", async () => {
  const { files, rows } = repository();
  let transportLookups = 0;
  let byteReads = 0;
  let deletes = 0;
  const storage = createPrivateFileStorage({
    expectedApplication: "lms", kind: "local", files: () => files, extensions: EXTENSIONS, providerName: () => "local",
    transport: () => { transportLookups++; return { put: async () => undefined, read: async () => { byteReads++; return BYTES; }, remove: async () => { deletes++; } }; },
  });
  const invalid = [
    `csrm/${OPAQUE}`, `iam/${OPAQUE}`, `csrm_${OPAQUE}`, `lms/files/${OPAQUE}`, `LMS/${OPAQUE}`,
    `lms/../csrm/${OPAQUE}`, `lms\\${OPAQUE}`, `/lms/${OPAQUE}`, `lms//${OPAQUE}`, `lms/${OPAQUE}/`,
    `lms/%2e%2e/${OPAQUE}`, `lms/%252e%252e/${OPAQUE}`, `lms%2f${OPAQUE}`, `lms/%5c${OPAQUE}`,
    `lms/%61${OPAQUE.slice(1)}`, `lms/%ZZ`, `lms/${OPAQUE}\0`, `lms/${OPAQUE}\n`, `lms/${"A".repeat(32)}`,
  ];
  for (const hash of invalid) {
    rows.set(1, { hash, ext: ".txt", application: "lms", provider_metadata: { owner: "lms" } });
    await assert.rejects(storage.read(1), refusal());
    await assert.rejects(storage.remove(1), refusal());
  }
  for (const ext of ["../txt", ".%74xt", ".txt/..", ".exe", ".txt\n"]) {
    rows.set(1, { hash: `lms/${OPAQUE}`, ext });
    await assert.rejects(storage.read(1), refusal());
  }
  assert.equal(transportLookups, 0);
  assert.equal(byteReads, 0);
  assert.equal(deletes, 0);
  assert.equal(rows.size, 1, "denial must not delete the record");
});

test("caller-supplied ownership, hash, filename, URL and provider metadata are refused before writes", async () => {
  const { files, rows } = repository();
  let lookups = 0;
  const storage = createPrivateFileStorage({ expectedApplication: "lms", kind: "local", files: () => files, extensions: EXTENSIONS, providerName: () => "local", transport: () => { lookups++; throw new Error("must not open"); } });
  for (const key of ["application", "expectedApplication", "owner", "ownerApplication", "hash", "name", "url", "provider_metadata"]) {
    await assert.rejects(storage.put(BYTES, { ext: ".txt", mime: "text/plain", [key]: "csrm" }), refusal());
  }
  assert.equal(lookups, 0);
  assert.equal(rows.size, 0);
});

test("invalid trusted namespaces fail closed; the port captures its server context immutably", async () => {
  for (const expectedApplication of ["", "LMS", "lms/..", "%6cms", "unknown", undefined]) {
    assert.throws(() => storageNamespace({ expectedApplication, kind: "local" } as StorageNamespace), refusal());
  }
  assert.throws(() => storageNamespace({ expectedApplication: "lms", kind: "local", legacyCsrm: true }), refusal());
  const { files, rows } = repository();
  rows.set(1, { hash: `csrm/${OPAQUE}`, ext: ".txt" });
  const options = { expectedApplication: "lms", kind: "local", files: () => files, extensions: EXTENSIONS, providerName: () => "local", transport: (): PrivateObjectTransport => { throw new Error("must not open"); } } as const;
  const storage = createPrivateFileStorage(options);
  Object.assign(options, { expectedApplication: "csrm" });
  await assert.rejects(storage.read(1), refusal());
});

test("S3 transport receives the exact application/files key and cannot open another application's object", async () => {
  const { files, rows } = repository();
  const seen: string[] = [];
  const objects: PrivateObjectTransport = { put: async (_record, key) => { seen.push(key); }, read: async (_record, key) => { seen.push(key); return BYTES; }, remove: async (_record, key) => { seen.push(key); } };
  const storage = createPrivateFileStorage({ expectedApplication: "lms", kind: "s3", files: () => files, transport: () => objects, providerName: () => "aws-s3", extensions: EXTENSIONS });
  const stored = await storage.put(BYTES, { ext: ".txt", mime: "text/plain" });
  assert.match(stored.hash, /^lms\/files\/[0-9a-f]{32}$/);
  await storage.read(stored.fileId);
  await storage.remove(stored.fileId);
  assert.deepEqual(seen, Array(3).fill(`${stored.hash}.txt`));
  for (const hash of [`csrm/files/${OPAQUE}`, `csrm_${OPAQUE}`, `lms/${OPAQUE}`]) {
    rows.set(2, { hash, ext: ".txt" });
    await assert.rejects(storage.read(2), refusal());
    await assert.rejects(storage.remove(2), refusal());
  }
  assert.equal(seen.length, 3);
  assert.equal(storageObjectKey({ expectedApplication: "csrm", kind: "s3", legacyCsrm: true }, `csrm_${OPAQUE}`, ".pdf"), `csrm/attachments/csrm_${OPAQUE}.pdf`);
});

test("failed record creation cleans up only its new object", async (t) => {
  const { context, objects, directory, files } = await fixture(t);
  const storage = createPrivateFileStorage({ ...context, extensions: EXTENSIONS, providerName: () => "local", transport: () => objects, files: () => ({ ...files, create: async () => { throw new Error("database failure"); } }) });
  await assert.rejects(storage.put(BYTES, { ext: ".txt", mime: "text/plain" }), refusal("STORAGE_READ_FAILED"));
  assert.deepEqual(await readdir(path.join(directory, "lms")), []);
});

test("new consumers receive closed errors without provider paths or bodies", async () => {
  const { files, rows } = repository();
  rows.set(1, { hash: `lms/${OPAQUE}`, ext: ".txt" });
  const fail = async (): Promise<never> => { throw new Error("private provider body and path"); };
  const storage = createPrivateFileStorage({ expectedApplication: "lms", kind: "local", files: () => files, extensions: EXTENSIONS, providerName: () => "local", transport: () => ({ put: fail, read: fail, remove: fail }) });
  await assert.rejects(storage.put(BYTES, { ext: ".txt", mime: "text/plain" }), refusal("STORAGE_READ_FAILED"));
  await assert.rejects(storage.read(1), refusal("STORAGE_READ_FAILED"));
  await assert.rejects(storage.remove(1), refusal("STORAGE_READ_FAILED"));
  assert.equal(rows.size, 1);
});

test("local reads enforce their bound before loading bytes", async (t) => {
  const { directory, context, rows, storage } = await fixture(t);
  const hash = `lms/${OPAQUE}`;
  await mkdir(path.join(directory, "lms"));
  await writeFile(path.join(directory, `${hash}.txt`), BYTES);
  rows.set(1, { hash, ext: ".txt" });
  const objects = createLocalPrivateObjectTransport(directory, context, BYTES.length - 1);
  await assert.rejects(objects.read({ hash, ext: ".txt" }, `${hash}.txt`), refusal("STORAGE_READ_FAILED"));
  assert.deepEqual(await storage.read(1), BYTES);
});

test("CSRM wrapper preserves flat keys, byte storage, errors and provider metadata without exposing foreign keys", async (t) => {
  const { directory, files, rows } = await fixture(t);
  const objects = createLocalPrivateObjectTransport(directory, { expectedApplication: "csrm", kind: "local", legacyCsrm: true }, 26_214_400);
  let providerLookups = 0;
  const strapi: AttachmentStorageStrapi = {
    config: { get: (key) => key === ATTACHMENT_CONFIG_KEY ? { storage: { kind: "local", directory } } : { provider: "local" } },
    dirs: { app: { root: directory } }, db: { query: () => files },
    plugin: () => { providerLookups++; return { provider: {
      upload: async (file: { hash: string; ext: string; buffer: Buffer; provider_metadata?: unknown }) => { await objects.put(file, `${file.hash}${file.ext}`, file.buffer); file.provider_metadata = { fixture: "unchanged" }; },
      delete: async (file: { hash: string; ext: string }) => objects.remove(file, `${file.hash}${file.ext}`),
    } }; },
  };
  const csrm = createAttachmentStorage(strapi);
  const stored = await csrm.put(BYTES, { type: "txt" });
  assert.match(stored.hash, /^csrm_[0-9a-f]{32}$/);
  assert.deepEqual(await readFile(path.join(directory, `${stored.hash}.txt`)), BYTES);
  assert.deepEqual(await csrm.read(stored.fileId), BYTES);
  assert.deepEqual(rows.get(stored.fileId)?.provider_metadata, { fixture: "unchanged" });
  const legacyHash = `csrm_${OPAQUE}`;
  await writeFile(path.join(directory, `${legacyHash}.pdf`), BYTES);
  rows.set(99, { hash: legacyHash, ext: ".pdf" });
  assert.deepEqual(await csrm.read(99), BYTES);
  for (const hash of [`lms/${OPAQUE}`, `csrm/${OPAQUE}`, `lms/files/${OPAQUE}`]) {
    rows.set(100, { hash, ext: ".txt" });
    const before = providerLookups;
    for (const action of [() => csrm.read(100), () => csrm.remove(100)]) {
      await assert.rejects(action(), (error: unknown) => error instanceof AttachmentStorageError && error.code === "STORAGE_KEY_INVALID");
    }
    assert.equal(providerLookups, before);
  }
  await csrm.remove(stored.fileId);
  await assert.rejects(csrm.remove(stored.fileId), (error: unknown) => error instanceof AttachmentStorageError && error.code === "STORAGE_FILE_MISSING");
});
