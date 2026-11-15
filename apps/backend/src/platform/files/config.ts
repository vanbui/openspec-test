import path from "node:path";

export type PrivateStorageEnvironment = Readonly<Record<string, string | undefined>>;
export type PrivateStorageConfig =
  | { readonly kind: "local"; readonly directory: string }
  | { readonly kind: "s3"; readonly bucket: string; readonly region: string; readonly kmsKeyId: string; readonly endpoint: string | null };

export class PrivateStorageConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PrivateStorageConfigurationError";
  }
}

export const PRIVATE_DEFAULT_LOCAL_DIR = ".tmp/attachments";
export const PRIVATE_DEFAULT_S3_REGION = "ap-southeast-2";

/** Removed inputs are rejection-only: never read their values or resolve a fallback. */
const REMOVED_STORAGE_SETTINGS = Object.freeze({
  CSRM_ATTACHMENT_STORAGE: "IDAMBOX_PRIVATE_STORAGE",
  CSRM_ATTACHMENT_LOCAL_DIR: "IDAMBOX_PRIVATE_LOCAL_DIR",
  CSRM_ATTACHMENT_S3_BUCKET: "IDAMBOX_PRIVATE_S3_BUCKET",
  CSRM_ATTACHMENT_S3_REGION: "IDAMBOX_PRIVATE_S3_REGION",
  CSRM_ATTACHMENT_S3_KMS_KEY_ID: "IDAMBOX_PRIVATE_S3_KMS_KEY_ID",
  CSRM_ATTACHMENT_S3_ENDPOINT: "IDAMBOX_PRIVATE_S3_ENDPOINT",
});

export function rejectRemovedStorageSettings(env: PrivateStorageEnvironment): void {
  for (const [removed, replacement] of Object.entries(REMOVED_STORAGE_SETTINGS)) {
    if (removed in env) throw new PrivateStorageConfigurationError(`${removed} -> ${replacement}`);
  }
}

function setting(env: PrivateStorageEnvironment, name: string): string | null {
  return env[name]?.trim() || null;
}

function required(env: PrivateStorageEnvironment, name: string): string {
  const value = setting(env, name);
  if (value === null) throw new PrivateStorageConfigurationError(`IDAMBOX_PRIVATE_STORAGE=s3 requires ${name}.`);
  return value;
}

/** Compare using the host's path and case rules, including Strapi's configured public folder. */
export function isWithinDirectory(parent: string, candidate: string, platform: NodeJS.Platform = process.platform): boolean {
  const paths = platform === "win32" ? path.win32 : path.posix;
  const fold = platform === "win32" || platform === "darwin" ? (value: string) => value.toLowerCase() : (value: string) => value;
  const relative = paths.relative(fold(parent), fold(candidate));
  return relative === "" || (relative !== ".." && !relative.startsWith(`..${paths.sep}`) && !paths.isAbsolute(relative));
}

export function readPrivateStorageConfig(env: PrivateStorageEnvironment, options: { readonly appRoot: string; readonly publicDirectory: string }): PrivateStorageConfig | null {
  rejectRemovedStorageSettings(env);
  const development = env.NODE_ENV === "development" && env.CSRM_ENVIRONMENT === "development";
  const kind = setting(env, "IDAMBOX_PRIVATE_STORAGE") ?? (development ? "local" : null);
  if (kind === null) return null;
  if (kind === "local") {
    const directory = path.resolve(options.appRoot, setting(env, "IDAMBOX_PRIVATE_LOCAL_DIR") ?? PRIVATE_DEFAULT_LOCAL_DIR);
    if (isWithinDirectory(path.resolve(options.appRoot, options.publicDirectory), directory)) {
      throw new PrivateStorageConfigurationError("IDAMBOX_PRIVATE_LOCAL_DIR must not be inside Strapi's public folder (strapi.dirs.static.public).");
    }
    return { kind, directory };
  }
  if (kind !== "s3") throw new PrivateStorageConfigurationError("IDAMBOX_PRIVATE_STORAGE must be local or s3.");
  const bucket = required(env, "IDAMBOX_PRIVATE_S3_BUCKET");
  const kmsKeyId = required(env, "IDAMBOX_PRIVATE_S3_KMS_KEY_ID");
  const region = setting(env, "IDAMBOX_PRIVATE_S3_REGION") ?? PRIVATE_DEFAULT_S3_REGION;
  const endpoint = setting(env, "IDAMBOX_PRIVATE_S3_ENDPOINT");
  if (endpoint !== null) {
    let protocol: string;
    try { protocol = new URL(endpoint).protocol; } catch { protocol = ""; }
    if (protocol !== "https:" && !(protocol === "http:" && development)) {
      throw new PrivateStorageConfigurationError("IDAMBOX_PRIVATE_S3_ENDPOINT must be an https URL; http requires NODE_ENV and CSRM_ENVIRONMENT both development.");
    }
  }
  return { kind, bucket, region, kmsKeyId, endpoint };
}

/** Retain existing object roots and signing controls; credentials use the provider's existing chain. */
export const PRIVATE_S3_ROOT_PATH = "csrm/attachments";
export const PRIVATE_S3_SIGNED_URL_SECONDS = 60;

export function privateStorageUploadPluginConfig(env: PrivateStorageEnvironment): Record<string, unknown> {
  // Local paths are validated at registration, when Strapi supplies its configured public folder.
  rejectRemovedStorageSettings(env);
  const kind = setting(env, "IDAMBOX_PRIVATE_STORAGE");
  if (kind !== "s3") {
    if (kind !== null && kind !== "local") throw new PrivateStorageConfigurationError("IDAMBOX_PRIVATE_STORAGE must be local or s3.");
    return {};
  }
  const storage = readPrivateStorageConfig(env, { appRoot: ".", publicDirectory: "public" });
  if (storage?.kind !== "s3") return {};
  return {
    provider: "aws-s3",
    providerOptions: {
      rootPath: PRIVATE_S3_ROOT_PATH,
      s3Options: {
        region: storage.region,
        ...(storage.endpoint ? { endpoint: storage.endpoint, forcePathStyle: true } : {}),
        params: { Bucket: storage.bucket, ACL: undefined, signedUrlExpires: PRIVATE_S3_SIGNED_URL_SECONDS },
      },
      providerConfig: { encryption: { type: "aws:kms", kmsKeyId: storage.kmsKeyId } },
    },
  };
}
