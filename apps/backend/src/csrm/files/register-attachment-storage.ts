import {
  privateStorageUploadPluginConfig,
  PrivateStorageConfigurationError,
  PRIVATE_S3_ROOT_PATH,
  PRIVATE_S3_SIGNED_URL_SECONDS,
  type PrivateStorageEnvironment,
} from "../../platform/files/config";
import { registerPrivateStorage, type PrivateStorageRegistrationStrapi, type PrivateLocalProviderFactory } from "../../platform/files/register-storage";
import { AttachmentConfigurationError } from "./attachment-config";
import { createPrivateLocalProvider } from "./private-local-provider";

/** CSRM retains its boot boundary and error vocabulary; the upload provider is shared. */
export function registerAttachmentStorage(strapi: PrivateStorageRegistrationStrapi, env: PrivateStorageEnvironment = process.env, createLocalProvider: PrivateLocalProviderFactory = createPrivateLocalProvider): void {
  attachmentConfiguration(() => registerPrivateStorage(strapi, env, createLocalProvider));
}

export const ATTACHMENT_S3_ROOT_PATH = PRIVATE_S3_ROOT_PATH;
export const ATTACHMENT_S3_SIGNED_URL_SECONDS = PRIVATE_S3_SIGNED_URL_SECONDS;

export function attachmentUploadPluginConfig(env: PrivateStorageEnvironment): Record<string, unknown> {
  return attachmentConfiguration(() => privateStorageUploadPluginConfig(env));
}

function attachmentConfiguration<T>(action: () => T): T {
  try {
    return action();
  } catch (error) {
    if (error instanceof PrivateStorageConfigurationError) throw new AttachmentConfigurationError(error.message);
    throw error;
  }
}
