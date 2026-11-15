# Keycloak durable work: outright job-store replacement

Affected workstreams: **csrm, lms, iam**. Status: **PROPOSED; pending whole-batch approval**.

Operator **vanbui**, **2026-10-23**, replaces the previous pending transfer proposal. This direction is not whole-batch approval. Nothing has been deployed. ADR 0008 generalises the outbox into idambox-job; Phase 2 deletes keycloak-sync-outbox outright.

## Store and content-type disposition

Delete `apps/backend/src/api/keycloak-sync-outbox/content-types/keycloak-sync-outbox/schema.json` and any routes/controllers/services under its content-type directory. The inspected directory currently contains only that schema; newly discovered files require enumerated amended coverage before deletion. Remove its generated UID, bootstrap registration/guards and all executable old-table/UID references. Plan 02-13 replaces worker/bootstrap/handler together with the schema deletion, yielding a functional job-only runtime for its standing gate; 02-14 completes activation and lifecycle/race proofs. All durable Keycloak work uses `api::idambox-job.idambox-job`; internal module export signatures may remain as job-store adapters, never as old persistence or dispatch.

No legacy transfer protocol, platform-transition marker job, migration lock, migrationSourceKey field or rollback reconciliation is proposed. No migration-only index, handler reservation or provenance constraint. There is one enqueue/cancel store and one dispatch authority. `IdamBoxUser` schema has been inspected: no inverse outbox relation exists, so it remains byte-identical and is the sole schema NO_CHANGE guard.

## Identity contract and locking

Owner iam, type keycloak-sync, payloadVersion 1; payload `{operation:"disableAndEndSessions",externalSubject:string|null,userDocumentId:string,generation:integer}`. Identity jobs require the job userDocumentId, unidirectional idamboxUser relation and payload key to agree with the current user. A stable user-specific dedupe key supplies one current executable intent. User-first transactions coordinate enqueue/replay/cancel and replacement generations; inactive replay retains attempts/backoff. Current inactivity, externalSubject and grantsGeneration must match immediately before remote work. Reactivation/new subject/generation cancels old intent under the same user lock; stale owners cannot complete or disable a reactivated identity. A subjectless inactive intent completes without constructing a remote client.

Preserve PostgreSQL user-row-first locking before job operations, transaction-local lock/statement deadlines, fresh database time after waits and claim commit before user lock. SQLite acquires its RESERVED write transaction through a metadata-resolved **empty idambox-job table UPDATE**, including when that table is empty, before deciding reads. Never mutate a user to lock it. Preserve whole outer-transaction busy/locked retries; a nested failed transaction never retries one statement. Job invariants replace outbox uniqueness/one-to-one metadata while preserving user identity/source ownership and relation integrity. Write/delete guards cover job references and preserve source-service protections. ADR 0004's exactly-one-active-externalSubject match remains mandatory.

ADR 0002 creates, other mirrored updates and reactivation remain blocking atomic writes when provisioning is enabled. The existing-user effective-inactive exception commits user change and disable/endSessions intent in one transaction without remote calls; enqueue failure rolls it all back, and local authorization refuses inactive users immediately. Plan 02-13 amends ADR 0002's current outbox references to job-backed work without widening that exception. Remote attempts remain bounded/idempotent with owner/generation/expiry fences, retries/backoff and persistent dead-letter on exhaustion under ADR 0008. Failures use sanitized closed codes, never subject/payload/provider bodies. Tracked provisioning and verification defaults stay false. iam's provisioning gate governs revocation regardless of LMS/CSRM enablement.

## Bootstrap, restart and development-only reset

After approval, install job schema/invariants, replace all consumers and delete the old content type before the generic worker can start. Normal bootstrap validates job/identity invariants, seeds, then registers/starts one generic runner. Administration mode validates but starts no worker. Old dispatcher loop is removed; no dual dispatch. Shutdown aborts providers, drains within bounds and retains durable leases; restart recovers only expired leases, preserves attempts and rejects stale late settlement.

Record a **one-time wipe of local development databases**, dev state only, during implementation: stop local workers, identify disposable development targets, wipe/reseed them with the replacement schema and record completion. This amendment performs no wipe. No production database/data migration exists; no fleet transfer or reconciliation tooling is built. Future job-store restarts preserve data and do not repeat the reset. Old binary is incompatible with this schema; a development rollback recreates disposable dev state with matching code, never runs an old worker against jobs. Failure keeps dispatch stopped until forward correction.

## Existing tests and required evidence

All **17 existing backend identity test/helper files** listed under 02-13 below move onto the job store. Preserve every scenario and assertion, adapting store/field seams rather than deleting tests or weakening predicates. Include worker unit tests even where their prior seams used abstract outbox names. Summary must map old scenarios/assertions to the new seams and show an inventory search with no executable legacy UID/table references. Keep identity/source write disciplines, schema and served-operation expectations meaningful.

SQLite/PostgreSQL proofs cover empty-store lock reservation, pending/live and expired processing leases, completed/cancelled/dead-letter/corrupt states, competing claims, user-first lock races, generation/subject changes, reactivation, enqueue rollback, bounded retries, subjectless no-client, shutdown/drain and durable recovery. Prove old content type absent, no public job routes and no dual dispatch. All providers injected; unchanged CSRM authorization matrix and full standing gate remain required. Development-reset evidence is distinct from runtime recovery evidence; none is claimed here.

## Exact affected paths by implementation plan

Proposed scope only; no implementation changes occur here. Paths are bound by the pending manifest, with overlapping paths covered in every owning plan.

### 02-13

- `apps/backend/src/api/keycloak-sync-outbox/content-types/keycloak-sync-outbox/schema.json`
- `apps/backend/src/iam/keycloak-sync/outbox.ts`
- `apps/backend/src/iam/identity/database-invariants.ts`
- `apps/backend/src/iam/identity/user-lock.ts`
- `apps/backend/src/iam/identity/register-identity-writes.ts`
- `apps/backend/src/keycloak/register-idambox-user-provisioning.ts`
- `apps/backend/src/bootstrap/boot-mode.ts`
- `apps/backend/types/generated/contentTypes.d.ts`
- `docs/adr/0002-keycloak-provisioning-blocks-the-user-write.md`
- `apps/backend/tests/platform-job-replacement.integration.test.ts`
- `docs/migration/lms/KEYCLOAK-JOB-TRANSITION.md`
- `apps/backend/tests/served-operations.integration.test.ts`
- `apps/backend/tests/iam-database-invariants.integration.test.ts`
- `apps/backend/tests/iam-scim-patch.integration.test.ts`
- `apps/backend/tests/iam-write-discipline.integration.test.ts`
- `apps/backend/tests/lms-application-slugs.integration.test.ts`
- `apps/backend/tests/iam-ownership.integration.test.ts`
- `apps/backend/tests/iam-keycloak-sync-worker.unit.test.ts`
- `apps/backend/tests/iam-keycloak-sync.integration.test.ts`
- `apps/backend/tests/lms-role-migration.integration.test.ts`
- `apps/backend/tests/iam-scim-lifecycle.integration.test.ts`
- `apps/backend/tests/iam-scim-routes.integration.test.ts`
- `apps/backend/tests/iam-write-discipline.unit.test.ts`
- `apps/backend/tests/iam-schema-contract.unit.test.ts`
- `apps/backend/tests/helpers/iam-live-scim-gate.ts`
- `apps/backend/tests/helpers/iam-live-keycloak-gate.ts`
- `apps/backend/tests/helpers/iam-postgres-gate.ts`
- `apps/backend/tests/helpers/iam-process-runner.ts`

- `apps/backend/src/iam/keycloak-sync/worker.ts`
- `apps/backend/src/iam/keycloak-sync/job-handler.ts`
- `apps/backend/src/index.ts`

### 02-14

- `apps/backend/src/iam/keycloak-sync/job-handler.ts`
- `apps/backend/src/iam/keycloak-sync/outbox.ts`
- `apps/backend/src/iam/keycloak-sync/worker.ts`
- `apps/backend/src/iam/identity/register-identity-writes.ts`
- `apps/backend/tests/iam-keycloak-sync.integration.test.ts`
- `apps/backend/src/index.ts`
- `apps/backend/src/iam/identity/database-invariants.ts`
- `apps/backend/src/iam/identity/user-lock.ts`
- `apps/backend/tests/iam-keycloak-sync-worker.unit.test.ts`
- `apps/backend/tests/platform-keycloak-bootstrap.integration.test.ts`

### 02-18

- `scripts/lms/verify-phase2-evidence.mjs`
- `scripts/lms/verify-phase2-evidence.test.mjs`
- `.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-EVIDENCE.md`
- `docs/adr/0008-platform-job-runner-instead-of-pg-boss.md`
- `docs/adr/0009-swappable-design-tokens.md`

## Amendment 1 — additional affected paths (operator vanbui approved 2026-10-23)

Admitted by `docs/contract-gaps/lms-platform-packages-amendment-1.md`. The approved behaviour above is unchanged; these files are the ones that behaviour already requires.

### 02-07

- `apps/backend/tests/helpers/strapi-http-harness.ts`
- `apps/backend/tests/served-operations.integration.test.ts`
- `docs/references/served-operations.json`
- `apps/backend/scripts/lms-benchmark/cli.mjs`
