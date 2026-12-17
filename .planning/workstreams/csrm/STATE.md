---
gsd_state_version: "1.0"
milestone: v2.0
milestone_name: Assessment Lifecycle and Oversight
status: Awaiting next milestone
stopped_at: "2026-12-15: milestone v2.0 closed (override); next milestone to be scoped"
last_updated: "2026-12-14T21:37:10.327Z"
last_activity: 2026-12-15
last_activity_desc: Milestone v2.0 completed and archived
state_head: 55ff04b062fd023d244ff2c158074eab178935cc
progress:
  total_phases: 16
  completed_phases: 16
  total_plans: 293
  completed_plans: 293
  percent: 100
current_phase: 22
current_phase_name: Admin role and configurable lists
---

# Project State

**2026-12-15: milestone v2.0 closed and archived (override closeout, 53 of 55 requirements ticked, all 55 verified).** The operator acknowledged 33 open items and deferred the pending operator checks. The full log up to the close, with every decision, gate record and performance metric, is in `milestones/v2.0-STATE.md`.

## Project Reference

See: `.planning/workstreams/csrm/PROJECT.md` (updated 2026-12-15)

**Core value:** Make a complex cyber-risk workflow simple and auditable while keeping Security Analysts—not AI—in control of assessment review and release.
**Current focus:** Planning the next milestone. The post-close checks under "Next Action" come first.

## Current Position

Phase: Milestone v2.0 complete
Plan: —
Status: Awaiting next milestone
Last activity: 2026-12-15 — Milestone v2.0 completed and archived

**Shared platform notice (2026-12-17, from the platform workstream):** platform Phase 4 is complete on the working branch. It moved shared code for design reasons only: no operation, grant, content type or response changed. The summaries and the decision list are in `.planning/workstreams/platform/phases/04-architecture/`.

- **Import direction:** backend code imports in one direction: `utils/`, then `platform/`, then identity (`iam/`, `keycloak/`), then products, and `csrm/` and `lms/` never import each other (`docs/adr/0013-backend-import-direction.md`). `pnpm boundaries` fails on a new import against it and on a stale entry in `scripts/boundaries/known-violations.json`, which may only shrink. CI runs it.
- **Backend tests:** a harness file copies a seeded database instead of seeding its own, and an unchanged backend compiles once. A test of a schema or the first start asks for `freshDatabase: true`. Two processes can't share one database file.
- **Moved out of `api/` (A6, approved for Dylan on 2026-12-17):** request people to `csrm/people/request-people.ts`, the risk history to `csrm/risk-history.ts`, the questionnaire proposal envelope, the AI run record and the AI provenance to `csrm/ai/`, and assessment participation to `csrm/assessment-participation.ts`. Its repository stays in `api/`.
- **To `platform/`:** the spreadsheets, the OpenAI-compatible client (`platform/ai/`) and the storage provider (`platform/files/`).
- **AI jobs** are stored platform jobs. A job cut off by a restart runs once more; one that fails on its own waits for an analyst, as before.
- **Web:** the risk table view's grid and export logic is the `@idambox/risk-table-view` package. The import, generation-job and person-batch screens share their state through `use-import-flow`, `use-generation-job` and `use-person-batch`; their markup is unchanged. `TREATMENT_REPORT_DUE_WINDOW_DAYS` is now `ALERT_DUE_SOON_WINDOW_DAYS`, and `pnpm unused` fails on a second name for an export.
- **Known intermittent:** `e2e/exports-and-imports.spec.ts:470` on mobile sometimes fails an axe contrast check on the import's first step (Phase 3 saw it too).

**Shared platform notice (2026-12-17, from the platform workstream):** platform Phase 3 fixed or accepted every Phase 2 finding. It changes the shared platform on the working branch. No content type, grant or JSON operation changed. The summaries are in `.planning/workstreams/platform/phases/03-hardening/`.

- **Uploads:** `global::multipart-boundary` answers 415, 413 or 401 before a body is kept. A new route that takes a file must be added to `UPLOAD_ROUTES` (`apps/backend/README.md`, "Upload routes").
- **Strapi 5.66.0:** every Document Service write now runs in a savepoint with its own transaction object. A guard that ties a write to a transaction uses `isWithinTransaction` (`apps/backend/src/platform/database-transaction.ts`), never `===`.
- **Keycloak 26.8.3:** a realm imported before 2026-12-16 needs a fresh import, or the backend's admin calls get 401 (`docker/README.md`). Accounts lock for 1 to 15 minutes after 10 failures, and passwords need 12 characters.
- **CI:** `node scripts/check-audit.mjs` fails on a high or critical advisory that `scripts/audit-accepted.json` does not name.
- **Next.js 16.4.6 and zod 4.6.7 (web):** a Server Action id that no build knows answers 409, or 400 when malformed; both were 404. A zod transform now runs after an unrecognised-key error, so it must not throw. The backend stays on zod 4.4.3.

**Shared platform notice (2026-12-16, from the platform workstream):** platform Phase 2 reviewed the code and dependencies for security. It changed no code. The findings are in `SECURITY_TASK.md` and `docs/security/dependency-audit-platform-phase-02.md`, and platform Phase 3 plans the fixes. For this workstream:
- `next` 16.3.6 has a signed-out denial of service; the fix needs 16.4.5 or later.
- R-08-39 no longer holds, R-08-04 and R-08-44 hold in part, and R-08-02 and R-08-37 need rewriting (`.planning/workstreams/platform/phases/02-security-review/02-COVERAGE.md`).

**Shared platform notice (2026-12-16, from the platform workstream):** platform Phase 1 removes code that nothing uses, on the working branch. No operation, grant, content type or response changed. The full list is in `.planning/workstreams/platform/phases/01-codebase-cleanup/01-CANDIDATES.md`.
- **Removed from `apps/csrm`:** 112 exports and types, and the `@radix-ui/react-dialog`, `date-fns` and `jose` dependencies.
- **For the v3.0 rebuild (R-6):** the unused shadcn/ui parts stay until it chooses its primitives: `pagination`, `scroll-area`, `tabs` and 23 parts of others.
- **`pnpm unused`** now fails on an unused file, export, type or dependency, and the `sanity` job runs it. A function that is loaded only by its compiled path needs an `@public` tag that says what loads it.
- **Approved by vanbui on 2026-12-16:** Part A of `docs/contract-gaps/platform-phase-01-unused-schema-elements.md` drops `csrm-question.reviewComment` and its column.

## Decisions

The decisions of v1.0 (`milestones/v1.0-STATE.md`) and v2.0 (`milestones/v2.0-STATE.md`, `NEXT-WAVE-DECISIONS.md`) stay binding unless a later decision reverses them.

## Risks and Open Decisions

- **INT-02 (Keycloak):** implemented, flag-gated, and off in development (ADRs 0002 to 0004). The remaining risk is at deployment: a Keycloak environment and the flags. See `milestones/v2.0-STATE.md` for the full note.
- **PostgreSQL acceptance (R-08-37):** open, and required before any PostgreSQL deployment of CSRM. It also owns Phase 21's query fan-out and index items (below).
- **Phase 8 residuals** (`docs/security/phase-08-residual-risks.md`): the proxy topology (R-08-04), log retention (R-08-13) and CSP reporting (R-08-07) stay open until deployment. R-08-36 is narrowed to in-flight job coordination.
- **The Admin's authority over its own acceptance rules (Phase 22, P22-E1 item 11):** accepted knowingly. The appetite has no floor, peer approval can be set to `off`, the Admin's AI ceiling overrides the deployment variable, and the Admin may also be a risk owner or executive approver. The change log, the round's criteria snapshot and the access review compensate. The operator should decide whether a segregation-of-duties rule is wanted.

### Quick Tasks Completed

v2.0's quick tasks are listed in `milestones/v2.0-STATE.md`; their directories stay in `quick/`.

| # | Description | Date | Commit | Directory |
|---|-------------|------|--------|-----------|

## Deferred Items

Items acknowledged and deferred at milestone close, most recent first:

| Category | Item | Status | Deferred At | Milestone |
|----------|------|--------|-------------|-----------|
| uat_gaps | 17/17-UAT.md | testing (11 pending) | 2026-12-15 | v2.0 |
| uat_gaps | 17.1/17.1-UAT.md | testing (3 pending) | 2026-12-15 | v2.0 |
| uat_gaps | 19/19-UAT.md | testing (8 pending) | 2026-12-15 | v2.0 |
| uat_gaps | 19.1/19.1-UAT.md | testing (8 pending) | 2026-12-15 | v2.0 |
| uat_gaps | 20/20-UAT.md | pending (4 pending) | 2026-12-15 | v2.0 |
| uat_gaps | 22/22-UAT.md | partial (16 pending) | 2026-12-15 | v2.0 |
| verification_gaps | 07/07-VERIFICATION.md | human_needed | 2026-12-15 | v2.0 |
| verification_gaps | 22/22-VERIFICATION.md | human_needed | 2026-12-15 | v2.0 |
| deferred_items | 02/deferred-items.md: Deferred Items - `state.advance-plan` and `state.update-progress` could not update the historical Phase 02 pos… | acknowledged | 2026-12-15 | v2.0 |
| deferred_items | 07/deferred-items.md: 2026-08-22 — Unrelated CSRM capability-count assertions `yarn workspace @idambox/csrm verify` currently fails … | acknowledged | 2026-12-15 | v2.0 |
| deferred_items | 10/deferred-items.md: The direct dependency `@radix-ui/react-dialog` (1.1.15) in `apps/csrm/package.json` is no longer imported by a… | acknowledged | 2026-12-15 | v2.0 |
| deferred_items | 10/deferred-items.md: `ControlsAdministrationRecord` in `docs/references/specification.json` lists `updatedAt` as required, but Stra… | acknowledged | 2026-12-15 | v2.0 |
| deferred_items | 10/deferred-items.md: The Phase 7 fixtures RAR-E2E-P7-OVERDUE-001 (`under-review`) and RAR-E2E-P7-DUESOON-001 (`questionnaire-in-pro… | acknowledged | 2026-12-15 | v2.0 |
| deferred_items | 10/deferred-items.md: The vendored CPS 230 and CPS 234 control descriptions keep PDF-extraction leftovers status: open **What:** fou… | acknowledged | 2026-12-15 | v2.0 |
| deferred_items | 10/deferred-items.md: Title and summary columns on lists outside Phase 10 still force their tables wide at 1440 status: open **What:… | acknowledged | 2026-12-15 | v2.0 |
| deferred_items | 10/deferred-items.md: Open question for the operator: is ISO/IEC 27001:2022 Annex A control 8.1 printed `User endpoint devices` or `… | acknowledged | 2026-12-15 | v2.0 |
| deferred_items | 10/deferred-items.md: A waiting answer save sent on `pagehide` (reload, close, an external address) may never reach the server (code… | acknowledged | 2026-12-15 | v2.0 |
| deferred_items | 10/deferred-items.md: Assessment-side 409 refusals (assessment save, Risk save, release, and the assessment-draft start) still say "… | acknowledged | 2026-12-15 | v2.0 |
| deferred_items | 12/deferred-items.md: `risk-register-workflow.spec.ts` (mobile project): the pinned header's end-hairline pixel check at 768 px read… | resolved (fixed 2026-10-09 in `ab23681`) | 2026-12-15 | v2.0 |
| deferred_items | 12/deferred-items.md: Tab's focus scroll into a table region taller than the window does not stop at the root's scroll padding as `s… | acknowledged | 2026-12-15 | v2.0 |
| deferred_items | 12/deferred-items.md: The development database check, the live UAT-A/B/C re-run on the approved provider, the production schema acce… | acknowledged | 2026-12-15 | v2.0 |
| deferred_items | 12/deferred-items.md: The phone editing layout at 375: the Risk card sits inside another card, leaving a form column of about 229 of… | acknowledged | 2026-12-15 | v2.0 |
| deferred_items | 12/deferred-items.md: The editor's length at 1440: 18,376 px tall with 457 Tab stops (pilot walk; `12-REVIEW-DISPOSITION.md`). — sta… | acknowledged | 2026-12-15 | v2.0 |
| deferred_items | 12/deferred-items.md: AI run ownership across more than one Strapi process (WR-01's residual): a worker lease or heartbeat on each r… | acknowledged | 2026-12-15 | v2.0 |
| deferred_items | 12/deferred-items.md: The analyst service agent's first edit of an assessment without a reviewer can still record it as `reviewedBy`… | acknowledged | 2026-12-15 | v2.0 |
| deferred_items | 13/deferred-items.md: From 13-16 (notes in the AI context) - **The web reads CONTEXT_TOO_LARGE with Phase 12's administrator copy.**… | acknowledged | 2026-12-15 | v2.0 |
| deferred_items | 13/deferred-items.md: From the UI review disposition (2026-10-10, UI-06) - **An IdamBox User saved with an empty display name shows … | acknowledged | 2026-12-15 | v2.0 |
| deferred_items | 16/deferred-items.md: 16-10: an added risk's AI fields cannot be reviewed or edited (needs a pilot ruling, G-6) **Status: resolved (… | acknowledged | 2026-12-15 | v2.0 |
| deferred_items | 16/deferred-items.md: 16-15: other `next/dynamic` bodies with no Suspense boundary of their own (pre-existing, out of scope) **Found… | acknowledged | 2026-12-15 | v2.0 |
| deferred_items | 16/deferred-items.md: Phase 16 code review: findings deferred with a route (pilot rulings, 2026-10-16) From `16-REVIEW.md`; the full… | acknowledged | 2026-12-15 | v2.0 |
| deferred_items | 17.1/deferred-items.md: Phase 17.1 deferred items - **17.1-18 (2026-11-15), resolved by WD-01 (`9a561b84`, 2026-11-15):** `review-doma… | acknowledged | 2026-12-15 | v2.0 |
| deferred_items | 19/deferred-items.md: From 19-11 (route budgets; pilot ruling 2026-10-17) - **Reclaim route-budget headroom on `/app/risks/{document… | acknowledged | 2026-12-15 | v2.0 |
| deferred_items | 19/deferred-items.md: Phase 19 code review: findings deferred with a route (pilot rulings, 2026-10-17) From `19-REVIEW.md`; the full… | acknowledged | 2026-12-15 | v2.0 |
| deferred_items | 19/deferred-items.md: Phase 19 security audit: deferred with a route (pilot ruling, 2026-10-17) From `19-SECURITY.md` ("Notes"), rec… | acknowledged | 2026-12-15 | v2.0 |
| debug_sessions | phase4-full-e2e-gate | awaiting_human_verify | 2026-09-28 | v1.0 |
| quick_tasks | 260830-1hh-remediate-the-confirmed-phase-2-review-f | unknown | 2026-09-28 | v1.0 |
| quick_tasks | 260830-89x-remediate-the-confirmed-phase-3-review-f | unknown | 2026-09-28 | v1.0 |
| quick_tasks | 260831-srn-remediate-every-phase-4-review-finding-w | unknown | 2026-09-28 | v1.0 |
| quick_tasks | 260901-oiw-remediate-every-confirmed-phase-5-review | unknown | 2026-09-28 | v1.0 |
| quick_tasks | 260901-qri-make-consecutive-playwright-runs-collisi | unknown | 2026-09-28 | v1.0 |
| quick_tasks | 260902-a9r-remediate-all-phase-6-independent-review | unknown | 2026-09-28 | v1.0 |
| uat_gaps | 02/02-HUMAN-UAT.md | passed | 2026-09-28 | v1.0 |
| uat_gaps | 03/03-HUMAN-UAT.md | passed | 2026-09-28 | v1.0 |
| uat_gaps | 05/05-HUMAN-UAT.md | passed | 2026-09-28 | v1.0 |
| uat_gaps | 06/06-HUMAN-UAT.md | passed | 2026-09-28 | v1.0 |
| deferred_items | 08/deferred-items.md: Close-out dispositions (2026-09-26) The phase review closed or routed every row above. Where a row's owner cel… | acknowledged | 2026-09-28 | v1.0 |
| deferred_items | 08/deferred-items.md: the 40 table rows (08-02 to 08-13) | resolved (Status column added; each row was closed or routed at the Phase 8 close-out) | 2026-09-28 | v1.0 |
| deferred_items | Phase 21 MD-04's query fan-out (about 30 concurrent queries per view: the one-query episode read, the leadership view's cache) | deferred to R-08-37's PostgreSQL-readiness owner, ruling 9 as amended by P22-E1 item 8 (the route-byte budgets do not address it) | 2026-12-06 | v2.0 |
| deferred_items | Phase 21 LW-08's database index (a unique `(request, sequence)` index, with any database-level required link, on `csrm-stage-transition`) and MD-04's index | deferred to R-08-37's owner, ruling 9 as amended by P22-E1 item 8; the recorder-side guard (request required, no duplicate latest sequence) is built in 22-14 | 2026-12-06 | v2.0 |
| deferred_items | Phase 10 IN-104's bounds table | quick task, ruling 29 | 2026-12-06 | v2.0 |
| deferred_items | Phase 10's CPS 230 and CPS 234 PDF-extraction leftovers | quick task, ruling 29 | 2026-12-06 | v2.0 |
| deferred_items | Phase 13's auto-assign setting | declined, F-I4 | 2026-12-06 | v2.0 |
| deferred_items | Phase 18's BB-07 `truncated` flag | declined, F-I4 | 2026-12-06 | v2.0 |

## Next Action

1. Run the full Strapi and browser suites on the W5 to W10 fixes (`be797340b`). Only related tests have run on them.
2. Work through the 69 pending operator checks, Phase 22 first. ADMIN-07 and ADMIN-08 are ticked when Phase 22's pass.
3. Start the next milestone with `/gsd-new-milestone --ws csrm`.

## Accumulated Context

### Roadmap Evolution

- v1.0 closed (2026-09-28): an override closeout, with its phase directories kept and Phase 06.10 moved to backlog 999.1.
- v2.0 closed (2026-12-15): an override closeout, with its phase directories kept. The next phase number is 23.

### Blockers

None.
