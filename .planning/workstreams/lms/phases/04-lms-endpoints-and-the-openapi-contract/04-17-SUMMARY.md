# 04-17 summary: complete standing gate and fresh Phase 4 evidence

**Status: COMPLETE 2026-11-09.** Tasks 1-2 are committed with progress observations 46-47. Both run under amendment 14, approved by operator vanbui (reviewed revision `b43572d1`, recorded in `9e3b6781`). Every gate passes with no waiver; no historical exception (Phase 3 D1, D2 or D3) is carried forward. Full evidence: [04-EVIDENCE.md](04-EVIDENCE.md).

| Task | Commit | Observation | Result |
|---|---|---|---|
| 1. Verify the approved batch and the mandatory cross-engine endpoint proof (amendment 14) | `bb7b498d` | 46 | concurrency and matrix tests with `LMS_PG_GATE_REQUIRED=true`: 641 tests, 641 pass, 0 fail, 0 skipped; `--complete` 47 operations, 93 schemas, 0 pending |
| 2. Record the standing-gate outcomes | `3224bf9e` | 47 | all six gate commands exit 0 at `de7a72a8` |

Task 1 (amendment 14):

- The disposable PostgreSQL 16.15 database was the repository's `iam_pg_gate` compose service (profile `iam-pg-gate`), with throwaway credentials kept outside the repository. It was stopped and removed after Task 1.
- The first run at `5681505a` failed 3 of 599 tests. Every PostgreSQL race passed. Strapi's after-commit document-event lookups were still waiting for a connection when the shared helper destroyed each boot. That aborted the matrix test, and a 60 s pool timeout then broke the next boot.
- Amendment 14 makes `bootLmsEndpointRuntime().close()` in `apps/backend/tests/helpers/lms-endpoint-runtime.ts` wait, at most 10 s, until the pool has no connection in use, awaited or being created, before it destroys the instance. No test expectation and no production code changed.
- The rerun passed every test with no skip. The 47-row matrix ran over HTTP on PostgreSQL, and the six transactional races passed on both engines.

Task 2, at `de7a72a8` with a clean tree:

| Command | Duration | Result |
|---|---|---|
| `pnpm --dir apps/backend test` | 6,092 s | 4,666 tests, 4,621 pass, 0 fail, 45 skipped (PostgreSQL-gated and POSIX-only); CSRM authorization matrix unchanged |
| `pnpm --dir apps/csrm typecheck` | 6 s | pass |
| `pnpm --dir apps/csrm test` | 152 s | 6,777 of 6,777 pass, including C-W3 `notification-trigger.test.tsx` |
| `pnpm --dir apps/csrm test:e2e` | 2,967 s | 291 passed, 40 skipped, 0 failed |
| `pnpm --dir apps/csrm api:check` | 3 s | no schema diff |
| `pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts` | 169 s | 12 passed, within the unchanged Phase 8 budgets |

Follow-up, outside this plan's approved paths: the CSRM E2E harness boots Strapi in development mode, and that boot regenerates `apps/backend/types/generated/contentTypes.d.ts` with the private `lms-public-rate-limit-bucket` declaration from 04-13. That declaration was never committed. The file was restored, and the diff is kept with the raw gate logs. A later approved change should commit the regenerated file.

Known failure outside this workstream: `scripts/lms/verify-visual-evidence.test.mjs` still fails on the CSRM demo commit `80a1fa7b`. It is not part of the standing gate.

Evidence limits: Keycloak, provider (Vimeo) and mail transports are local fakes, and nothing left the machine. The performance budgets are absolute, so no cross-host delta is drawn.
