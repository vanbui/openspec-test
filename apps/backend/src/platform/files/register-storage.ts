import path from "node:path";

import { createPrivateLocalProvider } from "../../csrm/files/private-local-provider";
import { PRIVATE_DEFAULT_LOCAL_DIR, PRIVATE_S3_SIGNED_URL_SECONDS, PrivateStorageConfigurationError, readPrivateStorageConfig, rejectRemovedStorageSettings, type PrivateStorageEnvironment } from "./config";

export type PrivateStorageRegistrationStrapi = {
  readonly config: { get: (key: string) => unknown };
  readonly dirs: { readonly app: { readonly root: string }; readonly static?: { readonly public?: string } };
  plugin(name: string): unknown;
};

export type PrivateLocalProviderFactory = (directory: string) => { isPrivate(): boolean };
type UploadPlugin = {
  provider?: { extend?: (methods: object) => unknown; isPrivate?: () => boolean };
  routes?: { "content-api"?: { routes?: unknown } };
};
type UploadConfig = {
  provider?: string;
  providerOptions?: {
    baseUrl?: unknown;
    s3Options?: { region?: unknown; endpoint?: unknown; forcePathStyle?: unknown; params?: { Bucket?: unknown; ACL?: unknown; signedUrlExpires?: unknown } };
    providerConfig?: { encryption?: { type?: unknown; kmsKeyId?: unknown } };
  };
};

// A failed installation is not retryable: partially mutated plugins must never serve requests.
const registrations = new WeakMap<PrivateStorageRegistrationStrapi, "installing" | "installed" | "failed">();

export function registerPrivateStorage(strapi: PrivateStorageRegistrationStrapi, env: PrivateStorageEnvironment, createLocalProvider: PrivateLocalProviderFactory = createPrivateLocalProvider): void {
  rejectRemovedStorageSettings(env);
  const appRoot = strapi.dirs.app.root;
  // Validate before inspecting the plugin, defaults, or a previous singleton installation.
  const storage = readPrivateStorageConfig(env, { appRoot, publicDirectory: strapi.dirs.static?.public ?? path.resolve(appRoot, "public") });
  if (registrations.has(strapi)) throw new PrivateStorageConfigurationError("Private storage is already registered or registration failed.");
  const config = (strapi.config.get("plugin::upload") ?? {}) as UploadConfig;
  const providerName = (config.provider || "local").toLowerCase();
  const plugin = strapi.plugin("upload") as UploadPlugin | undefined;
  const contentApi = plugin?.routes?.["content-api"];
  if (!contentApi || !("routes" in contentApi)) throw new PrivateStorageConfigurationError("Private storage could not unmount upload content-API routes.");
  if (providerName !== "local" && providerName !== "aws-s3") throw new PrivateStorageConfigurationError("Private storage supports only local and aws-s3 upload providers.");
  if ((storage?.kind === "s3" && providerName !== "aws-s3") || (storage?.kind === "local" && providerName !== "local")) {
    throw new PrivateStorageConfigurationError("Private storage and upload provider selections disagree.");
  }
  const provider = plugin?.provider;
  if (providerName === "aws-s3") {
    const options = config.providerOptions;
    if (options?.baseUrl !== undefined && options.baseUrl !== null && options.baseUrl !== "") throw new PrivateStorageConfigurationError("Private storage refuses an upload baseUrl.");
    const s3 = options?.s3Options;
    const params = s3?.params;
    const encryption = options?.providerConfig?.encryption;
    // The aws-s3 provider's isPrivate() is ACL === "private", which an ACL-disabled bucket refuses, so privacy is
    // proven by the configuration itself: no ACL header, no baseUrl, SSE-KMS and short signed reads.
    if (storage?.kind !== "s3" || !provider
      || !params || !("ACL" in params) || params.ACL !== undefined
      || params.Bucket !== storage.bucket || params.signedUrlExpires !== PRIVATE_S3_SIGNED_URL_SECONDS
      || encryption?.type !== "aws:kms" || encryption.kmsKeyId !== storage.kmsKeyId
      || s3?.region !== storage.region || (s3.endpoint ?? null) !== storage.endpoint
      || (storage.endpoint !== null && s3.forcePathStyle !== true)) {
      throw new PrivateStorageConfigurationError("Private S3 storage requires an upload provider, no ACL header, configured bucket, SSE-KMS encryption and signing controls.");
    }
  } else if (typeof provider?.extend !== "function") {
    throw new PrivateStorageConfigurationError("Private storage could not extend the local upload provider.");
  }
  registrations.set(strapi, "installing");
  try {
    contentApi.routes = [];
    if (!Array.isArray(contentApi.routes) || contentApi.routes.length !== 0) throw new Error();
    if (providerName === "local") {
      const local = createLocalProvider(storage?.kind === "local" ? storage.directory : path.resolve(appRoot, PRIVATE_DEFAULT_LOCAL_DIR));
      if (local.isPrivate() !== true) throw new Error();
      provider!.extend!(local);
      if (provider?.isPrivate?.() !== true) throw new Error();
    }
    if (!Array.isArray(contentApi.routes) || contentApi.routes.length !== 0) throw new Error();
    registrations.set(strapi, "installed");
  } catch {
    registrations.set(strapi, "failed");
    throw new PrivateStorageConfigurationError("Private storage could not disable public routes or install its private provider.");
  }
}
