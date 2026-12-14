# Phase 16 validation contract

Execution instructions, not results. D-21 and `SingleAgentPrompt.md`, Validation scope apply to **every plan and task**. Binding inputs are `16-CONTEXT.md` P16-01..24, `16-UI-SPEC.md` UI16-01..24 and C1..C26/R1..R10, and exactly the six approved contract items. No content-type, JDL, CSRM content-type, shared identity bridge, new runtime dependency or release-rule change. Strapi remains the boundary, typed services the only web transport. Use semantic tokens, checked-in primitives, strict TypeScript and Server Components first.

## Per-task stop protocol

At entry record `git rev-parse HEAD` and `git status --short`. At task completion record actual paths (`git diff --name-only` and `git diff --name-only <start>..HEAD` if commits exist), the selected commands below, result counts, failures/skips, exclusions and remaining host checks in `16-NN-SUMMARY.md`. Create that summary on beginning execution, not as a false completion artifact during planning. Do not start the next task until its selected checks finish; if the host cannot run them, mark **pending host validation** and stop cleanly. Final phase verification takes the union once; reuse evidence whose source/tests have not changed. Skipped/unrun is never passed. Do not run full suites unless a later authorized change reaches their whole harness.

Root PowerShell is the command environment unless a directory is explicitly set. Do not read or copy any `.env*` file. No installs; missing dependencies are a host prerequisite, not authority to install. Commands below run only during execution. No network, git mutation, install or production write is authorized by this planning session.

## B0 — backend preflight, before every backend plan

```powershell
$defaultRef = git symbolic-ref --quiet refs/remotes/origin/HEAD
if ($LASTEXITCODE -ne 0 -or -not $defaultRef) { throw 'Default reference unavailable; backend execution blocked.' }
$backendAhead = git log --oneline "HEAD..$defaultRef" -- apps/backend
if ($LASTEXITCODE -ne 0 -or $backendAhead) { throw 'Backend reconciliation and repeat plan check required before execution.' }
git diff --name-only -- apps/backend
```

Local comparison on 2026-11-27 returned no newer backend changes. No remote was contacted. Host must attest that the default reference is current before execution; a local stale ref is insufficient. Re-run the plan check against any reconciled backend before changes. No fetch/merge is part of these plans; if new changes exist, stop before mutation and reconcile only under a separately authorized workflow. Pending/uncommitted foreign changes also require ownership reconciliation, never overwrite them.

## B1 — preserve backend test-script prerequisites

**Executor-safe build/static commands**, from root, sequential; stop on nonzero:

```powershell
pnpm --dir apps/backend run grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
```

Backend has no separate lint script. Source/test compilation is its whole-package static gate. Grading package source is unchanged; its build remains mandatory. Pure `node:test` files may run in the executor; every test starting Strapi, an HTTP harness, PostgreSQL or sockets is **HOST ONLY**. Each plan names exact compiled files. Run B1 before the selection. Host must use a disposable repository-owned database/configuration through existing guarded harnesses; never a configured external service. PostgreSQL concurrency is additional required evidence where offered: if unavailable, record pending evidence rather than claim SQLite proves PostgreSQL locking.

## B2 — contract checks and generated client ownership

For every changed contract surface run these after its coherent service/schema delta:

```powershell
node --test scripts/lms/check-phase4-contract.test.mjs
node scripts/lms/check-phase4-contract.mjs --contract
node scripts/lms/check-phase4-contract.mjs --complete
pnpm --dir apps/lms api:generate
pnpm --dir apps/lms api:check
pnpm --dir apps/csrm api:check
pnpm --dir apps/csrm typecheck
pnpm --dir apps/lms typecheck
pnpm --dir apps/lms lint
```

Except the CSRM command, these are executor-safe when dependencies already exist. The CSRM command is HOST only: its script regenerates `apps/csrm/src/lib/api/generated/schema.d.ts` from the full specification and then checks the git diff, so it is not read-only, and an additive LMS change always makes it report a diff. Follow the Phase 15 precedent (`16a50775`, both generated clients regenerated with the additive contract change): the orchestrator reviews the regenerated diff, accepts it only if it adds the approved LMS operations and schemas and changes no existing CSRM or SCIM path or schema, runs `pnpm --dir apps/csrm typecheck`, commits the declaration with the contract change, and reruns `api:check` clean. Any other change blocks the plan. The executor never edits or regenerates the CSRM file. Keep old contract ledgers immutable; extend the checker as approved composable deltas. Test missing, malformed, duplicate and rejected `Operator approval:` lines, unapproved seventh additions and partial activation.

**HOST ONLY B3:** after B1, run the plan's selected endpoint/domain integration tests plus both authorization matrices and served/contract tests when route/grant/policy/scope changes. Exact baseline tail, appended to each plan's own endpoint selection:

```powershell
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/authorization-matrix.integration.test.js .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js .tmp/tests-dist/tests/served-operations.integration.test.js
```

No edit to generic grant loading is planned. Catalogue/route work additionally runs `contract-catalogue.integration.test.js` and `catalogue-reseed.integration.test.js`, named in its plan. Preserve CSRM Requestor/Analyst grants and refuse CSRM tokens on LMS routes. Endpoint tests must validate served responses, not just literal schema comparisons. Negative privacy assertions inspect nested fields/media and counts.

## W — whole LMS static and related unit checks

Every web plan and every generated-client change runs `pnpm --dir apps/lms typecheck` and `pnpm --dir apps/lms lint`, plus its literal Vitest selection in PLAN.md. Run new/changed test files explicitly if `vitest related` cannot discover them. Generated declarations alone do not require every screen test: select consumers of the changed operation, not every API type import. No full unit suite selected. Shared package source is not edited; if scope requires it, revise this check and add that package's tests and actual consumers before execution.

## H — HOST ONLY fixture browser runs

Stop manually started dev servers before the isolated harness; it starts its own servers and binds sockets. Run commands in an isolated PowerShell process so environment overrides cannot affect a later run. No environment files are read or changed. Before journey mode remove inherited `LMS_E2E_REAL_BACKEND`, `LMS_API_BASE_URL`, `LMS_E2E_GENERATED_ENV` and unrelated fixture-mode variables from the **process** environment; existing harness supplies disposable credentials.

```powershell
$env:LMS_E2E_AUTH_MODE='oidc'
$env:LMS_E2E_JOURNEY_FIXTURE='1'
$env:IDAMBOX_LMS_THEME='edbright'
# Run the exact playwright selection printed in this plan.
$env:IDAMBOX_LMS_THEME='bproton'
# Repeat the same selection, with a fresh theme build.
```

Every changed rendered route/state calls `inventoryGate()` at 320/375/768/1440 in both themes: loading, complete empty, populated, partial/failure, refusal, unavailable primary evidence, long content and active work. No axe rule disable, unowned route exemption or relaxed contrast. Include WCAG 2.2 AA, no page overflow, 44px changed primary/disclosure targets, keyboard/focus, chart alternative, reduced motion, forced colours, 200% text and 400% zoom. Redirect routes assert admission/refusal and final URL; the destination owns axe. Use `TZ=UTC` and one targeted `TZ=America/Los_Angeles` repeat for Sydney boundary/no-script tests, never viewer-zone calculations. Save side-by-side theme screenshots from the same fixed cutoff/data under repository-owned ignored output.

## R — HOST ONLY real-service journeys

Do not combine fixture and real-backend modes. In a fresh process remove `LMS_E2E_JOURNEY_FIXTURE`, `LMS_API_BASE_URL`, `LMS_E2E_GENERATED_ENV` and other fixture-mode variables, then:

```powershell
$env:LMS_E2E_AUTH_MODE='oidc'
$env:LMS_E2E_REAL_BACKEND='1'
$env:IDAMBOX_LMS_THEME='edbright'
pnpm --dir apps/lms exec playwright test e2e/student-real-backend.spec.ts --grep 'phase16' --project=desktop --project=mobile
$env:IDAMBOX_LMS_THEME='bproton'
pnpm --dir apps/lms exec playwright test e2e/student-real-backend.spec.ts --grep 'phase16' --project=desktop --project=mobile
```

Plan 14 adds tagged actual-Strapi cases to this existing allowed filename (realBackend testMatch excludes arbitrary new specs). Extend existing `real-backend.ts` fixture transitions only within isolated development guards; no new roles/personas or global seed mutation. At least one unattempted enrolled subject, bank eligibility/refusal, automatic mistakes before result visit, committed answer/mastery/replay and removal-after-selection are proved with real service calls and UI. Repeat JOURNEYS Area 2 Student, Area 5 isolation and Area 9 cross-cutting; record concrete steps/outcomes in phase verification without rewriting historical JOURNEYS results. Product release gates retain writing publish versus objective own submission/committed answer.

## C — conditional CSRM E2E and performance

Each task records reachability from actual changed modules/imports to CSRM consumers and the ten measured routes in `docs/performance/phase-08-baseline.md`. Planned selection excludes CSRM consumer E2E and performance because LMS-only operations/projections do not enter those request paths; the contract check and authorization matrices still run. Changing shared grant loader, global bootstrap/policies, shared transport or measured code invalidates that exclusion and requires revised plan review. **HOST ONLY**, on a quiet machine, no competing build/server/test:

```powershell
pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts --project=desktop
```

Run that command only if a measured path is reached. Use the baseline's existing attested harness, fixed budgets and actor setup; never relax a budget. For a newly reached CSRM screen name the exact owning E2E spec in the revised plan before executing it. No unmeasured performance claim. A catalogue JSON addition is not authority to change generic grant logic.

## Evidence debt kept separate

No Phase 16 pass erases Phase 15's video seek/refresh-token intermittents, unreconciled skips, previously unrun real-backend journeys, missing PostgreSQL evidence, J6 navigation measurement, or Phase 23 rejected-enrolment fixture. Classify every selected failure against its starting evidence; a pre-existing failure is still recorded and cannot be silently suppressed. Documentation planning checks are not application or standing-gate passes.
