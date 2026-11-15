# Durable platform jobs

Affected workstreams: **csrm, lms, iam**. Status: **PROPOSED; pending whole-batch approval**.

The shared Strapi collection `api::idambox-job.idambox-job` (`idambox_jobs`, draftAndPublish false) is internal; no public content routes, job endpoint or LMS endpoint is added. Existing authenticated administration exposes operational status only; payload/lease remain private. No automatic requeue or destructive cleanup. ADR 0008 remains Proposed until runtime evidence and the standing gate support acceptance.

## Proposed schema and authoritative JDL delta

Only the following fields and unidirectional relation are proposed. Unmarked fields are internally readable and admin-visible subject to existing admin authorization; none acquire a public API. All writes go through validated internal contracts. Application/type/dedupe tuple is immutable.

| Field | Strapi representation and constraints | Privacy |
|---|---|---|
| application | string required maxLength 32; canonical registered immutable owner | ordinary |
| type | string required maxLength 120; registered handler name | ordinary |
| dedupeKey | string required maxLength 255 | ordinary; opaque non-sensitive key only |
| scopedDedupeKey | string required unique maxLength 64; lowercase SHA-256 | ordinary |
| payload | json; UTF-8 JSON serialized size <= 65536 bytes, required by internal validator | private |
| payloadVersion | integer required default 1 min 1 | ordinary |
| status | enumeration pending, processing, completed, cancelled, dead-letter; required default pending | ordinary |
| attempts | integer required default 0 min 0 | ordinary |
| maxAttempts | integer required default 10 min 1 max 100 | ordinary |
| generation | integer required default 1 min 1; reject overflow before increment | ordinary |
| nextAttemptAt | datetime required, finite UTC instant | ordinary |
| leaseOwner | string maxLength 36; generated UUID when processing | private |
| leaseExpiresAt | datetime | private |
| completedAt | datetime | ordinary |
| lastErrorCode | string maxLength 120; closed sanitized code, never remote body | ordinary |
| userDocumentId | optional string maxLength 24 | ordinary |
| idamboxUser | optional manyToOne api::idambox-user.idambox-user | ordinary |

Exact proposed JDL block (JDL cannot encode field privacy, JSON size, defaults, immutable ownership, hyphenated enum storage or composite consistency; the table and internal/physical invariants supply those constraints):

```jdl
enum IdamboxJobStatus { PENDING, PROCESSING, COMPLETED, CANCELLED, DEAD_LETTER }
entity IdamboxJob {
  application String required maxlength(32)
  type String required maxlength(120)
  dedupeKey String required maxlength(255)
  scopedDedupeKey String required unique maxlength(64)
  payload AnyBlob
  payloadVersion Integer required min(1)
  status IdamboxJobStatus required
  attempts Integer required min(0)
  maxAttempts Integer required min(1) max(100)
  generation Integer required min(1)
  nextAttemptAt Instant required
  leaseOwner String maxlength(36)
  leaseExpiresAt Instant
  completedAt Instant
  lastErrorCode String maxlength(120)
  userDocumentId String maxlength(24)
}
relationship ManyToOne { IdamboxJob{idamboxUser} to IdamBoxUser }
```

JDL enum mapping is explicitly PENDING→pending, PROCESSING→processing, COMPLETED→completed, CANCELLED→cancelled, DEAD_LETTER→dead-letter. AnyBlob represents serialized JSON in this JDL, not permission for arbitrary binary payloads. No inverse relation is needed: **IdamBoxUser schema stays unchanged**. No other domain entity is proposed.

## Dedupe, persistence and invariants

Canonical tuple bytes concatenate, for each of application/type/dedupeKey in order, the decimal UTF-8 byte length, colon, then the raw UTF-8 bytes. No normalization, delimiter ambiguity or locale folding is permitted. Example tuple (`iam`, `keycloak-sync`, `u1`) encodes `3:iam13:keycloak-sync2:u1`. Persist raw tuple and SHA-256; identical digest with different tuple is a collision refusal, never reuse. One row per tuple across terminal states; new intent updates that singleton under owner-domain coordination and increments generation.


Resolve physical table/column/link names from Strapi metadata. Enforce unique scopedDedupeKey on SQLite/PostgreSQL; due indexes (application,status,nextAttemptAt,id), recovery (status,leaseExpiresAt) and userDocumentId lookup. At most one user link per job; many jobs may reference a user. After schema sync before seeds/worker, validate raw/hash tuple identity, registered owner, finite dates, safe integer/database range (generation <=2147483647), 0<=attempts<=maxAttempts<=100 and relation/key agreement. Index races require introspection of equivalent indexes; corruption fails closed. Identity-specific invariants move to the job store; no legacy one-to-one constraint or inverse user relation remains.

Processing requires both owner and expiry, no completedAt. Pending clears both lease fields and completedAt, with attempts < maxAttempts. Completed/cancelled/dead-letter clear leases and set completedAt; dead-letter requires attempts >= maxAttempts. Completed/cancelled history preserves attempts without increment. Retry clears lease and terminal timestamp, sets bounded future nextAttemptAt; exhaustion writes dead-letter. Owner transitions require id+generation+processing+owner+expiry strictly greater than fresh database time; equality is expired. nextAttemptAt equality is due. Superseding generation invalidates every old owner. Renew after lock waits, and never publish successful completion after lost authority. Cancellation by a handler uses the same fence; identity reactivation uses user-first coordinated generation replacement to cancel even an old live claim safely.

Claims use atomic conditional updates across instances; candidate reads grant no ownership. PostgreSQL uses clock_timestamp(), not transaction-frozen time. Commit claim before acquiring identity user lock. Handlers validate versioned bounded payloads before external work, are at-least-once/idempotent, and never log payloads. Stable due ordering is nextAttemptAt then id. Unknown handler/version refuses dispatch without leaking content. Recheck owning application eligibility inside claim and before dispatch; disabled jobs stay durable and consume no attempts. Compensate a reserved attempt only through current owned generation, never over a newer claim. Shared Keycloak work belongs to iam and retains its provisioning gate independently of csrm/lms flags. No future marking handler.

## Runner configuration, lifecycle and recovery

Proposed keys: IDAMBOX_JOB_POLL_MS=5000 (100..60000), IDAMBOX_JOB_LEASE_MS=60000 (1000..600000), IDAMBOX_JOB_ATTEMPT_MS=30000 (100..300000), IDAMBOX_JOB_MAX_ATTEMPTS=10 (1..100). Decimal safe integers only. Require lease >= attempt + max(1000, ceil(attempt/4)); refuse incoherent config. Renew before remaining headroom is exhausted. Retain Keycloak-specific remote-attempt/config settings; effective remote deadline is the smaller handler/runner limit. Exponential full-jitter retry cap is min(3600000, 1000*2^min(attempts-1,12)) ms; randomness injected for tests. Exhaustion is persistent.

One non-overlapping polling loop per Strapi instance; no worker in administration mode. Shutdown aborts providers, stops polls and drains for at most one lease interval; stalled promises retain worker registration until settled, and durable leases recover after expiry. No unhandled rejection kills boot or stale late settlement overwrites state. Operator inspects sanitized status/error via existing admin facilities; repair requires explicit internal workflow and preserved generation/history.

## Compatibility, replacement, restart and tests

Operator vanbui directed outright replacement on 2026-10-23; approval remains pending. Add schema/JDL/generated types only after approval. Shared identity replacement is specified in the companion record and completes before dispatch. Delete the undeployed old collection in 02-13; restart thereafter reruns invariants and resumes jobs. The companion record specifies a one-time development-only reset and incompatible-old-binary handling, with no deployed transfer or rollback reconciliation. csrm authorization, grants, routes and attachment behavior remain unchanged; lms gains no endpoints here.

Required unit coverage: tuple encoding/collision, payload bytes/version, bounds/overflow, registry flags, exact due/lease equality, all stale transitions, retry/exhaustion, bounded shutdown and absence of any reserved transition type. Orchestrator-run SQLite/PostgreSQL proofs: two-instance claims/dedupe, physical indexes/corruption, disabled attempts, relation consistency, restart, lost authority and stalled shutdown. Static checks do not establish database atomicity.

## Exact affected paths by implementation plan

Proposed scope only; no implementation changes occur here. Paths are bound by the pending manifest, with overlapping paths covered in every owning plan.

### 02-10

- `apps/backend/src/api/idambox-job/content-types/idambox-job/schema.json`
- `docs/references/idambox-datamodel.jdl`
- `apps/backend/types/generated/contentTypes.d.ts`
- `apps/backend/tests/platform-job-schema.integration.test.ts`
- `apps/backend/tests/helpers/platform-job-runtime.ts`
- `apps/backend/src/platform/jobs/database-invariants.ts`
- `apps/backend/src/platform/jobs/contracts.ts`
- `apps/backend/src/index.ts`
- `apps/backend/tests/platform-job-invariants.unit.test.ts`
- `apps/backend/tests/platform-job-invariants.integration.test.ts`

### 02-11

- `apps/backend/src/platform/jobs/store.ts`
- `apps/backend/src/platform/jobs/payload.ts`
- `apps/backend/tests/platform-job-store.unit.test.ts`
- `apps/backend/tests/platform-job-store.integration.test.ts`
- `apps/backend/src/platform/jobs/transitions.ts`
- `apps/backend/tests/platform-job-transitions.unit.test.ts`
- `apps/backend/tests/platform-job-transitions.integration.test.ts`

### 02-12

- `apps/backend/src/platform/jobs/registry.ts`
- `apps/backend/src/platform/jobs/config.ts`
- `apps/backend/src/platform/jobs/runner.ts`
- `apps/backend/tests/platform-job-runner.unit.test.ts`
- `apps/backend/tests/platform-job-runner.integration.test.ts`
- `apps/backend/src/platform/jobs/lifecycle.ts`
- `apps/backend/tests/platform-job-lifecycle.unit.test.ts`
- `apps/backend/tests/platform-job-lifecycle.integration.test.ts`
- `apps/backend/src/api/idambox-job/content-types/idambox-job/schema.json`
- `docs/migration/lms/JOB-RUNNER.md`

### 02-18

- `scripts/lms/verify-phase2-evidence.mjs`
- `scripts/lms/verify-phase2-evidence.test.mjs`
- `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-EVIDENCE.md`
- `docs/adr/0008-platform-job-runner-instead-of-pg-boss.md`
- `docs/adr/0009-swappable-design-tokens.md`
