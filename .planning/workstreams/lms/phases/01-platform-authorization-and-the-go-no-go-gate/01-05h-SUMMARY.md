---
phase: 01-platform-authorization-and-the-go-no-go-gate
plan: "05h"
subsystem: database
status: complete
requirements-completed:
  - PLAT-04
key-files:
  modified:
    - apps/backend/src/api/role/content-types/role/schema.json
    - apps/backend/src/api/idambox-user/content-types/idambox-user/schema.json
    - apps/backend/types/generated/contentTypes.d.ts
    - docs/references/idambox-datamodel.jdl
    - apps/backend/src/bootstrap/seed-csrm-data.ts
    - apps/backend/src/index.ts
    - docs/adr/0007-app-scoped-grants-and-grant-cache.md
remaining:
  - The full standing gate for the 01-04..01-08 batch (see STATE.md)
---

# Plan 01-05h: Role ownership and grantsGeneration activated

Commits `430daf19`, `c5bbcf8e`, `6fe3de2f`, `fcf86a69`.

- Schemas exactly as records 1, 2, 3 and 5 (a test asserts production equals the approved definitions); types regenerated with `strapi ts:generate-types`; the JDL gains `Role.birthright`, `Role{application required} to Application` and `IdamBoxUser.grantsGeneration` with the records' comments (the pre-existing IAM drift is left alone).
- Boot order in every mode: IAM invariants, slug migration, Role database invariants, ownership migration, `grantsGeneration` backfill, then (outside administration mode) seeds, workers and routes.
- Seed: Roles are created with their catalogue owner and birthright (an older catalogue without the keys falls back to the seed's own partition); an existing Role's owner is verified and never reassigned (`CATALOGUE_ROLE_APPLICATION_CONFLICT`); a birthright change the invariant refuses becomes `CATALOGUE_ROLE_BIRTHRIGHT_CONFLICT`.
- Required attributes with defaults are mandatory in Strapi's create input types: seeded users pass `grantsGeneration: 0`; the SCIM create and the source-registration create (matched key for key by `isInitialSourceServiceCreate`) keep their payloads with a type cast; 38 IAM test fixture calls got the same cast; the IAM schema contract test gains the approved field.

**Defects found and fixed while activating (recorded decisions):**

1. Upgrading a database with a registered IAM source refused the boot: the slug step's source revalidation required an iam-owned service Role before the ownership step had run. The slug step now validates inside a boot-only "before ownership" scope (an unowned, non-birthright service Role is accepted there; another owner or a birthright is still refused); the ownership step then revalidates fully.
2. Record 4's planner blocked already-owned Roles with no Functions (`NO_OWNERSHIP_EVIDENCE`). That would have refused every boot once such a Role existed, including every boot after Phase 3 seeds Student and Tutor. An owned Role outside the catalogue is now the record's "already owned: no-op"; its Functions must still all be its owner's, and its birthright still counts toward one per Application. The record's text is unchanged.
3. A Role write refused by both the IAM boundary and the ownership invariants now keeps IAM's refusal code: ownership is verified after IAM's post-write checks, and a missing owner is refused after the write (rolled back).

Evidence: `lms-role-migration.integration` (upgrade from `0cf27f95`, the release this phase started from, by normal boot and by the prepared steps; owners, Requestor birthright, ids, members, Function links, outbox work and source bindings preserved; a restart is a no-op) passes on SQLite and on PostgreSQL 16. Schema sync leaves the new defaulted columns NULL on both engines (4 Roles, 6 users). `iam-ownership` 16/16 with IAM codes preserved; unit suite 1,542/1,542.
