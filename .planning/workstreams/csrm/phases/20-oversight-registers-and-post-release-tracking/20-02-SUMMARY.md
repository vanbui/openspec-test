---
phase: 20-oversight-registers-and-post-release-tracking
plan: 02
subsystem: backend-pure-rules
status: complete
tags: [treatment-tracking, risk-people, refusal-order, decision-review, reminders, reminder-schedule, email, shared-mailer, data-minimisation, tdd]
requires:
  - "20-01's records R1 (phase-20-treatment-tracking.md) and R2 (phase-20-reminders-and-email.md), approved by the pilot at G-6"
  - "apps/backend/src/csrm/insights/utc-date.ts (isUtcDate, utcToday, addUtcDays, daysBetween, addUtcMonths, utcDateToInstant, normalizeDateTime)"
  - "apps/backend/src/csrm/risk-scale.ts (RISK_RATINGS, acceptanceAuthority, reviewIntervalMonths; 17.1 D-58)"
  - "apps/backend/src/platform/mailer (readMailConfig, createMailer, EmailTransport, EmailContext; read only)"
provides:
  - "treatment-facts.ts: TREATMENT_PROGRESS_VALUES, isTreatmentApplicable, isTreatmentTracked, effectiveTreatmentProgress, governingTreatmentDate, deriveTreatmentStatus"
  - "risk-people.ts: RISK_PARTS, TREATMENT_ACTS, ANALYST_ACTS, riskPartsOf, allowedRiskActs, analystActWithholding, decideRiskAct"
  - "decision-review.ts: DECISION_REVIEW_STATES, decisionReviewDate, isDecisionReviewApplicable, decisionReviewers, decisionReviewState, nextDecisionReviewDate, decisionReviewOpensOn"
  - "reminder-policy.ts: REMINDER_POLICY, reminderPolicy and its five readers"
  - "reminder-rules.ts: PERIODIC_REMINDER_KINDS, EVENT_NOTIFICATION_KINDS, ReminderCandidate, treatmentCandidates, decisionWaitingCandidates, decisionReviewCandidates, assessmentReviewCandidates, collapseOnePerPerson"
  - "reminder-schedule.ts: REMINDER_SCHEDULE_DEFAULT, REMINDER_TIME_ZONE, REMINDER_JOB_NAME, readReminderSchedule, ReminderScheduleError"
  - "email-config.ts: readCsrmEmailConfig, csrmMailerOptions, CSRM_MAIL_CONTEXT, CSRM_CAPTURE_FROM, CsrmEmailConfigError"
  - "email-content.ts: ReminderEmailInput, buildReminderEmail, formatEmailDate, reminderLink"
affects: ["20-04", "20-05", "20-06", "20-07", "20-08", "20-09", "20-10", "20-13", "20-14", "20-15"]
tech-stack:
  added: []
  patterns:
    - "One pure rule per question, RED-first with node:test unit files; no Strapi import, no write, no clock (today passed explicitly)"
    - "allowedRiskActs is decideRiskAct filtered over every act, so the owner read's acts and the routes' refusals cannot disagree"
    - "Every reminder number read through reminder-policy.ts (one configuration point for Phase 22)"
    - "csrm's email mode as an adapter over the shared mailer's readMailConfig; no mail setting named in csrm"
key-files:
  created:
    - apps/backend/src/csrm/treatment/treatment-facts.ts
    - apps/backend/src/csrm/treatment/risk-people.ts
    - apps/backend/src/csrm/treatment/decision-review.ts
    - apps/backend/src/csrm/reminders/reminder-policy.ts
    - apps/backend/src/csrm/reminders/reminder-rules.ts
    - apps/backend/src/csrm/reminders/reminder-schedule.ts
    - apps/backend/src/csrm/email/email-config.ts
    - apps/backend/src/csrm/email/email-content.ts
    - apps/backend/tests/treatment-facts.unit.test.ts
    - apps/backend/tests/risk-people.unit.test.ts
    - apps/backend/tests/decision-review.unit.test.ts
    - apps/backend/tests/reminder-rules.unit.test.ts
    - apps/backend/tests/reminder-schedule.unit.test.ts
    - apps/backend/tests/email-config.unit.test.ts
    - apps/backend/tests/email-content.unit.test.ts
  modified: []
decisions:
  - "20-02: The RC2-B1 boot checks (MAIL_CAPTURE_NOT_ALLOWED, an invalid mail setting failing boot, the one boot warning) are left to 20-15, which writes them test-first; 20-02's readCsrmEmailConfig returns mode none for stub in production, as its own behaviour list says (executor decision 1, pending the pilot)."
  - "20-02: decideRiskAct's state carries reviewApplicable and reviewerMissing, so the review-decision order 20-08 names (REVIEW_AUTHORITY_MISSING, REVIEW_NOT_APPLICABLE, REVIEW_NOT_DUE) lives in the one predicate; allowedRiskActs takes raisedRequest and is decideRiskAct filtered (executor decision 2, pending the pilot)."
  - "20-02: TREATMENT_NOT_TRACKED refuses a risk whose treatment is not applicable; a closed Treat risk reads RISK_CLOSED (ATTACHMENTS_CLOSED for evidence), per 20-01 decision 4 (executor decision 3, pending the pilot)."
  - "20-02: Send mode also needs the mailer's sender; without IDAMBOX_MAIL_FROM every send would fail, so the mode is none (executor decision 6, pending the pilot)."
  - "20-02: collapseOnePerPerson groups by recipient, subject and event, so a Critical Treat risk with an exception keeps both its treatment and its review reminder (executor decision 9, pending the pilot)."
metrics:
  duration: 84min
  completed: 2026-11-23
  tasks: 3
  files: 15
estimate:
  tokens: 110000
  tasks: 3
actuals:
  tokens: 39000
  tasks: 3
  commits: 6
---

# Phase 20 Plan 02: The Pure Tracking, People, Review, Reminder and Email Rules Summary

Eight pure modules (tracking and the derived status with the treatmentResolveDate/targetDate governing date, the risk's people with a 404-403-400-409 refusal order, decision review dates, states and reviewers through risk-scale.ts, the reminder policy, keys and periods, the UTC cron schedule off by default under the development identity, csrm's email mode over the shared mailer's readMailConfig, and the minimal §14 plain-text email), each proven RED-first by its unit file: 112 unit tests, no dependency, no platform/mailer change.

## The base

Read by form 5 from `20-PLAN-CHECK.md` "### The base" in every verify (never copied here; ruling 1). Every verify's base read and segments check passed: no merge since the base.

## What was built

### Task 1 (tracer): tracking and the risk's people
- **`treatment-facts.ts`** (D-07, D-08, D-09; G-16). Applicable is released, Treat and not withdrawn (a `Date` or a non-empty string), open or closed; tracked adds no closure date. Effective progress is `treatmentProgress` when it is a progress value, else the stored status when it is one, else Not Started. The governing date is `treatmentResolveDate`, else `targetDate`; `targetDate` is read nowhere else. `deriveTreatmentStatus(facts, today)` returns the stored value when not applicable, the stored status (or the effective progress when none) when closed, Complete on Complete progress, Overdue when the governing date is before today, else the progress; a `today` that fails `isUtcDate` is a `RangeError`. It imports only `utc-date.ts`.
- **`risk-people.ts`** (D-13, D-21). `riskPartsOf` returns the held parts in `RISK_PARTS` order (an empty viewer holds none). `decideRiskAct` orders: 404 (cannot read); 403 (service identity, no reason); authority (`DECISION_NOT_PERMITTED` for any non-reviewer at `review-decision`, or 409 `REVIEW_AUTHORITY_MISSING` to the risk owner or approver when nobody eligible holds the authority; `NOT_RISK_PERSON`; `TREATMENT_ACT_NOT_PERMITTED`; `TREATMENT_FIELD_NOT_PERMITTED` for a treatment owner's change act; the analyst acts' `OWN_REQUEST`, then `ACTOR_IS_RISK_OWNER`, `ACTOR_IS_EXECUTIVE_APPROVER`, `ACTOR_IS_TREATMENT_OWNER`); 400 (the caller's body reason); 409 state (`RISK_NOT_RELEASED`, `TREATMENT_NOT_TRACKED`, `RISK_CLOSED` or `ATTACHMENTS_CLOSED`, `RISK_NOT_CLOSED`, `TREATMENT_COMPLETE`, `TREATMENT_NOT_COMPLETE`, `COMPLETION_UNDO_UNAVAILABLE`; for the review `RISK_CLOSED`, `REVIEW_NOT_APPLICABLE`, `REVIEW_NOT_DUE`); then 409 `TREATMENT_CHANGED`. `allowedRiskActs` is every act `decideRiskAct` permits a reader with a valid body and a current base, which a unit test proves over a grid of parts, analyst flags and states. No `@strapi` import.

### Task 2: decision reviews, the reminder policy and rules, and the schedule
- **`decision-review.ts`** (D-17). The date is the column, else the completing act's date, else a v1 exception's `exemptionReviewDate` as its UTC date (`normalizeDateTime` then `utcToday`), else null. Applicable: released, open, Accept or exempted, with a date. The state order is not-applicable, not-confirmed, reviewer-missing, overdue, due, due-soon (from the date less the lead), later; the lead defaults to `reminderLeadDays()`. `decisionReviewers` reads `acceptanceAuthority(rating)`: where it is `risk-owner` (Low, Moderate) the allowed set is the eligible risk owner then a named eligible approver; otherwise the eligible approver alone; missing when the set is empty. `nextDecisionReviewDate` adds `reviewIntervalMonths(rating)` with `addUtcMonths`.
- **`reminder-policy.ts`.** `REMINDER_POLICY` (7, 7, 7, 3, 15) behind `reminderPolicy()` and its five readers; no environment variable; Phase 22 replaces the bodies.
- **`reminder-rules.ts`** (D-25, D-27; research §R12). Keys and periods exactly as record 2's table: `tds` on 0 to lead days before; `tod` with `n = floor((d − 1) / repeat)` and `toe` once per episode to the assigned analyst (`security-analyst`) and the risk owner; `dw` from more than the threshold, `n = floor((d − (threshold + 1)) / repeat)`, per recipient from the earliest pending act; `drd` `lead`, `due`, nothing on days 1 to 6 after, then `o{n}` with `n = floor(d / repeat)`; `ard` `lead` then `due` only. Facts carry 20-13's names (`dueDate`, `daysOverdue`, `relation`, `treatmentOwnerDocumentId`, `daysWaiting`, `reviewDate`, `stage`, `subjectKind`). Every number comes through the policy (an optional `policy` argument replaces it). `collapseOnePerPerson` keeps one per recipient, subject and event, ranking the treatment reminder over the escalation.
- **`reminder-schedule.ts`** (D-26; ruling 7). `Etc/UTC`, `5 0 * * *` and `csrmReminderRun` fixed in code. Unset or blank reads `{ enabled: false }` under the development identity and the default rule elsewhere; `off` disables; a five-field rule is checked field by field (digits, `*`, `,`, `-`, `/`, each value in its field's range, steps of 1 or more, ascending ranges) and normalised to single spaces; anything else throws `ReminderScheduleError` naming `CSRM_REMINDER_SCHEDULE` and never the value.

### Task 3: csrm's email mode over the shared mailer, and the minimal email
- **`email-config.ts`** (D-28 as amended 2026-11-23; ruling 4 (A)). `readCsrmEmailConfig(env, { developmentIdentity, appRoot })` calls `readMailConfig(env)` and names no `IDAMBOX_MAIL_` setting. Capture: the development identity, `NODE_ENV` development and the mailer's `stub` with no `errorName`; `captureDir` `join(appRoot, ".tmp", "mail")`, `from` the mailer's or `CSRM_CAPTURE_FROM`, `webOrigin` the setting or `http://localhost:3000`. Send: `NODE_ENV` neither development nor test, `resend` with no `errorName`, a sender, and an `https:` origin. None (`not-configured`) otherwise, including an unset provider under `NODE_ENV` test (20-01 executor decision 7). A set `CSRM_WEB_PUBLIC_ORIGIN` that is not exactly an origin, or not `https:` outside the development identity, throws `CsrmEmailConfigError` (with `setting`) before the mode is read. `csrmMailerOptions` returns `{ transport }` for capture (refusing a transport not named `stub`), `{}` for send, and throws for none. `CSRM_MAIL_CONTEXT` is frozen `{ application: "csrm" }`; a unit test sends through a real `createMailer` built from the capture options.
- **`email-content.ts`** (D-28; X-66; 20-UI-SPEC §14). Each kind's subject, line 1 and record line verbatim; `Open it in CSRM (you’ll be asked to sign in):` with the link on the next line; the footer verbatim; blank lines between. Lines wrap at 78 characters (by code point), a calendar date is never split, and the link is never wrapped. The builder copies only its own fields; `recordNumber` must look like a record number (letters, digits and hyphens), the link must be one absolute http(s) URL with no whitespace or control character, and each kind's required fact (`relation`, `days`, `stage`) is required. `formatEmailDate` uses `Intl` en-AU in UTC (as `report-tables.ts`): `12 Mar 2027`, `27 Sept 2026`. `reminderLink(origin, path)` percent-encodes each segment.

## Verification

Every verify was extracted byte for byte (`$S/phase20/20-02-T<k>-verify.plan.sh`) and run detached on the committed tree; each passes only on its log's `EXIT=0`.

| Run | Log | EXIT | Unit files (tests/pass/fail/skip) | Guards (tests/pass/fail/skip) | Duration |
|---|---|---|---|---|---|
| Task 1 RED (targeted) | `20-02-T1-red.log` | 3 (tsc: TS2307, both modules missing) | n/a | n/a | under 1 min |
| Task 1 GREEN pre-commit | `20-02-T1-green.log` | 0 | 51/51/0/0 | 1,902/1,890/0/12 | 631 s |
| Task 1 verify | `20-02-T1-verify.log` | **0** | 51/51/0/0 | 1,902/1,890/0/12 (631.2 s) | about 11 min |
| Task 1 tracer gate (the verify rerun end to end) | `20-02-T1-tracer-gate.log` | **0** | 51/51/0/0 | 1,902/1,890/0/12 (632.9 s) | about 11 min |
| Task 2 RED (targeted) | `20-02-T2-red.log` | 3 (tsc: TS2307, four modules missing) | n/a | n/a | under 1 min |
| Task 2 GREEN pre-commit | `20-02-T2-green.log` | 0 | 39/39/0/0 | 1,902/1,890/0/12 | 641 s |
| Task 2 verify | `20-02-T2-verify.log` | **0** | 39/39/0/0 | 1,902/1,890/0/12 (638.7 s) | about 11 min |
| Task 3 RED (targeted) | `20-02-T3-red.log` | 3 (tsc: TS2307, both modules missing) | n/a | n/a | under 1 min |
| Task 3 GREEN pre-commit | `20-02-T3-green.log` | 0 | 22/22/0/0 | 1,902/1,890/0/12 | 639 s |
| Task 3 verify (with form 17) | `20-02-T3-verify.log` | **0** | 22/22/0/0 | 1,902/1,890/0/12 (641.6 s) | about 11 min |
| Form 17 before the last task commit | `20-02-form17.log` | 0 (`FORM17_OK`) | n/a | n/a | seconds |

- **Targeted runs (form 6; rules file "Validation scope").** Change set: eight new pure modules under `apps/backend/src/csrm/{treatment,reminders,email}` and their seven unit files; no route, grant, schema or contract change, so no `served-operations`, `authorization-matrix` or `contract-catalogue` run was due. Each run: `grading:build`, `tsc -p tests/tsconfig.json`, the task's unit files, then form 6b's computed guard list.
- **The guards moved (form 6b).** The list was computed at run time every time: 81 files, 1,902 tests, identical counts in all seven runs (1,890 passed, 0 failed, 12 skipped). The guards that walk `apps/backend/src` now also read the eight new modules and pass; none changed state. As expected for pure modules with no Strapi import, no write and no file read.
- **Form 17** (Task 3's verify and the standalone `20-01-form17.sh`, unchanged): the frozen `20-gate-static.sh` equals the base's copy, and its `lms-fixed-inputs` and `e2e-helpers` groups pass. No lms fixed input or frozen helper changed.
- **Ruling 4 (A).** Task 3's verify proves no file under `apps/backend/src/platform`, `apps/backend/config`, a package manifest or the lockfile changed since the base, no source names `nodemailer`, `provider-email` or `CSRM_EMAIL_`, and `email-config.ts` reads `readMailConfig` and names no `IDAMBOX_MAIL_` setting.
- **Static:** no module imports `@strapi`; `reminder-rules.ts` imports `./reminder-policy` and holds no policy literal; `reminder-schedule.ts` holds `Etc/UTC`, `5 0 * * *` and `CSRM_REMINDER_SCHEDULE`; `decision-review.ts` reads `acceptanceAuthority`.
- **No route measured:** no web file changed, so no shared first-load module moved (E-1 not triggered). No Playwright run.

**`risk-scale.ts`'s executed names** (no drift from the plan's reliance list): `RISK_RATINGS` (:7), `riskAppetite()` (:439), `acceptanceAuthority(rating, appetite = riskAppetite())` (:449) returning `risk-owner`, `risk-owner-with-executive-approval` or `executive-exception`, and `reviewIntervalMonths(rating, appetite)` (:453) with the defaults 12, 12, 6 and 3 months. `utc-date.ts`'s cited lines (:85, :91, :95, :102, :114, :125) match; `normalizeDateTime` (:135) is used beyond the list. `isEligiblePerson` (:27), `readMailConfig` (:9) and `createMailer` (:18) match.

## Deviations from Plan

**1. [Rule 3 - Blocking plan conflict] The RC2-B1 boot checks are left to 20-15.** The plan's truths say `readCsrmEmailConfig` fails boot with `MAIL_CAPTURE_NOT_ALLOWED` and on an invalid mail setting, and returns one boot warning. But Task 3's behaviour list (written before RC2-B1) says `IDAMBOX_MAIL_PROVIDER=stub` in production → `none`; record 2 says both checks "are written test-first (20-15)"; and 20-15 Task 2's RED requires each case to "fail before `email-config.ts` gains the checks". Building them here would make 20-15's RED pass on arrival. 20-02 therefore builds the modes and the origin check only; the return shape is exactly the one 20-15 names (`{ mode, captureDir, from, webOrigin, available, unavailableReason }`). Executor decision 1 below.

No other deviation: every task ran RED then GREEN, as written. No identifier drifted.

## Executor decisions (pending the pilot's confirmation)

1. **RC2-B1's boot checks belong to 20-15** (deviation 1). For 20-15's pilot to know: Task 3's verify forbids an `IDAMBOX_MAIL_` literal in `email-config.ts`, but 20-15's warning must name `IDAMBOX_MAIL_PROVIDER`. An explicit `stub` and an invalid provider can be told apart from an unset one through `readMailConfig` alone, by reading the same environment with `NODE_ENV` changed (an explicit `stub` stays `stub` under production; an invalid provider stays `unconfigured` under test). Only the warning's text needs the setting's name. 20-15 owns the file then.
2. **`RiskActState` gains `reviewApplicable` and `reviewerMissing`** (required, like every fact), so `decideRiskAct` carries 20-08's review order. `allowedRiskActs` takes `raisedRequest`, so a withheld analyst act is absent (`analystActWithholding` names why), and is `decideRiskAct` filtered.
3. **`TREATMENT_NOT_TRACKED` keys on applicability.** An Accept, null-action or withdrawn risk reads it; a closed Treat risk reads `RISK_CLOSED`, and evidence on it `ATTACHMENTS_CLOSED` (20-01 decision 4). Undo of an incomplete treatment reads `TREATMENT_NOT_COMPLETE`, and of a complete one outside the completer's window `COMPLETION_UNDO_UNAVAILABLE` (record 1).
4. **An analyst act by a part holder who is not an analyst** is 403 with no reason (the analyst grant refuses it first; `TREATMENT_ACT_NOT_PERMITTED`'s approved copy speaks of a treatment). The service identity's 403 also has no reason, as no reason code exists for it.
5. **Capture also needs `NODE_ENV` development**, beyond the development identity the caller passes (defence in depth, matching 20-01 decision 7). In mode none `webOrigin` is null.
6. **Send needs the mailer's sender.** Without `IDAMBOX_MAIL_FROM` every send would fail `MAIL_NOT_CONFIGURED`, so the mode is none and deliveries record `not-configured`. For 20-15: the capture mailer has no `from` unless `IDAMBOX_MAIL_FROM` is set, so the sender passes `from: config.from` on every message, as the unit test does.
7. **`decisionReviewers` for a rating the risk owner accepts** allows the eligible risk owner and a named eligible approver, and is missing only when neither is eligible (the approver stands for an inactive owner).
8. **`decisionReviewCandidates`** takes `reviewer: { documentId, part } | null` (part `risk-owner` or `executive-approver`) and `subjectKind` `acceptance` or `exception`, matching 20-13's facts.
9. **`collapseOnePerPerson` groups by recipient, subject and event** (treatment, decision waiting, decision review, assessment review), not by subject alone, so one person's treatment reminder and review reminder on a Critical Treat risk with an exception both stand (record 2: "one per person per event"). Within the treatment event: overdue, then due soon, then the escalation. Duplicate keys and empty recipients drop.
10. **Reminder ids** must be 1 to 64 of `[A-Za-z0-9_-]` (`RangeError` otherwise), so every key stays within 255 characters and every period within 64 by construction.
11. **The schedule** treats blank as unset, requires lowercase `off`, and checks each field's range (minute 0 to 59, hour 0 to 23, day 1 to 31, month 1 to 12, weekday 0 to 7), steps of 1 or more and ascending ranges.
12. **Email dates use `Intl` en-AU** in UTC, as `report-tables.ts` does, so September reads `Sept` (X-3's own example) and June and July read in full. A date is kept on one line when wrapping (the escalation's analyst line breaks before `12 Mar 2027`).
13. **The email builder refuses** a record number with anything but letters, digits and hyphens (a title cannot pass as one), and a link that is not one absolute http(s) URL or holds whitespace or a control character.
14. **The tracer gate:** both auto flags are false, so the 18-02 precedent applied: Task 1's verify was rerun end to end (EXIT=0) before Task 2.

## Known Stubs

None. The modules are complete pure rules; their callers are later plans.

## Threat Flags

None. T-20-03 is mitigated by the closed input and the minimisation test; T-20-04 by the mode rules, the unit tests and the verify's dependency and settings checks. No endpoint, auth path, file access or schema was added.

## Commits

| Commit | Kind | Subject |
|---|---|---|
| `52ca1935` | RED | test(20-02): expect the tracking rules and the risk's-people refusal order |
| `b96ae802` | GREEN (tracer) | feat(20-02): add the tracking rules and the risk's-people predicate |
| `5aae3d10` | RED | test(20-02): expect decision review dates, reminder periods and the schedule parser |
| `144e36f3` | GREEN | feat(20-02): add decision review rules, the reminder policy and rules, and the schedule |
| `7f520fa9` | RED | test(20-02): expect csrm's email mode over the shared mailer and the minimal reminder email |
| `4750585b` | GREEN | feat(20-02): add csrm's email mode over the shared mailer and the reminder email builder |

## TDD Gate Compliance

Each task has a `test(20-02)` RED commit that failed for its stated reason (TS2307, the modules missing), followed by a `feat(20-02)` GREEN commit whose pre-commit run and verify passed. No refactor commit was needed.

## Next

20-03 (continue `/gsd-execute-phase 20 --ws csrm`).

## Self-Check: PASSED

All 15 created files exist at HEAD and all six task commits exist (checked with `git cat-file -e`).
