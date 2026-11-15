---
phase: "02"
slug: shared-platform-packages-and-the-job-runner
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-10-22"
---

# Phase 2 — Validation Strategy

## Test infrastructure

Use the existing backend Node test harness, CSRM Vitest and Playwright configurations, and strict TypeScript. Package checks reuse pinned workspace versions. The backend full suite takes approximately 100 minutes; it is an orchestrator-run check once per plan, never a task feedback loop.

## Sampling rate

Run targeted tests and static checks after each task. Run the full `pnpm --dir apps/backend test` once per plan, including the unchanged CSRM authorization matrix. Run `pnpm --dir apps/csrm typecheck`, `pnpm --dir apps/csrm test --maxWorkers=6` and `pnpm --dir apps/csrm api:check` as each plan's standing gate requires. Full `pnpm --dir apps/csrm test:e2e` runs once per plan touching shared code. Every plan names E2E; approval-only implementation checks stay blocked pending approval.

Shared-backend plans require the existing Phase 8 performance spec on a quiet host with unchanged budgets. Docker, running Strapi, database integration, browsers and benchmarks are orchestrator-run verification; executors prepare scripts/specs and check them statically. Static preparation never counts as runtime evidence.

## Per-task verification map

Complete seeded map for all 38 tasks; no execution is claimed. Proposed tests/checks are created in the task naming them. Each task requires nonzero/no-tests or failed acceptance to block. Runtime preparation is distinct from actual evidence.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure behavior | Test type | Automated command | File exists | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 02-01-1 | 02-01 | 1 | PKG-01, PKG-02, PKG-03, PKG-04, PKG-05, PKG-06, PKG-07, PKG-08 | T-02-01 | The entire Phase 2 contract surface is reviewable before package, schema, JDL, specification or backend implementation starts. | targeted unit / static preparation | `node --test scripts/lms/verify-phase2-contract-batch.test.mjs` | planned creation or existing suite | pending |
| 02-01-2 | 02-01 | 1 | PKG-01, PKG-02, PKG-03, PKG-04, PKG-05, PKG-06, PKG-07, PKG-08 | T-02-01 | The entire Phase 2 contract surface is reviewable before package, schema, JDL, specification or backend implementation starts. | targeted unit / static preparation | `node scripts/lms/verify-phase2-contract-batch.mjs --pending` | planned creation or existing suite | pending |
| 02-01-3 | 02-01 | 1 | PKG-01, PKG-02, PKG-03, PKG-04, PKG-05, PKG-06, PKG-07, PKG-08 | T-02-01 | The entire Phase 2 contract surface is reviewable before package, schema, JDL, specification or backend implementation starts. | operator gate + structural | `node scripts/lms/verify-phase2-contract-batch.mjs --pending` | planned creation or existing suite | pending |
| 02-02-1 | 02-02 | 2 | PKG-04 | T-02-03 | A frozen complete matrix precedes baseline capture and every design-token/CSS/font/theme input change. | targeted unit / static preparation | `node --test scripts/lms/verify-visual-evidence.test.mjs` | planned creation or existing suite | pending |
| 02-02-2 | 02-02 | 2 | PKG-04 | T-02-03 | A frozen complete matrix precedes baseline capture and every design-token/CSS/font/theme input change. | targeted unit / static preparation | `node scripts/lms/verify-visual-evidence.mjs --before` | planned creation or existing suite | pending |
| 02-03-1 | 02-03 | 2 | PKG-01 | T-02-05 | packages/* participates in workspace builds with strict reusable configuration and explicit exports. | targeted unit / static preparation | `node --test scripts/lms/workspace-packages.test.mjs` | planned creation or existing suite | pending |
| 02-03-2 | 02-03 | 2 | PKG-01 | T-02-05 | packages/* participates in workspace builds with strict reusable configuration and explicit exports. | targeted unit / static preparation | `node --test scripts/lms/check-package-boundaries.test.mjs` | planned creation or existing suite | pending |
| 02-04-1 | 02-04 | 3 | PKG-02 | T-02-07 | Two consumer configurations use the same authentication core without application imports. | targeted unit / static preparation | `pnpm --dir packages/web-auth test --maxWorkers=6` | planned creation or existing suite | pending |
| 02-04-2 | 02-04 | 3 | PKG-02 | T-02-07 | Two consumer configurations use the same authentication core without application imports. | targeted unit / static preparation | `pnpm --dir packages/web-auth test --maxWorkers=6` | planned creation or existing suite | pending |
| 02-05-1 | 02-05 | 4 | PKG-02 | T-02-09 | CSRM signs in, refreshes and signs out through the shared package unchanged. | targeted unit / static preparation | `pnpm --dir apps/csrm test src/lib/auth/oidc-session-refresh.test.ts src/lib/security/proxy.test.ts --maxWorkers=6` | planned creation or existing suite | pending |
| 02-05-2 | 02-05 | 4 | PKG-02 | T-02-09 | CSRM signs in, refreshes and signs out through the shared package unchanged. | targeted unit / static preparation | `pnpm --dir apps/csrm test src/lib/auth --maxWorkers=6` | planned creation or existing suite | pending |
| 02-06-1 | 02-06 | 5 | PKG-03 | T-02-11 | A caller-owned OpenAPI schema and request-scoped credentials configure the shared server-only client. | targeted unit / static preparation | `pnpm --dir packages/strapi-client test --maxWorkers=6` | planned creation or existing suite | pending |
| 02-06-2 | 02-06 | 5 | PKG-03 | T-02-11 | A caller-owned OpenAPI schema and request-scoped credentials configure the shared server-only client. | targeted unit / static preparation | `pnpm --dir apps/csrm test src/lib/api/transport --maxWorkers=6` | planned creation or existing suite | pending |
| 02-07-1 | 02-07 | 6 | PKG-03 | T-02-13 | An LMS user token reaches shared LMS effective access without a source static token and with normal grant/record admission. | targeted unit / static preparation | `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test .tmp/tests-dist/tests/lms-transport-identity.unit.test.js` | planned creation or existing suite | pending |
| 02-07-2 | 02-07 | 6 | PKG-03 | T-02-13 | An LMS user token reaches shared LMS effective access without a source static token and with normal grant/record admission. | targeted unit / static preparation | `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test .tmp/tests-dist/tests/lms-transport-contract.unit.test.js` | planned creation or existing suite | pending |
| 02-08-1 | 02-08 | 6 | PKG-04 | T-02-15 | CSRM uses bproton package tokens with identical computed colours, font metrics, geometry and cascade. | targeted unit / static preparation | `node scripts/lms/verify-visual-evidence.mjs --before` | planned creation or existing suite | pending |
| 02-08-2 | 02-08 | 6 | PKG-04 | T-02-15 | CSRM uses bproton package tokens with identical computed colours, font metrics, geometry and cascade. | targeted unit / static preparation | `node --test packages/design-tokens/theme.test.mjs` | planned creation or existing suite | pending |
| 02-08-3 | 02-08 | 6 | PKG-04 | T-02-15 | CSRM uses bproton package tokens with identical computed colours, font metrics, geometry and cascade. | targeted unit / static preparation | `node scripts/lms/verify-visual-evidence.mjs --compare` | planned creation or existing suite | pending |
| 02-09-1 | 02-09 | 7 | PKG-01, PKG-04 | T-02-17 | Invoked lint rejects palette/hex/arbitrary colour feature styling, including class builders, for CSRM and future LMS. | targeted unit / static preparation | `node --test packages/eslint-config/semantic-styles.test.mjs && node scripts/lms/check-semantic-styles.mjs` | planned creation or existing suite | pending |
| 02-09-2 | 02-09 | 7 | PKG-01, PKG-04 | T-02-17 | Isolated configuration discovers both themes/widths without starting browsers; server serves only approved fixture/font assets. | targeted unit / static preparation | `node --check packages/design-tokens/fixtures/serve.mjs && pnpm --dir packages/design-tokens exec playwright test --config fixtures/playwright.config.ts --list` | planned creation | pending |
| 02-10-1 | 02-10 | 7 | PKG-05 | T-02-19 | The approved additive job collection and JDL agree and remain registered regardless of application flags. | targeted unit / static preparation | `pnpm --dir apps/backend exec tsc --noEmit && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | planned creation or existing suite | pending |
| 02-10-2 | 02-10 | 7 | PKG-05 | T-02-19 | The approved additive job collection and JDL agree and remain registered regardless of application flags. | targeted unit / static preparation | `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test .tmp/tests-dist/tests/platform-job-invariants.unit.test.js` | planned creation or existing suite | pending |
| 02-11-1 | 02-11 | 8 | PKG-05 | T-02-21 | Two instances cannot acquire the same job generation concurrently. | targeted unit / static preparation | `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test .tmp/tests-dist/tests/platform-job-store.unit.test.js` | planned creation or existing suite | pending |
| 02-11-2 | 02-11 | 8 | PKG-05 | T-02-21 | Two instances cannot acquire the same job generation concurrently. | targeted unit / static preparation | `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test .tmp/tests-dist/tests/platform-job-transitions.unit.test.js` | planned creation or existing suite | pending |
| 02-12-1 | 02-12 | 9 | PKG-05 | T-02-23 | Validated typed jobs execute at least once with bounded attempts/backoff and durable dead-letter. | targeted unit / static preparation | `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test .tmp/tests-dist/tests/platform-job-runner.unit.test.js` | planned creation or existing suite | pending |
| 02-12-2 | 02-12 | 9 | PKG-05 | T-02-23 | Validated typed jobs execute at least once with bounded attempts/backoff and durable dead-letter. | targeted unit / static preparation | `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test .tmp/tests-dist/tests/platform-job-lifecycle.unit.test.js` | planned creation or existing suite | pending |
| 02-13-1 | 02-13 | 10 | PKG-06 | T-02-25 | Fresh, existing and partial transfers converge to one durable authority without resetting retry/generation history. | targeted unit / static preparation | `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test .tmp/tests-dist/tests/platform-job-transition.unit.test.js` | planned creation or existing suite | pending |
| 02-13-2 | 02-13 | 10 | PKG-06 | T-02-25 | Fresh, existing and partial transfers converge to one durable authority without resetting retry/generation history. | targeted unit / static preparation | `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test .tmp/tests-dist/tests/platform-job-rollback.unit.test.js` | planned creation or existing suite | pending |
| 02-14-1 | 02-14 | 11 | PKG-05, PKG-06 | T-02-27 | Deactivation enqueue and reactivation cancellation share the identity transaction and one platform dispatch authority. | targeted unit / static preparation | `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | planned creation or existing suite | pending |
| 02-14-2 | 02-14 | 11 | PKG-05, PKG-06 | T-02-27 | Deactivation enqueue and reactivation cancellation share the identity transaction and one platform dispatch authority. | targeted unit / static preparation | `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test .tmp/tests-dist/tests/iam-keycloak-sync-worker.unit.test.js` | planned creation or existing suite | pending |
| 02-15-1 | 02-15 | 12 | PKG-07 | T-02-29 | Applications compose typed mail through one backend service with configurable sender. | targeted unit / static preparation | `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test .tmp/tests-dist/tests/platform-mailer.unit.test.js` | planned creation or existing suite | pending |
| 02-15-2 | 02-15 | 12 | PKG-07 | T-02-29 | Applications compose typed mail through one backend service with configurable sender. | targeted unit / static preparation | `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test .tmp/tests-dist/tests/platform-mailer-provider.unit.test.js` | planned creation or existing suite | pending |
| 02-16-1 | 02-16 | 13 | PKG-08 | T-02-31 | Only one platform upload provider is installed; legacy-only CSRM configuration preserves behavior. | targeted unit / static preparation | `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test .tmp/tests-dist/tests/platform-storage-config.unit.test.js .tmp/tests-dist/tests/platform-storage-registration.unit.test.js` | planned creation or existing suite | pending |
| 02-16-2 | 02-16 | 13 | PKG-08 | T-02-31 | Only one platform upload provider is installed; legacy-only CSRM configuration preserves behavior. | targeted unit / static preparation | `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test .tmp/tests-dist/tests/attachment-config.unit.test.js .tmp/tests-dist/tests/attachment-storage.unit.test.js` | planned creation or existing suite | pending |
| 02-17-1 | 02-17 | 14 | PKG-08 | T-02-33 | A caller supplies trusted expected application and record authorization before opening an object. | targeted unit / static preparation | `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test .tmp/tests-dist/tests/platform-storage.unit.test.js` | planned creation or existing suite | pending |
| 02-17-2 | 02-17 | 14 | PKG-08 | T-02-33 | A caller supplies trusted expected application and record authorization before opening an object. | targeted unit / static preparation | `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test .tmp/tests-dist/tests/platform-storage-provider.unit.test.js .tmp/tests-dist/tests/attachment-storage.unit.test.js` | planned creation or existing suite | pending |
| 02-18-1 | 02-18 | 15 | PKG-01, PKG-02, PKG-03, PKG-04, PKG-05, PKG-06, PKG-07, PKG-08 | T-02-35 | ADR0008 acceptance requires actual runner/migration and both-engine regression evidence. | targeted unit / static preparation | `node --test scripts/lms/verify-phase2-evidence.test.mjs` | planned creation or existing suite | pending |
| 02-18-2 | 02-18 | 15 | PKG-01, PKG-02, PKG-03, PKG-04, PKG-05, PKG-06, PKG-07, PKG-08 | T-02-35 | ADR0008 acceptance requires actual runner/migration and both-engine regression evidence. | targeted unit / static preparation | `node scripts/lms/verify-phase2-evidence.mjs --all` | planned creation or existing suite | pending |

### Creation and execution dependencies

02-01 creates batch verifier/tests before its checkpoint; its --approved and --implementation modes block downstream tasks until real approval. 02-02 creates manifest, capture spec and evidence validator; orchestrator baseline must complete before 02-08 creates any token file or edits CSS/font/theme inputs. 02-03 creates strict config/boundary fixtures; 02-04/06 create package-local test discovery (CSRM src-only globs do not cover package tests). 02-09 creates invoked lint and isolated theme fixtures. 02-10 creates two-engine runtime helper/schema probe; 02-11/12 create claim/fence/dispatch/lifecycle tests; 02-13 creates transfer/crash/rollback fixtures. 02-15..17 create injected mail/private storage checks. 02-18 creates aggregate evidence audit.

All new tests are owned by the task listing them in <files>. Existing CSRM/identity scenarios and assertions remain. No absent verifier is treated as an existing wired gate.

### Exact runtime invocations

Every plan: full `pnpm --dir apps/backend test` ONCE (~100 minutes, unchanged authorization matrix); `pnpm --dir apps/csrm typecheck`; `pnpm --dir apps/csrm test --maxWorkers=6`; `pnpm --dir apps/csrm api:check`. Full `pnpm --dir apps/csrm test:e2e` ONCE for each shared-code plan; documentation-only plans reference phase evidence. Backend plans 02-07,02-10..17 also require `pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts --project=desktop` with unchanged budgets/route overrides on a quiet host, using the same valid E2E measured run when applicable.

02-02/08: `pnpm --dir apps/csrm exec playwright test e2e/phase2-visual.spec.ts --project=desktop` in frozen before/after modes; all matrix cells and zero unexplained differences mandatory. 02-09 orchestrator command: `pnpm --dir packages/design-tokens exec playwright test --config fixtures/playwright.config.ts`. Dedicated config discovers theme.spec.ts, launches the loopback-only fixture server on port3419, uses direct package-local existing pinned browser/axe dependencies and verifies both themes at 375x812/1440x900, computed fonts/weights, all semantic contrast pairs and axe. Executor only runs --list and node --check; actual browser/font/contrast evidence remains orchestrator-run.

Approval verification binds immutable proposal-record digests and actual operator attribution to the reviewed baseline snapshot. Authorized sequenced implementation progress has separate recorded path/digest evidence and does not require the live tree to equal the initial snapshot. Fixtures must accept valid prior-plan changes, reject unrelated drift and invalidate materially amended contracts.

02-07 generated contract check: preserve pre-generation schema bytes/digest, run api:generate and prove security-only edits emit identical bytes before invoking existing api:check. If a legitimate generated type delta is required, halt for amended approval of working-tree-aware reproducibility tooling; no commit or fake api:check pass.

Compile integration specs using `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false`. Orchestrator then invokes `pnpm --dir apps/backend exec node --test .tmp/tests-dist/tests/<file>` for these named groups, on SQLite and PostgreSQL using existing disposable helper configuration:

| Plan | Compiled integration files | Predicate |
| --- | --- | --- |
| 02-07 | lms-transport-identity.integration.test.js | Approved LMS token-only seam plus all CSRM/cross-client refusals |
| 02-10 | platform-job-schema.integration.test.js, platform-job-invariants.integration.test.js | Schema sync/restart retention and physical invariants |
| 02-11 | platform-job-store.integration.test.js, platform-job-transitions.integration.test.js | Atomic claim, scoped dedupe and every stale/expired transition |
| 02-12 | platform-job-runner.integration.test.js, platform-job-lifecycle.integration.test.js | Eligibility races, ordering, retry/dead-letter, bounded shutdown/restart |
| 02-13 | platform-job-transition.integration.test.js, platform-job-rollback.integration.test.js | Pre-existing/partial/crash/concurrent boot and safe rollback |
| 02-14 | iam-keycloak-sync.integration.test.js, platform-keycloak-bootstrap.integration.test.js | Old assertions retained, migration before dispatch, no dual authority |
| 02-17 | platform-storage-isolation.integration.test.js, platform-storage-delivery.integration.test.js | Deny foreign object before bytes, legacy compatibility and record authorization |

These are orchestrator-run checks, not executor unit loops. PostgreSQL/Docker/Strapi/browser prerequisites remain pending; do not invent environment variables or daemon availability. All mail, object storage and identity remotes are injected stubs. No actual runtime result is claimed.

## Wave 0 requirements

- Complete digest-bound contract-gap approval batch before implementation.
- Freeze screenshot manifest before baseline capture; preserve before evidence before any token/CSS/font/theme input changes.
- Package/type/lint fixtures, runner concurrency and migration harnesses on both supported databases, injected provider doubles and private-file isolation tests.

## Orchestrator-run verification

Runtime prerequisites and commands belong in each relevant plan. Preserve baseline/after/diff evidence in a run-isolated repository directory. Pending or unavailable checks block completion. Keep tracked Keycloak flags false; use stubbed mail/S3 transports and local storage only.

## Validation sign-off

- [ ] Every task has a targeted automated check or explicit preparation dependency.
- [ ] No three consecutive implementation tasks lack automated feedback.
- [ ] All new test files have creation tasks and exact invocation commands.
- [ ] Every plan explicitly names the standing gate in `docs/migration/lms/PHASES.md`.
- [ ] Runtime and operator approval evidence remains pending until performed/supplied.

Approval: pending. This strategy does not approve the Phase 2 contract batch.
