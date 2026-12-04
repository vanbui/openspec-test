---
phase: 20-oversight-registers-and-post-release-tracking
plan: 15
subsystem: backend reminder email (capture mailbox, sender, CSRM gate, boot checks), Playwright capture reader
tags: [email, D-27, D-28, RC2-B1, NOTIFY-02]
status: complete
requires:
  - 20-02 email-config.ts and email-content.ts
  - 20-13 notify, the notification facts, destinations and readability
  - 20-14 the run, the delivery claim, readCsrmReminderSettings and startCsrmReminders
provides:
  - "capture-transport.ts: createCaptureTransport, CAPTURE_SCHEMA_VERSION"
  - "email-sender.ts: createEmailSender, emailSender, detachEmailSender, EMAIL_ERROR_CODE_PATTERN"
  - "email-config.ts: csrmEmailBootWarning and the RC2-B1 setting checks"
  - "reminder-run.ts: reminderStillApplies, the after-commit flush, flushPending at each run's end"
  - "apps/csrm/e2e/helpers/mail-capture.ts: MAIL_CAPTURE_DIR, readCapturedMail, waitForCapturedMail"
affects: [20-23]
metrics:
  completed: 2026-11-30
actuals:
  tasks: 3
  commits: 5
---

# 20-15 Summary: reminder email through the shared mailer, after commit, into a capture mailbox in development

## What now exists

- **One sender per Strapi** (`createEmailSender`), created by `startCsrmReminders` on a CSRM-enabled boot, before the start-up run. Nothing else constructs one in the application; the Strapi harness re-creates it once it turns the development identity on.
- **The mailer.** Every message goes through the shared `platform/mailer` with `csrmMailerOptions(config, transport)` and `CSRM_MAIL_CONTEXT`, as `{ to, from, subject, text, html: "" }`:
  - capture mode: the capture mailbox, a transport named `stub` that writes one JSON file per message (`{ schemaVersion: 1, capturedAt, to, from, subject, text, html, application }`) under the backend's `.tmp/mail`, created with `flag: "wx"` and never deleted;
  - send mode: the mailer's own Resend transport;
  - mode none: no mailer at all.

  No dependency was added, and `config/plugins.ts`, `package.json`, the lockfile and `platform/mailer/` are unchanged (lms's merged `lms:uat-fixtures` script line in `apps/backend/package.json` predates this plan and is no dependency).
- **After commit.** Each subject's transaction in the run, and the per-act evaluation, registers `onCommit` for the deliveries it claimed; a rollback sends nothing. Each run ends with `flushPending(now)` for retries.
- **The send claim** is a compare-and-set `UPDATE` on the delivery row: `email_status` pending or failed, `email_attempts` below the policy's 3, and no attempt inside the 15-minute lease. Two senders flushing one delivery send it once.
- **At send time:**
  - mode none, no origin or no sender → `skipped`/`not-configured`;
  - no valid address → `skipped`/`no-address`;
  - the recipient can no longer read the notification (the notification read's own rule, with `notificationAnalystKindsFor`, a new export of `csrm-authorization.ts`) → `skipped`/`not-readable`;
  - the reminder no longer applies (`reminderStillApplies`: its key is not among its subject's current candidates) → `skipped`/`superseded`;
  - otherwise the email is built by `buildReminderEmail` from the notification's facts, the record number and one link from `notificationDestination`, and sent.

  `sent` records `emailSentAt`; `MAIL_NOT_CONFIGURED` records `not-configured`; any other failure `failed` with the mailer's closed error name, else `SEND_FAILED`. No address, subject or message is logged; a sender failure logs `csrm.reminders.email.failed` only. `destroy()` drains in-flight sends.
- **The CSRM gate.** `readCsrmReminderSettings(env, { developmentIdentity, csrmEnabled, appRoot })` reads the email settings only for a CSRM-enabled boot, so an invalid `CSRM_WEB_PUBLIC_ORIGIN` or mail setting never stops an lms-only or iam-only boot.
- **RC2-B1's boot checks** (in `readCsrmEmailConfig`, CSRM-enabled boots only, written test-first):
  - an `IDAMBOX_MAIL_PROVIDER` other than `stub` or `resend`, and an `IDAMBOX_MAIL_FROM` that is not one mailbox, fail boot naming the variable and never its value;
  - with no provider outside development and tests, the boot runs in mode none and `register()` logs the one warning `csrmEmailBootWarning` gives;
  - a `stub` provider outside development and tests is mode none with a `MAIL_CAPTURE_NOT_ALLOWED` warning (executor decision 1 below).
- **`.env.example`** gains two comment lines for `CSRM_WEB_PUBLIC_ORIGIN` (`c554a3b3`), appended under the operator's ruling.
- **The harness** pins `IDAMBOX_MAIL_PROVIDER=stub`, clears `CSRM_WEB_PUBLIC_ORIGIN` for the boot (an `http:` origin is valid only under the development identity, which the harness turns on after load), then sets it to `http://127.0.0.1:3000` and re-creates the capture sender. Helpers `emailSenderDrain()` and `captureDirectory()`.
- **Playwright** gains `apps/csrm/e2e/helpers/mail-capture.ts` (ruling 8's one new helper): the directory from the repository root, the files captured since a time, and `waitForCapturedMail` on `expect.poll`. `apps/csrm/playwright.config.ts` is unchanged.

## Executor decisions, pending the pilot's confirmation

1. **RC2-B1's `MAIL_CAPTURE_NOT_ALLOWED` is a boot warning, not a boot failure.**
   - The committed Compose stack (`docker/docker-compose.yaml`, the demo workstream's) runs the production image with `IDAMBOX_MAIL_PROVIDER: stub`, for lms's simulated mail, with CSRM enabled, and its base file sets no `IDAMBOX_STACK`. A boot failure would stop that stack (hard constraint 3: other workstreams keep working).
   - The lms endpoint test runtime also boots CSRM-enabled with `NODE_ENV=test`, `CSRM_ENVIRONMENT=development` and the stub, so "outside development and tests" is read as `NODE_ENV` not development or test, or `CSRM_ENVIRONMENT` set to anything but development.
   - Outside that, the stub is mode none: every delivery records `skipped`/`not-configured`, so a simulated send is never recorded as sent, which was the ruling's reason.
   - **Confirmed by the operator (vanbui, 2026-11-30): option (a), keep the boot warning.**
   - **Options for the pilot (as offered):** (a) keep this; (b) make it a boot failure, with the demo workstream removing the stub from the backend's Compose service (lms's simulated exam-link mail then needs another answer); (c) make it a boot failure except under `IDAMBOX_STACK` local or demo, with the base Compose file setting `IDAMBOX_STACK`.
2. **Send-time readability** reads the recipient's readable notifications through `readableNotifications` (the list's own query), not a single-row check: one rule, at the cost of reading the recipient's list once per send.
3. **The run's own flush re-checks at the run's `now`** (the instant its claims were made), and `flushPending(now)` at the run's `now` too, so a run with an injected clock is judged on that clock. A sender flush with no instant uses the current time.
4. **`detachEmailSender`** is exported as a test seam, so a test can hold claims pending while it changes the facts.

## Verification

Recorded in the commits' order. The targeted list and form 6b's guard list ran together as one combined run covering 20-14 and 20-15 (`$S/t3.sh`).

- `email-delivery.integration` alone, at `2b84c2a0`: 8/8, 74.7 s.
- **The combined run at `2b84c2a0`, targeted part:** 194 tests, 188 passed, 1 failed, 5 skipped, 19.0 min. The files:
  - email-composition, email-config, email-content, reminder-schedule, reminder-rules, platform-mailer and platform-mailer-provider (unit);
  - email-delivery, reminder-run, treatment-reminders-seed, risk-decisions, lms-exam-link-mail, lms-authoring-routes, lms-domain-seeds, lms-domain-development-people, treatment-acts, decision-review and notifications (integration);
  - iam-scim-seed-defaults (unit).

  The failure was the seed test's waiting-decision email (decision 3's clock), fixed in the next commit and re-run (below).
- The guard list in the same run flagged `acceptance-round-close.unit`: the sender's `update({ documentId, data: outcome })` read as a round outcome written from a variable. The variable is renamed, and the guard re-run (below).
- **The combined run at `d6fcc05b`** (20-15's fixes and 20-16's vocabulary), `$S/t4.sh`:
  - targeted: treatment-reminders-seed, email-delivery, reminder-run, reminder-schedule, export-vocabulary, risk-table-export, export-pipeline, exports and my-risks. 137 tests, 135 passed, 7.5 min;
  - the 2 failures were 20-16's released export pin, fixed in `test(20-16)` and re-run (below);
  - **form 6b's guard list** (82 files): 1,941 tests, 1,928 passed, 12 skipped, 1 failed, 36.3 min. The failure was `served-operations.integration`: the inventory gained the new web callers. It was regenerated (`served-operations:write`, 1.3 min) and committed, and `exports.integration` with `served-operations.integration` re-ran at 66/66, 2.7 min.
- Form 17 (`lms-fixed-inputs`, `e2e-helpers`): passed at `9c922a03`, once 20-14's SUMMARY existed.
- `apps/csrm` typecheck, the style check and lint: passed with `mail-capture.ts`.
- Not run: the full Strapi suite (20-23's gate), Playwright (this plan adds a helper only), PostgreSQL (R-08-37).
