# Platform job runner

The shared Strapi runner dispatches validated registered handlers from the internal `idambox-job` collection. There is no public jobs API. The production registry remains empty until identity registration is moved by the subsequent migration plan.

## Configuration

All values are decimal safe integers. Blank, signed, fractional, out-of-range or incoherent settings fail with `JOB_CONFIG_INVALID` without echoing the input.

| Key | Default | Inclusive bounds |
| --- | ---: | ---: |
| `IDAMBOX_JOB_POLL_MS` | 5000 | 100–60000 |
| `IDAMBOX_JOB_LEASE_MS` | 60000 | 1000–600000 |
| `IDAMBOX_JOB_ATTEMPT_MS` | 30000 | 100–300000 |
| `IDAMBOX_JOB_MAX_ATTEMPTS` | 10 | 1–100 |

The lease must be at least `attemptMs + max(1000, ceil(attemptMs / 4))`. The effective remote deadline is the smaller of the handler and runner attempt limits. The configured attempt maximum is persisted when the runner enqueues work; changing configuration does not rewrite existing history. Retry uses exponential full jitter capped at `min(3600000, 1000 * 2^min(attempts - 1, 12))` milliseconds.

## Dispatch and handler obligations

Delivery is at least once. A remote effect may succeed before completion is recorded, so handlers must make every effect idempotent, validate their versioned payload and check the abort signal and deadline before each remote step. Payloads must serialize to no more than 65536 UTF-8 bytes. An abort signal requests cooperation; it cannot forcibly settle an arbitrary handler promise.

Application eligibility is checked during claim and before dispatch. Disabled applications consume no execution attempts. If eligibility is lost after reservation, the runner refunds the attempt only while its generation and live ownership fence still hold, clears the lease and defers the job by one poll interval. This lets eligible jobs behind it proceed. Re-enabling permits stored work to resume. Shared identity work belongs to IAM and retains its provisioning configuration gate independently of LMS and CSRM flags.

## Lanes and wake-up

A handler can name a `lane`. `startJobLane(strapi, lane, concurrency)` starts that many workers for it, and the shared worker leaves its types alone. A lane's worker takes the next job at once after each one, and `wakeJobLane(strapi, lane)` makes it look for work that was just committed. The shared worker still waits for its poll. CSRM's AI jobs are the one lane today ([ADR 0014](../../adr/0014-csrm-ai-jobs-on-the-platform-runner.md)).

A handler whose failure must wait for a person settles the job itself: `cancel` with an error code and, if it needs one, a payload. The runner's own settlement then finds that its authority is gone and changes nothing. The context's `shutdown` signal tells a stopping process apart from a deadline.

## State and diagnostics

| Field or status | Meaning |
| --- | --- |
| `pending` | Waiting for `nextAttemptAt`; equality is due. |
| `processing` | An attempt is reserved under a private owner and expiring lease. |
| `completed` | Handler completion was accepted under live ownership. |
| `cancelled` | Cancellation was accepted, or the handler gave up with `lastErrorCode`; execution history is retained. |
| `dead-letter` | Attempts are exhausted; no automatic retry or requeue occurs. |
| `attempts` / `maxAttempts` | Durable execution reservations used / permitted. Eligibility compensation refunds a reservation. |
| `generation` | Increases with a claim or superseding intent; invalidates earlier ownership. Never reset it. |
| `lastErrorCode` | Closed sanitized diagnostic, never a provider response or arbitrary exception. |

An authorized operator uses the existing authenticated Strapi administration Content Manager for `idambox-job` to inspect status, application, registered type, opaque dedupe identity, attempts, generation, retry/completion timestamps and `lastErrorCode`. Existing administration permissions govern access. Payload, lease owner and lease expiry are `private`, which removes them from content-API responses only. The Content Manager still shows them, and lets any administrator with update permission on `idambox-job` change them. Grant operators read-only access to this collection; an edit through the Content Manager bypasses the ownership fence. No schema or admin UI configuration change is required. Do not place recipient information, tokens or other sensitive content in dedupe keys.

Persisted diagnostics include `JOB_HANDLER_FAILED`, `JOB_HANDLER_UNKNOWN`, `JOB_PAYLOAD_SCHEMA_INVALID` and `JOB_ATTEMPT_TIMEOUT`. Lifecycle warnings contain only `JOB_RUNNER_FAILED` or `JOB_SHUTDOWN_TIMEOUT`; they omit exception messages, payloads, recipients, tokens and provider bodies. A lifecycle warning alone does not establish a terminal state: inspect the durable status.

Repair and requeue are never automatic. Investigate the sanitized status first. Any authorized repair must use an explicitly reviewed internal workflow, preserve the immutable application/type/dedupe tuple and attempt history, and advance generation under the appropriate domain coordination so old owners cannot write. Do not directly reset attempts, delete a row to reuse its identity, or edit lease fields through administration. This phase adds no repair endpoint or requeue control.

## Shutdown, restart and boot integration

`startJobWorker(strapi, environment, dependencies)` and `stopJobWorker(strapi)` are explicit lifecycle APIs. Start returns false if that instance already has a worker, including a stopped but stalled worker. Each instance has one non-overlapping loop. The first poll and every subsequent poll wait `pollMs`; even a non-idle result waits after settlement. Scheduling and drain timers are unref'd so they do not keep the process alive.

Stop cancels scheduling, aborts the in-flight attempt and drains for at most one configured lease interval. It does not clear durable leases, refund a dispatched attempt, or touch another instance's work. A timed-out handler stays locally registered until its promise settles, preventing duplicate local workers. Its database lease can expire independently and be recovered by another instance. Late completion must pass the durable generation/owner/expiry fence, so it cannot overwrite a recovered claim. Lease equality is expired. An expired final attempt becomes durable dead-letter rather than executing again.

Plan 02-14 owns boot wiring: start only after configuration, schema synchronization and database invariants, and stop before database teardown. **Administration boot must never call start.** These APIs are not wired into boot by this task. Restart validates invariants and resumes due pending jobs or expired leases; a live foreign lease remains untouched until expiry. A new Strapi instance may run while an old stopped instance drains, relying on database fencing for authority.
