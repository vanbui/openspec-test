# Keycloak job-store transition

The approved Phase 2 replacement uses `api::idambox-job.idambox-job`, application `iam`, type `keycloak-sync`, payload version 1 and dedupe key equal to the user's documentId. The payload retains operation `disableAndEndSessions`, externalSubject (including null), userDocumentId and the user's grantsGeneration snapshot. Claim generation is a separate ownership fence and advances on each claim. Identity reads in the adapted helpers include application, type and userDocumentId.

Authentication failures now retry with capped full jitter until maxAttempts, then persist as `dead-letter` under ADR 0008. They no longer retry indefinitely. Local authorization refuses an inactive user immediately, even before remote disable/logout succeeds. Operators must monitor identity dead-letter jobs in the existing administrative facilities and resolve exhausted revocation work through an authorized maintenance procedure; restarting alone does not retry terminal jobs. Keep payloads, subjects, credentials and provider response bodies out of operational evidence.

## Scenario and assertion preservation

This map covers the 17 identity test/helper files plus the two amendment 6 tests. The outbox baseline is the parent of Task 1 commit `e48bc3b5`; Task 2 starts at `3775cde7` after observation 28 and amendment 6 confirmation. Counts below are **static assertion call sites**, counted by `\bassert(?:\.\w+)?\s*\(`. They include assertions in shared helpers and parameterized loops once; they are not executed test totals. Counts are shown as outbox baseline → Task 2 starting tree → prepared tree. Task 1 already added the stronger persistent dead-letter assertions. No scenario or assertion is deleted in Task 2. Existing test titles containing “outbox” identify historical scenarios; their persistence seam now uses jobs.

| File (relative to apps/backend/tests/) | Old seam | New seam | Assertion sites before → starting → after |
| --- | --- | --- | --- |
| `served-operations.integration.test.ts` | Internal collection deny-list included the removed collection | Internal collection deny-list includes idambox-jobs; routes/grants and inventory predicates retained | 98 → 98 → 98 |
| `iam-database-invariants.integration.test.ts` | Outbox scalar/user-target uniqueness and old schema-less fixture | Scoped job dedupe, singleton job-to-user binding, mismatch refusal; legacy fixture removes the job schema | 20 → 20 → 20 |
| `iam-scim-patch.integration.test.ts` | Outbox snapshots and subject scalar | IAM/keycloak-sync job snapshots and parsed payload subject; atomic rollback and ordered patch predicates retained | 39 → 39 → 39 |
| `iam-write-discipline.integration.test.ts` | Outbox table coordination and enqueue proof | Empty idambox_jobs UPDATE and scoped job enqueue proof; every bypass refusal retained | 25 → 25 → 25 |
| `lms-application-slugs.integration.test.ts` | Snapshot removed UID across migration/restart | Snapshot job rows across migration/restart; blocked-state and registered-source assertions retained | 37 → 37 → 37 |
| `iam-ownership.integration.test.ts` | SQLite UPDATE on removed table before deciding user read | SQLite UPDATE on idambox_jobs before the same read; busy retries, ownership and negative relation cases retained | 72 → 72 → 72 |
| `iam-keycloak-sync-worker.unit.test.ts` | Identity poller injected claim and textual shutdown warning | Generic lifecycle injected runOne, JOB_SHUTDOWN_TIMEOUT, configured one-lease drain; same locks/rollback/restart scenarios plus off-mode, bounds and jitter | 12 → 12 → 25 |
| `iam-keycloak-sync.integration.test.ts` | Outbox UID, syncStatus, scalar operation/subject; indefinite auth retries | Scoped IAM jobs, status, validated payload; generic claim generation; capped retries then persistent dead-letter (Task 1); every race/rollback/remote pair preserved | 151 → 164 → 164 |
| `lms-role-migration.integration.test.ts` | Outbox rows from the previous release compared around role migration | The previous release still proves pending work through its own outbox UID. After the upgrade no legacy work is transferred (`LEGACY_WORK_TRANSFERRED`), and a probe job queued before the migration comes through it unchanged (`JOBS_CHANGED`); all role/link/refusal predicates retained | 56 → 56 → 58 |
| `iam-scim-lifecycle.integration.test.ts` | Outbox lookup and enqueue fault injection | Scoped IAM job lookup/status and same fault injection; visibility, claims, private projections, rollback and tombstones retained | 109 → 109 → 109 |
| `iam-scim-routes.integration.test.ts` | Outbox pending assertion through HTTP harness | Scoped IAM job pending assertion; all 21 routes, grants and authentication/ownership refusals retained | 90 → 90 → 90 |
| `iam-write-discipline.unit.test.ts` | Removed UID relation binding; old-table atomic UPDATE examples | Job UID relation binding still refused; idambox_jobs atomic UPDATE expressions permitted; all semantic guard cases retained | 13 → 13 → 13 |
| `iam-schema-contract.unit.test.ts` | Independent full outbox schema transcription and no-router check | Independent full approved 17-field job schema transcription and no-router check; source/user contracts retained | 9 → 9 → 9 |
| `helpers/iam-live-scim-gate.ts` | Outbox lookup/status and scalar payload fields | Scoped IAM job lookup/status and validated payload subject; same live SCIM lifecycle and private-record assertions | 54 → 54 → 54 |
| `helpers/iam-live-keycloak-gate.ts` | Outbox pending/retry/completed lookup and subject scalar | Scoped IAM jobs with validated payload; signed session, immediate local refusal, retry and remote recovery predicates retained | 61 → 61 → 61 |
| `helpers/iam-postgres-gate.ts` | Outbox inverse-target race, four identity indexes, syncStatus and legacy generation | Singleton job-link insert race, three current identity indexes, status; claim increments generation before replacement (3); every process/race/fence scenario retained | 70 → 70 → 70 |
| `helpers/iam-process-runner.ts` | Removed UID, compatibility status projection, old worker claim barrier | Scoped jobs and status; generic runner afterClaim barrier with IAM handler; singleton link insert/restore fixture; positive jitter sample preserves retry-not-due assertion | 0 → 0 → 0 |
| `platform-job-invariants.integration.test.ts` | Generic fixtures incorrectly used identity handler type | Only the three approved fixture literals become invariant-fixture; every predicate unchanged | 29 → 29 → 29 |
| `platform-job-schema.integration.test.ts` | Generic schema restart fixtures incorrectly used identity type | schema-fixture in type/digest/type assertion; identical meaningful operation/subject/user/generation payload and restart assertions | 32 → 32 → 32 |

The invariant fixture diff is exactly the three reviewed type substitutions. The approved 28-assertion preservation requirement is unchanged; the static inventory counts 29 call sites, including the metadata-column assertion in the data helper. Schema-fixture payload equality still compares the complete operation/subject/user/generation object before and after restart. The singleton relation race changes the obsolete inverse-user uniqueness seam to the approved per-job binding uniqueness, preserving one successful contender, one rejected contender, restoration and subsequent completion assertions.

The worker unit suite retains stalled dependency, bounded drain, duplicate-worker refusal, transaction-local timeouts, abort rollback, database-timeout rollback and restart after stopping the poll delay. It uses the generic lifecycle's runner seam and retains a referenced test timer while the production worker timer is unreferenced. Off-mode inertness, handler eligibility, configuration bounds and overflow-safe capped jitter are explicit additional cases.

### served-operations.integration.test.ts

- every served operation is mounted once, documented and catalogued or allow-listed with a reason
- every catalogued FunctionAPI is served or recorded as unserved with its reason
- the two catalogue copies are byte-identical
- IAM serves every root SCIM operation with source authentication and no existing-role grants
- IAM Function belongs only to the active IAM Application and repeated seed preserves capability bindings
- the eight administration import operations are served, documented and granted to the human Security Analyst only (D-06)
- request notes are served by their three operations alone, with no core route and no edit or delete of a note (D-02, D-21)
- no application router serves the IAM or generic reference-data bases (D-36, D-44)
- the upload plugin's content-API routes are unmounted while its admin routes stay mounted (D-08)
- users-permissions registration is disabled at every boot (D-37)
- GET /api/roles meets no application layer and answers 404 (D-38)
- the checked-in served-operations inventory matches the mounted Strapi
- root inventory rejects missing, duplicate, aliased and unprotected SCIM routes

### iam-database-invariants.integration.test.ts

- legacy schema migration preserves identity, roles and CSRM references
- reused database rejects concurrent source targets, source keys and outbox keys
- a second schema-sync boot restores inverse-target indexes and preserves legacy users
- a fresh database enforces the same physical constraints
- conflicting persisted targets fail closed without choosing a winner

### iam-scim-patch.integration.test.ts

- one locked reduction writes once, retains Roles and preserves existing DTO callers
- later failure and immutable-key changes leave timestamps, outbox and the whole user unchanged
- concurrent disjoint reductions decide from the fresh locked projection and both deltas survive
- reduction cannot inspect foreign, manual, protected or revoked-source records
- database uniqueness is translated only after actual outer rollback, with no partial mutation
- blocking remote failure rolls back the batch; inactive PATCH uses atomic durable outbox

### iam-write-discipline.integration.test.ts

- six source methods, explicit claim/mover/leaver, seed/reseed and administration use actual persistence
- runtime rejects ${name} outside and inside transaction/middleware/lifecycle
- source authority does not allow a direct persistence bypass
- nested legitimate lifecycle persistence is allowed without leaking to concurrent promises
- SELECT locks and outbox-only atomic coordination remain allowed
- blocking provisioner nests exact linkage and clears passwords; leaver queues without remote calls
- pinned entries callable drift fails closed

### lms-application-slugs.integration.test.ts

- the reverse mapping refuses outside an administration boot, before reading anything
- seeded legacy slugs migrate in place, then no-op, then reverse (core seed ${core ? "on" : "off"})
- every blocked state refuses without writing, and a failure rolls every rename back
- the fixture helper follows the seed slugs and supplies Role ownership only on the approved schema
- the boot migrates legacy slugs in place with a registered source service and pending outbox work, and refuses a blocked state

### iam-ownership.integration.test.ts

- locked source ownership through Document Service and content-manager, provisioning=${enabled}
- server-owned tuple and protection cannot be forged through data or params
- service bindings and inverse Role writes cannot overgrant or unprotect a service
- manual protection is a concrete human-only maintenance operation
- parallel ordinary writes and forged params cannot borrow a source context
- inactive and tombstoned identities retain immutable reservations and cannot be resurrected
- SQLite write coordination precedes every ownership deciding read
- one-time manual claims preserve roles, clear optional replacement fields and reserve the exact tuple
- reserved provisioning role rejects manual create/update and content-manager writes in every relation form
- reserved provisioning role rejects sourced-person updates and preserves valid service submissions

### iam-keycloak-sync-worker.unit.test.ts

- stalled claim dependency cannot prevent bounded teardown or start a second worker
- worker bounds use SET LOCAL and aborted coordination rolls back; ordinary writes receive no timeouts
- a database timeout escapes the worker lock transaction for normal rollback
- stopping during the poll delay removes a settled worker so it can restart
- off mode is inert and the registered identity handler remains ineligible
- generic worker config has safe bounds and overflow-safe capped full-jitter backoff

### iam-keycloak-sync.integration.test.ts

- off mode preserves legacy password processing, ownership and durable subjectless enqueue
- enabled inactive legacy writes clear retained credentials through Document Service without adopting a remote user
- existing inactive full replacements commit HR edits with zero remote calls and replay retains backoff
- queue failure after persistence rolls back user HR fields, tombstone and first enqueue
- blocking reactivation cancels old leases, failed enable rolls back and second deactivation rearms one generation
- inactive replay repairs missing work, retains completed work and rejects generation overflow atomically
- inactive creates still block and registered source services remain bearer-only
- worker config defaults, safe bounds, off-mode inertness and bounded full-jitter backoff
- simultaneous polls have one lease winner; expired restart and every stale transition are fenced
- partial disable/logout retries the complete pair with preserved backoff and real session termination
- subjectless completion never invokes a client; crash after remote success replays both operations
- authentication failures retry with capped backoff and closed error codes, then dead-letter on exhaustion
- reactivation before worker lock cancels stale delivery; a later deactivation increments generation
- reactivation after worker lock waits for disable/logout acknowledgement, then enables
- expired claim waiting for the user lock cannot execute or acknowledge
- poller start is per-instance; shutdown aborts in-flight calls, retains recoverable lease and removes timers
- existing inactive PUT commits even when the remote server is unreachable

### lms-role-migration.integration.test.ts

- production carries exactly the approved Role and IdamBox User attributes
- a previous-release database migrates to owned Roles, preserving every link, and the invariants hold
- a normal boot of this release upgrades a previous-release database in the release order, and a restart changes nothing
- every record 4 block is reported with documentIds and nothing is planned to write
- the boot-only before-ownership scope admits only an unowned, non-birthright service Role

### iam-scim-lifecycle.integration.test.ts

- fixed mapping, implicit Requestor and private read/write boundaries persist over HTTP
- source visibility precedes counts; manual claims require keyed PUT and preserve roles
- partial PUT keeps omitted fields including inactive, clears explicit nulls and rejects key mutation
- PATCH reduces ordered casing/pathless/name/Enterprise/email operations once and rolls back later failure
- bounded queries handle JSON escapes, casing, exact keys, normalized paging and strict projection
- username/email/tuple conflicts and concurrent creates return 409 after rollback without adoption
- authenticated discovery and empty Groups advertise the subset and reject every write without roles
- real fake-Keycloak HTTP proves blocking rollback, inactive outbox commits and no remote adoption
- DELETE retains original tombstone, tuple, roles, subject and real request/risk/owner relations without delete

### iam-scim-routes.integration.test.ts

- exactly 21 method/template layers mount once at the real root, with no content-api aliases
- all 21 operations require source authentication and freshly check their exact individual grant
- CSRM API tokens, human credentials and forged source headers alone cannot authenticate SCIM
- representative existing CSRM read and ownership refusals remain unchanged
- authenticated discovery reads, unknown descriptors and all eight unsupported Group writes use SCIM responses
- POST creates only birthright, GET/list use scoped public projections and strict raw queries
- PUT replaces asserted attributes and clears explicit nulls; PATCH reduces atomically and preserves path errors
- the pinned connector's partial mover PUT keeps every attribute it omits and never reactivates a leaver (P3-34)
- only explicit manual PUT claims; foreign and protected records stay hidden even with development identity
- DELETE retains roles, subject, source tuple and request references; tombstone deletion is idempotent
- blocking provisioning failures roll back create, mirrored update, reactivation and claim; inactive updates commit outbox

### iam-write-discipline.unit.test.ts

- semantic guard rejects ${name}
- imported UID and repository helper resolve across modules
- semantic guard permits ${name}
- object-literal factory isolates ${name} methods
- member aliases retain distinct bound factory targets
- recursive and depth-limited helpers receiving user targets fail closed
- production src writes IdamBox users only through the Document Service

### iam-schema-contract.unit.test.ts

- ${name} matches every approved attribute and collection option
- internal collections introduce no content API router

### helpers/iam-live-scim-gate.ts

Same live joiner, attribute/membership changes, pending local deactivation/refusal, unavailable retry, remote recovery, manual claim and protected/foreign record checks; HTTP role/request/risk/owner reference checks.

### helpers/iam-live-keycloak-gate.ts

live-setup; live-session; live-stop; live-inactive-refusal; live-outage-retry; live-start; live-recovery; arguments/configuration guards and isolated child process cleanup.

### helpers/iam-postgres-gate.ts

Physical indexes; tuple race; source-target race; singleton job-link race; one-claim/execution; dedupe-key race; partial pair/replay/backoff; process crash before acknowledgement; reactivation before lock/generation and after lock; expired owner; stop with held user lock; subjectless completion; enqueue/blocking rollback; all existing user-write locks, on fresh and reused schemas.

### helpers/iam-process-runner.ts

Isolated process identity/setup/indexes; source resolution; create/read/count/mutate; job read/due/expire/claim/fence; worker/start/stop and claim/user-lock/remote-pair/ack barriers; source/job binding races and restore; database lock observation; shutdown.

### platform-job-invariants.integration.test.ts

- job boot invariants fail closed and enforce physical indexes on ${dialect}

### platform-job-schema.integration.test.ts

- the job JDL is exactly the approved block and the schema has only the approved fields
- job schema persists defaults, private fields and many-to-one references across restart on ${dialect}
- the mounted content API has no job collection routes for anonymous or authenticated callers

## Inventory evidence

Run from the repository root:

```sh
git grep -nE 'keycloak-sync-outbox|keycloak_sync_outbox|KeycloakSyncOutbox|OUTBOX' -- apps/backend
```

After adaptation, the broad backend inventory contains only:

- `src/iam/identity/database-invariants.ts` and `register-identity-writes.ts`: internal `OUTBOX` aliases whose value is the job UID.
- `src/iam/keycloak-sync/outbox.ts`: retained compatibility error-code names `IAM_OUTBOX_*`; this adapter only persists jobs.
- `tests/iam-keycloak-sync.integration.test.ts`: the existing generation-overflow error-code assertion.
- `tests/platform-job-replacement.integration.test.ts`: deliberate negative proofs that the old UID, schema directory, physical table and routes are absent, plus the compatibility error-code assertion.

A tracked, non-document inventory (excluding environment files) is:

```sh
git grep -lE 'keycloak-sync-outbox|keycloak_sync_outbox|KeycloakSyncOutbox' -- ':!*.md' ':!pnpm-lock.yaml' ':!*.env*'
```

Result: only `apps/backend/tests/platform-job-replacement.integration.test.ts` (negative absence proofs), `apps/backend/tests/lms-role-migration.integration.test.ts` (reads the previous release, which still has the outbox, to prove its work is not transferred) and `scripts/lms/verify-phase2-contract-batch.test.mjs` (approved deletion-coverage verifier fixture). Neither dispatches, reads or writes legacy durable work. Excluding those intentional negative fixtures gives the executable consumer inventory:

```sh
git grep -nE 'keycloak-sync-outbox|keycloak_sync_outbox|KeycloakSyncOutbox' -- ':!*.md' ':!pnpm-lock.yaml' ':!*.env*' ':!apps/backend/tests/platform-job-replacement.integration.test.ts' ':!apps/backend/tests/lms-role-migration.integration.test.ts' ':!scripts/lms/verify-phase2-contract-batch.test.mjs'
```

Result: no matches (exit 1). No executable consumer targets the legacy UID/table. Planning and contract-gap history documents remain historical evidence. Task 2 changes no source file. Amendment 6 admitted the two 02-10 job tests into this task.

## One-time local development reset runbook

This is a development-only procedure for an operator. **No wipe has been performed by this task.** Nothing has been deployed: there is no production data transfer, fleet migration or rollback reconciliation.

1. Stop every local backend/worker process that can reach the chosen disposable development database, including old binaries, development watchers and standalone identity proof processes. Confirm they have stopped before changing database state. Keep dispatch stopped on failure until forward correction.
2. Identify each disposable local development target without reading or printing any `.env` file. The operator confirms the intended target from their local service configuration and database client, privately. For SQLite, confirm the resolved database filename against the selected development backend configuration, inspect only file metadata, and explicitly confirm that it contains discardable local development state. For PostgreSQL, confirm a local development connection and compare `current_database()`, `current_schema()`, `inet_server_addr()` and `inet_server_port()` with the operator's intended disposable database and schema. A local address alone is insufficient: the operator must establish ownership, purpose, absence of production/shared data and disposability. Do not record credentials or connection strings. If any target is uncertain, stop the reset.
3. With explicit target confirmation and all workers stopped, the operator deletes/recreates only that disposable SQLite database (including associated journal/WAL state once no process holds it), or drops/recreates only the confirmed disposable PostgreSQL database/schema. Use the operator's existing local database administration workflow; no blanket filesystem deletion, broad volume removal or production reset command is provided here.
4. Using the matching new revision and existing local dependency installation, start the development backend with the new schema and approved development seed configuration. Preserve false tracked Keycloak/OIDC defaults. Use local/injected providers for proof runs. Let schema synchronization and the job/identity boot invariants finish before allowing dispatch. Reseed the local reference/development fixtures with the existing seed workflow; verify the expected applications, roles and development users without exposing private values.
5. Record completion evidence locally: date/operator, exact revision/tree, target alias and engine (no credentials/private paths), confirmation that workers were stopped and the target was disposable, reset/reseed outcome, boot invariant result, absence of the legacy content type/table, and the observed job-only enqueue/dispatch result. Until that evidence exists, reset completion remains pending.
6. For all later restarts, reuse the job database. **Do not wipe again.** Pending jobs, attempts, retry times and live leases persist; only expired leases become recoverable. Prove restart recovery independently on SQLite and PostgreSQL. Terminal completed/cancelled/dead-letter jobs remain terminal, and stale generations/owners cannot settle work.

The old binary is incompatible with this database. A development rollback stops workers and recreates disposable state with the schema matching that older code. Never run an old worker against the job database. This runbook supplies no production rollback or reconciliation mechanism.

## Verification and remaining gates

Task 2 commands and actual results:

- `node scripts/lms/verify-phase2-contract-batch.mjs --approved`: exit 0; 4 records; approval verified, implementation tree not required to equal baseline.
- `node scripts/lms/verify-phase2-contract-batch.mjs --implementation 02-13`: exit 0; 4 records, progress 28; scoped pre-task drift check passed for 02-13.
- With `pnpm_config_verify_deps_before_run=false` exported, `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false`: exit 0, no diagnostics. This is a compiler check, with no runtime test pass count.
- `node --test docker/midpoint/e2e/journey-access.test.mjs docker/midpoint/e2e/journey-seed.test.mjs`: exit 1; 10 tests, 9 passed, 1 failed, 0 cancelled/skipped/todo. The unchanged “all pre-existing realm settings remain structurally identical” assertion expects digest `a188f20b089735d171adee97fe8191462b5be06dd811d8ae6264aa2220aa2a0e` and receives `02f5a19bf9e06e1f7a27a1bf294d2086109bc3958f2645e91f85696e980e3b37`. Its assertion and the realm file are unchanged by this task. The adapted job-schema freeze and access-driver tests pass. The orchestrator must resolve the pre-existing realm baseline mismatch; its expected digest was not refreshed here.

Companion edits, off the contract surface and for separate orchestrator commits: `docker/midpoint/e2e/journey-access.mjs` and `journey-runtime.mjs` query scoped IAM jobs and read status; `journey-access.test.mjs` asserts the scoped query and equivalent pending/refusal proof; `journey-seed.test.mjs` checks the complete approved job schema digest and terminal-state enum.

The two-engine identity/job runtime matrix and full standing gate remain pending for the orchestrator. This task did not launch Strapi, Docker or browsers or run the full backend/E2E suites. Existing preparations cover fresh/empty stores, pending, live/expired processing, completed/cancelled/dead-letter and corrupt states, competing workers, subjectless no-client, generation/subject cancellation, lost leases, rollback and shutdown/restart. Task 1's reported 128 identity/job passes are prior evidence, not a Task 2 execution result. Full backend authorization, CSRM typecheck/unit/api:check, full E2E and Phase 8 performance still need plan-level evidence. Runtime/reset results are not inferred from compilation. No database reset, commit, branch operation or environment/dependency change was performed; the lockfile must remain byte-identical to HEAD.
