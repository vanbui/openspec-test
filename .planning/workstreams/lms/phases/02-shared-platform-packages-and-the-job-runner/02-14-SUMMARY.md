---
phase: 02-shared-platform-packages-and-the-job-runner
plan: "14"
status: complete
completed: 2026-10-24
---

# 02-14 Summary: Keycloak runner activation and lifecycle proofs

Workstreams affected: **iam** (user deletion now also refuses jobs linked by relation), **csrm** (none at runtime), **lms** (the runner's boot, shutdown and restart behaviour is proven with its first production handler).

02-13 had already wired the identity handler, transactional enqueue and cancel, and boot. This plan verified that work, closed one gap and added the runtime proofs.

## What changed

- **`src/iam/identity/register-identity-writes.ts`:** user deletion refuses while any job references the user by `userDocumentId` or by the `idamboxUser` relation, in any application and any status, inside the existing user lock. Before, only `userDocumentId` was checked. With the old guard restored, exactly the five relation-only deletion cases fail.
- **`tests/iam-keycloak-sync.integration.test.ts`** (both engines; the 17 existing tests are unchanged apart from indentation; assertions 116 → 194):
  - **Tracer:** a Document Service disable commits the user write and one pending `iam` / `keycloak-sync` job together. One runner poll calls disable, then endSessions, for the right subject under a live fence, and completes. A late completion afterwards loses authority.
  - **Rollback:** rolling back the disable removes both the user write and the job.
  - **Reactivation:** cancels pending work atomically, and a rollback restores both. Reactivation after a claim revokes authority before dispatch and refuses the late completion.
  - **Stale work:** a subject relink or a newer `grantsGeneration` cancels the job with no call to the old subject.
  - **Deletion:** refused for a pending, processing, completed, cancelled or dead-letter job referencing the user by either key alone.
  - **Eligibility:** IAM revocation stays eligible and dispatches with LMS and CSRM disabled. With provisioning off, no worker is registered.
- **`tests/platform-keycloak-bootstrap.integration.test.ts`** (new, both engines, real compiled `index.ts` bootstrap and destroy):
  - **Refusal:** in normal and administration mode, a job invariant violation and an identity invariant violation each refuse boot before seeds or a worker. No seed row is written and the bad row is unchanged.
  - **Administration boot:** with provisioning eligible, it keeps the invariants and registers no worker.
  - **Normal boot:** an eligible boot registers exactly one worker, `destroy` stops it once, and a second stop is harmless.
  - **Restart:** reboot recovers an expired lease (new owner, generation and attempt advanced), dead-letters an expired final attempt, and leaves a live foreign lease byte-identical.
- **`tests/iam-keycloak-sync-worker.unit.test.ts`:** all six scenarios kept; five added. Assertion call sites 25 → 50.

`index.ts`, `user-lock.ts`, identity `database-invariants.ts`, `outbox.ts`, `worker.ts` and `job-handler.ts` needed no change: the probes exposed no defect.

### Worker unit scenario map

| Test | Seam | Assertions before → after |
|---|---|---:|
| stalled claim dependency cannot prevent bounded teardown or start a second worker | injected runner | 7 → 7 |
| worker bounds use SET LOCAL and aborted coordination rolls back; ordinary writes receive no timeouts | transaction fake | 4 → 4 |
| a database timeout escapes the worker lock transaction for normal rollback | transaction fake | 2 → 2 |
| stopping during the poll delay removes a settled worker so it can restart | lifecycle runner | 2 → 2 |
| off mode is inert and the registered identity handler remains ineligible | registry and client guards | 3 → 3 |
| generic worker config has safe bounds and overflow-safe capped full-jitter backoff | configuration and random seams | 7 → 7 |
| stale generation and owner settlements lose authority before any remote call (new) | conditional-update fake, real transitions and handler | 0 → 3 |
| subjectless work completes without constructing a client (new) | real handler, constructor guard | 0 → 3 |
| remote failure retries with capped jitter then dead-letters on exhaustion (new) | fake client, injected randomness | 0 → 9 |
| provisioning alone gates identity eligibility for every LMS and CSRM flag pair (new) | environment matrix | 0 → 2 |
| one worker never dispatches concurrently and restarts after a drained stop (new) | deferred runner, real lifecycle | 0 → 8 |

## Review corrections

- **The new Task 1 suite never ran.** It compiled, but Strapi could not boot a second time in that process: the retained suite's teardown restores `NODE_ENV` to unset, and Strapi reads it when loading configuration. The suite now sets `NODE_ENV=development` for its duration and restores it.
- **A vacuous off-mode check (Task 1).** The provisioning-off test waited one tick, while a worker waits `pollMs` before its first poll, so it passed whether or not a worker existed. It now proves no worker is registered (a fresh `startJobWorker` on that instance returns true).
- **Gate flake (companion `e2fcf93b`).** See the standing gate below.

## PostgreSQL proof

Ran on a disposable tmpfs PostgreSQL 16 (`iam-pg-gate` profile) with throwaway credentials. The container was torn down after each run, and the password never appears in the logs.

| Task | Result | Covers |
|---|---|---|
| 1 | 449 / 449 | Every identity and job suite (the 02-13 list), including the new Task 1 scenarios |
| 2 | 488 / 488 | The same list plus the new bootstrap suite (both engines) and the token CLI suite |

SQLite, run separately: Task 1 sync suite 36 / 0 / 1; worker unit 11 / 11; bootstrap 6 / 0 / 1 (the skip is the PostgreSQL variant).

## Commits and observations

- Task 1: `75562ef5`, observation 30 (record `0dd48fad`).
- Task 2: `2806bc80`, observation 31 (record `a1a907aa`).
- Gate companion: `e2fcf93b` (`tests/helpers/lms-platform-migration-runtime.ts`, outside every plan's file list).
- The lockfile is unchanged.

## Follow-ups

- **Operator decision:** the one-time development database reset (`docs/migration/lms/KEYCLOAK-JOB-TRANSITION.md`) is still not run.
- **Carried:** read-only admin access to `idambox-job`; throughput of one job per poll per instance; the 02-10 boot invariant reads PostgreSQL payloads as text; the midPoint realm digest (IAM).

## Standing gate

At `a1a907aa`, 2026-10-24, quiet host with idle sleep blocked:

- Backend: **3,069 tests: 3,058 passed, 1 failed, 10 skipped**, in 52.6 min (10:30–11:23 AEDT).
  - **The failure:** `lms-role-migration` "a normal boot of this release upgrades a previous-release database…" threw `ENOTEMPTY` while removing its previous-release workspace. That cleanup runs in a `finally`, so the error would also have hidden any earlier failure in that test.
  - **Reruns:** the file passed 5 / 5 three times in a row at the same revision, and it passed in both PostgreSQL proofs.
  - **Fix:** companion `e2fcf93b` makes the cleanup retry (`maxRetries: 5`), and the suite passes with it (role migration plus slugs, 11 / 11). This plan changes nothing that test exercises.
  - **Skips:** the ones beyond the 02-07 baseline are PostgreSQL variants, which passed in the proofs above.
- CSRM E2E: **268 passed, 0 failed, 40 skipped** in 43.4 min (11:23–12:06 AEDT).
- Phase 8 performance (same run): **11 / 11 pass**. Samples: `evidence/02-14-perf-desktop-a1a907aa.json`. Delivered JS is −7 to −2 bytes from 02-13 and CSS is unchanged; this plan changes no CSRM source.
- CSRM typecheck, unit, lint and api:check: no change under `apps/csrm` or `packages/` since the 02-09 gate.

Gate: **pass** for 02-14, with the cleanup flake fixed.
