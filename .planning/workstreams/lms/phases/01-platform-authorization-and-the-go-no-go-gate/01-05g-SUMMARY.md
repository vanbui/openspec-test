---
phase: 01-platform-authorization-and-the-go-no-go-gate
plan: "05g"
subsystem: authorization
status: complete
requirements-completed: []
key-files:
  created:
    - apps/backend/src/platform/register-role-invariants.ts
    - apps/backend/src/bootstrap/migrate-application-roles.ts
    - apps/backend/tests/helpers/lms-platform-migration-runtime.ts
    - apps/backend/tests/lms-role-migration.integration.test.ts
  modified:
    - apps/backend/src/iam/identity/register-identity-writes.ts
    - apps/backend/src/iam/identity/source-principal.ts
    - apps/backend/src/iam/identity/write-context.ts
    - apps/backend/src/iam/scim/source-context.ts
remaining: []
---

# Plan 01-05g: prepared Role ownership invariants and migration

Commit `d3927db5`. Everything here is inactive until the complete approved schema registers (`roleOwnershipSchema`: `legacy`, `complete`, and a partial registration throws).

- **Write invariants** (records 1-3), called from `registerIdentityWrites` inside its existing transaction, after the source-service locks: affected Applications locked in ascending `documentId` order (`FOR UPDATE` on PostgreSQL); the owner a create/update leaves is resolved from every relation form (`documentId`, id, `connect`/`disconnect`/`set`, Content Manager payloads); `IDAMBOX_ROLE_APPLICATION_REQUIRED`, `…_MISMATCH` (Role Functions and Function moves, checked after the write), `IDAMBOX_APPLICATION_IN_USE`, `IDAMBOX_ROLE_BIRTHRIGHT_FORBIDDEN_APPLICATION` (iam), a caller-supplied key must equal the derived one (`…_KEY_MISMATCH`), and the server derives `birthrightApplicationKey`; a unique violation on it becomes `IDAMBOX_ROLE_BIRTHRIGHT_CONFLICT`.
- **grantsGeneration** (record 5): a create may only supply 0, an update only the stored value; the migration-only backfill scope permits exactly NULL → 0 on one user and bypasses the user guard and the deactivation enqueue (an ordinary update of an inactive user would have created outbox work).
- **Database invariants**: unique indexes on Application slug, Role birthright key and the Role-owner link's role column, metadata-derived names (`idambox_unique_<digest>`); duplicates or key drift fail the boot without choosing a winner.
- **Ownership migration** (record 4): read-only plan by exact catalogue name or persisted Function owners; every block (`MIXED_APPLICATION`, `LMS_ROLE_BEFORE_SEED`, `NO_OWNERSHIP_EVIDENCE`, `CONFLICTING_STORED_OWNER`, `BIRTHRIGHT_CONFLICT`, `MISSING_APPLICATION`, `CATALOGUE_OWNER_MISSING`) writes nothing; writes run in one transaction through the Document Service (`{ application, birthright }` only), IAM service Role first, birthrights last, with a post-check of ids, names, members and Function links and revalidation of every registered source service. The IAM service Role's first write runs in a migration-only scope that defers its source validation to after the write.
- **IAM checks**: once ownership is registered, the service Role must be owned by `iam` and not a birthright (`serviceRoleOwnedByIam`).

Evidence: on an overlay runtime (production copied under `.tmp/`, approved attributes overlaid) the upgrade from a seeded legacy database ran ensure → migration (with an injected failure rolled back first) → backfill: owners and Requestor birthright exact, ids/members/links and outbox unchanged, source principal valid, second run a no-op, every write invariant refused as specified. Legacy behaviour unchanged: 19 IAM and policy files, 185 pass, 0 fail, 6 skipped (opt-in live gates).

**Schema-sync observation (SQLite, Strapi 5.51.0):** adding the defaulted columns left existing rows NULL (4/4 Roles, 6/6 users), so the migration's `birthright` write and the backfill are required.
