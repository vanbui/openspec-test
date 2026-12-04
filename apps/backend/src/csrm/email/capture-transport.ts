import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import type { EmailContext, EmailResult, EmailTransport, ResolvedEmailMessage } from "../../platform/mailer/contracts";

/*
 * The development and test capture mailbox (Phase 20 D-28 as amended 2026-11-23; ruling 4 (A); SC5's "an email in
 * the development capture mailbox"). A transport for the shared mailer, named `stub` because createMailer sends only
 * through a transport named for its configured provider, and injected only in capture mode, which exists only under
 * the development identity with the mailer's stub provider (readCsrmEmailConfig). Each message becomes one JSON file,
 * created exclusively, so two sends never overwrite each other; nothing is ever deleted, and nothing leaves the machine.
 * Playwright reads the files through apps/csrm/e2e/helpers/mail-capture.ts.
 */

export const CAPTURE_SCHEMA_VERSION = 1;

export type CapturedMail = Readonly<{
  schemaVersion: typeof CAPTURE_SCHEMA_VERSION;
  capturedAt: string;
  to: string;
  from: string;
  subject: string;
  text: string;
  html: string;
  application: string | null;
}>;

export function createCaptureTransport(dir: string): EmailTransport {
  let ready: Promise<unknown> | null = null;
  return Object.freeze({
    name: "stub",
    async send(message: ResolvedEmailMessage, context?: EmailContext): Promise<EmailResult> {
      const capturedAt = new Date(Date.now()).toISOString();
      const body: CapturedMail = {
        schemaVersion: CAPTURE_SCHEMA_VERSION,
        capturedAt,
        to: message.to,
        from: message.from,
        subject: message.subject,
        text: message.text,
        html: message.html,
        application: context?.application ?? null,
      };
      try {
        ready ??= mkdir(dir, { recursive: true });
        await ready;
        await writeFile(join(dir, `${capturedAt.replace(/:/g, "-")}-${randomUUID()}.json`), `${JSON.stringify(body, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
        return { ok: true, provider: "stub" };
      } catch {
        ready = null;
        return { ok: false, provider: "stub", errorName: "MAIL_PROVIDER_FAILED" };
      }
    },
  });
}
