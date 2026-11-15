---
phase: 02-shared-platform-packages-and-the-job-runner
plan: "13"
status: complete
completed: 2026-10-24
---

# 02-13 Summary: Keycloak identity work moves from the outbox onto idambox-job

Workstreams affected: **iam** (Keycloak synchronization now runs as registered `iam` / `keycloak-sync` jobs; auth failures now dead-letter), **csrm** (none at runtime beyond the shared identity writes), **lms** (the first production handler on the shared runner).

## What changed

- **Outbox removed.** `apps/backend/src/api/keycloak-sync-outbox` is deleted, and nothing transfers from it (approved no-transfer decision). The legacy UID appears only in the replacement test, the role-migration test and the verifier test.
- **`src/iam/keycloak-sync/outbox.ts`** writes identity intent as jobs through the transaction-bound Document Service, keyed by the user's `documentId`, and maps job errors onto the existing `IAM_OUTBOX_*` codes.
- **`src/iam/keycloak-sync/job-handler.ts`** (new): `createIamJobRegistry` always registers the handler. Each run:
  1. takes the user lock;
  2. renews the lease;
  3. rechecks inactivity, `externalSubject` and `grantsGeneration`, and cancels on mismatch;
  4. completes subjectless work without a Keycloak client;
  5. settles through `transitions` inside the same coordinated transaction, so user-before-job lock order holds.
- **`worker.ts`** delegates to the generic runner.
- **`src/index.ts`** runs the job invariants, then the identity invariants. It starts the worker only when `registry.resolve("iam","keycloak-sync")?.eligible()`, so off mode still has no worker, and stops it in `destroy`. Administration boot returns before the start.
- **`user-lock.ts`:** SQLite reserves the write with an empty `idambox_jobs` update and retries only on busy or locked. **`register-identity-writes.ts`** rebuilds its input for each retry.
- **Identity invariants:** the job link is unique on the job side, and `iam` / `keycloak-sync` payloads must carry dedupe key = `userDocumentId`, matching the user relation.
- Generated content types regenerated. ADR 0002 amended.
- **Tests:** every identity test and helper moved onto jobs with no assertion lost. `platform-job-replacement.integration.test.ts` is new. `docs/migration/lms/KEYCLOAK-JOB-TRANSITION.md` maps each old assertion to its replacement, lists the remaining legacy references, describes the dead-letter change, and holds the development reset runbook.

## Behaviour change (approved)

Keycloak auth failures used to retry forever. They now retry up to `maxAttempts` (10) with capped backoff, then persist `dead-letter`, as the approved record requires ("persistent dead-letter on exhaustion under ADR 0008"). Operators must watch dead-letter identity jobs. Local authorization still refuses inactive users immediately.

## Amendment 6

Two 02-10 job tests used `iam` / `keycloak-sync` as a generic fixture, which the new identity invariant correctly refuses. Both files belong to recorded 02-10 events, so `docs/contract-gaps/lms-platform-packages-amendment-6.md` admits them into Task 2 for fixture changes only (`invariant-fixture` and `schema-fixture` types, every assertion kept). The operator approved it, applied in `0c5c9dc7`, and confirmed the reviewed revision, recorded in `3775cde7`.

## Review corrections

- **Task 1, first run:** 15 PostgreSQL failures (rollback, retry, error codes, an HTTP 204/500 case, fixtures) went back for a correction pass. The one remaining test still expected indefinite retry, and the orchestrator rewrote it to expect capped retries, then dead-letter, per the record.
- **Verifier drift:** a companion edit to a recorded 02-10 test was refused. It was reverted (`463714ed`) and carried by amendment 6 instead.
- **Task 2, role migration:** two tests read `idambox-job` in the release before LMS work, which still had the outbox. Rewritten:
  - the previous release's pending work is read through its own outbox;
  - after the upgrade, none of it transfers;
  - a probe job queued before the role migration comes through unchanged.
- **Standing gate:** `iam-scim-token-cli.unit.test.ts` checks the text of `index.ts` for the administration-boot order and still named `startKeycloakSyncWorker(strapi)`. It now names `startJobWorker(strapi` (companion `b0dbd887`, outside every plan's file list).

## PostgreSQL proof

Ran on a disposable tmpfs PostgreSQL 16 (`iam-pg-gate` profile) with throwaway credentials. The container was torn down after each run, and the password never appears in the logs.

| Task | Result | Covers |
|---|---|---|
| 1 | 127 / 128, then 17 / 17 on the corrected file | Replacement, IAM sync integration, job invariants and schema, identity invariants, user lock |
| 2 | 409 / 411, then 5 / 5 on the corrected role-migration file (also 5 / 5 on SQLite) | Every identity and job suite after the move |

## Follow-ups

- **IAM:** the midPoint `journey-seed.test.mjs` realm digest has been failing since LMS 01-09b added the `idambox-lms` client. It is not part of the standing gate, and its baseline is left to the IAM workstream.
- **Operator decision:** the one-time development database reset (runbook in `KEYCLOAK-JOB-TRANSITION.md`) has not been run. The local database still holds the ignored outbox table. Nothing is wiped without the operator.
- **Carried:** read-only admin access to `idambox-job`; throughput of one job per poll per instance; the 02-10 boot invariant reads PostgreSQL payloads as text.

## Commits and observations

- Task 1: `e48bc3b5`, observation 28 (record `83987e19`). Companion `49fc52df`; restore `463714ed`.
- Amendment 6: `0c5c9dc7`, confirmation `3775cde7`.
- Task 2: `80e705f3`, observation 29 (record `bf1308bc`). Companion `7149adb3` (midPoint journey scripts).
- Gate companion: `b0dbd887`.
- The lockfile is unchanged.

## Standing gate

At `bf1308bc`, 2026-10-24, quiet host with idle sleep blocked:

- Backend: **3,037 tests: 3,028 passed, 1 failed, 8 skipped**, in 51.6 min (08:00–08:52 AEDT). The failure was the stale boot-order check above. After the fix, its suite passes 22 / 22 at `b0dbd887`, and that commit changes only that test file. The skips beyond the 02-07 baseline are PostgreSQL variants, which passed in the proofs above.
- CSRM E2E: **268 passed, 0 failed, 40 skipped** in 43.2 min (08:52–09:35 AEDT).
- Phase 8 performance (same run): **11 / 11 pass**. Samples: `evidence/02-13-perf-desktop-bf1308bc.json`. Delivered JS is −3 to +12 bytes from 02-12 and CSS is unchanged; this plan changes no CSRM source.
- CSRM typecheck, unit, lint and api:check: no change under `apps/csrm` or `packages/` since the 02-09 gate.

Gate: **pass** for 02-13, with the one stale assertion corrected.
