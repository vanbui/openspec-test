import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";

import { privateStorageUploadPluginConfig } from "../src/platform/files/config";
import { registerPrivateStorage } from "../src/platform/files/register-storage";
import { createPrivateFileDelivery, createSignedPrivateReader, contentDispositionFor, sendStoredFile, PRIVATE_READ_MAX_BYTES, PRIVATE_READ_TIMEOUT_MS } from "../src/platform/files/send-stored-file";
import { PrivateStorageError } from "../src/platform/files/storage-port";

const context = { expectedApplication: "lms", kind: "s3" } as const;
const record = { hash: `lms/files/${"a".repeat(32)}`, ext: ".txt" };
const key = `${record.hash}.txt`;
const signed = "https://objects.invalid/private?X-Amz-Signature=private";
const bytes = Buffer.from("private bytes");
const digest = createHash("sha256").update(bytes).digest("hex");
const refusal = (code: string) => (error: unknown) => error instanceof PrivateStorageError && error.code === code && error.message === code;

function reader(http: Parameters<typeof createSignedPrivateReader>[0]["http"], url: unknown = signed) {
  return createSignedPrivateReader({ ...context, getSignedUrl: async (_record, objectKey, ttl) => {
    assert.equal(objectKey, key);
    assert.equal(ttl, 60);
    return { url };
  }, http });
}

test("private S3 registration retains no ACL, SSE-KMS, 60 second signing and disabled public routes", () => {
  const env = { IDAMBOX_PRIVATE_STORAGE: "s3", IDAMBOX_PRIVATE_S3_BUCKET: "private-test", IDAMBOX_PRIVATE_S3_KMS_KEY_ID: "alias/private-test" };
  const config = privateStorageUploadPluginConfig(env);
  assert.deepEqual(config, {
    provider: "aws-s3", providerOptions: {
      rootPath: "csrm/attachments",
      s3Options: { region: "ap-southeast-2", params: { Bucket: "private-test", ACL: undefined, signedUrlExpires: 60 } },
      providerConfig: { encryption: { type: "aws:kms", kmsKeyId: "alias/private-test" } },
    },
  });
  const routes = { routes: ["public upload"] };
  const plugin = { provider: {}, routes: { "content-api": routes } };
  registerPrivateStorage({ dirs: { app: { root: process.cwd() } }, config: { get: () => config }, plugin: () => plugin }, env);
  assert.deepEqual(routes.routes, []);
  for (const mutate of [
    (value: Record<string, unknown>) => { value.providerOptions = { baseUrl: "https://public.invalid" }; },
    (value: Record<string, unknown>) => { value.providerOptions = {}; },
  ]) {
    const invalid = privateStorageUploadPluginConfig(env);
    mutate(invalid);
    assert.throws(() => registerPrivateStorage({ dirs: { app: { root: process.cwd() } }, config: { get: () => invalid }, plugin: () => plugin }, env));
  }
});

test("namespace and signed HTTPS validation refuse before HTTP or signing foreign keys", async () => {
  let calls = 0;
  const http = async () => { calls++; return new Response(bytes); };
  for (const url of [null, "invalid", "https://objects.invalid/private", "https://objects.invalid/?X-Amz-Signature="]) {
    await assert.rejects(reader(http, url)(record, key), refusal("STORAGE_URL_UNSIGNED"));
  }
  await assert.rejects(reader(http, "http://objects.invalid/?X-Amz-Signature=private")(record, key), refusal("STORAGE_URL_INSECURE"));
  let signing = 0;
  const read = createSignedPrivateReader({ ...context, getSignedUrl: async () => { signing++; return { url: signed }; }, http });
  await assert.rejects(read({ hash: `csrm_${"a".repeat(32)}`, ext: ".txt" }, key), refusal("STORAGE_KEY_INVALID"));
  await assert.rejects(read(record, "foreign.txt"), refusal("STORAGE_KEY_INVALID"));
  assert.equal(signing, 0);
  assert.equal(calls, 0);
});

test("server read supplies redirect refusal and a signal and returns exact bytes", async () => {
  const read = reader(async (url, options) => {
    assert.equal(url.href, signed);
    assert.equal(options.redirect, "error");
    assert.equal(options.signal.aborted, false);
    return new Response(bytes);
  });
  assert.deepEqual(await read(record, key), bytes);
});

test("redirect, absent body, declared overflow, streamed overflow and provider failures are closed", async () => {
  let cancelled = 0;
  const responses = [
    new Response(null, { status: 200 }),
    new Response(bytes, { status: 302, headers: { location: "https://foreign.invalid" } }),
    new Response(bytes, { headers: { "content-length": String(PRIVATE_READ_MAX_BYTES + 1) } }),
    new Response(bytes, { headers: { "content-length": "invalid" } }),
    new Response(new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(Buffer.alloc(PRIVATE_READ_MAX_BYTES)); controller.enqueue(Buffer.from("overflow")); },
      cancel() { cancelled++; },
    })),
    new Response(new ReadableStream<Uint8Array>({ start(controller) { controller.error(new Error("private provider detail")); } })),
  ];
  for (const response of responses) await assert.rejects(reader(async () => response)(record, key), refusal("STORAGE_READ_FAILED"));
  assert.equal(cancelled, 1);
  await assert.rejects(reader(async () => { throw new Error(signed); })(record, key), refusal("STORAGE_READ_FAILED"));
  assert.equal(PRIVATE_READ_MAX_BYTES, 26_214_400);
  assert.equal(PRIVATE_READ_TIMEOUT_MS, 60_000);
  assert.equal((await reader(async () => new Response(Buffer.alloc(PRIVATE_READ_MAX_BYTES)))(record, key)).length, PRIVATE_READ_MAX_BYTES);
});

test("the 60000 ms deadline bounds signing, HTTP and stream stalls even if cancellation is ignored", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  for (const phase of ["signing", "http", "body"]) {
    let signal: AbortSignal | undefined;
    let cancelled = 0;
    const read = createSignedPrivateReader({ ...context,
      getSignedUrl: async () => phase === "signing" ? new Promise(() => undefined) : { url: signed },
      http: async (_url, options) => {
        signal = options.signal;
        if (phase === "http") return new Promise(() => undefined);
        return new Response(new ReadableStream<Uint8Array>({ cancel() { cancelled++; } }));
      },
    });
    const pending = read(record, key);
    const rejected = assert.rejects(pending, refusal("STORAGE_READ_FAILED"));
    for (let index = 0; index < 8; index++) await Promise.resolve();
    t.mock.timers.tick(59_999);
    assert.equal(signal?.aborted ?? false, false);
    t.mock.timers.tick(1);
    await rejected;
    if (signal) assert.equal(signal.aborted, true);
    if (phase === "body") assert.equal(cancelled, 1);
  }
});

test("trusted delivery checks ownership before provider lookup and verifies digest before sending", async () => {
  let hash = record.hash;
  let lookups = 0;
  const delivery = createPrivateFileDelivery({ ...context, extensions: new Set([".txt"]), providerName: () => "double",
    files: () => ({ create: async () => ({ id: 1 }), delete: async () => undefined, findOne: async () => ({ ...record, hash }) }),
    transport: () => { lookups++; return { put: async () => undefined, remove: async () => undefined, read: async () => bytes }; },
  });
  hash = `csrm_${"a".repeat(32)}`;
  assert.deepEqual(await delivery.readVerifiedStoredFile({ fileId: 1, sha256: digest }), { failure: "integrity" });
  assert.equal(lookups, 0);
  hash = record.hash;
  assert.deepEqual(await delivery.readVerifiedStoredFile({ fileId: 1, sha256: digest }), { bytes });
  for (const sha256 of ["invalid", "0".repeat(64), null]) assert.deepEqual(await delivery.readVerifiedStoredFile({ fileId: 1, sha256 }), { failure: "integrity" });
  assert.deepEqual(await delivery.readVerifiedStoredFile({ fileId: null, sha256: digest }), { failure: "missing" });
});

test("shared sender preserves CSRM filename encoding and every response header byte for byte", () => {
  const headers: Array<[string, string]> = [];
  const ctx = { set: (field: string, value: string) => { headers.push([field, value]); }, body: undefined as unknown };
  const fileName = "caf\u00e9 \"(')*.txt";
  sendStoredFile(ctx, { fileName, mediaType: "text/plain", bytes });
  assert.equal(contentDispositionFor(fileName), `attachment; filename="caf_ _(')*.txt"; filename*=UTF-8''caf%C3%A9%20%22%28%27%29%2A.txt`);
  assert.deepEqual(headers, [
    ["Content-Disposition", contentDispositionFor(fileName)], ["X-Content-Type-Options", "nosniff"],
    ["Cache-Control", "no-store"], ["Content-Security-Policy", "default-src 'none'; sandbox"], ["Content-Type", "text/plain"],
  ]);
  assert.equal(ctx.body, bytes);
});
