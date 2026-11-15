# Phase 4 evidence

Phase 4 (LMS endpoints and the OpenAPI contract) exit evidence, written by plan 04-17. Each Result is `pass`, `fail` or `blocked` with its reason, taken from a real run on this host and never inferred. No historical exception (Phase 3 D1, D2 or D3) is carried forward.

Host: macOS (Darwin 24.6.0, i7-8750H x12, 16 GiB). Raw logs are git-ignored under `apps/backend/.tmp/lms-gate/04-17/`. Times are UTC.

## Task 1: approved batch and mandatory cross-engine endpoint proof

Preflight, before each run:

| Command | Revision | Exit | Output |
|---|---|---|---|
| `node scripts/lms/verify-phase4-contract-batch.mjs --approved` | `5681505a`; `9e3b6781` | 0; 0 | approval verified, 7 records (amendment 13, then amendment 14) |
| `node scripts/lms/verify-phase4-contract-batch.mjs --implementation 04-17` | `5681505a`; `9e3b6781` | 0; 0 | scoped pre-task drift check passed for 04-17, progress 45 |
| `git log HEAD..main -- apps/backend` | `5681505a`; `9e3b6781` | 0; 0 | empty: no shared-backend change to reconcile |

Runtime: Node v24.20.0, pnpm 11.24.0. PostgreSQL 16.15 (`postgres:16-alpine`) is the disposable `iam_pg_gate` service of `docker/docker-compose.yaml` (profile `iam-pg-gate`) at `127.0.0.1:15432`. It is configured through the `IAM_PG_GATE_*` variables with a throwaway password kept outside the repository, and `LMS_PG_GATE_DISPOSABLE_DATABASE=iam_pg_gate` confirms the database is disposable. `LMS_PG_GATE_REQUIRED=true`, so a missing database fails instead of skipping. Keycloak, provider and mail transports are the suites' local fakes; nothing leaves the machine.

Command (the plan's Task 1 verify, from the repository root):

```
pnpm --dir packages/online-test-grading build && node scripts/lms/check-phase4-contract.mjs --complete && pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-concurrency.integration.test.js .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js
```

| Run | Revision / tree | Start | End | Duration | Exit | Counts | Result | Raw log |
|---|---|---|---|---|---|---|---|---|
| 1 | `5681505a` / `55a105e5` | 2026-11-08T18:36:55Z | 2026-11-08T18:43:20Z | 385 s | 1 | 599 tests, 596 pass, 3 fail, 0 skipped | fail: post-commit document-event lookups outlived each boot's close (amendment 14) | `task1-run1-5681505a.log` |
| 2 | `9e3b6781` + the amendment 14 helper change (committed with this file) | 2026-11-08T21:39:49Z | 2026-11-08T21:45:26Z | 337 s | 0 | 641 tests, 641 pass, 0 fail, 0 skipped | pass | `task1-run2-9e3b6781.log` |

Run 2 detail:

- `check-phase4-contract.mjs --complete`: contract verified, 47 operations, 93 schemas, 0 pending.
- Both `tsc` builds: exit 0.
- `lms-authorization-matrix.integration`: the matrix equals ledger rows 01..47; every operation passes for every actor over HTTP on PostgreSQL, with refusal isolation (no `api::` row count change, no private bytes); the seed-disabled boot refuses all 43 LMS bearer grants while CSRM access stays available. The same file passed on SQLite in 04-16 and in the 04-16 backend suite.
- `lms-endpoints-concurrency.integration`: the six cross-cutting transactional races pass on SQLite (51 s) and on PostgreSQL (72 s), none skipped.

Run 1 failures, for the record: the matrix test was aborted (`Error: aborted`), the seed-disabled test found 0 seeded people where 1 was expected, and the concurrency file crashed on a `KnexTimeoutError`. Every PostgreSQL race passed. Strapi's after-commit event lookups were still waiting for a connection when the helper destroyed the instance. Amendment 14, approved by operator vanbui on 2026-11-09 (reviewed revision `b43572d1`, recorded in `9e3b6781`), makes the helper's `close()` wait, at most 10 s, for an idle pool. No test expectation or production code changed.

Result: **pass**. The mandatory PostgreSQL and SQLite endpoint proof passes with no skip.

## Task 2: standing gate

Preflight at `de7a72a8`: `--approved` exit 0; `--implementation 04-17` exit 0, progress 46; `git log HEAD..main -- apps/backend` empty.

Every command ran once, in order, from the repository root at `de7a72a8` (tree `8446a743`, clean working tree), with Node v24.20.0 and pnpm 11.24.0. The PostgreSQL gate variables were unset, so the backend suite's PostgreSQL-only cases skip; the mandatory PostgreSQL proof is Task 1. Raw logs are `task2-<n>-<name>.log` beside `gate-summary.txt`.

| # | Command | Start | End | Duration | Exit | Counts | Result |
|---|---|---|---|---|---|---|---|
| 1 | `pnpm --dir apps/backend test` | 2026-11-08T21:48:30Z | 2026-11-08T23:30:02Z | 6,092 s | 0 | 4,666 tests, 4,621 pass, 0 fail, 45 skipped (PostgreSQL-gated and POSIX-only) | pass; the CSRM authorization matrix (`authorization-matrix.integration`) passes unchanged |
| 2 | `pnpm --dir apps/csrm typecheck` | 2026-11-08T23:30:02Z | 2026-11-08T23:30:08Z | 6 s | 0 |  | pass |
| 3 | `pnpm --dir apps/csrm test` | 2026-11-08T23:30:08Z | 2026-11-08T23:32:40Z | 152 s | 0 | 257 files, 6,777 tests, 6,777 pass | pass; `notification-trigger.test.tsx` (C-W3, Phase 3 D1) passed in this run |
| 4 | `pnpm --dir apps/csrm test:e2e` | 2026-11-08T23:32:40Z | 2026-11-09T00:22:07Z | 2,967 s | 0 | 291 passed, 40 skipped, 0 failed | pass |
| 5 | `pnpm --dir apps/csrm api:check` | 2026-11-09T00:22:07Z | 2026-11-09T00:22:10Z | 3 s | 0 | no `schema.d.ts` diff | pass; compares against the committed contract output |
| 6 | `pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts` | 2026-11-09T00:22:10Z | 2026-11-09T00:24:59Z | 169 s | 0 | 12 passed | pass; all 11 route/actor budgets from `docs/performance/phase-08-baseline.md`, unchanged, plus the deferred quick-find code check |

The fresh raw performance results are `task2-6-performance-desktop.json`, copied from `apps/csrm/.tmp/performance/baseline-desktop.json`. No cross-host percentage or delta is drawn: the budgets are absolute and no comparable raw baseline from this host is recorded.

Notes:

- The E2E and performance web servers log `Error: The destination stream closed early.` when a test leaves a page before its streamed response ends. No test failed with it.
- The CSRM E2E harness boots Strapi in development mode, which regenerated `apps/backend/types/generated/contentTypes.d.ts`: it added `ApiLmsPublicRateLimitBucketLmsPublicRateLimitBucket`, the private bucket type registered in 04-13 (`9d58c433`) whose generated declaration was never committed. The file is outside 04-17's approved paths, so it was restored and its diff kept as `task2-regenerated-contentTypes.diff`. It does not affect any gate: typecheck and the backend build passed on the committed file. It is recorded as a follow-up for a later approved change.

Result: **pass**. All six standing-gate commands pass with no waiver.
