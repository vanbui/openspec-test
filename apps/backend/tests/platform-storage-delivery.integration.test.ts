import assert from "node:assert/strict";
import path from "node:path";
import test, { after } from "node:test";

import { attachmentsPath, refusalOf } from "./helpers/attachment-http";
import { startAuthorizationHttpHarness } from "./helpers/strapi-http-harness";
import { createPrivateFileStorage, type PrivateFileRepository } from "../src/platform/files/storage-port";
import { createSignedPrivateReader } from "../src/platform/files/send-stored-file";

// Orchestrator-owned Strapi runtime. Remote reads use injected doubles only; never run as a unit test.
const harnessPromise = startAuthorizationHttpHarness();
after(async () => { await (await harnessPromise).close(); });

test("CSRM controller preserves downloads, scope and scan refusals, and refuses an LMS file before provider lookup", async () => {
  const harness = await harnessPromise;
  const requestId = await harness.createAssessmentRequestFixture({ requestNumber: "PLATFORM-DELIVERY-001", title: "Private delivery", requestStatus: "draft", requestor: "owner" });
  const [attachmentId] = await harness.seedRequestAttachments(requestId, 1);
  assert.ok(attachmentId);
  const contentPath = `${attachmentsPath(requestId)}/${encodeURIComponent(attachmentId)}/content`;
  const original = Buffer.from(`Seeded attachment 1 on ${requestId}.`);
  const response = await harness.request({ path: contentPath, identity: harness.identities.owner });
  assert.equal(response.status, 200);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), original);
  assert.equal(response.headers.get("content-disposition"), `attachment; filename="seeded-1.txt"; filename*=UTF-8''seeded-1.txt`);
  assert.equal(response.headers.get("content-type"), "text/plain");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("content-security-policy"), "default-src 'none'; sandbox");

  await harness.withBackendFixture(async (backend) => {
    const upload = backend.plugin("upload") as unknown as { provider: Record<string, unknown> };
    const descriptor = Object.getOwnPropertyDescriptor(upload, "provider");
    // Strapi's upload plugin reads the provider whenever a media field is populated (to sign private URLs), so only
    // the methods that move bytes are counted: none may run for a refused or foreign file.
    const original = upload.provider;
    const byteMethods = new Set(["upload", "uploadStream", "replace", "replaceStream", "delete"]);
    let providerLookups = 0;
    const counted = new Proxy(original, { get(target, property, receiver) {
      const value = Reflect.get(target, property, receiver);
      if (typeof property === "string" && byteMethods.has(property) && typeof value === "function") {
        return (...args: unknown[]) => { providerLookups++; return (value as (...rest: unknown[]) => unknown).apply(target, args); };
      }
      return value;
    } });
    Object.defineProperty(upload, "provider", { configurable: true, get: () => counted });
    try {
      const denied = await harness.request({ path: contentPath, identity: harness.identities.otherRequestor });
      assert.equal(denied.status, 404);
      await denied.arrayBuffer();
      for (const [scanStatus, reason] of [["pending", "ATTACHMENT_QUARANTINED"], ["blocked", "ATTACHMENT_BLOCKED"]] as const) {
        await harness.updateFixtureDocument("api::csrm-request-attachment.csrm-request-attachment", attachmentId, { scanStatus });
        const refused = await harness.request({ path: contentPath, identity: harness.identities.owner });
        assert.equal(refused.status, 409);
        assert.equal((await refusalOf(refused)).reason, reason);
      }
      await harness.updateFixtureDocument("api::csrm-request-attachment.csrm-request-attachment", attachmentId, { scanStatus: "clean" });
      const files = () => backend.db.query("plugin::upload.file") as unknown as PrivateFileRepository;
      let signedReads = 0;
      let httpReads = 0;
      const read = createSignedPrivateReader({ expectedApplication: "lms", kind: "s3",
        getSignedUrl: async () => { signedReads++; return { url: "https://objects.invalid/?X-Amz-Signature=private" }; },
        http: async () => { httpReads++; return new Response("foreign LMS bytes"); },
      });
      const lms = createPrivateFileStorage({ expectedApplication: "lms", kind: "s3", files, extensions: new Set([".txt"]), providerName: () => "double",
        transport: () => ({ put: async () => undefined, remove: async () => undefined, read }),
      });
      const foreign = await lms.put(Buffer.from("foreign LMS bytes"), { ext: ".txt", mime: "text/plain" });
      try {
        await harness.updateFixtureDocument("api::csrm-request-attachment.csrm-request-attachment", attachmentId, { file: foreign.fileId });
        const refused = await harness.request({ path: contentPath, identity: harness.identities.owner });
        assert.equal(refused.status, 409);
        assert.equal((await refusalOf(refused)).reason, "ATTACHMENT_INTEGRITY_FAILED");
        assert.equal(providerLookups, 0);
        assert.equal(signedReads, 0);
        assert.equal(httpReads, 0);
      } finally { await lms.remove(foreign.fileId); }
    } finally {
      if (descriptor) Object.defineProperty(upload, "provider", descriptor);
      else Reflect.deleteProperty(upload, "provider");
    }
  });
});

test("persisted LMS delivery reads only its own namespace through the signed provider double", async () => {
  const harness = await harnessPromise;
  await harness.withBackendFixture(async (backend) => {
    // Load the same compiled module tree used by the mounted backend.
    const { createPrivateFileDelivery } = require(path.join(backend.dirs.app.root, "dist/src/platform/files/send-stored-file.js")) as typeof import("../src/platform/files/send-stored-file");
    const { createHash } = await import("node:crypto");
    const bytes = Buffer.from("private LMS delivery double");
    let calls = 0;
    const read = createSignedPrivateReader({ expectedApplication: "lms", kind: "s3",
      getSignedUrl: async (_record, _key, ttl) => { assert.equal(ttl, 60); return { url: "https://objects.invalid/?X-Amz-Signature=private" }; },
      http: async (_url, options) => { calls++; assert.equal(options.redirect, "error"); return new Response(bytes); },
    });
    const options = { expectedApplication: "lms", kind: "s3", extensions: new Set([".txt"]), providerName: () => "double",
      files: () => backend.db.query("plugin::upload.file") as unknown as PrivateFileRepository,
      transport: () => ({ put: async () => undefined, remove: async () => undefined, read }),
    } as const;
    const storage = createPrivateFileStorage(options);
    const stored = await storage.put(bytes, { ext: ".txt", mime: "text/plain" });
    const legacy = await harness.attachmentStorage().put(bytes, { type: "txt" });
    const delivery = createPrivateFileDelivery(options);
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    try {
      assert.deepEqual(await delivery.readVerifiedStoredFile({ fileId: stored.fileId, sha256 }), { bytes });
      assert.equal(calls, 1);
      assert.deepEqual(await delivery.readVerifiedStoredFile({ fileId: legacy.fileId, sha256 }), { failure: "integrity" });
      assert.equal(calls, 1);
    } finally { await storage.remove(stored.fileId); await harness.attachmentStorage().remove(legacy.fileId); }
  });
});
