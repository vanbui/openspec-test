---
phase: 20-oversight-registers-and-post-release-tracking
plan: 14
subsystem: backend reminders (the run, the delivery claim, the schedule and the CSRM gate, the per-act hooks, the fixtures)
tags: [reminders, D-08, D-25, D-26, D-27, D-30, NOTIFY-02, RISK-06]
status: complete
requires:
  - 20-02 the reminder rules, the policy and readReminderSchedule
  - 20-04 the due state and the derived status SQL
  - 20-05 to 20-08 the release baseline, the risk's people and the decision review
  - 20-13 notify with a system actor and explicit recipients
provides:
  - "reminder-run.ts: runReminders, evaluateRiskReminders, runStartupReminders, REMINDER_BATCH_SIZE"
  - "reminder-delivery.ts: DELIVERY_UID, claimReminderDelivery (INSERT … ON CONFLICT (reminder_key) DO NOTHING RETURNING), linkDeliveryNotification, skipDelivery"
  - "reminder-schedule.ts: registerReminderJob, readCsrmReminderSettings, startCsrmReminders"
  - "seed-treatment-reminders.ts: seedTreatmentReminders, TREATMENT_REMINDER_FIXTURE (requests A, B and C)"
affects: [20-15, 20-16, 20-17, 20-18, 20-19, 20-23]
metrics:
  completed: 2026-11-30
actuals:
  tasks: 3
  commits: 7
---

# 20-14 Summary: the reminder run, at every start, daily and inside each act, each reminder written once

## What now exists

- **The run** (`runReminders(strapi, { now, trigger })`, `apps/backend/src/csrm/reminders/reminder-run.ts`) takes its steps in order over the current facts and the UTC today:
  1. status drift: on released, active, applicable open risks whose stored status differs from the derived one, it writes the server's status (Overdue in and out). Each write takes the request lock and then the risk row, writes the baseline first, and records a `status-derived` row with source `scheduled-run` and no actor;
  2. and 3. treatments in their lead or overdue, and decision reviews due soon, due or overdue;
  4. decisions waiting in open acceptance rounds;
  5. released assessments whose next review is within the lead.

  Subjects are read as ids, in id-ordered batches of 200, outside any transaction. Each subject has its own transaction. A failing subject is counted and the run goes on. The run logs one line, `csrm.reminders.run`, with counts only.
- **The claim** (`reminder-delivery.ts`). Each candidate, after `collapseOnePerPerson`, is claimed by `INSERT … ON CONFLICT (reminder_key) DO NOTHING RETURNING id` in the subject's transaction, so a repeated run and two concurrent runs write nothing twice.
  - On a claim, `notify` writes the in-app reminder with `actorDocumentId: null` and the one explicit recipient. The delivery is then linked to its notification, recipient, risk and assessment.
  - An empty `notify` result (not readable) marks the delivery `skipped`/`not-readable`.
- **Per act.** `treatment-acts.ts` and `decision-review-act.ts` call `evaluateRiskReminders` at the end of each act, inside its transaction. A date moved into the lead reminds at once; a completed or re-dated treatment writes no further key.
- **Start and schedule.**
  - `register()` reads `readCsrmReminderSettings`, so an invalid `CSRM_REMINDER_SCHEDULE` fails boot early. The flag is read only where `isApplicationEnabled(APPLICATION_SLUGS.CSRM)` holds.
  - `bootstrap()` awaits `startCsrmReminders` after the `isAdministrationBoot()` return and the API token: the start-up run, then the daily job on `strapi.cron.add` (`csrmReminderRun`, `Etc/UTC`). Neither exists when CSRM is off.
  - The run module is imported lazily at that point (`993de3b9`). A static import changed the start-up module order, and a notification-service cycle then read a request-status constant before it was defined.
- **The fixtures** (`seed-treatment-reminders.ts`), behind `csrmUatFixturesEnabled()`, are reconciled to today at every start, after `seedRiskRegisterWorkflow` and before the LMS seeds and the start-up run:

  | Request | Assessment | Risks | Facts |
  | --- | --- | --- | --- |
  | `RAR-E2E-P20-TRACK-001` "Phase 20 treatment reminders" | `ASM-E2E-P20-TRACK-001` (released, closed) | `RSK-E2E-P20-DUE3-001`, `RSK-E2E-P20-OVERDUE2-001`, `RSK-E2E-P20-LATER30-001`, `RSK-E2E-P20-REVIEW3-001` | Treat owned by Morgan Lee, risk owner Maya, resolve today+3 / today−2 (In Progress) / today+30; an Accept, Moderate, review today+3 |
  | `RAR-E2E-P20-WAITING-001` "Phase 20 decision waiting" | `ASM-E2E-P20-WAITING-001` (in review) | `RSK-E2E-P20-WAITING-001` (`awaiting-owner`) | acceptance round 1 open since now−8 days |
  | `RAR-E2E-P20-HISTORY-001` "Phase 20 history" | `ASM-E2E-P20-HISTORY-001` (released, closed) | `RSK-E2E-P20-HISTORY-001` (Accept, Low, review today+365) | response round 1 closed after Maya's submitted response; acceptance round 1 completed after her completing decision |

  - Every request is raised by Maya (Secondary Requestor) and assigned to the Second Security Analyst. No persona is added.
  - History and deliveries are never deleted.
- **The harness** pins `CSRM_REMINDER_SCHEDULE=off` before load and restores it. Tests call `runReminders` with an injected clock. `apps/csrm/playwright.config.ts` is unchanged: under the development identity the schedule is off by default.
- **`.env.example`** gains two comment lines only (`4fdca029`), appended under the operator's 2026-11-30 ruling.
- **The residual-risk record** gains:
  - R-08-13: the run's count-only line;
  - R-08-36: Strapi's cron rather than `platform/jobs`, and why two processes are safe;
  - R-08-37: the `ON CONFLICT` claim, 20-15's compare-and-set send claim and 20-08's correlated `ORDER BY … LIMIT 1` subquery, to check on PostgreSQL.

## Executed shapes (for later plans)

- **17.1's names:**
  - the rounds are `api::csrm-assessment-round.csrm-assessment-round` rows (`kind` `response` | `acceptance`, `number`, `openedAt`, `openedBy`, `closedAt`, `closedBy`, `outcome`);
  - the waiting state is the risk's `acceptanceState` (`awaiting-owner`, `awaiting-executive`, `decided`);
  - a decision row is `api::csrm-risk-decision.csrm-risk-decision`, with `act` `decide`, `part` `risk-owner`, `choice` `Accept`, `authority` from `acceptanceAuthority`, `fingerprint` and `snapshot` from `decision-fingerprint.ts`, `revision` 1 and `recordedAt`.
- **Request C's rounds** are written in the shape 17's and 17.1's acts write:
  - response round 1: `outcome: "closed"` (as `response-rounds.ts` closes one), opened now−60 days and closed now−50;
  - one `csrm-round-response` row from Maya: `status: "submitted"`, `submittedAt` now−55, and `partsAtOpening` `{ schemaVersion: 1, parts: ["requestor", "risk-owner"], ownedRiskIds: [risk] }`;
  - acceptance round 1: `outcome: "completed"` (as release and close completes one), opened now−45 and closed now−40;
  - one decision row, created once and never updated (17.1 D-32).

  Round times are re-dated each start; outcomes are written only when a round is created (`ab730d4f`).
- **For 20-23's `KEY_ROUTES` entry:** resolve `ASM-E2E-P20-HISTORY-001` through `/app/assessments?q=ASM-E2E-P20-HISTORY-001`, read as Maya. Her participant history (`getAssessmentHistory`, `rounds=all`) lists `acceptance:1:completed` and `response:1:closed`. Its events include `response-round-opened`, `response-submitted`, `response-round-closed`, `acceptance-round-opened`, `decision-recorded` and `acceptance-round-completed`.

## The fixture grep (the plan's required check)

`apps/csrm/e2e` was searched for unread-count and register-total assertions on Maya, Morgan Lee and the Second Security Analyst:

- `notification-centre.spec.ts` reads the Second Security Analyst's unread count at the start of each test and asserts changes from it, so extra reminders do not move it.
- `journey-guards.ts`'s `expectNotFoundForMaya` and the specs using it search for one record number each (her lists, Home, quick find and notifications have no row for *that* record), so her new fixture records do not meet them.
- `review-and-acceptance.spec.ts:528` ("Morgan Lee · Executive approver of 2 risks") counts within one assessment of its own.

No assertion of an absolute total on these personas was found.

## Verification

- **At `f702c1aa`** (before this session): targeted 316/318, 2 skipped. Guards 1,928 passed and 1 failed, since fixed (3/3).
- **At `a4cebe2c`** (this session, targeted): 39 tests, 38 passed and 1 failed, in 237 s. The files were `reminder-schedule.unit`, `treatment-reminders-seed.integration`, `reminder-run.integration`, `acceptance-round-close.unit`, `decision-write-scan.unit` and `risk-decisions.integration`.
  - The one failure was `risk-decisions.integration`'s pinned map of files naming the decision content type. It had missed 20-08's `analyst-acts.ts` (`count`, `findFirst`) and `decision-review.ts` (none), and now also lists the seed (`create`, `findMany`). Fixed in `a4cebe2c`.
- **The combined run** of 20-14's and 20-15's targeted files and form 6b's guard list is recorded in `20-15-SUMMARY.md`, at the first commit after 20-15's backend work. A guard run started at `a4cebe2c` was stopped: an edit under `apps/backend/tests/helpers` during the run broke every booting file's compile (Strapi's boot compile type-checks the test helpers).
- **Form 17** (`lms-fixed-inputs`, `e2e-helpers`) passes once this SUMMARY exists, because the `e2e-helpers` group admits 20-15's `mail-capture.ts` only then. It is run in 20-15's verify.
- Not run: the full Strapi suite (20-23's gate), Playwright (no browser change), and PostgreSQL (R-08-37).

## Deviations

1. **`readCsrmReminderSettings(env, { developmentIdentity, csrmEnabled })`** takes the CSRM flag as an option. `register()` passes `isApplicationEnabled(APPLICATION_SLUGS.CSRM)`, so the plan's grep for that call matches `index.ts`, not `reminder-schedule.ts`. The gate is the same, and the unit cases prove CSRM off means no setting read, no run and no job.
2. **`registerReminderJob` does not assert `nextInvocation()`** (`8d9dce0a`). Strapi schedules cron jobs only when cron starts, after bootstrap, so no next invocation exists at registration. `readReminderSchedule` validates the rule first (`ReminderScheduleError`), and a Strapi without cron throws.
3. **The tests are in fewer cases than the behaviour list.**
   - `reminder-run.integration` proves the lead reminder once, Overdue with its scheduled-run row and no actor, the escalation, and nothing written twice.
   - `treatment-reminders-seed.integration` proves every kind on the fixtures, nothing on the history assessment, and a second run writing nothing.
   - Not separately proven: `Promise.all` of two runs (SQLite serialises them; R-08-37), the 7-day repeat at n 1, and the per-act due-soon after a date change through the API. `reminder-rules.unit` covers the repeat and the keys.
4. **The history fixture's response round** has one submitted response, not an answered contest point (fewer moving parts; the history lists `response-submitted`).
5. **The RED and GREEN split** was not kept as separate commits for Task 3 (the earlier session's `ad5838b1` and `f702c1aa` hold code and tests together).
6. **No AI trailer.** `4fdca029`'s message carries one by mistake. Rewriting history is not allowed, so it stays, and no later commit carries one.

## Next

20-15, the email channel (continue `/gsd-execute-phase 20 --ws csrm`).
