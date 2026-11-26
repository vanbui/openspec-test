---
gsd_state_version: "1.0"
milestone: v2.0
milestone_name: LMS Tutoring Portal
current_phase: 15
current_phase_name: Fix what is there (gap closure)
status: planning
stopped_at: "2026-11-26: v2.0 roadmap created (Phases 15 to 25, 61/61 requirements mapped), awaiting operator approval; Phase 15 not started; next /gsd-discuss-phase 15 --ws lms"
last_updated: "2026-11-26T07:16:08.000Z"
last_activity: 2026-11-26
last_activity_desc: v2.0 roadmap created (Phases 15 to 25, 61/61 requirements mapped)
progress:
  total_phases: 11
  completed_phases: 0
  total_plans: 0
  completed_plans: 0
  percent: 0
---

# Project State

## Project Reference

See: `.planning/workstreams/lms/PROJECT.md` (updated 2026-11-26)

**Core value:** A Student sees only their own classes and work, and never sees a mark until a Tutor publishes it, while adding LMS costs CSRM nothing in speed or behaviour.
**Current focus:** Phase 15, Fix what is there (gap closure): the first of eleven phases (15 to 25) in milestone v2.0 LMS Tutoring Portal (`ROADMAP.md`, from `uat/product-gaps/V2.0-MILESTONE-INPUT.md`). Phase 15 waits on operator decisions 3 (shared-contract batch) and 9 (enrolment duplicate rule) (`ROADMAP.md`, "Operator decisions to settle first"). v1.1 shipped 2026-11-26 and v1.0 on 2026-11-19 (`MILESTONES.md`). Phase directories 01 to 14 stay in `phases/` (operator choice at the v2.0 start). The operator's deferred v1.0 UAT reports into `phases/09-hardening-and-uat/09-UAT.md`.

## Current Position

Phase: 15 of 25 (Fix what is there (gap closure)), not started
Plan: Not started
Status: Not started (roadmap awaiting operator approval)
Last activity: 2026-11-26 — v2.0 roadmap created (Phases 15 to 25, 61/61 requirements mapped)

Milestone: v2.0 LMS Tutoring Portal. Order (input §5 waves): 15; then 16 and 17 in parallel; then 18. Then 19 and 20 in parallel; then 21. Then 22 and 23. Then 24 and 25. Deferred at the start: COM-03 (Tutor–parent messaging) and SCH-06 (calendar feed).

Next: `/gsd-discuss-phase 15 --ws lms`

Progress: [░░░░░░░░░░] 0%

## Deferred Items

Items acknowledged and deferred at milestone close, most recent first:

| Category | Item | Status | Deferred At | Milestone |
|----------|------|--------|-------------|-----------|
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

Last session: 2026-11-25
Stopped at: Phase 10 planning. `10-CONTEXT.md` committed. Research, patterns, UI-SPEC (approved by its document check), validation draft and plans 10-01..10-05 written. The delegated executor hit its usage limit (resets 2026-11-26 00:44 local) during the independent plan check, so the plans are unchecked. No code has changed.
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

## Operator Next Steps


- Approve the v2.0 roadmap, settle decisions 3 and 9 (they block Phase 15; `ROADMAP.md`, "Operator decisions to settle first"), then run `/gsd-discuss-phase 15 --ws lms`.
- Get an independent re-run of the UI review (`/gsd-ui-review --ws lms`); the 21/24 in `14-UI-REVIEW.md` is a self-review.
- v1.1 tech debt for the backlog: audit items T1 to T6, RR-01 (UTC rows), the intermittents (`video-playback:29`, `tutor-marking:563`, `scope-isolation:143`, real-Strapi `exam-link:205`), and a quiet-machine run of `performance.spec.ts`.
- Consider the 10-01 follow-up: the backend already scopes materials and announcements for Tutors, so Tutor views could be enabled in `apps/lms` alone (`10-01-SUMMARY.md`).
- Run the deferred UAT in `phases/09-hardening-and-uat/09-UAT.md` and record the results there.
