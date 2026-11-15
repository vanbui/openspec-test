# ADR 0008: A platform job runner on Strapi instead of pg-boss

- **Status:** Accepted (2026-10-25, operator vanbui; see "Acceptance")
- **Date:** 2026-10-20
- **Decision:** D-13 in `docs/migration/lms/MIGRATION-BRIEF.md`

## Context

EdBright's AI writing feedback runs on pg-boss 12: a singleton `ai-generation` queue keyed by submission, with retries, backoff, expiry and heartbeat. Its worker runs as a GCP Cloud Run Job drained by a nightly script. IdamBox already has a lease-based outbox (`apps/backend/src/iam/keycloak-sync/`) and CSRM AI-run records (`csrm-ai-run`).

The options considered:

| | A. Keep pg-boss | B. Platform job runner (chosen) | C. Reuse CSRM AI-run records |
|---|---|---|---|
| Database | Postgres only; CSRM development and E2E run on SQLite | Any database Strapi supports | Any |
| Dependency or migrations | Adds a dependency and its own `pgboss` schema next to Strapi's | None new | None new |
| Visible in Strapi admin | No | Yes | Yes |
| Generality | High | Enough for marking volumes (tens to hundreds of jobs a day) | Built around one run per assessment |
| Several instances | Safe | Safe (lease) | Registry is per process |

## Decision

Generalise the Keycloak-sync outbox into an `idambox-job` content type with a worker library:
- job type, dedupe key (singleton per key), application;
- lease with owner and expiry, attempts and `maxAttempts`;
- exponential backoff through `nextAttemptAt`, and dead-letter on exhaustion;
- per-type handlers that a flagged application registers.

Keycloak sync and LMS `writing-feedback` both run on it, in process. The Cloud Run trigger and the nightly drain are dropped.

## Consequences

- One queue mechanism, tested on SQLite and Postgres, visible to operators in Strapi admin.
- Throughput is bounded by polling (configurable `pollMs`). Revisit pg-boss, or Postgres `SKIP LOCKED` batching, if volume grows by orders of magnitude.
- Moving Keycloak sync onto the runner must keep its existing tests and its shutdown-lease behaviour.

## Acceptance (2026-10-25)

Accepted on 2026-10-25 by operator vanbui, who settled the Phase 2 decisions. The status change is made by 02-18 Task 2 after `node scripts/lms/verify-phase2-evidence.mjs --all` reported no blocking item; the evidence model is pinned at `e29a06cf`.

**As implemented** (02-10..02-14; `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/`):

- **Content type:** `idambox-job` holds exactly the 17 approved fields. Payload and lease fields are private, and there is no content-API route. Boot checks its invariants before seeds and workers, refuses corrupt rows without repairing them, and creates five named indexes.
- **Store and transitions:** enqueue is idempotent per application, type and dedupe key, and refuses digest collisions. Claims are atomic against database time, and a disabled application is never claimed or charged. Renew, complete, retry and cancel are fenced on id, generation, owner and an unexpired lease. Retry uses capped full-jitter backoff, with a durable dead-letter.
- **Runner:** a typed registry and one non-overlapping worker per instance, with abort and a one-lease drain on shutdown. Boot starts a worker only when a registered handler is eligible.
- **Keycloak sync:** the outbox is removed, with no transfer of pending work. Identity intent is written as `iam` / `keycloak-sync` jobs keyed by the user's `documentId`, inside the user lock, and settled through fences. User deletion refuses while any job references the user. Every outbox assertion is preserved on the job store, as mapped in `docs/migration/lms/KEYCLOAK-JOB-TRANSITION.md`.

**Evidence:**

- **Standing gate at `0d0e2989` (02-17):** backend 3,292 passed, 0 failed, 17 skipped; CSRM E2E 268 passed, 0 failed; Phase 8 performance 11 / 11.
- **Current-tree PostgreSQL 16.13 run at `3968dfb7`:** 326 / 326 with no skips across the job schema, invariants, store, transitions, runner, lifecycle, replacement, Keycloak sync and boot files (`02-EVIDENCE.md`, "Orchestrator runs on 2026-10-25").
- **Development reset:** the one-time reset was completed on 2026-10-25 (`02-DEV-RESET.md`). On the fresh database, an identity change writes only a job.
- **Reviews:** the operator confirmed the recorded behaviour reviews on 2026-10-25 (approval manifest).

**Accepted limits and changes:**

- One job per poll per instance; throughput batching is a follow-up.
- Private job fields remain visible and editable in the admin Content Manager. Read-only operator access is an operator decision (`docs/migration/lms/JOB-RUNNER.md`).
- Keycloak authentication failures now dead-letter after 10 attempts (approved behaviour change, 02-13).
- The operator accepted the green full gates at 02-15 and 02-17 in place of separate per-plan runs for 02-03..06, 02-08/09 and 02-13/14.

**Still to come:** the LMS `writing-feedback` handler registers on this runner in Phase 7. Until then, the production registry holds only the Keycloak sync handler.

