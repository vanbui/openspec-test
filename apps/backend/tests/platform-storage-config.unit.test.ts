import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { attachmentUploadPluginConfig } from "../src/csrm/files/register-attachment-storage";
import { isWithinDirectory, privateStorageUploadPluginConfig, readPrivateStorageConfig } from "../src/platform/files/config";

const APP_ROOT = path.resolve("apps/backend");
const OPTIONS = { appRoot: APP_ROOT, publicDirectory: path.join(APP_ROOT, "site") };
const DEVELOPMENT = { NODE_ENV: "development", CSRM_ENVIRONMENT: "development" };
const S3 = { IDAMBOX_PRIVATE_STORAGE: "s3", IDAMBOX_PRIVATE_S3_BUCKET: "private-bucket", IDAMBOX_PRIVATE_S3_KMS_KEY_ID: "alias/private-files" };

// Negative fixtures: the six removed inputs must never become compatibility readers.
const REMOVED = {
  CSRM_ATTACHMENT_STORAGE: "IDAMBOX_PRIVATE_STORAGE",
  CSRM_ATTACHMENT_LOCAL_DIR: "IDAMBOX_PRIVATE_LOCAL_DIR",
  CSRM_ATTACHMENT_S3_BUCKET: "IDAMBOX_PRIVATE_S3_BUCKET",
  CSRM_ATTACHMENT_S3_REGION: "IDAMBOX_PRIVATE_S3_REGION",
  CSRM_ATTACHMENT_S3_KMS_KEY_ID: "IDAMBOX_PRIVATE_S3_KMS_KEY_ID",
  CSRM_ATTACHMENT_S3_ENDPOINT: "IDAMBOX_PRIVATE_S3_ENDPOINT",
};

test("the CSRM plugin adapter rejects a removed storage key before choosing defaults", () => {
  assert.throws(() => attachmentUploadPluginConfig({ CSRM_ATTACHMENT_STORAGE: "" }), {
    message: "CSRM_ATTACHMENT_STORAGE -> IDAMBOX_PRIVATE_STORAGE",
  });
});

for (const [removed, replacement] of Object.entries(REMOVED)) {
  const cases = {
    alone: { [removed]: "removed-secret-sentinel" },
    empty: { [removed]: "" },
    undefined: { [removed]: undefined },
    equal: { [removed]: "equal-secret-sentinel", [replacement]: "equal-secret-sentinel" },
    different: { [removed]: "removed-secret-sentinel", [replacement]: "replacement-secret-sentinel" },
    inactive: { IDAMBOX_PRIVATE_STORAGE: removed.endsWith("LOCAL_DIR") ? "s3" : "local", [removed]: "inactive-secret-sentinel" },
  };
  for (const [scenario, env] of Object.entries(cases)) {
    test(`${removed}: ${scenario} is rejected with names only before defaults or validation`, () => {
      const input = { ...DEVELOPMENT, ...env };
      for (const action of [() => readPrivateStorageConfig(input, OPTIONS), () => privateStorageUploadPluginConfig(input), () => attachmentUploadPluginConfig(input)]) {
        assert.throws(action, { message: `${removed} -> ${replacement}` });
      }
    });
  }
}

test("only the exact development key defaults to local .tmp/attachments; scanner settings stay CSRM-owned", () => {
  assert.deepEqual(readPrivateStorageConfig({ ...DEVELOPMENT, CSRM_ATTACHMENT_SCANNER: "clamav", CSRM_CLAMAV_HOST: "host", CSRM_CLAMAV_PORT: "3310", CSRM_CLAMAV_TIMEOUT_MS: "1000" }, OPTIONS), {
    kind: "local", directory: path.join(APP_ROOT, ".tmp", "attachments"),
  });
  for (const env of [{}, { NODE_ENV: "test" }, { NODE_ENV: "development" }, { CSRM_ENVIRONMENT: "development" }, { NODE_ENV: "production", CSRM_ENVIRONMENT: "development" }]) {
    assert.equal(readPrivateStorageConfig(env, OPTIONS), null);
  }
  assert.deepEqual(privateStorageUploadPluginConfig({}), {});
  assert.deepEqual(privateStorageUploadPluginConfig({ IDAMBOX_PRIVATE_STORAGE: "local" }), {});
});

test("legacy presence is checked without reading values or development defaults", () => {
  const env = {
    get CSRM_ATTACHMENT_STORAGE(): string { throw new Error("removed value read"); },
    get IDAMBOX_PRIVATE_STORAGE(): string { throw new Error("replacement value read"); },
    get NODE_ENV(): string { throw new Error("development default read"); },
  };
  assert.throws(() => readPrivateStorageConfig(env, OPTIONS), { message: "CSRM_ATTACHMENT_STORAGE -> IDAMBOX_PRIVATE_STORAGE" });
});

test("replacement S3 settings preserve region, signing, encryption, root and provider credential chain", () => {
  assert.deepEqual(readPrivateStorageConfig(S3, OPTIONS), {
    kind: "s3", bucket: "private-bucket", kmsKeyId: "alias/private-files", region: "ap-southeast-2", endpoint: null,
  });
  assert.deepEqual(attachmentUploadPluginConfig(S3), {
    provider: "aws-s3",
    providerOptions: {
      rootPath: "csrm/attachments",
      s3Options: { region: "ap-southeast-2", params: { Bucket: "private-bucket", ACL: undefined, signedUrlExpires: 60 } },
      providerConfig: { encryption: { type: "aws:kms", kmsKeyId: "alias/private-files" } },
    },
  });
  assert.deepEqual(readPrivateStorageConfig({ ...S3, IDAMBOX_PRIVATE_S3_REGION: "ap-southeast-4", IDAMBOX_PRIVATE_S3_ENDPOINT: "https://store.invalid" }, OPTIONS), {
    kind: "s3", bucket: "private-bucket", kmsKeyId: "alias/private-files", region: "ap-southeast-4", endpoint: "https://store.invalid",
  });
});

test("malformed and incomplete explicit settings fail with bounded diagnostics", () => {
  for (const [env, name] of [
    [{ IDAMBOX_PRIVATE_STORAGE: "secret-invalid" }, "IDAMBOX_PRIVATE_STORAGE"],
    [{ ...S3, IDAMBOX_PRIVATE_S3_BUCKET: "" }, "IDAMBOX_PRIVATE_S3_BUCKET"],
    [{ ...S3, IDAMBOX_PRIVATE_S3_KMS_KEY_ID: undefined }, "IDAMBOX_PRIVATE_S3_KMS_KEY_ID"],
    [{ ...S3, IDAMBOX_PRIVATE_S3_ENDPOINT: "secret-invalid" }, "IDAMBOX_PRIVATE_S3_ENDPOINT"],
  ] as const) {
    for (const action of [() => readPrivateStorageConfig(env, OPTIONS), () => attachmentUploadPluginConfig(env)]) {
      assert.throws(action, (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.ok(error.message.includes(name));
        assert.ok(!error.message.includes("secret-invalid"));
        return true;
      });
    }
  }
});

test("http endpoints require both development settings", () => {
  for (const env of [{}, { NODE_ENV: "development" }, { CSRM_ENVIRONMENT: "development" }, { NODE_ENV: "production", CSRM_ENVIRONMENT: "development" }]) {
    assert.throws(() => readPrivateStorageConfig({ ...env, ...S3, IDAMBOX_PRIVATE_S3_ENDPOINT: "http://secret.invalid" }, OPTIONS), /IDAMBOX_PRIVATE_S3_ENDPOINT must be an https/);
  }
  assert.equal(readPrivateStorageConfig({ ...DEVELOPMENT, ...S3, IDAMBOX_PRIVATE_S3_ENDPOINT: "http://store.invalid" }, OPTIONS)?.kind, "s3");
});

test("local paths resolve from the app root and cannot enter Strapi's configured public directory", () => {
  for (const directory of ["site", "site/files", "site/../site/files", path.join(APP_ROOT, "site", "files")]) {
    assert.throws(() => readPrivateStorageConfig({ ...DEVELOPMENT, IDAMBOX_PRIVATE_LOCAL_DIR: directory }, OPTIONS), /IDAMBOX_PRIVATE_LOCAL_DIR/);
  }
  assert.deepEqual(readPrivateStorageConfig({ IDAMBOX_PRIVATE_STORAGE: "local", IDAMBOX_PRIVATE_LOCAL_DIR: "site-private" }, OPTIONS), { kind: "local", directory: path.join(APP_ROOT, "site-private") });
  assert.equal(isWithinDirectory("C:\\app\\public", "c:\\APP\\PUBLIC\\files", "win32"), true);
  assert.equal(isWithinDirectory("/app/public", "/app/PUBLIC/files", "darwin"), true);
  assert.equal(isWithinDirectory("/app/public", "/app/PUBLIC/files", "linux"), false);
  assert.equal(isWithinDirectory("/app/public", "/app/public-private", "linux"), false);
});
