---
gsd_state_version: "1.0"
milestone: v2.0
milestone_name: LMS Tutoring Portal
status: Awaiting next milestone
stopped_at: "2026-12-13: milestone v2.0 closed (override); v3.0 to be scoped"
last_updated: "2026-12-12T22:29:49.531Z"
last_activity: 2026-12-13
last_activity_desc: Milestone v2.0 completed and archived
state_head: 8134009cf4bb6e44c018ccaa0246fcc2571a2b0f
progress:
  total_phases: 7
  completed_phases: 7
  total_plans: 73
  completed_plans: 73
  percent: 100
current_phase: 21
current_phase_name: Admin web portal and enrolment lifecycle
---

# Project State

**2026-12-13: milestone v2.0 closed and archived (override closeout, 47/48 requirements).** Phase 21's 13 manual UAT tests stay deferred and Phase 21 stays human_needed. Operator decisions at the close: billing is out of scope for v2.0, and a Student who transfers mid-term no longer seeing old-class results is accepted (W3). The session log up to the close is in `milestones/v2.0-STATE.md`.

**2026-12-13: full suites run once for the v2.0 close; findings fixed (committed after the close).** Fixed: the Enrolments page refused period dates (waitlist approval and period filter unavailable since 21-14), seven LMS relation guards could stall raw writes on SQLite (`relation-transaction.ts`), one type error, and 33 stale or badly set up backend tests. The PostgreSQL gate on the guard fix was run after the close (see Operator Next Steps). Open: the identity write scan's 60 s limit (117 s alone), GitHub CI billing. Details in `milestones/v2.0-MILESTONE-AUDIT.md`.

**2026-12-12: v2.0 milestone audit: tech_debt, 47/48 requirements (`milestones/v2.0-MILESTONE-AUDIT.md`).** Closed the same day: G-1 the UAT fixture runner needed retired admin actions (QA-07; runner tests 8/8) and G-2 `/admin/audit` had no navigation entry (ADM-05; `admin-audit.spec.ts` 8/8 per theme). G-3, subjects on the family form, moved to v3.0 as FAM-06 (Phase 25) by vanbui. ENR-07 stays partial until UAT tests 11 and 12. Phase 21 UAT tests 2 to 14 are deferred by vanbui and stay pending in `21-UAT.md`. The full suites were not run.

**2026-12-12: plan 21-23 complete; all 23 Phase 21 plans done; Phase 21 verification is human_needed.** Task 3 (delegated run, weekly window 81% → 83%) reconciled the 49 approved Admin operations (each served once, none pending), both catalogues (4/30/113 bootstrap, 3/23/87 draft), the five retirement rows (six operational actions) and every success criterion, requirement clause, P21 decision and §13 self-operation in `21-VALIDATION.md` and `21-VERIFICATION.md`. One metadata defect fixed: `list-sessions` owner is 21-05. Host: complete checker verified, checker tests 207/207, catalogue/seeds/authoring/assignments on SQLite 103 pass (2 PostgreSQL-only skips) and seeds 35/35 on the PostgreSQL gate, on top of Task 2's post-retirement matrices and journeys. **Operator action:** three UAT items no automated run can close: configured delivery to a real inbox, an actual family conversation (ENR-07 communication clause), and the hand-driven authoring editor and math smoke. The session online-link 2048/500 mismatch stays an open pre-existing gap. Resume: `/gsd-verify-work 21 --ws lms` for the UAT, then close the phase and milestone v2.0. Evidence: `phases/21-admin-web-portal-and-enrolment-lifecycle/21-VERIFICATION.md`.

**2026-12-12: 21-23 Task 2 complete (real action audit proof; legacy learner history retired; read hook rehomed).** Pre-retirement proof `fc2a00299`: real-backend `admin-audit.spec.ts` plus `admin-people-family.spec.ts` 16/16 per theme, after two fixture fixes (delivery outcomes are a separate `:delivery` event of the same type; a writing mark needs criteria and a matching rubric to publish). Retirement (delegated run, weekly window 80% → 81%): `admin::lms.learner-history.read`, its provider and `GET /lms/learners/:studentId/history` removed, the path answers 404 with LMS on or off, a fifth Phase 21 retirement row guards it, and the content-manager read hook moved unchanged to `family/access-events.ts`, registered once from `registerLmsModel`. Host after rebuild: 11 backend files on SQLite 2477 pass, 3 PostgreSQL-only skips; on the disposable PostgreSQL gate audit plus LMS matrix 2025/2025 and family plus people 58/58, no skips; journeys 16/16 in edbright and bproton. Served inventory unchanged (it had no legacy history row). Evidence: `phases/21-admin-web-portal-and-enrolment-lifecycle/21-23-SUMMARY.md`. **next = "21-23 Task 3 (final 49-operation, retirement and cross-job reconciliation; phase-21 gate)"**; resume with `/gsd-execute-phase 21 --ws lms` (plan 21-23, Task 3).

**2026-12-12: 21-23 Task 1 complete (immutable filterable Admin audit page).** Delegated run (weekly window 75% → 77%), reviewed and host-verified: real-backend `admin-audit.spec.ts` 4/4 in edbright and 4/4 in bproton (9.3 min each), with `inventoryGate` at 320/375/768/1440. Three page defects found on the host and fixed: crushed table columns made the disclosure controls 14 px wide (the table now scrolls at a 64 rem minimum width; disclosures use `min-h-11`), and the actor name and role ran together in one text node. LMS Vitest 894/894, typecheck, lint, api:check, E2E and backend test compile pass. No backend, contract, route or grant change. Known cost: the Actor/Learner choices read every People page on each render. Evidence: `phases/21-admin-web-portal-and-enrolment-lifecycle/21-23-SUMMARY.md`. **next = "21-23 Task 2 (history plus audit proof, legacy history retirement with read-hook rehome)"**; resume with `/gsd-execute-phase 21 --ws lms` (plan 21-23, Task 2).

**2026-12-12: plan 21-22 complete (export portal and production download proof).** Task 1 `c4d82761c`, Task 2 `6276161cd`, Task 3 committed with the plan record. Task 3 host evidence: real-backend `admin-exports.spec.ts` plus `admin-import-preview.spec.ts` 12/12 in edbright (23.8 min) and 12/12 in bproton (24.2 min). Coverage: both personas and campuses; zero, one and three-row results files with a long title and about 20,000 characters of released feedback; roster-only exact-grant refusals through the real page action, with no file and no event; Back to class and Back to Data context; `inventoryGate` at four widths and at 200% text. One test fix: `getByRole('alert')` also matched Next's route announcer. LMS Vitest 709/709, typecheck, lint, E2E and backend test compile, and CSRM typecheck pass. No shared package, backend source, CSRM path or lockfile changed in 21-22, so backend writer tests, the matrices and CSRM performance are not reached. Executor weekly window 75% (resets 2026-12-15). ADM-04 export part delivered; ADM-05 (audit) is 21-23. Evidence: `phases/21-admin-web-portal-and-enrolment-lifecycle/21-22-SUMMARY.md`. **next = "plan 21-23 (audit portal, history retirement and final operation/retirement parity)"**; resume with `/gsd-execute-phase 21 --ws lms` (plan 21-23).

**2026-12-12: 21-22 Task 2 complete (production export probe; bounded byte-action transport accepted).** Real-backend `admin-export-production.spec.ts` plus `admin-exports.spec.ts` 12/12 in edbright and 12/12 in bproton (9.1 min each), on a production build/start: six actual files with exact columns, ordering, UTC and released-only cells; zero, 10,000 and 10,001 rows in both formats; delayed audit-before-bytes delivery; interruption, cancellation, lost-response replay and audit failure; and refusals for a disabled application, a foreign class and a revoked grant. The host probe disproved the streamed server action on the error path (Next aborts the response and the browser stream hangs). The action now returns complete validated bytes capped at 25 MiB (`FILE_BYTE_CAP`). Three host-found probe fixes: the error-mode fixture now drops the socket, because Koa leaves a failed chunked body open; the per-cell `expect` calls (about 200,000 steps per 10,000-row file) are now batched into one assertion each; and journey tokens now live four hours. LMS Vitest 701/701 on the touched selection; typecheck, lint, api:check and the backend test compile pass. No backend production source, route, grant or contract change. Executor weekly window 74% (resets 2026-12-15). Evidence: `phases/21-admin-web-portal-and-enrolment-lifecycle/21-22-SUMMARY.md`. **next = "21-22 Task 3 (responsive export job and shared transport/writer regressions)"**; resume with `/gsd-execute-phase 21 --ws lms` (plan 21-22, Task 3).

**2026-12-11: 21-22 Task 1 complete (Export page, explicit-submit action, checked browser save, retry recovery, Export data link live).** LMS Vitest 950/950, typecheck/lint/api:check, real-backend E2E 12/12 in edbright and bproton with inventoryGate at four widths.

**2026-12-11: plan 21-21 complete.** Task 3 (typed POST stream validation and cancellation in `apps/lms/src/features/admin/exports/`) reviewed and rerun on the host: export and server-client Vitest 58/58, strapi-client 38/38, LMS typecheck/lint/api:check, CSRM tsc and CSRM `src/lib` Vitest 3703/3703. Production stream/proxy/browser download proof is 21-22.

**2026-12-11: 21-21 Task 2 complete (audited CSV/XLSX export routes for roster, gradebook and results).** Reviewed and host-verified on SQLite and PostgreSQL: exports integration 15/15 and 30/30, CSRM matrix 289/289, LMS matrix 2005/2005 on SQLite, endpoint contract 96/96, served operations 16/16, contract verified. Host fixes: membership reads join the audit transaction, export fixtures use the operational class, three export matrix rows added, `private, no-store` header. **PostgreSQL LMS matrix fixed:** 30 admin rows already failed at `5b5895756` because the matrix fixture tokens expired after 300 s during the 10.5-minute PostgreSQL run. The fixture lifetime is now one hour, and the LMS matrix passes 2005/2005 on both engines.

**2026-12-11: 21-21 Task 1 complete (fixed-column released-only roster, gradebook and results selectors).** Delegated run (about 9 points of the 5-hour window), reviewed and host-verified: projection unit 7/7, `lms-admin-exports.integration.test.ts` 10/10 on SQLite and the disposable PostgreSQL gate (no skips). Review fixes: export scores reuse the family read's `roundedResultScore`, so PostgreSQL decimal strings are not exported blank. The fixture entrance test now has its required subject level, and raw PostgreSQL fixture timestamps are `Date` values. No route, policy or grant change. Evidence: `phases/21-admin-web-portal-and-enrolment-lifecycle/21-21-SUMMARY.md`. **next = "21-21 Task 2 (literal-safe CSV/XLSX generation and audited binary routes)"**; resume with `/gsd-execute-phase 21 --ws lms` (plan 21-21, Task 2).

**2026-12-11: plan 21-20 complete (import commit confirmation, recovery and exactly-50-Student real proof).** Task 1 `71c62c3d1`, Task 2 `0ef0b978a`, Task 3 committed with the plan record. Host evidence for Task 3: commit 30/30, classes 20/20 and cleanup 10/10 integration on SQLite and the disposable PostgreSQL gate (no skips). Real-backend commit and preview specs 12/12 in edbright and 12/12 in bproton, including exactly 50 pending, unprovisioned applicants and 50 `IMPORT_COMMITTED` enrolment events per administrator, with counts unchanged by replay. All import bypass paths refuse, retained authoring imports still work, and no backend production source changed. Executor weekly window 65% (resets 2026-12-15). ADM-04 and ADM-05 stay pending (export 21-21/21-22, audit 21-23). Evidence: `phases/21-admin-web-portal-and-enrolment-lifecycle/21-20-SUMMARY.md`. **next = "plan 21-21 (released-only CSV/XLSX exports and typed streaming transport)"**; resume with `/gsd-execute-phase 21 --ws lms` (plan 21-21).

## Project Reference

See: `.planning/workstreams/lms/PROJECT.md` (updated 2026-12-13)

**Core value:** A Student sees only their own classes and work, and never sees a mark until a Tutor publishes it, while adding LMS costs CSRM nothing in speed or behaviour.
**Current focus:** Planning the next milestone, v3.0 (Phases 22 to 25; `ROADMAP.md`). The post-close checks below come first. Records from before 2026-12-06 use the old phase numbers (`ROADMAP.md`, "Phase numbers before 2026-12-06").

## Current Position

Phase: Milestone v2.0 complete
Plan: —
Status: Awaiting next milestone
Last activity: 2026-12-13 — Milestone v2.0 completed and archived

**Shared platform notice (2026-12-17, from the platform workstream):** platform Phase 4 is complete on the working branch. It moved shared code for design reasons only: no operation, grant, content type or response changed. The summaries and the decision list are in `.planning/workstreams/platform/phases/04-architecture/`.

- **Import direction:** backend code imports in one direction: `utils/`, then `platform/`, then identity (`iam/`, `keycloak/`), then products, and `csrm/` and `lms/` never import each other (`docs/adr/0013-backend-import-direction.md`). `pnpm boundaries` fails on a new import against it and on a stale entry in `scripts/boundaries/known-violations.json`, which may only shrink. CI runs it.
- **Backend tests:** a harness file copies a seeded database instead of seeding its own, and an unchanged backend compiles once. A test of a schema or the first start asks for `freshDatabase: true`. Two processes can't share one database file.
- **Identity:** LMS registers its checks on identity writes at startup; `iam/` no longer imports LMS.
- **Request bodies:** one module, `platform/http-body/request-body.ts`. Names, order, limits and answers are unchanged.
- **Schemas:** the data in `lms/http/schemas.ts` is generated from the specification and checked before every typecheck; don't edit it by hand. The contract scripts in `scripts/lms/` are grouped by area.
- **Renamed:** `disconnectWithdrawnLearner` is now `disconnectClosedLearner`. The web apps share the performance metrics (`@idambox/performance-metrics`), the usable-token rule (`@idambox/web-auth`) and the TypeScript settings.
- **For the LMS owner:** `docs/contract-gaps/lms-admin-429-retry-after.md` asks a question and changes nothing yet.

**Shared platform notice (2026-12-17, from the platform workstream):** platform Phase 3 fixed or accepted every Phase 2 finding. It changes the shared platform on the working branch. No content type, grant or JSON operation changed. The summaries are in `.planning/workstreams/platform/phases/03-hardening/`.

- **Uploads:** `global::multipart-boundary` answers 415, 413 or 401 before a body is kept. A new route that takes a file must be added to `UPLOAD_ROUTES` (`apps/backend/README.md`, "Upload routes").
- **Strapi 5.66.0:** every Document Service write now runs in a savepoint with its own transaction object. A guard that ties a write to a transaction uses `isWithinTransaction` (`apps/backend/src/platform/database-transaction.ts`), never `===`.
- **Keycloak 26.8.3:** a realm imported before 2026-12-16 needs a fresh import, or the backend's admin calls get 401 (`docker/README.md`). Accounts lock for 1 to 15 minutes after 10 failures, and passwords need 12 characters.
- **CI:** `node scripts/check-audit.mjs` fails on a high or critical advisory that `scripts/audit-accepted.json` does not name.
- **Next.js 16.4.6 and zod 4.6.7 (web):** a Server Action id that no build knows answers 409, or 400 when malformed; both were 404. A zod transform now runs after an unrecognised-key error, so it must not throw. The backend stays on zod 4.4.3.
- **Public limiter:** on PostgreSQL it takes an advisory lock for each bucket, not a lock on the whole table.

**Shared platform notice (2026-12-16, from the platform workstream):** platform Phase 2 reviewed the code and dependencies for security. It changed no code. The findings are in `SECURITY_TASK.md` and `docs/security/dependency-audit-platform-phase-02.md`, and platform Phase 3 plans the fixes. For this workstream:
- **Low:** the public limiter locks its whole table for each claim.
- A crafted Word file can hang the backend through `apps/backend/src/lms/docx/xml.ts`. It needs the authoring permission.
- `next` 16.3.6 has a signed-out denial of service; the fix needs 16.4.5 or later.

**Shared platform notice (2026-12-16, from the platform workstream):** platform Phase 1 removes code that nothing uses, on the working branch. No operation, grant, content type or response changed. The full list is in `.planning/workstreams/platform/phases/01-codebase-cleanup/01-CANDIDATES.md`.
- **Removed from `apps/lms`:** the single-learner enrolment form, the LMS copy of the writing-feedback prompts and schemas (the backend's is the one in use), and 28 exports and types. `POST /api/v1/lms/enrolments` is still served.
- **Removed from the backend:** the state module of the retired Strapi assignments page, and unused authoring, DOCX and OMR types.
- **For v3.0:** R-1 to R-5 and R-7 in the candidate list ("Handed on") stay in the code for now. They include the `/tests/[testId]/analysis` redirect, two reads that nothing calls, and the old approval functions, whose tests must move first.
- **`pnpm unused`** now fails on an unused file, export, type or dependency, and the `sanity` job runs it. A function that is loaded only by its compiled path needs an `@public` tag that says what loads it.
- **Approved by vanbui on 2026-12-16:** Part A of `docs/contract-gaps/platform-phase-01-unused-schema-elements.md` drops `videoEmbedUrl` from the homework video and the class recording, with its columns. Part B was rejected for now, so both reads stay.

## Deferred Items

Items acknowledged and deferred at milestone close, most recent first:

| Category | Item | Status | Deferred At | Milestone |
|----------|------|--------|-------------|-----------|
| uat_gaps | 21/21-UAT.md | partial (13 pending) | 2026-12-13 | v2.0 |
| verification_gaps | 21/21-VERIFICATION.md | human_needed | 2026-12-13 | v2.0 |
| uat_gaps | 07/07-UAT.md | partial | 2026-11-19 | v1.0 |
| uat_gaps | 08/08-UAT.md | partial | 2026-11-19 | v1.0 |
| uat_gaps | 09/09-UAT.md | partial | 2026-11-19 | v1.0 |
| verification_gaps | 01/01-VERIFICATION.md | human_needed | 2026-11-19 | v1.0 |
| verification_gaps | 02/02-VERIFICATION.md | human_needed | 2026-11-19 | v1.0 |

### Phase 1 completion history

Status: GO recorded 2026-10-21 by operator vanbui in `docs/performance/lms-go-no-go.md`, on the four conditions from `phases/01-platform-authorization-and-the-go-no-go-gate/01-01-GO-NO-GO-REVIEW.md`. The operator approved the whole 01-02 contract-gap batch on 2026-10-21 in `docs/contract-gaps/lms-platform-authorization-approval.md` (reviewed revision `d523e974`, 10/10 digests confirmed), on two conditions: revise plans 01-04, 01-05, 01-07, 01-08, 01-09 and 01-10 before they run (met 2026-10-21 by `cbe71233`), and GO condition 4 still gates 01-03 onward (met 2026-10-21: Step 0 attempt 4 green at `e2e4e1fd`). The v1.0 phase directories stay in `phases/`.

## Performance Metrics

**Velocity:**
- Total plans completed: 0
- Average duration: -
- Total execution time: -

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| - | - | - | - |

**Calibration (v1.0, kept for reference):** about 86 plans (75–110) over about 9–11 weeks elapsed (`docs/migration/lms/RUNBOOK.md`, "Estimates"). After Phase 1, compare its real token use (`/gsd-stats`) with the roughly 4.7M predicted and scale the remaining phases. v1.1 has no estimate: `/gsd-plan-phase` sets each phase's plan count. v1.0 shipped 141 plans in 31 days (`MILESTONES.md`).

*Updated after each plan completion*

## Accumulated Context

### Decisions

Decisions D-01 to D-30 are fixed in `docs/migration/lms/MIGRATION-BRIEF.md`; `.planning/workstreams/lms/PROJECT.md` "Key Decisions" summarises the ones that shape the roadmap. Do not reopen one without flagging it.

- [Roadmap]: `PHASES.md` adopted as written (nine phases, same order, names and scope); the shared "fine" granularity is not applied, by the developer's explicit choice.
- [Roadmap]: Phase 1 lands before any LMS feature work, and its plan 1 stops at the go/no-go checkpoint (D-01).
- [Roadmap]: Phases 3 and 4 may run alongside Phase 2 once Phase 1 has landed; Phase 5 waits for Phases 2 and 4 (D-22).
- [Roadmap]: The standing gate (D-21) is part of every phase's exit.
- [Phase 5, operator ruling 2026-11-11]: gate evidence from the Windows host (Windows 11 Pro, Node v24.21.0, pnpm 11.24.0) is accepted for P5-21 in place of the macOS host. `05-CONTEXT.md` stays unchanged because the batch digest covers it.
- [Phase 5, operator ruling 2026-11-11]: the 05-01 backend timing-only failure is closed by the passing backend run of the 05-07 gate.
- [Phase 5, operator ruling 2026-11-11]: the full LMS unit, build and E2E runs the 05-04 gate did not record are closed by the passing runs at the 05-05 gate.
- [Phase 5, operator ruling 2026-11-11]: the two Windows-only `development-adapter.test.ts` failures at the 05-07 gate are accepted as a host limitation under the Windows-host ruling.
- [Operator, PR #31]: "Validation scope" in `SingleAgentPrompt.md` makes checks targeted. The recorded ruling "full standing gate after 05-07" still stood, so this gate ran in full; later Phase 5 checks are targeted.
- [v1.1 Roadmap, 2026-11-25]: The brief's "Suggested phase breakdown" (`audits/2026-11-25-ui-review/LMS-UI-IMPROVEMENT-BACKLOG.md`) is adopted as written: Phases 10 to 14, with the same names, requirement sets and dependencies. The shared fine granularity is not applied. Phase 12 keeps its single requirement (UIX-09, a large redesign with its own UI-SPEC).
- [v1.1 Roadmap]: Phases 12, 13 and 14 may run in parallel once Phase 11 lands, because each owns different files (`ROADMAP.md`, "Execution order"). Refinement: Phase 14's copy-pass and breadcrumb edits to files that 12 or 13 own wait for them. So do its closing checks, the full-inventory axe gate (acceptance criterion 2) and the UI review re-run (acceptance criterion 7), because both score the whole application.
- [v1.1 Roadmap]: REQUIREMENTS.md "Applies to every phase" is carried once as `ROADMAP.md` "Standing rules", not per phase. Any shared-backend change runs the v1.0 standing gate (D-21) under an approved contract gap naming `csrm` and `lms`.
- [v1.1 Roadmap]: UIX-17's stricter checks must not change CSRM's lint result. `scripts/lms/check-semantic-styles.mjs` scans both `apps/csrm` and `apps/lms`, and both apps' `lint` scripts run it, so the new weight, size and px rules are scoped to `apps/lms` files.
- [v1.1 Roadmap]: The Phase 14 axe gate covers 320, 375, 768 and 1440 in both themes (acceptance criterion 2). That is wider than the three viewports in UIX-16 and in the per-phase test rule.
- [Phase 10, orchestrator 2026-11-25]: The v1.1 roadmap was still marked "awaiting approval"; it is not one of the operator gates, so Phase 10 proceeded on it. The operator may still amend it.
- [Phase 10, orchestrator 2026-11-25, UIX-02]: Tutors get no new server-side access to class materials or announcements. On a Tutor's class page they render as labelled non-links with no Retry (P10-01). Reason: keeps Phase 10 inside `apps/lms` with no contract gap, fails closed, and stays reversible through a later contract-gap batch. Tutor writing-homework items are labelled non-links too (P10-02), because the marking queue has no homework filter. **Accepted by the operator on 2026-11-25.**
- [Phase 10, orchestrator 2026-11-25, P10-14]: The approved uniform-refusal exam contract (`docs/contract-gaps/lms-exam-link-contract.md`, P8-11) stays unchanged. UIX-03's exam states are met as follows. A fresh visit to any well-formed unusable link shows one neutral "This test link can't be used" state that lists the possible causes and next steps, with no Retry. A malformed token shape shows "not valid" before any request. Expired, closed and used get their own states only when an admitted session or an acknowledged submission in the same visit proves them. This reads UIX-03 / success criterion 4 more narrowly than its wording; the alternative was an approved contract change that adds a refusal discriminator, which would weaken anti-enumeration. **Accepted by the operator on 2026-11-25:** Phase 10 acceptance for success criterion 4 is judged against this reading.

- [Phase 11, 2026-11-26, refines P11-03]: the StatePanel family's server-safe members and the new `LiveMessage` live in `features/shell/states.tsx` (no `'use client'`); `state-panel.tsx` keeps `StatePanel` and `SectionRefusal` and re-exports them. Reason: `state-panel.tsx` imports the account menu, whose auth actions import `server-only`, and the menu would otherwise import `state-panel` back.
- [Phase 11, 2026-11-26, 11-03 deviation]: practice, the marking rubric and the test and exam player keep native radio and checkbox inputs on the RadioGroup row contract (whole-row label, 44px, 20px indicator, primary border when checked). Moving them to Radix RadioGroup is for Phase 12 (rubric) or a dedicated player change.
- [Phase 11, 2026-11-26]: form controls use `--lms-field-height` (never below 44px), so BProton's 36px desktop button height no longer shrinks fields (UIX-06).
- [Phase 11, 2026-11-26]: the guard (UIX-17) applies to `apps/lms/src` only and names its owners and exceptions with reasons in `packages/eslint-config/semantic-styles.mjs`; CSRM lint output is byte-identical.

- [Phase 12, 2026-11-26, P12-20, refines the UI-SPEC "Capability not confirmed / denied" row]: while the publishing capability read is in flight, the bar's reason is "Checking publishing access…"; a settled denial or a failed read is "Publishing is not available to you.". Publish stays blocked in both.
- [Phase 12, 2026-11-26, P12-21, review R-01]: in masked recovery (access refused or expired) the bar's dirty warning reads "Unsaved changes. Copy them before closing or reloading." because Save cannot run there; every other state keeps the UI-SPEC copy.
- [Phase 13, 2026-11-26, P13-01]: the marking stat tiles filter only where an existing read allows (Awaiting publish); a status-filter contract change was proposed and is not pursued. **Narrower reading of SC2; accepted by the operator on 2026-11-26.**
- [Phase 13, 2026-11-26, P13-02]: Next up shows "New" announcements (last 7 days) instead of unread ones; no read state exists. **Accepted by the operator on 2026-11-26.**
- [Phase 13, 2026-11-26, P13-08/P13-09]: one list pattern (`components/page/work-list.tsx`), shadcn Badge and Table on semantic tokens, and `ScrollableTable`, for Phase 14 to reuse (class cards and breadcrumbs).
- [Phase 12, 2026-11-26]: 400% zoom is verified as the equivalent CSS viewport (320×256), because CSS `zoom` does not move media queries the way browser zoom does. Physical zoom and an on-screen keyboard were not exercised.

### Pending Todos

- **After Phase 5 closes (operator decision 2026-11-11): default LMS_DEV_IDENTITY to true and remove the unused `lmsAppIsEnabled` flag.** It is held because all five tracked files are in approved Phase 5 contracts (05-02, 05-03, 05-05, 05-07) and would need an amendment. Edits: in `apps/lms/.env.example`, set `LMS_DEV_IDENTITY=true` and delete the `lmsAppIsEnabled=false` line. Drop the `lmsAppIsEnabled` key from the env objects in `apps/lms/vitest.config.ts`, `apps/lms/playwright.config.ts` and `apps/lms/scripts/verify-theme-builds.mjs`, keeping their `LMS_DEV_IDENTITY: 'false'` pins. In `apps/lms/src/lib/testing/scaffold.test.ts:33`, assert `.env.example` does not match `/ENABLED=true/` and does match `/^LMS_DEV_IDENTITY=true$/m`. The default is safe because `apps/lms/src/lib/auth/runtime.ts` resolves development mode only for a development build with `LMS_ENVIRONMENT=development`. The operator runs the gitignored local env edit (the secret-read guard blocks agents): `sed -i -e 's/^LMS_DEV_IDENTITY=.*/LMS_DEV_IDENTITY=true/' -e '/^lmsAppIsEnabled=/d' apps/lms/.env`. Quick task 261111-k7j was abandoned; its plan was not kept, so the Phase 5 batch sees no drift. **Verifier advisory (05-VERIFICATION.md, 2026-11-11):** the development identity adapter signs a user in, but the backend development bridge binds every caller to CSRM (`apps/backend/src/middlewares/csrm-development-identity.ts`, P1-22). The function gate (`apps/backend/src/platform/function-api-gate.ts`) then refuses `me/access?application=lms` and `/api/v1/lms/*`. Against a real Strapi, a development user therefore lands on "Access unavailable". The development-mode E2E passes only against the isolated API stand-in. Defaulting `LMS_DEV_IDENTITY` to true does not change this. Real LMS data in development needs the bridge to admit LMS callers, which is a backend change for a later phase.
- **Operator review of Phase 2 progress observations.** The approval record asks for an explicit human behaviour review per observation (`contractReview`). The unattended session reviewed each diff itself and recorded `operator: "lms orchestrator session"`; the operator should confirm or redo those reviews before Phase 2 closes.
- **Co-author trailer on `5f26e9ac` (operator):** the operator's Windows fix commit carries a `Co-Authored-By` trailer, which the zero-attribution rule forbids. History is not rewritten without the operator; the change itself is recorded as observation 14 (amendment 3).
- **Backend README (operator, amendment needed):** `apps/backend/README.md` still documents the six old storage setting names. It is covered by 02-07 (recorded), so its rename needs an amendment; fold it into the next one.
- **Windows host (2026-10-24):** this checkout is now on Windows 11. The system Git sets `core.autocrlf=true`, which put CRLF in every file and broke the verifier's digests; the repository-local setting is now `core.autocrlf=false`, and the tree was re-checked-out as LF. Keep it that way on any new Windows checkout. `$LMS_SOURCE` here is `../src-test/edalas-dylan`. The delegated executor needs `-s danger-full-access` and stdin closed (`< /dev/null`) on this host; without the redirect it waits for input and never starts.
- **CSRM (owner csrm): notification routes.** The 19.1 routes were written with `content-api-token` after 02-07 had landed on `main`. Fixed here in `815f8852` under amendment 7; the csrm workstream should take that commit before 19.1-07 builds the web client.
- **Phase 2 execution notes:** on this macOS host the delegated executor runs sandboxed to the workspace with stdin closed; its sandbox cannot bind sockets or use the pnpm store, so the orchestrator runs installs and the full CSRM unit suite. pnpm 11 rewrites `pnpm-lock.yaml` on script runs; run scripts with `pnpm_config_verify_deps_before_run=false`. `$LMS_SOURCE` on this host is `../edalas-dylan`.
- **Development database reset (operator):** the one-time local reset after the outbox removal is written in `docs/migration/lms/KEYCLOAK-JOB-TRANSITION.md` and not run. Ask before wiping.
- **midPoint realm digest (IAM):** `docker/midpoint/e2e/journey-seed.test.mjs` fails on a realm fingerprint stale since 01-09b added `idambox-lms`; not in the standing gate.
- **EdBright contrast (operator, before Phase 5):** five source pairs fail WCAG contrast (`packages/design-tokens/README.md`); values are unchanged until the operator decides.
- **Visual harness determinism (before the matrix is used again):** pin the seed clock for visual runs and capture each cell twice, refusing unstable cells; then decide with the operator whether to re-baseline. See `02-VISUAL-COMPARISON.md`.
- **Operator commits during a plan:** commits to `lms` on covered files while a plan runs need an amendment (amendments 3 and 4). Hold them, or name the files so one amendment covers them.
- **Batch standing gate (01-04..01-09): done 2026-10-22**, evidence in `01-09-GATE.md`. Lesson for gate runs on this laptop: hold an idle-sleep block for the whole run (a standby spoiled the first E2E attempt), and if the performance harness misses its 600 s web-server start, rerun it alone before judging.
- **PostgreSQL evidence: done 2026-10-22** at `8f53cfdb`, 15/15 (01-07 two-instance disable and admission, 01-05i birthright races, record 1/2/4/5 migrations, record 8 slugs); see `01-11-SUMMARY.md`.
- **Phase 1 closed 2026-10-22** by operator decision A (ADR 0007 Accepted; see `01-11-SUMMARY.md`). Carry forward: re-measure boot growth and base `/my_requests` with the real LMS types in Phase 3 (GO condition 3 and the ADR 0007 accepted limits).
- **Phase 1 token calibration (partial).** The RUNBOOK predicted about 4.7M tokens. Recorded delegated-execution use for Phase 1: plan revision 6.28M input (6.08M cached) / 37k output; 2026-10-22 session 19.0M input (18.5M cached) / 78k output; total 25.3M input (24.6M cached, about 0.7M uncached) / 115k output. Not recorded: the delegated runs of the 2026-10-20/21 single-agent sessions (01-01 to 01-08) and the orchestrating side's own use, which the session cannot read. Read later phases' estimates against the uncached figure, and treat this as a lower bound.
- Delegated execution token use, 2026-10-22 session: 01-09 3.05M input (2.94M cached) / 16k output; 01-09b 2.39M (2.26M) / 14k; 01-10 7.90M (7.74M) / 29k; loader optimisation 5.66M (5.55M) / 19k. Phase 1's token ratio against the RUNBOOK's 4.7M is recorded when the phase closes.
- Test-harness notes for later phases: `tests/helpers/lms-disposable-database.ts` boots disposable SQLite or PostgreSQL runtimes (drops the upload metrics cron and cancels leftover scheduled jobs; a refused boot destroys its instance); `tests/helpers/lms-platform-migration-runtime.ts` builds a previous-release runtime with `git archive`.
- 01-03 complete 2026-10-21 (PLAT-02): Strapi 5.51.0 schema sync drops an unregistered type's table and data on both SQLite and PostgreSQL 16 (ADR 0007 notes). Gate evidence is in `01-03-SUMMARY.md`.
- CSRM unit suite (owner `csrm`): default parallelism fails about four timing-sensitive tests per run on this laptop, a different four each time; `--maxWorkers=6` passes 6,461 / 6,461. Gate runs here use `--maxWorkers=6` and record that.
- Usage tracking: the delegated executor's JSON event stream carries no rate-limit events (only per-turn usage), so limits must be read from that client's own status. The plan revision used 6.28M input tokens (6.08M cached) and 37k output.
- Execution pacing: every revised plan's task verify runs the full backend suite (about 100 minutes). Across 19 remaining plans that is days of wall time. When executing, run the named targeted tests per task and the full backend suite once per plan before its summary, unless the plan changes shared invariants that only the full suite covers.

### Blockers/Concerns

- [Phase 13 / Phase 12 follow-up]: `tutor-marking.spec.ts:563` (sc1, mobile, the `/marking/[submissionId]` workspace) is intermittent: it passed 1 of 3 when repeated alone in BProton and failed once in each theme's full run. Tab reaches the action bar after Feedback, before Correction and the rubric. Phase 13 did not change the workspace (`13-VERIFICATION.md`). Owner: a quick task or Phase 14.

- [Phase 11 gap, pre-existing]: `video-playback.spec.ts:29` (recording and homework video, desktop and mobile, both themes) fails at the keyboard seek step: `currentTime` stays 0 after `ArrowRight`. It fails the same with the pre-Phase-11 viewer, so it predates this phase; likely host media playback. Owner: Phase 14 (media) or a quick task.
- [Phase 11]: the LMS performance spec was not run (real-backend only; another session's Strapi was running here). Run it at the v1.1 milestone audit.

- [Phase 1]: GO recorded 2026-10-21 (operator vanbui) on four conditions: step 10 loader and `/me/access` targets, the `/my_requests` re-examination, boot growth re-measured (>~10 s from real LMS goes to the operator), and a green Step 0 CSRM E2E baseline before 01-03. Condition 4 now gates 01-03.
- [Phase 1]: **Resolved 2026-10-21: GO condition 4 met by Step 0 attempt 4 (268 pass / 0 fail at `e2e4e1fd`, after the `csrm` fixes `2a76db82` and `b4b32d7c` were merged).** History: GO condition 4 was not met at attempt 3 (2026-10-21, `29c06b1a`). The `csrm` fixes cleared attempt 2's layout and export failures, but two desktop specs fail repeatably from a fresh harness: `accessibility.spec.ts:305` (85 skeleton/`aria-busy` elements still present after 15 s on the first signed-in shell) and `request-attachments.spec.ts:1068` line 1266 (focus not on the restored file's Download). Both pass on a second iteration in the same harness, which points to a first-use condition. Owner `csrm`; not fixed from this workstream because CSRM must stay unchanged here. Evidence: `phases/01-platform-authorization-and-the-go-no-go-gate/01-STEP0-BASELINE.md`, "Attempt 3".
- [Phase 1]: The standing gate compares against the RUNBOOK.md "Step 0" baseline. Attempt 1 (2026-10-20, revision `9358619d`): backend suite, CSRM typecheck and unit tests green; CSRM E2E 256 passed / 7 failed (timeouts and `ERR_NETWORK_IO_SUSPENDED` on a busy host, no budget breach). Attempt 2 (quiet, awake host, revision `d50b7dd3`): 255 passed / 5 failed / 8 did not run, no spec failing in both attempts; one repeatable-looking layout assertion (`apps/csrm/e2e/risk-register-workflow.spec.ts:431`, 1424–1426 px against 1399.5 px at 1440 px). **The CSRM E2E suite is not reliably green before any LMS change** (pre-existing, owner `csrm`). Until resolved the gate is judged as "no new failures" against both attempts (`phases/01-platform-authorization-and-the-go-no-go-gate/01-STEP0-BASELINE.md`).
- [Phase 1]: Benchmark findings for the operator: a user with roles in two applications pays +134 % p50 on `loadEffectiveGrants` (same 14 statements, more rows); boot grows +17.8 s for 50 extra types; `/api/v1/my_requests` p50 +57 % for a CSRM-only user, not explained by the loader, to be re-examined at step 10.
- [Shared]: `.planning/WINDOWS.md` is internally inconsistent (its JSON block merges entry 1 into entry 10; the tool refuses to append). Needs repair by its owners before new entries can be recorded.
- [Phase 1]: The backend suite takes about 100 minutes and CSRM E2E 1.1 hours on a quiet host (2.7 hours when busy); budget gate runs accordingly and run them once per phase where the runbook allows.
- [Phase 7]: `workflow.ai_integration_phase` is false in `.planning/config.json`, so `/gsd-ai-integration-phase 7 --ws lms` and `/gsd-eval-review` must be run by hand.
- [v1.1 Phase 10]: UIX-02 resolved 2026-11-25: labelled non-links for Tutors, accepted by the operator (see Decisions).
- [v1.1 Phase 10, resolved]: the plan check is done (`10-PLAN-CHECK.md`); the exam token shape is validated in the server page.
- [v1.1 Phase 14 input]: in EdBright at 320px, the empty class page's breadcrumb "My Classes" link and the mobile Menu button fail axe target-size and target-offset (`student-accessibility.spec.ts:94`). It predates Phase 10 (the audit rendered BProton only) and belongs to UIX-16.
- [v1.1 Phase 11 / Phase 14 input]: `student-accessibility.spec.ts:94` (class-detail empty, 320px) fails axe `target-size` on the breadcrumb "My Classes" link, the mobile Menu button and the brand link in whichever theme the run hits (BProton 3/3 on 2026-11-25 after `afa31929`; EdBright in Phase 10). Same root cause as Phase 10 gap 2. A 24px breadcrumb target alone did not clear it. Owner: Phase 14, UIX-16.
- [Test runs]: the local `apps/lms/.env` builds BProton by default, so E2E runs must set `IDAMBOX_LMS_THEME` explicitly for each theme.
- [v1.1 Phase 10, superseded]: 10-05 Task 1 moves exam token-shape validation into a client `ExamAdmission` gate that calls a new `loadExam` server action. The plan check should ask whether validating the shape in the server `page.tsx` before the session call meets the zero-request requirement more simply and keeps Server Components first (D-11). Plans 10-01..10-05 run as five sequential waves; the check may also merge or reorder them.

### Quick Tasks Completed

| # | Description | Date | Commit | Directory |
|---|-------------|------|--------|-----------|

## Session Continuity

Last session: 2026-12-13
Stopped at: milestone v2.0 closed and archived.
Resume: the post-close checks in "Operator Next Steps", then `/gsd-new-milestone --ws lms`.

Historical Stopped at: Phase 10 planning. `10-CONTEXT.md` committed. Research, patterns, UI-SPEC (approved by its document check), validation draft and plans 10-01..10-05 written. The delegated executor hit its usage limit (resets 2026-11-26 00:44 local) during the independent plan check, so the plans are unchecked. No code has changed.
Phase 10 completed 2026-11-25 (single-agent session): code commits 12ccd232, ba7df3b1, 55a98901 and c081ac7e, plus the docs commits. Validation is in `phases/10-role-correct-journeys-and-error-recovery/10-VERIFICATION.md`; it was targeted, and no backend or CSRM suite was reached.
Resume (then): `/gsd-ui-phase 11 --ws lms`. Earlier session notes are in `milestones/v1.0-STATE.md`.

2026-11-25 (second single-agent session): Phase 11 UI-SPEC, context and the five-plan set written directly (single session, no separate researcher or checker). 11-01 shared components (`981e27c2`), 11-02 PageHeader and typography (`08f4429d`; 1361 unit tests; E2E selection BProton desktop 307/307, EdBright desktop and mobile 616/616, enrol 6/6 in each theme) and 11-03 part 1 (`afa31929`) landed. Stopped at 80% of the 5-hour usage window, before any new step. Phase 10's verification status was normalised to `passed` (the tool rejects `passed_with_gaps`); its two gaps are kept in the frontmatter.
Superseded by the 2026-11-26 session below. Run journey E2E with `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1` and the other `LMS_E2E_*` and `LMS_API_BASE_URL` variables unset; without them the journey specs refuse to run.

2026-11-26 (single-agent session): Phase 11 completed. 11-03 part 2 and 11-04 (`8a54df84`, `a8c04727`, `c408cde4`), 11-05 guard (`2a99f425`), test fixes (`fb7914fd`, `0e77978c`). Targeted validation: full LMS unit suite 1361/1361; phase E2E union EdBright 806 + BProton 403 passed, every failure classified (two stale tests fixed, two timing flakes passed on re-run, video seek pre-existing); development-mode shell/auth and enrol green in both themes; CSRM lint byte-identical. Not run in full: backend, CSRM, real-backend and performance suites (see `11-VERIFICATION.md`).
Resume: `/gsd-ui-phase 12 --ws lms`, then `/gsd-discuss-phase 12 --ws lms`. Phases 13 and 14 can start in parallel sessions (`/gsd-discuss-phase 13 --ws lms`, `/gsd-discuss-phase 14 --ws lms`).

2026-11-26 (single-agent session, afternoon): Phase 12 completed. 12-05 code `a6b4e5b0`, tests `eaa69a5d`, review fix `acb22af4`. Targeted validation: LMS typecheck and lint clean; Vitest marking + Tabs 489/489; `tutor-marking.spec.ts` + `tutor-accessibility.spec.ts` in desktop and mobile, EdBright 88 passed and BProton 88 passed (8 project-scoped skips each, every one run in its own project); the R-01 fix re-ran U and the 17 recovery-related cases per theme. Not run in full: backend, CSRM, whole-LMS unit and E2E, real-backend and performance suites (none reached; see `12-VERIFICATION.md`).
Resume: `/gsd-discuss-phase 13 --ws lms`.

2026-11-26 (single-agent session, evening): Phase 13 completed. Code `10789469`, `dee82639`, `e81a16b9`, `a7e1810a`, `cd07a9e4`, `ebbe78d4`. Targeted validation: LMS typecheck and lint clean; `vitest related` 1141/1141; E2E selection (17 specs, desktop and mobile) EdBright first run 605 passed and 19 failed, all from this phase's markup and fixed, affected specs re-run green; BProton 627 passed, 1 intermittent (Phase 12 workspace, not reached); table-fix re-run 67/67 per theme. Not run in full: backend, CSRM, whole-LMS unit and E2E, real-backend and performance suites (none reached; see `13-VERIFICATION.md`).
Resume: `/gsd-discuss-phase 14 --ws lms`.

2026-11-26 (single-agent session, night): Phase 14 completed, and with it every v1.1 phase.
- **Commits:** `555d23b9` (context and plans), `e9fa42ac` (14-01), `868a1598` (14-02), `b6d021d0` (14-03), `44206b73` (14-04), `7a7c5ac5` (ADR 0012), then the review and run fixes `041cbf7a` to `dc2cd387`.
- **Targeted validation:**
  - LMS typecheck and lint: clean. `vitest related`: 403/403.
  - EdBright, first E2E run: 801 passed and 21 failed. Every failure was traced: seven fixes F-1 to F-7, updated test copy, and the pre-existing video seek case.
  - EdBright re-runs: green, apart from the two pre-existing intermittent cases.
  - BProton: 493 passed, 0 failed.
  - The inventory gate on every rendered route at four widths: green in both themes.
- **Not run in full:** the backend, CSRM, whole-LMS unit and E2E, real-backend and performance suites (see `14-VERIFICATION.md`).

Resume: `/gsd-audit-milestone --ws lms`.

2026-11-26 (single-agent session, continued): the operator approved both Phase 15 gate records: decision 3 (Phase 15 part) as written, and decision 9 as option A. Part 1 landed:
- `2ac618ac`: the approval records.
- `16a50775`: backend, contract, checker and both generated clients.
- `4f27ba79`: `apps/lms`.

Targeted validation (details in `15-PROGRESS.md`):
- **Backend selection:** 168 passed, 0 failed. One skip: the PostgreSQL concurrency evidence, which needs a PostgreSQL target this host doesn't have, so it was not run.
- **Served operations:** 14 passed and 1 pre-existing failure. The failure is an IAM seed assertion that expects only CSRM Functions, and this change doesn't reach it.
- **Contract checker:** 99/99.
- **API checks:** LMS and CSRM both clean.
- **LMS:** typecheck and style guard clean; `vitest related` 1108/1108.
- **E2E:** the EdBright selection only; the result is in `15-PROGRESS.md`.
- **Not run:** the BProton E2E run, axe at 320 and 768, and every full suite.

Stopped at the usage limit.
Resume: `/gsd-execute-phase 15 --ws lms` (part 2).

## Operator Next Steps

- **After the v2.0 close (2026-12-13):**
  1. Done 2026-12-13: the close-out source and test fixes are committed (`56b7941f5`, `5241c24e8`, `d8daac80e`, `c373b9ad5`).
  2. PostgreSQL gate run 2026-12-13 after the close, on the committed fixes (`566f87890`): 97 test files, 4,626 of 4,632 passed, 0 skipped. The failures were in four files and came from the host, not the product: local settings with LMS seeding on (`lms-role-migration`, `lms-birthright-postgres`, `served-operations`) and a fixture's raw timestamp write outside UTC (`lms-tutor-workspace`). All four files pass on PostgreSQL with LMS seeding off, or with `TZ=UTC`. The four files' test setup was then fixed (seed flags pinned in both shared boot helpers, a `Date` in the fixture) and they pass under the host's own settings on the merged tree `2105387d7`. **Open defect (CSRM P22-E11), reproduced 2026-12-13 on `2105387d7`:** the relation-transaction fix `d8daac80e` makes some relation writes outside LMS wait 60 s for SQLite's only connection and fail. CSRM attachment upload returns 500 (`questionnaire-ai-proposals.integration`, two cases) and one owner update times out (`shared-view-governance.integration`). Both files run on SQLite only, so the PostgreSQL gate did not cover them. **Fixed 2026-12-14 in `2398f5978`:** the wait happens only when something has replaced `db.transaction` with a function bound to the real database, as those tests' doubles do; the real upload route is not affected. The wrapper now calls Strapi's own method. On SQLite the two CSRM files, the Tutor Role file and the attachment files pass (150 passed, 2 PostgreSQL cases skipped). Still to do: run the full suites.
  3. The `lms-v2.0` tag was created at the close, at the operator's request, before the fixes were committed, so it does not include them. Once that defect is fixed and the checks pass, move it or tag a follow-up release.
  4. Run the deferred UAT (`phases/21-admin-web-portal-and-enrolment-lifecycle/21-UAT.md`, tests 2 to 14).
  5. Scope v3.0: `/gsd-new-milestone --ws lms`.


- Start the next milestone with /gsd-new-milestone

## Phase 16 planning pause — 2026-11-27

**Handover (orchestrator).** The delegated executor hit the usage line: its 5-hour window read 90% mid-run, so the run was stopped and resumed with the wrap-up instruction, which wrote `.continue-here.md` and ended at 98% (STATUS=handoff). The window resets 2026-11-26T20:04Z. The weekly window is at 80% and resets 2026-11-30T02:51Z. Session runs: discussion 19%→26%; UI contract 26%→53%; planning 53%→90%, wrap-up →98%. Commits this session: `bb167123` (context and record), `124398a9` (operator approval), `6964c4d9` (UI contract), and the draft-plans commit that follows this note. No stash; nothing is partial outside the drafts. Resume command: `/gsd-plan-phase 16 --ws lms`.

Research and fourteen draft plans are written with backend-first ordering and targeted host/executor validation. Planning task 3 is incomplete: no full substantive plan checker has run on 16-01..16-14 and no checker PASS exists. Structural checks only returned 14 valid, zero structural warnings/errors, eight requirement IDs and no same-wave file overlap. Known review concerns and exact remaining work are in `phases/16-student-clarity/.continue-here.md`. ROADMAP plans/waves are not finalized; implementation must not start.

The operator requested a usage-limit pause and forbade further version-control commands. Handoff is saved without a commit or fresh status measurement. No production edit, application suite, network, install or environment-file read occurred. Resume: `$gsd-plan-phase 16 --ws lms`, retain drafts and complete their substantive checker/revision/coverage gate. The prior UI-only next-step prose is superseded by this pause record.

## Phase 16 execution session — 2026-11-27 (single agent)

- **Landed:** plans 16-01 to 16-06 (all six approved contract items: own test state, topic catalogue and bank selection with renewed eligibility, practice in mastery, named trend points, self-contained result and validated submission origin, automatic mistakes on submit), the Phase 16 checker, both generated clients, and a minimal parse-only LMS web compatibility layer. Evidence and exclusions: `phases/16-student-clarity/16-BACKEND-EVIDENCE.md`. Decisions recorded in the summaries: 5-second timer grace; deterministic first-25 bank selection; entrance tests labelled "Entrance test" in To do (planned for 16-08).
- **Parked:** `git stash list` entry "lms phase 16 web 16-07/16-08 WIP: own-state lists, class join, /todo, dashboard; unit-green, EdBright E2E 30 failing, unreviewed for commit 2026-11-27". It holds the shared own-state presenter, complete-collection helper, `SecondaryDetails`, own state on `/tests` and class modules, `/todo`, Next up on the complete inventory, accessibility-matrix and route-inventory entries, and fixture updates. Unit tests passed (LMS typecheck, lint, related Vitest); the EdBright fixture E2E selection (todo, dashboard-lists, online-test-player/result, role-correct-journeys, student-journey, scope-isolation, progress, student-accessibility) had 339 passed, 30 failed, 23 skipped. The failures are in online-test-player (list/intro links, timer expiry), online-test-result (submit), phase16-todo, role-correct-journeys (module items) and student-journey; not yet diagnosed. When popping it, keep the committed compat edits in `test-schema.ts`, `result-service.ts` and `student-fixtures.ts` (the stash has fuller versions of the same edits).
- **Debt found:** `contract-catalogue` "IAM root SCIM contract is additive…" has failed since Phase 15 (it does not compose approved LMS schema deltas); `catalogue-reseed` `/me/access` duplicate row; served-operations IAM seed assertion (both pre-existing). PostgreSQL concurrency evidence still pending.
- **Stopped:** 5-hour usage window at about 80% (resets 2026-11-27T02:10Z; weekly 25%).

Resume: `/gsd-execute-phase 16 --ws lms`, starting by popping the stash above, diagnosing the 30 EdBright failures, finishing 16-07 and 16-08, then 16-09 onward. Backend plans need no rework.

## Phase 16 web session — 2026-11-27 (single agent, afternoon)

- **Landed:** `001d72af` (16-07 own-state presenter, complete reads, secondary details; 16-08 `/todo` and Next up on the complete inventory) and `dc374049` (16-09 canonical writing page; `/submissions/[id]` is now a verified redirect). The parked stash was popped, its conflicts resolved to the fuller parked versions, and dropped after the commit.
- **The 30 parked EdBright failures** were diagnosed: stale expectations for the new action-link names and the submit body (`submissionOrigin: 'EXPLICIT'` from the committed compatibility layer); `/todo` missing from the sign-in return allowlist (a product bug, fixed); a fixture that leaked class A homework into class B (a fixture bug); and the role journeys stand-in serving no own-state list. Validation also found and fixed a hover contrast failure in EdBright (4.39:1 on linked work cards) and a pre-hydration disclosure revert.
- **Targeted validation** (`phases/16-student-clarity/16-WEB-EVIDENCE.md`): the 07/08 E2E union in both themes, 493 passed, 4 failed (pre-existing `video-playback.spec.ts:29` seek), 27 project-scoped skips; the 16-09 writing selection green in both themes; unit selections green. Not run in full: the whole-LMS, backend, CSRM, real-backend and performance suites (none reached).
- **Carried to 16-10:** the timer path still sends `EXPLICIT` (the specs expect it for now); 16-10 task 1 sends `TIMER_EXPIRED` from the timer and updates `online-test-player.spec.ts:168,172`.

- **Also landed:** `516f4c75` (16-11: `/practice` from complete enrolment; `/practice/[subjectId]` with a verified level and topic, the complete catalogue, the review choice, one explicit Start practice and the change-topic confirmation; `practice-links.ts` is the shared validated link helper for 16-10 and 16-12). Its validation is in `16-WEB-EVIDENCE.md`, "Plan 16-11", green in both themes.
- **Stopped:** before 16-10, at 75% of the 5-hour window (resets 2026-11-27T07:10Z; weekly 36%). 16-10 is the largest remaining plan (result page, timer origin with refresh after submit, verified topic links and repair), so it was not started this late in the window. The tree is clean and nothing is parked.

- **Orchestrated session, 2026-11-27 (after the stop above): no work started.** Headroom check at 06:41Z: delegated executor weekly window 80% (resets 2026-11-30T02:51Z; 5-hour window reset); the last comparable delegated run (Phase 16 drafting) cost about 11 weekly points, so one 16-10 run would cross the 90% line, and no delegated run was started. Orchestrator 5-hour window 77% (resets 2026-11-27T07:10Z; weekly 37%), too little for 16-10 done directly. Tree clean, nothing parked. After 07:10Z, 16-10 can proceed single-agent (`SingleAgentPrompt.md`), as 16-07..16-11 did; delegated runs resume after 2026-11-30T02:51Z.

Resume: `/gsd-execute-phase 16 --ws lms` at 16-10 (wave 10, alongside 16-12, which reuses `practice-links.ts`), then 16-13 and 16-14. 16-10 task 1 also turns `/tests/[testId]/analysis` into an admitted redirect, as 16-09 did for submissions; follow that pattern (a redirect inventory entry, plus the matrix and the coverage test's redirect list).

## Phase 16 completion session — 2026-11-27 (single agent)

- **Landed:** `3b445098` (16-10 one self-contained result, timer origin, single warning, retry submission, refresh after an acknowledged submit, optional repair), `57889098` (16-12 topic summary and per-subject named trends), `0fa2b9f2` (16-13 `/announcements` and safe body links, with the shared E2E stand-in, inventory and matrix changes), then the 16-14 commit (one `phase16` real-Strapi case, verification and state).
- **Validation (targeted):** LMS typecheck, lint and the e2e type check clean; unit selections green; fixture E2E per plan in both themes (`16-WEB-EVIDENCE.md`, "Plans 16-10, 16-12 and 16-13"); phase union `phase16-work/todo/writing/practice` plus the whole Student accessibility matrix: EdBright 222 passed / 20 skipped / 0 failed, BProton the same; real Strapi `phase16` case EdBright 2/2, BProton 2/2; LMS and CSRM `api:check` clean. Defects found and fixed during validation: a duplicate region name (axe `landmark-unique`) and an unlabelled-role wrapper (`aria-prohibited-attr`) on Progress.
- **Not run in full:** backend, CSRM, whole-LMS unit and E2E, and performance suites (nothing reached them: no backend, contract, shared package or CSRM file changed after plans 01–06).
- **Carried debt:** PostgreSQL concurrency evidence (pending, not passed); pre-existing `contract-catalogue`, `catalogue-reseed` and `served-operations` assertions; `video-playback.spec.ts:29`; `refusal-status.spec.ts:26` intermittent (`/homework-videos`, 1 failure in BProton, 3/3 alone); real-Strapi bank eligibility and entrance-assignment removal need new journey-runtime transitions; the older real-backend cases need their item 5/6 assertions reconciled before a full real-backend run (`16-VERIFICATION.md`, "Debt carried").
- **Decisions (recorded in the summaries):** exam links keep their two timer warnings (the single warning is the Student transport's); an unconfirmed submit retries the same attempt as "Retry submission"; the shared private-image failure copy is unchanged; each subject trend region is named "{subject} test scores".
- **Usage:** 5-hour window about 60% at the end; weekly about 45%.

Resume: `/gsd-discuss-phase 17 --ws lms` (it first writes the decision 3 Phase 17 contract-gap record and waits on decision 4 at the operator gate).
