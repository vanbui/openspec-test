import { readApplicationEnablement } from "../../src/platform/application-config";

export type Environment = Readonly<Record<string, string | undefined>>;

/** Pure admission; never resolves runtime code or reads a database. */
export function assertFixtureGate(env: Environment = process.env): void {
  if (env.NODE_ENV !== "development" || env.IDAMBOX_SEED_LMS !== "true") throw new Error("FIXTURE_GATE_REQUIRED");
  try {
    if (!readApplicationEnablement(env).enabled.lms) throw new Error();
  } catch { throw new Error("FIXTURE_GATE_REQUIRED"); }
}

export function assertLocalConfiguration(env: Environment = process.env): void {
  assertFixtureGate(env);
  // Explicit false prevents a subsequently loaded environment file from enabling delivery.
  if (env.DATABASE_CLIENT !== "sqlite" || env.IDAMBOX_KEYCLOAK_PROVISIONING !== "false"
    || env.IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION !== "false" || env.STRAPI_TELEMETRY_DISABLED !== "true"
    || env.IDAMBOX_MAIL_PROVIDER !== "stub") throw new Error("FIXTURE_LOCAL_CONFIGURATION_REQUIRED");
}
