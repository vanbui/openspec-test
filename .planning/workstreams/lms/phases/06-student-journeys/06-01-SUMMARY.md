---
phase: 06-student-journeys
plan: "01"
status: complete
subsystem: lms-student-writing
requirements-addressed: [STU-01]
requirements-completed: []
tasks-implemented: 3
commits: []
---

# 06-01 — Scoped writing homework discovery

Only 06-01 was executed. All three implementation tasks are in the working tree; browser acceptance remains pending. **06-02 was not started.** No commit, push, dependency installation, source-workspace write, backend change, shared contract change or historical approval rewrite occurred. STU-01 and Phase 6 remain uncompleted pending browser evidence.

## Behaviour delivered

- Server Component Homework list/detail routes use validated, caller-authenticated typed Strapi GETs only. The list defaults to page 1 / 25 rows, limits pageSize to 100, supports the documented classId, preserves server ordering/counts, rejects inconsistent pagination and never scans additional pages. Independent request closures isolate people; repeated identical reads share a promise within a render.
- Detail renders the entire escaped text prompt, supplied dates and complete criteria/tiers. Nested discovery models discard essay/feedback fields and exclude Tutor-only submission projections and mismatched supplied homework references. Owner-projected submission identifiers supply the requested links. Opening either page creates nothing.
- Homework follows My Classes in navigation, requiring the existing Function/operation and confirmed Student enrolment. Tutor-only and dual-application actors gain no Student destination from their class union. Direct routes check capability/membership before reading; Strapi remains responsible for record admission.
- Safe returns accept bounded homework queries and exact documentId detail/submission shapes, rejecting hostile encodings, repeated/invalid bounds and unsupported queries. Existing shell return behaviour remains intact.
- Loading, acknowledged empty, stale page, malformed response, inaccessible record, failed membership, no enrolment, session expiry, rate limiting and service failure remain distinct. Scoped retry uses the existing state panel. Prompts wrap fully; semantic surfaces and responsive panel spacing reuse the established theme. Essential prompt-image content is explicitly unavailable and blocks writing submission; private URLs are never rendered.
- The isolated Student fixture composes the existing signed-token protocol/API stand-in and covers two Students/classes, Tutor-only, enrolled Tutor, unenrolled and dual-application actors. Writing cases fail their fixture precondition rather than silently skip.

## Files changed

New:

- `apps/lms/src/features/writing/writing-schema.ts`
- `apps/lms/src/features/writing/writing-service.ts`
- `apps/lms/src/features/writing/writing-view.tsx`
- `apps/lms/src/features/writing/writing-schema.test.ts`
- `apps/lms/src/features/writing/writing-service.test.ts`
- `apps/lms/src/features/writing/writing-view.test.tsx`
- `apps/lms/src/app/(protected)/homework/page.tsx`
- `apps/lms/src/app/(protected)/homework/[homeworkId]/page.tsx`
- `apps/lms/e2e/student-fixtures.ts`
- `apps/lms/e2e/writing.spec.ts`
- `.planning/workstreams/lms/phases/06-student-journeys/06-01-SUMMARY.md`

Updated:

- `apps/lms/src/features/access/route-registry.ts`
- `apps/lms/src/features/access/access-service.ts`
- `apps/lms/src/features/access/navigation.test.ts`
- `apps/lms/src/lib/auth/return-to.ts`
- `apps/lms/src/lib/auth/auth.test.ts`
- `apps/lms/src/components/shell/mobile-navigation.tsx`
- `apps/lms/src/features/dashboard/dashboard-service.ts`
- `apps/lms/src/app/(protected)/profile/page.tsx`
- `apps/lms/src/features/shell/state-panel.tsx`
- `apps/lms/src/app/sign-in/page.tsx`
- `apps/lms/e2e/fixtures.ts`
- `apps/lms/e2e/shell.spec.ts`
- `apps/lms/playwright.config.ts`
- `.planning/workstreams/lms/STATE.md`
- `.planning/workstreams/lms/ROADMAP.md`

## Checks run

Run from the repository root. Commands below used `pnpm_config_verify_deps_before_run=false` to use the existing installation. The initial plain `pnpm --dir apps/lms typecheck` tried automatic dependency verification/installation and aborted with `ERR_PNPM_ABORTED_REMOVE_MODULES_DIR_NO_TTY`; no install success is claimed. No package or lockfile changed.

| Check | Final result |
| --- | --- |
| `pnpm --dir apps/lms typecheck` | Passed; 0 diagnostics. |
| `pnpm --dir apps/lms lint` | Passed; includes whole-application TypeScript and semantic-style validation: 590 files scanned, 0 violations. |
| `pnpm --dir apps/csrm typecheck` | Passed; route type generation and TypeScript, 0 diagnostics. |
| `pnpm --dir apps/lms exec tsc --noEmit -p tsconfig.e2e.json` | Passed; includes browser fixture/spec TypeScript. |
| Exact four-file unit selection below | 4 files passed; **66 passed, 0 failed, 0 skipped**. |
| Expanded reached unit selection below | 11 files passed; **223 passed, 0 failed, 0 skipped**. This includes the four-file selection; counts are not additive. |
| Writing browser collection with `--list` | **36 cases collected** across desktop/mobile; collection only, no execution evidence. |
| `git -c core.whitespace=cr-at-eol diff --check` | Passed, respecting the existing fixture's CRLF line endings. |

Exact plan unit selection:

```sh
pnpm_config_verify_deps_before_run=false pnpm --dir apps/lms exec vitest run src/features/access/navigation.test.ts src/lib/auth/auth.test.ts src/features/writing/writing-service.test.ts src/features/writing/writing-schema.test.ts
```

Expanded selection, covering discovery presentation, existing class/profile/transport/membership semantics, shared result handling and changed runner configuration:

```sh
pnpm_config_verify_deps_before_run=false pnpm --dir apps/lms exec vitest run src/features/access/navigation.test.ts src/lib/auth/auth.test.ts src/features/writing/writing-service.test.ts src/features/writing/writing-schema.test.ts src/features/writing/writing-view.test.tsx src/features/profile/profile-service.test.ts src/features/classes/classes-service.test.ts src/lib/api/server-client.test.ts src/features/access/membership-service.test.ts src/features/shell/result.test.ts src/lib/testing/scaffold.test.ts
```

Collection command:

```sh
pnpm_config_verify_deps_before_run=false IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts --list
```

Initial TypeScript errors were corrected before the successful final checks. A focused missing-configuration regression was demonstrated failing (1 failed, 17 other tests excluded by the name filter), then fixed by moving typed-client construction inside scoped error handling; it passes in both final unit selections. The initial feature tasks were implemented with their tests together rather than demonstrating a separate failing run for every task; this is a deviation from the per-task TDD sequence.

Ignored local logs are under `apps/lms/.tmp/06-01/`: `unit.log`, `plan-unit.log`, `lint.log`, `lms-typecheck.log`, `csrm-typecheck.log`, `e2e-typecheck.log`, `e2e-collection.log`, `e2e-edbright.log`, `configuration-red.log`, `socket-probe.log`.

## Not run here

The EdBright writing command below was attempted and exited 1 **before any browser test executed**. Its web-server build failed while processing CSS because creating a worker required binding a port: `Operation not permitted (os error 1)`. An independent Node loopback probe also failed with `listen EPERM: operation not permitted 127.0.0.1`. BProton execution and the remaining browser selections were not attempted after that confirmed restriction. No browser passes, skipped-case counts, axe results, screenshots, reflow/zoom results or successful theme builds are claimed.

Run these exact commands on a host that permits local sockets, serially from the repository root. The writing runner selects separate `.tmp/e2e-edbright` and `.tmp/e2e-bproton` build directories and starts its own servers:

```sh
pnpm_config_verify_deps_before_run=false IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts
pnpm_config_verify_deps_before_run=false IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts
```

The Task 1 tracer command was not executed separately; every current writing case includes `discovery` in its title, so this is also a complete critical selection:

```sh
pnpm_config_verify_deps_before_run=false LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts --grep discovery
```

The changed existing shell navigation assertions and the reused protocol/API seam also need their reached selections:

```sh
pnpm_config_verify_deps_before_run=false IDAMBOX_LMS_THEME=edbright LMS_API_BASE_URL=http://127.0.0.1:3902/api LMS_E2E_AUTH_MODE=development LMS_E2E_SHELL_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/shell.spec.ts --grep navigation
pnpm_config_verify_deps_before_run=false IDAMBOX_LMS_THEME=bproton LMS_API_BASE_URL=http://127.0.0.1:3902/api LMS_E2E_AUTH_MODE=development LMS_E2E_SHELL_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/shell.spec.ts --grep navigation
pnpm_config_verify_deps_before_run=false IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/auth.spec.ts e2e/shell-journey.spec.ts e2e/scope-isolation.spec.ts
pnpm_config_verify_deps_before_run=false IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/auth.spec.ts e2e/shell-journey.spec.ts e2e/scope-isolation.spec.ts
```

Full backend, CSRM and LMS suites, CSRM browser/performance checks, actual-Strapi admission/release tests and dependency provenance/install checks were not selected: this application-only plan changes no backend operation, shared package, grant, schema or dependency. Browser stand-ins are not evidence of actual-Strapi authorization. The full-suite milestone gate remains outstanding.

## Deviations and remaining limits

1. Necessary integration edits extend the plan's file list: add the shared navigation icon; replace Profile's shifted positional registry lookups in Profile/Dashboard; provide an optional authenticated API-fixture extension and request-method logging; update existing shell navigation expectations; add scoped retry loading copy and the specified session-loss warning for validated writing returns; and supply the isolated API base/theme-specific build directories in the browser runner. Unextended fixture callers keep their existing endpoints and memberships. The additional view tests verify escaped text, state distinctions, essential-media refusal and rate-limit gating without claiming browser proof.
2. The current writing-homework projection supplies no class/module identifiers or labels. The implementation retains the validated classId filter and supplied submission-to-homework identifiers, and does not invent class labels or join/fetch all collections to manufacture them. Only the two required homework GET operations are needed for discovery; no submission list scan or mutation is introduced.
3. Supplied owner-projected submission links retain `/submissions/[submissionId]`. That destination and draft/save/submit work belong to subsequent plans and are not implemented or accepted by this run. Essential prompt images remain visibly blocked until the later private-media work supplies an admitted delivery path; this plan proves text-only discovery and never enables writing submission.
4. Browser acceptance, both themes, accessibility/reflow and selected shell regressions remain pending due to the socket restriction. No plan/requirement completion checkbox was advanced. Review and run the commands above before accepting 06-01; this run stops here and does not continue into 06-02.

## Orchestrator verification (2026-11-12, macOS host)

The browser commands under "Not run here" were run on the host, serially, with no other dev server running.

| Check | Result |
| --- | --- |
| `e2e/writing.spec.ts`, edbright, OIDC journey fixture | first run 32 passed / 4 failed; after the two fixes below **36 passed, 0 failed** |
| `e2e/writing.spec.ts`, bproton, OIDC journey fixture | first run 32 passed / 4 failed; after the fixes **36 passed, 0 failed** |
| `e2e/shell.spec.ts --grep navigation`, development shell fixture | edbright 25 passed / 1 skipped; bproton 25 passed / 1 skipped |
| `e2e/auth.spec.ts e2e/shell-journey.spec.ts e2e/scope-isolation.spec.ts`, OIDC | edbright 36 passed / 2 skipped; bproton 36 passed / 2 skipped |
| LMS typecheck, lint (0 style violations), E2E TypeScript, writing unit tests (44) | passed after the fixes |

Fixes made after the first browser run (both in `writing-view.tsx`, with one assertion in `writing.spec.ts`):

1. The list link's accessible name was computed as "Open homework : Title" because of the visually hidden suffix; it now carries an explicit `aria-label` "Open homework: Title". The page-2 assertion checks the accessible name.
2. A criterion tier's description is its own element, so it can be addressed apart from its points prefix.

The edbright shell-navigation and OIDC runs predate the two fixes; the fixes touch only the writing view. Desktop and mobile projects ran with axe in both themes. No manual screenshot pass at 375 and 1440 was made for this plan; it is left to the 06-15 evidence pass. Backend, CSRM tests, performance and full suites were not run: the plan changes only `apps/lms` (CSRM typecheck passed).
