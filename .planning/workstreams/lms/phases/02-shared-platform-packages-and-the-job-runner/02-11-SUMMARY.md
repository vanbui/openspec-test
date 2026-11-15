---
phase: 02-shared-platform-packages-and-the-job-runner
plan: "11"
status: complete
completed: 2026-10-24
---

# 02-11 Summary: atomic scoped enqueue and ownership-fenced transitions

Workstreams affected: **iam** and **csrm** (none at runtime: nothing calls the store yet), **lms** (job storage for the runner in 02-12).

## What changed

- **`src/platform/jobs/payload.ts`**: a bounded payload envelope (64 KiB of UTF-8 JSON, version 1). It accepts only plain JSON values: no cycles, sparse arrays or class instances. Errors carry only a code, never payload content.
- **`src/platform/jobs/store.ts`**:
  - **Enqueue** inserts on conflict of `scopedDedupeKey`, then reads the row back. Concurrent identical calls return one durable identity. A digest match whose stored raw tuple differs is refused as `JOB_DEDUPE_COLLISION`, never reused. A replay on a terminal row returns that row unchanged. Replacing an existing tuple with new intent is left to the owning domain (02-13/02-14).
  - **Claim** reads a candidate in stable due order (`nextAttemptAt`, then `id`), locking it on PostgreSQL. It then grants ownership only through a conditional update on id, generation, enabled application, eligibility against fresh database time, and the attempt and generation bounds. PostgreSQL uses `clock_timestamp()`. A `nextAttemptAt` equal to the database's current time counts as due.
  - **Disabled applications** are excluded both from the candidate read and inside the update, so their jobs are never claimed and their attempts never change.
  - **Expiry and overflow:** an expired lease on the final attempt becomes `dead-letter` without another attempt. Generation overflow is refused before increment.
  - **Errors:** driver errors are replaced by `JOB_DATABASE_OPERATION_FAILED`, because they can embed the private payload through SQL bindings.
- **`src/platform/jobs/transitions.ts`**: renew, complete, retry and cancel share one fence. After the row lock, the conditional update requires id, generation, `processing`, owner, and `leaseExpiresAt` strictly after fresh database time; equality counts as expired. A stale, superseded or expired caller changes zero rows and receives `lost-authority`. Every transition leaves the lease and terminal fields coherent with the approved record.
  - **Retry** uses full-jitter backoff, capped at `min(3600000, 1000·2^min(attempts−1,12))` ms, with injected randomness.
  - **Exhaustion** persists `dead-letter`.
  - **`lastErrorCode`** must be an upper-snake code of at most 120 characters.
  - **Caller transaction:** a caller may pass its own transaction, so a handler holding the user lock keeps user-before-job lock order.
- **Orchestrator fix (Task 1):** Strapi disables node-postgres's JSONB parser (`@strapi/database` PostgreSQL dialect), so raw queries return the payload as JSON text on both engines. The store decoded text only for SQLite, and one PostgreSQL test failed. The store now decodes text on both engines. Task 2 was told about this behaviour and handles it.

## Follow-up recorded, not changed

`src/platform/jobs/database-invariants.ts` (02-10) assumes PostgreSQL returns parsed jsonb. At boot it therefore validates the PostgreSQL payload as a JSON string rather than as the parsed value. The impact is low:
- jsonb only stores valid JSON;
- the size bound still applies, slightly more strictly;
- the store and transitions validate the parsed value on every read.

The file is outside this plan's approved list. Correct the comment and decode in the next amendment that touches it (02-13/02-14 move identity invariants into the job store).

## PostgreSQL proof

The integration tests ran on SQLite and on a disposable tmpfs PostgreSQL 16 (`iam-pg-gate` profile). Each run used throwaway credentials, the container was torn down afterwards, and the password never appears in the logs. Every engine run uses two independent database connections.

| Run | Result | Coverage |
|---|---|---|
| Task 1 | 138 / 138 | Store unit and integration tests, plus the 02-10 schema and invariant suites |
| Task 2 | 220 / 220 | Transition unit and integration tests, plus the store integration tests |

The Task 1 store integration covers:
- concurrent identical enqueue;
- two simultaneous claimers;
- scope separation;
- collision refusal;
- terminal replay;
- a disabled application, including one disabled between the read and the claim;
- due-time boundaries before, at and after;
- expired-lease reclaim and final-attempt dead-letter;
- overflow refusal;
- user relation agreement;
- a lock wait past due using `clock_timestamp`;
- restart.

The transition integration covers:
- each operation 1 ms before, at, and after expiry;
- every stale case (wrong owner, old generation, expired lease, non-processing status) with zero row changes;
- overflow;
- a cancellation racing a completion, which yields one terminal winner;
- the retry cap and exhaustion;
- jitter bounds;
- a lease expiring during a real database lock wait.

## Commits and observations

- Task 1: `1fd27a17`, observation 24 (record `bcf0506e`).
- Task 2: `dcca5857`, observation 25 (record `8cea4508`).
- The lockfile is unchanged.

## Standing gate

At `8cea4508`, 2026-10-24, quiet host with idle sleep blocked:

- Backend: **2,961 tests: 2,956 passed, 0 failed, 5 skipped**, in 50.7 min (02:08–02:59 AEDT). The skips beyond the 02-07 baseline are the four PostgreSQL variants of the job suites, which skip without the disposable gate and passed in the proofs above.
- CSRM E2E: **268 passed, 0 failed, 40 skipped** in 43.2 min (02:59–03:42 AEDT).
- Phase 8 performance (same run): **11 / 11 pass**. Samples: `evidence/02-11-perf-desktop-8cea4508.json`. Delivered JS is 0 to −8 bytes from 02-10 and CSS is unchanged; this plan changes no CSRM source.
- CSRM typecheck, unit, lint and api:check: no change under `apps/csrm` or `packages/` since the 02-09 gate.

Gate: **pass** for 02-11.
