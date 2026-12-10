# Phase 20: Reminders and Email

Written on 2026-11-23 by plan 20-01, from `20-CONTEXT.md` D-25 to D-28 (D-28 as amended on 2026-11-23 by the pilot's ruling 4 (A) and the pilot's ruling on RC2-B1), its Orchestrator Confirmations (2026-10-01) and `20-RESEARCH.md` §R1 to §R3, §R8, §R11 and §R12. The treatment lifecycle these reminders follow is in `docs/contract-gaps/phase-20-treatment-tracking.md` (record 1). Nothing here is built before the pilot's approval below (G-6).

## Gap

CSRM tells people about work only in the app, and only when someone acts. Phase 19.1's `CsrmNotification` is channel-neutral (19.1 D-33) and is written in the transaction of a person's act, by a person's act. Nothing records that a reminder was due, that a person was reminded about a given date or period, or that an email was attempted, sent or skipped. NOTIFY-02 asks that treatment owners, deciders and reviewers are reminded when tracked work nears or passes its date or a decision waits (decision 18; G-18), and success criterion 5 that those reminders are emailed, through a development capture mailbox in development and tests. Without a delivery fact, a repeated or concurrent run would remind twice, and an email could not be retried or reported honestly.

## Approved Compatibility Extension

### `CsrmReminderDelivery` (D-27)

One row per reminder per recipient per period.

- **UID** `api::csrm-reminder-delivery.csrm-reminder-delivery`; collection `csrm_reminder_deliveries`; display name `CSRM Reminder Delivery`; `draftAndPublish: false`; core router `only: []`.

| Attribute | Type | Meaning |
| --- | --- | --- |
| `reminderKey` | string, required, `maxLength: 255`, `"column": { "unique": true }` | The kind, subject, recipient and period (below). A real unique index. |
| `kind` | string, required, at most 64 | One of the six reminder kinds. |
| `periodKey` | string, at most 64 | The period part of the key (a date, a stage or a repeat number). |
| `recipient` | relation, manyToOne `api::idambox-user.idambox-user` | Who is reminded. |
| `notification` | relation, manyToOne `api::csrm-notification.csrm-notification` | The in-app notification written with it. |
| `risk` | relation, manyToOne `api::csrm-risk.csrm-risk`, optional | The risk subject, for risk-scoped kinds. |
| `assessment` | relation, manyToOne `api::csrm-assessment.csrm-assessment`, optional | The assessment subject, for `decision-waiting` and `assessment-review-due`. |
| `emailStatus` | string, required, at most 16 | `pending`, `sent`, `failed` or `skipped`. |
| `emailSkipReason` | string, at most 32 | `no-address`, `not-configured`, `not-readable` or `superseded`. |
| `emailAttempts` | integer, default 0 | Sends attempted. |
| `emailLastAttemptAt` | datetime | The last attempt, which also holds the send's lease. |
| `emailSentAt` | datetime | When the mailer reported success. |
| `emailErrorCode` | string, at most 64 | One of the shared mailer's closed `EmailErrorName` values (`MAIL_INVALID_MESSAGE`, `MAIL_NOT_CONFIGURED`, `MAIL_TIMEOUT`, `MAIL_PROVIDER_FAILED`). |

`reminderKey` carries `"column": { "unique": true }` and no `"unique": true`: the column option makes `createTable` build a real unique index, and leaving the attribute option off means no validator `SELECT` races it (research §R3; the attribute option is validator-only). Every relation is unidirectional. The link tables are `csrm_reminder_deliveries_recipient_lnk`, `_notification_lnk`, `_risk_lnk` and `_assessment_lnk`.

**The claim** is `INSERT … ON CONFLICT (reminder_key) DO NOTHING RETURNING id` (knex `onConflict("reminder_key").ignore().returning("id")`, `.transacting(trx)`), never a caught unique violation, because a nested Strapi transaction has no savepoint and a violation would abort the whole act on PostgreSQL. An empty result means the key exists, and nothing more is written. The raw insert sets `document_id`, `created_at`, `updated_at` and `published_at` itself, and links the notification through the query engine afterwards. The `ON CONFLICT` and `RETURNING` constructs join R-08-37's PostgreSQL checklist.

**Event kinds write no delivery row** (research Open Question 5). `treatment-assigned` and `decision-review-not-confirmed` are in the app only, and their idempotency is the event that writes them (the history row of the act), so a delivery row would record nothing true.

### The amendment to Phase 19.1's record

Written by this record: `phase-19.1-notifications.md`'s Phase 20 amendment (below in that file) adds the eight kinds, the `treatment-owner` part and four service changes (the Orchestrator Confirmation on the notification service; research §R11): a system actor, an explicit recipient rule, returned notification ids and the `risk` subject. `CsrmNotification`'s schema, read state, operations, Function and the centre are unchanged.

## Kinds, Recipients and Periods

Phase 20's kinds join Phase 19.1's vocabulary through its one service, with no schema change (19.1 D-12; D-25):

| Kind | When | Recipient (part) | Actor | Email | Repeats |
|---|---|---|---|---|---|
| `treatment-due-soon` | a tracked treatment enters its seven-day lead | the treatment owner (`treatment-owner`) | system | yes | once per resolve date |
| `treatment-overdue` | it becomes overdue | the treatment owner | system | yes | every seven days while overdue |
| `treatment-overdue-escalated` | it becomes overdue | the assigned analyst (`security-analyst`) and the risk owner (`risk-owner`) | system | yes | once per overdue episode |
| `decision-waiting` | an act in an open acceptance round has waited more than seven days (17.1 D-33's state, from when the act became pending) | the decider (`risk-owner` or `executive-approver`) | system | yes | every seven days while it waits |
| `decision-review-due` | a decision review enters its lead, falls due, and while it is overdue | the reviewer (record 1, Decision Reviews) | system | yes | at the lead, on the date, then every seven days |
| `assessment-review-due` | a released assessment's `nextReviewDate` enters its lead and falls due | the assigned analyst | system | yes | at the lead and on the date only, because nothing records an assessment re-review (deferred) |
| `treatment-assigned` | release and close names a treatment owner, or a later change names a new one | the new treatment owner | person | no: in the app only | an event |
| `decision-review-not-confirmed` | a reviewer does not confirm | the assigned analyst | person | no: in the app only | an event |

- **19.1 D-06 holds:** never a service identity or an inactive user, and never the actor of a person's act.
- **One per person per event,** in the part that gives them the most to do: a risk owner who owns the treatment gets the treatment reminder, not the escalation too.
- **Readability** is checked when the reminder is written and again when it is sent (19.1 D-13): through the risk's-people predicate for owner parts, and the participant predicate for `decision-waiting`. A recipient who can no longer read the record gets nothing written, and a pending email for one is skipped (`not-readable`).
- **Destinations by part:** the owner risk page, the analyst register risk detail or assessment page, or 17.1's decision view.
- **"The assigned analyst"** is the request's current assignee, which 13 D-08 keeps after release. For a request released before Phase 13, it is the releasing analyst (`approvedBy`) while still an eligible human analyst, and otherwise nobody: the derived alerts still show the work. This settles the fallback 13 D-11 left open.
- **Reminders stop** when the work is done, the date moves, the round closes, the review is not confirmed (for its reviewer) or the risk closes.

**Keys and periods** (research §R12; ids are `documentId`s, dates `YYYY-MM-DD`):

| Kind | `reminderKey` | Period |
|---|---|---|
| `treatment-due-soon` | `tds:{risk}:{recipient}:{governingDate}` | once per resolve date |
| `treatment-overdue` | `tod:{risk}:{recipient}:{governingDate}:{n}`, `n = floor((daysOverdue − 1) / 7)` | days 1, 8, 15, … |
| `treatment-overdue-escalated` | `toe:{risk}:{recipient}:{governingDate}` | once per overdue episode; a date change always leaves Overdue (a new date is after today), so the date names the episode |
| `decision-waiting` | `dw:{round}:{recipient}:{n}`, `n = floor((days − 8) / 7)` for `days ≥ 8` | grouped per open acceptance round and recipient (research §R8) |
| `decision-review-due` | `drd:{risk}:{recipient}:{reviewDate}:{stage}`, the stage `lead`, `due` or `o{n}` (every seven days after the date) | the lead, the date, then every seven days |
| `assessment-review-due` | `ard:{assessment}:{recipient}:{nextReviewDate}:{lead\|due}` | the lead and the date only |

A known edge: a reopened treatment whose date has already passed escalates again only if its date changes, because its episode key is unchanged.

## The Run

One reminder run evaluates every rule over the current facts, with record 1's due-state rule and the UTC today (D-26).

- **Daily,** through `strapi.cron.add` in `bootstrap()` (`apps/backend/src/index.ts`), with the object format so the job has a name, at `CSRM_REMINDER_SCHEDULE` in the time zone `Etc/UTC`, fixed in code because the rule's today is the UTC date. The default rule is `5 0 * * *` (just after the rule's day turns, mid-morning in Sydney). Under the development identity the default is `off` (ruling 7), so a Playwright run spanning 00:05 UTC never re-evaluates mid-suite. After registration, boot asserts the job's `nextInvocation()` is not null, because node-schedule silently ignores an invalid rule (research §R1).
  - **Amended 2026-12-02 (Phase 20 code review, BT-18 and BA-05), recording 20-14's executor decision 2 (`8d9dce0a`, 20-14-SUMMARY), pending the pilot's confirmation:** boot does not assert `nextInvocation()`, and the sentence above no longer holds. Strapi schedules its cron jobs only when cron starts, after `bootstrap()` returns, so no next invocation exists when `registerReminderJob` adds the job (`apps/backend/src/csrm/reminders/reminder-schedule.ts`). What is built instead: `readReminderSchedule` checks the rule when `register()` reads the settings (five fields, each within its range, or `off`), and an invalid rule fails boot with `ReminderScheduleError`, naming the setting and never its value; `registerReminderJob` throws the same error when `strapi.cron` is missing. The residual: a rule that passes the check but never fires (for example `0 0 31 2 *`) schedules nothing and says nothing. It is accepted until a check after cron starts is built (for example in a listen hook, reading the named job's next invocation and logging one error line when it has none).
- **At every start,** as the last awaited statement of `bootstrap()`, after the seeds (so SC5's time-relative fixtures, reconciled by `seed-treatment-reminders.ts` under `csrmUatFixturesEnabled()`, are seen) and before Strapi listens. Its email sends are not awaited. A run failure is logged as one structured line and never stops the boot.
- **For one risk,** inside the transaction of every treatment act and decision review, so a date moved into the lead reminds at once and a date moved out of Overdue stops its reminders.
- **Gated:** each is registered or run only when `isApplicationEnabled("csrm")` holds, after the administration boot's early return (`isAdministrationBoot`).
- **Order:** the stored statuses first (record 1's `status-derived` rows, source `scheduled-run`), under each risk's lock, then the reminders.
- **Batches:** ids are selected in batches of 200 outside any transaction; each subject then runs in its own transaction, which re-derives under the locks (request, then risk) before writing.
- **Two processes are safe:** the per-subject locks and the unique `reminder_key` make every claim exactly-once, so the run needs no lease. `apps/backend/src/platform/jobs` is the named path if a multi-instance deployment later needs one scheduler.
- **One structured log line per run,** with the trigger, counts and failure counts and no personal data (R-08-13).
- **The policy** (the seven-day lead, the seven-day repeat interval and the seven-day waiting threshold) lives in one reminder-policy configuration point, read through functions, with code defaults and no environment variable, for Phase 22 to take over.
- **In the harnesses:** the Strapi harness already destroys every cron job after `load()`, pins `CSRM_REMINDER_SCHEDULE=off`, and its tests call the run with an injected clock; Playwright relies on the start-up run, and `apps/csrm/playwright.config.ts` stays unchanged.

The run has no operation, route or grant.

## Delivery and Idempotency

- **One transaction:** the delivery row's claim and its notification (through 19.1's `notify`) are written in the same transaction as the run's subject or the act. A repeated or concurrent run claims nothing twice.
- **Email after commit:** the sender runs after the transaction commits, never inside one, so a slow provider never holds a lock or delays an act's response, and an act that rolls back sends nothing.
- **The send claim:** a sender takes a `pending` row by compare-and-set (`emailStatus = 'pending'`, `emailAttempts` below the bound, and `emailLastAttemptAt` null or older than the 15-minute lease), increments `emailAttempts` and stamps `emailLastAttemptAt` in that one update, then sends. Success writes `sent` and `emailSentAt`; a failure writes the mailer's `EmailErrorName` to `emailErrorCode` and leaves the row `pending` until the third attempt, then `failed`. Later runs retry pending rows. Sending is at-least-once, as the shared mailer's record says; the lease makes a duplicate unlikely, never impossible.
- **Skips:** a recipient with no email address is `skipped` (`no-address`); no mail mode is `skipped` (`not-configured`); a recipient who can no longer read the record at send time is `skipped` (`not-readable`); a reminder whose work is done before it is sent is `skipped` (`superseded`). The in-app reminder stands in every case.
- **No read:** no route reads delivery rows in this phase (a delivery report is deferred).
- **Retention:** rows are never deleted, and follow the request's retention (19.1 D-34).

## Email

**One mail path: the shared mailer** (D-28 as amended 2026-11-23; ruling 4 (A)). CSRM sends through `apps/backend/src/platform/mailer/`, the shared backend's mailer, recorded in `docs/contract-gaps/lms-platform-delivery.md`:

- `createMailer()` with `readMailConfig()`'s settings `IDAMBOX_MAIL_PROVIDER` (`stub` or `resend`; `stub` by default when `NODE_ENV` is development or test; otherwise `MAIL_NOT_CONFIGURED` when unset or invalid), `IDAMBOX_MAIL_FROM` and `IDAMBOX_MAIL_API_KEY`;
- the context `{ application: "csrm" }` on every send;
- each message `{ to, subject, text, html: "" }`: plain text only (X-66), so no HTML part is generated from it.

No dependency is added, Strapi's email plugin is not configured, and `apps/backend/config/plugins.ts` and every file under `apps/backend/src/platform/mailer/` are unchanged, so the mailer's existing caller, `apps/backend/src/lms/exam/token-service.ts`, is unchanged.

**The capture mailbox.** A csrm transport, `name: "stub"`, is injected through `createMailer({ transport })` only under the development identity (`developmentIdentityEnabled()`: `NODE_ENV` and `CSRM_ENVIRONMENT` development and `CSRM_DEV_IDENTITY=true`). It writes each message as a file under a directory derived from the backend's runtime root, `apps/backend/.tmp/mail` (ruling 7: no setting, and `apps/csrm/playwright.config.ts` unchanged). So the capture transport injected as `stub` under the development identity only is the one capture path, and nothing leaves the machine in development or tests. Success criterion 5's "development capture mailbox" is this directory, which the tests read. The mailer's own `send` requires `transport.name === config.provider`, so the injected transport sends only when `readMailConfig()` reports `stub`.

**Modes,** decided by csrm's `readCsrmEmailConfig` at boot:

- **`capture`:** the development identity and the provider `stub`, through the capture transport.
- **`send`:** outside development and tests, the provider `resend` with no `MAIL_NOT_CONFIGURED` and a valid `CSRM_WEB_PUBLIC_ORIGIN`, through the mailer's own Resend transport.
- **`none`:** otherwise. Under the double development key, `stub` without the development identity is `none`, so a simulated send is never recorded as `sent`; and under `NODE_ENV` development or test a `resend` provider is `none` too, so no csrm mail leaves the machine there.

**The boot posture** (D-28's original; the pilot's ruling on RC2-B1, 2026-11-23):

- With no provider configured outside development and tests, a CSRM-enabled boot runs: csrm's sender refuses to start (it builds no mailer when `readMailConfig()` reports `MAIL_NOT_CONFIGURED`), every delivery records `skipped` (`not-configured`), in-app reminders still arrive, and one boot warning names the missing setting without printing any value.
- A capture or `stub` transport configured outside Phase 14 D-12's double development key (`NODE_ENV` and `CSRM_ENVIRONMENT` both `development`) fails boot with `MAIL_CAPTURE_NOT_ALLOWED`, because a capture outside development would record a delivery that never left. "Configured" means an explicit `IDAMBOX_MAIL_PROVIDER=stub` or the capture transport itself (20-02's `readCsrmEmailConfig`); the mailer's own `stub` default under `NODE_ENV` test, with the setting unset, is mode `none`, so the Strapi harness boots.
  - **Amended 2026-12-03 (Phase 20 security audit, S1-U-1), recording the operator's ruling on RC2-B1's boot letter, confirmed 2026-11-30 (vanbui, option (a); 20-15-SUMMARY, executor decision 1):** a `stub` provider outside development and tests does not fail boot, so the sentence above no longer holds: no capture or stub configuration fails boot, because capture runs only under the double development key and anything else is mode `none`. A stub outside development and tests is mode `none`: csrm's sender builds no mailer, every delivery records `skipped` (`not-configured`), so a simulated send is never recorded as sent (the ruling's reason), and in-app reminders still arrive. Boot logs one warning naming `IDAMBOX_MAIL_PROVIDER` and `MAIL_CAPTURE_NOT_ALLOWED`, never a value (`csrmEmailBootWarning`, `apps/backend/src/csrm/email/email-config.ts`). "Outside development and tests" means `NODE_ENV` neither `development` nor `test`, or `CSRM_ENVIRONMENT` set to anything but `development`. Why: the committed Compose stack (`docker/docker-compose.yaml`, the demo workstream's) runs the production image with the stub for lms's simulated mail and CSRM enabled, and a boot failure would stop it. An invalid mail setting still fails boot.
- An invalid value of a mail setting, or of a setting csrm itself reads (`CSRM_WEB_PUBLIC_ORIGIN`, `CSRM_REMINDER_SCHEDULE`), fails boot, naming the setting and never its value (Phase 14 D-15's posture).
- Both checks live in `readCsrmEmailConfig`, run on CSRM-enabled boots only, and are written test-first (20-15). The shared mailer's own posture ("unavailable mail never prevents boot") is unchanged, and so are its other callers.

**Production** is the mailer's Resend transport. SMTP or Amazon SES, if the operator needs one, is a later amendment to lms's mailer record, agreed with lms, and not part of Phase 20.

**Content** (data minimisation; ISO/IEC 27001:2022 A.5.14; X-66 and 20-UI-SPEC §14): plain text in the product's voice; the subject `CSRM: {what} - {record number}`; what is due and when, the record by its number only, and one link that opens it in the app after sign-in, built from `CSRM_WEB_PUBLIC_ORIGIN`; a footer saying why the person receives it, when reminders stop, that it carries no risk details because email leaves CSRM's access control, and not to reply. It never holds a title, statement, rating, person's name or Requestor text. The server words it at send time (19.1 D-16). The address is the recipient's IdamBox User email, and it is never logged.

## Settings

No `CSRM_EMAIL_*` setting exists. csrm reads the mailer's three settings, `IDAMBOX_MAIL_PROVIDER`, `IDAMBOX_MAIL_FROM` and `IDAMBOX_MAIL_API_KEY`, through `readMailConfig()` only, by reference to lms's record. It adds two settings of its own, each in `apps/backend/.env.example` (commented) with a safe default, written by the plan that reads it:

- **`CSRM_WEB_PUBLIC_ORIGIN`:** the web's public origin for email links. `http://localhost:3000` under the development identity; elsewhere required for `send`, `https:` only, and unset means `none`. An invalid value fails boot.
- **`CSRM_REMINDER_SCHEDULE`:** a five-field cron rule over digits, `*`, `,`, `-` and `/`, or `off`; the time zone is fixed to `Etc/UTC`. `off` by default under the development identity (ruling 7), `5 0 * * *` elsewhere. An invalid value fails boot.

## Write Discipline

- Delivery rows are written only by the run and by the per-risk evaluation inside an act, through the claim.
- The email status facts (`emailStatus`, `emailSkipReason`, `emailAttempts`, `emailLastAttemptAt`, `emailSentAt`, `emailErrorCode`) are written only by the sender.
- Notifications are written only through 19.1's one service.
- No AI path reads or writes a delivery, a reminder or an email.

## What This Extension Does Not Add

- Notification preferences or digests (NOTIFY-03).
- Email for the event kinds or any other notification.
- A delivery read or report.
- Any change to `CsrmNotification`'s schema.
- A second mail path or any mail dependency (no Strapi email plugin, no nodemailer).
- Any change to the shared mailer, its settings or its record.

## Audit Semantics and Limitation

A delivery row records that a reminder was claimed for a recipient and period and what happened to its email. It does not prove the email was read, nor that a provider delivered it: `sent` means the mailer reported success. The in-app notification is the reminder of record; email is a copy that carries no risk detail. The run's log line holds counts only. Reminders do not form an escalation workflow: the overdue escalation is a notice to the assigned analyst and the risk owner, and no state changes because one was sent.

## Migration

None. Strapi's schema sync creates `csrm_reminder_deliveries`, its unique index and its link tables, and `apps/backend/database/migrations/` stays empty. No existing row changes. The first start after deployment runs the start-up evaluation over existing released work, which writes the current period's reminders once, and no earlier period's. `apps/backend/types/generated/contentTypes.d.ts` gains the type in 20-03's commit (record 1, position (6)).

## Affected Workstreams

`apps/backend` is shared by every workstream (`.planning/PROJECT.md`, "GSD Workstreams", "The shared backend"): `csrm` (`apps/csrm`), `lms` (`apps/lms`), `iam` (a platform workstream with no application) and `demo` (its showcase scenarios under `apps/csrm/e2e/showcase/`).

The five greps of 2026-11-23, at `13f5f02f`, their commands, counts and exit statuses are quoted in full in record 1, "Affected Workstreams": grep A printed 34 files over `.planning/workstreams/iam/`, 156 over `.planning/workstreams/lms/` and 1 over `.planning/workstreams/demo/` (exit status 0 each); grep B printed nothing over any of the three (exit status 1 each); the direct callers printed 3 csrm-owned files (exit status 0); the mailer's owners printed `vanbui` and its callers `apps/backend/src/lms/exam/token-service.ts` (exit status 0 each); the showcase grep printed nothing (exit status 1).

This record's reach, for the pilot's approval:

- **(1) Who reads what.** `csrm` is the only workstream whose application reads reminders, deliveries or csrm's email, and the only caller of the run. `lms` owns the shared mailer and reads the shared contract (record 1, positions (3) to (5)); this record adds no operation, so lms's transport counts do not move for it. `iam` does not use the mailer (F-I13) and reads no Phase 20 name. `demo`'s showcase reads no reminder or email.
- **(2) The shared files this record changes:** `apps/backend/src/index.ts` (the cron registration and the start-up run, after the seeds, under `isApplicationEnabled("csrm")`); the harness `apps/backend/tests/helpers/strapi-http-harness.ts` (the delivery UID and `CSRM_REMINDER_SCHEDULE=off` in its pinned variables, additive); `apps/backend/.env.example` (`CSRM_WEB_PUBLIC_ORIGIN` and `CSRM_REMINDER_SCHEDULE`, commented, with safe defaults); 19.1's notification registry and service under `apps/backend/src/api/csrm-notification/` (csrm-owned); and `docs/references/specification.json` (the eight `NotificationKind` values and the `treatment-owner` part, inside Phase 19.1's stripped delta keys). The run adds no route, so `apps/backend/src/policies/csrm-authorization.ts`, `docs/references/served-operations.json`, `apps/backend/tests/authorization-matrix.integration.test.ts`, `apps/backend/tests/contract-catalogue.integration.test.ts` and `apps/backend/tests/lms-transport-identity.unit.test.ts` change only as record 1 states, and `USER_BEARER_OPERATION_COUNT` stays 129 with both digests byte-identical.
- **(7) The shared mailer** (ruling 4 (A)). Its path is `apps/backend/src/platform/mailer/` (`config.ts`, `contracts.ts`, `fetch-http.ts`, `resend-transport.ts`, `service.ts`); its owners by `git log --format='%an' -- apps/backend/src/platform/mailer | sort -u` are `vanbui` (commits `e4222e2a`, `87a19d43` and `379a78db`, lms plan 02-15); its record is `docs/contract-gaps/lms-platform-delivery.md`, whose status line reads "PROPOSED; pending whole-batch approval" while the mailer is committed code, a status for lms and the pilot to settle in lms's workstream. csrm becomes its second caller, through `createMailer` and `readMailConfig` with `{ application: "csrm" }` on every send and its own injected capture transport under the development identity. No mailer file, setting or record changes, no dependency is added, and the mailer's posture stays as it is, with its existing callers unchanged: `apps/backend/src/lms/exam/token-service.ts` sends as before. Any later change to the mailer that csrm needs is an amendment to lms's record, agreed with lms.

## Approval

The pilot writes the approval line; the executor never does. No schema file, catalogue entry, specification change or Strapi source change for Phase 20 lands before the pilot's dated approval of both Phase 20 records (`phase-20-treatment-tracking.md` and this one) and the ten Phase 20 amendments (D-01, G-6).

Status: **approved by the pilot on 2026-11-23** (G-6). 20-PLAN-CHECK, the pilot's G-6 ruling at 20-01. The pilot checked it against the JDL (`CsrmRisk`, `CsrmTreatmentAction`, `CsrmTreatmentStatus`, the request and assessment lifecycle), `specification.json` (the operations, schemas and closed enumerations named, within `PHASE20_CONTRACT_DELTA` at note 19, with `USER_BEARER_OPERATION_COUNT` at 129 and both digests unchanged), the role-function catalogue (the Functions and FunctionAPI ids named, human-analyst-only 65 to 73), AGENTS.md (Strapi enforces every act and record scope, AI stays advisory, an unrelated Requestor gets the missing-record refusal), the shared-backend rule (the greps quoted, lms's settings 133 and served 171 to 195 disclosed, the shared mailer and its one caller unchanged), 20-CONTEXT (D-01 to D-28, with D-28 as amended and RC2-B1) and 20-UI-SPEC with its approved amendments.

## Phase 22 amendment (2026-12-06): reminder timings not taken over

Decided in Phase 22 (22-CONTEXT; 22-PLAN-CHECK iteration 2, rulings 1 to 35) and written on 2026-12-06 by plan 22-01, before any code changes it. The settings are in `docs/contract-gaps/phase-22-configuration-and-change-log.md` (record 2). This record's own text above is unchanged except as this section states.

- **20 D-26's timings stay in code:** the seven-day lead, the seven-day repeat interval and the seven-day waiting threshold, left "for Phase 22 to take over", are not taken over (ruling 29; 22-CONTEXT conflict reading 7): G-18 and NOTIFY-02 fix seven days, and decision 1 does not list them. Phase 22 adds no reminder setting.
- **Reminders are unchanged:** the run, its policy point, the email and its rules.

### Affected Workstreams

- **`csrm`** is the only workstream whose application calls the operations this amendment changes.
- **`iam`, `lms` and `demo`:** record 1's four greps of 2026-12-06, at `1996b77b` (`docs/contract-gaps/phase-22-admin-role-and-access-review.md`, "Affected Workstreams"): grep B, Phase 22's own names, printed nothing over any of the three (exit status 1 each); the direct callers another workstream owns name no Phase 22 path or moved write; the showcase grep printed two demo scenarios, which record 1's position (1) covers.
- **This amendment's reach:** none; no code, operation or schema changes.

Phase 22 amendment status: **approved by the pilot on 2026-12-06** (G-6). P22-E2 (22-PLAN-CHECK), after P22-E1's requested changes (`f79a8d906`, `97b597022`). Checked against the JDL, `specification.json` and both catalogue copies, AGENTS.md, CONTEXT.md, PROJECT.md's shared-backend rule (Affected Workstreams: csrm reads; lms counts and realm user count, iam realm re-pin after drift proof and its test exception, demo's showcase Admin persona; each notified by 22-04's notice), 22-CONTEXT and NEXT-WAVE-DECISIONS (G-3, G-20), with an independent read-only review.
