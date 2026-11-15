---
phase: 01-platform-authorization-and-the-go-no-go-gate
plan: "03"
subsystem: database
status: complete
requirements-completed:
  - PLAT-02
key-files:
  created:
    - apps/backend/scripts/lms-benchmark/schema-sync-probe.mjs
    - apps/backend/tests/lms-schema-sync-probe.unit.test.ts
  modified:
    - docs/adr/0007-app-scoped-grants-and-grant-cache.md
provides:
  - Disposable schema-sync probe with guarded SQLite and PostgreSQL targets
  - Observed SQLite table drop and missing marker after unregistering the throwaway type
remaining: []
---

# Plan 01-03: disposable schema-sync probe handoff

Only plan 01-03's step-2 probe was executed. Plan 01-04 and later plans were not
started. STATE.md, ROADMAP.md and requirement completion were not changed.
ADR 0007 remains Proposed. This summary is a handoff, not plan completion.

## Preconditions verified before implementation

- `docs/performance/lms-go-no-go.md`: explicit GO by vanbui on 2026-10-21,
  measured revision `d50b7dd39a476e0000e327e5b9d820fcdca5cc8f`, evidence digest
  `96e0d30f5f75541ccffa8e6327b000d6a52b203ec21c546e84813639cc9e8e83`.
  Conditions 1–3 remain future Step 10/Phase 3 obligations.
- `docs/contract-gaps/lms-platform-authorization-approval.md`: whole-batch
  APPROVE by vanbui, reviewed revision `d523e97455545a2dcd64ed6b5eb23ab9d7b2540f`.
  SHA-256 of raw `git show` bytes matched all ten table entries at that revision
  and HEAD. `git diff HEAD -- docs/contract-gaps/` was empty.
- `01-STEP0-BASELINE.md`, attempt 4: full CSRM E2E recorded PASS, exit 0,
  268 passed / 0 failed / 4 skipped, on a quiet, awake host at integrated revision
  `e2e4e1fd315989f72a3361e665ef2b0f60781641`. That revision is an ancestor of
  starting HEAD `4aa3fb263f336e944d82aaf82887b4a846d42296`; the diff since it
  for `apps/backend/src`, `apps/backend/config` and `apps/csrm` was empty.
- The working tree was clean initially. Local plan review against the integrated
  revision confirmed the listed probe/test/ADR files cover this scope. The user's
  restricted command list overrides the plan's full-suite verification instruction;
  those gates remain with the orchestrator.

## Implementation and decisions

- Reuse `catalogue.mjs`'s `createRun`, `prepareRuntime` and `assertInside`, as used
  by `runtime.mjs`, plus `cli.mjs`'s constructed runtime environment and the existing
  compile child. No dependency or production schema/configuration change.
- Generate the throwaway type only in the disposable runtime. Remove its source
  and compiled registration between boots, keeping the same database. Both boots
  use administration mode, with application seeds/workers skipped and no listener.
- SQLite must resolve to exactly the current runtime's `schema-sync.sqlite`.
  Outside paths, the development database, and junction/symlink redirection are
  refused before registration. Retain the disposable database and logs as evidence.
- PostgreSQL requires the named gate environment variables and explicit database
  confirmation documented in ADR 0007 and the script header. It fixes the endpoint
  to loopback port 15432 and isolates all work in a fresh, owned random schema,
  removed in cleanup. It never starts Docker. PENDING exits 2; refusal/failure exits
  1; an observed outcome exits 0. No PostgreSQL connection was attempted here.
- Evidence is git-ignored and existing run IDs are refused. Logs redact generated
  secrets and gate credentials; no credentials are committed.

## Commands actually run and outcomes

Commands below were run from the repository root. Read-only file inspections,
Git status/diff/log checks and staged secret scans were also performed.

| Command/check | Result |
| --- | --- |
| Raw-byte SHA-256 verification using Node `execFileSync('git', ['show', revision + ':' + file])` and `createHash('sha256')` | 10/10 match at `d523e974` and HEAD; no contract-record drift |
| `git merge-base --is-ancestor e2e4e1fd315989f72a3361e665ef2b0f60781641 HEAD` | Exit 0 |
| `git diff --stat e2e4e1fd HEAD -- apps/backend/src apps/backend/config apps/csrm` | Empty |
| `pnpm --dir apps/backend exec tsc --noEmit` | Exit 0 |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | First exit 1: test references to `AggregateError` lacked the ES2021 promise library. Added a test-local library reference; repeat exit 0. No shared tsconfig change. |
| `node --test apps/backend/.tmp/tests-dist/tests/lms-schema-sync-probe.unit.test.js` | Exit 0; 5 passed, 0 failed |
| `node apps/backend/scripts/lms-benchmark/schema-sync-probe.mjs --database=sqlite --run-id=p1-schema-sync` | Exit 0; OBSERVED at `ee59505573fc043d2e2f553fca04b78f94701e03` |
| `git check-ignore apps/backend/.tmp/lms-benchmark/p1-schema-sync/schema-sync-result.json` | Exit 0; ignored |
| `git check-ignore apps/backend/.tmp/lms-benchmark/p1-schema-sync/base/runtime-0/schema-sync.sqlite apps/backend/.tmp/lms-benchmark/p1-schema-sync/base/runtime-0/compile.log` | Exit 0; both ignored |
| `git diff --check` and `git diff --cached --check` | Exit 0 |

The five focused tests cover argument validation, refusal of non-disposable SQLite
paths and redirected directories, registration removal/cleanup preserving adjacent
files, PostgreSQL disposal/connection/schema guards, and PENDING versus real errors.

## Observed SQLite evidence

- Strapi 5.51.0; SQLite 3.51.3; `forceMigration=true`, `runMigrations=true`.
- First boot: 117 tables; `lms_schema_sync_probes` and its marker row present.
- Second boot after removing the throwaway registration: 116 tables; that table
  dropped and marker absent. It was the only removed table. Both instances shut down.
- Root: `apps/backend/.tmp/lms-benchmark/p1-schema-sync/`.
- Aggregate evidence: `schema-sync-result.json`.
- Runtime evidence: `base/runtime-0/{registered,unregistered}-result.json` and
  `base/runtime-0/schema-sync.sqlite`.
- Logs: `base/runtime-0/compile.log`, `registered.log`, `unregistered.log`.
  Successful compile log is empty; boot logs contain the observations and shutdown.
- Implementation commit: `ee595055` (`feat(lms-01-03): add isolated schema-sync probe and safety tests`).

## Remaining orchestrator work

1. Run the PostgreSQL leg against the disposable `iam_pg_gate`
   service, with environment settings and confirmation described in ADR 0007.
   Use a fresh run ID, retain evidence and verify owned-schema cleanup. PostgreSQL
   remains PENDING and must not be inferred from SQLite.
2. Run the standing gate under the runbook's quiet-host scheduling: backend suite
   including the unchanged authorization matrix, CSRM typecheck/unit/E2E, and the
   unchanged desktop performance spec with retained measurements. None of those
   suites or benchmarks ran in this task.
3. Review evidence and complete plan/state/roadmap tracking only after all required
   gates pass. ADR acceptance stays reserved to 01-11; D-02 keeps production types
   registered regardless of probe outcomes.

No branch switch, push, external lookup, Docker start or source-system access was
performed. Normal development and shared databases were not opened by the probe.

## Orchestrator completion (2026-10-21)

The executor run was stopped at the operator's request (usage limit) after it had written the ADR notes and this summary; the orchestrator committed them and completed the plan.

**PostgreSQL leg.** `docker compose -f docker/docker-compose.yaml --profile iam-pg-gate up -d --wait iam_pg_gate`, with throwaway credentials passed only in the environment, then `node apps/backend/scripts/lms-benchmark/schema-sync-probe.mjs --database=postgres --run-id=p1-schema-sync-postgres`: exit 0, OBSERVED at `227346870df207f1377b9ae5d7970456d2a32d48`. PostgreSQL 16 drops the unregistered type's table and its marker row (116 to 115 tables in the probe's owned schema, nothing else removed), and the owned schema was dropped in cleanup. The container was then stopped and removed. Evidence: `apps/backend/.tmp/lms-benchmark/p1-schema-sync-postgres/` (git-ignored; scanned for credentials, none found). Recorded in ADR 0007's notes (`f1768a00`), which stays Proposed.

**Standing gate** (application code unchanged since `e2e4e1fd`; 01-03 changed only a benchmark script, its unit test and documentation):

| Gate | Revision | Result |
| --- | --- | --- |
| `pnpm --dir apps/backend test` | `2e3735d9` (tree identical to `f1768a00`; that merge of `origin/lms` added no file change) | PASS, exit 0: 2,595 tests, 2,588 pass, 0 fail, 7 skipped, 87 min. The authorization-matrix tests ran and pass; the matrix test file is unchanged since `29c06b1a`. |
| `pnpm --dir apps/csrm typecheck` | `f1768a00` | PASS, exit 0 |
| `pnpm --dir apps/csrm test` | `f1768a00` | Two default runs: 4 failures each (6,457 / 6,461), a different four each time. All are timing assertions (20 s test timeouts, `waitFor` misses) in files that pass when run alone (172 / 172 and 66 / 66). `pnpm --dir apps/csrm test --maxWorkers=6`: PASS, exit 0, 6,461 / 6,461. No CSRM code changed in this plan; this is suite contention on a 12-thread laptop (owner `csrm`). |
| `pnpm --dir apps/csrm test:e2e` | `e2e4e1fd` (Step 0 attempt 4) | PASS, 268 passed / 0 failed / 4 skipped. It still covers the application code: `git diff e2e4e1fd HEAD -- apps/backend/src apps/backend/config apps/csrm` is empty. |
| CSRM Phase 8 performance spec | n/a | Not required: 01-03 changed no shared backend code. |
