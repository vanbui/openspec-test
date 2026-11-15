import assert from "node:assert/strict";
import path from "node:path";
import test, { after } from "node:test";

import { isWithinDirectory } from "../src/platform/files/config";
import { createLocalPrivateObjectTransport, createPrivateFileStorage, PrivateStorageError, type PrivateFileRepository } from "../src/platform/files/storage-port";
import { startAuthorizationHttpHarness } from "./helpers/strapi-http-harness";

// Orchestrator-owned runtime: real Strapi upload records and private local bytes; no remote object transport.
const harnessPromise = startAuthorizationHttpHarness();
after(async () => { await (await harnessPromise).close(); });

test("persisted application files round-trip through Strapi and refuse foreign/legacy keys before transport lookup", async () => {
  const harness = await harnessPromise;
  await harness.withBackendFixture(async (backend) => {
    const files = () => backend.db.query("plugin::upload.file") as unknown as PrivateFileRepository;
    const directory = harness.attachmentStorageDirectory();
    const lmsContext = { expectedApplication: "lms", kind: "local" } as const;
    const objects = createLocalPrivateObjectTransport(directory, lmsContext, 26_214_400);
    let lookups = 0;
    const lms = createPrivateFileStorage({ ...lmsContext, files, providerName: () => "local", extensions: new Set([".txt"]), transport: () => { lookups++; return objects; } });
    const csrm = harness.attachmentStorage();
    const payloads = Array.from({ length: 8 }, (_, index) => Buffer.from(`isolated file ${index}`));
    const stored = await Promise.all(payloads.map((bytes) => lms.put(bytes, { ext: ".txt", mime: "text/plain" })));
    const legacy = await csrm.put(Buffer.from("legacy CSRM bytes"), { type: "txt" });
    try {
      assert.equal(new Set(stored.map((file) => file.hash)).size, stored.length);
      for (const [index, file] of stored.entries()) {
        assert.match(file.hash, /^lms\/[0-9a-f]{32}$/);
        assert.equal((await harness.findUploadFileRecord(file.fileId))?.hash, file.hash);
        assert.deepEqual(await lms.read(file.fileId), payloads[index]);
        await assert.rejects(csrm.read(file.fileId), (error: unknown) => error instanceof Error && error.message === "STORAGE_KEY_INVALID");
        await assert.rejects(csrm.remove(file.fileId), (error: unknown) => error instanceof Error && error.message === "STORAGE_KEY_INVALID");
      }
      const before = lookups;
      await assert.rejects(lms.read(legacy.fileId), (error: unknown) => error instanceof PrivateStorageError && error.code === "STORAGE_KEY_INVALID");
      await assert.rejects(lms.remove(legacy.fileId), (error: unknown) => error instanceof PrivateStorageError && error.code === "STORAGE_KEY_INVALID");
      assert.equal(lookups, before, "foreign ownership must refuse before any local transport access");
      assert.deepEqual(await csrm.read(legacy.fileId), Buffer.from("legacy CSRM bytes"));
      assert.ok(isWithinDirectory(path.join(backend.dirs.app.root, ".tmp"), directory), "harness storage stays in the repository");
    } finally {
      for (const file of stored) { await lms.remove(file.fileId); await lms.remove(file.fileId); }
      await csrm.remove(legacy.fileId);
    }
  });
});
