import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { CAPTURE_SCHEMA_VERSION, createCaptureTransport } from "../src/csrm/email/capture-transport";
import { CSRM_CAPTURE_FROM, CSRM_MAIL_CONTEXT, csrmMailerOptions, readCsrmEmailConfig } from "../src/csrm/email/email-config";
import { buildReminderEmail } from "../src/csrm/email/email-content";
import type { EmailContext, EmailTransport, ResolvedEmailMessage } from "../src/platform/mailer/contracts";
import { createMailer } from "../src/platform/mailer/service";

/*
 * 20-15 Task 1 (D-28 as amended 2026-11-23; ruling 4 (A); F-B12): a reminder email is composed by buildReminderEmail
 * and sent through the shared mailer with csrm's context, as plain text with an empty HTML part. The capture mailbox
 * is a transport named `stub` (createMailer sends only through a transport named for its provider) that writes one
 * JSON file per message with an exclusive create, and never deletes one.
 */

const APP_ROOT = join("/srv", "csrm-backend");
const CAPTURE = readCsrmEmailConfig({ NODE_ENV: "development" }, { developmentIdentity: true, appRoot: APP_ROOT });

function recording(): { transport: EmailTransport; sent: Array<{ message: ResolvedEmailMessage; context: EmailContext | undefined }> } {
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

const EMAIL = buildReminderEmail({ kind: "treatment-due-soon", recordNumber: "RSK-2026-001", date: "2027-03-12", link: "http://127.0.0.1:3000/app/my-risks/abc#treatment" });

test("a reminder goes through the shared mailer as plain text with an empty HTML part, from the capture sender, with csrm's context", async () => {
  assert.equal(CAPTURE.mode, "capture");
  const { transport, sent } = recording();
  const mailer = createMailer({ environment: { NODE_ENV: "development" }, ...csrmMailerOptions(CAPTURE, transport) });
  const result = await mailer.send({ to: "morgan.lee@idambox.com", from: CAPTURE.from ?? undefined, subject: EMAIL.subject, text: EMAIL.text, html: "" }, CSRM_MAIL_CONTEXT);
  assert.deepEqual(result, { ok: true, provider: "stub" });
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].message, { to: "morgan.lee@idambox.com", subject: "CSRM: treatment due 12 Mar 2027 - RSK-2026-001", html: "", text: EMAIL.text, from: CSRM_CAPTURE_FROM });
  assert.deepEqual(sent[0].context, { application: "csrm" });
});

test("the capture transport is named stub, writes one file per send with the message and csrm's application, and two sends in one millisecond write two files", async () => {
  const dir = await mkdtemp(join(tmpdir(), "csrm-capture-"));
  try {
    const capture = createCaptureTransport(join(dir, "mail"));
    assert.equal(capture.name, "stub");
    assert.ok(Object.isFrozen(capture), "THE_TRANSPORT_IS_NOT_FROZEN");
    assert.equal(CAPTURE_SCHEMA_VERSION, 1);
    const message = { to: "morgan.lee@idambox.com", from: CSRM_CAPTURE_FROM, subject: EMAIL.subject, text: EMAIL.text, html: "" };
    const realNow = Date.now;
    Date.now = () => 1_800_000_000_000;
    let results;
    try {
      results = await Promise.all([capture.send(message, CSRM_MAIL_CONTEXT), capture.send(message, CSRM_MAIL_CONTEXT)]);
    } finally {
      Date.now = realNow;
    }
    assert.deepEqual(results, [{ ok: true, provider: "stub" }, { ok: true, provider: "stub" }]);
    const files = (await readdir(join(dir, "mail"))).filter((name) => name.endsWith(".json"));
    assert.equal(files.length, 2, "TWO_SENDS_DID_NOT_WRITE_TWO_FILES");
    for (const file of files) {
      assert.doesNotMatch(file, /:/, "A_FILE_NAME_HOLDS_A_COLON");
      const body = JSON.parse(await readFile(join(dir, "mail", file), "utf8")) as Record<string, unknown>;
      assert.deepEqual(Object.keys(body).sort(), ["application", "capturedAt", "from", "html", "schemaVersion", "subject", "text", "to"]);
      assert.equal(body.schemaVersion, 1);
      assert.equal(body.application, "csrm");
      assert.equal(body.to, message.to);
      assert.equal(body.subject, message.subject);
      assert.equal(body.text, message.text);
      assert.equal(body.html, "");
      assert.ok(!Number.isNaN(Date.parse(String(body.capturedAt))), "CAPTURED_AT_IS_NOT_A_TIME");
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("a capture write that fails is MAIL_PROVIDER_FAILED, never a throw", async () => {
  const dir = await mkdtemp(join(tmpdir(), "csrm-capture-"));
  try {
    // A file where the directory should be: the directory cannot be created, so the write fails.
    const blocked = join(dir, "blocked");
    await (await import("node:fs/promises")).writeFile(blocked, "");
    const capture = createCaptureTransport(blocked);
    const result = await capture.send({ to: "morgan.lee@idambox.com", from: CSRM_CAPTURE_FROM, subject: "s", text: "t", html: "" }, CSRM_MAIL_CONTEXT);
    assert.deepEqual(result, { ok: false, provider: "stub", errorName: "MAIL_PROVIDER_FAILED" });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
