---
phase: 02-shared-platform-packages-and-the-job-runner
plan: "12"
status: complete
completed: 2026-10-24
---

# 02-12 Summary: registered dispatch and a bounded worker lifecycle

Workstreams affected: **iam** and **csrm** (none at runtime: the worker is not wired into boot until 02-14), **lms** (the runner its later handlers will use).

## What changed

- **`src/platform/jobs/config.ts`** reads the four approved keys with their defaults and bounds, accepting decimal safe integers only: `IDAMBOX_JOB_POLL_MS` (5000), `IDAMBOX_JOB_LEASE_MS` (60000), `IDAMBOX_JOB_ATTEMPT_MS` (30000) and `IDAMBOX_JOB_MAX_ATTEMPTS` (10). It refuses a lease shorter than `attempt + max(1000, ceil(attempt/4))` and never echoes the input. No `.env` file changed.
- **`src/platform/jobs/registry.ts`** holds typed, frozen handler definitions. Each declares an owner application, type, payload version and schema, attempt bound and eligibility. `keycloakJobEligible` gates shared identity work on IAM's existing provisioning configuration, not on CSRM or LMS flags. The production registry is empty, and the IAM handler moves in 02-13/02-14. There is no future marking handler.
- **`src/platform/jobs/runner.ts`** runs a single poll (`runOne`), sketched below.

  ```
  claim
    -> resolve handler
    -> check application and handler eligibility
    -> validate payload against the handler schema
    -> renew lease
    -> check eligibility again
    -> run handler (abort signal, deadline = min(runner, handler) attempt limit)
    -> complete, or retry with a code
  ```

  - **Failures:** an unknown type, an unsupported version or a schema failure retries with a closed code, so it ends in dead-letter, and the payload never appears. Runner errors cross the boundary only as `JOB_RUNNER_FAILED` or a payload code.
  - **Eligibility lost after claim:** a separate fenced update releases the job, restores the attempt and defers it (below).
- **`src/platform/jobs/lifecycle.ts`** provides `startJobWorker` and `stopJobWorker`, with one non-overlapping loop per Strapi instance.
  - **Scheduling:** timers are unref'd. Every result waits `pollMs` after it settles, which matches the existing Keycloak worker.
  - **Stop:** it aborts the in-flight attempt, stops scheduling and drains for at most one lease interval. A stalled handler keeps its local registration until it settles, so no duplicate worker can start. Its durable lease expires and another instance recovers it.
  - **Logs:** only `JOB_RUNNER_FAILED` or `JOB_SHUTDOWN_TIMEOUT`.
  - **Boot:** not wired yet; 02-14 does it. The administration boot must never call start.
- **`schema.json`** is unchanged; no admin UI configuration was required.
- **`docs/migration/lms/JOB-RUNNER.md`** is the operator guide: configuration, handler obligations under at-least-once delivery, the meaning of each state, sanitized diagnostics, the rule against automatic repair, shutdown and restart, and the boot contract.

## Review corrections

- **Head-of-line starvation (Task 1).** The store's claim filters by enabled application only. A job whose application is enabled but whose handler is ineligible (IAM Keycloak work with provisioning off) was released with the same `nextAttemptAt`. Every later poll then reclaimed that same oldest job, so eligible work behind it never ran. The fenced release now also sets `nextAttemptAt` to fresh database time plus `pollMs`, still refunding the attempt and never acting over a newer generation. A both-engine test proves an ineligible older job steps aside, a newer eligible job completes, and the deferred job completes once eligibility returns.
- **Runbook accuracy (Task 2).** The draft said payload and lease fields were hidden from operators. `private` removes them from content-API responses only. The admin Content Manager still shows them and lets any administrator with update permission on `idambox-job` edit them, which bypasses the ownership fence. The guide now says this and recommends read-only operator access.

## Follow-ups

- **Operator decision:** restrict administrator access to `idambox-job` to read-only, by role configuration or a later hardening plan.
- **Throughput:** one job per poll interval per instance, inherited from the Keycloak worker. Revisit before LMS volumes depend on the runner, for example by polling again immediately after a non-idle result.
- **Carried from 02-11:** the boot invariant reads PostgreSQL payloads as JSON text.

## PostgreSQL proof

Ran on a disposable tmpfs PostgreSQL 16 (`iam-pg-gate` profile) with throwaway credentials. The container was torn down after each run, and the password never appears in the logs.

| Task | Result | Covers |
|---|---|---|
| 1 | 83 / 83 (runner unit and integration) | Tracer dispatch to completion; persisted attempt maximum; disabling before the read, between read and claim, at the claim and before dispatch, with no attempt consumed and resumption on re-enable; recovered final reservation; due order including equality with the id tie-break; compensation refused on races; invalid payloads failing closed with no private content; late settlement against a newer generation; unknown final attempt reaching dead-letter; ineligible-head deferral |
| 2 | 67 / 67 (lifecycle unit and integration, plus the runner integration) | Bounded shutdown with a stalled handler; no second local worker; restart recovering an expired lease; a live foreign lease surviving shutdown and restart; exhaustion to dead-letter; logs free of payload content |

## Commits and observations

- Task 1: `a179679c`, observation 26 (record `c6349501`).
- Task 2: `fd4fddfd`, observation 27 (record `bd4cec25`).
- The lockfile is unchanged.

## Standing gate

At `bd4cec25`, 2026-10-24, quiet host with idle sleep blocked:

- Backend: **3,031 tests: 3,024 passed, 0 failed, 7 skipped**, in 51.7 min (04:05–04:57 AEDT). The skips beyond the 02-07 baseline are the six PostgreSQL variants of the job suites, which passed in the proofs above.
- CSRM E2E: **268 passed, 0 failed, 40 skipped** in 43.4 min (04:57–05:40 AEDT).
- Phase 8 performance (same run): **11 / 11 pass**. Samples: `evidence/02-12-perf-desktop-bd4cec25.json`. Delivered JS is −9 to +4 bytes from 02-11 and CSS is unchanged; this plan changes no CSRM source.
- CSRM typecheck, unit, lint and api:check: no change under `apps/csrm` or `packages/` since the 02-09 gate.

Gate: **pass** for 02-12.
