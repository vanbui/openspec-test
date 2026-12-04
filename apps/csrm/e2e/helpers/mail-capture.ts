import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { expect } from '@playwright/test';

/*
 * Phase 20 (20-15; D-28, D-30; rulings 7 and 8): the development capture mailbox, as the phase spec reads it. Every
 * browser suite's Strapi runs `develop` from apps/backend under the development identity, where reminder email is
 * written as one JSON file per message to apps/backend/.tmp/mail (the directory readCsrmEmailConfig derives from the
 * backend's root; git and Strapi's develop watcher both ignore it). The directory is found from the repository root,
 * the directory holding pnpm-workspace.yaml. Nothing here writes or deletes a file, so a run leaves the tree clean. A
 * Strapi whose environment sets a real mail provider runs with email unavailable under the development identity, so this
 * helper then finds nothing and the spec fails rather than mail leaving the machine.
 *
 * 20-review E2E-13: the wiring, link by link, because the harness names none of the mail settings itself.
 * - playwright.config.ts (an lms fixed input) starts Strapi with NODE_ENV=development, CSRM_ENVIRONMENT=development and
 *   CSRM_DEV_IDENTITY=true over the runner's own environment (Playwright's webServer spreads process.env first). It sets
 *   none of IDAMBOX_MAIL_PROVIDER, IDAMBOX_MAIL_FROM or CSRM_WEB_PUBLIC_ORIGIN, and Strapi's dotenv fills those from
 *   apps/backend/.env only where the environment leaves them unset.
 * - With IDAMBOX_MAIL_PROVIDER unset, the shared mailer's readMailConfig takes `stub` under NODE_ENV development, and
 *   readCsrmEmailConfig's mode is then capture: the development identity, NODE_ENV development and the stub provider.
 * - Capture mode writes to `{backend}/.tmp/mail` (no setting, ruling 7), from CSRM_CAPTURE_FROM unless IDAMBOX_MAIL_FROM
 *   is set, in CSRM_MAIL_CONTEXT (`application: csrm`), and links from CSRM_DEVELOPMENT_WEB_ORIGIN unless
 *   CSRM_WEB_PUBLIC_ORIGIN is set.
 * So expectCaptureWiring fails at once, naming the setting, on a runner whose own environment breaks a link; a wait
 * that finds the mailbox empty names this chain; and expectCaptureIdentity proves each message came through it.
 *
 * Isolation: the mailbox is shared by every Strapi `develop` on this checkout and keeps earlier runs' files. A read takes
 * only the files captured at or after `since`, and a wait then requires exactly one message since `since` to match, so
 * an earlier run's message, or another server's, is never taken for this run's: it fails, naming the cause.
 */

export type CapturedMail = {
  schemaVersion: 1;
  capturedAt: string;
  to: string;
  from: string;
  subject: string;
  text: string;
  html: string;
  application: string | null;
};

/** The capture identity (apps/backend/src/csrm/email/email-config.ts): CSRM_MAIL_CONTEXT's application. */
export const CAPTURE_APPLICATION = 'csrm';
/** The capture identity: CSRM_CAPTURE_FROM, the capture mailbox's sender when no IDAMBOX_MAIL_FROM is set. */
export const CAPTURE_FROM = 'CSRM <no-reply@csrm.example.test>';
/**
 * The capture's sender with IDAMBOX_MAIL_FROM set, as apps/backend/.env may set it and the harness cannot unset it: one
 * mailbox, named or bare, on a domain reserved for testing (RFC 2606, RFC 6761), as CSRM_CAPTURE_FROM's own is.
 */
const TEST_MAILBOX = /^(?:[^<>@]*<)?[^\s<>@]+@(?:[a-z0-9-]+\.)*(?:test|example|invalid|localhost|example\.(?:com|net|org))>?$/i;

function repositoryRoot(start: string): string {
  let current = path.resolve(start);
  for (;;) {
    if (existsSync(path.join(current, 'pnpm-workspace.yaml'))) return current;
    const parent = path.dirname(current);
    if (parent === current) throw new Error('MAIL_CAPTURE_NO_WORKSPACE_ROOT: no pnpm-workspace.yaml above the working directory');
    current = parent;
  }
}

/** The capture mailbox the development Strapi writes to. */
export const MAIL_CAPTURE_DIR = path.join(repositoryRoot(process.cwd()), 'apps', 'backend', '.tmp', 'mail');

const WIRING = 'the harness’s Strapi captures only with IDAMBOX_MAIL_PROVIDER unset or stub under its development identity, '
  + 'and the runner’s environment or apps/backend/.env may set it (see mail-capture.ts)';

function isSet(name: string): boolean {
  const value = process.env[name];
  return value !== undefined && value.trim() !== '';
}

/**
 * The runner's own environment, which Strapi inherits, keeps the capture wiring's first link: no mail provider other
 * than stub. Names the setting, never its value.
 */
export function expectCaptureWiring(label: string): void {
  expect(!isSet('IDAMBOX_MAIL_PROVIDER') || process.env.IDAMBOX_MAIL_PROVIDER?.trim() === 'stub', `${label}: the runner’s IDAMBOX_MAIL_PROVIDER is unset or stub, so Strapi captures`).toBe(true);
}

/**
 * A captured message carries the capture identity (D-28): csrm's mail context, and the capture mailbox's sender,
 * CSRM_CAPTURE_FROM, or with IDAMBOX_MAIL_FROM set a mailbox on a domain reserved for testing.
 */
export function expectCaptureIdentity(mail: CapturedMail, label: string): void {
  expect(mail.application, `${label} is sent in csrm’s mail context`).toBe(CAPTURE_APPLICATION);
  expect(mail.from === CAPTURE_FROM || TEST_MAILBOX.test(mail.from), `${label} is from the capture mailbox’s sender, ${CAPTURE_FROM} or a mailbox on a test domain (“${mail.from}”)`).toBe(true);
}

function isCapturedMail(value: unknown): value is CapturedMail {
  if (typeof value !== 'object' || value === null) return false;
  const mail = value as Record<string, unknown>;
  return mail.schemaVersion === 1 && typeof mail.capturedAt === 'string' && typeof mail.to === 'string'
    && typeof mail.subject === 'string' && typeof mail.text === 'string' && typeof mail.html === 'string';
}

/** Every message captured at or after `since`, oldest first; a missing directory reads as none. */
export function readCapturedMail(options: { since: Date }): CapturedMail[] {
  if (!existsSync(MAIL_CAPTURE_DIR)) return [];
  const since = options.since.getTime();
  const mail: CapturedMail[] = [];
  for (const name of readdirSync(MAIL_CAPTURE_DIR)) {
    if (!name.endsWith('.json')) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(readFileSync(path.join(MAIL_CAPTURE_DIR, name), 'utf8'));
    } catch {
      continue;
    }
    if (isCapturedMail(parsed) && Date.parse(parsed.capturedAt) >= since) mail.push(parsed);
  }
  return mail.sort((a, b) => a.capturedAt.localeCompare(b.capturedAt));
}

/**
 * Waits until a message captured since `since` matches `predicate`, and returns it. Exactly one message since `since`
 * may match (20-review E2E-13): the mailbox is shared, so a second match is another run's or another server's.
 */
export async function waitForCapturedMail(
  predicate: (mail: CapturedMail) => boolean,
  options: { since: Date; timeout?: number; message?: string },
): Promise<CapturedMail> {
  const message = options.message ?? 'a matching email reaches the capture mailbox';
  try {
    await expect.poll(() => readCapturedMail({ since: options.since }).some(predicate), { timeout: options.timeout ?? 15_000, message }).toBe(true);
  } catch (error) {
    if (readCapturedMail({ since: options.since }).length === 0) {
      throw new Error(`${message}: MAIL_CAPTURE_EMPTY: nothing reached ${MAIL_CAPTURE_DIR} since ${options.since.toISOString()}; ${WIRING}.`);
    }
    throw error;
  }
  const matching = readCapturedMail({ since: options.since }).filter(predicate);
  expect(matching.length, `${message}: exactly one message since ${options.since.toISOString()} matches (MAIL_CAPTURE_NOT_ISOLATED: the mailbox is shared)`).toBe(1);
  return matching[0]!;
}
