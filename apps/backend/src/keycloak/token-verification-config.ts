/*
 * Keycloak access-token verification is off unless
 * IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION=true (docs/adr/0004). While off, nothing
 * but the flag is read. While on, every value is required and a gap stops the
 * boot. As with provisioning (config.ts), messages name the variable only and
 * never echo a value.
 */
export type HumanApplication = "csrm" | "lms";

export type KeycloakTokenVerificationConfig = {
  /** The realm issuer exactly as Keycloak writes it into `iss`, without a trailing slash. */
  issuer: string;
  /** The CSRM OIDC client: required in `aud` and equal to `azp`. */
  clientId: string;
  requestTimeoutMs: number;
  clientIds?: string[];
  clientApplications?: Record<string, HumanApplication>;
};

export class KeycloakTokenVerificationConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KeycloakTokenVerificationConfigurationError";
  }
}

export const TOKEN_VERIFICATION_FLAG = "IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION";
export const DEFAULT_JWKS_TIMEOUT_MS = 5000;

type Environment = Record<string, string | undefined>;

export function isKeycloakTokenVerificationEnabled(env: Environment = process.env): boolean {
  const value = (env[TOKEN_VERIFICATION_FLAG] ?? "").trim().toLowerCase();
  if (value === "" || value === "false") return false;
  if (value === "true") return true;
  throw new KeycloakTokenVerificationConfigurationError(`${TOKEN_VERIFICATION_FLAG} must be "true" or "false".`);
}

function requireValue(env: Environment, key: string): string {
  const value = env[key]?.trim();
  if (!value) {
    throw new KeycloakTokenVerificationConfigurationError(`${TOKEN_VERIFICATION_FLAG} is true but ${key} is not configured.`);
  }
  return value;
}

/*
 * A production Strapi only trusts an https issuer: its JWKS is the root of every
 * identity decision, so it must not be fetched over plain HTTP.
 */
function parseIssuer(value: string, env: Environment): string {
  const invalid = "KEYCLOAK_ISSUER must be an absolute http(s) URL with no credentials, query or fragment.";
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new KeycloakTokenVerificationConfigurationError(invalid);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new KeycloakTokenVerificationConfigurationError(invalid);
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new KeycloakTokenVerificationConfigurationError(invalid);
  }
  if (env.NODE_ENV === "production" && url.protocol !== "https:") {
    throw new KeycloakTokenVerificationConfigurationError("KEYCLOAK_ISSUER must use https:// in production.");
  }
  return url.href.replace(/\/+$/, "");
}

function parseTimeout(value: string | undefined): number {
  if (value === undefined || value.trim() === "") return DEFAULT_JWKS_TIMEOUT_MS;
  const timeout = Number(value);
  if (!Number.isInteger(timeout) || timeout <= 0) {
    throw new KeycloakTokenVerificationConfigurationError("KEYCLOAK_REQUEST_TIMEOUT_MS must be a positive integer.");
  }
  return timeout;
}

/** Returns null when verification is disabled; throws when it is enabled but incomplete. */
export function readKeycloakTokenVerificationConfig(
  env: Environment = process.env,
  warn: (message: string) => void = console.warn,
): KeycloakTokenVerificationConfig | null {
  if (!isKeycloakTokenVerificationEnabled(env)) return null;

  const issuer = parseIssuer(requireValue(env, "KEYCLOAK_ISSUER"), env);
  const requestTimeoutMs = parseTimeout(env.KEYCLOAK_REQUEST_TIMEOUT_MS);
  const listKey = "KEYCLOAK_TOKEN_CLIENT_IDS";
  const mappingKey = "KEYCLOAK_TOKEN_CLIENT_APPLICATIONS";
  const legacyKey = "KEYCLOAK_TOKEN_CLIENT_ID";
  const invalid = (key: string): never => {
    throw new KeycloakTokenVerificationConfigurationError(`${key} is invalid.`);
  };
  if (env[listKey] === undefined) {
    if (env[mappingKey] !== undefined) invalid(mappingKey);
    return { issuer, clientId: requireValue(env, legacyKey), requestTimeoutMs };
  }
  const clientIds = env[listKey]!.split(",").map((entry) => entry.trim());
  if (clientIds.some((id) => !/^[A-Za-z0-9._-]{1,255}$/.test(id)) || new Set(clientIds).size !== clientIds.length) {
    invalid(listKey);
  }
  let mapping: unknown;
  try { mapping = JSON.parse(requireValue(env, mappingKey)); } catch { invalid(mappingKey); }
  if (typeof mapping !== "object" || mapping === null || Array.isArray(mapping) || Object.getPrototypeOf(mapping) !== Object.prototype) {
    invalid(mappingKey);
  }
  const entries = Object.entries(mapping as Record<string, unknown>);
  if (entries.length !== clientIds.length || entries.some(([id, app]) => !clientIds.includes(id) || (app !== "csrm" && app !== "lms"))) {
    invalid(mappingKey);
  }
  if (env[legacyKey] !== undefined) {
    if (!clientIds.includes(env[legacyKey]!.trim())) invalid(legacyKey);
    warn("KEYCLOAK_TOKEN_CLIENT_ID is deprecated when KEYCLOAK_TOKEN_CLIENT_IDS is configured.");
  }
  return {
    issuer, requestTimeoutMs, clientId: clientIds[0], clientIds,
    clientApplications: Object.fromEntries(entries) as Record<string, HumanApplication>,
  };
}
