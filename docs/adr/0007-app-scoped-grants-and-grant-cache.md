# ADR 0007: Grants load per application, with per-user caching and app birthright roles

- **Status:** Accepted (2026-10-22, operator vanbui; see "Acceptance")
- **Date:** 2026-10-20
- **Decisions:** D-01 to D-06 in `docs/migration/lms/MIGRATION-BRIEF.md`
- **Code (planned):** `apps/backend/src/policies/`, `apps/backend/src/api/role/`, `apps/backend/src/keycloak/`, `apps/backend/src/api/csrm-current-user/`

## Context

IdamBox LMS is the second application on the shared Strapi. `loadEffectiveGrants` (`apps/backend/src/policies/csrm-authorization.ts`) runs on every protected call without a cache. Each run loads:

- the user's roles → functions → functionApis tree;
- the `"Requestor"` role tree, found by its hard-coded name;
- a registered-source-service check.

That is about 8–10 database round trips per call. The rows loaded grow with every Function and FunctionAPI on the user's roles, across all applications. Two more limits block a second application:

- The Requestor birthright is hard-coded, so another application cannot have its own birthright role.
- Strapi accepts only one token audience (`KEYCLOAK_TOKEN_CLIENT_ID`).

Adding content types does not slow request handling: each type has its own tables and nothing joins across applications. Boot time and the admin build grow roughly in line with the number of types.

## Decision

1. **Application flags.** `IDAMBOX_APP_<APP>_ENABLED` gates an application's routes, seeding, workers and grant loading. `csrmAppIsEnabled` stays as a deprecated alias. Content types stay registered whatever the flag says, because removing a type from the registry risks schema sync dropping its tables (to be confirmed in LMS Phase 1).
2. **App birthright roles.** `Role` gains `application` (manyToOne → Application) and `birthright: boolean`. Each application has at most one birthright role: Requestor for `csrm`, Student for `lms`.
3. **Per-application loading.** Route policies name `{ application, operation }`. The loader fetches the user's explicit roles and that application's birthright role, keeping only Functions whose `application.slug` matches.
4. **Cache.**
   - An in-process LRU keyed by `(userDocumentId, applicationSlug)`, with a 60 s TTL and memoisation within a request.
   - Lifecycle hooks on Role, Function, FunctionApi and IdamBox User (roles, `accountStatus`) invalidate it locally.
   - Disabling an account bumps a database `grantsGeneration` counter that every node checks, so revocation takes effect at once.
   - Other grant changes reach the other nodes within the TTL.
5. **Policy split.** A generic `global::idambox-function-api` grant gate, plus app-specific record policies (`csrm-record-scope`, `lms-record-scope`).
6. **Audiences.** `KEYCLOAK_TOKEN_CLIENT_IDS` lists the accepted clients. A token's `azp` maps to an application slug, and the gate refuses a call to a route of a different application.

## Consequences

- CSRM's cost per call falls (cache) and no longer depends on other applications' catalogues.
- A grant change other than an account disable can take up to 60 s to reach other nodes. This is accepted, and documented for operators.
- `csrm-authorization` is refactored behind the authorization-matrix test. Its behaviour must stay the same.
- The JDL `Role` entity changes. A contract-gap record names the `csrm` and `lms` workstreams.

## Verification

LMS Phase 1 benchmarks before and after with a synthetic catalogue of 50 types and 500 FunctionAPIs, then re-runs the CSRM Phase 8 performance baseline. A budget breach blocks the LMS milestone.

## Notes: disposable schema-sync probe (2026-10-21)

Plan 01-03 ran the installed Strapi **5.51.0** against an isolated backend copy at
revision `ee59505573fc043d2e2f553fca04b78f94701e03`. The probe created one throwaway
collection type and a marker row, destroyed that instance, removed only the
throwaway type's source and compiled registration inside the copy, and booted a
fresh instance against the same disposable database. No committed content type
was unregistered. No production application flag or schema-sync setting changed.

| Engine | First boot | Boot after unregistering the throwaway type | Status |
| --- | --- | --- | --- |
| SQLite 3.51.3 | `lms_schema_sync_probes` exists; marker row present | Table dropped; marker row absent. Tables fell from 117 to 116; the throwaway table was the only removed table. | OBSERVED, exit 0 |
| PostgreSQL 16 (`postgres:16-alpine`, `iam_pg_gate`) | `lms_schema_sync_probes` exists; marker row present | Table dropped; marker row absent. Tables fell from 116 to 115 in the probe's own schema; the throwaway table was the only removed table. Owned schema removed in cleanup. | OBSERVED, exit 0 |

The observed SQLite configuration used `DATABASE_CLIENT=sqlite`,
`DATABASE_FILENAME=schema-sync.sqlite`, and Strapi's effective defaults
`forceMigration=true`, `runMigrations=true`. The file is inside the disposable
runtime, rather than the normal development database. Administration boot skips
application seeds and workers; the runtime uses the existing constructed
environment with external integrations disabled. Neither boot starts an HTTP
listener. This observation applies to this engine, version and configuration;
it does not establish PostgreSQL behavior or cover every kind of relation table.
D-02 remains fixed: disabled applications keep their production content types
registered.

Command, run from the repository root:

```text
node apps/backend/scripts/lms-benchmark/schema-sync-probe.mjs --database=sqlite --run-id=p1-schema-sync
```

Evidence root: `apps/backend/.tmp/lms-benchmark/p1-schema-sync/` (git-ignored,
confirmed with `git check-ignore`). `schema-sync-result.json` records both table
inventories, marker outcomes, versions, configuration and measured revision.
The retained database is `base/runtime-0/schema-sync.sqlite`; per-boot observations
are `base/runtime-0/registered-result.json` and `unregistered-result.json`.
Logs are `base/runtime-0/compile.log` (empty on successful compilation),
`base/runtime-0/registered.log` and `base/runtime-0/unregistered.log`.

The PostgreSQL leg ran on 2026-10-21 at revision `227346870df207f1377b9ae5d7970456d2a32d48`
against the disposable `iam_pg_gate` service (compose profile `iam-pg-gate`, tmpfs data,
`127.0.0.1:15432`), started for the run with throwaway credentials passed in the
environment and removed afterwards:

```text
node apps/backend/scripts/lms-benchmark/schema-sync-probe.mjs --database=postgres --run-id=p1-schema-sync-postgres
```

Evidence root: `apps/backend/.tmp/lms-benchmark/p1-schema-sync-postgres/` (git-ignored),
with the same file layout as the SQLite run. The probe worked in a fresh owned schema
(`lms_schema_sync_86c93c9ec92a22d3ac447abe`) and dropped it in cleanup.

**Outcome on both engines:** with Strapi 5.51.0's default schema sync, unregistering a
content type drops its table and the data in it on the next boot. This confirms D-02
in practice: a disabled application's content types must stay registered, and nothing
may "turn LMS off" by unregistering types. The probe covers a collection type without
relations; relation link tables were not exercised.

## Notes: application flags, canonical slugs and Role ownership (2026-10-21)

Implementation of the approved Phase 1 batch, steps 3 and 4 (plans 01-04 to 01-05h).
This ADR stays Proposed until step 10.

- **Flags (record 9).** `src/platform/application-config.ts` is the one parser.
  `IDAMBOX_APP_<APP>_ENABLED` takes exactly `true` or `false`; anything else present
  stops the boot. The deprecated `csrmAppIsEnabled` decides only when
  `IDAMBOX_APP_CSRM_ENABLED` is absent. `global::idambox-app-enabled` takes
  `{ application }`, and an unknown application in a route's config stops the boot.
  Four real boots under different flag combinations register identical content types.
- **Slugs (record 8).** Every boot renames `idambox-iam`, `idambox-csrm` and
  `idambox-lms` to `iam`, `csrm` and `lms` in place, IAM first, before seeds, workers
  and routes. The rename uses the query layer inside the identity transaction, because
  the identity write boundary validates source services against the canonical IAM slug
  before an Application write; every registered source service is revalidated after the
  writes instead, and a failure rolls everything back. `application-slugs:reverse` maps
  the slugs back in an administration boot.
- **Ownership (records 1-5).** Boot order: schema sync, IAM invariants, slug migration,
  then the unique indexes on Application slug, Role birthright key and the Role-owner
  link with key consistency, then the ownership migration (IAM service Role first,
  Requestor last as the `csrm` birthright), then the `grantsGeneration` backfill, then
  seeds. The write invariants run inside the identity write transaction and lock the
  affected Applications in `documentId` order before deciding (PostgreSQL `FOR UPDATE`).
- **Schema sync observation (SQLite, Strapi 5.51.0).** Adding `Role.birthright`
  (`default: false`) and `IdamBoxUser.grantsGeneration` (`default: 0`) leaves existing
  rows NULL: 4 of 4 Roles and 6 of 6 users in the upgrade test. The ownership migration
  writes `birthright` and the backfill writes `grantsGeneration` 0, and the boot asserts
  no NULL remains. The PostgreSQL observation and the birthright race on two connections
  are the separate 01-05i gate.

## Notes: app-scoped loading, the grant cache and admission (2026-10-21)

Implementation of steps 5 and 6 (plans 01-06 and 01-07). Still Proposed: step 10 re-measures.

- **Loading (01-06).** `src/platform/effective-grants.ts`: `loadEffectiveGrants(strapi, identity, applicationSlug)`
  reads the active user (id, status, display name), then two Role queries filtered in the database by the
  application's slug: the user's explicit Roles there, and that application's birthright Role, each
  populating only Functions of the same application. A link to another application's Function, written under
  the invariants, is not loaded (tested). A disabled, unknown or inactive application gives no grants. A
  registered source service keeps only `Identity Provisioning` and never a birthright.
- **Admission (01-07, record 5).** `admitEffectiveGrants` reads the account's numeric id, status and
  `grantsGeneration` from the database on every call, cache hit or not; a missing row, an inactive account, a
  NULL generation or a read error refuses. This read is a real round trip on the warm path and is counted inside
  the measured loader (`scripts/lms-benchmark/grant-cache-adapter.mjs`).
- **Cache.** One LRU per backend instance, 1000 entries, 60 s on a monotonic clock, keyed by user and
  application, tagged with the numeric user id and generation; a hit for another row or generation is a miss.
  A miss loads, re-reads the account and is discarded (not cached, refused) if it changed. A request shares one
  load between overlapping calls, never the account read, and a failed load is not shared. Catalogue writes
  (Role, Function, FunctionApi, Application) clear the instance's cache; user writes evict the user; both after
  the write and again on commit, with an epoch so a fill that started before cannot insert after. Other nodes
  see ordinary catalogue edits within the TTL; a disable is refused everywhere at the next admission.
- **Evidence (SQLite, `lms-grant-revocation.integration`).** Two caches over one database: a disable bumps the
  generation once and both warm nodes refuse at once; an inactive replay and a reactivation do not bump, and no
  pre-disable entry is revived; a disable racing an in-flight load is neither served nor cached; a failed
  account read refuses; catalogue and user writes invalidate; the generation fails closed at its maximum and the
  disable rolls back. The PostgreSQL two-instance proof passed on PostgreSQL 16 at `8f53cfdb` (see "Acceptance").

## Acceptance (2026-10-22)

Accepted by operator vanbui on 2026-10-22 at revision `8f53cfdb`, choosing to judge GO condition 1 by the per-request cost and to record the cold-miss latency below as an accepted limit. Baseline GO (`docs/performance/lms-go-no-go.md`, 2026-10-21) and this implementation acceptance are separate decisions.

Evidence: `docs/performance/lms-go-no-go.md`, snapshot `p1-before` → `p1-after-3` (frozen harness, base and synthetic catalogues, full mode, quiet host); `.planning/workstreams/lms/phases/01-platform-authorization-and-the-go-no-go-gate/01-11-SUMMARY.md` (standing gate, PostgreSQL 16 proofs, live development-realm token check) and `01-11-LOADER-OPTIMISATION.md`.

**Measured costs** (`admitEffectiveGrants`, SQLite, statements per call including transaction control; p50 / p95 ms):

| Path | Jane before → after | Bob before → after (base) | Bob before → after (synthetic) |
| --- | --- | --- | --- |
| warm hit | 12 → 1 statements; 4.65 → 0.18 ms | 14 → 1; 9.94 / 17.12 → 0.17 / 0.61 ms | 14 → 1; 22.76 / 34.58 → 0.17 / 0.56 ms |
| repeated in one request | 12 → 1 | 14 → 1 | 14 → 1 |
| cold miss | 12 → 10; 4.92 / 9.05 → 6.15 / 9.78 ms | 14 → 12; 9.89 / 16.51 → 10.04 / 18.46 ms | 14 → 12; 23.13 / 36.51 → 9.54 / 19.49 ms |

Per request, every frozen read makes one loader evaluation with one loader statement on a hit (`GET /api/v1/me/access` previously made two evaluations and 24 loader statements). The CSRM Phase 8 web budgets hold (11 / 11).

**Accepted limits.**

- **Cold-miss latency.** A cache miss costs about 10 ms p50 and 18–20 ms p95 for a user with roles in two applications, slightly above the uncached base figure (9.89 / 16.51 ms) that GO condition 1 named, with fewer statements than before. A miss happens on the first protected call per user and application on each node, after any Role, Function, FunctionApi or Application write (which clears that node's cache), after an IdamBox User write (which evicts that user), and when an entry is older than the TTL.
- **Cross-node consistency.** Grant changes other than an account disable reach other nodes within the 60 s TTL. An account disable is refused on every node at once, because every admission reads the account's status and `grantsGeneration` from the database, hit or miss.
- **Base `/my_requests`.** Under the base catalogue `GET /api/v1/my_requests` measured 23.85 ms p50 at `p1-after-3` against 16.57 ms before and 16.60 ms at `p1-after`, with its non-loader SQL unchanged; it is disclosed, not explained, and is re-measured with the real LMS types in LMS Phase 3.

**Implementation.** Grant reads go through the query engine (all grant content types have draft and publish and i18n off); admission reads the account once and hands that row to a miss's fill, which re-reads it afterwards and discards the fill if the account changed; the generic gate keeps its admitted grants on symbol-keyed server request state, and `/me/access` reuses only a matching admission.

## Amendment: `csrmAppIsEnabled` retired (2026-11-14)

Decision 1's deprecated alias is removed. `IDAMBOX_APP_CSRM_ENABLED` alone gates CSRM (off when absent), and a remaining `csrmAppIsEnabled` stops the boot naming the new variable. See the amendment in `docs/contract-gaps/lms-application-flags.md`.
