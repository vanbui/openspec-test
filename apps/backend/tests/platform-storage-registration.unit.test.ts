import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { AttachmentConfigurationError } from "../src/csrm/files/attachment-config";
import { attachmentUploadPluginConfig, registerAttachmentStorage } from "../src/csrm/files/register-attachment-storage";
import { registerPrivateStorage } from "../src/platform/files/register-storage";

const APP_ROOT = path.resolve("apps/backend");
const DEVELOPMENT = { NODE_ENV: "development", CSRM_ENVIRONMENT: "development" };
const S3 = { IDAMBOX_PRIVATE_STORAGE: "s3", IDAMBOX_PRIVATE_S3_BUCKET: "private-bucket", IDAMBOX_PRIVATE_S3_KMS_KEY_ID: "alias/private-files" };

function fixture(upload: Record<string, unknown> = { provider: "local" }) {
  const extended: object[] = [];
  const roots: string[] = [];
  const contentApi = { routes: [{ method: "GET", path: "/files" }] as unknown[] };
  const provider = {
    isPrivate: () => true,
    extend(methods: object) { extended.push(methods); Object.assign(provider, methods); },
  };
  const plugin = { provider, routes: { "content-api": contentApi } };
  const strapi = {
    config: { get: (key: string) => key === "plugin::upload" ? upload : undefined },
    dirs: { app: { root: APP_ROOT }, static: { public: path.join(APP_ROOT, "site") } },
    plugin: () => plugin,
  };
  const createLocalProvider = (directory: string) => { roots.push(directory); return { isPrivate: () => true }; };
  return { strapi, plugin, provider, contentApi, extended, roots, createLocalProvider };
}

test("registration rejects a local provider whose extend silently ignores private methods", () => {
  const f = fixture();
  f.provider.isPrivate = () => false;
  f.provider.extend = () => undefined;
  assert.throws(() => registerAttachmentStorage(f.strapi, DEVELOPMENT, f.createLocalProvider), AttachmentConfigurationError);
});

test("replacement configuration through the CSRM adapter installs one shared private provider and disables public routes", () => {
  const f = fixture();
  registerAttachmentStorage(f.strapi, DEVELOPMENT, f.createLocalProvider);
  assert.deepEqual(f.roots, [path.join(APP_ROOT, ".tmp", "attachments")]);
  assert.equal(f.extended.length, 1);
  assert.equal(f.provider.isPrivate(), true);
  assert.deepEqual(f.contentApi.routes, []);
  assert.throws(() => registerPrivateStorage(f.strapi, { ...DEVELOPMENT, IDAMBOX_PRIVATE_LOCAL_DIR: "other-private" }, f.createLocalProvider), /already registered/);
  assert.equal(f.extended.length, 1);
});

test("unconfigured non-development storage remains unavailable while the upload plugin is secured", () => {
  const f = fixture();
  registerAttachmentStorage(f.strapi, { NODE_ENV: "production" }, f.createLocalProvider);
  assert.deepEqual(f.roots, [path.join(APP_ROOT, ".tmp", "attachments")]);
  assert.deepEqual(f.contentApi.routes, []);
});

test("configured local roots reach the provider double unchanged and public roots refuse before installation", () => {
  const f = fixture();
  const env = { ...DEVELOPMENT, IDAMBOX_PRIVATE_LOCAL_DIR: "var/private-files" };
  registerAttachmentStorage(f.strapi, env, f.createLocalProvider);
  assert.deepEqual(f.roots, [path.join(APP_ROOT, "var", "private-files")]);
  const refused = fixture();
  assert.throws(() => registerAttachmentStorage(refused.strapi, { ...DEVELOPMENT, IDAMBOX_PRIVATE_LOCAL_DIR: "site/files" }, refused.createLocalProvider), /IDAMBOX_PRIVATE_LOCAL_DIR/);
  assert.deepEqual(refused.extended, []);
  assert.equal(refused.contentApi.routes.length, 1);
});

// Negative fixtures only: no compatibility resolution is permitted.
const REMOVED = {
  CSRM_ATTACHMENT_STORAGE: "IDAMBOX_PRIVATE_STORAGE",
  CSRM_ATTACHMENT_LOCAL_DIR: "IDAMBOX_PRIVATE_LOCAL_DIR",
  CSRM_ATTACHMENT_S3_BUCKET: "IDAMBOX_PRIVATE_S3_BUCKET",
  CSRM_ATTACHMENT_S3_REGION: "IDAMBOX_PRIVATE_S3_REGION",
  CSRM_ATTACHMENT_S3_KMS_KEY_ID: "IDAMBOX_PRIVATE_S3_KMS_KEY_ID",
  CSRM_ATTACHMENT_S3_ENDPOINT: "IDAMBOX_PRIVATE_S3_ENDPOINT",
};

for (const [removed, replacement] of Object.entries(REMOVED)) {
  for (const [scenario, env] of Object.entries({
    alone: { [removed]: "removed-secret-sentinel" },
    empty: { [removed]: "" },
    undefined: { [removed]: undefined },
    equal: { [removed]: "equal-secret-sentinel", [replacement]: "equal-secret-sentinel" },
    different: { [removed]: "removed-secret-sentinel", [replacement]: "replacement-secret-sentinel" },
    inactive: { IDAMBOX_PRIVATE_STORAGE: removed.endsWith("LOCAL_DIR") ? "s3" : "local", [removed]: "inactive-secret-sentinel" },
  })) {
    test(`${removed}: ${scenario} refuses before any plugin access or provider installation`, () => {
      const f = fixture();
      f.strapi.config.get = () => { assert.fail("plugin configuration read before rejection"); };
      f.strapi.plugin = () => { assert.fail("plugin accessed before rejection"); };
      assert.throws(() => registerAttachmentStorage(f.strapi, { ...DEVELOPMENT, ...env }, f.createLocalProvider), {
        name: "AttachmentConfigurationError", message: `${removed} -> ${replacement}`,
      });
      assert.deepEqual(f.roots, []);
      assert.deepEqual(f.extended, []);
      assert.equal(f.contentApi.routes.length, 1);
    });
  }
}

test("legacy rejection also precedes the singleton guard", () => {
  const f = fixture();
  registerPrivateStorage(f.strapi, DEVELOPMENT, f.createLocalProvider);
  assert.throws(() => registerAttachmentStorage(f.strapi, { CSRM_ATTACHMENT_STORAGE: "secret" }, f.createLocalProvider), { message: "CSRM_ATTACHMENT_STORAGE -> IDAMBOX_PRIVATE_STORAGE" });
});

test("S3 configuration selects the existing private provider without extending it or making object requests", () => {
  const f = fixture(attachmentUploadPluginConfig(S3));
  registerAttachmentStorage(f.strapi, S3, f.createLocalProvider);
  assert.deepEqual(f.roots, []);
  assert.deepEqual(f.extended, []);
  assert.deepEqual(f.contentApi.routes, []);
});

type S3Upload = {
  provider: string;
  providerOptions: {
    baseUrl?: string;
    s3Options: { region: string; endpoint?: string; forcePathStyle?: boolean; params: { Bucket: string; ACL?: unknown; signedUrlExpires: number } };
    providerConfig: { encryption: { type: string; kmsKeyId: string } };
  };
};

const unsafeS3: Record<string, (upload: S3Upload) => void> = {
  baseUrl: (upload) => { upload.providerOptions.baseUrl = "https://secret.invalid"; },
  publicAcl: (upload) => { upload.providerOptions.s3Options.params.ACL = "public-read"; },
  missingAcl: (upload) => { delete upload.providerOptions.s3Options.params.ACL; },
  encryption: (upload) => { upload.providerOptions.providerConfig.encryption.type = "AES256"; },
  kmsKey: (upload) => { upload.providerOptions.providerConfig.encryption.kmsKeyId = "secret-wrong-key"; },
  bucket: (upload) => { upload.providerOptions.s3Options.params.Bucket = "secret-wrong-bucket"; },
  region: (upload) => { upload.providerOptions.s3Options.region = "secret-wrong-region"; },
  endpoint: (upload) => { upload.providerOptions.s3Options.endpoint = "http://secret.invalid"; },
  signing: (upload) => { upload.providerOptions.s3Options.params.signedUrlExpires = 3600; },
};

for (const [name, mutate] of Object.entries(unsafeS3)) {
  test(`registration refuses S3 ${name} gaps without revealing configuration values`, () => {
    const upload = attachmentUploadPluginConfig(S3) as S3Upload;
    mutate(upload);
    const f = fixture(upload);
    assert.throws(() => registerAttachmentStorage(f.strapi, S3, f.createLocalProvider), (error: unknown) => {
      assert.ok(error instanceof AttachmentConfigurationError);
      assert.doesNotMatch(error.message, /secret|private-bucket|alias\/private-files/);
      return true;
    });
    assert.deepEqual(f.extended, []);
  });
}

test("S3 registration accepts the real provider's isPrivate() false for an ACL-free bucket, and refuses a missing provider or incomplete options", () => {
  // @strapi/provider-upload-aws-s3: isPrivate() is params.ACL === "private"; the approved configuration sends no ACL.
  for (const isPrivate of [() => false, undefined, () => { throw new Error("secret-provider-body"); }]) {
    const f = fixture(attachmentUploadPluginConfig(S3));
    const plugin = { ...f.plugin, provider: { isPrivate } };
    registerAttachmentStorage({ ...f.strapi, plugin: () => plugin }, S3, f.createLocalProvider);
    assert.deepEqual(f.contentApi.routes, []);
  }
  const missing = fixture(attachmentUploadPluginConfig(S3));
  const withoutProvider = { ...missing.plugin, provider: undefined };
  assert.throws(() => registerAttachmentStorage({ ...missing.strapi, plugin: () => withoutProvider }, S3, missing.createLocalProvider), (error: unknown) => {
    assert.ok(error instanceof AttachmentConfigurationError);
    assert.match(error.message, /upload provider/);
    return true;
  });
  const f = fixture({ provider: "aws-s3", providerOptions: {} });
  assert.throws(() => registerAttachmentStorage(f.strapi, S3, f.createLocalProvider), /SSE-KMS/);
});

test("S3-compatible endpoints preserve path-style configuration and refuse its removal", () => {
  const env = { ...S3, IDAMBOX_PRIVATE_S3_ENDPOINT: "https://store.invalid" };
  const upload = attachmentUploadPluginConfig(env) as S3Upload;
  assert.equal(upload.providerOptions.s3Options.forcePathStyle, true);
  const f = fixture(upload);
  registerAttachmentStorage(f.strapi, env, f.createLocalProvider);
  upload.providerOptions.s3Options.forcePathStyle = false;
  const refused = fixture(upload);
  assert.throws(() => registerAttachmentStorage(refused.strapi, env, refused.createLocalProvider), /signing controls/);
});

test("unsupported or mismatched providers refuse before installation", () => {
  for (const [upload, env] of [[{ provider: "ftp" }, DEVELOPMENT], [{ provider: "local" }, S3], [attachmentUploadPluginConfig(S3), DEVELOPMENT]] as const) {
    const f = fixture(upload);
    assert.throws(() => registerAttachmentStorage(f.strapi, env, f.createLocalProvider), AttachmentConfigurationError);
    assert.deepEqual(f.extended, []);
  }
});

test("missing, frozen, throwing or ineffective route setters fail closed before local installation", () => {
  const routers = [
    {},
    Object.freeze({ routes: ["public"] }),
    { get routes() { return ["public"]; }, set routes(_value: unknown) { throw new Error("secret-plugin-error"); } },
    { get routes() { return ["public"]; }, set routes(_value: unknown) {} },
  ];
  for (const router of routers) {
    const f = fixture();
    const plugin = { ...f.plugin, routes: { "content-api": router } };
    assert.throws(() => registerAttachmentStorage({ ...f.strapi, plugin: () => plugin }, DEVELOPMENT, f.createLocalProvider), (error: unknown) => {
      assert.ok(error instanceof AttachmentConfigurationError);
      assert.doesNotMatch(error.message, /secret-plugin-error/);
      return true;
    });
    assert.deepEqual(f.extended, []);
  }
});

test("provider mutation failures are sanitized and cannot be retried", () => {
  const f = fixture();
  f.provider.extend = () => { throw new Error("secret-provider-error"); };
  assert.throws(() => registerAttachmentStorage(f.strapi, DEVELOPMENT, f.createLocalProvider), {
    message: "Private storage could not disable public routes or install its private provider.",
  });
  assert.throws(() => registerAttachmentStorage(f.strapi, DEVELOPMENT, f.createLocalProvider), /registration failed/);
  assert.deepEqual(f.contentApi.routes, []);
});

test("a nonprivate local factory result is refused before extension", () => {
  const f = fixture();
  assert.throws(() => registerAttachmentStorage(f.strapi, DEVELOPMENT, () => ({ isPrivate: () => false })), AttachmentConfigurationError);
  assert.deepEqual(f.extended, []);
});
