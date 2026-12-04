import assert from "node:assert/strict";
import { join } from "node:path";
import test from "node:test";

import {
  CSRM_CAPTURE_FROM,
  CSRM_MAIL_CONTEXT,
  CsrmEmailConfigError,
  csrmEmailBootWarning,
  csrmMailerOptions,
  readCsrmEmailConfig,
} from "../src/csrm/email/email-config";
import { isMailbox, type EmailContext, type EmailTransport, type ResolvedEmailMessage } from "../src/platform/mailer/contracts";
import { createMailer } from "../src/platform/mailer/service";

/*
 * 20-02 Task 3 (D-28 as amended 2026-11-23; ruling 4 (A); record 2, "Email" and "Settings"): csrm's email mode is an
 * adapter over the shared mailer's one configuration. Capture only under the development identity with the mailer's
 * stub; send only outside development and tests with resend and an https origin; none otherwise, never throwing for
 * a missing provider. An invalid CSRM_WEB_PUBLIC_ORIGIN fails boot, naming the setting.
 */

const APP_ROOT = join("/srv", "csrm-backend");
const DEV = { developmentIdentity: true, appRoot: APP_ROOT };
const PROD = { developmentIdentity: false, appRoot: APP_ROOT };
const RESEND = { IDAMBOX_MAIL_PROVIDER: "resend", IDAMBOX_MAIL_FROM: "CSRM <reminders@csrm.example.test>", IDAMBOX_MAIL_API_KEY: "fixture-key" };
const NONE = { mode: "none", captureDir: null, from: null, webOrigin: null, available: false, unavailableReason: "not-configured" };

function recordingStub(): { transport: EmailTransport; sent: Array<{ message: ResolvedEmailMessage; context: EmailContext | undefined }> } {
  const sent: Array<{ message: ResolvedEmailMessage; context: EmailContext | undefined }> = [];
  return {
    sent,
    transport: Object.freeze({
      name: "stub",
      async send(message: ResolvedEmailMessage, context?: EmailContext) {
        sent.push({ message, context });
        return { ok: true, provider: "stub" as const };
      },
    }),
  };
}

test("capture: the development identity with no mail setting captures under the backend's .tmp/mail", () => {
  assert.deepEqual(readCsrmEmailConfig({ NODE_ENV: "development" }, DEV), {
    mode: "capture",
    captureDir: join(APP_ROOT, ".tmp", "mail"),
    from: "CSRM <no-reply@csrm.example.test>",
    webOrigin: "http://localhost:3000",
    available: true,
    unavailableReason: null,
  });
  assert.equal(CSRM_CAPTURE_FROM, "CSRM <no-reply@csrm.example.test>");
  assert.ok(isMailbox(CSRM_CAPTURE_FROM));
});

test("capture: a configured sender and web origin are the mailer's and the setting's", () => {
  const config = readCsrmEmailConfig({ NODE_ENV: "development", IDAMBOX_MAIL_FROM: "Dev <dev@csrm.example.test>", CSRM_WEB_PUBLIC_ORIGIN: "http://localhost:3100" }, DEV);
  assert.equal(config.mode, "capture");
  assert.equal(config.from, "Dev <dev@csrm.example.test>");
  assert.equal(config.webOrigin, "http://localhost:3100");
});

test("fails closed: production with nothing set is none, not-configured, and throws nothing", () => {
  assert.deepEqual(readCsrmEmailConfig({ NODE_ENV: "production" }, PROD), NONE);
  assert.deepEqual(readCsrmEmailConfig({}, PROD), NONE);
});

test("RC2-B1 (executor decision, 20-15): stub outside development and tests is none with one MAIL_CAPTURE_NOT_ALLOWED boot warning, never a simulated send", () => {
  // Not a boot failure: the committed Compose stack (docker/docker-compose.yaml, the demo workstream's) runs the
  // production image with IDAMBOX_MAIL_PROVIDER=stub for lms's simulated mail and CSRM enabled.
  const outside = [
    { NODE_ENV: "production", IDAMBOX_MAIL_PROVIDER: "stub", CSRM_WEB_PUBLIC_ORIGIN: "https://csrm.example.test" },
    { NODE_ENV: "production", CSRM_ENVIRONMENT: "production", IDAMBOX_STACK: "demo", IDAMBOX_MAIL_PROVIDER: "stub" },
    { NODE_ENV: "development", CSRM_ENVIRONMENT: "production", IDAMBOX_MAIL_PROVIDER: "stub" },
    { NODE_ENV: "test", CSRM_ENVIRONMENT: "production", IDAMBOX_MAIL_PROVIDER: "stub" },
    { IDAMBOX_MAIL_PROVIDER: "stub" },
  ];
  for (const env of outside) {
    for (const options of [PROD, DEV]) {
      const config = readCsrmEmailConfig(env, options);
      assert.deepEqual(config, NONE, JSON.stringify(env));
      const warning = csrmEmailBootWarning(env, config);
      assert.ok(warning !== null && warning.includes("MAIL_CAPTURE_NOT_ALLOWED") && warning.includes("IDAMBOX_MAIL_PROVIDER"), JSON.stringify(env));
    }
  }
});

test("RC2-B1: stub inside development or test without the development identity is none, never a simulated send, and warns nothing (20-15)", () => {
  for (const env of [
    { NODE_ENV: "development", CSRM_ENVIRONMENT: "development", IDAMBOX_MAIL_PROVIDER: "stub" },
    // The lms endpoint test runtime boots CSRM-enabled with NODE_ENV test and CSRM_ENVIRONMENT development.
    { NODE_ENV: "test", CSRM_ENVIRONMENT: "development", IDAMBOX_MAIL_PROVIDER: "stub" },
    { NODE_ENV: "test", IDAMBOX_MAIL_PROVIDER: "stub" },
  ]) {
    const config = readCsrmEmailConfig(env, PROD);
    assert.deepEqual(config, NONE, JSON.stringify(env));
    assert.equal(csrmEmailBootWarning(env, config), null, JSON.stringify(env));
  }
});

test("RC2-B1: an invalid mail setting fails boot naming the variable and never its value (20-15)", () => {
  const cases: Array<[Record<string, string>, string, string]> = [
    [{ NODE_ENV: "production", ...RESEND, IDAMBOX_MAIL_PROVIDER: "smtp" }, "IDAMBOX_MAIL_PROVIDER", "smtp"],
    [{ NODE_ENV: "production", ...RESEND, IDAMBOX_MAIL_FROM: "not a mailbox" }, "IDAMBOX_MAIL_FROM", "not a mailbox"],
    [{ NODE_ENV: "development", IDAMBOX_MAIL_FROM: "not a mailbox" }, "IDAMBOX_MAIL_FROM", "not a mailbox"],
  ];
  for (const [env, setting, value] of cases) {
    for (const options of [PROD, DEV]) {
      assert.throws(
        () => readCsrmEmailConfig(env, options),
        (error: unknown) => error instanceof CsrmEmailConfigError && error.setting === setting && error.message.includes(setting) && !error.message.includes(value),
        setting,
      );
    }
  }
});

test("RC2-B1: production with no provider is none with exactly one boot warning naming IDAMBOX_MAIL_PROVIDER and no value (20-15)", () => {
  const env = { NODE_ENV: "production", IDAMBOX_MAIL_FROM: "CSRM <reminders@csrm.example.test>", CSRM_WEB_PUBLIC_ORIGIN: "https://csrm.example.test" };
  const config = readCsrmEmailConfig(env, PROD);
  assert.deepEqual(config, NONE);
  const warning = csrmEmailBootWarning(env, config);
  assert.ok(warning !== null && warning.includes("IDAMBOX_MAIL_PROVIDER"), "NO_WARNING_NAMING_THE_PROVIDER");
  for (const value of Object.values(env)) assert.ok(!warning.includes(value), "A_SETTING_VALUE_IN_THE_WARNING");
  const capture = readCsrmEmailConfig({ NODE_ENV: "development" }, DEV);
  assert.equal(csrmEmailBootWarning({ NODE_ENV: "development" }, capture), null, "CAPTURE_WARNS");
  assert.equal(csrmEmailBootWarning({ NODE_ENV: "test" }, readCsrmEmailConfig({ NODE_ENV: "test" }, PROD)), null, "A_TEST_BOOT_WARNS");
});

test("fails closed: without the development identity under NODE_ENV development or test, nothing leaves the machine", () => {
  assert.deepEqual(readCsrmEmailConfig({ NODE_ENV: "development", ...RESEND }, PROD), NONE);
  assert.deepEqual(readCsrmEmailConfig({ NODE_ENV: "development" }, PROD), NONE);
  assert.deepEqual(readCsrmEmailConfig({ NODE_ENV: "test", ...RESEND, CSRM_WEB_PUBLIC_ORIGIN: "https://csrm.example.test" }, PROD), NONE);
  assert.deepEqual(readCsrmEmailConfig({ NODE_ENV: "test" }, PROD), NONE, "executor decision 7: the harness boots in mode none");
});

test("fails closed: the development identity never sends through resend, and needs NODE_ENV development to capture", () => {
  assert.deepEqual(readCsrmEmailConfig({ NODE_ENV: "development", ...RESEND }, DEV), NONE);
  assert.deepEqual(readCsrmEmailConfig({ NODE_ENV: "test" }, DEV), NONE);
});

test("fails closed: production with resend, a sender and a key but no web origin is none", () => {
  assert.deepEqual(readCsrmEmailConfig({ NODE_ENV: "production", ...RESEND }, PROD), NONE);
});

test("fails closed: the mailer's MAIL_NOT_CONFIGURED (no key, no sender) is none; an invalid sender or provider fails boot (RC2-B1, below)", () => {
  const origin = { CSRM_WEB_PUBLIC_ORIGIN: "https://csrm.example.test" };
  assert.deepEqual(readCsrmEmailConfig({ NODE_ENV: "production", ...RESEND, IDAMBOX_MAIL_API_KEY: "", ...origin }, PROD), NONE);
  assert.deepEqual(readCsrmEmailConfig({ NODE_ENV: "production", IDAMBOX_MAIL_PROVIDER: "resend", IDAMBOX_MAIL_API_KEY: "fixture-key", ...origin }, PROD), NONE, "no sender");
});

test("send: production with resend, a sender, a key and an https origin sends", () => {
  assert.deepEqual(readCsrmEmailConfig({ NODE_ENV: "production", ...RESEND, CSRM_WEB_PUBLIC_ORIGIN: "https://csrm.example.test" }, PROD), {
    mode: "send",
    captureDir: null,
    from: "CSRM <reminders@csrm.example.test>",
    webOrigin: "https://csrm.example.test",
    available: true,
    unavailableReason: null,
  });
});

test("invalid: an origin that is not https outside the development identity, or not an origin, throws naming the setting", () => {
  const invalid = [
    { NODE_ENV: "production", ...RESEND, CSRM_WEB_PUBLIC_ORIGIN: "http://csrm.example.test" },
    { NODE_ENV: "production", ...RESEND, CSRM_WEB_PUBLIC_ORIGIN: "https://csrm.example.test/app" },
    { NODE_ENV: "production", ...RESEND, CSRM_WEB_PUBLIC_ORIGIN: "https://csrm.example.test/" },
    { NODE_ENV: "production", CSRM_WEB_PUBLIC_ORIGIN: "https://csrm.example.test?x=1" },
    { NODE_ENV: "production", CSRM_WEB_PUBLIC_ORIGIN: "https://csrm.example.test#top" },
    { NODE_ENV: "production", CSRM_WEB_PUBLIC_ORIGIN: "csrm.example.test" },
    { NODE_ENV: "production", CSRM_WEB_PUBLIC_ORIGIN: "ftp://csrm.example.test" },
    { NODE_ENV: "development", CSRM_WEB_PUBLIC_ORIGIN: "http://localhost:3000/" },
  ];
  for (const env of invalid) {
    for (const options of env.CSRM_WEB_PUBLIC_ORIGIN.startsWith("http://localhost") ? [DEV] : [PROD]) {
      assert.throws(
        () => readCsrmEmailConfig(env, options),
        (error: unknown) => error instanceof CsrmEmailConfigError
          && error.name === "CsrmEmailConfigError"
          && error.setting === "CSRM_WEB_PUBLIC_ORIGIN"
          && error.message.includes("CSRM_WEB_PUBLIC_ORIGIN")
          && !error.message.includes(env.CSRM_WEB_PUBLIC_ORIGIN),
        env.CSRM_WEB_PUBLIC_ORIGIN,
      );
    }
  }
});

test("options: capture injects a transport named stub and refuses any other", () => {
  const capture = readCsrmEmailConfig({ NODE_ENV: "development" }, DEV);
  const { transport } = recordingStub();
  assert.deepEqual(csrmMailerOptions(capture, transport), { transport });
  const resendNamed: EmailTransport = Object.freeze({ name: "resend", async send() { return { ok: true, provider: "resend" as const }; } });
  assert.throws(() => csrmMailerOptions(capture, resendNamed), CsrmEmailConfigError);
});

test("options: send uses the mailer's own transport, and none builds no mailer", () => {
  const send = readCsrmEmailConfig({ NODE_ENV: "production", ...RESEND, CSRM_WEB_PUBLIC_ORIGIN: "https://csrm.example.test" }, PROD);
  const { transport } = recordingStub();
  assert.deepEqual(csrmMailerOptions(send, transport), {});
  const none = readCsrmEmailConfig({ NODE_ENV: "production" }, PROD);
  assert.throws(() => csrmMailerOptions(none, transport), CsrmEmailConfigError);
});

test("the mail context is csrm's", () => {
  assert.deepEqual(CSRM_MAIL_CONTEXT, { application: "csrm" });
  assert.ok(Object.isFrozen(CSRM_MAIL_CONTEXT));
});

test("a mailer built from the capture options sends one message to the capture transport with csrm's context", async () => {
  const environment = { NODE_ENV: "development" };
  const config = readCsrmEmailConfig(environment, DEV);
  const { transport, sent } = recordingStub();
  const mailer = createMailer({ environment, ...csrmMailerOptions(config, transport) });
  const result = await mailer.send({ to: "reader@csrm.example.test", from: config.from ?? undefined, subject: "CSRM: test", text: "Body", html: "" }, CSRM_MAIL_CONTEXT);
  assert.deepEqual(result, { ok: true, provider: "stub" });
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].context, { application: "csrm" });
  assert.equal(sent[0].message.from, CSRM_CAPTURE_FROM);
  assert.equal(sent[0].message.html, "");
});
