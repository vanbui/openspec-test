# LMS platform authorization: one birthright Role per Application

**Status:** Pending approval (whole-batch checkpoint, see `docs/contract-gaps/lms-platform-authorization-approval.md`)
**Date:** 2026-10-21
**Workstream:** lms, Phase 1 (prepared in plan 01-02; implemented in plan 01-05)
**Decision record:** `01-CONTEXT.md` P1-03, P1-12, P1-14; `01-RESEARCH.md` "Birthright uniqueness"; `docs/migration/lms/MIGRATION-BRIEF.md` D-03; ADR 0007 decision 2
**Evidence revision:** `fff4131fad29a0d095dc80bb6f5f06c3b5aca19b`

## Gap and domain check

D-03 calls for "a lifecycle check" that allows at most one birthright Role per Application. A find-then-write lifecycle check is not concurrency-safe. Two transactions on PostgreSQL READ COMMITTED, or on two Strapi nodes, can each read "no birthright yet" and both commit. This invariant decides which Role every person in an application receives implicitly, so a race would widen access. This record proposes a serialized check plus a persistent database guarantee.

## Affected workstreams

- **lms**: Student must be the only `lms` birthright role.
- **csrm**: Requestor must be the only `csrm` birthright role. A second csrm birthright would grant its Functions to every person.
- **iam**: `iam` has no birthright role (`lms-role-birthright.md`, invariant 3). The serialization below runs inside the IAM identity write transaction, which already guards Role, Function and Application writes for the registered source services.

## Current evidence

| Evidence | Consequence |
| --- | --- |
| `apps/backend/src/iam/identity/register-identity-writes.ts`: every non-read Role/Function/Application write runs inside `withIdentityUserLock(strapi, undefined, ...)` | There is already one transaction per write. With no `documentId`, PostgreSQL takes no row lock; SQLite takes its RESERVED write lock (`user-lock.ts`). An application-level lock must be added for PostgreSQL. |
| `apps/backend/src/iam/identity/database-invariants.ts` derives physical tables/columns from `strapi.db.metadata`, ensures single-column unique indexes after schema sync, and fails the boot on duplicates or missing indexes | This is the precedent for a persistent uniqueness guarantee. |
| `IdamBoxUser.sourceIdentityKey` (IAM record, departure 1): a private, server-derived, unique column, because Strapi has no compound unique index and relations live in link tables | This is the precedent for a derived key. |
| `Role.birthright` will be a column on the Role table, while `Role.application` will live in a link table (`lms-role-application.md`) | No single table holds both values. A partial or compound unique index over them cannot be declared through Strapi, and a raw cross-table constraint is impossible. |

## Proposed delta

### Schema (`api::role.role`): derived key

| Field | Strapi type | Constraints and meaning |
| --- | --- | --- |
| `birthrightApplicationKey` | string | `private: true`, `unique: true`, `maxLength: 24`. Server-derived. Equals the owning Application's `documentId` when `birthright` is true, otherwise NULL. No caller supplies it. |

NULLs are distinct under a unique index on both SQLite and PostgreSQL, so any number of non-birthright Roles can coexist. Two birthright Roles of one Application would need equal keys, and the database refuses the second commit whatever the interleaving.

### Persistent uniqueness on the actual representation

- After schema sync and before seeds, the invariant step ensures a single-column unique index on the physical column behind `birthrightApplicationKey`. It discovers names from metadata and uses a bounded index name such as `idambox_unique_<24-hex digest>`, as `database-invariants.ts` does. The boot fails closed if the index is missing after the attempt, or if existing rows hold duplicates. It never chooses a winner.
- A consistency check at boot (and in tests) joins the Role table to the `application` link table through metadata-derived identifiers and requires, for every Role, `birthrightApplicationKey = (birthright ? linked application documentId : NULL)`. Any mismatch fails the boot (`IDAMBOX_ROLE_BIRTHRIGHT_KEY_MISMATCH`).
- The exact physical DDL is derived from installed Strapi 5.51 metadata during plan 01-05 and recorded with its evidence. It is exercised against real disposable SQLite and disposable PostgreSQL before rollout. No physical identifier in this record is normative.

### Serialized application lock

Inside the existing identity write transaction, every Role create/update that touches `birthright` or `application` (and every Application delete) first locks the affected Application rows in ascending `documentId` order: the old and the new owner on reassignment. Only then does it read anything it decides on:

- PostgreSQL: `SELECT id FROM <application table> WHERE document_id IN (...) ORDER BY document_id FOR UPDATE` inside the transaction, with metadata-derived identifiers.
- SQLite: the transaction already holds the database write lock before any deciding read (`lockIdentityUser`). The same code path runs and the extra lock is a no-op.

The middleware then computes the key from the persisted relation as it will stand after the write, sets it in the write data, and lets the unique index arbitrate. A unique-violation error is translated to `IDAMBOX_ROLE_BIRTHRIGHT_CONFLICT`, and the whole transaction rolls back.

### Covered operations

| Operation | Behavior |
| --- | --- |
| Create a Role with `birthright: true` | Locked, keyed and arbitrated; a second birthright for the same Application is refused. |
| Update `false → true` | Same. |
| Update `true → false` | Key cleared to NULL. |
| Reassign a birthright Role to another Application | Both Applications locked; key moves; refused if the target already has one. |
| Concurrent writes (two transactions or two nodes) | The application lock serializes them on PostgreSQL and the database write lock on SQLite; the unique index guarantees the outcome even if serialization were bypassed. |
| Caller supplies `birthrightApplicationKey` | Refused unless equal to the derived value (as for `sourceIdentityKey`). |
| Delete a Role | Key disappears with the row. |
| Delete an Application referenced by a Role | Refused (`lms-role-application.md`, invariant 4), so no key can point at a deleted Application. |
| Raw query-layer writes | Not supported for Role. All Role writes go through the Document Service, and the unique index still refuses duplicates. |

### Refused alternative

A `beforeCreate`/`beforeUpdate` lifecycle that counts birthright Roles and then writes is refused. It is racy, it does not see relation changes made through `connect`/`disconnect`, and it runs outside the identity transaction.

## Defaults and backfill

The key is NULL for every existing Role after schema sync. The ownership migration (`lms-requestor-migration.md`) writes owners and then sets Requestor's birthright, so the middleware derives Requestor's key. No other key is set.

## Migration order

Schema sync (adds the column) → slug migration → this unique index plus the empty consistency check → ownership migration (sets the Requestor key under the index) → seeds. Creating the index before any key exists means the migration itself is arbitrated by the database.

## Compatibility

- CSRM: no behavior change. Requestor is the single csrm birthright, and non-birthright roles are unaffected.
- `birthrightApplicationKey` is private and server-owned. No API projects Role, and Content Manager shows the field read-only (the middleware refuses edits).
- This is a schema field beyond the brief's two Role fields (see "For the operator").

## Failure and rollback

- A conflict refuses that write only. A boot that finds duplicate keys or a missing index stops before seeds and routes.
- Rollback: the previous release ignores the column and the index. Leave both in place. Re-deploying re-verifies them.

## Required verification after approval

- Disposable SQLite and disposable PostgreSQL, real Strapi: the index exists after boot with metadata-derived identifiers; a pre-seeded duplicate fails the boot; key drift fails the consistency check.
- Concurrency on PostgreSQL with two independent Strapi instances or connections: two simultaneous `birthright: true` writes for one Application (two different Roles), and simultaneous reassignment against creation. Exactly one commits and the other gets `IDAMBOX_ROLE_BIRTHRIGHT_CONFLICT`. SQLite single-process evidence does not satisfy this gate.
- Create, toggle, reassign and caller-supplied key cases through the Document Service and Content Manager-shaped payloads.

## Exact affected files

- `apps/backend/src/api/role/content-types/role/schema.json`
- `apps/backend/types/generated/contentTypes.d.ts` (regenerated)
- `apps/backend/src/platform/register-role-invariants.ts` (new: lock, key derivation, index ensure and consistency check)
- `apps/backend/src/iam/identity/register-identity-writes.ts` (runs the role invariants inside its transaction; no change to its IAM checks)
- `apps/backend/src/index.ts` (ensure after schema sync, before seeds)
- `docs/references/idambox-datamodel.jdl` (the JDL records the business rule as a comment on `Role.birthright`; the derived key stays an implementation field and is not added to the JDL, matching the precedent that kept `sourceIdentityKey` out of it)
- `apps/backend/tests/lms-role-migration.integration.test.ts` (new), plus a PostgreSQL concurrency gate following the IAM production-dialect gate pattern

## For the operator

**Departure:** the private derived field `Role.birthrightApplicationKey` and its unique index are added beyond D-03's `application` and `birthright`. Without them, "at most one birthright per application" cannot be guaranteed under concurrent writes.
