# LMS writing feedback on the shared job runner

Status: approved for Phase 7; dependent plans may implement exactly this record
Operator approval: approved — vanbui — 2026-11-13
Approval note: approved in session by the operator.
Affected workstreams: csrm, lms, iam
Approval batch: 07-07; review with the queue, request, provider and completion records in this directory.

## Problem and existing-contract proof

G7-04: `platform/jobs/registry.ts` exports an empty `productionJobRegistry`. Actual startup in `apps/backend/src/index.ts` constructs `createIamJobRegistry(strapi)` and starts `startJobWorker` only if its iam/keycloak-sync handler is eligible. Merely adding a writing type to the default registry cannot enable LMS dispatch. The existing runner already supplies app/type dedupe, versioned bounded JSON, atomic generation claims, expiring owner leases, retry/backoff, dead-letter, eligibility and bounded shutdown; retain those mechanics.

## Exact paths and proposed registration contract

Existing signatures to preserve:

- `defineJobHandler<T>(definition: JobHandler<T>): RegisteredJobHandler`, `createJobRegistry(handlers: readonly RegisteredJobHandler[] = [])`; registry resolve takes application/type, with globally unique type keys. There is no handler-enumeration API.
- `createIamJobRegistry(strapi, environment = process.env, dependencies: KeycloakHandlerDependencies = {})` in `iam/keycloak-sync/job-handler.ts`.
- `createJobRunner(host, config, registry = productionJobRegistry, seams = {})`; its enqueue takes `Omit<EnqueueJob,"maxAttempts">` and optional Knex transaction.
- `startJobWorker(strapi, environment = process.env, dependencies: JobWorkerDependencies = {}): boolean`, `stopJobWorker(strapi): Promise<void>` in `platform/jobs/lifecycle.ts`.
- Handler context is readonly `{job: Readonly<StoredJob>,signal: AbortSignal,deadline:number}`. `JobHandler<T>.handle(payload,context)` returns Promise<void>.

Add `createIamJobHandler(strapi, environment = process.env, dependencies: KeycloakHandlerDependencies = {}): RegisteredJobHandler` in the existing IAM module by extracting its current handler construction. Preserve `createIamJobRegistry` as `createJobRegistry([createIamJobHandler(...)])`; preserve every Keycloak payload, config, account fence, user-before-job lock, cancellation and settlement behavior.

Add a frozen LMS handler through defineJobHandler in proposed `apps/backend/src/lms/writing/feedback-handler.ts`: application `lms`, unique type `writing-feedback`, payloadVersion 1, attemptMs 30000, strict writing payload parser, side-effect-free eligibility and full bounded handler. Compose the two handler objects with createJobRegistry in index.ts; use that same registry for request enqueue/readiness and lifecycle dispatch. Do not create a second registry with different availability. No generic registry enumeration API, runner return-type redesign, scheduler, job content type or source queue.

Keep both types registered in off mode. An unavailable LMS handler must remain registered with eligible false, rather than becoming an unknown type or a runnable placeholder. A malformed writing configuration makes writing ineligible/POST 503, without disabling a valid IAM worker. An incomplete core platform runner configuration retains its existing refusal behavior. Before activation require the request/link guard, metadata-based coordination, provider validation and fully atomic completion to exist and be installed; a handler that can generate but cannot settle is ineligible. No startup path may consume such writing work.

## Eligibility truth table and lifecycle

Let I = IAM application's enabled flag AND existing keycloakJobEligible(environment), and W = LMS enabled AND valid frozen writing config AND compatible runner budgets AND installed request/completion coordination/guards AND complete registered writing handler. Evaluate failures closed. Deterministic is the writing default; it still needs valid context at request/dispatch. Eligibility does not call a provider, mutate templates or enqueue.

| Administration boot | I | W | Shared job lifecycle |
| --- | --- | --- | --- |
| yes | any | any | No worker; retain invariant checks and early return |
| no | false | false | No worker |
| no | true | false | One worker, IAM dispatch only |
| no | false | true | One worker, writing dispatch independent of provisioning |
| no | true | true | One worker, composed dispatch |

LMS disabled/invalid config/incomplete completion implies W false and must not stop I. IAM disabled/provisioning off implies I false and must not stop W. Preserve seeds/invariants order, all content-type registrations and existing destroy → stopJobWorker. The runner already checks application flags and handler eligibility before dispatch and refunds/defer-reschedules an ineligible claim without charging an attempt. Keep that behavior and its anti-starvation delay. No overlapping poll per instance; multiple instances rely on durable claim/lease fencing.

Retain existing shared `IDAMBOX_JOB_*` defaults/ranges: pollMs 5000 (100..60000), leaseMs 60000 (1000..600000), attemptMs 30000 (100..300000), maxAttempts 10 (1..100). Preserve leaseMs >= attemptMs + max(1000,ceil(attemptMs/4)). Effective writing attempt is min(runner.attemptMs,30000); configured request timeout plus 5000 completion allowance must fit, and lock waits consume this deadline. No writing-specific override of shared defaults. Shutdown aborts new remote steps and drains at most a lease interval, retaining recoverable leases; late transport settlement cannot bypass completion fences.

## Shared payload, request and completion rules

Strict payload version 1: `{submissionDocumentId,actorDocumentId,intent,inputDigest,configDigest,adaptationVersion,schemaVersion,retriedFromJobId?}`. IDs/predecessor are 24 lowercase alphanumeric; intent is 32 random bytes encoded as 64 lowercase hex; digests are SHA-256 hex; both version identities are literal 1. Envelope payloadVersion is 1; enforce the existing 65536-byte JSON limit. Dedupe key `writing-feedback:<submissionDocumentId>:<intent>`, application lms/type writing-feedback; original actor is userDocumentId. No essays, prompt contents, secrets, names, outputs or general updatedAt. Parser rejects unsupported versions/unknown fields with existing safe JOB_* codes.

The request contract is exactly strict `{data:{}}` or terminal retry `{data:{retryOfJobId:<24 lowercase alphanumeric>}}`. New committed opaque intent returns 202; reconciliation 200; both only `{data:{documentId,status,createdAt,completedAt}}`, statuses pending/processing/completed/cancelled/dead-letter. Empty replay reconciles valid current active/completed intent; terminal requires explicit retry. Private retriedFromJobId identifies the already-created successor on repeated retry; mismatched/stale retry is 409. Reset clears link; fresh explicit empty request creates a new intent. No public payload/generation/lease/error. All three validated aiDraft fields and `complete(authority,trx)` commit together. These rules are owned in detail by the request/completion records, including the latest completedAt null schema correction.

Dispatch resolves one immutable input/config snapshot under fresh actor/grant/class/parent coordination, checks exact linked intent and live authority, then releases all transactions. Start feedback/correction/rubric before awaiting any one; abort siblings and consume their rejections on any failure. Do not hold locks during generation. Invalid output, transport failure and timeout discard the whole bundle; existing bounded retry/backoff/dead-letter remain the only automatic retry loop. Changed identity/scope/reset/release/supersession is not a new intent: discard, and cancel only the exact still-owned job under coordinated submission-before-job locks. Lease loss is a no-write outcome.

The handler settles advisory output and job together via the completion service. A subsequent generic runner complete may return lost-authority because the handler already completed; this is existing IAM behavior, must not mutate/retry the committed result, and does not justify weakening a fence. The handler returns no new shared result type. After terminal failure the user must explicitly retry; replaying HTTP must never reset attempts.

## Exact paths

Future changed files:

- `apps/backend/src/iam/keycloak-sync/job-handler.ts` (add handler factory, preserve registry wrapper).
- `apps/backend/src/index.ts` (compose exact handlers, share readiness/registry, one eligible lifecycle; preserve other boot/destroy behavior).
- Proposed `apps/backend/src/lms/writing/feedback-handler.ts`, `feedback-payload.ts`, `feedback-generation.ts` (07-13); request-intent and completion modules are owned by their corresponding records.
- Proposed `apps/backend/tests/lms-writing-feedback-boot.unit.test.ts`, `lms-writing-feedback-boot.integration.test.ts`, `lms-writing-feedback-handler.unit.test.ts`, `lms-writing-feedback-handler.integration.test.ts`, `lms-writing-feedback-generation.unit.test.ts`.
- `apps/backend/tests/iam-keycloak-sync-worker.unit.test.ts` (additive factory/composition coverage, keep all prior assertions).

Read-only reached implementation: `apps/backend/src/platform/jobs/contracts.ts`, `config.ts`, `payload.ts`, `database-invariants.ts`, `store.ts`, `transitions.ts`, `registry.ts`, `runner.ts`, `lifecycle.ts`; `apps/backend/src/iam/identity/user-lock.ts`; `apps/backend/src/platform/application-config.ts`; `apps/backend/src/bootstrap/boot-mode.ts`. None needs a generic redesign. The provider record owns backend package.json/root lock for zod; no runner-specific dependency. Public request/schema/client regeneration belongs to its record; no new runner HTTP route, grant or public status schema.

## Compatibility

IAM retains its existing registry callers and configuration independent of LMS. CSRM assessment/questionnaire providers and lifecycle are not routed onto this job handler. Preserve application flags, source-service restrictions, identity writes and deactivation shutdown leases. Both applications' generated clients change only for the additive public contract amendments, not internal runner state. No dependency install or identity migration is implied by handler extraction.

## Tests

Preparation checks document structure/scope only. After approval use the backend's existing four build/refusal/compilation prerequisites, then selected compiled node:test files serially with --test-timeout=600000. Add boot truth-table tests for both handlers, IAM-only, writing-only, neither, LMS disabled, IAM off, invalid writing config, missing completion readiness, administration mode, duplicate boot, shutdown and restart. Confirm same registry instance for request readiness and dispatch. Add barrier-based three-start/all-or-nothing, duplicate dispatch, retry/dead-letter, cancellation and late-settlement tests.

Retain reached existing `platform-job-runner.unit.test.ts`, `platform-job-runner.integration.test.ts`, `platform-job-store.integration.test.ts`, `platform-job-transitions.integration.test.ts`, `platform-job-replacement.integration.test.ts`, `platform-job-lifecycle.unit.test.ts`, `platform-job-lifecycle.integration.test.ts`, `iam-keycloak-sync-worker.unit.test.ts`, `iam-keycloak-sync.integration.test.ts` and `platform-keycloak-bootstrap.integration.test.ts`. Both SQLite and PostgreSQL must exercise real races using the disposable helper; a skipped engine is missing evidence. Keep account reactivation, stale-generation and shutdown assertions unchanged.

P7-22 additionally requires unchanged reached CSRM AI provider/failure/boot tests, CSRM typecheck/reached transport units and `pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts` with unchanged budgets for shared runner/provider work. Route/spec activation also requires served-operation/matrix tests and both applications' api:check after regeneration. No product/engine/performance/live-provider checks run or pass by virtue of this document.

## Rollback

Close writing admission to 503 first, make writing ineligible, then abort/drain the existing worker and fence pending/processing writing jobs through submission-before-job coordination. Restart one IAM-capable composed lifecycle, or the preserved IAM-only registry, so rollback cannot abandon identity work. Keep a registered ineligible writing handler while its persisted work could otherwise become unknown; retain completion guards until all outstanding authorities are invalidated. Never cancel IAM jobs, clear their leases, reset shared backoff or drop job tables. Revert additive boot/factory changes only when safe; preserve all stored data, default reads, manual marking and current unrelated workers. Rerun IAM/shared-runner compatibility gates and the measured CSRM performance check.

## Execution condition

Attributable operator approval of every used record precedes dependent implementation. 07-07 Task 3 is a non-autoapprovable stop, including unattended mode. Preparing this proposal grants no startup activation, dependency installation, network call, state update or commit.
