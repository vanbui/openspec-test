import { join } from "node:path";

import { readMailConfig, type MailEnvironment } from "../../platform/mailer/config";
import { isMailbox, type EmailContext, type EmailTransport } from "../../platform/mailer/contracts";

/*
 * csrm's email mode (Phase 20 D-28 as amended 2026-11-23; ruling 4 (A); record 2, "Email" and "Settings").
 *
 * An adapter over the shared mailer, never a second mail path: csrm reads the mailer's settings only through its
 * readMailConfig, names no mail setting itself and adds none. The mode decides whether a reminder email may leave:
 * - capture: the development identity, NODE_ENV development and the mailer's stub provider. A csrm transport named
 *   `stub` (createMailer matches a transport to the provider) writes each message under the backend's runtime root,
 *   `.tmp/mail` (ruling 7: derived, no setting). Nothing leaves the machine.
 * - send: outside development and tests, the mailer's resend provider with no MAIL_NOT_CONFIGURED, a sender, and an
 *   https CSRM_WEB_PUBLIC_ORIGIN for the links. The mailer's own Resend transport sends.
 * - none, unavailable as not-configured, otherwise: no provider outside development and tests (the application
 *   runs, and deliveries record skipped), stub without the development identity (a simulated send is never recorded
 *   as sent), any provider under NODE_ENV development or test without the development identity, resend under the
 *   development identity, and send without a web origin or a sender. Under NODE_ENV test with no provider set, the
 *   mailer's own stub default is none, so the Strapi harness boots (20-01 executor decision 7).
 * An invalid CSRM_WEB_PUBLIC_ORIGIN fails boot, naming the setting and never its value (Phase 14 D-15's posture).
 *
 * The boot checks of the pilot's ruling on RC2-B1 (20-15), run only on CSRM-enabled boots (readCsrmReminderSettings):
 * - an invalid mail setting fails boot naming the variable, never its value: an IDAMBOX_MAIL_PROVIDER other than stub
 *   or resend, and an IDAMBOX_MAIL_FROM that is not one mailbox;
 * - with no provider configured outside development and tests, the application runs in mode none, and register()
 *   logs the one warning csrmEmailBootWarning gives, naming the missing setting and no value;
 * - a stub provider outside development and tests (MAIL_CAPTURE_NOT_ALLOWED) is mode none with that one warning, not a
 *   boot failure: executor decision 20-15-1, confirmed by the operator on 2026-11-30 (option (a); record 2's dated
 *   amendment of 2026-12-03), because the committed Compose stack (docker/docker-compose.yaml) runs the production image
 *   with the stub for lms's simulated mail and CSRM enabled. A simulated send is never recorded as sent either way.
 *
 * Pure: the caller passes the environment, the development identity and the backend's root directory.
 */

export const CSRM_WEB_PUBLIC_ORIGIN_SETTING = "CSRM_WEB_PUBLIC_ORIGIN";
/** The web's origin under the development identity when CSRM_WEB_PUBLIC_ORIGIN is unset. */
export const CSRM_DEVELOPMENT_WEB_ORIGIN = "http://localhost:3000";
/** The capture mailbox's sender when the mailer has none: a valid mailbox on a reserved test domain. */
export const CSRM_CAPTURE_FROM = "CSRM <no-reply@csrm.example.test>";
/** The context of every csrm send through the shared mailer. */
export const CSRM_MAIL_CONTEXT: EmailContext = Object.freeze({ application: "csrm" });

export type CsrmEmailMode = "capture" | "send" | "none";

export type CsrmEmailConfig = Readonly<{
  mode: CsrmEmailMode;
  /** The capture directory, in capture mode only. */
  captureDir: string | null;
  /** The sender, in capture and send modes. */
  from: string | null;
  /** The origin every email link is built from, in capture and send modes. */
  webOrigin: string | null;
  available: boolean;
  unavailableReason: "not-configured" | null;
}>;

export type CsrmEmailEnvironment = MailEnvironment;

export class CsrmEmailConfigError extends Error {
  readonly setting: string;

  constructor(setting: string, problem: string) {
    super(`${setting} ${problem}`);
    this.name = "CsrmEmailConfigError";
    this.setting = setting;
  }
}

const MAIL_PROVIDER_SETTING = "IDAMBOX_MAIL_PROVIDER";
const MAIL_FROM_SETTING = "IDAMBOX_MAIL_FROM";
const MAIL_PROVIDERS: readonly string[] = Object.freeze(["stub", "resend"]);

function setValue(env: CsrmEmailEnvironment, name: string): string | null {
  const raw = env[name];
  return raw === undefined || raw.trim() === "" ? null : raw.trim();
}

function isDevelopmentOrTest(env: CsrmEmailEnvironment): boolean {
  const nodeEnv = env.NODE_ENV ?? "";
  const environment = env.CSRM_ENVIRONMENT;
  return (nodeEnv === "development" || nodeEnv === "test") && (environment === undefined || environment === "" || environment === "development");
}

/** RC2-B1: a mail setting that is set must be valid; the error names the variable, never its value. */
function assertMailSettings(env: CsrmEmailEnvironment): void {
  const provider = setValue(env, MAIL_PROVIDER_SETTING);
  if (provider !== null && !MAIL_PROVIDERS.includes(provider)) throw new CsrmEmailConfigError(MAIL_PROVIDER_SETTING, "must be stub or resend.");
  const from = setValue(env, MAIL_FROM_SETTING);
  if (from !== null && !isMailbox(from)) throw new CsrmEmailConfigError(MAIL_FROM_SETTING, "must be one mailbox.");
}

/**
 * The one boot warning for a CSRM-enabled boot whose reminder email cannot leave (RC2-B1), naming settings and never a
 * value; null in capture and send modes and in development and tests, where mode none is the harness's default.
 */
export function csrmEmailBootWarning(env: CsrmEmailEnvironment, config: CsrmEmailConfig): string | null {
  if (config.mode !== "none") return null;
  if (setValue(env, MAIL_PROVIDER_SETTING) === "stub" && !isDevelopmentOrTest(env)) {
    return "CSRM reminder email is unavailable: IDAMBOX_MAIL_PROVIDER is stub outside development and tests (MAIL_CAPTURE_NOT_ALLOWED), so no reminder email is sent or recorded as sent; in-app reminders are unaffected.";
  }
  if (isDevelopmentOrTest(env)) return null;
  return "CSRM reminder email is unavailable until IDAMBOX_MAIL_PROVIDER is resend, with IDAMBOX_MAIL_FROM, IDAMBOX_MAIL_API_KEY and an https CSRM_WEB_PUBLIC_ORIGIN; in-app reminders are unaffected.";
}

const NOT_CONFIGURED: CsrmEmailConfig = Object.freeze({
  mode: "none",
  captureDir: null,
  from: null,
  webOrigin: null,
  available: false,
  unavailableReason: "not-configured",
});

/** A set CSRM_WEB_PUBLIC_ORIGIN must be exactly an origin, https outside the development identity; unset is null. */
function readWebOrigin(env: CsrmEmailEnvironment, developmentIdentity: boolean): string | null {
  const raw = env[CSRM_WEB_PUBLIC_ORIGIN_SETTING];
  if (raw === undefined || raw.trim() === "") return null;
  const value = raw.trim();
  const invalid = () => new CsrmEmailConfigError(
    CSRM_WEB_PUBLIC_ORIGIN_SETTING,
    developmentIdentity
      ? "must be an http or https origin with no path, query, fragment or trailing slash."
      : "must be an https origin with no path, query, fragment or trailing slash.",
  );
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw invalid();
  }
  const allowed = developmentIdentity ? ["https:", "http:"] : ["https:"];
  if (!allowed.includes(url.protocol) || url.origin !== value) throw invalid();
  return value;
}

/**
 * The email mode at boot. Throws CsrmEmailConfigError for an invalid CSRM_WEB_PUBLIC_ORIGIN, IDAMBOX_MAIL_PROVIDER or
 * IDAMBOX_MAIL_FROM; a missing or unusable mail configuration is mode none.
 */
export function readCsrmEmailConfig(
  env: CsrmEmailEnvironment,
  options: Readonly<{ developmentIdentity: boolean; appRoot: string }>,
): CsrmEmailConfig {
  const webOrigin = readWebOrigin(env, options.developmentIdentity);
  assertMailSettings(env);
  const mail = readMailConfig(env);
  const nodeEnv = env.NODE_ENV ?? "";
  const developmentOrTest = nodeEnv === "development" || nodeEnv === "test";
  if (mail.errorName) return NOT_CONFIGURED;
  if (options.developmentIdentity && nodeEnv === "development" && isDevelopmentOrTest(env) && mail.provider === "stub") {
    return Object.freeze({
      mode: "capture",
      captureDir: join(options.appRoot, ".tmp", "mail"),
      from: mail.from ?? CSRM_CAPTURE_FROM,
      webOrigin: webOrigin ?? CSRM_DEVELOPMENT_WEB_ORIGIN,
      available: true,
      unavailableReason: null,
    });
  }
  if (!developmentOrTest && mail.provider === "resend" && mail.from !== undefined && webOrigin !== null && webOrigin.startsWith("https:")) {
    return Object.freeze({ mode: "send", captureDir: null, from: mail.from, webOrigin, available: true, unavailableReason: null });
  }
  return NOT_CONFIGURED;
}

/**
 * The createMailer options for a mode: the capture transport in capture mode (it must be named "stub", because the
 * mailer sends only through a transport named for its provider), nothing extra in send mode (the mailer's own
 * Resend transport), and no mailer at all in mode none.
 */
export function csrmMailerOptions(config: CsrmEmailConfig, capture: EmailTransport): Readonly<{ transport?: EmailTransport }> {
  if (config.mode === "capture") {
    if (capture.name !== "stub") throw new CsrmEmailConfigError("The capture transport", "must be named stub.");
    return Object.freeze({ transport: capture });
  }
  if (config.mode === "send") return Object.freeze({});
  throw new CsrmEmailConfigError("The csrm email mode", "is none, so no mailer is built.");
}
