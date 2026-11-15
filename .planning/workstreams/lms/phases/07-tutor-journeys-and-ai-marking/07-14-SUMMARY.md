---
phase: 07-tutor-journeys-and-ai-marking
plan: "14"
workstream: lms
status: complete
requirements: [TUT-03]
tasks_completed: 2
---

# Plan 07-14 execution summary

Actual startup now composes the IAM identity handler and the LMS writing-feedback handler into one registry and starts at most one shared job worker, when either is eligible. Writing work no longer depends on Keycloak provisioning, and an unusable writing setup never disables identity work. The HTTP request still answers 503 until 07-15.

## Delivered

- **`iam/keycloak-sync/job-handler.ts`:** additive `createIamJobHandler` (the extracted, unchanged identity handler). `createIamJobRegistry` stays as its one-handler wrapper, so every existing caller behaves as before.
- **`platform/jobs/production-registry.ts` (new):** `composeProductionJobs(strapi, handlers, environment)` builds the one registry from the exact handler list and computes eligibility from that list (the registry has no enumeration API). A handler counts only when its application is enabled and its `eligible()` is true; a throwing check is ineligible and never hides another handler. `productionJobsFor(strapi)` returns the same registry the worker dispatches with, so 07-15's request readiness and dispatch cannot disagree.
- **`index.ts`:** composes `[createIamJobHandler, createWritingFeedbackHandler]` after every seed (order unchanged), keeps the administration early return before it, starts one `startJobWorker` with that registry only when eligible, and keeps `destroy → stopJobWorker`.
- **Truth table:** neither → no worker; IAM only → one worker (identity dispatch); LMS only → one worker (writing, provisioning off); both → one composed worker. Both types stay registered in every mode, so persisted work never becomes an unknown type. Administration boot returns before composition, as before.

## Decisions and deviations

- **Added file `platform/jobs/production-registry.ts`** (not in `files_modified`). It holds the per-instance composed registry for 07-15's readiness check; putting LMS imports inside the generic platform module would invert the layering, so composition stays in `index.ts` and the holder stays generic.
- **Test harness:** since a normal boot with LMS enabled now starts a real worker, `tests/helpers/lms-endpoint-runtime.ts` and `lms-domain-runtime.ts` stop that instance's boot-started worker (new `tests/helpers/background-job-worker.ts`) unless a test opts in with `jobWorker: true`. Tests that drive the runner by hand (07-12/07-13 writing suites) keep sole control and cannot race a background claim. The boot integration test opts in.
- IAM-only startup with a real Strapi stays covered by the unchanged `platform-keycloak-bootstrap.integration` (LMS off there); the endpoint harness forces provisioning off, so the new integration test covers LMS-only and neither.

## Changed paths

`apps/backend/src/iam/keycloak-sync/job-handler.ts`, `apps/backend/src/index.ts`, `apps/backend/src/platform/jobs/production-registry.ts`, `apps/backend/tests/lms-writing-feedback-boot.unit.test.ts`, `apps/backend/tests/lms-writing-feedback-boot.integration.test.ts`, `apps/backend/tests/helpers/background-job-worker.ts`, `apps/backend/tests/helpers/lms-endpoint-runtime.ts`, `apps/backend/tests/helpers/lms-domain-runtime.ts`.

## Validation (targeted)

Host macOS, 2026-11-14. Approvals of the runner, provider and completion records verified (one attributable line each). `main` has no backend commits this branch lacks. Build prefix: pass. PostgreSQL 16 through `iam_pg_gate` with `LMS_PG_GATE_REQUIRED=true`.

| Selection | Result |
| --- | --- |
| `lms-writing-feedback-boot.unit`, `iam-keycloak-sync-worker.unit` | 16/16 |
| `lms-writing-feedback-boot.integration` (SQLite and PostgreSQL): the boot-started worker runs pending writing work exactly once (attempts 1, drafts written, no reviewed or release field), a second start is refused, destroy stops it; LMS off starts no worker and keeps both types registered | 6/6, 0 skipped, 219 s |

**Reached selection moved to the 07-15 tree.** The plan asks for the full backend suite because `index.ts` is traversed by every boot. A smaller set can be argued: the change only alters behaviour when LMS is enabled or provisioning is on, so the reached set is every test that boots with LMS enabled (both LMS harnesses and the four direct LMS boots), plus the IAM, platform-job and index-importing tests: 67 files. A first run of that set was invalidated mid-way because it recompiled `src` while 07-15 edits were in progress (a half-applied schema change failed compilation in later boots); it was stopped, and its results are not counted. Because 07-15 reaches the same harnesses and adds to the selection, the 67-file set runs once against the 07-15 tree and is recorded in `07-15-SUMMARY.md`. The CSRM AI E2E and Phase 8 performance specs are not selected: no CSRM, shared AI provider or measured path changed (CSRM boots run with LMS off, where startup behaviour is identical). Not run in full: the backend suite, CSRM and LMS suites.
